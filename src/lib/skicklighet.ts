// Skicklighet: besluten i Beslutsloggen mätta som Inalytics, Essentia och Cabot mäter förvaltare – hit rate,
// payoff (win/loss), nyköp mot tillköp, försäljningar mot ett slumpmässigt alternativ, alfaavklingning och
// storlekssättning – och därtill det de inte har: mina motiveringar, övertygelsen, skälen och flaggan.
// Allt räknas vid bygget ur beslutslogg/beslut.yaml, dagboken, kurser/ (stängningskurser) och portföljfilerna.
// Avkastningen mäts i kronor, relativt portföljens jämförelseindex, från stängningen på beslutsdagen.
import { getCollection } from 'astro:content';
import { data, idag, plusDagar, dagStart, beslutsUppgifter, flaggaVidBeslut, saknarMotivering, analysLankar, iFacit, VARFOR_INFO, kategoriIPortfoljen, agareIAndraPortfoljer, type FlaggaVidBeslut, type DagbokPost } from './data';
import { kursfiler, iKronor, lokal, indexUtveckling, harIndexSerie, type Kursfil } from './kurser';
import { regler } from './oversyn';

export type HK = '1m' | '3m' | '6m' | '12m' | 'nu';
export const HORISONTER: { k: HK; dagar: number; namn: string; kort: string }[] = [
  { k: '1m', dagar: 30, namn: '1 månad', kort: '1 mån' },
  { k: '3m', dagar: 91, namn: '3 månader', kort: '3 mån' },
  { k: '6m', dagar: 182, namn: '6 månader', kort: '6 mån' },
  { k: '12m', dagar: 365, namn: '12 månader', kort: '12 mån' },
  { k: 'nu', dagar: 0, namn: 'hittills', kort: 'hittills' },
];
export type Kategori = 'ny' | 'okning' | 'minskning' | 'avslut';
export const KATEGORI: Record<Kategori, string> = { ny: 'Nyköp', okning: 'Tillköp', minskning: 'Delförsäljning', avslut: 'Slutlig försäljning' };

export type Affar = {
  id: string;
  bolag: string;
  bolagId: string;
  portfolj: string;
  typ: 'kop' | 'salj';
  kategori: Kategori;
  datum: Date;
  /** Relativ avkastning mot index före affären (procentenheter), 1, 3 och 6 månader. */
  fore: { '1m': number | null; '3m': number | null; '6m': number | null };
  /** Relativ avkastning mot index efter affären (procentenheter) per horisont; null när horisonten inte nåtts. */
  efter: Record<HK, number | null>;
  /** Absolut avkastning i kronor efter affären. */
  abs: Record<HK, number | null>;
  /** Index under samma period. */
  index: Record<HK, number | null>;
  /** För försäljningar: den genomsnittliga relativa avkastningen för de andra innehaven – vad en slumpmässig försäljning hade gett. */
  alternativ: Record<HK, number | null>;
  /** Affär inom tre dagar från en rapport i rapportkalendern. */
  vidRapport: boolean;
  overtygelse: number | null;
  /** Risk/reward 1–5 ur dagboken, skild från övertygelsen (från 2026-10-29). */
  riskReward: number | null;
  /** Typ av skäl – det gamla valet, till och med 30 oktober 2026. */
  skal: string[];
  /** Varför nu ur dagboken (VARFOR) – sedan 30 oktober 2026. */
  varfor: string | null;
  flagga: FlaggaVidBeslut;
  egenDatapunkt: boolean;
  medTes: boolean;
  medMotivering: boolean;
  /** Antal affärer i samma bolag och riktning inom episoden (för att visa att tillköpen hänger ihop). */
  episod: string;
  /** Enheten: episoden över alla portföljer – affärer i samma bolag och riktning inom 45 dagar från den förra, i vilken
   *  portfölj som helst, är ett beslut när allt räknas samman (bolaget är en enhet över portföljerna, 6 november 2026). */
  enhet: string;
  /** En ny post i portföljen i ett bolag som en annan portfölj redan ägde: portföljerna som ägde det. Affären räknas då
   *  som tillköp (okning), inte nyköp. Tom annars. */
  nyIPortfoljen: string[];
  /** PA-Mini-affären som speglar en PA-affär (speglar: <id>): räknas i PA-Mini men inte i totalen, där PA-affären räknas. */
  speglar: string | null;
  // ---------- Sammanhanget, räknat ur data – inget av det här skrivs för hand ----------
  /** Tranchen i enheten: 1 för den första affären i bolaget och riktningen i någon portfölj, 2 för nästa … */
  tranch: number;
  /** Dagar sedan senaste rapporten (0 = samma dag) och till nästa, ur rapportkalendern (som börjar 8 oktober 2026). */
  rapportSedan: number | null;
  rapportTill: number | null;
  /** Efter rapport (högst 7 dagar sedan), inför rapport (högst 14 dagar kvar), mellan rapporter, eller okänt. */
  rapportLage: RapportLage;
  /** Affärer i motsatt riktning i samma portfölj inom tre dagar – ett byte, mätt som det köpta mot det sålda. */
  par: string[];
  /** Dagar sedan senaste egna analysen av bolaget före affären, och om motiveringen hänvisar till en analys. */
  analysDagar: number | null;
  analysLank: boolean;
  /** Dagar sedan senaste översynen av bolaget i dagboken. */
  oversynDagar: number | null;
  /** En punkt i Tes-banken i rörelse: flaggad i briefen inom sju dagar, eller besvarad i dagboken inom 14 dagar. */
  punkt: boolean;
  /** Domen Investera på analyslistan inom 120 dagar före affären. */
  domInvestera: boolean;
  /** Vikten och målvikten när beslutet skrevs (ögonblicksbild från formuläret, sedan 30 oktober 2026). */
  vikt: number | null;
  malvikt: number | null;
  /** Ändrades övertygelsen och risk/reward mot min förra bedömning av bolaget? null när det inte går att avgöra. */
  ovAndrad: boolean | null;
  rrAndrad: boolean | null;
  /** Information (bolaget, analysen) eller inte (priset, portföljen, byte) – Varför nu sammanslaget. */
  info: 'ja' | 'nej' | null;
  /** Säger mot data: stöder sammanhanget svaret på Varför nu? null när svaret saknas eller inte går att pröva. */
  stod: boolean | null;
  stodText: string;
  /** Köpt mot briefens 🟡/🔴 eller utan tes, med den extra meningen. */
  trots: boolean;
};
export type RapportLage = 'efter' | 'infor' | 'mellan' | 'okand';
export const RAPPORT_LAGE: Record<RapportLage, string> = {
  efter: 'Efter rapport (högst 7 dagar)',
  infor: 'Inför rapport (högst 14 dagar)',
  mellan: 'Mellan rapporterna',
  okand: 'Okänt (före 8 oktober 2026 eller saknas i kalendern)',
};

/** Utfallet räknat så att plus är rätt: köp som slagit index, försäljning där aktien gått sämre än index. */
export function utfall(a: Affar, h: HK): number | null {
  const r = a.efter[h];
  if (r === null) return null;
  return a.typ === 'kop' ? r : -r;
}

/** Hit rate med Wilsons 95-procentiga konfidensintervall, payoff och break-even. */
export type Statistik = {
  n: number;
  traffar: number;
  hitRate: number | null;
  ki: [number, number] | null;
  /** Genomsnittlig vinst delad med genomsnittlig förlust (1,0 = neutralt). */
  payoff: number | null;
  breakEven: number | null;
  snitt: number | null;
  snittVinst: number | null;
  snittForlust: number | null;
  /** Tvåsidigt binomialtest mot 50 %: p-värde. */
  p: number | null;
  /** Hit rate × payoff-ramverket: förväntat bidrag per beslut i procentenheter. */
  bidrag: number | null;
};

export function statistik(utfallen: (number | null)[]): Statistik {
  const u = utfallen.filter((x): x is number => x !== null);
  const n = u.length;
  const vinster = u.filter((x) => x > 0);
  const forluster = u.filter((x) => x < 0);
  const traffar = vinster.length;
  if (n === 0) return { n: 0, traffar: 0, hitRate: null, ki: null, payoff: null, breakEven: null, snitt: null, snittVinst: null, snittForlust: null, p: null, bidrag: null };
  const h = traffar / n;
  const z = 1.96;
  const mitt = (h + (z * z) / (2 * n)) / (1 + (z * z) / n);
  const bredd = (z * Math.sqrt((h * (1 - h)) / n + (z * z) / (4 * n * n))) / (1 + (z * z) / n);
  const snittVinst = vinster.length ? vinster.reduce((a, b) => a + b, 0) / vinster.length : null;
  const snittForlust = forluster.length ? forluster.reduce((a, b) => a + b, 0) / forluster.length : null;
  const payoff = snittVinst !== null && snittForlust !== null && snittForlust !== 0 ? snittVinst / Math.abs(snittForlust) : null;
  return {
    n,
    traffar,
    hitRate: h,
    ki: [Math.max(0, mitt - bredd), Math.min(1, mitt + bredd)],
    payoff,
    breakEven: h > 0 ? (1 - h) / h : null,
    snitt: u.reduce((a, b) => a + b, 0) / n,
    snittVinst,
    snittForlust,
    p: binomP(traffar, n),
    bidrag: u.reduce((a, b) => a + b, 0) / n,
  };
}

/** Tvåsidigt binomialtest mot p = 0,5. */
function binomP(k: number, n: number): number {
  if (n === 0) return 1;
  const logC = (n: number, k: number) => {
    let s = 0;
    for (let i = 1; i <= k; i++) s += Math.log(n - k + i) - Math.log(i);
    return s;
  };
  const avvik = Math.abs(k - n / 2);
  let p = 0;
  for (let i = 0; i <= n; i++) if (Math.abs(i - n / 2) >= avvik - 1e-9) p += Math.exp(logC(n, i) - n * Math.log(2));
  return Math.min(1, p);
}

/** Hur många beslut som krävs: hit rate som är skild från 50 % (tvåsidigt p < 0,05) vid n beslut. */
export function kravdHitRate(n: number): number {
  for (let k = Math.ceil(n / 2); k <= n; k++) if (binomP(k, n) < 0.05) return k / n;
  return 1;
}

/** Kategorin i den egna portföljen (data.ts) – i Skicklighet görs en ny post till ett tillköp när en annan portfölj
 *  redan ägde bolaget. */
const kategoriAv = kategoriIPortfoljen;

/** Första kursfilen på eller efter dagen (bara till och med den senaste filen), annars null. */
function filFranOchMed(filer: Kursfil[], dag: Date, id: string): Kursfil | null {
  return filer.find((f) => f.data.datum >= dag && lokal(f, id)) ?? null;
}
function filTillOchMed(filer: Kursfil[], dag: Date, id: string): Kursfil | null {
  for (let i = filer.length - 1; i >= 0; i--) if (filer[i].data.datum <= dag && lokal(filer[i], id)) return filer[i];
  return null;
}
function harIndex(f: Kursfil, namn: string) {
  return harIndexSerie(f, namn);
}

/** Relativ avkastning i procentenheter mellan två filer: bolaget i kronor minus index. */
function relativ(id: string, indexNamn: string, fran: Kursfil, till: Kursfil): { rel: number | null; abs: number | null; index: number | null } {
  const a = iKronor(fran, id);
  const b = iKronor(till, id);
  const abs = a && b ? b / a - 1 : null;
  const ix = harIndex(fran, indexNamn) && harIndex(till, indexNamn) ? indexUtveckling(indexNamn, fran, till) : null;
  return { rel: abs !== null && ix !== null ? (abs - ix) * 100 : null, abs: abs !== null ? abs * 100 : null, index: ix !== null ? ix * 100 : null };
}

let cache: Promise<Skicklighet> | null = null;

export type Skicklighet = {
  affarer: Affar[];
  nu: Date;
  senasteFil: Date;
  indexNamn: Record<string, string>;
  /** Affärerna i PA-Mini som speglar en PA-affär – med i PA-Mini:s egna tal, inte i totalen. */
  speglade: Affar[];
  /** Alfaavklingningen: genomsnittlig kumulativ relativ avkastning för köpen, per antal dagar efter köpet. */
  avklingning: { dagar: number; snitt: number; n: number }[];
  /** Alfaavklingningen för ett urval av affärerna – en portfölj. */
  avklingningAv: (lista: Affar[]) => { dagar: number; snitt: number; n: number }[];
  /** Storlekssättningen per portfölj: innehaven i viktgrupper mot det likaviktade snittet av samma innehav. */
  storlek: StorlekPortfolj[];
};
export type StorlekPortfolj = {
  portfolj: string;
  namn: string;
  per: Date | null;
  antal: number;
  grupper: { namn: string; antal: number; vikt: number; avk: Record<Exclude<HK, 'nu'>, number | null> }[];
  /** Det likaviktade snittet av innehaven. */
  likaviktat: Record<Exclude<HK, 'nu'>, number | null>;
  /** Portföljen viktad som i portföljfilen (vikterna räknade bakåt – en uppskattning). */
  viktat: Record<Exclude<HK, 'nu'>, number | null>;
  /** De fem största mot resten. */
  basta: { antal: number; avk: Record<Exclude<HK, 'nu'>, number | null> };
  resten: { antal: number; avk: Record<Exclude<HK, 'nu'>, number | null> };
};

export function skicklighet(): Promise<Skicklighet> {
  if (!cache) cache = rakna();
  return cache;
}

async function rakna(): Promise<Skicklighet> {
  const d = await data();
  const filer = await kursfiler();
  const rapporter = await getCollection('rapporter');
  const nu = idag();
  const senasteFil = filer.at(-1)?.data.datum ?? nu;
  const indexNamn: Record<string, string> = Object.fromEntries(d.portfoljer.map((p) => [p.id, p.data.index ?? '']));
  // till den dagen: allt såldes eller köptes tillbaka då, så horisonter efter den räknas inte och "hittills" slutar där.
  const slutFor = (portfolj: string): Date => {
    const a = d.portfoljer.find((p) => p.id === portfolj)?.data.avslutad;
    const t = a ? dagStart(a) : null;
    return t && t < senasteFil ? t : senasteFil;
  };
  const tesBolag = new Set(d.teser.map((t) => t.data.innehav_id).filter(Boolean));
  const H = HORISONTER.filter((h) => h.k !== 'nu');

  // Innehaven per portfölj vid en viss dag: de som finns i portföljfilen och inte sålts före dagen, plus de som
  // köpts (nyköp i loggen) senast den dagen. Används för det slumpmässiga alternativet vid försäljningar.
  const nykop = d.beslut.filter((b) => !b.data.hedge && kategoriAv(b.data.typ, b.data.atgard, b.data.storlek) === 'ny');
  const innehavVid = (portfolj: string, dag: Date) =>
    d.innehav
      .filter((i) => i.data.portfolj === portfolj)
      .filter((i) => !i.data.salt || i.data.salt > dag)
      .filter((i) => {
        const k = nykop.find((b) => b.data.portfolj === portfolj && b.data.bolag_id === i.data.bolag_id);
        return !k || k.data.datum <= dag;
      })
      .map((i) => i.data.bolag_id);

  const agare = await agareIAndraPortfoljer();
  const alla: Affar[] = [];
  // När varje beslut skrevs (dagbokens tid, annars mitt på affärens dag) – för att hitta bedömningen före det.
  const beslutTid = new Map<string, Date>();
  const episodNyckel = new Map<string, string>();
  const enhetNyckel = new Map<string, string>();
  // (speglar – PA-Mini som gjorde samma affär som PA samma vecka) är samma beslut: den räknas i PA-Mini:s egna tal men
  // en gång i totalen, i affären den speglar (skilda åt sist, speglade).
  // Affärer före portföljens facit_fran (PA-Mini före 4 augusti 2026, då jag inte fick handla som jag ville) räknas inte.
  for (const b of [...d.beslut].filter((x) => !x.data.hedge && iFacit(x, d.portfoljer)).sort((a, b) => a.data.datum.getTime() - b.data.datum.getTime())) {
    const id = b.data.bolag_id;
    const ix = indexNamn[b.data.portfolj];
    const slut = slutFor(b.data.portfolj);
    const dag = dagStart(b.data.datum);
    const start = filTillOchMed(filer, dag, id);
    const efter = {} as Record<HK, number | null>;
    const abs = {} as Record<HK, number | null>;
    const index = {} as Record<HK, number | null>;
    const alternativ = {} as Record<HK, number | null>;
    const andra = b.data.typ === 'salj' ? innehavVid(b.data.portfolj, dag).filter((x) => x !== id) : [];
    const raknaTill = (till: Kursfil | null, k: HK) => {
      if (!start || !till || till === start || !ix) {
        efter[k] = abs[k] = index[k] = alternativ[k] = null;
        return;
      }
      const r = relativ(id, ix, start, till);
      efter[k] = r.rel;
      abs[k] = r.abs;
      index[k] = r.index;
      if (andra.length) {
        const rs = andra.map((x) => relativ(x, ix, start, till).rel).filter((x): x is number => x !== null);
        alternativ[k] = rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : null;
      } else alternativ[k] = null;
    };
    for (const h of H) {
      const mal = plusDagar(dag, h.dagar);
      // Horisonten är nådd först när en kursfil finns på eller efter måldagen.
      raknaTill(mal <= slut ? filFranOchMed(filer, mal, id) : null, h.k);
    }
    raknaTill(filTillOchMed(filer, slut, id), 'nu');
    const fore = { '1m': null as number | null, '3m': null as number | null, '6m': null as number | null };
    for (const [k, dagar] of [['1m', 30], ['3m', 91], ['6m', 182]] as const) {
      const f = filTillOchMed(filer, plusDagar(dag, -dagar), id);
      fore[k] = start && f && f !== start && ix ? relativ(id, ix, f, start).rel : null;
    }
    const u = beslutsUppgifter(b.id, d.dagbok, b.data);
    // Bolaget är en enhet över portföljerna: en ny post i ett bolag som en annan portfölj redan ägde är ett tillköp.
    const iPortfoljen = kategoriAv(b.data.typ, b.data.atgard, b.data.storlek);
    const agsI = iPortfoljen === 'ny' ? agare({ id: b.id, bolagId: id, portfolj: b.data.portfolj, datum: b.data.datum }) : [];
    const kategori: Kategori = iPortfoljen === 'ny' && agsI.length ? 'okning' : iPortfoljen;
    const vidRapport = rapporter.some((r) => r.data.bolag === id && Math.abs(dagStart(r.data.datum).getTime() - dag.getTime()) <= 3 * 86400000);
    // Episod: affärer i samma bolag och riktning som ligger inom 45 dagar från den förra hör ihop.
    const nyckel = `${b.data.portfolj}:${id}:${b.data.typ}`;
    const forra = episodNyckel.get(nyckel);
    const forraDatum = forra ? alla.find((a) => a.episod === forra)?.datum : null;
    const episod = forra && forraDatum && dag.getTime() - forraDatum.getTime() <= 45 * 86400000 ? forra : `${nyckel}:${b.id}`;
    episodNyckel.set(nyckel, episod);
    // Enheten: samma regel över alla portföljer.
    const eNyckel = `${id}:${b.data.typ}`;
    const eForra = enhetNyckel.get(eNyckel);
    const eForraDatum = eForra ? alla.find((a) => a.enhet === eForra)?.datum : null;
    const enhet = eForra && eForraDatum && dag.getTime() - eForraDatum.getTime() <= 45 * 86400000 ? eForra : `${eNyckel}:${b.id}`;
    enhetNyckel.set(eNyckel, enhet);
    alla.push({
      id: b.id,
      bolag: b.data.bolag,
      bolagId: id,
      portfolj: b.data.portfolj,
      typ: b.data.typ,
      kategori,
      datum: dag,
      fore,
      efter,
      abs,
      index,
      alternativ,
      vidRapport,
      overtygelse: u.overtygelse,
      riskReward: u.riskReward,
      skal: u.skal,
      varfor: u.varfor,
      flagga: flaggaVidBeslut(b.data.flagga),
      egenDatapunkt: !/^(Tolkning|Som )/.test(b.data.datapunkt),
      medTes: tesBolag.has(id),
      medMotivering: !saknarMotivering(b.data.motivering),
      episod,
      enhet,
      nyIPortfoljen: agsI,
      speglar: b.data.speglar ?? null,
      tranch: alla.filter((a) => a.enhet === enhet && !a.speglar).length + 1,
      rapportSedan: null,
      rapportTill: null,
      rapportLage: 'okand',
      par: [],
      analysDagar: null,
      analysLank: u.inlagg.some((p) => analysLankar(p.body).length > 0) || analysLankar(b.data.motivering).length > 0,
      oversynDagar: null,
      punkt: false,
      domInvestera: false,
      vikt: u.kontext?.vikt ?? null,
      malvikt: u.kontext?.malvikt ?? null,
      ovAndrad: null,
      rrAndrad: null,
      info: u.varfor ? (VARFOR_INFO[u.varfor] ?? null) : null,
      stod: null,
      stodText: '',
      trots: Boolean(u.trots),
    });
    beslutTid.set(b.id, u.inlagg.find((p) => p.data.typ === 'beslut')?.data.skriven ?? new Date(dag.getTime() + 12 * 3600000));
  }
  sammanhang(alla, d, rapporter, beslutTid);
  const affarer = alla.filter((a) => !a.speglar);
  const speglade = alla.filter((a) => a.speglar);

  // Alfaavklingningen: köpen (nyköp och tillköp) följda dag för dag, relativt index, i genomsnitt.
  const steg = [5, 10, 15, 20, 30, 45, 60, 90, 120, 150, 180, 240, 300, 365];
  const avklingningAv = (lista: Affar[]) => {
    const avklingning: Skicklighet['avklingning'] = [];
    const kop = lista.filter((a) => a.typ === 'kop');
    for (const dagar of steg) {
      const v: number[] = [];
      for (const a of kop) {
        const mal = plusDagar(a.datum, dagar);
        if (mal > slutFor(a.portfolj)) continue;
        const start = filTillOchMed(filer, a.datum, a.bolagId);
        const till = filFranOchMed(filer, mal, a.bolagId);
        if (!start || !till || till === start) continue;
        const r = relativ(a.bolagId, indexNamn[a.portfolj], start, till).rel;
        if (r !== null) v.push(r);
      }
      if (v.length >= 3) avklingning.push({ dagar, snitt: v.reduce((x, y) => x + y, 0) / v.length, n: v.length });
    }
    return avklingning;
  };
  const avklingning = avklingningAv(affarer);

  // Storlekssättningen: nuvarande vikter mot avkastningen bakåt. Vikterna är dagens, så vinnare har växt in i de
  // stora grupperna – det står i texten på sidan.
  const storlek: StorlekPortfolj[] = [];
  for (const p of d.portfoljer) {
    const innehav = d.innehav.filter((i) => i.data.portfolj === p.id && !i.data.salt && i.data.vikt != null && i.data.vikt > 0);
    if (innehav.length < 4) continue;
    const slut = filer.at(-1);
    if (!slut) continue; // inga kursfiler ännu (en ny sajt innan kursjobbet kört)
    const avkFor = (id: string, h: (typeof H)[number]): number | null => {
      const fran = filTillOchMed(filer, plusDagar(slut.data.datum, -h.dagar), id);
      const till = filTillOchMed(filer, slut.data.datum, id);
      if (!fran || !till || fran === till) return null;
      const a = iKronor(fran, id);
      const b = iKronor(till, id);
      return a && b ? (b / a - 1) * 100 : null;
    };
    const rader = innehav.map((i) => ({ id: i.data.bolag_id, vikt: i.data.vikt!, avk: Object.fromEntries(H.map((h) => [h.k, avkFor(i.data.bolag_id, h)])) as Record<Exclude<HK, 'nu'>, number | null> }));
    const snitt = (lista: typeof rader, h: Exclude<HK, 'nu'>, viktad = false) => {
      const x = lista.filter((r) => r.avk[h] !== null);
      if (!x.length) return null;
      if (!viktad) return x.reduce((s, r) => s + r.avk[h]!, 0) / x.length;
      const w = x.reduce((s, r) => s + r.vikt, 0);
      return x.reduce((s, r) => s + r.avk[h]! * r.vikt, 0) / w;
    };
    const likaviktat = Object.fromEntries(H.map((h) => [h.k, snitt(rader, h.k)])) as StorlekPortfolj['likaviktat'];
    const viktat = Object.fromEntries(H.map((h) => [h.k, snitt(rader, h.k, true)])) as StorlekPortfolj['viktat'];
    const sorterade = [...rader].sort((a, b) => b.vikt - a.vikt);
    const antalGrupper = sorterade.length >= 15 ? 5 : sorterade.length >= 8 ? 4 : 3;
    const namn = antalGrupper === 5 ? ['Största femtedelen', 'Näst största', 'Mellersta', 'Näst minsta', 'Minsta femtedelen'] : antalGrupper === 4 ? ['Största fjärdedelen', 'Näst största', 'Näst minsta', 'Minsta fjärdedelen'] : ['Största tredjedelen', 'Mellersta', 'Minsta tredjedelen'];
    const grupper = namn.map((n, g) => {
      const fran = Math.floor((g * sorterade.length) / antalGrupper);
      const till = Math.floor(((g + 1) * sorterade.length) / antalGrupper);
      const del = sorterade.slice(fran, till);
      return {
        namn: n,
        antal: del.length,
        vikt: del.reduce((s, r) => s + r.vikt, 0),
        avk: Object.fromEntries(H.map((h) => [h.k, snitt(del, h.k) === null || likaviktat[h.k] === null ? null : snitt(del, h.k)! - likaviktat[h.k]!])) as StorlekPortfolj['likaviktat'],
      };
    });
    const topp = sorterade.slice(0, 5);
    const rest = sorterade.slice(5);
    const rel = (lista: typeof rader) => Object.fromEntries(H.map((h) => [h.k, snitt(lista, h.k) === null || likaviktat[h.k] === null ? null : snitt(lista, h.k)! - likaviktat[h.k]!])) as StorlekPortfolj['likaviktat'];
    // De fem största mot resten: snittet för de fem minus snittet för de övriga.
    const motResten = Object.fromEntries(H.map((h) => [h.k, snitt(topp, h.k) === null || snitt(rest, h.k) === null ? null : snitt(topp, h.k)! - snitt(rest, h.k)!])) as StorlekPortfolj['likaviktat'];
    storlek.push({ portfolj: p.id, namn: p.data.namn, per: p.data.per ?? null, antal: rader.length, grupper, likaviktat, viktat, basta: { antal: topp.length, avk: motResten }, resten: { antal: rest.length, avk: rel(rest) } });
  }

  return { affarer, speglade, nu, senasteFil, indexNamn, avklingning, avklingningAv, storlek };
}

// ---------- Stora utfall: uppföljningen vid 3, 6 och 12 månader ----------

export type UppfHorisont = '3m' | '6m' | '12m';
export const UPPF_HORISONTER: { k: UppfHorisont; dagar: number; namn: string; kort: string }[] = HORISONTER.filter(
  (h): h is (typeof HORISONTER)[number] & { k: UppfHorisont } => h.k === '3m' || h.k === '6m' || h.k === '12m',
);

/** Ett beslut att följa upp: tillköpen inom 45 dagar räknas som ett beslut – över alla portföljer (enheten, bolaget är
 *  en enhet sedan 6 november 2026), så att samma beslut i PA och fonden följs upp en gång – och pekar på den första
 *  affären i Beslutsloggen. Utfallet är snittet av affärerna, räknat så att plus är rätt. */
export type StortUtfall = {
  nyckel: string;
  id: string;
  affarer: string[];
  bolag: string;
  bolagId: string;
  portfolj: string;
  typ: 'kop' | 'salj';
  kategori: Kategori;
  datum: Date;
  horisont: UppfHorisont;
  /** Dagen horisonten nåddes – kön håller beslutet ett antal dagar efter den. */
  forfaller: Date;
  utfall: number;
  ratt: boolean;
  /** Aktien i kronor och index under samma period, i procent (snitt över affärerna). */
  abs: number | null;
  index: number | null;
};

const snittAv = (v: (number | null)[]): number | null => {
  const x = v.filter((y): y is number => y !== null);
  return x.length ? x.reduce((a, b) => a + b, 0) / x.length : null;
};

/** Besluten som gått mycket bättre eller sämre än index vid 3, 6 eller 12 månader och väntar på min uppföljning –
 *  gränserna och hur länge ett beslut ligger kvar står i bevakning/regler.yaml (stora_utfall). Ett beslut kommer upp
 *  vid varje horisont där utfallet når gränsen; det försvinner när jag följt upp det vid den horisonten eller när
 *  fönstret gått ut. Avslutade portföljer räknas inte. Äldst först – de faller bort först. */
export async function storaUtfall(nu: Date = idag()): Promise<StortUtfall[]> {
  const s = await skicklighet();
  const d = await data();
  const r = (await regler()).stora_utfall;
  const avslutade = new Set(d.portfoljer.filter((p) => p.data.avslutad).map((p) => p.id));
  const gjorda = new Set(
    d.dagbok.filter((p) => p.data.typ === 'uppfoljning' && p.data.avser_beslut && p.data.horisont).map((p) => `${p.data.avser_beslut}:${p.data.horisont}`),
  );
  const episoder = new Map<string, Affar[]>();
  for (const a of s.affarer) {
    if (avslutade.has(a.portfolj)) continue;
    const lista = episoder.get(a.enhet) ?? [];
    lista.push(a);
    episoder.set(a.enhet, lista);
  }
  const ut: StortUtfall[] = [];
  for (const lista of episoder.values()) {
    lista.sort((a, b) => a.datum.getTime() - b.datum.getTime() || a.id.localeCompare(b.id));
    const forsta = lista[0];
    for (const h of UPPF_HORISONTER) {
      // Horisonten är nådd när den första affären har ett utfall för den.
      if (forsta.efter[h.k] === null) continue;
      const forfaller = plusDagar(forsta.datum, h.dagar);
      if ((nu.getTime() - forfaller.getTime()) / 86400000 > r.fonster_dagar) continue;
      const u = snittAv(lista.map((a) => utfall(a, h.k)));
      if (u === null || Math.abs(u) < r.grans[h.k]) continue;
      const nyckel = `${forsta.id}:${h.k}`;
      // Uppföljd vid horisonten om någon av affärerna i enheten följts upp (före 6 november 2026 räknades episoden per portfölj).
      if (lista.some((a) => gjorda.has(`${a.id}:${h.k}`))) continue;
      ut.push({
        nyckel,
        id: forsta.id,
        affarer: lista.map((a) => a.id),
        bolag: forsta.bolag,
        bolagId: forsta.bolagId,
        portfolj: forsta.portfolj,
        typ: forsta.typ,
        kategori: forsta.kategori,
        datum: forsta.datum,
        horisont: h.k,
        forfaller,
        utfall: u,
        ratt: u > 0,
        abs: snittAv(lista.map((a) => a.abs[h.k])),
        index: snittAv(lista.map((a) => a.index[h.k])),
      });
    }
  }
  return ut.sort((a, b) => a.forfaller.getTime() - b.forfaller.getTime() || Math.abs(b.utfall) - Math.abs(a.utfall));
}

/** Utfallet för en affär mellan två dagar – samma räkning som Facit och Skicklighet: bolaget i kronor mot portföljens
 *  jämförelseindex, från stängningen på (eller närmast före) affärens dag till stängningen på eller närmast före `till`,
 *  i affärens riktning (plus = rätt). Kön Följ upp använder den för förväntningar som passerat sitt datum. */
export async function utfallMellan(
  bolagId: string,
  portfolj: string,
  typ: 'kop' | 'salj',
  fran: Date,
  till: Date,
): Promise<{ utfall: number; abs: number | null; index: number | null; tillDag: Date } | null> {
  const filer = await kursfiler();
  const d = await data();
  const ix = d.portfoljer.find((p) => p.id === portfolj)?.data.index ?? '';
  if (!ix) return null;
  const start = filTillOchMed(filer, dagStart(fran), bolagId);
  const slut = filTillOchMed(filer, dagStart(till), bolagId);
  if (!start || !slut || start === slut) return null;
  const r = relativ(bolagId, ix, start, slut);
  if (r.rel === null) return null;
  return { utfall: typ === 'kop' ? r.rel : -r.rel, abs: r.abs, index: r.index, tillDag: slut.data.datum };
}

// ---------- Facit i formuläret ----------

/** Träffbilden för en sorts beslut: utfallet mot index efter en och tre månader och hittills, per affär, plus = rätt. */
export type FacitRad = {
  n1: number;
  ratt1: number;
  snitt1: number | null;
  n3: number;
  ratt3: number;
  snitt3: number | null;
  nNu: number;
  rattNu: number;
  snittNu: number | null;
};

/** Träffbilden per sorts beslut, för rutan i beslutsformuläret: kategori (nyköp, tillköp …), kursen tre månader före
 *  (köp efter en svag eller stark period, försäljning av förlorare eller vinnare), briefens flagga, tes i Tes-banken,
 *  Varför nu, information eller inte, och rapportnärheten – nycklarna `kat:ny`, `fore:kop:svag`, `flagga:kop:bevaka`,
 *  `tes:kop:utan`, `varfor:kop:priset`, `info:kop:nej`, `rapport:salj:infor` … */
export async function facitGrupper(): Promise<Record<string, FacitRad>> {
  const s = await skicklighet();
  const grupper = new Map<string, Affar[]>();
  const lagg = (k: string, a: Affar) => {
    const lista = grupper.get(k) ?? [];
    lista.push(a);
    grupper.set(k, lista);
  };
  for (const a of s.affarer) {
    lagg(`kat:${a.kategori}`, a);
    if (a.fore['3m'] !== null) lagg(`fore:${a.typ}:${a.fore['3m'] < 0 ? 'svag' : 'stark'}`, a);
    lagg(`flagga:${a.typ}:${a.flagga}`, a);
    lagg(`tes:${a.typ}:${a.medTes ? 'med' : 'utan'}`, a);
    if (a.varfor) lagg(`varfor:${a.typ}:${a.varfor}`, a);
    if (a.info) lagg(`info:${a.typ}:${a.info}`, a);
    if (a.rapportLage !== 'okand') lagg(`rapport:${a.typ}:${a.rapportLage}`, a);
  }
  const rad = (lista: Affar[]): FacitRad => {
    const u1 = lista.map((a) => utfall(a, '1m')).filter((x): x is number => x !== null);
    const u3 = lista.map((a) => utfall(a, '3m')).filter((x): x is number => x !== null);
    const uNu = lista.map((a) => utfall(a, 'nu')).filter((x): x is number => x !== null);
    return {
      n1: u1.length,
      ratt1: u1.filter((x) => x > 0).length,
      snitt1: snittAv(u1),
      n3: u3.length,
      ratt3: u3.filter((x) => x > 0).length,
      snitt3: snittAv(u3),
      nNu: uNu.length,
      rattNu: uNu.filter((x) => x > 0).length,
      snittNu: snittAv(uNu),
    };
  };
  return Object.fromEntries([...grupper.entries()].map(([k, lista]) => [k, rad(lista)]).filter(([, r]) => (r as FacitRad).nNu > 0 || (r as FacitRad).n1 > 0));
}

/** Aktiens utveckling mot portföljens index de senaste `dagar` dagarna fram till senaste kursfilen, i procentenheter –
 *  för att visa om ett köp görs efter en svag eller stark period. Null när kurser eller index saknas. */
export async function relativSenaste(bolagId: string, portfolj: string, dagar = 91): Promise<number | null> {
  const filer = await kursfiler();
  const d = await data();
  const ix = d.portfoljer.find((p) => p.id === portfolj)?.data.index ?? '';
  if (!ix || !filer.length) return null;
  const till = filTillOchMed(filer, filer[filer.length - 1].data.datum, bolagId);
  if (!till) return null;
  const fran = filTillOchMed(filer, plusDagar(till.data.datum, -dagar), bolagId);
  if (!fran || fran === till) return null;
  return relativ(bolagId, ix, fran, till).rel;
}

// ---------- Sammanhanget kring varje affär ----------

const DAG_MS = 86400000;
const dagarMellan = (fran: Date, till: Date) => Math.round((dagStart(till).getTime() - dagStart(fran).getTime()) / DAG_MS);
/** Det senaste datumet på eller före dagen i en sorterad lista, som antal dagar bakåt; null när inget finns. */
function dagarSedan(lista: Date[] | undefined, dag: Date, inklusive = true): number | null {
  if (!lista) return null;
  let basta: Date | null = null;
  for (const x of lista) if (inklusive ? x <= dag : x < dag) basta = x;
  return basta ? dagarMellan(basta, dag) : null;
}
function dagarTill(lista: Date[] | undefined, dag: Date): number | null {
  const x = lista?.find((y) => y > dag);
  return x ? dagarMellan(dag, x) : null;
}
function perBolag(rader: { bolag: string; datum: Date }[]): Map<string, Date[]> {
  const m = new Map<string, Date[]>();
  for (const r of rader) m.set(r.bolag, [...(m.get(r.bolag) ?? []), dagStart(r.datum)]);
  for (const v of m.values()) v.sort((a, b) => a.getTime() - b.getTime());
  return m;
}

/** Fyller i sammanhanget för varje affär – rapportnärhet, byten, underlaget, mätarna mot förra bedömningen och
 *  om sammanhanget stöder svaret på Varför nu. Allt ur rapportkalendern, analyserna, dagboken, briefernas flaggor och
 *  Beslutsloggen; inget skrivs för hand. */
function sammanhang(affarer: Affar[], d: Awaited<ReturnType<typeof data>>, rapporter: { data: { bolag: string; datum: Date } }[], beslutTid: Map<string, Date>) {
  const rapportDagar = perBolag(rapporter.map((r) => ({ bolag: r.data.bolag, datum: r.data.datum })));
  const analysDagar = perBolag(d.analyser.filter((a) => a.data.datum).map((a) => ({ bolag: a.data.bolag_id, datum: a.data.datum! })));
  const oversynDagar = perBolag(d.dagbok.filter((p) => p.data.typ === 'oversyn' && p.data.bolag[0]).map((p) => ({ bolag: p.data.bolag[0], datum: p.data.datum })));
  // Punkter i rörelse: briefens flaggor med en punkt, och mina svar på punkter (åtgärd) i dagboken.
  const punktFlagga = perBolag(d.dagar.flatMap((b) => (b.data.flaggor ?? []).filter((f) => f.punkt).flatMap((f) => (f.bolag ?? []).map((bolag) => ({ bolag, datum: b.data.datum })))));
  const punktSvar = perBolag(d.dagbok.filter((p) => p.data.typ === 'atgard').flatMap((p) => p.data.bolag.map((bolag) => ({ bolag, datum: p.data.datum }))));
  const flaggor = perBolag(d.dagar.flatMap((b) => (b.data.flaggor ?? []).flatMap((f) => (f.bolag ?? []).map((bolag) => ({ bolag, datum: b.data.datum })))));
  const investera = perBolag(d.dagbok.filter((p) => p.data.typ === 'pipeline' && p.data.dom === 'investera' && p.data.bolag[0]).map((p) => ({ bolag: p.data.bolag[0], datum: p.data.datum })));
  // Mina bedömningar av bolaget i portföljen över tid: bedömningar, beslut och kompletteringar i dagboken, och
  // övertygelsen i Beslutsloggen för affärer utan dagbok – för att se om mätarna rörde sig.
  type Bed = { id: string; tid: Date; ov: number | null; rr: number | null };
  const bedomningar = new Map<string, Bed[]>();
  const lagg = (nyckel: string, b: Bed) => bedomningar.set(nyckel, [...(bedomningar.get(nyckel) ?? []), b]);
  for (const p of d.dagbok)
    if ((p.data.typ === 'bedomning' || p.data.typ === 'beslut' || p.data.typ === 'komplettering') && p.data.bolag[0] && p.data.portfolj)
      lagg(`${p.data.bolag[0]}:${p.data.portfolj}`, { id: p.data.avser_beslut ?? p.id, tid: p.data.skriven, ov: p.data.overtygelse ?? null, rr: p.data.risk_reward ?? null });
  for (const b of d.beslut)
    if (b.data.overtygelse != null) lagg(`${b.data.bolag_id}:${b.data.portfolj}`, { id: b.id, tid: new Date(dagStart(b.data.datum).getTime() + 12 * 3600000), ov: b.data.overtygelse, rr: null });
  for (const v of bedomningar.values()) v.sort((a, b) => a.tid.getTime() - b.tid.getTime());
  const forra = (a: Affar, falt: 'ov' | 'rr'): number | null => {
    const tid = beslutTid.get(a.id) ?? a.datum;
    let x: number | null = null;
    for (const b of bedomningar.get(`${a.bolagId}:${a.portfolj}`) ?? []) {
      if (b.tid >= tid || b.id === a.id) continue;
      if (b[falt] != null) x = b[falt];
    }
    return x;
  };

  for (const a of affarer) {
    a.rapportSedan = dagarSedan(rapportDagar.get(a.bolagId), a.datum);
    a.rapportTill = dagarTill(rapportDagar.get(a.bolagId), a.datum);
    // Mellan rapporterna bara när den förra rapporten är känd – saknas den i kalendern kan affären ha legat strax efter.
    a.rapportLage = a.rapportSedan !== null && a.rapportSedan <= 7 ? 'efter' : a.rapportTill !== null && a.rapportTill <= 14 ? 'infor' : a.rapportSedan !== null ? 'mellan' : 'okand';
    // Kalendern börjar 8 oktober 2026: för affärer före det är läget okänt även när nästa rapport är känd.
    if (a.datum < new Date('2026-10-08T00:00:00Z') && a.rapportLage !== 'efter') a.rapportLage = 'okand';
    a.par = affarer
      .filter((x) => x.portfolj === a.portfolj && x.typ !== a.typ && x.bolagId !== a.bolagId && Math.abs(dagarMellan(x.datum, a.datum)) <= 3)
      .map((x) => x.id);
    a.analysDagar = dagarSedan(analysDagar.get(a.bolagId), a.datum);
    a.oversynDagar = dagarSedan(oversynDagar.get(a.bolagId), a.datum);
    const pf = dagarSedan(punktFlagga.get(a.bolagId), a.datum);
    const ps = dagarSedan(punktSvar.get(a.bolagId), a.datum);
    a.punkt = (pf !== null && pf <= 7) || (ps !== null && ps <= 14);
    const inv = dagarSedan(investera.get(a.bolagId), a.datum);
    a.domInvestera = inv !== null && inv <= 120;
    const ovForra = forra(a, 'ov');
    const rrForra = forra(a, 'rr');
    a.ovAndrad = a.overtygelse != null && ovForra != null ? a.overtygelse !== ovForra : null;
    a.rrAndrad = a.riskReward != null && rrForra != null ? a.riskReward !== rrForra : null;
  }

  // Säger mot data: stöder sammanhanget svaret på Varför nu? Sajtens tolkning – en grov prövning, inte ett facit.
  const pe = (x: number) => `${x > 0 ? '+' : x < 0 ? '−' : '±'}${Math.abs(Math.round(x * 10) / 10).toLocaleString('sv-SE')} pe`;
  const fore = (n: number) => (n === 0 ? 'samma dag' : n === 1 ? '1 dag före' : `${n} dagar före`);
  for (const a of affarer) {
    const u = a.varfor;
    if (!u) continue;
    if (u === 'bolaget') {
      const fl = dagarSedan(flaggor.get(a.bolagId), a.datum);
      const skal = [
        a.rapportSedan !== null && a.rapportSedan <= 14 ? `rapport ${fore(a.rapportSedan)}` : '',
        fl !== null && fl <= 14 ? `flagga i briefen ${fore(fl)}` : '',
        a.oversynDagar !== null && a.oversynDagar <= 14 ? `översyn ${fore(a.oversynDagar)}` : '',
        a.analysLank || (a.analysDagar !== null && a.analysDagar <= 30) ? 'egen analys' : '',
      ].filter(Boolean);
      a.stod = skal.length > 0;
      a.stodText = skal.length ? skal.join(', ') : 'ingen rapport, flagga, översyn eller analys inom 14 dagar';
    } else if (u === 'priset') {
      const m1 = a.fore['1m'];
      const m3 = a.fore['3m'];
      if (m1 === null && m3 === null) continue;
      a.stod = (m1 !== null && Math.abs(m1) >= 5) || (m3 !== null && Math.abs(m3) >= 10);
      a.stodText = [m1 !== null ? `${pe(m1)} på en månad` : '', m3 !== null ? `${pe(m3)} på tre` : ''].filter(Boolean).join(', ');
    } else if (u === 'analysen') {
      const skal = [
        a.analysLank || (a.analysDagar !== null && a.analysDagar <= 60) ? 'egen analys inom 60 dagar' : '',
        a.domInvestera ? 'domen Investera på analyslistan' : '',
        a.punkt ? 'en punkt i Tes-banken i rörelse' : '',
        a.tranch > 1 ? `tranch ${a.tranch}` : '',
      ].filter(Boolean);
      a.stod = skal.length > 0;
      a.stodText = skal.length ? skal.join(', ') : 'ingen analys, dom, punkt eller tidigare tranch';
    } else if (u === 'portfoljen') {
      if (a.vikt === null || a.malvikt === null) continue;
      a.stod = a.typ === 'salj' ? a.vikt > a.malvikt : a.vikt < a.malvikt;
      a.stodText = `vikt ${a.vikt.toLocaleString('sv-SE')} % mot målvikten ${a.malvikt.toLocaleString('sv-SE')} %`;
    } else if (u === 'byte') {
      a.stod = a.par.length > 0;
      a.stodText = a.par.length ? `${a.par.length} affär${a.par.length > 1 ? 'er' : ''} åt andra hållet inom tre dagar` : 'ingen affär åt andra hållet inom tre dagar';
    }
  }
}

/** Byten: varje försäljning mot det jag köpte i samma portfölj inom tre dagar – vart pengarna tog vägen. En
 *  försäljning i flera omgångar (samma bolag inom 45 dagar, episoden) räknas som ett byte, med köpen kring alla
 *  omgångarna. Utfallet är det köpta minus det sålda, båda mot index: plus är att bytet lönade sig. Jag handlar
 *  nästan varje dag, så köpen är inte alltid finansierade av just den försäljningen – men de är alternativet som
 *  valdes samtidigt. */
export type Byte = { id: string; portfolj: string; datum: Date; salj: Affar[]; kop: Affar[]; diff: Record<HK, number | null> };
export function byten(affarer: Affar[]): Byte[] {
  const ut: Byte[] = [];
  const perId = new Map(affarer.map((a) => [a.id, a]));
  const episoder = new Map<string, Affar[]>();
  for (const a of affarer) if (a.typ === 'salj') episoder.set(a.episod, [...(episoder.get(a.episod) ?? []), a]);
  const snitt = (lista: Affar[], h: HK) => {
    const v = lista.map((x) => x.efter[h]).filter((y): y is number => y !== null);
    return v.length ? v.reduce((s, y) => s + y, 0) / v.length : null;
  };
  for (const salj of episoder.values()) {
    const kop = [...new Set(salj.flatMap((s) => s.par))].map((id) => perId.get(id)!).filter((x) => x && x.typ === 'kop');
    if (!kop.length) continue;
    const diff = Object.fromEntries(
      HORISONTER.map((h) => {
        const k = snitt(kop, h.k);
        const s = snitt(salj, h.k);
        return [h.k, k === null || s === null ? null : k - s];
      }),
    ) as Record<HK, number | null>;
    const forsta = salj.reduce((m, x) => (x.datum < m.datum ? x : m), salj[0]);
    ut.push({ id: forsta.id, portfolj: forsta.portfolj, datum: forsta.datum, salj, kop, diff });
  }
  return ut.sort((a, b) => b.datum.getTime() - a.datum.getTime());
}

/** Riktmärkena ur forskningen och branschdata – för att läsa de egna talen. */
export const RIKTMARKEN = {
  hitRate: { snitt: 0.496, bra: 0.53, essentiaMedian: 0.36 },
  payoff: { snitt: 1.02, bra: 1.2, bast: 1.35, essentiaMedian: 1.6 },
  saljBps: -80,
  halveringstidDagar: 120,
  alfaSlutDagar: 365,
} as const;
