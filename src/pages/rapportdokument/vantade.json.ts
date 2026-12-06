// Rapporterna som väntas, för Rapportvakten i Workern (worker/rapportvakt.js, rapportvakt): varje rapport i rapportkalendern
// (bevakning/rapporter.yaml) för innehaven som inte är sålda, från i går till en vecka framåt – dagen, klockslaget när
// bolaget angett ett, om datumet är bekräftat, rapportens id (det arbetsflödet Rapporter ger den, scripts/rapporter_hamta.py,
// befintliga()), vad som redan hämtats och om en presentation väntas (inte presentation: false i
// bevakning/kallor/rapporter.yaml). Bolag med hoppa: true och rader som inte är rapporter (en kapitalmarknadsdag) står inte
// med. Workern startar hämtningen när en rapport bör ha kommit men inte finns i repot. Byggs om vid varje bygge.
// Sedan 16 november 2026 också bevakningslistans amerikanska bolag (ticker utan ändelse, rapportdagen ur Börsdata,
// src/lib/bevakningsrapporter.ts) med bevakning: true och presentation: false – vakten letar efter deras rapport på
// kvällen efter den amerikanska stängningen. usa: true för bolag noterade i USA (NYSE, Nasdaq (USA)).
import type { APIRoute } from 'astro';
import { readFileSync } from 'node:fs';
import YAML from 'yaml';
import { getCollection } from 'astro:content';
import { data, idag, iso, plusDagar, dagStart } from '../../lib/data';
import { periodkod, rapporter } from '../../lib/rapportlasning';
import { bevakningsrader } from '../../lib/bevakningsrapporter';
import { bevakningslista } from '../../lib/bevakningslista';

/** En rad i kalendern som är en rapport (kvartal, halvår, bokslut, trading update …), inte en kapitalmarknadsdag. */
const RAPPORT = /\bQ[1-4]\b|\b[1-4]Q\b|\bH[12]\b|\b9M\b|kvartal|halvår|helår|delår|bokslut|årsredovisning|trading|interim|results|full.?year/i;

export const GET: APIRoute = async () => {
  const d = await data();
  const aktiva = new Set(d.innehav.filter((i) => !i.data.salt).map((i) => i.data.bolag_id));
  const USA = /NYSE|Nasdaq \(USA\)/i;
  const usa = new Set(d.innehav.filter((i) => !i.data.salt && USA.test(i.data.bors)).map((i) => i.data.bolag_id));
  let konf: Record<string, { hoppa?: boolean; presentation?: unknown }> = {};
  try {
    konf = YAML.parse(readFileSync('bevakning/kallor/rapporter.yaml', 'utf8'))?.bolag ?? {};
  } catch {
    konf = {};
  }
  // Rapportens id per bolag och period, som arbetsflödet gör det: ett id som redan finns – i rapportlasning/ först, sedan
  // i rapportdokument/ – annars dag-bolag-period. Och vad som hämtats per id.
  const idFor = new Map<string, string>();
  const har = new Map<string, Set<string>>();
  for (const r of await rapporter()) for (const b of r.data.bolag) if (!idFor.has(`${b}|${periodkod(r.data.period ?? '')}`)) idFor.set(`${b}|${periodkod(r.data.period ?? '')}`, r.id);
  for (const x of await getCollection('rapportdokument')) {
    const k = `${x.data.bolag}|${periodkod(x.data.period)}`;
    if (!idFor.has(k)) idFor.set(k, x.data.rapport);
    if (!har.has(x.data.rapport)) har.set(x.data.rapport, new Set());
    har.get(x.data.rapport)!.add(x.data.slag);
  }
  const nu = idag();
  const fran = iso(plusDagar(nu, -1));
  const till = iso(plusDagar(nu, 7));
  const ut = [];
  for (const k of await getCollection('rapporter')) {
    const b = k.data.bolag;
    const dag = iso(dagStart(k.data.datum));
    if (!aktiva.has(b) || dag < fran || dag > till || !RAPPORT.test(k.data.rapport) || konf[b]?.hoppa) continue;
    const pk = periodkod(k.data.rapport);
    const id = idFor.get(`${b}|${pk}`) ?? `${dag}-${b}-${pk}`;
    ut.push({
      bolag: b,
      datum: dag,
      tid: k.data.tid ?? null,
      bekraftad: k.data.bekraftad,
      rapport: id,
      period: k.data.rapport,
      har: [...(har.get(id) ?? [])].sort(),
      presentation: konf[b]?.presentation !== false,
      usa: usa.has(b),
    });
  }
  // Bevakningslistans amerikanska bolag: bara rapporten, och bara på kvällen (worker/rapportvakt.js, VAKT_USA_KVALL).
  const tickrar = new Map((await bevakningslista()).lista.map((x) => [x.id, x.ticker]));
  const sedda = new Set(ut.map((x) => `${x.bolag}|${x.datum}`));
  for (const r of await bevakningsrader()) {
    const b = r.bolag;
    const dag = iso(r.datum);
    const t = String(tickrar.get(b) ?? '').trim();
    if (aktiva.has(b) || !t || /\.[A-Z]{1,3}$/i.test(t) || dag < fran || dag > till || !RAPPORT.test(r.period) || konf[b]?.hoppa || sedda.has(`${b}|${dag}`)) continue;
    const pk = periodkod(r.period);
    const id = idFor.get(`${b}|${pk}`) ?? `${dag}-${b}-${pk}`;
    ut.push({ bolag: b, datum: dag, tid: null, bekraftad: true, rapport: id, period: r.period, har: [...(har.get(id) ?? [])].sort(), presentation: false, usa: true, bevakning: true });
  }
  ut.sort((a, b) => a.datum.localeCompare(b.datum) || String(a.tid ?? '99').localeCompare(String(b.tid ?? '99')) || a.bolag.localeCompare(b.bolag));
  return new Response(JSON.stringify({ byggd: new Date().toISOString(), rapporter: ut }, null, 1) + '\n', {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
