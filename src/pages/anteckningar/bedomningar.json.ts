// Övertygelse och risk/reward för innehaven, till raden i anteckningsrutan (src/lib/bedomningsrad.ts): per bolag
// platserna där bedömningen skrivs och det som gäller nu (src/lib/anteckningsbedomning.ts). Rutan hämtar den när en
// anteckning har ett bolag.
import type { APIRoute } from 'astro';
import { bedomningsplatser } from '../../lib/anteckningsbedomning';

export const GET: APIRoute = async () =>
  new Response(JSON.stringify(await bedomningsplatser()), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
