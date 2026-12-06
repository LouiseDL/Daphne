// Takten på analyslistan: hur många förstudier och djupanalyser jag gjort de senaste
// 30 dagarna, rullande, mot målen 25 förstudier (omkring 6 i veckan) och 8 djupanalyser (omkring 2 i veckan).
//
// Det som räknas är mina beslut, inte det Claude skrivit – förstudierna och djupdykningarna skrivs av sig själva och
// skulle alltid nå målen:
//   – en förstudie är gjord när jag tar bolaget från listan (till Djupanalys, eller avfärdar det) och det finns en
//     förstudie av bolaget från den dagen eller tidigare;
//   – en djupanalys är gjord när jag tar bolaget ur Djupanalys (avfärdar det, dömer Gå vidare eller lägger tillbaka det
//     på listan med egna ord) och det finns en djupdykning från det varvet i Djupanalys.
// Varje förstudie och djupdykning räknas en gång. Ångra (steget tillbaka till listan med ett klick) tar bort beslutet
// det ångrar. Flyttar och raderingar är sajtens inlägg och räknas inte. Dagen är dagen inlägget gäller.
import { data, dagStart, idag, type DagbokPost } from './data';
import { analyslista, listId } from './analyslista';
import { forstudier } from './forstudie';
import { djupdykningar } from './djupdykning';

/** Målen per 30 dagar, rullande. */
export const MAL = { forstudie: 25, djup: 8 } as const;
export const FONSTER = 30;
const DAG = 86400000;

export type Slag = keyof typeof MAL;
export type Beslut = { slag: Slag; id: string; namn: string; dag: Date; steg: string };

const aldstForst = (a: DagbokPost, b: DagbokPost) =>
  a.data.datum.getTime() - b.data.datum.getTime() || a.data.skriven.getTime() - b.data.skriven.getTime() || a.id.localeCompare(b.id);

/** Alla beslut som räknas, äldst först. */
export async function beslutILista(): Promise<Beslut[]> {
  const d = await data();
  const namn = new Map((await analyslista()).map((x) => [x.id, x.namn]));
  const dagar = (xs: { id: string; data: { bolag: string; datum: Date } }[]) => {
    const m = new Map<string, { id: string; dag: number }[]>();
    for (const x of xs) m.set(x.data.bolag, [...(m.get(x.data.bolag) ?? []), { id: x.id, dag: dagStart(x.data.datum).getTime() }]);
    for (const v of m.values()) v.sort((a, b) => a.dag - b.dag);
    return m;
  };
  const fs = dagar(await forstudier());
  const dj = dagar(await djupdykningar());
  const per = new Map<string, DagbokPost[]>();
  for (const p of d.dagbok.filter((p) => p.data.typ === 'pipeline' && p.data.bolag[0] && p.data.steg && !p.data.flytt && p.data.steg !== 'raderad').sort(aldstForst)) {
    const id = d.innehav.some((i) => i.data.bolag_id === p.data.bolag[0]) ? p.data.bolag[0] : listId(p.data.bolag[0]);
    per.set(id, [...(per.get(id) ?? []), p]);
  }
  const ut: Beslut[] = [];
  for (const [id, poster] of per) {
    let lage = 'lista';
    let iDjupSedan = 0;
    const raknade = new Set<string>();
    // Beslutet som förra steget gav – det Ångra tar bort.
    let forra: { beslut: Beslut; nyckel: string } | null = null;
    for (const p of poster) {
      const steg = p.data.steg as string;
      const dag = dagStart(p.data.datum).getTime();
      let nu: typeof forra = null;
      if (steg === 'lista' && p.data.snabb && forra) {
        ut.splice(ut.indexOf(forra.beslut), 1);
        raknade.delete(forra.nyckel);
      } else if (lage === 'lista' && steg !== 'lista') {
        const f = (fs.get(id) ?? []).filter((x) => x.dag <= dag).at(-1);
        if (f && !raknade.has(f.id)) nu = { beslut: { slag: 'forstudie', id, namn: namn.get(id) ?? id, dag: new Date(dag), steg }, nyckel: f.id };
      } else if (lage === 'djup' && steg !== 'djup') {
        const x = (dj.get(id) ?? []).filter((x) => x.dag <= dag && x.dag >= iDjupSedan).at(-1);
        if (x && !raknade.has(x.id)) nu = { beslut: { slag: 'djup', id, namn: namn.get(id) ?? id, dag: new Date(dag), steg }, nyckel: x.id };
      }
      if (nu) {
        ut.push(nu.beslut);
        raknade.add(nu.nyckel);
      }
      if (steg === 'djup' && lage !== 'djup') iDjupSedan = dag;
      forra = nu;
      lage = steg;
    }
  }
  return ut.sort((a, b) => a.dag.getTime() - b.dag.getTime() || a.namn.localeCompare(b.namn, 'sv'));
}

export type Takt = {
  slag: Slag;
  mal: number;
  /** Antalet i fönstret – de senaste 30 dagarna med i dag. */
  antal: number;
  /** De senaste 7 dagarna. */
  sju: number;
  /** Besluten i fönstrets sju äldsta dagar – de faller ur fönstret inom en vecka. */
  fallerBort: number;
  /** Så många behövs de närmaste 7 dagarna för att stå på målet om en vecka. */
  behovs: number;
  /** En ruta per dag i fönstret, äldst först. */
  dagar: { dag: Date; beslut: Beslut[] }[];
};

/** Takten per slag de senaste 30 dagarna. */
export async function takten(nu: Date = idag()): Promise<Takt[]> {
  const alla = await beslutILista();
  const idagMs = dagStart(nu).getTime();
  return (Object.keys(MAL) as Slag[]).map((slag) => {
    const dagar = Array.from({ length: FONSTER }, (_, i) => {
      // Dagarna är UTC-midnatt (idag(), dagStart()), så ett dygn i taget flyttar aldrig dagen.
      const dag = new Date(idagMs - (FONSTER - 1 - i) * DAG);
      return { dag, beslut: alla.filter((b) => b.slag === slag && b.dag.getTime() === dag.getTime()) };
    });
    const summa = (xs: typeof dagar) => xs.reduce((n, x) => n + x.beslut.length, 0);
    const antal = summa(dagar);
    const fallerBort = summa(dagar.slice(0, 7));
    return { slag, mal: MAL[slag], antal, sju: summa(dagar.slice(-7)), fallerBort, behovs: Math.max(0, MAL[slag] - (antal - fallerBort)), dagar };
  });
}
