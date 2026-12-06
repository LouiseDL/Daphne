// Delningens inställning som JSON (dist/delning.json) – Workern läser den (worker/delning.js) för att veta vem som tar
// emot och att delningen är inställd. Bara namnet och om den är aktiv – repot står inte här.
import type { APIRoute } from 'astro';
import { installning } from '../lib/delning';

export const GET: APIRoute = () => {
  const i = installning();
  return new Response(JSON.stringify({ med: i.med, aktiv: i.aktiv }), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
