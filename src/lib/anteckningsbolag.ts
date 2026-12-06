// Bolagen anteckningsrutan känner (src/lib/anteckna.ts): namnet och andra namn för varje bolag med en sida – innehaven,
// teserna, analyslistan, bevakningslistan och bolagen i dagboken och anteckningarna – så att det jag skriver i
// bolagsrutan blir rätt id, och förslaget "Gäller det …?" kan gissas ur texten (src/lib/bolagsmatch.ts).
import type { Kandidat } from './bolagsmatch';
import { bolagskandidater } from './markeringar';
import { bolagsidor, bolagsnamn } from './bolagsbild';

let cache: Kandidat[] | null = null;
export async function anteckningsbolag(): Promise<Kandidat[]> {
  if (cache) return cache;
  const per = new Map<string, Kandidat>();
  for (const k of await bolagskandidater()) per.set(k.id, { id: k.id, namn: k.namn, ...(k.alias?.length ? { alias: k.alias } : {}) });
  for (const id of await bolagsidor()) if (!per.has(id)) per.set(id, { id, namn: await bolagsnamn(id) });
  cache = [...per.values()].sort((a, b) => a.namn.localeCompare(b.namn, 'sv'));
  return cache;
}
