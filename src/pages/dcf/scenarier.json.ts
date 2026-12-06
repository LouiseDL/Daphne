// /dcf/scenarier.json – basfallen ur djupdykningarna och förstudierna som DCF-scenarier (src/lib/dcfscenario.ts):
// DCF-sidan hämtar det den pekas till med ?scenario=<kalla>:<studiens id> och fyller i antagandena (och utgångsläget
// för ett nytt bolag) som ett utkast.
import type { APIRoute } from 'astro';
import { djupdykningar } from '../../lib/djupdykning';
import { forstudier } from '../../lib/forstudie';
import { scenarioFor, type Scenario } from '../../lib/dcfscenario';

export async function allaScenarier(): Promise<Scenario[]> {
  const ut: Scenario[] = [];
  for (const n of await djupdykningar()) {
    const s = scenarioFor('djupdykning', n);
    if (s) ut.push(s);
  }
  for (const n of await forstudier()) {
    const s = scenarioFor('forstudie', n);
    if (s) ut.push(s);
  }
  return ut;
}

export const GET: APIRoute = async () => {
  const scenarier = await allaScenarier();
  return new Response(JSON.stringify({ scenarier }), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
