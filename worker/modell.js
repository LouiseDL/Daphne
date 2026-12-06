// Noterat – Workern: POST /api/modell: Excelmodellen (DCF-mallen med Bloomberg-data) jag laddar upp till ett bolag i Djupanalys.
// Ingången och vägvalet står i worker/index.js.

import YAML from 'yaml';
import { ANALYS_BORJAN, ANALYS_MAX, ANALYS_STOPP, analysMagi, osakraTecken } from './analyser.js';
import { BOLAG_ID, stockholm, svar } from './gemensamt.js';
import { githubFel, laggIRepot, laggStromIRepot, skrivkontroll } from './github.js';
import { text } from './inlaggsdelar.js';

// ---------------------------------------------------------------- Excelmodellerna (/api/modell)
//
// Min Excelmodell för ett bolag – DCF-mallen fylld på Bloomberg-terminalen – laddar jag upp på analyslistan när jag tar
// bolaget till Djupanalys, eller senare på Djupanalys-kortet. Det är frivilligt: djupdykningen görs också utan modell,
// och en modell i bolagets mapp i Drive duger lika bra (prompter/djupdykning.md). Webbläsaren skickar filen som base64
// (Content-Type: application/octet-stream) och uppgifterna i adressen:
//   POST /api/modell?bolag=<bolagets id>&namn=<bolagets namn>&fil=<filnamn>
// Två nya filer, och som för allt annat Workern sparar skrivs inget som redan finns över:
//   grenen filer: modeller/<bolag>/ÅÅÅÅ-MM-DD-HHMM.xlsm   Excelfilen – inte i main, så att repot inte växer av den
//   main:         dcf/modeller/<bolag>/ÅÅÅÅ-MM-DD-HHMM.yaml posten som sajten och djupdykningens kö läser
// Filen ska vara en Excelfil (.xlsm eller .xlsx): ändelsen och filens första byte ska stämma. Workern öppnar den aldrig
// – den läses först av djupdykningen (scripts/modell_las.py), som bara läser värdena och aldrig kör makron.
export const MODELL_ANDELSER = ['xlsm', 'xlsx'];

/** Uppgifterna i adressen: bolaget (id), bolagets namn och filens namn. Returnerar dem eller { fel }. */
export function modellUppgifter(p) {
  const bolag = text(p.get('bolag'), 80);
  if (!BOLAG_ID.test(bolag)) return { fel: 'Bolaget saknas – ladda om sidan och försök igen.' };
  const filnamn = text(String(p.get('fil') ?? '').split(/[\\/]/).pop(), 200).replace(/[\r\n\t]+/g, ' ');
  const m = filnamn.match(/\.([a-z0-9]{2,5})$/i);
  const andelse = m ? m[1].toLowerCase() : '';
  if (!filnamn || !MODELL_ANDELSER.includes(andelse)) return { fel: 'Modellen ska vara en Excelfil (.xlsm eller .xlsx).' };
  const namn = text(p.get('namn'), 120).replace(/\s+/g, ' ') || bolag;
  return { bolag, namn, filnamn, andelse };
}

/** Var modellen sparas: Excelfilen i grenen filer och posten i main – samma namn, dagen och klockslaget. */
export function modellSokvagar(u, tid) {
  const id = `${tid.dag}-${tid.hhmm}`;
  return { id, fil: `modeller/${u.bolag}/${id}.${u.andelse}`, post: `dcf/modeller/${u.bolag}/${id}.yaml` };
}

/** Posten i main (dcf/modeller/_om-modeller.md): vilket bolag, när, var filen ligger och vad den hette. */
export function modellPost(m) {
  const d = { bolag: m.bolag, namn: m.namn, uppladdad: m.uppladdad, fil: m.fil, gren: m.gren, filnamn: m.filnamn, storlek: m.storlek };
  const doc = new YAML.Document(d);
  const n = doc.get('uppladdad', true);
  if (YAML.isScalar(n) && typeof n.value === 'string') n.type = 'QUOTE_SINGLE';
  return doc.toString({ lineWidth: 0 });
}

/** Sparar Excelfilen i grenen filer och posten i main. kalla = { reader, forsta, langd } som i laggStromIRepot.
 *  Returnerar { status, data } – det Workern svarar. */
export async function lagraModell(env, u, kalla, tid = stockholm()) {
  const s = modellSokvagar(u, tid);
  const gren = env.GITHUB_FILER || 'filer';
  const r = await laggStromIRepot({ ...env, GITHUB_GREN: gren }, s.fil, kalla, `Modell ${tid.dag} ${tid.klockslag}: ${u.namn} (${u.filnamn})`);
  if (r.stopp) return { status: r.stopp === 'lang' ? 413 : r.stopp === 'natet' ? 502 : 400, data: { fel: ANALYS_STOPP[r.stopp] } };
  if (r.status === 422) return { status: 409, data: { fel: 'En modell för bolaget laddades upp samma minut – vänta en minut och försök igen.' } };
  if (r.status !== 201) return { status: 0, github: r };
  const ut = { id: s.id, bolag: u.bolag, namn: u.namn, fil: s.fil, gren, filnamn: u.filnamn, storlek: r.storlek, klockslag: tid.klockslag, uppladdad: tid.iso };
  const post = modellPost({ bolag: u.bolag, namn: u.namn, uppladdad: tid.iso, fil: s.fil, gren, filnamn: u.filnamn, storlek: r.storlek });
  const p = await laggIRepot(env, s.post, post, `Modell ${tid.dag} ${tid.klockslag}: posten för ${u.namn}`);
  if (p.status !== 201)
    return { status: 201, data: { ...ut, varning: 'Modellen är sparad och djupdykningen hittar den, men den syns inte på sajten förrän posten finns – ladda upp den en gång till om en minut.' } };
  return { status: 201, data: { ...ut, post: s.post } };
}

export async function sparaModell(req, env, url) {
  const k = await skrivkontroll(req, env, url, { typ: 'application/octet-stream', max: Math.ceil(ANALYS_MAX / 3) * 4, forLangt: 'Filen är för stor – högst 20 MB.' });
  if (k) return k;
  const u = modellUppgifter(url.searchParams);
  if (u.fel) return svar(400, { fel: u.fel });
  const langd = Number(req.headers.get('Content-Length') || 0);
  if (!langd || !req.body) return svar(411, { fel: 'Filens storlek saknas i anropet – ladda om sidan och försök igen.' });
  if (langd % 4) return svar(400, { fel: ANALYS_STOPP.tecken });

  // Början av filen, där filtypen står. Resten läses först när den skickas vidare.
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
  if (magi !== 'zip') {
    reader.cancel().catch(() => {});
    return svar(400, { fel: 'Filen är ingen Excelfil – spara modellen som .xlsm i Excel och försök igen.' });
  }

  const r = await lagraModell(env, u, { reader, forsta, langd });
  if (r.github) return githubFel(r.github.status, r.github.j);
  return svar(r.status, r.data);
}
