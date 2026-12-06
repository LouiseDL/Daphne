// Annat läsvärt (lasvart/, prompter/lasvart.md, körningen Läsvärt): Claudes sammanfattningar av det jag lagt i
// Drive-mappen Annat läsvärt – sorterade, med slagets namn, adressen till sidan och utgivarens syn per bolag.
import { getCollection, type CollectionEntry } from 'astro:content';

export type Lasvart = CollectionEntry<'lasvart'>;
export const SLAG: Record<Lasvart['data']['slag'], string> = {
  analys: 'Analys',
  expertsamtal: 'Expertsamtal',
  presentation: 'Presentation',
  artikel: 'Artikel',
  ovrigt: 'Övrigt',
};
export const lasvartUrl = (id: string) => `/lasvart/${id}/`;

/** Utgivarens syn på ett bolag (fältet syn): klassen färgar bolagsnamnet grönt eller rött, som i mötena. */
export function synPa(l: Lasvart, bolag: string): { klass?: string; title?: string } {
  const s = l.data.syn?.[bolag];
  const vem = l.data.utgivare ?? 'Utgivaren';
  const rek = l.data.rekommendation?.[bolag];
  const extra = rek ? ` – ${rek}` : '';
  if (s === 'positiv') return { klass: 'syn-pos', title: `${vem} är positiv${extra}` };
  if (s === 'negativ') return { klass: 'syn-neg', title: `${vem} är negativ${extra}` };
  if (s === 'neutral') return { title: `${vem} är neutral${extra}` };
  return rek ? { title: `${vem}${extra}` } : {};
}

let cache: Lasvart[] | null = null;
/** Allt läsvärt, senaste först (samma dag: senast inläst först). */
export async function lasvart(): Promise<Lasvart[]> {
  if (!cache)
    cache = (await getCollection('lasvart')).sort(
      (a, b) =>
        b.data.datum.getTime() - a.data.datum.getTime() ||
        (b.data.importerad?.getTime() ?? 0) - (a.data.importerad?.getTime() ?? 0) ||
        b.id.localeCompare(a.id),
    );
  return cache;
}

/** Det läsvärda om ett bolag – där bolaget står i bolag eller innehav. */
export async function lasvartFor(bolag: string): Promise<Lasvart[]> {
  return (await lasvart()).filter((l) => l.data.bolag.includes(bolag) || l.data.innehav.includes(bolag));
}
