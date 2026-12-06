// Granskningens prompt för Workern (prompter/analysgranskning.md): modellen, insatsen, sökningarna och max_tokens ur
// promptens huvud och avsnittet Granskningen. Workern läser filen ur sajtens egna filer (env.ASSETS) vid varje granskning
// (knappen Granska på /analysdatabank/<bolag>/, POST /api/analysgranskning) – så att prompten ändras i repot, som de andra
// prompterna, och gäller från nästa bygge.
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { avsnitt } from '../../lib/dcfgranskning';

export const GET: APIRoute = async () => {
  const p = (await getCollection('prompter')).find((x) => x.id === 'analysgranskning');
  if (!p) throw new Error('prompter/analysgranskning.md saknas');
  const d = p.data as Record<string, unknown>;
  const a = avsnitt(p.body ?? '');
  if (!a['Granskningen']) throw new Error('prompter/analysgranskning.md: avsnittet "## Granskningen" saknas');
  for (const k of ['{analys}', '{underlag}']) if (!a['Granskningen'].includes(k)) throw new Error(`prompter/analysgranskning.md: ${k} saknas i avsnittet Granskningen`);
  const tal = (v: unknown, reserv: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : reserv);
  const ut = {
    version: String(d.version),
    modell: typeof d.modell === 'string' ? d.modell : 'claude-opus-5-5',
    insats: typeof d.insats === 'string' ? d.insats : 'high',
    sokningar: tal(d.sokningar, 3),
    max_tokens: tal(d.max_tokens, 10000),
    prompt: a['Granskningen'],
  };
  return new Response(JSON.stringify(ut, null, 2) + '\n', { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
