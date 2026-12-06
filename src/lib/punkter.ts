import { data, kortLage, STATUS_NAMN } from './data';
import { skrivUtPunkter, type PunktKarta } from './md';

let karta: PunktKarta | null = null;

/** Punkterna i Tes-banken för texterna på sajten: prefix → tes (HOFI → hoist osv.), vilka ID:n som finns, och per
 *  punkt det som visas i stället för ID:t – namnet, bolaget, läget och tröskeln (mitt citat, annars läget i korthet). */
export async function punktKarta(): Promise<PunktKarta> {
  if (karta) return karta;
  const { teser } = await data();
  const k: PunktKarta = new Map();
  k.finns = new Set();
  k.info = new Map();
  for (const t of teser) {
    for (const p of t.data.punkter) {
      const prefix = p.id.replace(/-\d+$/, '');
      if (!k.has(prefix)) k.set(prefix, t.id);
      k.finns.add(p.id);
      const citat = (p.citat ?? '').trim();
      k.info.set(p.id, {
        tes: t.id,
        bolag: t.data.bolag,
        namn: p.namn,
        status: STATUS_NAMN[p.status],
        troskel: citat || kortLage(p.lage, 240) || (p.nivaer ?? '').trim(),
        egen: Boolean(citat),
      });
    }
  }
  // Läget kan i sin tur nämna andra punkter: skriv ut dem också (mina citat lämnas som de är).
  for (const info of k.info.values()) if (!info.egen && info.troskel) info.troskel = skrivUtPunkter(info.troskel, k, false);
  karta = k;
  return karta;
}

