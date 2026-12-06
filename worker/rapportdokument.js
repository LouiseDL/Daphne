// Noterat – Workern: POST /api/rapportdokument: PDF:er jag laddar upp till rapporter som rapporthämtningen inte kan hämta (grenen filer).
// Ingången och vägvalet står i worker/index.js.

import { ANALYS_BORJAN, ANALYS_MAX, ANALYS_STOPP, analysMagi, osakraTecken } from './analyser.js';
import { stockholm, svar } from './gemensamt.js';
import { githubFel, githubHuvud, laggStromIRepot, skrivkontroll } from './github.js';

// ---------------------------------------------------------------- Uppladdade rapporter (/api/rapportdokument)

// En rapport som rapporthämtningen inte kan hämta (bolag vars webbplats stänger ute GitHub – hoppa: true i
// bevakning/kallor/rapporter.yaml) laddar jag upp själv i tabellen Rapporter: PDF:en som jag hämtat hos bolaget. Workern
// sparar den i grenen filer (uppladdat/ÅÅÅÅ/<rapportens id>-<rapport|presentation>.pdf – skrivs aldrig över) och startar
// arbetsflödet Rapporter för bolaget, som gör den till text och bilder som vilken hämtad rapport som helst.
export const UPPLADDAD_ID = /^(\d{4})-\d{2}-\d{2}-[a-z0-9][a-z0-9-]{0,120}$/;
export const UPPLADDAD_BOLAG = /^[a-z0-9][a-z0-9-]{0,60}$/;

export async function sparaRapportdokument(req, env, url) {
  const k = await skrivkontroll(req, env, url, { typ: 'application/octet-stream', max: Math.ceil(ANALYS_MAX / 3) * 4, forLangt: 'Filen är för stor – högst 20 MB.' });
  if (k) return k;
  const rapport = url.searchParams.get('rapport') || '';
  const bolag = url.searchParams.get('bolag') || '';
  const slag = url.searchParams.get('slag') || '';
  const m = UPPLADDAD_ID.exec(rapport);
  if (!m || !UPPLADDAD_BOLAG.test(bolag) || !rapport.includes(`-${bolag}-`) || !['rapport', 'presentation'].includes(slag))
    return svar(400, { fel: 'Ange rapporten, bolaget och om det är rapporten eller presentationen.' });
  const langd = Number(req.headers.get('Content-Length') || 0);
  if (!langd || !req.body) return svar(411, { fel: 'Filens storlek saknas i anropet – ladda om sidan och försök igen.' });
  if (langd % 4) return svar(400, { fel: ANALYS_STOPP.tecken });

  const reader = req.body.getReader();
  const forsta = [];
  let last = 0;
  while (last < ANALYS_BORJAN) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value && value.length) {
      forsta.push(value);
      last += value.length;
    }
  }
  const borjan = new Uint8Array(Math.min(last, ANALYS_BORJAN) & ~3);
  for (let p = 0, i = 0; p < borjan.length; i++) {
    const del = forsta[i].subarray(0, borjan.length - p);
    borjan.set(del, p);
    p += del.length;
  }
  let magi = null;
  if (borjan.length && !osakraTecken(borjan)) {
    try {
      magi = analysMagi(Uint8Array.from(atob(String.fromCharCode(...borjan)), (c) => c.charCodeAt(0)));
    } catch {
      magi = null;
    }
  }
  if (magi !== 'pdf') {
    reader.cancel().catch(() => {});
    return svar(400, { fel: 'Filen är ingen PDF – ladda ned rapporten som PDF hos bolaget och försök igen.' });
  }

  const tid = stockholm();
  const sokvag = `uppladdat/${m[1]}/${rapport}-${slag}.pdf`;
  const filerEnv = { ...env, GITHUB_GREN: env.GITHUB_FILER || 'filer' };
  const r = await laggStromIRepot(filerEnv, sokvag, { reader, forsta, langd }, `Uppladdad ${tid.dag} ${tid.klockslag}: ${rapport} (${slag})`);
  if (r.stopp) return svar(r.stopp === 'lang' ? 413 : r.stopp === 'natet' ? 502 : 400, { fel: ANALYS_STOPP[r.stopp] });
  if (r.status === 422) return svar(409, { fel: `${slag === 'rapport' ? 'Rapporten' : 'Presentationen'} är redan uppladdad – den hämtas av arbetsflödet Rapporter.` });
  if (r.status !== 201) return githubFel(r.status, r.j);

  // Arbetsflödet Rapporter för just den här rapporten (dagen ur rapportens id).
  const d = await fetch(`${env.GITHUB_API || 'https://api.github.com'}/repos/${env.GITHUB_REPO}/dispatches`, {
    method: 'POST',
    headers: { ...githubHuvud(env), 'Content-Type': 'application/json' },
    body: JSON.stringify({ event_type: 'rapporter', client_payload: { bolag, fran: rapport.slice(0, 10), dagar: '1' } }),
  });
  const ut = { rapport, slag, fil: `/filer/${sokvag}`, storlek: r.storlek };
  if (d.status !== 204) return svar(201, { ...ut, varning: 'PDF:en är sparad, men arbetsflödet Rapporter gick inte att starta – den tas av nästa schemalagda hämtning.' });
  return svar(201, ut);
}
