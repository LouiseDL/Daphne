// Förstudierna (prompter/forstudie.md, körningen Förstudien): Claudes korta sållning av bolagen på analyslistan,
// per_dag om dagen – underlaget för att avfärda ett bolag eller ta det till djupanalysen. Claudes analys, aldrig mina
// ord; beslutet tar jag på analyslistan. Den fullständiga genomgången av bolagen i Djupanalys är djupdykningen
// (src/lib/djupdykning.ts).
//
// Kön är analyslistans ordning (paListan – prioritet 1 Nu, 2 Snart, 3 Sen och platsen inom gruppen), och bara bolag
// som ännu inte har någon förstudie: en förstudie görs en gång per bolag (en ny bara när jag ber om den i chatten).
// Sedan prompt v2.5 (16 november 2026) bara bolag med prioritet 1 (Nu) – aldrig 2 Snart eller 3 Sen – och ingen paus:
// förstudierna görs så länge det finns bolag med prioritet 1 utan förstudie, oavsett hur många som väntar på mitt beslut.
// Antalet om dagen (per_dag, högst två) och prioriteten (prioritet) står i promptens YAML-huvud. Körningen bygger sajten och läser kön i dist/forstudie/ko.json
// (src/pages/forstudie/ko.json.ts), så att sajten och körningen räknar likadant.
import { getCollection, type CollectionEntry } from 'astro:content';
import { analyslista, paListan, type ListPost } from './analyslista';

export type Forstudie = CollectionEntry<'forstudier'>;

/** Körningens namn i bevakning/korningar.yaml. */
export const KORNING = 'Förstudien';

/** Slutsatsen – samma ord på kortet, i listan och på förstudiens sida. */
export const SLUTSATS: Record<string, string> = { djupanalys: 'Djupanalys', bevaka: 'Bevaka', avfarda: 'Avfärda' };
/** Taggens färg per slutsats (global.css). */
export const SLUTSATS_TAGG: Record<string, string> = { djupanalys: 'tagg--ljus', bevaka: 'tagg--bevaka', avfarda: '' };
export const SAKERHET: Record<string, string> = { hog: 'hög', medel: 'medel', lag: 'låg' };

let cache: Forstudie[] | null = null;

/** Alla förstudier, senaste först. */
export async function forstudier(): Promise<Forstudie[]> {
  if (cache) return cache;
  cache = (await getCollection('forstudier')).sort((a, b) => b.data.datum.getTime() - a.data.datum.getTime() || b.id.localeCompare(a.id));
  return cache;
}

/** Den senaste förstudien per bolag (analyslistans id). */
export async function senastePerBolag(): Promise<Map<string, Forstudie>> {
  const m = new Map<string, Forstudie>();
  for (const n of await forstudier()) if (!m.has(n.data.bolag)) m.set(n.data.bolag, n);
  return m;
}

export type Installningar = { perDag: number; prioritet: number; version: string };

/** Antalet om dagen och prioriteten som får förstudier, ur promptens huvud (prompter/forstudie.md). */
export async function installningar(): Promise<Installningar> {
  const p = (await getCollection('prompter')).find((x) => x.id === 'forstudie');
  const d = (p?.data ?? {}) as Record<string, unknown>;
  const tal = (v: unknown, std: number) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : std);
  return { perDag: Math.min(tal(d.per_dag, 2), 2), prioritet: tal(d.prioritet, 1), version: String(d.version ?? '') };
}

/** Körningen Förstudien: schemat och om den är aktiv (bevakning/korningar.yaml). */
export async function korningen(): Promise<{ aktiv: boolean; schema: string }> {
  const k = (await getCollection('korningar')).find((x) => x.data.namn === KORNING);
  return { aktiv: Boolean(k && k.data.aktiv && !k.data.borttagen), schema: k?.data.schema ?? '' };
}

export type KoRad = { post: ListPost; senast: Forstudie | null };

export type Ko = {
  /** Bolagen på listan i listans ordning med sin senaste förstudie. */
  lista: KoRad[];
  /** De som står på tur nästa körning – högst per_dag – tom när alla med prioritet 1 har en förstudie. */
  nasta: KoRad[];
  /** Alla bolag med prioritet 1 utan förstudie, i listans ordning. */
  kvar: KoRad[];
  /** Förstudier som väntar på mitt beslut: bolag på listan (steget lista) som har en förstudie. */
  vantande: number;
  inst: Installningar;
};

/** Kön: bolagen på listan i listans ordning med sin senaste förstudie, och de med prioritet 1 utan förstudie som står
 *  på tur nästa körning – högst per_dag. Bolag med prioritet 2 och 3 får ingen förstudie av körningen. */
export async function ko(): Promise<Ko> {
  const inst = await installningar();
  const senast = await senastePerBolag();
  const lista = paListan(await analyslista()).map((post) => ({ post, senast: senast.get(post.id) ?? null }));
  const vantande = lista.filter((r) => r.senast).length;
  const kvar = lista.filter((r) => !r.senast && r.post.prioritet === inst.prioritet);
  return { lista, nasta: kvar.slice(0, inst.perDag), kvar, vantande, inst };
}
