// Körningarna som Workern känner till (worker/korningar.js, /api/korning): knapparna på sidan Agenter får bara lämna besked
// om en körning som står här, och modellvalet bara för körningarna med arbetsmodell (bevakning/korningar.yaml).
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';

export const GET: APIRoute = async () => {
  const korningar = (await getCollection('korningar'))
    .sort((a, b) => a.data.ordning - b.data.ordning)
    .map((k) => ({
      namn: k.data.namn,
      id: k.id,
      aktiv: k.data.aktiv,
      borttagen: Boolean(k.data.borttagen),
      arbetsmodell: k.data.arbetsmodell ?? null,
      modell: k.data.modell ?? null,
      // Tiden (cron, svensk tid): bufferten töms strax före en körning, så att agenterna läser allt (worker/buffert.js).
      cron: k.data.cron ?? null,
    }));
  return new Response(JSON.stringify({ korningar }) + '\n', { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
