// Rapportsäsongen (agenten rapportsasongen, körningen Rapportsäsongen): Claudes syntes av kvartalets rapportsäsong, en
// gång per kvartal när de flesta rapporterna kommit – den 15 mars (Q4), 15 maj (Q1), 15 augusti (Q2) och 15 november
// (Q3). Teman, divergenser, sektormatris och makro, kalibrerat mot innehaven och tesen i Tes-banken. Claudes analys,
// aldrig mina ord.
//
// En fil per kvartal, bevakning/rapportsasong/ÅÅÅÅ-Qn.md; sidan heter /rapportsasong/ÅÅÅÅ-qn/. Analysen per innehav
// står i en bilaga med rubriken "### Namn {#bolag}", så att agentens signaler kan länka till /rapportsasong/<id>/#<bolag>.
import { getCollection, type CollectionEntry } from 'astro:content';
import { efterbehandla } from './loader';

export type Syntes = CollectionEntry<'rapportsasong'>;

/** Körningens namn i bevakning/korningar.yaml. */
export const KORNING = 'Rapportsäsongen';

/** Domen mot tesen i avsnitt 5 – samma ord i listan, på syntesens sida och på bolagssidan. */
export const DOM = { utmanar: 'Utmanar tesen', bekraftar: 'Bekräftar tesen', neutral: 'Neutral', kommande: 'Kommande' } as const;
export type Dom = keyof typeof DOM;
export const DOM_ORDNING: Dom[] = ['utmanar', 'bekraftar', 'neutral', 'kommande'];
/** Taggens färg per dom (global.css). */
export const DOM_TAGG: Record<Dom, string> = { utmanar: 'tagg--bevaka', bekraftar: 'tagg--ljus', neutral: '', kommande: '' };

/** Sidans id: filnamnet i gemener (2026-Q3 → 2026-q3). */
export const sidId = (s: Syntes) => s.id.toLowerCase();
/** Adressen till syntesen, eller till ett innehav i dess bilaga. */
export const sidUrl = (s: Syntes, bolag?: string) => `/rapportsasong/${sidId(s)}/${bolag ? `#${bolag}` : ''}`;

let cache: Syntes[] | null = null;

/** Alla synteser, senaste först. */
export async function synteser(): Promise<Syntes[]> {
  if (cache) return cache;
  cache = (await getCollection('rapportsasong')).sort((a, b) => b.data.datum.getTime() - a.data.datum.getTime() || b.id.localeCompare(a.id));
  return cache;
}

/** Domen för ett innehav i den senaste syntesen – null när den inte tar upp bolaget. */
export async function domFor(bolag: string): Promise<{ s: Syntes; dom: Dom } | null> {
  const s = (await synteser())[0];
  if (!s) return null;
  const dom = DOM_ORDNING.find((d) => s.data.innehav[d].includes(bolag));
  return dom ? { s, dom } : null;
}

/** Körningen: schemat och om den är aktiv (bevakning/korningar.yaml). */
export async function korningen(): Promise<{ aktiv: boolean; schema: string }> {
  const k = (await getCollection('korningar')).find((x) => x.data.namn === KORNING);
  return { aktiv: Boolean(k && k.data.aktiv && !k.data.borttagen), schema: k?.data.schema ?? '' };
}

// Mars, maj, augusti och november (månad 0–11) och kvartalet körningen den månaden gäller.
const KORMANADER: [number, (ar: number) => string][] = [
  [2, (ar) => `Q4 ${ar - 1}`],
  [4, (ar) => `Q1 ${ar}`],
  [7, (ar) => `Q2 ${ar}`],
  [10, (ar) => `Q3 ${ar}`],
];

/** Nästa körning från och med en dag: den 15:e i mars, maj, augusti eller november, med kvartalet den gäller. */
export function nastaKorning(fran: Date): { datum: Date; period: string } {
  const idag = Date.UTC(fran.getUTCFullYear(), fran.getUTCMonth(), fran.getUTCDate());
  for (let ar = fran.getUTCFullYear(); ; ar++) {
    for (const [m, period] of KORMANADER) {
      const d = new Date(Date.UTC(ar, m, 15));
      if (d.getTime() >= idag) return { datum: d, period: period(ar) };
    }
  }
}

const RUBRIK_ID = /\s*\{#([a-z0-9][a-z0-9-]*)\}\s*$/;

/** Syntesens text som HTML: "{#id}" sist i en rubrik blir rubrikens id, och tabellerna rullar i sidled i mobilen. */
export function textHtml(s: Syntes): string {
  const html = (s.rendered?.html ?? '').replace(
    /<h([1-6])(\s+id="[^"]*")?>([\s\S]*?)<\/h\1>/g,
    (hela, niva: string, _id: string, text: string) => {
      const m = text.match(RUBRIK_ID);
      return m ? `<h${niva} id="${m[1]}">${text.replace(RUBRIK_ID, '')}</h${niva}>` : hela;
    },
  );
  return efterbehandla(html);
}

/** Innehållet: syntesens avsnitt (##), med samma id som i texten. */
export function innehall(s: Syntes): { slug: string; text: string }[] {
  const rubriker = ((s.rendered?.metadata as { headings?: { depth: number; slug: string; text: string }[] } | undefined)?.headings ?? []).filter(
    (h) => h.depth === 2,
  );
  return rubriker.map((h) => {
    const m = h.text.match(RUBRIK_ID);
    return { slug: m ? m[1] : h.slug, text: h.text.replace(RUBRIK_ID, '') };
  });
}
