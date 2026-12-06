// En egen analys ur Drive för anteckningsboken (fliken Analyser, sedan 18 november 2026, src/lib/bok.ts och
// src/lib/analysruta.ts): texten jag skriver om – den senaste versionen, annars originalet – som Markdown till
// redigeraren och som HTML att läsa på mobilen, analysens sida och originalet. Hämtas när analysen öppnas i boken.
// Versionerna: src/lib/analysversioner.ts.
import type { APIRoute } from 'astro';
import { data, kortAr } from '../../../lib/data';
import { analysversioner, senasteVersion, arSkrivbar, versionNar } from '../../../lib/analysversioner';
import { raknaFarger, renOrd } from '../../../lib/egenanalys';

type AnalysPost = Awaited<ReturnType<typeof data>>['analyser'][number];

export async function getStaticPaths() {
  const d = await data();
  return d.analyser.filter(arSkrivbar).map((a) => ({ params: { id: a.id }, props: { a } }));
}

export const GET: APIRoute = async ({ props }) => {
  const a = (props as { a: AnalysPost }).a;
  const ad = a.data as typeof a.data & { pdf?: string };
  const v = (await analysversioner()).get(a.id) ?? [];
  const sist = await senasteVersion(a.id);
  const text = sist ? sist.text : (a.body ?? '').trim();
  const ut = {
    slag: 'egen',
    id: a.id,
    bolag: a.data.bolag_id,
    namn: a.data.bolag,
    titel: a.data.titel,
    typ: a.data.typ ?? '',
    status: a.data.status ?? '',
    sida: `/analyser/${a.id}/`,
    original: a.data.original ?? null,
    pdf: ad.pdf ?? null,
    /** Texten jag arbetar med: den senaste versionen, annars originalet. */
    aktuell: sist
      ? { slag: 'version', id: sist.inlagg, skriven: sist.skriven.toISOString(), nar: versionNar(sist) }
      : { slag: 'original', id: a.id, skriven: (a.data.datum ?? new Date(0)).toISOString(), nar: a.data.datum ? kortAr(a.data.datum) : (a.data.datum_text ?? '') },
    text,
    html: sist ? sist.html : (a.rendered?.html ?? ''),
    ord: renOrd(text),
    fargkod: raknaFarger(text),
    versioner: v.length,
  };
  return new Response(JSON.stringify(ut), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
