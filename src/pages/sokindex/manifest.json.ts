// Sökindexets innehållsförteckning för Workern (worker/sok.js): bitarnas id, modellen och en version som är en
// kontrollsumma av alla id. Workern jämför versionen med det den redan indexerat och hämtar bara de bitar som är nya,
// ur delfilerna /sokindex/<de två första tecknen i id:t>.json. Byggs ur korpusen (src/lib/korpus.ts) vid varje bygge.
import type { APIRoute } from 'astro';
import { createHash } from 'node:crypto';
import { bitar, SOK_MODELL, SOK_VERSION } from '../../lib/korpus';

export const GET: APIRoute = async () => {
  const b = await bitar();
  const version = createHash('sha256').update(b.map((x) => x.id).sort().join('\n')).digest('hex').slice(0, 16);
  // Ordningen är den Workern indexerar i: mina ord och mötena först, sedan Claudes texter och signalerna – nyast först.
  const prio = { egen: 0, mote: 1, claude: 2, agent: 3 } as const;
  const ids = [...b].sort((x, y) => prio[x.m.kalla] - prio[y.m.kalla] || y.m.datum.localeCompare(x.m.datum) || x.id.localeCompare(y.id)).map((x) => x.id);
  const ut = { version, modell: SOK_MODELL, format: SOK_VERSION, antal: ids.length, byggd: new Date().toISOString(), ids };
  return new Response(JSON.stringify(ut), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
