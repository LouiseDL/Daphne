// Noterat – Workern: POST /api/motesforberedelse: frågeguiden inför ett möte (prompter/motesforberedelse.md).
// Ingången och vägvalet står i worker/index.js.

import YAML from 'yaml';
import * as sok from './sok.js';
import { PULS_MS, claudeKlart, fyll, kostnadUsd, strom } from './claude.js';
import { BOLAG_ID, stockholm, svar } from './gemensamt.js';
import { laggIRepot, skrivbegaran } from './github.js';
import { fil } from './inlagg.js';
import { text } from './inlaggsdelar.js';

// ---------------------------------------------------------------- Förbered möte

// Knappen Förbered möte på bolagssidan (prompten i prompter/motesforberedelse.md, som bygget lägger i
// /motesforberedelse.json): sidan skickar bolagets underlag – rollen på bevakningslistan och varför, Läget i mitt huvud,
// Gillar · Gillar inte, frågorna kvar, rapporterna och tesens punkter – och frivilligt vad jag vill fokusera på. Claude
// skriver frågeguiden (med några webbsökningar om det senaste), och Workern sparar den i
// motesforberedelser/ÅÅÅÅ/ÅÅÅÅ-MM-DD-HHMM-<bolag>.md och skickar texten till sidan. Strömmas som granskningen.

/** Förberedelsens prompt ur sajtens egna filer – null när filen saknas (sajten har inte byggts med den). */
export async function forberedelsePrompt(env, url) {
  const r = await env.ASSETS.fetch(new Request(new URL('/motesforberedelse.json', url.origin)));
  if (!r.ok) return null;
  const k = await r.json().catch(() => null);
  if (!k || typeof k.prompt !== 'string' || !k.modell) return null;
  return k;
}

export async function forberedMote(req, env, url, ctx) {
  const beg = await skrivbegaran(req, env, url, 200_000, 'Underlaget är för stort.');
  if (beg.fel) return beg.fel;
  const in_ = beg.in_ || {};
  if (!env.ANTHROPIC_API_KEY)
    return svar(503, { fel: 'Claude-nyckeln saknas i Workern – lägg in hemligheten ANTHROPIC_API_KEY i Cloudflare (Workers & Pages → daphne → Settings → Variables and Secrets).' });
  const bolag = typeof in_.bolag === 'string' ? in_.bolag : '';
  if (!BOLAG_ID.test(bolag)) return svar(400, { fel: 'Bolaget saknas.' });
  if (!in_.underlag || typeof in_.underlag !== 'object' || Array.isArray(in_.underlag)) return svar(400, { fel: 'Underlaget saknas.' });
  const k = await forberedelsePrompt(env, url);
  if (!k) return svar(503, { fel: 'Förberedelsens prompt (/motesforberedelse.json) gick inte att läsa – sajten behöver byggas om.' });
  const namn = text(in_.namn, 120) || bolag;
  const fokus = text(in_.fokus, 800);
  return strom(ctx, () => forbered(env, k, { bolag, namn, fokus, underlag: in_.underlag }), Number(env.GRANSKNING_PULS_MS) || PULS_MS);
}

/** Förberedelsen som Markdown med YAML-huvud (motesforberedelser/_om-motesforberedelser.md). */
export function forberedelseFil(f) {
  const huvud = { bolag: f.bolag, namn: f.namn, datum: f.datum, skriven: f.skriven, titel: `Inför mötet med ${f.namn}`, version: f.version, modell: f.modell };
  if (f.fokus) huvud.fokus = f.fokus;
  if (f.kostnad_usd != null) huvud.kostnad_usd = f.kostnad_usd;
  if (f.sokningar) huvud.sokningar = f.sokningar;
  const doc = new YAML.Document(huvud);
  for (const k of ['skriven', 'datum']) {
    const n = doc.get(k, true);
    if (YAML.isScalar(n) && typeof n.value === 'string') n.type = 'QUOTE_SINGLE';
  }
  return `---\n${doc.toString({ lineWidth: 0 })}---\n${f.text.trim()}\n`;
}

/** Claude skriver frågeguiden; den sparas i repot och går tillbaka till sidan. */
export async function forbered(env, k, { bolag, namn, fokus, underlag }) {
  const tid = stockholm();
  const fraga = fyll(k.prompt, {
    bolag: namn,
    idag: tid.dag,
    fokus: fokus || 'inget särskilt – välj det som betyder mest för caset',
    underlag: JSON.stringify(underlag, null, 1).slice(0, 80_000),
  });
  const sok = Number(k.sokningar) > 0 ? [{ type: 'web_search_20250305', name: 'web_search', max_uses: Number(k.sokningar) }] : null;
  const { svar: s, delar, anvandning } = await claudeKlart(env, {
    model: k.modell,
    max_tokens: Number(k.max_tokens) || 8000,
    output_config: { effort: k.insats || 'medium' },
    ...(sok ? { tools: sok } : {}),
    messages: [{ role: 'user', content: fraga }],
  });
  if (s && s.stop_reason === 'max_tokens') return { fel: 'Claudes svar blev för långt – höj max_tokens i prompten (prompter/motesforberedelse.md).' };
  // Guiden är texten efter den sista sökningen (före den står "jag söker …").
  const sista = delar.reduce((x, d, i) => (d && d.type === 'web_search_tool_result' ? i : x), -1);
  const guide = delar
    .slice(sista + 1)
    .filter((d) => d && d.type === 'text')
    .map((d) => d.text)
    .join('')
    .trim();
  if (!guide) return { fel: 'Claude gav ingen frågeguide – försök igen om en stund.' };
  const usd = kostnadUsd(k.modell, anvandning);
  const fil = forberedelseFil({ bolag, namn, datum: tid.dag, skriven: tid.iso, version: String(k.version || ''), modell: k.modell, fokus, kostnad_usd: usd, sokningar: anvandning.sokningar, text: guide });
  const sokvag = `motesforberedelser/${tid.dag.slice(0, 4)}/${tid.dag}-${tid.hhmm}-${bolag}.md`;
  const r = await laggIRepot(env, sokvag, fil, `Mötesförberedelse ${tid.dag} ${tid.klockslag}: ${namn}`);
  const sparad = r.status === 201;
  return {
    text: guide,
    sokvag: sparad ? sokvag : null,
    varning: sparad ? null : `Frågeguiden kunde inte sparas i repot (GitHub svarade ${r.status}) – kopiera den härifrån.`,
    kostnad: { usd, sokningar: anvandning.sokningar },
  };
}
