// Granskningens prompt för Workern (prompter/dcf-granskning.md): modellen och insatsen ur promptens huvud, avsnitten
// Bolagets mål och Granskningen, och svarets JSON-schema (src/lib/dcfgranskning.ts). Workern läser filen ur sajtens
// egna filer (env.ASSETS) vid varje granskning – så att prompten ändras i repot, som de andra prompterna, och gäller
// från nästa bygge.
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { SCHEMA, avsnitt } from '../../lib/dcfgranskning';

export const GET: APIRoute = async () => {
  const p = (await getCollection('prompter')).find((x) => x.id === 'dcf-granskning');
  if (!p) throw new Error('prompter/dcf-granskning.md saknas');
  const d = p.data as Record<string, unknown>;
  const a = avsnitt(p.body ?? '');
  for (const namn of ['Bolagets mål', 'Granskningen']) if (!a[namn]) throw new Error(`prompter/dcf-granskning.md: avsnittet "## ${namn}" saknas`);
  const tal = (v: unknown, reserv: number) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : reserv);
  const ut = {
    version: String(d.version),
    modell: typeof d.modell === 'string' ? d.modell : 'claude-opus-5-5',
    insats: typeof d.insats === 'string' ? d.insats : 'medium',
    insats_mal: typeof d.insats_mal === 'string' ? d.insats_mal : 'low',
    sokningar: tal(d.sokningar, 5),
    mal_dagar: tal(d.mal_dagar, 60),
    max_tokens: tal(d.max_tokens, 20000),
    prompt: { mal: a['Bolagets mål'], granskning: a['Granskningen'] },
    schema: SCHEMA,
  };
  return new Response(JSON.stringify(ut, null, 2) + '\n', { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
