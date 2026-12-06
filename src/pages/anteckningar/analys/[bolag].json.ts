// En analys för anteckningsboken (fliken Analyser, sedan 18 november 2026, src/lib/bok.ts och src/lib/analysruta.ts):
// texten jag skriver om – min senaste version, annars Claudes utkast – som Markdown till redigeraren och som HTML att
// läsa på mobilen, utkastet versionen sparas mot, läget och Sparringpartnerns senaste granskning. Hämtas när analysen
// öppnas i boken. Analyserna: src/lib/analysdatabank.ts.
import type { APIRoute } from 'astro';
import { analyser, STATUS, DOM_NAMN, INRIKTNING, inriktningAv, type Analys } from '../../../lib/analysdatabank';
import { kortArStockholm, klockslag } from '../../../lib/data';
import { utanMarkorer } from '../../../lib/fargkod';

export async function getStaticPaths() {
  return (await analyser()).filter((a) => a.status !== 'struken').map((a) => ({ params: { bolag: a.bolag }, props: { a } }));
}

export const GET: APIRoute = async ({ props }) => {
  const a = (props as { a: Analys }).a;
  const g0 = a.granskningar[0] ?? null;
  const ut = {
    slag: 'databank',
    bolag: a.bolag,
    namn: a.namn,
    utkast: a.utkast.id,
    status: a.status,
    statusNamn: STATUS[a.status],
    /** Köpanalys eller säljanalys när jag valt det (prompt 1.6) – annars null. */
    inriktning: inriktningAv(a.utkast) && inriktningAv(a.utkast) !== 'neutral' ? INRIKTNING[inriktningAv(a.utkast)!] : null,
    /** Texten jag arbetar med: den senaste sparade versionen, annars utkastet. */
    aktuell: { slag: a.aktuell.slag, id: a.aktuell.id, skriven: a.aktuell.skriven.toISOString(), nar: `${kortArStockholm(a.aktuell.skriven)}${a.aktuell.slag === 'version' ? ` ${klockslag(a.aktuell.skriven)}` : ''}` },
    text: a.text,
    html: a.html,
    ord: utanMarkorer(a.text).split(/\s+/).filter(Boolean).length,
    fargkod: a.fargkod,
    versioner: a.versioner.filter((p) => p.data.besked === 'version' || p.data.besked === 'godkand').length,
    godkand: a.godkand ? kortArStockholm(a.godkand.data.datum) : null,
    omprova: a.omprova,
    granskning: g0
      ? {
          nar: `${kortArStockholm(g0.data.skriven)} ${klockslag(g0.data.skriven)}`,
          dom: g0.data.dom ? (DOM_NAMN[g0.data.dom] ?? g0.data.dom) : null,
          galler: a.granskadNu,
          nyckel: g0.data.nyckel ?? null,
          html: g0.rendered?.html ?? '',
        }
      : null,
  };
  return new Response(JSON.stringify(ut), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
