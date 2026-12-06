// Delningslänkarna till one-pagers: /delat/<lank>/<bolagets id>-one-pager.pdf – samma fil som /onepager/<id>.pdf, på en
// adress som går att läsa utan inloggning (Cloudflare Access släpper igenom /delat/, se docs/sajten.md). Bara bolagen i
// onepager/delat.yaml får en adress, och den slumpade delen (lank) är det enda som skyddar filen. Adressen utan version
// är alltid den senaste; <id>-one-pager-v1-0.pdf är just den versionen, för gott (sedan 1 december 2026).
import type { APIRoute } from 'astro';
import { delade, sidaFor, versioner, type Version } from '../../../lib/onepager';
import { pdf } from '../../../lib/onepagerpdf';

export async function getStaticPaths() {
  const ut: { params: { lank: string; fil: string }; props: { v: Version } }[] = [];
  for (const d of await delade()) {
    const l = await versioner(d.id);
    ut.push({ params: { lank: d.lank, fil: `${d.id}-one-pager` }, props: { v: l.at(-1)! } });
    for (const v of l) ut.push({ params: { lank: d.lank, fil: `${d.id}-one-pager-${v.kod}` }, props: { v } });
  }
  return ut;
}

export const GET: APIRoute = async ({ props }) => {
  const v = props.v as Version;
  return new Response(await pdf(await sidaFor(v), `${v.meta.namn} – one-pager v${v.nr}`), { headers: { 'Content-Type': 'application/pdf' } });
};
