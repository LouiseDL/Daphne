// Förberedelsens prompt för Workern (prompter/motesforberedelse.md): modellen, insatsen, sökningarna och max_tokens ur
// promptens huvud och avsnittet Förberedelsen. Workern läser filen ur sajtens egna filer (env.ASSETS) vid varje
// förberedelse (knappen Förbered möte på bolagssidan, POST /api/motesforberedelse) – så att prompten ändras i repot,
// som de andra prompterna, och gäller från nästa bygge.
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { avsnitt } from '../lib/dcfgranskning';

export const GET: APIRoute = async () => {
  const p = (await getCollection('prompter')).find((x) => x.id === 'motesforberedelse');
  if (!p) throw new Error('prompter/motesforberedelse.md saknas');
  const d = p.data as Record<string, unknown>;
  const a = avsnitt(p.body ?? '');
  if (!a['Förberedelsen']) throw new Error('prompter/motesforberedelse.md: avsnittet "## Förberedelsen" saknas');
  const tal = (v: unknown, reserv: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : reserv);
  const ut = {
    version: String(d.version),
    modell: typeof d.modell === 'string' ? d.modell : 'claude-opus-5-5',
    insats: typeof d.insats === 'string' ? d.insats : 'medium',
    sokningar: tal(d.sokningar, 4),
    max_tokens: tal(d.max_tokens, 8000),
    prompt: a['Förberedelsen'],
  };
  return new Response(JSON.stringify(ut, null, 2) + '\n', { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
