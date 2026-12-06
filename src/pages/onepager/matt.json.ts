// Teckenbredderna i one-pagerns typsnitt – det redigeraren behöver för att bryta raderna som PDF:en gör
// (src/lib/onepagerlayout.ts, src/lib/onepagerredigera.ts).
import type { APIRoute } from 'astro';
import { matt } from '../../lib/onepagerpdf';

export const GET: APIRoute = () => new Response(JSON.stringify(matt()), { headers: { 'Content-Type': 'application/json' } });
