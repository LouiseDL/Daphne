// Mötena ur Granola (moten/, prompter/bolagslaget.md): sorterade, med slagets namn och adressen till sidan.
import { getCollection, type CollectionEntry } from 'astro:content';

export type Mote = CollectionEntry<'moten'>;
export const SLAG: Record<Mote['data']['slag'], string> = {
  ledning: 'Ledningen',
  ir: 'IR',
  analytiker: 'Analytiker',
  expert: 'Expertsamtal',
  konferens: 'Konferens',
  kollega: 'Kollega',
  annat: 'Möte',
};
export const moteUrl = (id: string) => `/moten/${id}/`;

/** Analytikerns eller expertens syn på ett bolag (fältet syn) – bara för analytikermöten och expertsamtal. Klassen färgar
 *  bolagsnamnet grönt (positiv) eller rött (negativ); neutral eller okänd syn ger vanlig färg. */
export function synPa(m: Mote, bolag: string): { klass?: string; title?: string } {
  if (m.data.slag !== 'analytiker' && m.data.slag !== 'expert') return {};
  const s = m.data.syn?.[bolag];
  const vem = m.data.slag === 'expert' ? 'Experten' : 'Analytikern';
  if (s === 'positiv') return { klass: 'syn-pos', title: `${vem} var mestadels positiv` };
  if (s === 'negativ') return { klass: 'syn-neg', title: `${vem} var mestadels negativ` };
  if (s === 'neutral') return { title: `${vem} var neutral` };
  return {};
}

/** Kategorierna på /moten/, i den här ordningen – varje slag hör till exakt en. Ankaret är kategorins id. */
export const KATEGORIER: { id: string; namn: string; slag: Mote['data']['slag'][] }[] = [
  { id: 'bolagsmoten', namn: 'Bolagsmöten', slag: ['ledning', 'ir'] },
  { id: 'analytikermoten', namn: 'Analytikermöten', slag: ['analytiker'] },
  { id: 'expertsamtal', namn: 'Expertsamtal', slag: ['expert'] },
  { id: 'ovriga', namn: 'Övriga möten', slag: ['konferens', 'kollega', 'annat'] },
];

let cache: Mote[] | null = null;
/** Alla möten, senaste först. */
export async function moten(): Promise<Mote[]> {
  if (!cache) cache = (await getCollection('moten')).sort((a, b) => b.data.datum.getTime() - a.data.datum.getTime() || b.id.localeCompare(a.id));
  return cache;
}
