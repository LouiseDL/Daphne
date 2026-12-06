// Djupdykningarna (prompter/djupdykning.md, körningen Djupdykningen): Claudes fullständiga genomgång av bolagen i
// Djupanalys på analyslistan, per_dag om dagen – hela processen med min tes och min fråga från kortet som utgångspunkt,
// och ett förslag till min dom: investera, fortsätt eller avfärda. Claudes analys, aldrig mina ord; domen tar jag på
// kortet. Sållningen av bolagen på listan är förstudien (src/lib/forstudie.ts).
//
// Kön är bolagen i Djupanalys (iDjupanalys – i Djupanalys-kortens ordning, det första kortet först), och bara de som inte har någon
// djupdykning från det här varvet: en djupdykning görs en gång per bolag och varv i Djupanalys (en gjord innan bolaget
// kom tillbaka till Djupanalys räknas inte; en ny bara när jag ber om den i chatten). Antalet om dagen (per_dag) står i
// promptens YAML-huvud; inget tak. Körningen bygger sajten och läser kön i dist/djupdykning/ko.json
// (src/pages/djupdykning/ko.json.ts), så att sajten och körningen räknar likadant.
import { getCollection, type CollectionEntry } from 'astro:content';
import { analyslista, iDjupanalys, type ListPost } from './analyslista';

export type Djupdykning = CollectionEntry<'djupdykningar'>;

/** Körningens namn i bevakning/korningar.yaml. */
export const KORNING = 'Djupdykningen';

/** Slutsatsen – samma ord som min dom på kortet (DOM i src/lib/data.ts), på kortet, i listan och på sidan. */
// Djupdykningens förslag till min dom; investera betyder sedan 9 november 2026 gå vidare och skriv analysen.
export const SLUTSATS: Record<string, string> = { investera: 'Gå vidare till analys', fortsatt: 'Fortsätt', avfarda: 'Avfärda' };
/** Taggens färg per slutsats (global.css). */
export const SLUTSATS_TAGG: Record<string, string> = { investera: 'tagg--ljus', fortsatt: 'tagg--bevaka', avfarda: '' };
export const SAKERHET: Record<string, string> = { hog: 'hög', medel: 'medel', lag: 'låg' };

let cache: Djupdykning[] | null = null;

/** Alla djupdykningar, senaste först. */
export async function djupdykningar(): Promise<Djupdykning[]> {
  if (cache) return cache;
  cache = (await getCollection('djupdykningar')).sort((a, b) => b.data.datum.getTime() - a.data.datum.getTime() || b.id.localeCompare(a.id));
  return cache;
}

/** Den senaste djupdykningen per bolag (analyslistans id). */
export async function senastePerBolag(): Promise<Map<string, Djupdykning>> {
  const m = new Map<string, Djupdykning>();
  for (const n of await djupdykningar()) if (!m.has(n.data.bolag)) m.set(n.data.bolag, n);
  return m;
}

export type Installningar = { perDag: number; version: string };

/** Antalet om dagen, ur promptens huvud (prompter/djupdykning.md). */
export async function installningar(): Promise<Installningar> {
  const p = (await getCollection('prompter')).find((x) => x.id === 'djupdykning');
  const d = (p?.data ?? {}) as Record<string, unknown>;
  const tal = (v: unknown, std: number) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : std);
  return { perDag: tal(d.per_dag, 1), version: String(d.version ?? '') };
}

/** Körningen Djupdykningen: schemat och om den är aktiv (bevakning/korningar.yaml). */
export async function korningen(): Promise<{ aktiv: boolean; schema: string }> {
  const k = (await getCollection('korningar')).find((x) => x.data.namn === KORNING);
  return { aktiv: Boolean(k && k.data.aktiv && !k.data.borttagen), schema: k?.data.schema ?? '' };
}

/** En djupdykning från det här varvet i Djupanalys: gjord den dag bolaget kom dit eller senare. */
export const franVarvet = (x: ListPost, n: Djupdykning | null): n is Djupdykning => Boolean(n && n.data.datum.getTime() >= x.sedan.getTime());

export type KoRad = { post: ListPost; senast: Djupdykning | null };

export type Ko = {
  /** Bolagen i Djupanalys, i kortens ordning, med sin senaste djupdykning från det här varvet. */
  lista: KoRad[];
  /** De som står på tur nästa körning – tom när inget bolag ligger i Djupanalys eller alla har en djupdykning. */
  nasta: KoRad[];
  inst: Installningar;
};

/** Kön: bolagen i Djupanalys med sin djupdykning från det här varvet, och de utan som står på tur nästa körning –
 *  högst per_dag. */
export async function ko(): Promise<Ko> {
  const inst = await installningar();
  const senast = await senastePerBolag();
  const lista = iDjupanalys(await analyslista()).map((post) => {
    const n = senast.get(post.id) ?? null;
    return { post, senast: franVarvet(post, n) ? n : null };
  });
  return { lista, nasta: lista.filter((r) => !r.senast).slice(0, inst.perDag), inst };
}
