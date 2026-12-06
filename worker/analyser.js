// Noterat – Workern: POST /api/analys: egna analyser bifogade på skrivsidan – originalet och analysens sida.
// Ingången och vägvalet står i worker/index.js.

import YAML from 'yaml';
import { BOLAG_ID, stockholm, svar } from './gemensamt.js';
import { filerIMapp, githubFel, laggIRepot, laggStromIRepot, skrivkontroll } from './github.js';
import { slug } from './inlagg.js';
import { text } from './inlaggsdelar.js';

// ---------------------------------------------------------------- Analyserna
//
// En egen analys – Word, PowerPoint, Excel eller PDF – som bifogas på skrivsidan när en affär loggas eller
// kompletteras, så att texten kan hänvisa till analysen i stället för att skriva av den. Webbläsaren skickar filen
// som base64 (Content-Type: application/octet-stream) och uppgifterna i adressen:
//   POST /api/analys?namn=<filnamn>&bolag=<bolagets id>&bolagnamn=<namn>&titel=<titel>
// Filtypen avgörs av filens första byte och ska stämma med ändelsen. Resten går vidare till GitHub bit för bit,
// utan att hela filen hålls i minnet och med lite processortid. Varje bit kontrolleras så att den bara innehåller
// skrivbara ASCII-tecken utan " och \ – då kan den aldrig ändra anropets JSON, bara bli ogiltig base64 som GitHub
// avvisar. Två nya filer, och som för allt annat Workern sparar skrivs inget som redan finns över:
//   public/analyser/uppladdade/ÅÅÅÅ/<id>.<ändelse>  originalet – sajten serverar det, och det ändras aldrig
//   analyser/<bolag>/<id>.md                          analysens sida med status: uppladdad – texten saknas än
// Id:t är bolaget, titeln och dagen (valmet-sotp-2026-10-30). Veckokörningen läser in texten
// (scripts/analys_import.py --uppladdade) och för in analysen i Tes-banken; sidan /analyser/<id>/ behåller
// adressen, så länken i dagboken håller.
export const ANALYS_MAX = 20 * 1024 * 1024; // byte – Cloudflare serverar filer upp till 25 MiB
export const ANALYS_TYPER = {
  pdf: { magi: 'pdf', format: 'PDF' },
  docx: { magi: 'zip', format: 'Word' },
  doc: { magi: 'ole', format: 'Word' },
  pptx: { magi: 'zip', format: 'PowerPoint' },
  ppt: { magi: 'ole', format: 'PowerPoint' },
  xlsx: { magi: 'zip', format: 'Excel' },
  xlsm: { magi: 'zip', format: 'Excel' },
};
export const ANALYS_BORJAN = 1368; // base64-tecken (1 026 byte) som läses först – där står filtypen
export const ANALYS_STOPP = {
  lang: 'Filen är större än anropet angav – högst 20 MB.',
  kort: 'Filen kom inte fram hel – försök igen.',
  tecken: 'Filen gick inte att läsa – ladda om sidan och försök igen.',
  natet: 'GitHub gick inte att nå – försök igen om en stund.',
};

/** Filtypen ur de första byten: zip (docx, pptx, xlsx), ole (doc, ppt) eller pdf – annars null. */
export function analysMagi(b) {
  if (b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04) return 'zip';
  const ole = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
  if (b.length >= 8 && ole.every((x, i) => b[i] === x)) return 'ole';
  // PDF: %PDF- inom den första kilobyten (en del program skriver något före).
  const n = Math.min(b.length, 1024);
  for (let i = 0; i + 5 <= n; i++) if (b[i] === 0x25 && b[i + 1] === 0x50 && b[i + 2] === 0x44 && b[i + 3] === 0x46 && b[i + 4] === 0x2d) return 'pdf';
  return null;
}

/** Finns något i biten som inte hör hemma i base64 och skulle kunna ändra ett JSON-anrop – " eller \, ett styrtecken
 *  eller en byte över ASCII? Fyra byte i taget (ett 32-bitarsord) och byte för byte bara där något kan finnas, så
 *  att en fil på 20 MB kostar några millisekunder. */
export function osakraTecken(b) {
  const dalig = (c) => c === 0x22 || c === 0x5c || c < 0x20 || c > 0x7e;
  let i = 0;
  const huvud = Math.min(b.length, (4 - (b.byteOffset & 3)) & 3);
  for (; i < huvud; i++) if (dalig(b[i])) return true;
  const n = (b.length - i) >> 2;
  if (n > 0) {
    const v = new Uint32Array(b.buffer, b.byteOffset + i, n);
    for (let k = 0; k < n; k++) {
      const w = v[k];
      const q = w ^ 0x22222222; // en byte som är " blir noll
      const s = w ^ 0x5c5c5c5c; // en byte som är \ blir noll
      if ((((q - 0x01010101) & ~q) | ((s - 0x01010101) & ~s) | (w - 0x20202020) | w) & 0x80808080) {
        const p = i + k * 4;
        if (dalig(b[p]) || dalig(b[p + 1]) || dalig(b[p + 2]) || dalig(b[p + 3])) return true;
      }
    }
    i += n * 4;
  }
  for (; i < b.length; i++) if (dalig(b[i])) return true;
  return false;
}

/** Uppgifterna i adressen: filnamnet (med ändelsen), bolaget och titeln. Returnerar dem eller { fel }. */
export function analysUppgifter(p) {
  const namn = text(String(p.get('namn') ?? '').split(/[\\/]/).pop(), 200).replace(/[\r\n\t]+/g, ' ');
  const m = namn.match(/\.([a-z0-9]{2,5})$/i);
  const andelse = m ? m[1].toLowerCase() : '';
  if (!namn || !Object.hasOwn(ANALYS_TYPER, andelse)) return { fel: 'Bara Word, PowerPoint, Excel och PDF kan bifogas (.docx, .doc, .pptx, .ppt, .xlsx, .xlsm eller .pdf).' };
  const bolag = text(p.get('bolag'), 80);
  const bolagId = BOLAG_ID.test(bolag) ? bolag : slug(bolag);
  if (!bolagId) return { fel: 'Välj bolaget först – analysen sparas under bolaget.' };
  const titel =
    (text(p.get('titel'), 120) || namn.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/_+/g, ' '))
      .replace(/\s+/g, ' ')
      .trim() || 'Analys';
  return { namn, andelse, typ: ANALYS_TYPER[andelse], bolagId, bolagNamn: text(p.get('bolagnamn'), 120) || bolag, titel };
}

/** Analysens id: bolaget, titeln och dagen – valmet-sotp-2026-10-30; n > 1 ger -2, -3 … Börjar titeln redan med
 *  bolaget (eller dess första ord, som Lagercrantz för lagercrantz-group) läggs det inte till en gång till. */
export function analysId(bolagId, titel, dag, n = 1) {
  const t = slug(titel) || 'analys';
  const forsta = bolagId.split('-')[0];
  const borjarMedBolaget = [bolagId, forsta.length >= 3 ? forsta : bolagId].some((b) => t === b || t.startsWith(`${b}-`));
  const bas = (borjarMedBolaget ? t : `${bolagId}-${t}`).slice(0, 60).replace(/-+$/, '');
  return `${bas}-${dag}${n > 1 ? `-${n}` : ''}`;
}

/** Analysens sida, analyser/<bolag>/<id>.md: bara YAML-huvudet – texten läses in vid veckokörningen. */
export function analysSida(a) {
  const d = {
    titel: a.titel,
    bolag: a.bolagNamn,
    bolag_id: a.bolagId,
    datum: a.dag,
    typ: a.format,
    original: { namn: a.namn, url: a.original },
    status: 'uppladdad',
    kalla: 'sajten',
    uppladdad: a.iso,
    storlek: a.storlek,
    not: `Uppladdad på sajten ${a.dag} – texten läses in och förs in i Tes-banken vid veckokörningen.`,
  };
  return `---\n${YAML.stringify(d, { lineWidth: 0 })}---\n`;
}

export async function sparaAnalys(req, env, url) {
  const k = await skrivkontroll(req, env, url, { typ: 'application/octet-stream', max: Math.ceil(ANALYS_MAX / 3) * 4, forLangt: 'Filen är för stor – högst 20 MB.' });
  if (k) return k;
  const u = analysUppgifter(url.searchParams);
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
  if (magi !== u.typ.magi) {
    reader.cancel().catch(() => {});
    const vad = { zip: 'en Office-fil', ole: 'en äldre Office-fil', pdf: 'en PDF' }[magi];
    return svar(400, { fel: magi ? `Filen heter .${u.andelse} men är ${vad} – spara den som ${u.typ.format} och försök igen.` : 'Filen gick inte att läsa som Word, PowerPoint, Excel eller PDF.' });
  }

  // Ett ledigt id: varken originalet eller sidan får finnas (filer skrivs aldrig över).
  const tid = stockholm();
  const ar = tid.dag.slice(0, 4);
  const [uppl, sidor] = await Promise.all([filerIMapp(env, `public/analyser/uppladdade/${ar}`), filerIMapp(env, `analyser/${u.bolagId}`)]);
  for (const f of [uppl, sidor])
    if (!f.namn) {
      reader.cancel().catch(() => {});
      return githubFel(f.status, f.j);
    }
  let id = null;
  for (let n = 1; n <= 20 && !id; n++) {
    const kand = analysId(u.bolagId, u.titel, tid.dag, n);
    if (!sidor.namn.has(`${kand}.md`) && ![...uppl.namn].some((x) => x.startsWith(`${kand}.`))) id = kand;
  }
  if (!id) {
    reader.cancel().catch(() => {});
    return svar(409, { fel: 'Det finns redan många analyser med samma titel i dag – ge filen ett annat namn.' });
  }

  const original = `public/analyser/uppladdade/${ar}/${id}.${u.andelse}`;
  const r = await laggStromIRepot(env, original, { reader, forsta, langd }, `Analys ${tid.dag} ${tid.klockslag}: ${u.namn} (${u.bolagId})`);
  if (r.stopp) return svar(r.stopp === 'lang' ? 413 : r.stopp === 'natet' ? 502 : 400, { fel: ANALYS_STOPP[r.stopp] });
  if (r.status === 422) return svar(409, { fel: 'Det fanns redan en fil med samma namn – försök igen om en minut.' });
  if (r.status !== 201) return githubFel(r.status, r.j);

  const ut = { id, sida: `/analyser/${id}/`, original: original.slice('public'.length), titel: u.titel, format: u.typ.format, storlek: r.storlek, commit: r.j.commit && r.j.commit.sha };
  const sida = analysSida({ ...u, format: u.typ.format, dag: tid.dag, iso: tid.iso, original: ut.original, storlek: r.storlek });
  const s = await laggIRepot(env, `analyser/${u.bolagId}/${id}.md`, sida, `Analys ${tid.dag} ${tid.klockslag}: sidan för ${id}`);
  if (s.status !== 201) return svar(201, { ...ut, varning: 'Originalet är sparat, men analysens sida kunde inte skapas – den skapas vid veckokörningen.' });
  return svar(201, ut);
}
