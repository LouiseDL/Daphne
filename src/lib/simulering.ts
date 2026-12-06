// Portföljsimulering: datan som sidan /portfoljsimulering/ räknar med i webbläsaren, satt ihop vid bygget.
//
//   raderna      dagens innehav per portfölj (vikten i dag, övertygelse, risk/reward, korg, värdedrivare och faktorer ur
//                Portföljkonstruktion; målkurs, uppsida och förväntad avkastning ur Möjligheter; kursen och valutan ur
//                kurser/; dagsvolymen och börsvärdet ur bevakning/data/likviditet.yaml; nyckeltalen ur nyckeltal.yaml)
//                och resten (kassan – för Globalfond också de innehav som inte är inlagda, för PA-Mini fonderna);
//   det faktiska när portföljfilen har antalet aktier (antal, antal_per): antalet gånger senaste kursen ger varje
//                postens värde, portföljens värde och vikterna i dag – med affärerna i transaktionslistorna efter
//                antal_per inräknade, och fonderna i portföljfilen (fonder, PA-Mini) som en post i värdet;
//   kandidaterna bolag som kan läggas till: den andra portföljens innehav, analyslistan, sålda innehav som följs och
//                bolagen kursjobbet hämtar likviditet för (DCF:n och simuleringarna);
//   riskmodellen två års veckoavkastning i kronor – volatiliteten per bolag och korrelationerna, krympta mot
//                genomsnittet – och korrelationen med jämförelseindexen (OMXSPI, MSCI ACWI);
//   sparade      simuleringarna i dagboken (typ simulering), med skuggportföljen: hur målportföljen gått sedan den
//                sparades mot portföljen som den var då.
//
// Räknemotorn är src/lib/simmotor.ts; reglerna står i simulering/regler.yaml.
import { getCollection, type CollectionEntry } from 'astro:content';
import { data, url, iso, uppladdadeAffarer, type DagbokPost } from './data';
import { kursfiler, lokal, kronorPer, senasteKurs, indexUtveckling, harIndexSerie, type Kursfil } from './kurser';
import { konstruktion } from './konstruktion';
import { tavla, type Mojlighet } from './mojligheter';
import { STORLEKAR, type Rad, type Riskmodell, type StilId, type Storlek } from './simmotor';

export type Regler = CollectionEntry<'simuleringregler'>['data'];
type Likv = CollectionEntry<'likviditet'>['data'];

/** Kostnaden för en portfölj: standarden i simulering/regler.yaml (kostnad) med portföljens egna siffror ovanpå
 *  (kostnad.portfoljer.<portfölj>). */
export type Kostnad = {
  courtage_bp: number;
  spread_bp: Record<Storlek, number>;
  paverkan_k: number;
  valutavaxling_bp: number;
  valutavaxling_vid: ('kop' | 'salj')[];
};

export function kostnadFor(R: Regler, portfolj: string): Kostnad {
  const k = R.kostnad;
  const o: Regler['kostnad']['portfoljer'][string] = k.portfoljer[portfolj] ?? {};
  const spread = Object.fromEntries(STORLEKAR.map((s) => [s, k.spread_bp[s]])) as Record<Storlek, number>;
  if (typeof o.spread_bp === 'number') for (const s of STORLEKAR) spread[s] = o.spread_bp;
  else if (o.spread_bp) for (const s of STORLEKAR) if (typeof o.spread_bp[s] === 'number') spread[s] = o.spread_bp[s]!;
  return {
    courtage_bp: o.courtage_bp ?? k.courtage_bp,
    spread_bp: spread,
    paverkan_k: o.paverkan_k ?? k.paverkan_k,
    valutavaxling_bp: o.valutavaxling_bp ?? k.valutavaxling_bp,
    valutavaxling_vid: [...(o.valutavaxling_vid ?? k.valutavaxling_vid)],
  };
}

/** Kostnaden i ord, för metoden och kolumnens förklaring. */
export function kostnadText(k: Kostnad): string {
  const n = (x: number) => x.toLocaleString('sv-SE', { maximumFractionDigits: 2 });
  const spread = STORLEKAR.map((s) => k.spread_bp[s]);
  const harSpread = spread.some((x) => x > 0);
  const delar = [`courtage ${n(k.courtage_bp)} punkter`];
  if (harSpread) delar.push(`halva spreaden efter storleksklass (${n(Math.min(...spread))}–${n(Math.max(...spread))} punkter)`);
  if (k.paverkan_k > 0) delar.push(`marknadspåverkan enligt kvadratrotsregeln, ${n(k.paverkan_k)} × daglig volatilitet × √(ordern ÷ dagsvolymen)`);
  if (k.valutavaxling_bp > 0 && k.valutavaxling_vid.length) {
    const vid = k.valutavaxling_vid.includes('kop') && k.valutavaxling_vid.includes('salj') ? 'köp och sälj' : k.valutavaxling_vid.includes('kop') ? 'köp' : 'sälj';
    delar.push(`valutaväxling ${n(k.valutavaxling_bp)} punkter på ${vid} i annan valuta än kronor`);
  }
  return `${delar.join(' + ')}${!harSpread && k.paverkan_k <= 0 ? ' – ingen spread eller marknadspåverkan' : ''}`;
}

/** Den faktiska portföljen: antalet aktier per antal_per och affärerna efter den dagen, gånger senaste kursen. */
export type Faktiskt = {
  /** Portföljens värde i miljoner kronor – aktierna och fonderna (PA-Mini), utan kassa. */
  varde: number;
  /** Fondernas värde i miljoner kronor enligt portföljfilen (fonder), 0 när portföljen inte har några. */
  fonder: number;
  /** Dagen fondvärdena gäller. */
  fonderPer: string | null;
  /** Kassan i miljoner kronor enligt portföljfilen (kassa – likvider och valutaterminer, Globalfond), 0 utan. */
  kassa: number;
  /** Dagen kassan gäller. */
  kassaPer: string | null;
  kursDatum: string | null;
  antalPer: string;
  /** Affärer ur transaktionslistorna efter antal_per som räknats in. */
  affarer: number;
  /** Bolag i de affärerna som inte finns i portföljfilen – de räknas inte. */
  okanda: string[];
};

export type PortfoljData = {
  id: string;
  namn: string;
  index: string | null;
  /** Indexet i riskmodellen (namnet), om det finns en serie. */
  riskIndex: string | null;
  per: string | null;
  /** Storleken ur simulering/regler.yaml (miljoner kronor) – gäller när det faktiska värdet saknas. */
  storlek: number | null;
  faktiskt: Faktiskt | null;
  /** Varför det faktiska värdet inte kunde räknas (antal eller kurs saknas), annars null. */
  faktisktSaknas: string | null;
  restNamn: string;
  restKassa: boolean;
  /** Raden resten i ord på sidan (efter namnet): "inte inlagda", eller fonderna och dagen de gäller. */
  restText: string;
  /** Vad resten kallas när den tar skillnaden ("Kassan", "Fonderna", "Övriga och kassan"). */
  restEtikett: string;
  ucits: boolean;
  /** Kostnaden per affär för portföljen, och den i ord. */
  kostnad: Kostnad;
  kostnadText: string;
  rader: Rad[];
};

export type Sparad = {
  id: string;
  datum: string;
  skriven: string;
  portfolj: string;
  namn: string;
  text: string;
  vikter: Record<string, number>;
  nu: Record<string, number>;
  rest: number | null;
  nya: NonNullable<DagbokPost['data']['nya']>;
  installningar: Record<string, unknown>;
  sammanfattning: Record<string, number | null>;
  href: string;
  /** Skuggportföljen: avkastningen sedan simuleringen sparades (procent, i kronor). */
  skugga: {
    dagar: number;
    till: string;
    simulering: number | null;
    portfoljen: number | null;
    index: number | null;
    tackning: number;
  } | null;
};

export type Simuleringsdata = {
  regler: Regler;
  portfoljer: PortfoljData[];
  kandidater: Rad[];
  risk: Riskmodell;
  namn: {
    faktorer: Record<string, string>;
    vardedrivare: Record<string, string>;
    korgar: Record<string, string>;
    korgKort: Record<string, string>;
    faktorKort: Record<string, string>;
    drivareKort: Record<string, string>;
  };
  modell: CollectionEntry<'konstruktion'>['data']['modell'];
  balans: CollectionEntry<'konstruktion'>['data']['balans'];
  usdSek: number | null;
  kursDatum: string | null;
  likviditetDatum: string | null;
  likviditetHamtat: string | null;
  sektorer: string[];
  sparade: Sparad[];
};

// ---------------------------------------------------------------- land och region

const LAND_EFTER_BORS: [RegExp, string][] = [
  [/stockholm|first north|spotlight|ngm/i, 'Sverige'],
  [/helsinki/i, 'Finland'],
  [/copenhagen|köpenhamn/i, 'Danmark'],
  [/oslo/i, 'Norge'],
  [/xetra|frankfurt/i, 'Tyskland'],
  [/amsterdam/i, 'Nederländerna'],
  [/paris/i, 'Frankrike'],
  [/brussels|bryssel/i, 'Belgien'],
  [/dublin/i, 'Irland'],
  [/milano/i, 'Italien'],
  [/london/i, 'Storbritannien'],
  [/six|swiss/i, 'Schweiz'],
  [/tokyo/i, 'Japan'],
  [/toronto|tsx/i, 'Kanada'],
  [/b3|são paulo|sao paulo/i, 'Brasilien'],
  [/nyse|nasdaq \(usa\)|nasdaq usa/i, 'USA'],
];
const LAND_EFTER_ANDELSE: Record<string, string> = {
  ST: 'Sverige', HE: 'Finland', CO: 'Danmark', OL: 'Norge', DE: 'Tyskland', F: 'Tyskland', AS: 'Nederländerna', PA: 'Frankrike',
  BR: 'Belgien', IR: 'Irland', MI: 'Italien', L: 'Storbritannien', SW: 'Schweiz', T: 'Japan', TO: 'Kanada', SA: 'Brasilien', MC: 'Spanien',
};
const REGION: Record<string, string> = {
  Sverige: 'Norden', Finland: 'Norden', Danmark: 'Norden', Norge: 'Norden',
  USA: 'Nordamerika', Kanada: 'Nordamerika', Japan: 'Asien', Brasilien: 'Latinamerika',
};
export const landEfterBors = (bors: string): string => LAND_EFTER_BORS.find(([re]) => re.test(bors))?.[1] ?? 'Okänt';
export const landEfterTicker = (yahoo: string | undefined | null): string => {
  if (!yahoo) return 'Okänt';
  const m = /\.([A-Z]{1,2})$/.exec(yahoo.toUpperCase());
  return m ? (LAND_EFTER_ANDELSE[m[1]] ?? 'Okänt') : 'USA';
};
export const region = (land: string): string => REGION[land] ?? (land === 'Okänt' ? 'Okänd' : 'Övriga Europa');
const sektorNamn = (s: string) => s.split(/\s[–-]\s/)[0].trim();

// ---------------------------------------------------------------- hjälp

const finns = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const runda = (x: number, d: number) => Math.round(x * 10 ** d) / 10 ** d;
const fredag = (d: Date) => {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dag = (x.getUTCDay() + 6) % 7; // måndag = 0
  x.setUTCDate(x.getUTCDate() + (4 - dag));
  return x.toISOString().slice(0, 10);
};

let regelCache: Promise<Regler> | null = null;
export function regler(): Promise<Regler> {
  if (!regelCache)
    regelCache = getCollection('simuleringregler').then((c) => {
      const r = c.find((x) => x.id === 'simulering');
      if (!r) throw new Error('simulering/regler.yaml saknas');
      return r.data;
    });
  return regelCache;
}

/** Om portföljen simuleras på sidan (simuleras i regler.yaml) – alla när fältet saknas. Globalfond simuleras sedan
 *  4 december 2026 i Excel-filen och har därför ingen simulering och inga länkar dit på sajten. */
export async function simuleras(): Promise<(portfolj: string | null | undefined) => boolean> {
  const s = (await regler()).simuleras;
  return (portfolj) => !!portfolj && (!s || s.includes(portfolj));
}

async function likv(): Promise<Likv | null> {
  return (await getCollection('likviditet')).find((x) => x.id === 'likviditet')?.data ?? null;
}

// ---------------------------------------------------------------- riskmodellen

/** Veckokurserna i lokal valuta och veckornas valutakurser – ur likviditet.yaml när den har bolaget, annars ur kurser/. */
type Serie = { valuta: string; kurs: (number | null)[] };

function veckogrid(L: Likv | null, filer: Kursfil[]): string[] {
  if (L && L.veckor.length >= 30) return L.veckor;
  const sista = filer.at(-1)?.data.datum;
  if (!sista) return [];
  const slut = fredag(sista);
  const ut: string[] = [];
  for (let i = 103; i >= 0; i--) {
    const d = new Date(`${slut}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 7 * i);
    ut.push(d.toISOString().slice(0, 10));
  }
  return ut;
}

/** Den sista kursfilen i varje vecka (null om veckan saknar fil). */
function filerPerVecka(grid: string[], filer: Kursfil[]): (Kursfil | null)[] {
  const per = new Map<string, Kursfil>();
  for (const f of filer) per.set(fredag(f.data.datum), f);
  return grid.map((v) => per.get(v) ?? null);
}

function serieUrKurser(id: string, veckofiler: (Kursfil | null)[]): Serie | null {
  let valuta: string | null = null;
  for (let i = veckofiler.length - 1; i >= 0 && !valuta; i--) {
    const k = veckofiler[i] ? lokal(veckofiler[i]!, id) : null;
    if (k) valuta = k.valuta === 'GBX' ? 'GBP' : k.valuta;
  }
  if (!valuta) return null;
  const kurs = veckofiler.map((f) => {
    const k = f ? lokal(f, id) : null;
    if (!k) return null;
    const v = k.valuta === 'GBX' ? 'GBP' : k.valuta;
    const x = k.valuta === 'GBX' ? k.kurs / 100 : k.kurs;
    return v === valuta ? x : null;
  });
  return kurs.filter((x) => x != null).length >= 4 ? { valuta, kurs } : null;
}

function avkastning(s: Serie, fx: ((valuta: string) => number | null)[]): (number | null)[] {
  const sek = s.kurs.map((k, i) => {
    const f = fx[i](s.valuta);
    return k != null && f != null ? k * f : null;
  });
  return sek.map((x, i) => (i > 0 && x != null && sek[i - 1] != null && sek[i - 1]! > 0 ? x / sek[i - 1]! - 1 : null));
}

function stdav(xs: number[]): number {
  const m = xs.reduce((s, x) => s + x, 0) / xs.length;
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1));
}

function korrelation(a: (number | null)[], b: (number | null)[], min: number): number | null {
  const x: number[] = [];
  const y: number[] = [];
  for (let i = 0; i < a.length; i++) if (a[i] != null && b[i] != null) (x.push(a[i]!), y.push(b[i]!));
  if (x.length < min) return null;
  const mx = x.reduce((s, v) => s + v, 0) / x.length;
  const my = y.reduce((s, v) => s + v, 0) / y.length;
  let t = 0;
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < x.length; i++) {
    t += (x[i] - mx) * (y[i] - my);
    sx += (x[i] - mx) ** 2;
    sy += (y[i] - my) ** 2;
  }
  return sx > 0 && sy > 0 ? t / Math.sqrt(sx * sy) : null;
}

function riskmodell(
  ids: string[],
  serier: Map<string, Serie>,
  indexSerier: Map<string, { serie: Serie; kalla: string }>,
  grid: string[],
  veckofiler: (Kursfil | null)[],
  R: Regler,
): { modell: Riskmodell; sigma: Map<string, number | null>; momentum: Map<string, number | null> } {
  // Valutakursen veckan i: den veckans sista kursfil, annars den närmast före.
  const fx = veckofiler.map((_, i) => (valuta: string) => {
    for (let j = i; j >= 0 && j >= i - 3; j--) if (veckofiler[j]) return kronorPer(veckofiler[j]!, valuta);
    return null;
  });
  const min = R.risk.min_veckor;
  const avk = new Map<string, (number | null)[]>();
  const sigma = new Map<string, number | null>();
  const momentum = new Map<string, number | null>();
  for (const id of ids) {
    const s = serier.get(id);
    if (!s) {
      sigma.set(id, null);
      momentum.set(id, null);
      continue;
    }
    const r = avkastning(s, fx);
    const giltiga = r.filter((x): x is number => x != null);
    sigma.set(id, giltiga.length >= min ? stdav(giltiga) * Math.sqrt(52) : null);
    if (giltiga.length >= min) avk.set(id, r);
    // Momentum 12–1: kursen för fyra veckor sedan mot för ett år sedan, i lokal valuta.
    const n = s.kurs.length;
    const nu = s.kurs[n - 5];
    const da = s.kurs[n - 53];
    momentum.set(id, nu != null && da != null && da > 0 ? (nu / da - 1) * 100 : null);
  }
  const med = ids.filter((id) => avk.has(id));
  const index = new Map(med.map((id, i) => [id, i]));
  const raa: (number | null)[][] = med.map(() => med.map(() => null));
  const alla: number[] = [];
  for (let i = 0; i < med.length; i++)
    for (let j = i + 1; j < med.length; j++) {
      const k = korrelation(avk.get(med[i])!, avk.get(med[j])!, min);
      raa[i][j] = raa[j][i] = k;
      if (k != null) alla.push(k);
    }
  const snitt = alla.length ? alla.reduce((s, x) => s + x, 0) / alla.length : 0.3;
  const d = R.risk.krympning;
  const korr = med.map((_, i) => med.map((_, j) => (i === j ? 1 : runda((1 - d) * (raa[i][j] ?? snitt) + d * snitt, 3))));
  const sigmor = med.map((id) => sigma.get(id)!).sort((a, b) => a - b);
  const medianSigma = sigmor.length ? sigmor[Math.floor(sigmor.length / 2)] : 0.25;
  const ix: Riskmodell['index'] = {};
  for (const [namn, { serie, kalla }] of indexSerier) {
    const r = avkastning(serie, fx);
    const giltiga = r.filter((x): x is number => x != null);
    if (giltiga.length < min) continue;
    const k = med.map((id) => korrelation(avk.get(id)!, r, min));
    const kk = k.filter((x): x is number => x != null);
    const s = kk.length ? kk.reduce((a, b) => a + b, 0) / kk.length : 0.5;
    ix[namn] = { sigma: stdav(giltiga) * Math.sqrt(52), korr: k.map((x) => runda((1 - d) * (x ?? s) + d * s, 3)), snitt: runda(s, 3), kalla };
  }
  return {
    modell: { ids: med, korr, snittKorr: runda(snitt, 3), medianSigma, index: ix, veckor: grid.length, fran: grid[0] ?? null, till: grid.at(-1) ?? null },
    sigma: new Map([...sigma].map(([id, s]) => [id, s])),
    momentum,
  };
}

// ---------------------------------------------------------------- sammanställningen

let cache: Promise<Simuleringsdata> | null = null;
export function simuleringsdata(): Promise<Simuleringsdata> {
  if (!cache) cache = bygg();
  return cache;
}

async function bygg(): Promise<Simuleringsdata> {
  const R = await regler();
  const L = await likv();
  const d = await data();
  const K = await konstruktion();
  const T = await tavla();
  const filer = await kursfiler();
  const senaste = filer.at(-1) ?? null;
  const uppladdade = await uppladdadeAffarer();
  const nyckeltal = new Map((await getCollection('nyckeltal')).map((x) => [x.id, x.data as Record<string, any>]));
  const fxIdag = (valuta: string | null | undefined) => (senaste && valuta ? kronorPer(senaste, valuta.toUpperCase() === 'GBX' ? 'GBX' : valuta) : null);
  const usdSek = fxIdag('USD');

  // Möjligheternas rader per bolag (innehaven per portfölj, kandidaterna en gång).
  const moj = new Map<string, Mojlighet>();
  for (const p of T.portfoljer) for (const m of [...p.rader, ...p.utanKurs]) moj.set(`${m.id}:${p.id}`, m);
  const mojKand = new Map<string, Mojlighet>();
  for (const m of [...T.kandidater, ...T.kandidaterUtan]) mojKand.set(m.id, m);
  const mojFor = (id: string, pf: string | null) => (pf ? moj.get(`${id}:${pf}`) : undefined) ?? mojKand.get(id) ?? [...moj.values()].find((m) => m.id === id) ?? null;

  // Alla bolag i portföljfilerna (också sålda) – sektor, börs och ticker för kandidaterna.
  const filInfo = new Map<string, CollectionEntry<'innehav'>>();
  for (const i of d.innehav) if (!filInfo.has(i.data.bolag_id) || !i.data.salt) filInfo.set(i.data.bolag_id, i);

  // ---------- Riskmodellen
  const grid = veckogrid(L, filer);
  const veckofiler = filerPerVecka(grid, filer);
  const universum = new Set<string>();
  for (const p of K.portfoljer) for (const r of p.rader) universum.add(r.id);
  for (const m of mojKand.values()) universum.add(m.id);
  for (const [id, b] of Object.entries(L?.bolag ?? {})) if (b.kandidat || !universum.has(id)) universum.add(id);
  const serier = new Map<string, Serie>();
  const likvGrid = L && L.veckor.length === grid.length && L.veckor.every((v, i) => v === grid[i]);
  for (const id of universum) {
    const b = L?.bolag[id];
    if (likvGrid && b && b.kurs_v.length === grid.length && b.kurs_v.filter((x) => x != null).length >= 4) serier.set(id, { valuta: b.valuta.toUpperCase() === 'GBX' ? 'GBP' : b.valuta.toUpperCase(), kurs: b.kurs_v });
    else {
      const s = serieUrKurser(id, veckofiler);
      if (s) serier.set(id, s);
    }
  }
  const indexSerier = new Map<string, { serie: Serie; kalla: string }>();
  for (const [namn, x] of Object.entries(L?.index ?? {}))
    if (likvGrid && x.kurs_v.length === grid.length) indexSerier.set(namn, { serie: { valuta: x.valuta.toUpperCase(), kurs: x.kurs_v }, kalla: x.kalla ?? 'Börsdata' });
  // Indexen i kurser/ när likviditeten saknar dem (OMXSPI finns där sedan 2024).
  for (const p of d.portfoljer) {
    const namn = p.data.index;
    if (!namn || indexSerier.has(namn)) continue;
    const kurs = veckofiler.map((f) => (f && harIndexSerie(f, namn) ? ((f.data.index as Record<string, number>)[namn] ?? null) : null));
    if (kurs.filter((x) => x != null).length >= R.risk.min_veckor) indexSerier.set(namn, { serie: { valuta: 'SEK', kurs }, kalla: 'kurser/' });
  }
  const ids = [...universum].sort();
  const { modell: risk, sigma, momentum } = riskmodell(ids, serier, indexSerier, grid, veckofiler, R);
  const riskIndex = new Map(risk.ids.map((id, i) => [id, i]));

  // ---------- En rad
  /** Dagen för den senaste kursfilen som har bolagets kurs (ÅÅÅÅ-MM-DD). */
  const kursDag = new Map<string, string>();
  const kursDatumFor = (id: string) => {
    if (!kursDag.has(id)) {
      const f = [...filer].reverse().find((x) => lokal(x, id));
      kursDag.set(id, f ? iso(f.data.datum) : '');
    }
    return kursDag.get(id) || null;
  };
  const likvFor = (id: string) => {
    const b = L?.bolag[id];
    if (!b) return { adv20: null, adv60: null, oms20: null, oms60: null, borsvarde: null, kalla: null as string | null };
    const f = fxIdag(b.valuta);
    const fOms = fxIdag(b.oms_valuta ?? b.valuta);
    const msek = (x: number | null | undefined, fx = f) => (finns(x) && fx != null ? runda(x * fx, 3) : null);
    return { adv20: b.adv20 ?? null, adv60: b.adv60 ?? null, oms20: msek(b.oms20, fOms), oms60: msek(b.oms60, fOms), borsvarde: msek(b.borsvarde), kalla: b.volym ?? b.kalla ?? 'Börsdata' };
  };
  const stilFor = (id: string): Rad['stil'] => {
    const n = nyckeltal.get(id);
    const v = n?.varderingen ?? {};
    const r = n?.r12 ?? {};
    const x = (y: unknown) => (finns(y) ? y : null);
    const s: Partial<Record<StilId, number | null>> = {
      pe: x(v.p_e),
      evEbit: x(v.ev_ebit),
      kfAvk: x(v.kassaflodesavkastning),
      direkt: x(v.direktavkastning),
      roe: x(v.roe),
      ebitMarginal: x(r.ebit_marginal),
      omsTillvaxt: x(r.omsattning_tillvaxt),
      epsTillvaxt: x(r.eps_tillvaxt),
      nettoskuldEbit: x(v.nettoskuld_ebit),
      momentum: momentum.get(id) ?? null,
    };
    return s;
  };
  const borsvardeUrNyckeltal = (id: string) => {
    const n = nyckeltal.get(id);
    const bv = n?.varderingen?.borsvarde;
    const f = fxIdag(n?.rapportvaluta);
    return finns(bv) && f != null ? runda(bv * f, 1) : null;
  };

  function rad(
    id: string,
    slag: Rad['slag'],
    vikt: number,
    bas: {
      namn: string;
      ticker: string;
      bors: string | null;
      yahoo?: string | null;
      sektor: string | null;
      utkast?: boolean;
      kalla?: string | null;
      overtygelse: number | null;
      riskReward: number | null;
      korg: string | null;
      vardedrivare: string[];
      faktorer: string[];
      taggUtkast: boolean;
    },
    m: Mojlighet | null,
  ): Rad {
    const lb = L?.bolag[id];
    // Kursen: den senaste i kurser/, men likviditetens (kursjobbet, samma handelsdag eller senare) när kursfilernas är
    // äldre – bolagen Börsdata saknar (Tokyo, B3) står ofta bara där. Samma valuta krävs.
    const skDatum = m?.kurs ? kursDatumFor(id) : null;
    const lbValuta = lb?.valuta ? (lb.valuta.toUpperCase() === 'GBX' ? 'GBP' : lb.valuta.toUpperCase()) : null;
    const skValuta = m?.kurs ? (m.kurs.valuta === 'GBX' ? 'GBP' : m.kurs.valuta) : null;
    const nyare = Boolean(m?.kurs && finns(lb?.kurs) && L?.datum && skDatum && L.datum > skDatum && lbValuta === skValuta);
    const sk = nyare ? null : (m?.kurs ?? null);
    const kurs = sk ? (sk.valuta === 'GBX' ? sk.kurs / 100 : sk.kurs) : finns(lb?.kurs) ? (lb!.valuta.toUpperCase() === 'GBX' ? lb!.kurs! / 100 : lb!.kurs!) : null;
    const valuta = sk ? (sk.valuta === 'GBX' ? 'GBP' : sk.valuta) : (lbValuta ?? 'SEK');
    const malkurs = m?.varde != null ? (m.kurs?.valuta === 'GBX' ? m.varde / 100 : m.varde) : null;
    const li = likvFor(id);
    const land = bas.bors ? landEfterBors(bas.bors) : landEfterTicker(bas.yahoo ?? lb?.yahoo);
    return {
      id,
      namn: bas.namn,
      ticker: bas.ticker,
      slag,
      kalla: bas.kalla ?? null,
      utkast: bas.utkast,
      vikt: runda(vikt, 2),
      kurs,
      valuta,
      fx: fxIdag(valuta),
      malkurs: malkurs != null ? runda(malkurs, 2) : null,
      uppsida: m?.uppsida != null ? runda(m.uppsida, 1) : null,
      forvantad: m?.forvantad != null ? runda(m.forvantad, 1) : null,
      overtygelse: bas.overtygelse,
      riskReward: bas.riskReward,
      korg: bas.korg,
      vardedrivare: bas.vardedrivare,
      faktorer: bas.faktorer,
      taggUtkast: bas.taggUtkast,
      sektor: bas.sektor ? sektorNamn(bas.sektor) : 'Okänd',
      land,
      region: region(land),
      borsvarde: li.borsvarde ?? borsvardeUrNyckeltal(id),
      rostfaktor: R.roster[id]?.faktor ?? null,
      adv20: li.adv20,
      adv60: li.adv60,
      oms20: li.oms20,
      oms60: li.oms60,
      likvKalla: li.kalla,
      sigma: sigma.get(id) != null ? runda(sigma.get(id)!, 4) : null,
      r: riskIndex.get(id) ?? -1,
      stil: stilFor(id),
    };
  }

  // ---------- Portföljerna
  const portfoljer: PortfoljData[] = [];
  for (const vy of K.portfoljer) {
    const p = vy.portfolj;
    const rader: Rad[] = vy.rader
      .filter((r) => (r.vikt ?? 0) > 0 || (r.viktFil ?? 0) > 0 || r.innehav.data.vikt == null)
      .map((r) =>
        rad(
          r.id,
          'innehav',
          r.vikt ?? r.viktFil ?? 0,
          {
            namn: r.namn,
            ticker: r.innehav.data.ticker,
            bors: r.innehav.data.bors,
            sektor: r.innehav.data.sektor,
            utkast: r.innehav.data.utkast,
            overtygelse: r.overtygelse,
            riskReward: r.riskReward,
            korg: r.korg,
            vardedrivare: r.vardedrivare,
            faktorer: r.faktorer,
            taggUtkast: r.taggKalla === 'utkast',
          },
          mojFor(r.id, p.id),
        ),
      );
    // Det faktiska: antalet aktier per antal_per och affärerna i transaktionslistorna efter den dagen, gånger senaste
    // kursen i kronor. Vikterna i dag blir postens andel av aktievärdet (utan kassa). Saknar något innehav antal eller
    // kurs gäller vikterna i portföljfilen, framräknade med kurserna (som på Portföljkonstruktion).
    let faktiskt: Faktiskt | null = null;
    let faktisktSaknas: string | null = null;
    const antalPer = p.data.antal_per ? iso(p.data.antal_per) : null;
    // Fonderna (PA-Mini): värdet per fond enligt portföljfilen – en post i portföljens värde, aldrig analyserad.
    const fondLista = p.data.fonder?.lista ?? [];
    const fonderMsek = fondLista.reduce((s, f) => s + f.varde, 0) / 1e6;
    const fonderPer = p.data.fonder?.per ? iso(p.data.fonder.per) : null;
    // Kassan (Globalfond): likvider och terminer i kronor enligt portföljfilen – en del av värdet, så att vikterna blir
    // andelen av hela fondens värde (UCITS 5/10/40 mäts mot den). Den blir raden Kassa (resten).
    const kassaMsek = (p.data.kassa?.varde ?? 0) / 1e6;
    const kassaPer = p.data.kassa?.per ? iso(p.data.kassa.per) : null;
    const medAntal = vy.rader.filter((r) => r.innehav.data.antal != null);
    if (antalPer && medAntal.length) {
      const utan = vy.rader.filter((r) => r.innehav.data.antal == null).map((r) => r.namn);
      const antal = new Map(medAntal.map((r) => [r.id, r.innehav.data.antal!]));
      let affarer = 0;
      const okanda = new Set<string>();
      for (const a of uppladdade) {
        if (a.portfolj !== p.id || iso(a.datum) <= antalPer) continue;
        if (!antal.has(a.bolag)) {
          okanda.add(a.namn || a.bolag);
          continue;
        }
        antal.set(a.bolag, antal.get(a.bolag)! + (a.typ === 'kop' ? a.antal : -a.antal));
        affarer++;
      }
      const utanKurs: string[] = [];
      const varden = new Map<string, number>();
      for (const r of rader) {
        const n = Math.max(0, antal.get(r.id) ?? 0);
        const kr = finns(r.kurs) && finns(r.fx) ? r.kurs * r.fx : null;
        if (n > 0 && kr == null) utanKurs.push(r.namn);
        else varden.set(r.id, (n * (kr ?? 0)) / 1e6);
      }
      const aktier = [...varden.values()].reduce((s, x) => s + x, 0);
      const total = aktier + fonderMsek + kassaMsek;
      if (utan.length) faktisktSaknas = `Antalet aktier saknas för ${utan.join(', ')} i portföljfilen.`;
      else if (utanKurs.length) faktisktSaknas = `Kursen saknas för ${utanKurs.join(', ')}.`;
      else if (total <= 0) faktisktSaknas = 'Portföljens värde blev noll.';
      else {
        // Vikterna i procent med fyra decimaler (också en post på några tusenlappar syns); avrundningen läggs på den
        // största posten så att aktierna tillsammans blir deras andel – 100 utan fonder och kassa, annars resten efter dem.
        for (const r of rader) {
          r.antal = Math.max(0, antal.get(r.id) ?? 0);
          r.vikt = runda((100 * (varden.get(r.id) ?? 0)) / total, 4);
        }
        const kvar = runda(runda((100 * aktier) / total, 4) - rader.reduce((s, r) => s + r.vikt, 0), 4);
        const storst = [...rader].sort((a, b) => b.vikt - a.vikt)[0];
        if (storst && kvar !== 0) storst.vikt = runda(storst.vikt + kvar, 4);
        // Sålt helt efter antal_per: raden försvinner (affären står i transaktionslistan).
        for (let i = rader.length - 1; i >= 0; i--) if (rader[i].antal === 0) rader.splice(i, 1);
        faktiskt = {
          varde: runda(total, 4),
          fonder: runda(fonderMsek, 4),
          fonderPer,
          kassa: runda(kassaMsek, 4),
          kassaPer,
          kursDatum: senaste ? iso(senaste.data.datum) : null,
          antalPer,
          affarer,
          okanda: [...okanda],
        };
      }
    }
    // Med det faktiska väger aktierna 100 – eller, med fonder, det som blir kvar när fonderna räknats; annars filens vikter.
    const summa = faktiskt ? 100 - (100 * (faktiskt.fonder + faktiskt.kassa)) / faktiskt.varde : rader.reduce((s, r) => s + r.vikt, 0);
    const restInfo = R.rest[p.id] ?? { namn: 'Kassa', kassa: true };
    const dagText = (x: string) => `${Number(x.slice(8, 10))}/${Number(x.slice(5, 7))}`;
    const restText = fondLista.length
      ? `${fondLista.length} ${fondLista.length === 1 ? 'fond' : 'fonder'}${fonderPer ? `, värde ${dagText(fonderPer)}` : ''}`
      : restInfo.kassa
        ? ''
        : 'inte inlagda';
    const restEtikett = restInfo.kassa ? 'Kassan' : fondLista.length ? 'Fonderna' : 'Övriga och kassan';
    rader.push({
      id: 'rest',
      namn: restInfo.namn,
      ticker: '',
      slag: 'rest',
      vikt: runda(Math.max(0, 100 - summa), 2),
      kurs: null,
      valuta: 'SEK',
      fx: 1,
      malkurs: null,
      uppsida: null,
      forvantad: null,
      overtygelse: null,
      riskReward: null,
      korg: null,
      vardedrivare: [],
      faktorer: [],
      taggUtkast: false,
      sektor: restInfo.kassa ? 'Kassa' : 'Övrigt',
      land: restInfo.kassa ? 'Kassa' : 'Övrigt',
      region: restInfo.kassa ? 'Kassa' : 'Övrigt',
      borsvarde: null,
      adv20: null,
      adv60: null,
      oms20: null,
      oms60: null,
      likvKalla: null,
      sigma: null,
      r: -1,
      stil: {},
    });
    const ix = p.data.index ?? null;
    const kostnad = kostnadFor(R, p.id);
    portfoljer.push({
      id: p.id,
      namn: p.data.namn,
      index: ix,
      riskIndex: ix && risk.index[ix] ? ix : null,
      per: p.data.per ? iso(p.data.per) : null,
      storlek: R.storlek_msek[p.id] ?? null,
      faktiskt,
      faktisktSaknas,
      restNamn: restInfo.namn,
      restKassa: restInfo.kassa,
      restText,
      restEtikett,
      ucits: R.ucits.portfoljer.includes(p.id),
      kostnad,
      kostnadText: kostnadText(kostnad),
      rader,
    });
  }

  // ---------- Kandidaterna: den andra portföljens innehav, Möjligheternas kandidater och kursjobbets.
  const kandidater = new Map<string, Rad>();
  for (const vy of K.portfoljer) {
    for (const r of vy.rader) {
      if (kandidater.has(r.id) || !((r.vikt ?? 0) > 0)) continue;
      kandidater.set(
        r.id,
        rad(
          r.id,
          'kandidat',
          0,
          {
            namn: r.namn,
            ticker: r.innehav.data.ticker,
            bors: r.innehav.data.bors,
            sektor: r.innehav.data.sektor,
            kalla: `I ${vy.portfolj.data.namn}`,
            overtygelse: r.overtygelse,
            riskReward: r.riskReward,
            korg: r.korg,
            vardedrivare: r.vardedrivare,
            faktorer: r.faktorer,
            taggUtkast: r.taggKalla === 'utkast',
          },
          mojFor(r.id, vy.portfolj.id),
        ),
      );
    }
  }
  for (const m of mojKand.values()) {
    if (kandidater.has(m.id)) continue;
    const fi = filInfo.get(m.id);
    const utkast = K.konfig.utkast[m.id];
    kandidater.set(
      m.id,
      rad(
        m.id,
        'kandidat',
        0,
        {
          namn: m.namn,
          ticker: fi?.data.ticker ?? '',
          bors: fi?.data.bors ?? null,
          sektor: fi?.data.sektor ?? null,
          kalla: m.kandidat,
          overtygelse: m.overtygelse,
          riskReward: m.riskReward,
          korg: m.korg,
          vardedrivare: utkast?.vardedrivare ?? [],
          faktorer: utkast?.faktorer ?? [],
          taggUtkast: Boolean(utkast),
        },
        m,
      ),
    );
  }
  for (const [id, b] of Object.entries(L?.bolag ?? {})) {
    if (kandidater.has(id) || portfoljer.some((p) => p.rader.some((r) => r.id === id))) continue;
    const fi = filInfo.get(id);
    kandidater.set(
      id,
      rad(
        id,
        'kandidat',
        0,
        {
          namn: fi?.data.bolag ?? b.namn ?? id,
          ticker: fi?.data.ticker ?? b.yahoo ?? '',
          bors: fi?.data.bors ?? null,
          yahoo: b.yahoo,
          sektor: fi?.data.sektor ?? null,
          kalla: fi?.data.salt ? 'Sålt innehav' : 'DCF eller simulering',
          overtygelse: null,
          riskReward: null,
          korg: K.konfig.utkast[id]?.korg ?? null,
          vardedrivare: K.konfig.utkast[id]?.vardedrivare ?? [],
          faktorer: K.konfig.utkast[id]?.faktorer ?? [],
          taggUtkast: Boolean(K.konfig.utkast[id]),
        },
        mojFor(id, null),
      ),
    );
  }

  // ---------- De sparade simuleringarna och skuggportföljen
  const sparade: Sparad[] = [];
  const poster = d.dagbok.filter((x) => x.data.typ === 'simulering' && x.data.portfolj).sort((a, b) => b.data.skriven.getTime() - a.data.skriven.getTime());
  for (const x of poster) {
    const v = (x.data.vikter ?? {}) as Record<string, number>;
    const nu = (x.data.nu ?? {}) as Record<string, number>;
    const start = [...filer].reverse().find((f) => f.data.datum <= x.data.datum) ?? null;
    let skugga: Sparad['skugga'] = null;
    if (start && senaste && senaste.data.datum > start.data.datum) {
      const avk = (vikter: Record<string, number>) => {
        let s = 0;
        let w = 0;
        let alla = 0;
        for (const [id, vikt] of Object.entries(vikter)) {
          if (id === 'rest' || !(vikt > 0)) continue;
          alla += vikt;
          const a = iKr(start, id);
          const b = iKr(senaste, id);
          if (a == null || b == null || a <= 0) continue;
          s += vikt * (b / a - 1);
          w += vikt;
        }
        // Det som saknar kurs räknas som kassa (noll); täckningen säger hur mycket.
        return { avk: alla > 0 ? s : null, tackning: alla > 0 ? (w / alla) * 100 : 0 };
      };
      const sim = avk(v);
      const fore = avk(nu);
      const pf = d.portfoljer.find((p) => p.id === x.data.portfolj);
      const ix = pf?.data.index ? indexUtveckling(pf.data.index, start, senaste) : null;
      skugga = {
        dagar: Math.round((senaste.data.datum.getTime() - start.data.datum.getTime()) / 86400000),
        till: iso(senaste.data.datum),
        simulering: sim.avk != null ? runda(sim.avk, 2) : null,
        portfoljen: fore.avk != null ? runda(fore.avk, 2) : null,
        index: ix != null ? runda(ix * 100, 2) : null,
        tackning: Math.round(sim.tackning),
      };
    }
    sparade.push({
      id: x.id,
      datum: iso(x.data.datum),
      skriven: x.data.skriven.toISOString(),
      portfolj: x.data.portfolj!,
      namn: x.data.namn ?? 'Simulering',
      text: x.body?.trim() ?? '',
      vikter: v,
      nu,
      rest: finns(x.data.rest) ? x.data.rest : null,
      nya: x.data.nya ?? [],
      installningar: (x.data.installningar ?? {}) as Record<string, unknown>,
      sammanfattning: (x.data.sammanfattning ?? {}) as Record<string, number | null>,
      href: url.dagbok(x.id),
      skugga,
    });
  }

  const namn = {
    faktorer: Object.fromEntries(K.konfig.faktorer.map((x) => [x.id, x.namn])),
    vardedrivare: Object.fromEntries(K.konfig.vardedrivare.map((x) => [x.id, x.namn])),
    korgar: Object.fromEntries(K.konfig.korgar.map((x) => [x.id, x.namn])),
    korgKort: Object.fromEntries(K.konfig.korgar.map((x) => [x.id, x.kort ?? x.namn])),
    faktorKort: Object.fromEntries(K.konfig.faktorer.map((x) => [x.id, x.kort ?? x.namn])),
    drivareKort: Object.fromEntries(K.konfig.vardedrivare.map((x) => [x.id, x.kort ?? x.namn])),
  };
  const sektorer = [...new Set([...portfoljer.flatMap((p) => p.rader), ...kandidater.values()].map((r) => r.sektor).filter((s) => s && !['Kassa', 'Övrigt', 'Okänd'].includes(s)))].sort((a, b) => a.localeCompare(b, 'sv'));

  return {
    regler: R,
    portfoljer,
    kandidater: [...kandidater.values()].sort((a, b) => a.namn.localeCompare(b.namn, 'sv')),
    risk,
    namn,
    modell: K.konfig.modell,
    balans: K.konfig.balans,
    usdSek,
    kursDatum: senaste ? iso(senaste.data.datum) : null,
    likviditetDatum: L?.datum ?? null,
    likviditetHamtat: L?.hamtat ?? null,
    sektorer,
    sparade,
  };
}

/** Kursen i kronor (GBX räknas om). */
function iKr(fil: Kursfil, id: string): number | null {
  const k = lokal(fil, id);
  if (!k) return null;
  const f = kronorPer(fil, k.valuta);
  return f == null ? null : k.kurs * f;
}

export { senasteKurs };
