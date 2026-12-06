// En delfil i sökindexet: bitarna vars id börjar med de två tecknen (00–ff), med texten som embeddas och det som
// sparas med vektorn. Workern hämtar bara de delfiler där något är nytt (src/pages/sokindex/manifest.json.ts).
import type { APIRoute, GetStaticPaths } from 'astro';
import { bitar } from '../../lib/korpus';

export const getStaticPaths: GetStaticPaths = () =>
  Array.from({ length: 256 }, (_, i) => ({ params: { del: i.toString(16).padStart(2, '0') } }));

export const GET: APIRoute = async ({ params }) => {
  const del = String(params.del);
  const ut = (await bitar()).filter((b) => b.id.startsWith(del));
  return new Response(JSON.stringify({ del, bitar: ut }), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
