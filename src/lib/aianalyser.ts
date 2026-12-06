// AI-analyserna (ai-analyser/_om-ai-analyser.md): analyser som Claude gjort när jag bett om det i chatten – en värdering,
// en genomgång av ett bolag – med originalen (Word, Excel) att ladda ner. Claudes ord, aldrig mina. De står under
// Läsning → Analyser → AI-analyser, i faktaspalten och fliken Allt på bolagssidan och i sökningen, men aldrig bland mina egna
// analyser (/analyser/) och aldrig i Tes-banken som min analys.
import { getCollection, type CollectionEntry } from 'astro:content';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export type AiAnalys = CollectionEntry<'aianalyser'>;

let cache: AiAnalys[] | null = null;

/** Alla AI-analyser, senaste först. */
export async function aiAnalyser(): Promise<AiAnalys[]> {
  if (cache) return cache;
  cache = (await getCollection('aianalyser')).sort((a, b) => b.data.datum.getTime() - a.data.datum.getTime() || b.id.localeCompare(a.id));
  return cache;
}

/** Bolagets AI-analyser, senaste först. */
export async function aiAnalyserFor(bolag: string): Promise<AiAnalys[]> {
  return (await aiAnalyser()).filter((a) => a.data.bolag === bolag);
}

/** Den interaktiva versionen – Claudes artefakt från chatten, sparad som public/ai-analyser/<id>/interaktiv.html – eller
 *  null. Sajten visar den spärrad på /ai-analyser/<id>/interaktiv/ (sandbox utan allow-same-origin), och public/_headers
 *  sätter samma spärr när filen öppnas direkt. Filen hittas av sitt namn, så att den låsta analysen inte behöver ändras. */
export const interaktivFil = (id: string): string | null =>
  existsSync(join(process.cwd(), 'public', 'ai-analyser', id, 'interaktiv.html')) ? `/ai-analyser/${id}/interaktiv.html` : null;

/** En interaktiv del i texten: `id` väljer delen i filen (#id), `rubrik` är rubrikens id i analysen där den står, och
 *  `ersatter` säger vilka block under rubriken – bilden, tabellen, etiketten (ett stycke med bara fetstil) – den visar i
 *  stället för. */
export type AiDel = { id: string; rubrik: string; ersatter: ('bild' | 'tabell' | 'etikett')[]; titel: string };
export type AiDelar = { url: string; kurs: number; scenarier: { id: string; namn: string }[]; delar: AiDel[] };

/** De interaktiva delarna i texten – public/ai-analyser/<id>/delar.json och filen den pekar på (delar.html) – eller null.
 *  Analyssidan sätter in varje del i en spärrad iframe vid sin rubrik och döljer de block den ersätter när den laddat;
 *  texten står kvar under för PDF:en, sökningen och markeringarna. Kontrollen (scripts/kontroll.py) prövar filen, så här
 *  räcker det att en trasig fil ger en sida utan delar. */
export function interaktivaDelar(id: string): AiDelar | null {
  const mapp = join(process.cwd(), 'public', 'ai-analyser', id);
  if (!existsSync(join(mapp, 'delar.json'))) return null;
  try {
    const d = JSON.parse(readFileSync(join(mapp, 'delar.json'), 'utf8'));
    const fil = typeof d.fil === 'string' && /^[a-z0-9-]+\.html$/.test(d.fil) ? d.fil : 'delar.html';
    if (!existsSync(join(mapp, fil)) || !Array.isArray(d.delar)) return null;
    const delar: AiDel[] = d.delar
      .filter((x: any) => x && typeof x.id === 'string' && typeof x.rubrik === 'string' && Array.isArray(x.ersatter))
      .map((x: any) => ({ id: x.id, rubrik: x.rubrik, ersatter: x.ersatter.filter((e: any) => ['bild', 'tabell', 'etikett'].includes(e)), titel: String(x.titel ?? x.id) }));
    const scenarier = Array.isArray(d.scenarier) ? d.scenarier.filter((s: any) => s && typeof s.id === 'string').map((s: any) => ({ id: s.id, namn: String(s.namn ?? s.id) })) : [];
    return delar.length ? { url: `/ai-analyser/${id}/${fil}`, kurs: Number(d.kurs) || 0, scenarier, delar } : null;
  } catch {
    return null;
  }
}

/** Vem som skrev analysen, på en rad: "Claude (claude-opus-5-5)". */
export const avText = (a: AiAnalys) => (a.data.modell ? `${a.data.av} (${a.data.modell})` : a.data.av);

/** Originalets slag ur filändelsen, för knappen: Word, Excel, PowerPoint, PDF. */
export const filslag = (url: string) =>
  ({ docx: 'Word', xlsx: 'Excel', pptx: 'PowerPoint', pdf: 'PDF' } as Record<string, string>)[url.split('.').pop()?.toLowerCase() ?? ''] ?? '';
