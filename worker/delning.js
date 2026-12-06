// Noterat – Workern: POST /api/dela: knappen "Dela med …" på analyser, förstudier, djupdykningar och one-pagers, och
// tankarna på sidan Delat (sedan 6 december 2026). Ett utskick per klick i delat/ut/ÅÅÅÅ/ – låst som allt Workern
// sparar – och arbetsflödet Dela (.github/workflows/dela.yml, scripts/dela.py) kopierar saken till mottagarens repo.
// Vem som tar emot står i delning.yaml; sajten bygger /delning.json ur den, och Workern läser den för att veta att
// delningen är inställd. Ingången och vägvalet står i worker/index.js.

import YAML from 'yaml';
import { stockholm, svar } from './gemensamt.js';
import { laggIRepot, skrivkontroll } from './github.js';

export const DELNINGSTYPER = ['analys', 'forstudie', 'djupdykning', 'onepager', 'tanke'];
const ID = /^[a-z0-9][a-z0-9._-]{0,120}$/;

const slug = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[åä]/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);

/** Kontrollerar utskicket. Returnerar { data } eller { fel }. */
export function byggUtskick(in_, mottagare) {
  const typ = in_.typ;
  if (!DELNINGSTYPER.includes(typ)) return { fel: 'Okänd sorts sak att dela.' };
  const text = typeof in_.text === 'string' ? in_.text.trim() : '';
  if (text.length > 4000) return { fel: 'Texten är för lång (högst 4 000 tecken).' };
  const titel = typeof in_.titel === 'string' ? in_.titel.trim().slice(0, 200) : '';
  if (typ === 'tanke') {
    if (!text) return { fel: 'Skriv något att skicka.' };
    return { data: { typ, till: mottagare, ...(titel ? { titel } : {}), text } };
  }
  const id = typeof in_.id === 'string' ? in_.id.trim() : '';
  if (!ID.test(id)) return { fel: 'Saken saknar ett giltigt id.' };
  return { data: { typ, id, till: mottagare, ...(titel ? { titel } : {}), ...(text ? { text } : {}) } };
}

export async function dela(req, env, url) {
  const k = await skrivkontroll(req, env, url, { max: 12000, nekad: 'Bara sajtens ägare kan dela.' });
  if (k) return k;
  let in_;
  try {
    in_ = await req.json();
  } catch {
    return svar(400, { fel: 'Utskicket gick inte att läsa.' });
  }
  const f = await env.ASSETS.fetch(new Request('https://noterat.invalid/delning.json'));
  const inst = f.ok ? await f.json().catch(() => null) : null;
  if (!inst || !inst.aktiv) return svar(400, { fel: 'Delningen är inte inställd än (delning.yaml: med och repo).' });
  const b = byggUtskick(in_ || {}, inst.med);
  if (b.fel) return svar(400, { fel: b.fel });

  const nu = stockholm();
  const sek = nu.iso.slice(17, 19);
  const id = `${nu.dag}-${nu.hhmm}${sek}-${b.data.typ}${b.data.id ? `-${slug(b.data.id)}` : ''}`;
  const innehall = YAML.stringify({ ...b.data, skriven: nu.iso });
  const vad = b.data.titel || b.data.id || 'en tanke';
  for (let n = 1; n <= 5; n++) {
    const nid = n === 1 ? id : `${id}-${n}`;
    const sokvag = `delat/ut/${nu.dag.slice(0, 4)}/${nid}.yaml`;
    const r = await laggIRepot(env, sokvag, innehall, `Delat med ${inst.med}: ${vad}`);
    if (r.status === 201) return svar(201, { id: nid, sokvag, klockslag: nu.klockslag, till: inst.med });
    if (r.status === 422) continue;
    if (r.status === 401) return svar(502, { fel: 'GitHub godtog inte nyckeln – den kan ha gått ut.' });
    if (r.status === 403 || r.status === 404) return svar(502, { fel: 'GitHub-nyckeln får inte skriva i repot (behörigheten Contents: Read and write).' });
    return svar(502, { fel: `GitHub svarade ${r.status}${r.j.message ? `: ${r.j.message}` : ''}.` });
  }
  return svar(409, { fel: 'Det fanns redan ett utskick med samma tid – försök igen.' });
}
