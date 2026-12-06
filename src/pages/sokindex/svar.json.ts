// Prompten för knappen Fråga Claude på /sok/ (prompter/sok-svar.md): modellen, max_tokens och texten. Workern läser
// filen ur sajtens egna filer vid varje fråga, så att prompten ändras i repot och gäller från nästa bygge.
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';

export const GET: APIRoute = async () => {
  const p = (await getCollection('prompter')).find((x) => x.id === 'sok-svar');
  if (!p) throw new Error('prompter/sok-svar.md saknas');
  const d = p.data as Record<string, unknown>;
  const tal = (v: unknown, reserv: number) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : reserv);
  const text = (p.body ?? '').replace(/^#[^\n]*\n+(\*[^\n]*\*\n+)?/, '').trim();
  const ut = {
    version: String(d.version),
    modell: typeof d.modell === 'string' ? d.modell : 'claude-opus-5-5',
    max_tokens: tal(d.max_tokens, 3000),
    bitar: tal(d.bitar, 24),
    prompt: text,
  };
  return new Response(JSON.stringify(ut, null, 2) + '\n', { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
