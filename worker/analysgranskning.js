// Noterat – Workern: POST /api/analysgranskning: Sparringpartnerns granskning av analysen i Analysdatabanken (prompter/analysgranskning.md).
// Ingången och vägvalet står i worker/index.js.

import YAML from 'yaml';
import * as sok from './sok.js';
import { NYCKEL, PULS_MS, claudeKlart, fyll, kostnadUsd, strom } from './claude.js';
import { BOLAG_ID, DAGBOK_ID, DATABANK_LANG, DATABANK_UTKAST, stockholm, svar } from './gemensamt.js';
import { laggIRepot, skrivbegaran } from './github.js';
import { fil } from './inlagg.js';
import { text } from './inlaggsdelar.js';

// ---------------------------------------------------------------- Granska analysen (Analysdatabanken)

// Knappen Granska på /analysdatabank/<bolag>/ (prompten i prompter/analysgranskning.md, som bygget lägger i
// /analysdatabank/granskning.json): sidan skickar analysen som den står i rutan – sparad eller inte – och underlaget
// (djupdykningens slutsats, uppsida, nedsida och avbrottsvillkor, mina röda och gröna markeringar, kursen och förra
// granskningen). Sparringpartnern granskar den som djävulens advokat; svaret börjar med raden DOM: redo|nastan|inte,
// som Workern tar bort och sparar i huvudet. Granskningen sparas i analysdatabank/granskning/ och går tillbaka till sidan.
// Strömmas som DCF-granskningen.
export const GRANSKNING_DOM = ['redo', 'nastan', 'inte'];

export async function analysgranskningPrompt(env, url) {
  const r = await env.ASSETS.fetch(new Request(new URL('/analysdatabank/granskning.json', url.origin)));
  if (!r.ok) return null;
  const k = await r.json().catch(() => null);
  if (!k || typeof k.prompt !== 'string' || !k.modell) return null;
  return k;
}

export async function granskaAnalys(req, env, url, ctx) {
  const beg = await skrivbegaran(req, env, url, 300_000, 'Analysen och underlaget är för stora.');
  if (beg.fel) return beg.fel;
  const in_ = beg.in_ || {};
  if (!env.ANTHROPIC_API_KEY)
    return svar(503, { fel: 'Claude-nyckeln saknas i Workern – lägg in hemligheten ANTHROPIC_API_KEY i Cloudflare (Workers & Pages → daphne → Settings → Variables and Secrets).' });
  const bolag = typeof in_.bolag === 'string' ? in_.bolag : '';
  if (!BOLAG_ID.test(bolag)) return svar(400, { fel: 'Bolaget saknas.' });
  if (!DATABANK_UTKAST.test(in_.utkast || '')) return svar(400, { fel: 'Utkastet saknas.' });
  const analys = text(in_.text, DATABANK_LANG);
  if (analys.length < 200) return svar(400, { fel: 'Analysen är för kort att granska.' });
  const granskad = DAGBOK_ID.test(in_.granskad || '') || DATABANK_UTKAST.test(in_.granskad || '') ? in_.granskad : 'osparad';
  const k = await analysgranskningPrompt(env, url);
  if (!k) return svar(503, { fel: 'Granskningens prompt (/analysdatabank/granskning.json) gick inte att läsa – sajten behöver byggas om.' });
  const underlag = in_.underlag && typeof in_.underlag === 'object' && !Array.isArray(in_.underlag) ? in_.underlag : {};
  const fall = {
    bolag,
    namn: text(in_.namn, 120) || bolag,
    utkast: in_.utkast,
    granskad,
    nyckel: NYCKEL.test(in_.nyckel || '') ? in_.nyckel : null,
    fokus: text(in_.fokus, 800),
    analys,
    underlag,
  };
  return strom(ctx, () => granskaAnalysen(env, k, fall), Number(env.GRANSKNING_PULS_MS) || PULS_MS);
}

/** Granskningen som Markdown med YAML-huvud (analysdatabank/_om-analysdatabanken.md). */
export function analysgranskningFil(g) {
  const huvud = { bolag: g.bolag, namn: g.namn, datum: g.datum, skriven: g.skriven, utkast: g.utkast, granskad: g.granskad };
  if (g.nyckel) huvud.nyckel = g.nyckel;
  if (g.dom) huvud.dom = g.dom;
  if (g.fokus) huvud.fokus = g.fokus;
  huvud.version = g.version;
  huvud.modell = g.modell;
  if (g.kostnad_usd != null) huvud.kostnad_usd = g.kostnad_usd;
  if (g.sokningar) huvud.sokningar = g.sokningar;
  const doc = new YAML.Document(huvud);
  for (const k of ['skriven', 'datum', 'nyckel']) {
    const n = doc.get(k, true);
    if (YAML.isScalar(n) && typeof n.value === 'string') n.type = 'QUOTE_SINGLE';
  }
  return `---\n${doc.toString({ lineWidth: 0 })}---\n${g.text.trim()}\n`;
}

/** Svarets första rad: DOM: redo|nastan|inte – domen och resten av texten. */
export function domUr(t) {
  const m = /^\s*DOM:\s*(redo|n[aä]stan|inte)\b[^\n]*\n+/i.exec(t);
  if (!m) return { dom: null, text: t.trim() };
  const dom = m[1].toLowerCase().replace('ä', 'a');
  return { dom: GRANSKNING_DOM.includes(dom) ? dom : null, text: t.slice(m[0].length).trim() };
}

export async function granskaAnalysen(env, k, f) {
  const tid = stockholm();
  const fraga = fyll(k.prompt, {
    bolag: f.namn,
    idag: tid.dag,
    fokus: f.fokus || 'inget särskilt – välj det som betyder mest för caset',
    analys: f.analys,
    underlag: JSON.stringify(f.underlag, null, 1).slice(0, 60_000),
  });
  const sok = Number(k.sokningar) > 0 ? [{ type: 'web_search_20250305', name: 'web_search', max_uses: Number(k.sokningar) }] : null;
  const { svar: s, delar, anvandning } = await claudeKlart(env, {
    model: k.modell,
    max_tokens: Number(k.max_tokens) || 10000,
    output_config: { effort: k.insats || 'high' },
    ...(sok ? { tools: sok } : {}),
    messages: [{ role: 'user', content: fraga }],
  });
  if (s && s.stop_reason === 'max_tokens') return { fel: 'Claudes svar blev för långt – höj max_tokens i prompten (prompter/analysgranskning.md).' };
  const sista = delar.reduce((x, d, i) => (d && d.type === 'web_search_tool_result' ? i : x), -1);
  const ra = delar
    .slice(sista + 1)
    .filter((d) => d && d.type === 'text')
    .map((d) => d.text)
    .join('')
    .trim();
  if (!ra) return { fel: 'Sparringpartnern gav ingen granskning – försök igen om en stund.' };
  const { dom, text: granskning } = domUr(ra);
  const usd = kostnadUsd(k.modell, anvandning);
  const fil = analysgranskningFil({
    bolag: f.bolag,
    namn: f.namn,
    datum: tid.dag,
    skriven: tid.iso,
    utkast: f.utkast,
    granskad: f.granskad,
    nyckel: f.nyckel,
    dom,
    fokus: f.fokus,
    version: String(k.version || ''),
    modell: k.modell,
    kostnad_usd: usd,
    sokningar: anvandning.sokningar,
    text: granskning,
  });
  // Två granskningar samma minut: nästa lediga nummer (-2, -3).
  let sokvag = '';
  let r = { status: 0 };
  for (let n = 1; n <= 3; n++) {
    sokvag = `analysdatabank/granskning/${tid.dag.slice(0, 4)}/${tid.dag}-${tid.hhmm}-${f.bolag}${n > 1 ? `-${n}` : ''}.md`;
    r = await laggIRepot(env, sokvag, fil, `Analysgranskning ${tid.dag} ${tid.klockslag}: ${f.namn}`);
    if (r.status !== 422) break;
  }
  const sparad = r.status === 201;
  return {
    text: granskning,
    dom,
    skriven: tid.iso,
    sokvag: sparad ? sokvag : null,
    varning: sparad ? null : `Granskningen kunde inte sparas i repot (GitHub svarade ${r.status}) – kopiera den härifrån.`,
    kostnad: { usd, sokningar: anvandning.sokningar },
  };
}
