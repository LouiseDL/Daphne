// Kom igång som JSON (dist/kom-igang.json): samma punkter som rutan på startsidan, räknade i src/lib/komigang.ts.
// Rutinen "hjälp mig komma igång" (docs/kom-igang.md) bygger sajten och läser filen för att se vad som återstår.
import type { APIRoute } from 'astro';
import { komIgang } from '../lib/komigang';

export const GET: APIRoute = () =>
  new Response(JSON.stringify(komIgang(), null, 2), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
