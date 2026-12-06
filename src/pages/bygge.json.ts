// Vilket bygge som är ute (src/lib/bygge.ts) – en öppen sida jämför med sitt eget och säger till, eller laddar om sig
// själv, när sajten byggts om sedan den öppnades (src/lib/nyttbygge.ts).
import type { APIRoute } from 'astro';
import { BYGGE } from '../lib/bygge';

export const GET: APIRoute = () => new Response(JSON.stringify({ bygge: BYGGE }) + '\n', { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
