// Noterat – Workern: Rapportvakten (schemalagd, varje minut): startar arbetsflödet Rapporter när en väntad rapport bör ha kommit.
// Ingången och vägvalet står i worker/index.js.

import { stockholm, svar } from './gemensamt.js';
import { githubAdress, githubHuvud } from './github.js';

// ---------------------------------------------------------------- Rapportvakten

// Rapportvakten (den schemalagda delen, varje minut): när en rapport i rapportkalendern bör ha kommit men inte finns i
// repot startar Workern arbetsflödet Rapporter (repository_dispatch, typen rapporter) för just de bolagen – så att
// rapporten och presentationen står på sajten några minuter efter att bolaget publicerat dem, i stället för vid nästa
// schemalagda körning. Förteckningen /rapportdokument/vantade.json byggs med sajten (src/pages/rapportdokument/
// vantade.json.ts); den är från senaste bygget, så innan Workern startar något frågar den GitHub vad som redan finns.
//
// Tiderna, svensk tid: med klockslag i kalendern 2, 6, 12, 20 och 30 minuter efter och sedan glesare i tio timmar; utan
// klockslag tätt på morgonen (de nordiska och europeiska bolagen), mitt på dagen och på kvällen (de amerikanska). När
// rapporten hämtats men presentationen saknas: varje timme 08–20. Ett obekräftat datum: tre gånger under dagen.
// Amerikanska bolag (usa: true) utan klockslag får också kvällstiderna efter den amerikanska stängningen (VAKT_USA_KVALL,
// från 21.05 – i veckorna då USA bytt till sommartid före eller vintertid efter Europa stänger New York 21.00 svensk tid).
// Bevakningslistans bolag (bevakning: true, sedan 16 november 2026 de amerikanska) får bara kvällstiderna och bara
// rapporten – deras övriga rapporter och presentationer tar de schemalagda körningarna.
export const VAKT_EFTER = [2, 6, 12, 20, 30, 45, 60, 90, 120, 180, 240, 300, 360, 480, 600];
export const VAKT_KLOCKA = ['07.02', '07.08', '07.20', '07.32', '07.40', '08.02', '08.10', '08.32', '09.02', '09.32', '10.02', '11.02', '12.02', '12.32', '13.02', '13.32', '14.02', '15.02', '16.02', '17.02', '18.02', '20.02', '22.02', '22.17', '22.32', '23.02'];
export const VAKT_PRESENTATION = ['08.02', '09.02', '10.02', '11.02', '12.02', '13.02', '14.02', '15.02', '16.02', '17.02', '18.02', '19.02', '20.02'];
export const VAKT_OBEKRAFTAD = ['09.02', '14.02', '23.02'];
export const VAKT_USA_KVALL = ['21.05', '21.20', '22.05', '22.10', '22.20', '22.35', '22.50', '23.05', '23.20', '23.40'];
export const minutUr = (hhmm) => {
  const m = /^(\d{1,2})[.:](\d{2})$/.exec(String(hhmm || '').trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/** Dagens rapporter (dag ÅÅÅÅ-MM-DD) vars tid är inne just den här minuten (minuter efter midnatt, svensk tid) och som
 *  saknar rapporten – eller presentationen, när en sådan väntas. */
export function vaktenNu(rapporter, dag, minut) {
  const ut = [];
  for (const r of Array.isArray(rapporter) ? rapporter : []) {
    if (!r || r.datum !== dag) continue;
    const har = Array.isArray(r.har) ? r.har : [];
    const harRapport = har.includes('rapport');
    if (harRapport && (har.includes('presentation') || r.presentation === false)) continue;
    const t = minutUr(r.tid);
    const tider = r.bevakning
      ? harRapport
        ? []
        : VAKT_USA_KVALL.map(minutUr)
      : r.bekraftad === false
        ? VAKT_OBEKRAFTAD.map(minutUr)
        : harRapport
          ? VAKT_PRESENTATION.map(minutUr)
          : t === null
            ? [...VAKT_KLOCKA, ...(r.usa ? VAKT_USA_KVALL : [])].map(minutUr)
            : VAKT_EFTER.map((m) => t + m);
    if (tider.includes(minut)) ut.push(r);
  }
  return ut;
}

/** En minut i Rapportvakten: startar arbetsflödet Rapporter för bolagen vars rapport (eller presentation) borde ha
 *  kommit och inte finns i repot. Svarar { startad, bolag } – för loggen och testerna. */
export async function rapportvakt(env, nu = new Date()) {
  if (!env.GITHUB_TOKEN || !env.ASSETS) return { startad: false };
  const t = stockholm(nu);
  const minut = Number(t.hhmm.slice(0, 2)) * 60 + Number(t.hhmm.slice(2));
  if (minut < 6 * 60 + 30) return { startad: false };
  const f = await env.ASSETS.fetch(new Request('https://noterat.invalid/rapportdokument/vantade.json'));
  if (!f.ok) return { startad: false };
  const aktuella = vaktenNu((await f.json().catch(() => ({}))).rapporter, t.dag, minut);
  if (!aktuella.length) return { startad: false };
  // Förteckningen är från senaste bygget: det som hämtats sedan dess står i repot (rapportdokument/ÅÅÅÅ/).
  const filer = new Set();
  for (const ar of new Set(aktuella.map((x) => String(x.rapport).slice(0, 4)))) {
    const r = await fetch(`${githubAdress(env, `rapportdokument/${ar}`)}?ref=main`, { headers: githubHuvud(env) });
    if (r.ok) for (const x of await r.json().catch(() => [])) if (x && x.name) filer.add(`${ar}/${x.name}`);
  }
  const finns = (x, slag) => (Array.isArray(x.har) && x.har.includes(slag)) || filer.has(`${String(x.rapport).slice(0, 4)}/${x.rapport}-${slag}.md`);
  const bolag = [...new Set(aktuella.filter((x) => !finns(x, 'rapport') || (x.presentation !== false && !finns(x, 'presentation'))).map((x) => x.bolag))];
  if (!bolag.length) return { startad: false };
  const svar = await fetch(`${env.GITHUB_API || 'https://api.github.com'}/repos/${env.GITHUB_REPO}/dispatches`, {
    method: 'POST',
    headers: { ...githubHuvud(env), 'Content-Type': 'application/json' },
    body: JSON.stringify({ event_type: 'rapporter', client_payload: { bolag: bolag.join(','), fran: t.dag, dagar: '1' } }),
  });
  if (svar.status !== 204) {
    console.log(`Rapportvakten ${t.klockslag}: GitHub svarade ${svar.status} – ${(await svar.text().catch(() => '')).slice(0, 200)}`);
    return { startad: false, status: svar.status };
  }
  console.log(`Rapportvakten ${t.klockslag}: startade rapporthämtningen för ${bolag.join(', ')}.`);
  return { startad: true, bolag: bolag.join(',') };
}
