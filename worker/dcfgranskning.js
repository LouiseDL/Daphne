// Noterat – Workern: POST /api/dcf-granskning: Claudes granskning av en DCF (prompter/dcf-granskning.md).
// Ingången och vägvalet står i worker/index.js.

import YAML from 'yaml';
import * as sok from './sok.js';
import { NYCKEL, PULS_MS, claudeKlart, fyll, kostnadUsd, strom } from './claude.js';
import { BOLAG_ID, ISO_DAG, VALUTA, stockholm, svar } from './gemensamt.js';
import { githubFel, laggIRepot, skrivbegaran } from './github.js';
import { fil } from './inlagg.js';
import { arTal, runda, text } from './inlaggsdelar.js';
/** Samma punkter och bedömningar som src/lib/dcfgranskning.ts. */
export const GRANSKNING_PUNKTER = ['data', 'tillvaxt', 'ebitda', 'marginal', 'ppa', 'capex', 'leasing', 'forvarv', 'rorelsekapital', 'skatt', 'avskrivningar', 'roic', 'aterinvestering', 'avkastningskrav', 'g', 'terminal', 'terminal_roic'];
export const GRANSKNING_BEDOMNING = ['rimligt', 'overvag', 'andra'];
export const GRANSKNING_DRIVARE = ['tillvaxt', 'ebitda', 'marginal', 'ppa', 'capex', 'forvarv', 'rorelsekapital', 'skatt', 'ovriga', 'sbc', 'leasing'];

/** Prompten och svarets schema ur sajtens egna filer – null när filen saknas (sajten har inte byggts med den). */
export async function granskningsPrompt(env, url) {
  const r = await env.ASSETS.fetch(new Request(new URL('/dcf/granskning.json', url.origin)));
  if (!r.ok) return null;
  const k = await r.json().catch(() => null);
  if (!k || !k.prompt || typeof k.prompt.mal !== 'string' || typeof k.prompt.granskning !== 'string' || !k.schema) return null;
  return k;
}

/** Bolagets mål ur sökningen som sidan skickar med: { text, kallor, sokt } eller null. */
export function malUr(v) {
  if (!v || typeof v !== 'object') return null;
  const t = text(v.text, 4000);
  if (!t) return null;
  const kallor = (Array.isArray(v.kallor) ? v.kallor : [])
    .map((k) => ({ url: text(k && k.url, 500), titel: text(k && k.titel, 200) }))
    .filter((k) => /^https?:\/\//.test(k.url))
    .slice(0, 8);
  return { text: t, kallor, sokt: typeof v.sokt === 'string' && ISO_DAG.test(v.sokt) ? v.sokt : null };
}

export async function granskaDcf(req, env, url, ctx) {
  const beg = await skrivbegaran(req, env, url, 400_000, 'Underlaget är för stort.');
  if (beg.fel) return beg.fel;
  const in_ = beg.in_ || {};
  if (!env.ANTHROPIC_API_KEY)
    return svar(503, { fel: 'Claude-nyckeln saknas i Workern – lägg in hemligheten ANTHROPIC_API_KEY i Cloudflare (Workers & Pages → daphne → Settings → Variables and Secrets).' });
  if (in_.steg !== 'mal' && in_.steg !== 'granska') return svar(400, { fel: 'Steget ska vara mal eller granska.' });
  const bolag = typeof in_.bolag === 'string' ? in_.bolag : '';
  if (!BOLAG_ID.test(bolag)) return svar(400, { fel: 'Bolaget saknas.' });
  if (in_.steg === 'granska' && (!in_.underlag || typeof in_.underlag !== 'object' || Array.isArray(in_.underlag))) return svar(400, { fel: 'Underlaget saknas.' });
  const k = await granskningsPrompt(env, url);
  if (!k) return svar(503, { fel: 'Granskningens prompt (/dcf/granskning.json) gick inte att läsa – sajten behöver byggas om.' });
  const namn = text(in_.namn, 120) || bolag;
  const ticker = text(in_.ticker, 20);
  return strom(ctx, () => (in_.steg === 'mal' ? sokMal(env, k, namn, ticker) : granska(env, k, { bolag, namn, ticker, in_ })), Number(env.GRANSKNING_PULS_MS) || PULS_MS);
}

/** Steg 1: bolagets kommunicerade mål, med webbsökning. */
export async function sokMal(env, k, namn, ticker) {
  const idag = stockholm().dag;
  const { delar, anvandning } = await claudeKlart(env, {
    model: k.modell,
    max_tokens: 8000,
    output_config: { effort: k.insats_mal || 'low' },
    tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: k.sokningar || 5 }],
    messages: [{ role: 'user', content: fyll(k.prompt.mal, { bolag: namn, ticker: ticker || 'okänd', idag }) }],
  });
  // Svaret är texten efter den sista sökningen (före den står "jag söker …"); källorna är citaten, annars de första träffarna.
  const sista = delar.reduce((s, d, i) => (d && d.type === 'web_search_tool_result' ? i : s), -1);
  const textdelar = delar.slice(sista + 1).filter((d) => d && d.type === 'text');
  const kallor = [];
  const lagg = (u, titel) => {
    if (typeof u === 'string' && /^https?:\/\//.test(u) && !kallor.some((x) => x.url === u) && kallor.length < 8) kallor.push({ url: u.slice(0, 500), titel: text(titel, 200) || u.slice(0, 200) });
  };
  for (const d of textdelar) for (const c of Array.isArray(d.citations) ? d.citations : []) lagg(c && c.url, c && c.title);
  if (!kallor.length)
    for (const d of delar) if (d && d.type === 'web_search_tool_result' && Array.isArray(d.content)) for (const r of d.content.slice(0, 3)) lagg(r && r.url, r && r.title);
  const t = textdelar
    .map((d) => d.text)
    .join('')
    .trim();
  return { mal: { text: t.slice(0, 4000) || 'Sökningen gav inget svar.', kallor, sokt: idag }, kostnad: { usd: kostnadUsd(k.modell, anvandning), sokningar: anvandning.sokningar } };
}

/** Claudes svar rensat: bara kända punkter och bedömningar, korta texter, tal som är tal. */
export function rensaGranskning(j) {
  const sedda = new Set();
  const punkter = [];
  for (const p of Array.isArray(j && j.punkter) ? j.punkter : []) {
    if (!p || !GRANSKNING_PUNKTER.includes(p.id) || sedda.has(p.id)) continue;
    sedda.add(p.id);
    punkter.push({
      id: p.id,
      bedomning: GRANSKNING_BEDOMNING.includes(p.bedomning) ? p.bedomning : 'overvag',
      kommentar: text(p.kommentar, 600),
      forslag: text(p.forslag, 400),
      // Historiken och de härledda raderna har inga rutor att fylla i.
      nya_varden: ['data', 'avskrivningar', 'roic', 'aterinvestering'].includes(p.id)
        ? []
        : (Array.isArray(p.nya_varden) ? p.nya_varden : []).filter((x) => arTal(x) && Math.abs(x) <= 1000).map((x) => runda(x, 2)).slice(0, 10),
      historik: text(p.historik, 400),
    });
  }
  // Punkterna i sidans ordning.
  punkter.sort((a, b) => GRANSKNING_PUNKTER.indexOf(a.id) - GRANSKNING_PUNKTER.indexOf(b.id));
  const mal = j && j.mal && typeof j.mal === 'object' ? j.mal : {};
  return {
    sammanfattning: text(j && j.sammanfattning, 600),
    maste_tro: (Array.isArray(j && j.maste_tro) ? j.maste_tro : []).map((m) => text(m, 300)).filter(Boolean).slice(0, 3),
    mal: { text: text(mal.text, 800), kalla: text(mal.kalla, 400), datum: text(mal.datum, 10) },
    punkter,
  };
}

/** Antagandena som granskades, ur sidans underlag – drivarna år 1–10 och talen, avrundade. */
export function granskadeAntaganden(a) {
  if (!a || typeof a !== 'object') return null;
  const ut = {};
  if (a.marginalrad === 'EBIT' || a.marginalrad === 'EBITA') ut.marginalrad = a.marginalrad;
  const drivare = {};
  for (const d of GRANSKNING_DRIVARE) {
    const v = a.drivare && a.drivare[d];
    if (Array.isArray(v) && v.length && v.every(arTal)) drivare[d] = v.slice(0, 10).map((x) => runda(x, 2));
  }
  if (Object.keys(drivare).length) ut.drivare = drivare;
  for (const f of ['avkastningskrav', 'laneranta', 'g', 'terminal_roic']) if (arTal(a[f])) ut[f] = runda(a[f], 2);
  if (a.terminal === 1 || a.terminal === 2) ut.terminal = a.terminal;
  return Object.keys(ut).length ? ut : null;
}

/** Granskningen som YAML: drivarna och talen på en rad var, tiden och datumen som text. */
export function granskningsFil(g) {
  const doc = new YAML.Document(g);
  const drivare = doc.getIn(['antaganden', 'drivare'], true);
  if (YAML.isMap(drivare)) for (const par of drivare.items) if (YAML.isSeq(par.value)) par.value.flow = true;
  const punkter = doc.get('punkter', true);
  if (YAML.isSeq(punkter))
    for (const p of punkter.items) {
      const v = YAML.isMap(p) ? p.get('nya_varden', true) : null;
      if (YAML.isSeq(v)) v.flow = true;
    }
  for (const sok of [['skriven'], ['mal', 'datum'], ['mal', 'sokt']]) {
    const n = doc.getIn(sok, true);
    if (YAML.isScalar(n) && typeof n.value === 'string') n.type = 'QUOTE_SINGLE';
  }
  return doc.toString({ lineWidth: 0, flowCollectionPadding: false });
}

/** Steg 2: granskningen – Claude svarar i schemat; svaret sparas i repot och går tillbaka till sidan. */
export async function granska(env, k, { bolag, namn, ticker, in_ }) {
  const tid = stockholm();
  const mal = malUr(in_.mal);
  const u = in_.underlag;
  const fraga = [
    `Bolag: ${namn}${ticker ? ` (${ticker})` : ''}. I dag: ${tid.dag}.`,
    '',
    mal
      ? `Bolagets mål – webbsökning ${mal.sokt || 'nyligen'}:\n${mal.text}${mal.kallor.length ? `\nKällor:\n${mal.kallor.map((x) => `- ${x.titel}: ${x.url}`).join('\n')}` : ''}`
      : 'Bolagets mål: ingen sökning gjord – jämför inte med bolagets mål.',
    '',
    'Underlag (JSON):',
    JSON.stringify(u),
  ].join('\n');
  const { svar: s, delar, anvandning } = await claudeKlart(env, {
    model: k.modell,
    max_tokens: k.max_tokens || 20000,
    output_config: { effort: k.insats || 'medium', format: { type: 'json_schema', schema: k.schema } },
    system: k.prompt.granskning,
    messages: [{ role: 'user', content: fraga }],
  });
  if (s && s.stop_reason === 'max_tokens') return { fel: 'Claudes svar blev för långt – höj max_tokens i prompten (prompter/dcf-granskning.md) eller sänk insatsen.' };
  if (s && s.stop_reason === 'refusal') return { fel: 'Claude avböjde att granska underlaget.' };
  let j;
  try {
    j = JSON.parse(
      delar
        .filter((d) => d && d.type === 'text')
        .map((d) => d.text)
        .join(''),
    );
  } catch {
    return { fel: 'Claudes svar gick inte att läsa som JSON – försök igen.' };
  }
  const g = rensaGranskning(j);
  if (!g.punkter.length) return { fel: 'Claudes svar saknade punkter – försök igen.' };
  const fore = in_.kostnad_mal && typeof in_.kostnad_mal === 'object' ? in_.kostnad_mal : {};
  const usd = kostnadUsd(k.modell, anvandning);
  const sokningar = anvandning.sokningar + (arTal(fore.sokningar) ? Math.max(0, Math.round(fore.sokningar)) : 0);
  const res = u.resultat && typeof u.resultat === 'object' ? u.resultat : {};
  const kursIn = u.kurs && typeof u.kurs === 'object' ? u.kurs : {};
  const valuta = text(u.bolag && u.bolag.kursvaluta, 3).toUpperCase();
  const ant = granskadeAntaganden(u.antaganden);
  const fil = {
    bolag,
    namn,
    skriven: tid.iso,
    prompt: String(k.version || ''),
    modell: k.modell,
    nyckel: typeof in_.nyckel === 'string' && NYCKEL.test(in_.nyckel) ? in_.nyckel : '',
    varde: arTal(res.varde_per_aktie) ? runda(res.varde_per_aktie, 2) : null,
    kurs: arTal(kursIn.kurs) ? runda(kursIn.kurs, 2) : null,
    valuta: VALUTA.test(valuta) ? valuta : null,
    ...(ant ? { antaganden: ant } : {}),
    sammanfattning: g.sammanfattning,
    maste_tro: g.maste_tro,
    mal: { ...g.mal, sokt: mal ? mal.sokt : null, kallor: mal ? mal.kallor : [], sokning: mal ? mal.text : '' },
    punkter: g.punkter,
    kostnad: { usd: usd === null ? null : runda(usd + (arTal(fore.usd) ? Math.max(0, fore.usd) : 0), 3), sokningar },
  };
  const innehall = granskningsFil(fil);
  for (let n = 1; n <= 5; n++) {
    const id = `${tid.dag}-${tid.hhmm}${n === 1 ? '' : `-${n}`}`;
    const sokvag = `dcf/granskning/${bolag}/${id}.yaml`;
    const r = await laggIRepot(env, sokvag, innehall, `DCF-granskning ${bolag} ${tid.dag} ${tid.klockslag}`);
    if (r.status === 201) return { granskning: fil, id, sokvag, commit: r.j.commit && r.j.commit.sha };
    if (r.status === 422) continue;
    // Granskningen är klar men gick inte att spara: sidan visar den ändå, med en varning.
    const f = await githubFel(r.status, r.j).json();
    return { granskning: fil, varning: `Granskningen kunde inte sparas i repot (${f.fel}) – den syns bara i den här webbläsaren.` };
  }
  return { granskning: fil, varning: 'Det fanns redan granskningar med samma tid – den här syns bara i den här webbläsaren.' };
}
