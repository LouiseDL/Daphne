// Sedan sist i mallen (sedan 6 december 2026): sidan kommer från Erics sajt, där den också finns i en delad vy för hans
// medförvaltare (LENS). Mallen har ingen sådan vy, så det som bara behövs för den är tomt här: inget hålls undan, inget
// är privat, alla bolag syns och inga länkar går till en delad vy. Vill Louise ha en delad vy för sina medförvaltare
// byggs den som en egen funktion (pröva först vad arbetsgivaren tillåter). src/lib/sedansist.ts använder dessa.
import type { DagbokPost } from './data';

export type LrTyp = 'forstudie' | 'djupdykning' | 'databank' | 'egen' | 'ai' | 'onepager';
export const LR_TYP: Record<LrTyp, { namn: string; flera: string; vems: string }> = {
  databank: { namn: 'Min analys', flera: 'Mina analyser', vems: 'Mina' },
  onepager: { namn: 'One-pager', flera: 'One-pagers', vems: 'Mina' },
  egen: { namn: 'Egen analys', flera: 'Egna analyser', vems: 'Mina' },
  djupdykning: { namn: 'Djupdykning', flera: 'Djupdykningar', vems: 'Claudes' },
  forstudie: { namn: 'Förstudie', flera: 'Förstudier', vems: 'Claudes' },
  ai: { namn: 'AI-analys', flera: 'AI-analyser', vems: 'Claudes' },
};
export type LrRad = { typ: LrTyp; datum: Date; datumText: string; bolag: string | null; namn: string; titel: string; href: string; tagg: string | null; taggKlass: string; text: string };

// Den delade vyn finns inte: ingenting är privat eller hålls undan, och alla bolag syns.
export const arPrivat = (_t: string): boolean => false;
export const rensaText = (t: string, _r: unknown[] = []): string => (t ?? '').trim();
export const rensaHtml = (t: string, _r: unknown[] = []): string => t;
export const lasrumUrl: Record<string, any> = new Proxy({}, { get: () => Object.assign(() => '', { toString: () => '' }) });
export const fondensBolag = async (): Promise<Set<string>> => new Set();
export const lasrumAnalyser = async (): Promise<LrRad[]> => [];
export const lasrumRapporter = async (): Promise<any[]> => [];
export const lasrumMoten = async (): Promise<any[]> => [];
export const lensBolagUrl = (_id: string): string | null => null;
export const lensPunkter = async (): Promise<{ ejDelade: RegExp[] }> => ({ ejDelade: [] });
export const delas = async (_id: string): Promise<boolean> => true;
export const delning = async (_id: string): Promise<{ delas: string }> => ({ delas: 'alla' });
export const medforvaltarensInlagg = async (): Promise<DagbokPost[]> => [];
export const avMedforvaltaren = (_p: unknown): boolean => false;
/** Fliken i anteckningsboken vars senaste sida visas överst – ingen i mallen. */
export const LENS_SIMULERING = '';
