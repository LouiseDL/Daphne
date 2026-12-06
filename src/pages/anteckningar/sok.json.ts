// Texten att söka i för anteckningsboken (/anteckningar/, src/lib/bok.ts): rubriken, bolagen och orden per
// anteckning, med små bokstäver. Boken hämtar den först när jag söker – registret på sidan har bara ett kort utdrag.
import type { APIRoute } from 'astro';
import { bokSok } from '../../lib/anteckningsbok';

export const GET: APIRoute = async () =>
  new Response(JSON.stringify(await bokSok()), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
