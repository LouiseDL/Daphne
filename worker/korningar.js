// Noterat – Workern: POST /api/korning: knapparna på sidan Agenter – ett besked per klick i bevakning/besked/ÅÅÅÅ/.
// Ingången och vägvalet står i worker/index.js.

import YAML from 'yaml';
import { stockholm, svar } from './gemensamt.js';
import { laggIRepot, skrivkontroll } from './github.js';

// ---------------------------------------------------------------- Körningarna (knapparna på sidan Agenter)

// Pausa, Starta och modellvalet för en körning. Beskedet blir en ny fil i bevakning/besked/ÅÅÅÅ/ – låst som allt annat
// Workern sparar – och arbetsflödet Körningsbesked för in det i bevakning/korningar.yaml (scripts/korningsbesked.py), som
// de schemalagda uppgifterna läser när de startar. Körningarna och vilka som har modellval tas ur sajtens
// /korningar.json (byggd ur korningar.yaml), så att bara kända körningar kan få besked.
export const KORNINGSBESKED = ['pausa', 'starta', 'modell'];
export const ARBETSMODELLER = { fable: 'Fable 5.1', opus: 'Opus 5.5' };

export const korningSlug = (namn) =>
  String(namn)
    .toLowerCase()
    .replace(/[åä]/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** Kontrollerar beskedet mot körningarna i /korningar.json. Returnerar { data } eller { fel }. */
export function byggKorningsbesked(in_, korningar) {
  const namn = typeof in_.korning === 'string' ? in_.korning.trim() : '';
  const k = (Array.isArray(korningar) ? korningar : []).find((x) => x && x.namn === namn);
  if (!k) return { fel: 'Okänd körning.' };
  if (k.borttagen) return { fel: `${namn} är borttagen.` };
  if (!KORNINGSBESKED.includes(in_.besked)) return { fel: 'Beskedet ska vara pausa, starta eller modell.' };
  if (in_.besked === 'modell') {
    if (!k.arbetsmodell) return { fel: `${namn} har inget modellval.` };
    if (!Object.hasOwn(ARBETSMODELLER, in_.modell)) return { fel: 'Modellen ska vara fable eller opus.' };
    return { data: { korning: namn, besked: 'modell', modell: in_.modell } };
  }
  return { data: { korning: namn, besked: in_.besked } };
}

export async function sparaKorningsbesked(req, env, url) {
  const k = await skrivkontroll(req, env, url, { max: 2000, nekad: 'Bara sajtens ägare kan pausa och ändra körningarna.' });
  if (k) return k;
  let in_;
  try {
    in_ = await req.json();
  } catch {
    return svar(400, { fel: 'Beskedet gick inte att läsa.' });
  }
  const f = await env.ASSETS.fetch(new Request('https://noterat.invalid/korningar.json'));
  const lista = f.ok ? await f.json().catch(() => null) : null;
  if (!lista) return svar(503, { fel: 'Listan över körningarna (/korningar.json) gick inte att läsa.' });
  const b = byggKorningsbesked(in_ || {}, lista.korningar);
  if (b.fel) return svar(400, { fel: b.fel });

  const nu = stockholm();
  const sek = nu.iso.slice(17, 19);
  const id = `${nu.dag}-${nu.hhmm}${sek}-${korningSlug(b.data.korning)}`;
  const innehall = YAML.stringify({ ...b.data, skriven: nu.iso });
  const vad = b.data.besked === 'modell' ? ARBETSMODELLER[b.data.modell] : b.data.besked === 'pausa' ? 'pausad' : 'startad';
  for (let n = 1; n <= 5; n++) {
    const nid = n === 1 ? id : `${id}-${n}`;
    const sokvag = `bevakning/besked/${nu.dag.slice(0, 4)}/${nid}.yaml`;
    const r = await laggIRepot(env, sokvag, innehall, `Körning ${b.data.korning}: ${vad} (sidan Agenter)`);
    if (r.status === 201) return svar(201, { id: nid, sokvag, klockslag: nu.klockslag, korning: b.data.korning, besked: b.data.besked, modell: b.data.modell ?? null });
    if (r.status === 422) continue;
    if (r.status === 401) return svar(502, { fel: 'GitHub godtog inte nyckeln – den kan ha gått ut.' });
    if (r.status === 403 || r.status === 404) return svar(502, { fel: 'GitHub-nyckeln får inte skriva i repot noterat (behörigheten Contents: Read and write).' });
    return svar(502, { fel: `GitHub svarade ${r.status}${r.j.message ? `: ${r.j.message}` : ''}.` });
  }
  return svar(409, { fel: 'Det fanns redan besked med samma tid – försök igen.' });
}
