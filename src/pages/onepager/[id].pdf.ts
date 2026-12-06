// One-pagern som PDF: /onepager/<bolagets id>.pdf – alltid den senaste versionen, räknad mot senaste stängningen när
// sajten byggs (src/lib/onepager.ts). Samma adress som filen hade när ett skript ritade den.
import type { APIRoute } from 'astro';
import { onepagers, sidaFor, type Version } from '../../lib/onepager';
import { pdf } from '../../lib/onepagerpdf';

export async function getStaticPaths() {
  return [...(await onepagers()).entries()].map(([id, l]) => ({ params: { id }, props: { v: l.at(-1)! } }));
}

export const GET: APIRoute = async ({ props }) => {
  const v = props.v as Version;
  return new Response(await pdf(await sidaFor(v), `${v.meta.namn} – one-pager v${v.nr}`), { headers: { 'Content-Type': 'application/pdf' } });
};
