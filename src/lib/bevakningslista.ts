// Bevakningslistan: bolag jag följer utan att äga dem – peers, kunder och leverantörer till innehaven, de indextunga
// bolagen i jämförelseindexen, bolag jag träffar, teman och bolag som väntar på ett läge.
//
// Listan är startlistan (bevakningslista/lista.yaml – Claudes utkast ur portföljfilernas drivare och indexen) med mina
// inlägg ovanpå: knappen Bevaka sparar ett inlägg av typen bevakningslista i dagboken, och det senaste inlägget per bolag
// gäller – rollen, kopplingen (till), nivån och tickern. Texten i inlägget är varför, med mina ord; när Workern skrev
// texten (utan_ord – bara rollen eller nivån ändrad, eller en borttagning utan kommentar) står varför kvar från förra
// inlägget med mina ord. En borttagning (borttagen: true) tar bort bolaget från listan; ett nytt inlägg lägger tillbaka det.
//
// Ett bolag som ägs i någon portfölj står inte på listan (det följs redan) – raden finns kvar och syns igen när det säljs.
// Kursjobbets siffror (kursen, utvecklingen, multiplarna, börsvärdet och nästa rapport) står i
// bevakning/data/bevakningslista.yaml och läses härifrån. Fälten i bevakningslista/_om-bevakningslistan.md.
import { getCollection, type CollectionEntry } from 'astro:content';
import { data, dagStart, idag, rentText, type DagbokPost } from './data';
import { moten } from './moten';

export type Roll = 'peer' | 'kund' | 'leverantor' | 'index' | 'tema' | 'mote' | 'lage';
export type Niva = 'folj' | 'noga';

/** Rollernas namn – samma ord som rutan Bevaka (BevakaKnapp.astro) och Workern. */
export const ROLL: Record<Roll, string> = {
  peer: 'Peer',
  kund: 'Kund',
  leverantor: 'Leverantör',
  index: 'Indextung',
  tema: 'Tema',
  mote: 'Möte',
  lage: 'Väntar på läge',
};
/** Rollen framför kopplingen: "peer till Neobo", "indextung i MSCI ACWI". */
export const ROLL_TILL: Record<Roll, string> = {
  peer: 'peer till',
  kund: 'kund till',
  leverantor: 'leverantör till',
  index: 'indextung i',
  tema: 'tema:',
  mote: 'möte –',
  lage: 'väntar på läge –',
};
export const NIVA: Record<Niva, string> = { folj: 'Följ', noga: 'Följ noga' };
/** Rollerna som pekar på ett innehav – bolaget står under innehavet på sidan. */
export const MOT_INNEHAV: Roll[] = ['peer', 'kund', 'leverantor'];
/** Hur länge ett bolag får stå utan aktivitet innan kön frågar behåll eller ta bort. */
export const STADA_DAGAR = 182;

export type Kursdata = CollectionEntry<'bevakningsdata'>['data']['bolag'][string];
export type IndexInfo = { id: string; namn: string; portfolj: string | null; per: Date | null; kalla: string | null; url: string | null; vikter: Record<string, number> };

export type Bevakad = {
  id: string;
  namn: string;
  roll: Roll;
  /** Vad rollen pekar på: innehavens id, indexet (msci-acwi, omxspi) eller tesen. */
  till: string[];
  niva: Niva;
  ticker: string | null;
  /** Varför jag följer bolaget – mina ord ur det senaste inlägget med egna ord. */
  varfor: string | null;
  varforPost: DagbokPost | null;
  /** Startlistans rad (Claudes utkast): varifrån den kommer och en not ur drivare. */
  utkast: { kalla: string | null; not: string | null } | null;
  /** Bara startlistan – jag har inte sparat något om bolaget på listan än. */
  baraUtkast: boolean;
  borttagen: boolean;
  /** Det senaste inlägget (borttagningen, när bolaget är borttaget). */
  senastePost: DagbokPost | null;
  /** När bolaget kom på listan, senast (startlistans dag, eller inlägget efter en borttagning). */
  sedan: Date;
  /** Senaste inlägget om bolaget på listan – eller startlistans dag. */
  senaste: Date;
  /** Mina inlägg om bolaget på listan, äldst först. */
  inlagg: DagbokPost[];
  /** Ägs i någon portfölj just nu – står då inte på listan. */
  innehav: boolean;
  /** Kursjobbets siffror, när de finns. */
  tal: Kursdata | null;
};

export type Lista = {
  /** Alla bolag som någon gång stått på listan – också borttagna och de som köpts. */
  alla: Bevakad[];
  /** Bolagen på listan nu (inte borttagna, inte innehav), i namnordning. */
  lista: Bevakad[];
  borttagna: Bevakad[];
  index: IndexInfo[];
  /** Startlistans dag. */
  datum: Date;
  /** Kursjobbet: när siffrorna hämtades, innehavens siffror och bolagen jobbet inte hittade. */
  uppdaterad: Date | null;
  innehavTal: Record<string, Kursdata>;
  /** Kursjobbets siffror per bolag-id – också bolag som bara står på analyslistan (inte på bevakningslistan). */
  bolagTal: Record<string, Kursdata>;
  ejHittade: string[];
};

const aldstForst = (a: DagbokPost, b: DagbokPost) =>
  a.data.datum.getTime() - b.data.datum.getTime() || a.data.skriven.getTime() - b.data.skriven.getTime() || a.id.localeCompare(b.id);

let cache: Lista | null = null;

/** Bevakningslistan: startlistan med mina inlägg ovanpå (se överst). */
export async function bevakningslista(): Promise<Lista> {
  if (cache) return cache;
  const d = await data();
  const start = (await getCollection('bevakningslista'))[0]?.data;
  const tal = (await getCollection('bevakningsdata'))[0]?.data;
  const startDag = start ? dagStart(start.datum) : idag();
  const agda = new Set(d.innehav.filter((i) => !i.data.salt).map((i) => i.data.bolag_id));
  const per = new Map<string, DagbokPost[]>();
  for (const p of d.dagbok.filter((p) => p.data.typ === 'bevakningslista' && p.data.bolag[0]).sort(aldstForst)) {
    const id = p.data.bolag[0];
    per.set(id, [...(per.get(id) ?? []), p]);
  }
  const rader = new Map((start?.bolag ?? []).map((r) => [r.id, r]));
  const ids = [...new Set([...rader.keys(), ...per.keys()])];
  const alla: Bevakad[] = [];
  for (const id of ids) {
    const rad = rader.get(id) ?? null;
    const inlagg = per.get(id) ?? [];
    const senaste = inlagg.at(-1) ?? null;
    const sist = <K extends 'roll' | 'niva' | 'namn' | 'ticker'>(k: K) => [...inlagg].reverse().find((p) => p.data[k] != null && p.data[k] !== '')?.data[k];
    // Kopplingen: det senaste inlägget som inte är en borttagning (en borttagning skickar ingen koppling).
    const tillPost = [...inlagg].reverse().find((p) => !p.data.borttagen && p.data.roll);
    const roll = (sist('roll') as Roll | undefined) ?? rad?.roll ?? 'mote';
    const egnaOrd = [...inlagg].reverse().find((p) => !p.data.utan_ord && !p.data.borttagen && rentText(p.rendered?.html ?? p.body ?? '').trim());
    const borttagen = Boolean(senaste?.data.borttagen);
    // Sedan: startlistans dag, eller första inlägget efter den senaste borttagningen.
    const sistaBort = [...inlagg].reverse().find((p) => p.data.borttagen);
    const efterBort = sistaBort ? inlagg.filter((p) => aldstForst(p, sistaBort) > 0) : inlagg;
    const sedan = borttagen ? dagStart(sistaBort!.data.datum) : sistaBort ? dagStart(efterBort[0]?.data.datum ?? sistaBort.data.datum) : rad ? dagStart(rad.datum ?? startDag) : dagStart(inlagg[0]?.data.datum ?? startDag);
    alla.push({
      id,
      namn: (sist('namn') as string | undefined) ?? rad?.namn ?? namnFor(d, id),
      roll,
      till: tillPost ? tillPost.data.till : (rad?.till ?? []),
      niva: (sist('niva') as Niva | undefined) ?? rad?.niva ?? 'folj',
      ticker: (sist('ticker') as string | undefined) ?? rad?.ticker ?? null,
      varfor: egnaOrd ? rentText(egnaOrd.rendered?.html ?? egnaOrd.body ?? '').replace(/\s+/g, ' ').trim() : (rad?.varfor?.replace(/\s+/g, ' ').trim() ?? null),
      varforPost: egnaOrd ?? null,
      utkast: rad ? { kalla: rad.kalla ?? null, not: rad.not ?? null } : null,
      baraUtkast: inlagg.length === 0 && !rad?.varfor,
      borttagen,
      senastePost: senaste,
      sedan,
      senaste: senaste ? dagStart(senaste.data.datum) : rad?.datum ? dagStart(rad.datum) : startDag,
      inlagg,
      innehav: agda.has(id),
      tal: tal?.bolag?.[id] ?? null,
    });
  }
  const iNamnordning = (a: Bevakad, b: Bevakad) => a.namn.localeCompare(b.namn, 'sv');
  const index: IndexInfo[] = Object.entries(start?.index ?? {}).map(([id, x]) => ({
    id,
    namn: x.namn,
    portfolj: x.portfolj ?? null,
    per: x.per ?? null,
    kalla: x.kalla ?? null,
    url: x.url ?? null,
    vikter: x.vikter ?? {},
  }));
  cache = {
    alla: alla.sort(iNamnordning),
    lista: alla.filter((b) => !b.borttagen && !b.innehav).sort(iNamnordning),
    borttagna: alla.filter((b) => b.borttagen && !b.innehav).sort((a, b) => b.senaste.getTime() - a.senaste.getTime()),
    index,
    datum: startDag,
    uppdaterad: tal?.uppdaterad ?? null,
    innehavTal: tal?.innehav ?? {},
    bolagTal: tal?.bolag ?? {},
    ejHittade: tal?.ej_hittade ?? [],
  };
  return cache;
}

function namnFor(d: Awaited<ReturnType<typeof data>>, id: string): string {
  return d.innehav.find((i) => i.data.bolag_id === id)?.data.bolag ?? d.teser.find((t) => t.id === id || t.data.innehav_id === id)?.data.bolag ?? id;
}

/** Bolaget på listan nu – null när det inte står där (eller är borttaget eller ägs). */
export async function bevakadFor(id: string): Promise<Bevakad | null> {
  return (await bevakningslista()).lista.find((b) => b.id === id) ?? null;
}

/** Bolagen på listan som pekar på ett innehav (peers, kunder, leverantörer) – följ noga först, sedan namnen. */
export async function kopplingarTill(innehavId: string): Promise<Bevakad[]> {
  return (await bevakningslista()).lista
    .filter((b) => b.till.includes(innehavId))
    .sort((a, b) => (a.niva === b.niva ? 0 : a.niva === 'noga' ? -1 : 1) || a.namn.localeCompare(b.namn, 'sv'));
}

/** Indexet ett id pekar på, när det är ett av jämförelseindexen. */
export async function indexFor(id: string): Promise<IndexInfo | null> {
  return (await bevakningslista()).index.find((x) => x.id === id) ?? null;
}

// ---------- Förberedelserna inför möten ----------

let forbCache: CollectionEntry<'motesforberedelser'>[] | null = null;
/** Förberedelserna inför möten (knappen Förbered möte, motesforberedelser/) – senaste först. */
export async function motesforberedelser(): Promise<CollectionEntry<'motesforberedelser'>[]> {
  if (!forbCache) forbCache = (await getCollection('motesforberedelser')).sort((a, b) => b.data.skriven.getTime() - a.data.skriven.getTime() || b.id.localeCompare(a.id));
  return forbCache;
}

// ---------- Aktiviteten och kön ----------

let aktivCache: Map<string, Date> | null = null;
/**
 * Senaste aktiviteten per bolag på listan: ett inlägg om listan, ett möte eller en förberedelse, ett inlägg i dagboken
 * om bolaget (tanke, beslut, målkurs …) eller en markering med bolaget som eget bolag. Startlistans dag räknas som
 * aktivitet för bolagen där, så att kön inte frågar om dem förrän ett halvår efter att listan lades in.
 */
export async function senastAktiv(): Promise<Map<string, Date>> {
  if (aktivCache) return aktivCache;
  const { lista } = await bevakningslista();
  const d = await data();
  const ids = new Set(lista.map((b) => b.id));
  const ut = new Map<string, Date>();
  const satt = (id: string, dag: Date) => {
    if (!ids.has(id)) return;
    const f = ut.get(id);
    if (!f || dag > f) ut.set(id, dag);
  };
  for (const b of lista) satt(b.id, b.sedan > b.senaste ? b.sedan : b.senaste);
  for (const p of d.dagbok) {
    for (const id of p.data.bolag) satt(id, dagStart(p.data.datum));
    if (p.data.typ === 'markering')
      for (const m of p.data.markeringar ?? []) for (const id of Array.isArray(m.bolag) ? m.bolag : []) if (typeof id === 'string') satt(id, dagStart(p.data.datum));
  }
  for (const m of await moten()) for (const id of m.data.bolag) satt(id, dagStart(m.data.datum));
  for (const f of await motesforberedelser()) satt(f.data.bolag, dagStart(f.data.datum));
  aktivCache = ut;
  return ut;
}

/** Kön Bevakningslistan: bolag utan aktivitet på STADA_DAGAR dagar – äldst först. */
export async function attSeOver(nu: Date = idag()): Promise<{ b: Bevakad; aktiv: Date }[]> {
  const { lista } = await bevakningslista();
  const aktiv = await senastAktiv();
  const grans = nu.getTime() - STADA_DAGAR * 86_400_000;
  return lista
    .map((b) => ({ b, aktiv: aktiv.get(b.id) ?? b.sedan }))
    .filter((x) => x.aktiv.getTime() < grans)
    .sort((a, b) => a.aktiv.getTime() - b.aktiv.getTime() || a.b.namn.localeCompare(b.b.namn, 'sv'));
}

// ---------- Siffrorna ----------

/** Andelen som procent med tecken: 0.052 → "+5,2 %". */
export function utvText(x: number | null | undefined, dec = 1): string {
  if (x == null || !Number.isFinite(x)) return '–';
  const v = Math.round(x * 100 * 10 ** dec) / 10 ** dec;
  const s = Math.abs(v).toLocaleString('sv-SE', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${s} %`;
}
export const utvKlass = (x: number | null | undefined) => (x == null || !Number.isFinite(x) || Math.abs(x) < 0.0005 ? '' : x > 0 ? 'pos' : 'neg');
/** En multipel: "18,2x"; null, negativ eller orimlig → "–". */
export function multipel(x: number | null | undefined): string {
  if (x == null || !Number.isFinite(x) || x <= 0 || x > 500) return '–';
  return `${x.toLocaleString('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}x`;
}
/** Börsvärdet i miljoner i kursens valuta: "25 mdr SEK", "840 mn EUR". */
export function borsvardeText(x: number | null | undefined, valuta: string | null | undefined): string {
  if (x == null || !Number.isFinite(x) || x <= 0) return '–';
  const v = (valuta ?? '').toUpperCase();
  if (x >= 1000) return `${(x / 1000).toLocaleString('sv-SE', { maximumFractionDigits: x >= 100_000 ? 0 : 1 })} mdr ${v}`.trim();
  return `${Math.round(x).toLocaleString('sv-SE')} mn ${v}`.trim();
}
