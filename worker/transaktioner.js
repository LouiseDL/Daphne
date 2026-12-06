// Noterat – Workern: POST /api/transaktioner: depåns uppladdade transaktionslistor (transaktioner/).
// Ingången och vägvalet står i worker/index.js.

import YAML from 'yaml';
import { BOLAG_ID, DATUM, VALUTA, stockholm, svar } from './gemensamt.js';
import { laggIRepot, skrivbegaran } from './github.js';
import { text } from './inlaggsdelar.js';

// ---------------------------------------------------------------- Transaktionerna

export const TRANS_TYP = ['kop', 'salj'];
export const TRANS_MAX = 400; // affärer per uppladdning

/** Kontrollerar en uppladdad transaktionslista. Returnerar { data } eller { fel }. Varje affär: datum, bolag (id),
 *  namn, portfolj, typ (kop/salj), antal, kurs, valuta; id = ÅÅÅÅ-MM-DD-bolag (fonden: -globalfond). */
export function byggTransaktioner(in_, tid) {
  const rader = Array.isArray(in_.affarer) ? in_.affarer : [];
  // Perioden listan täcker – frivillig; med den får en lista utan nya affärer ändå en fil, så att
  // Transaktionspåminnelsen vet hur långt depån är avstämd.
  let period = null;
  if (in_.period && typeof in_.period === 'object') {
    const { fran, till } = in_.period;
    if (!DATUM.test(fran || '') || !DATUM.test(till || '')) return { fel: 'Perioden ska ha fran och till som ÅÅÅÅ-MM-DD.' };
    if (fran > till) return { fel: 'Perioden börjar efter sitt slut.' };
    if (till > tid.dag) return { fel: 'Perioden slutar i framtiden.' };
    period = { fran, till };
  }
  if (!rader.length && !period) return { fel: 'Inga affärer att spara.' };
  if (rader.length > TRANS_MAX) return { fel: `Högst ${TRANS_MAX} affärer per uppladdning.` };
  const tal = (v) => {
    if (typeof v === 'number') return Number.isFinite(v) ? v : null;
    const n = Number(String(v ?? '').replace(/\s/g, '').replace(',', '.'));
    return Number.isFinite(n) && String(v ?? '').trim() !== '' ? n : null;
  };
  const affarer = [];
  const ids = new Set();
  for (const [i, r] of rader.entries()) {
    const rad = `Rad ${i + 1}`;
    if (!r || typeof r !== 'object') return { fel: `${rad}: fel form.` };
    if (!DATUM.test(r.datum || '')) return { fel: `${rad}: datum saknas eller är ogiltigt.` };
    if (r.datum > tid.dag) return { fel: `${rad}: datumet ligger i framtiden.` };
    const bolag = text(r.bolag, 60);
    if (!BOLAG_ID.test(bolag)) return { fel: `${rad}: bolaget saknar id.` };
    if (!/^[a-z0-9-]{1,40}$/.test(r.portfolj || '')) return { fel: `${rad}: portföljen saknas.` };
    if (!TRANS_TYP.includes(r.typ)) return { fel: `${rad}: typ ska vara kop eller salj.` };
    const antal = tal(r.antal);
    const kurs = tal(r.kurs);
    if (antal === null || antal <= 0) return { fel: `${rad}: antal saknas.` };
    if (kurs === null || kurs <= 0) return { fel: `${rad}: kurs saknas.` };
    const a = { id: `${r.datum}-${bolag}${r.portfolj === 'pa' ? '' : `-${r.portfolj}`}`, datum: r.datum, bolag, namn: text(r.namn, 120) || bolag, portfolj: r.portfolj, typ: r.typ, antal, kurs };
    if (text(r.valuta, 3) && VALUTA.test(text(r.valuta, 3))) a.valuta = text(r.valuta, 3);
    const belopp = tal(r.belopp);
    if (belopp !== null) a.belopp = Math.abs(belopp);
    // Kontots namn (ISK, KF …) får stå med, men aldrig ett kontonummer – inga kontonummer i repot (CLAUDE.md, regel 7).
    if (text(r.konto, 80) && !/\d{4,}/.test(text(r.konto, 80))) a.konto = text(r.konto, 80);
    if (text(r.not, 300)) a.not = text(r.not, 300);
    if (ids.has(a.id)) return { fel: `${rad}: ${a.namn} ${a.datum} står två gånger i samma portfölj – slå ihop raderna till en affär.` };
    ids.add(a.id);
    affarer.push(a);
  }
  const data = { uppladdad: tid.iso, kalla: text(in_.kalla, 120) || 'inklistrat', antal: affarer.length };
  if (period) data.period = period;
  data.affarer = affarer;
  if (text(in_.not, 300)) data.not = text(in_.not, 300);
  return { data };
}

export function transaktionsfil(data) {
  return `# Uppladdad transaktionslista – sparad av sajten (/transaktioner/). Ändras inte; en rättelse laddas upp på nytt.\n${YAML.stringify(data, { lineWidth: 0 })}`;
}

export async function sparaTransaktioner(req, env, url) {
  const beg = await skrivbegaran(req, env, url, 400_000);
  if (beg.fel) return beg.fel;
  const tid = stockholm();
  const b = byggTransaktioner(beg.in_ || {}, tid);
  if (b.fel) return svar(400, { fel: b.fel });
  const innehall = transaktionsfil(b.data);
  for (let n = 1; n <= 5; n++) {
    const id = `${tid.dag}-${tid.hhmm}${n === 1 ? '' : `-${n}`}`;
    const sokvag = `transaktioner/${id}.yaml`;
    const r = await laggIRepot(env, sokvag, innehall, `Transaktioner ${tid.dag} ${tid.klockslag}: ${b.data.antal ? `${b.data.antal} affärer` : 'inga nya affärer'}${b.data.period ? ` (listan t.o.m. ${b.data.period.till})` : ''}`);
    if (r.status === 201) return svar(201, { id, sokvag, antal: b.data.antal, ids: b.data.affarer.map((a) => a.id), commit: r.j.commit && r.j.commit.sha });
    if (r.status === 422) continue;
    if (r.status === 401) return svar(502, { fel: 'GitHub godtog inte nyckeln – den kan ha gått ut.' });
    if (r.status === 403 || r.status === 404) return svar(502, { fel: 'GitHub-nyckeln får inte skriva i repot noterat (behörigheten Contents: Read and write).' });
    return svar(502, { fel: `GitHub svarade ${r.status}${r.j.message ? `: ${r.j.message}` : ''}.` });
  }
  return svar(409, { fel: 'Det fanns redan en uppladdning samma minut – försök igen om en minut.' });
}
