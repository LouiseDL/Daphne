// Driften vid bygget: för varje aktiv körning i bevakning/korningar.yaml som lämnar något i repot samlas det som finns –
// morgonbriefer, vecko- och månadsbrev, förstudier, djupdykningar och statusfilerna i bevakning/status/ – tillsammans med schemat
// (cron), marginalen och reserven. Räkningen står i src/lib/driftlage.ts och görs både här (bygget) och i webbläsaren
// (src/components/Drift.astro), så att en körning som uteblivit blir röd också när ingenting byggts sedan.
import { getCollection } from 'astro:content';
import { data, iso } from './data';
import { forstudier, ko } from './forstudie';
import { djupdykningar, ko as djupKo } from './djupdykning';
import { sammanfatta, type DriftPost, type Lamnar, type Sammanfattning } from './driftlage';

const LAMNAR: Lamnar[] = ['dagsbrief', 'veckobrev', 'manadsbrev', 'forstudie', 'djupdykning', 'status'];

let cache: DriftPost[] | null = null;

/** Körningarna som driften kontrollerar, med det som finns. Reserver (reserv_for) kontrolleras genom körningen de
 *  är reserv för; körningar som inte lämnar något i repot (lamnar: inget, Söndagsmailet) är inte med. */
export async function driftPoster(): Promise<DriftPost[]> {
  if (cache) return cache;
  const d = await data();
  const korningar = (await getCollection('korningar')).filter((k) => k.data.aktiv && !k.data.borttagen).sort((a, b) => a.data.ordning - b.data.ordning);
  const status = new Map((await getCollection('korningstatus')).map((s) => [s.data.korning, s.data]));

  // Det som finns: de kombinerade breven (inte brev för en enda portfölj eller kvällsupplagor), de senaste.
  const dagarFor = (serie: string | undefined) =>
    [...new Set(d.dagar.filter((x) => x.data.datum && x.data.upplaga !== 'kväll' && (x.data.portfolj ?? '') === (serie ?? '')).map((x) => iso(x.data.datum!)))].sort().slice(-30);
  const manaderFor = (serie: string | undefined) => d.manader.filter((x) => (x.data.portfolj ?? '') === (serie ?? '')).map((x) => x.data.manad ?? x.id).slice(0, 6);
  const veckor = d.veckor.filter((x) => !x.data.portfolj).map((x) => x.data.vecka ?? x.id).slice(0, 10);
  const studier = [...new Set((await forstudier()).map((f) => iso(f.data.datum)))].slice(0, 30);
  const fk = await ko();
  const stilla = fk.nasta.length === 0 ? 'alla bolag med prioritet 1 på analyslistan har en förstudie' : null;
  const djup = [...new Set((await djupdykningar()).map((f) => iso(f.data.datum)))].slice(0, 30);
  const dk = await djupKo();
  const djupStilla = dk.lista.length === 0 ? 'inget bolag i Djupanalys' : dk.nasta.length === 0 ? 'alla bolag i Djupanalys har en djupdykning' : null;

  const reserver = new Map(
    korningar.filter((k) => k.data.reserv_for && k.data.cron).map((k) => [String(k.data.reserv_for), { namn: k.data.namn, cron: String(k.data.cron), marginal: Number(k.data.marginal ?? 60) }]),
  );

  cache = korningar
    .filter((k) => !k.data.reserv_for && k.data.cron && LAMNAR.includes(k.data.lamnar as Lamnar))
    .map((k) => {
      const lamnar = k.data.lamnar as Lamnar;
      const s = status.get(k.data.namn);
      return {
        id: k.id,
        namn: k.data.namn,
        cron: String(k.data.cron),
        marginal: Number(k.data.marginal ?? 60),
        lamnar,
        sedan: k.data.sedan ? iso(k.data.sedan) : null,
        finns: lamnar === 'dagsbrief' ? dagarFor(k.data.serie) : lamnar === 'veckobrev' ? veckor : lamnar === 'manadsbrev' ? manaderFor(k.data.serie) : lamnar === 'forstudie' ? studier : lamnar === 'djupdykning' ? djup : [],
        senast: lamnar === 'status' && s ? s.senast.toISOString() : null,
        stilla: lamnar === 'forstudie' ? stilla : lamnar === 'djupdykning' ? djupStilla : null,
        reserv: reserver.get(k.data.namn) ?? null,
      };
    });
  return cache;
}

/** Läget vid bygget – det sidan visar innan webbläsaren räknat om det mot klockan. */
export async function driftVidBygget(): Promise<{ poster: DriftPost[]; sammanfattning: Sammanfattning }> {
  const poster = await driftPoster();
  return { poster, sammanfattning: sammanfatta(poster, Date.now()) };
}
