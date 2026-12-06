// En version av one-pagern som PDF: /onepager/<bolag>/v1-0.pdf – låst: versionens text, och för en äldre version
// kursen den publicerades på (src/lib/onepager.ts).
import type { APIRoute } from 'astro';
import { onepagers, sidaFor, type Version } from '../../../lib/onepager';
import { pdf } from '../../../lib/onepagerpdf';

export async function getStaticPaths() {
  return [...(await onepagers()).entries()].flatMap(([id, l]) => l.map((v) => ({ params: { id, kod: v.kod }, props: { v } })));
}

export const GET: APIRoute = async ({ props }) => {
  const v = props.v as Version;
  return new Response(await pdf(await sidaFor(v), `${v.meta.namn} – one-pager v${v.nr}`), { headers: { 'Content-Type': 'application/pdf' } });
};
