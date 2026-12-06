// Portföljsimuleringens räknemotor – rena funktioner utan Astro, så att samma kod räknar i webbläsaren (sidan
// /portfoljsimulering/, varje gång en målvikt ändras) och vid bygget (skuggportföljen och kontrollerna).
//
// Indata: raderna (innehav, kandidater, nya bolag och resten – kassan, för Globalfond också de innehav som inte är
// inlagda), målvikterna och inställningarna. Utdata: affärerna (köp och sälj i procentenheter, kronor och aktier, och
// hur många handelsdagar de tar vid en viss andel av dagsvolymen), handelsplanen dag för dag, och portföljen före och
// efter: koncentration, risk (volatilitet, beta, tracking error, riskbidrag), likviditet, uppsida, exponeringar och
// stilfaktorer – och reglerna (UCITS 5/10/40 och Portföljkonstruktions balans) före mot efter.
//
// Få antaganden – hellre ungefär rätt än exakt fel: riskmodellen är två års veckoavkastning i kronor med
// korrelationerna krympta mot genomsnittet; kostnaden är courtage + halva spreaden + marknadspåverkan enligt
// kvadratrotsregeln + valutaväxlingen, med portföljens egna siffror (PA: det jag faktiskt betalar); volymen är det
// Börsdata anger (för europeiska bolag ofta bara hemmabörsen).

export type Storlek = 'mega' | 'large' | 'mid' | 'small' | 'micro';
export const STORLEKAR: Storlek[] = ['mega', 'large', 'mid', 'small', 'micro'];
export const STORLEK_NAMN: Record<Storlek, string> = { mega: 'Mega cap', large: 'Large cap', mid: 'Mid cap', small: 'Small cap', micro: 'Micro cap' };

/** Stilfaktorerna – rapporterade nyckeltal (Börsdata, R12) och kursbaserade mått. Värden utanför spannet (spann) kapas
 *  innan de viktas, så att ett bolag med vinsten nära noll inte styr snittet; multiplar över taket räknas inte. */
export const STIL = [
  { id: 'pe', namn: 'P/E', enhet: 'x', slag: 'multipel', spann: [0, 150] },
  { id: 'evEbit', namn: 'EV/EBIT', enhet: 'x', slag: 'multipel', spann: [0, 150] },
  { id: 'kfAvk', namn: 'Kassaflödesavkastning (löpande)', enhet: '%', slag: 'medel', spann: [-20, 40] },
  { id: 'direkt', namn: 'Direktavkastning', enhet: '%', slag: 'medel', spann: [0, 15] },
  { id: 'roe', namn: 'Avkastning på eget kapital', enhet: '%', slag: 'medel', spann: [-50, 60] },
  { id: 'ebitMarginal', namn: 'EBIT-marginal', enhet: '%', slag: 'medel', spann: [-50, 60] },
  { id: 'omsTillvaxt', namn: 'Omsättningstillväxt (R12)', enhet: '%', slag: 'medel', spann: [-50, 100] },
  { id: 'epsTillvaxt', namn: 'Vinsttillväxt per aktie (R12)', enhet: '%', slag: 'medel', spann: [-100, 100] },
  { id: 'nettoskuldEbit', namn: 'Nettoskuld/EBIT', enhet: 'x', slag: 'medel', spann: [-5, 20] },
  { id: 'momentum', namn: 'Kursmomentum 12–1 mån', enhet: '%', slag: 'medel', spann: [-80, 200] },
  { id: 'vol', namn: 'Volatilitet per aktie', enhet: '%', slag: 'medel', spann: [0, 200] },
  { id: 'borsvarde', namn: 'Börsvärde (viktad median)', enhet: 'mdr', slag: 'median', spann: [0, Infinity] },
] as const;
export type StilId = (typeof STIL)[number]['id'];

export type Rad = {
  id: string;
  namn: string;
  ticker: string;
  /** innehav = i portföljen i dag; kandidat = bolag med data som kan läggas till; ny = inlagt för hand på sidan; rest =
   *  kassan (för Globalfond: övriga innehav som inte är inlagda, och kassan). */
  slag: 'innehav' | 'kandidat' | 'ny' | 'rest';
  /** Varför en kandidat finns (Analyslistan, Såld ur PA, I Globalfond, DCF …). */
  kalla?: string | null;
  utkast?: boolean;
  /** Vikten i dag, procent av portföljen (0 för kandidater). */
  vikt: number;
  /** Antalet aktier i den faktiska portföljen i dag (när portföljfilen har det). */
  antal?: number | null;
  kurs: number | null;
  valuta: string;
  /** Kronor per enhet av kursens valuta. */
  fx: number | null;
  /** Målkursen i kursens valuta, uppsidan dit och den förväntade avkastningen per år (Möjligheter) – procent. */
  malkurs: number | null;
  uppsida: number | null;
  forvantad: number | null;
  overtygelse: number | null;
  riskReward: number | null;
  korg: string | null;
  vardedrivare: string[];
  faktorer: string[];
  /** Taggarna (korg, värdedrivare, faktorer) är Claudes utkast, inte min bedömning. */
  taggUtkast: boolean;
  sektor: string;
  land: string;
  region: string;
  /** Börsvärdet i miljoner kronor. */
  borsvarde: number | null;
  /** Röstfaktorn: rösterna per aktie i aktieslaget jag äger delat med bolagets genomsnitt (simulering/regler.yaml,
   *  roster). Saknas den räknas rösterna som kapitalet. */
  rostfaktor?: number | null;
  /** Dagsvolymen i aktier (medel 20 och 60 dagar) och omsättningen per dag i miljoner kronor. */
  adv20: number | null;
  adv60: number | null;
  oms20: number | null;
  oms60: number | null;
  /** Var volymen kommer ifrån: Börsdata, Yahoo Finance, inklistrad eller ifylld. */
  likvKalla: string | null;
  /** Volatiliteten per år (decimal) och platsen i riskmodellens korrelationsmatris (−1 = saknas). */
  sigma: number | null;
  r: number;
  stil: Partial<Record<StilId, number | null>>;
};

export type Riskmodell = {
  /** Bolagens id i matrisens ordning. */
  ids: string[];
  /** Korrelationerna, krympta mot genomsnittet (symmetrisk, 1 på diagonalen). */
  korr: number[][];
  /** Genomsnittlig parvis korrelation – för bolag utan historik. */
  snittKorr: number;
  /** Medianvolatiliteten – för bolag utan historik. */
  medianSigma: number;
  /** Jämförelseindexen: volatiliteten och varje bolags korrelation med indexet (krympt; null = saknas). */
  index: Record<string, { sigma: number; korr: (number | null)[]; snitt: number; kalla: string }>;
  veckor: number;
  fran: string | null;
  till: string | null;
};

export type Modell = { exponent: number; tak: number; golv: number; ager_inte_under: number; avvikelse_flagga: number };
export type Balans = { faktor_tak: number; faktor_varning: number; drivare_min: number; topp5_tak: number; n_eff_min: number; storsta_tak: number };

export type Installningar = {
  /** Portföljens storlek i miljoner kronor (null = okänd – då räknas bara procent). */
  storlek: number | null;
  /** Storleken delad med den faktiska portföljens värde (1 = det faktiska; null = okänt). Försäljningar räknas då i
   *  aktier ur antalet jag äger – en hel post blir exakt hela innehavet. */
  antalSkala?: number | null;
  /** Procent av dagsvolymen jag står för. */
  deltagande: number;
  advBas: '20' | '60' | 'lagsta';
  ordning: 'salj-forst' | 'parallellt';
  /** Handelsdagar – ett innehav som tar längre tid än så att avveckla räknas som långsamt. */
  langsam: number;
  /** Kostnaden per affär i baspunkter: courtage, halva spreaden per storleksklass och k i kvadratrotsregeln (0 = ingen
   *  marknadspåverkan) – och valutaväxlingen för en affär i annan valuta än kronor, vid köp och/eller sälj. */
  courtageBp: number;
  spreadBp: Record<Storlek, number>;
  paverkanK: number;
  valutavaxlingBp?: number;
  valutavaxlingVid?: ('kop' | 'salj')[];
  /** Gränserna för storleksklasserna i miljarder USD och kronor per dollar. */
  storlekUsdMdr: { mega: number; large: number; mid: number; small: number };
  usdSek: number | null;
  agarandelFlagga: number;
  ucits: { aktiv: boolean; maxBolag: number; grans: number; summaOverGrans: number };
  /** Hur nära en gräns som räknas som nära, i procent av gränsen (10 = inom 10 % av gränsen; minst bandets golv). */
  nara?: number;
  modell: Modell;
  balans: Balans;
  /** Resten: kassa (ingen risk, likvid) eller övriga innehav som inte är inlagda (genomsnittlig risk, okänd likviditet). */
  restKassa: boolean;
  /** Jämförelseindex för beta och tracking error (namnet i riskmodellen). */
  index: string | null;
};

export type Affar = {
  id: string;
  namn: string;
  riktning: 'kop' | 'salj';
  fran: number;
  till: number;
  /** Procentenheter av portföljen. */
  delta: number;
  /** Miljoner kronor och antal aktier (null när storleken eller kursen saknas). */
  msek: number | null;
  aktier: number | null;
  /** Dagsvolymen i miljoner kronor och hur mycket som går att handla per dag vid deltagandet. */
  advMsek: number | null;
  perDag: number | null;
  dagar: number | null;
  /** Ordern som andel av en dags volym (procent). */
  andelAdv: number | null;
  kostnadBp: number | null;
  kostnadMsek: number | null;
  /** Kostnadens delar i baspunkter (null när kostnaden inte går att räkna). */
  kostnadDelar: { courtage: number; spread: number; paverkan: number; valuta: number } | null;
  /** Positionen som andel av bolaget (procent) – före och efter. */
  agarFore: number | null;
  agarEfter: number | null;
  ny: boolean;
  helt: boolean;
};

export type Exponering = { id: string; namn: string; fore: number; efter: number };
export type Bidrag = { id: string; namn: string; vikt: number; andel: number };

export type Matt = {
  antal: number;
  nEff: number | null;
  topp5: number;
  topp10: number;
  storsta: { namn: string; vikt: number } | null;
  /** Summan av vikterna över gränsen (UCITS 5 %). */
  overGrans: number;
  vol: number | null;
  beta: number | null;
  te: number | null;
  divKvot: number | null;
  /** Andel av aktievikten där volatiliteten är skattad (ingen historik). */
  volSkattad: number;
  riskbidrag: Bidrag[];
  uppsida: number | null;
  uppsidaTackning: number;
  forvantad: number | null;
  forvantadTackning: number;
  poang: number | null;
  overtygelse: number | null;
  riskReward: number | null;
  poangTackning: number;
  /** Likvidationskurvan: andel av portföljen (procent) som går att sälja inom t handelsdagar. */
  likvid: { t: number; andel: number }[];
  /** Handelsdagar till 90 % sålt (Infinity = mer än 250; null = för mycket saknar dagsvolym). */
  dagar90: number | null;
  langsamAndel: number;
  okandLikviditet: number;
  storstaAgarandel: { namn: string; andel: number } | null;
  stil: Record<StilId, { varde: number | null; tackning: number }>;
  /** Alla innehav (inte resten) efter vikt, störst först – för marginalerna mot reglerna. */
  vikter: { namn: string; vikt: number }[];
  /** De innehav som tar längst tid att sälja (handelsdagar vid deltagandet), längst först; tomt utan storlek. */
  saljdagar: { namn: string; dagar: number }[];
  /** De största ägarandelarna (procent av bolaget), störst först; tomt utan storlek. */
  agarandelar: { namn: string; andel: number }[];
};

/** Hur nära gränsen ett mätbart mått ligger: värdet i dag och efter, gränsen, åt vilket håll den gäller (max = högst,
 *  min = minst) och bandet – avståndet till gränsen (i måttets enhet) inom vilket regeln räknas som nära. */
export type Marginal = {
  fore: number | null;
  efter: number | null;
  grans: number;
  mot: 'max' | 'min';
  enhet: string;
  dec: number;
  band: number;
  /** Vad som ligger närmast gränsen, i klartext och en rad per sak – t.ex. innehaven strax under 5 % i UCITS-regeln. */
  detalj?: string[];
};
export type Kontroll = { id: string; namn: string; fore: 'ok' | 'varning' | 'over' | 'na'; efter: 'ok' | 'varning' | 'over' | 'na'; text: string; marginal?: Marginal };

/** Kvar till gränsen i måttets enhet (negativt = över gränsen). */
export function kvar(m: Marginal, val: 'fore' | 'efter'): number | null {
  const v = m[val];
  if (v == null || !Number.isFinite(v)) return null;
  return m.mot === 'max' ? m.grans - v : v - m.grans;
}
/** Inom gränsen men närmare den än bandet. */
export function nara(m: Marginal | undefined, val: 'fore' | 'efter'): boolean {
  if (!m) return false;
  const k = kvar(m, val);
  return k != null && k >= -1e-9 && k < m.band - 1e-9;
}

export type Plan = {
  /** Handelsdagarna till allt är gjort (null = ingen handel eller okänd storlek). */
  dagar: number | null;
  rader: { id: string; namn: string; riktning: 'kop' | 'salj'; msek: number[]; aktier: number[]; klar: number | null; okand: boolean }[];
  /** Kassan i miljoner kronor efter varje dag (sälj först). */
  kassa: number[];
  ofardig: string[];
};

export type Analys = {
  summaMal: number;
  rest: { fore: number; efter: number };
  affarer: Affar[];
  /** Omsättningen åt ett håll (procent av portföljen) och antalet affärer. */
  omsattning: number;
  kop: number;
  salj: number;
  kostnadBp: number | null;
  kostnadMsek: number | null;
  fore: Matt;
  efter: Matt;
  exponering: Record<'sektor' | 'land' | 'region' | 'valuta' | 'storlek' | 'korg' | 'faktorer' | 'vardedrivare', Exponering[]>;
  kontroller: Kontroll[];
  plan: Plan;
  /** De största förändringarna i klartext. */
  delta: string[];
  /** Regelvikterna (Portföljkonstruktions modell) för målportföljen. */
  regelvikt: Record<string, number | null>;
};

// ---------------------------------------------------------------- formatering (svensk)

export const tal = (x: number | null | undefined, d = 1): string =>
  x == null || !Number.isFinite(x) ? '–' : x.toLocaleString('sv-SE', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−');
export const pe = (x: number | null | undefined, d = 1): string => (x == null || !Number.isFinite(x) ? '–' : `${tal(x, d)} %`);
export const pp = (x: number | null | undefined, d = 1): string =>
  x == null || !Number.isFinite(x) ? '–' : `${x > 0 ? '+' : ''}${tal(x, d)}`;

// ---------------------------------------------------------------- hjälp

const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
const finns = (x: number | null | undefined): x is number => x != null && Number.isFinite(x);

/** Storleksklassen ur börsvärdet i miljoner kronor. */
export function storleksklass(borsvardeMsek: number | null, inst: Pick<Installningar, 'storlekUsdMdr' | 'usdSek'>): Storlek | null {
  if (!finns(borsvardeMsek) || !finns(inst.usdSek) || inst.usdSek <= 0) return null;
  const mdrUsd = borsvardeMsek / inst.usdSek / 1000;
  const g = inst.storlekUsdMdr;
  return mdrUsd >= g.mega ? 'mega' : mdrUsd >= g.large ? 'large' : mdrUsd >= g.mid ? 'mid' : mdrUsd >= g.small ? 'small' : 'micro';
}

/** Ägarandelen i procent av bolaget för en position på msek miljoner kronor: den högsta av kapitalandelen
 *  (positionen delat med börsvärdet) och röstandelen (kapitalandelen gånger röstfaktorn). */
export function agarandel(r: Pick<Rad, 'borsvarde' | 'rostfaktor'>, msek: number): number | null {
  if (!finns(r.borsvarde) || r.borsvarde <= 0) return null;
  const f = finns(r.rostfaktor) && r.rostfaktor > 0 ? r.rostfaktor : 1;
  return ((msek / r.borsvarde) * 100) * Math.max(1, f);
}

/** Dagsvolymen i miljoner kronor enligt valet (20 dagar, 60 dagar eller den lägsta). */
export function advMsek(r: Rad, bas: Installningar['advBas']): number | null {
  const a = finns(r.oms20) ? r.oms20 : null;
  const b = finns(r.oms60) ? r.oms60 : null;
  if (bas === '20') return a ?? b;
  if (bas === '60') return b ?? a;
  return a != null && b != null ? Math.min(a, b) : (a ?? b);
}

/** Dagsvolymen i aktier enligt samma val. */
function advAktier(r: Rad, bas: Installningar['advBas']): number | null {
  const a = finns(r.adv20) ? r.adv20 : null;
  const b = finns(r.adv60) ? r.adv60 : null;
  if (bas === '20') return a ?? b;
  if (bas === '60') return b ?? a;
  return a != null && b != null ? Math.min(a, b) : (a ?? b);
}

/** Portföljkonstruktions målvikter – poängens andel av summan, skalad till de bedömdas sammanlagda vikt, med tak och golv
 *  (samma räkning som src/lib/konstruktion.ts, här på målportföljen). */
export function regelvikter(rader: { poang: number | null; vikt: number }[], m: Modell): (number | null)[] {
  const med = rader.map((r, i) => ({ i, poang: r.poang, vikt: r.vikt })).filter((r) => r.poang != null && r.vikt > 0);
  const ut: (number | null)[] = rader.map(() => null);
  if (!med.length) return ut;
  const summa = sum(med.map((r) => r.vikt));
  const ager = med.filter((r) => r.poang! >= m.ager_inte_under);
  for (const r of med) if (r.poang! < m.ager_inte_under) ut[r.i] = 0;
  if (!ager.length || summa <= 0) return ut;
  const ra = ager.map((r) => Math.pow(r.poang!, m.exponent));
  const fast = new Map<number, number>();
  let w: number[] = [];
  for (let varv = 0; varv < 20; varv++) {
    const kvar = summa - sum([...fast.values()]);
    const fri = ager.map((_, k) => k).filter((k) => !fast.has(k));
    const friSumma = sum(fri.map((k) => ra[k]));
    w = ager.map((_, k) => fast.get(k) ?? (friSumma > 0 ? (ra[k] / friSumma) * Math.max(kvar, 0) : 0));
    let andrat = false;
    for (const k of fri) {
      if (w[k] > m.tak + 1e-9) {
        fast.set(k, m.tak);
        andrat = true;
      } else if (w[k] < m.golv - 1e-9 && m.golv * ager.length <= summa) {
        fast.set(k, m.golv);
        andrat = true;
      }
    }
    if (!andrat) break;
  }
  ager.forEach((r, k) => (ut[r.i] = Math.round(w[k] * 10) / 10));
  return ut;
}

// ---------------------------------------------------------------- risk

type Position = { id: string; namn: string; w: number; sigma: number; r: number; skattad: boolean };

/** Positionerna i riskmodellen: aktierna (och resten när den inte är kassa) med vikt i decimal. */
function positioner(rader: Rad[], vikter: Map<string, number>, risk: Riskmodell, restKassa: boolean): Position[] {
  const ut: Position[] = [];
  for (const r of rader) {
    const w = (vikter.get(r.id) ?? 0) / 100;
    if (w <= 0) continue;
    if (r.slag === 'rest' && restKassa) continue;
    const harSigma = finns(r.sigma) && r.sigma > 0;
    ut.push({ id: r.id, namn: r.namn, w, sigma: harSigma ? r.sigma! : risk.medianSigma, r: r.slag === 'rest' ? -1 : r.r, skattad: !harSigma });
  }
  return ut;
}

function korrMellan(a: Position, b: Position, risk: Riskmodell): number {
  if (a === b) return 1;
  if (a.r >= 0 && b.r >= 0) return risk.korr[a.r]?.[b.r] ?? risk.snittKorr;
  return risk.snittKorr;
}

function riskmatt(pos: Position[], risk: Riskmodell, indexNamn: string | null) {
  const n = pos.length;
  if (!n) return { vol: null, beta: null, te: null, divKvot: null, volSkattad: 0, bidrag: [] as Bidrag[] };
  // Σw för varje position: (Σ w)_i = Σ_j ρ_ij σ_i σ_j w_j
  const sw = pos.map((a) => sum(pos.map((b) => korrMellan(a, b, risk) * a.sigma * b.sigma * b.w)));
  const varians = Math.max(sum(pos.map((a, i) => a.w * sw[i])), 0);
  const vol = Math.sqrt(varians);
  const viktSumma = sum(pos.map((p) => p.w));
  const bidrag: Bidrag[] = varians > 0 ? pos.map((a, i) => ({ id: a.id, namn: a.namn, vikt: a.w * 100, andel: ((a.w * sw[i]) / varians) * 100 })) : [];
  bidrag.sort((a, b) => b.andel - a.andel);
  let beta: number | null = null;
  let te: number | null = null;
  const ix = indexNamn ? risk.index[indexNamn] : undefined;
  if (ix && ix.sigma > 0) {
    const kov = sum(pos.map((a) => a.w * a.sigma * (a.r >= 0 ? (ix.korr[a.r] ?? ix.snitt) : ix.snitt) * ix.sigma));
    beta = kov / (ix.sigma * ix.sigma);
    te = Math.sqrt(Math.max(varians - 2 * kov + ix.sigma * ix.sigma, 0));
  }
  return {
    vol,
    beta,
    te,
    divKvot: vol > 0 ? sum(pos.map((p) => p.w * p.sigma)) / vol : null,
    volSkattad: viktSumma > 0 ? (sum(pos.filter((p) => p.skattad).map((p) => p.w)) / viktSumma) * 100 : 0,
    bidrag,
  };
}

// ---------------------------------------------------------------- en portfölj (före eller efter)

const LIKVID_T = [1, 2, 3, 5, 10, 20, 40, 60];

function matt(rader: Rad[], vikter: Map<string, number>, inst: Installningar, risk: Riskmodell): Matt {
  const aktier = rader.filter((r) => r.slag !== 'rest' && (vikter.get(r.id) ?? 0) > 0);
  const w = (r: Rad) => vikter.get(r.id) ?? 0;
  const sorterade = aktier.map(w).sort((a, b) => b - a);
  const aktieSumma = sum(sorterade);
  const andelar = sorterade.map((x) => x / (aktieSumma || 1));
  const rest = rader.find((r) => r.slag === 'rest');
  const restVikt = rest ? w(rest) : 0;

  // Risk
  const rm = riskmatt(positioner(rader, vikter, risk, inst.restKassa), risk, inst.index);

  // Viktade snitt över de innehav som har värdet (täckningen = andelen av aktievikten).
  const snitt = (f: (r: Rad) => number | null) => {
    const med = aktier.filter((r) => finns(f(r)));
    const ws = sum(med.map(w));
    return { varde: ws > 0 ? sum(med.map((r) => w(r) * f(r)!)) / ws : null, tackning: aktieSumma > 0 ? (ws / aktieSumma) * 100 : 0 };
  };
  const upp = snitt((r) => r.uppsida);
  const forv = snitt((r) => r.forvantad);
  const poang = snitt((r) => (finns(r.overtygelse) && finns(r.riskReward) ? r.overtygelse! * r.riskReward! : null));
  const ov = snitt((r) => (finns(r.overtygelse) && finns(r.riskReward) ? r.overtygelse : null));
  const rr = snitt((r) => (finns(r.overtygelse) && finns(r.riskReward) ? r.riskReward : null));

  // Likviditet: varje position säljs i takt med deltagandet; kassan är likvid direkt.
  const storlek = inst.storlek;
  const likvid: { t: number; andel: number }[] = [];
  let dagar90: number | null = null;
  let langsam = 0;
  let okand = 0;
  let storstaAgar: { namn: string; andel: number } | null = null;
  let saljdagar: { namn: string; dagar: number }[] = [];
  const agarandelar: { namn: string; andel: number }[] = [];
  if (finns(storlek) && storlek > 0) {
    const pos = aktier.map((r) => {
      const v = (w(r) / 100) * storlek;
      const adv = advMsek(r, inst.advBas);
      const kap = finns(adv) && adv > 0 ? (adv * inst.deltagande) / 100 : null;
      return { r, v, kap };
    });
    const kassa = rest && inst.restKassa ? (restVikt / 100) * storlek : 0;
    const okandV = sum(pos.filter((p) => p.kap == null).map((p) => p.v)) + (rest && !inst.restKassa ? (restVikt / 100) * storlek : 0);
    okand = (okandV / storlek) * 100;
    const kand = pos.filter((p) => p.kap != null);
    const iDag = (t: number) => ((kassa + sum(kand.map((p) => Math.min(p.v, t * p.kap!)))) / storlek) * 100;
    for (const t of LIKVID_T) likvid.push({ t, andel: iDag(t) });
    // Dagar till 90 % av portföljen – bara när högst en tiondel saknar dagsvolym; mer än 250 dagar = Infinity.
    const krav = 90;
    if (okand <= 10 + 1e-9 && iDag(250) < krav - 1e-9) dagar90 = Infinity;
    else if (okand <= 10 + 1e-9) {
      let lo = 0;
      let hi = 250;
      if (iDag(0) >= krav - 1e-9) hi = 0;
      while (hi - lo > 0.05) {
        const mid = (lo + hi) / 2;
        if (iDag(mid) >= krav - 1e-9) hi = mid;
        else lo = mid;
      }
      dagar90 = hi;
    }
    langsam = (sum(kand.filter((p) => p.v / p.kap! > inst.langsam).map((p) => p.v)) / storlek) * 100;
    saljdagar = kand.map((p) => ({ namn: p.r.namn, dagar: p.v / p.kap! })).sort((a, b) => b.dagar - a.dagar);
    for (const p of pos) {
      const a = agarandel(p.r, p.v);
      if (a == null) continue;
      agarandelar.push({ namn: p.r.namn, andel: a });
      if (!storstaAgar || a > storstaAgar.andel) storstaAgar = { namn: p.r.namn, andel: a };
    }
  }

  // Stilfaktorerna: multiplar som harmoniskt snitt (vinstavkastningen viktas), övriga som viktat snitt, börsvärdet som
  // viktad median.
  const stil = {} as Matt['stil'];
  const kapa = (x: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, x));
  for (const s of STIL) {
    if (s.slag === 'multipel') {
      const med = aktier.filter((r) => finns(r.stil[s.id]) && r.stil[s.id]! > 0 && r.stil[s.id]! <= s.spann[1]);
      const ws = sum(med.map(w));
      const avk = ws > 0 ? sum(med.map((r) => w(r) / r.stil[s.id]!)) / ws : null;
      stil[s.id] = { varde: avk && avk > 0 ? 1 / avk : null, tackning: aktieSumma > 0 ? (ws / aktieSumma) * 100 : 0 };
    } else if (s.slag === 'median') {
      const med = aktier.filter((r) => finns(r.borsvarde)).sort((a, b) => a.borsvarde! - b.borsvarde!);
      const ws = sum(med.map(w));
      let acc = 0;
      let varde: number | null = null;
      for (const r of med) {
        acc += w(r);
        if (acc >= ws / 2) {
          varde = r.borsvarde! / 1000;
          break;
        }
      }
      stil[s.id] = { varde, tackning: aktieSumma > 0 ? (ws / aktieSumma) * 100 : 0 };
    } else if (s.id === 'vol') {
      stil[s.id] = snitt((r) => (finns(r.sigma) ? kapa(r.sigma * 100, s.spann) : null));
    } else {
      stil[s.id] = snitt((r) => (finns(r.stil[s.id]) ? kapa(r.stil[s.id]!, s.spann) : null));
    }
  }

  return {
    antal: aktier.length,
    nEff: andelar.length ? 1 / sum(andelar.map((a) => a * a)) : null,
    topp5: sum(sorterade.slice(0, 5)),
    topp10: sum(sorterade.slice(0, 10)),
    storsta: aktier.length ? (() => {
      const r = [...aktier].sort((a, b) => w(b) - w(a))[0];
      return { namn: r.namn, vikt: w(r) };
    })() : null,
    overGrans: sum(sorterade.filter((x) => x > inst.ucits.grans)),
    vol: rm.vol,
    beta: rm.beta,
    te: rm.te,
    divKvot: rm.divKvot,
    volSkattad: rm.volSkattad,
    riskbidrag: rm.bidrag,
    uppsida: upp.varde,
    uppsidaTackning: upp.tackning,
    forvantad: forv.varde,
    forvantadTackning: forv.tackning,
    poang: poang.varde,
    overtygelse: ov.varde,
    riskReward: rr.varde,
    poangTackning: poang.tackning,
    likvid,
    dagar90,
    langsamAndel: langsam,
    okandLikviditet: okand,
    storstaAgarandel: storstaAgar,
    stil,
    vikter: aktier.map((r) => ({ namn: r.namn, vikt: w(r) })).sort((a, b) => b.vikt - a.vikt),
    saljdagar,
    agarandelar: agarandelar.sort((a, b) => b.andel - a.andel),
  };
}

// ---------------------------------------------------------------- exponeringarna

function exponeringar(
  rader: Rad[],
  fore: Map<string, number>,
  efter: Map<string, number>,
  inst: Installningar,
  namn: { faktorer: Record<string, string>; vardedrivare: Record<string, string>; korgar: Record<string, string> },
): Analys['exponering'] {
  const restNamn = inst.restKassa ? 'Kassa' : 'Övrigt och kassa';
  const dim = (nyckel: (r: Rad) => string[], namnFor: (id: string) => string = (x) => x, medRest = true): Exponering[] => {
    const karta = new Map<string, Exponering>();
    for (const r of rader) {
      const f = fore.get(r.id) ?? 0;
      const e = efter.get(r.id) ?? 0;
      if (f <= 0 && e <= 0) continue;
      const nycklar = r.slag === 'rest' ? (medRest ? [restNamn] : []) : nyckel(r);
      for (const k of nycklar.length ? nycklar : r.slag === 'rest' ? [] : ['Okänd']) {
        const x = karta.get(k) ?? { id: k, namn: namnFor(k), fore: 0, efter: 0 };
        x.fore += f;
        x.efter += e;
        karta.set(k, x);
      }
    }
    return [...karta.values()].sort((a, b) => Math.max(b.fore, b.efter) - Math.max(a.fore, a.efter));
  };
  return {
    sektor: dim((r) => [r.sektor || 'Okänd']),
    land: dim((r) => [r.land || 'Okänt']),
    region: dim((r) => [r.region || 'Okänd']),
    valuta: dim((r) => [r.valuta || 'Okänd']),
    storlek: dim((r) => {
      const s = storleksklass(r.borsvarde, inst);
      return [s ? STORLEK_NAMN[s] : 'Okänd storlek'];
    }),
    korg: dim((r) => (r.korg ? [r.korg] : ['ingen']), (id) => (id === 'ingen' ? 'Ingen korg' : (namn.korgar[id] ?? id))),
    faktorer: dim((r) => r.faktorer, (id) => namn.faktorer[id] ?? id, false),
    vardedrivare: dim((r) => r.vardedrivare, (id) => namn.vardedrivare[id] ?? id, false),
  };
}

// ---------------------------------------------------------------- handelsplanen

function handelsplan(affarer: Affar[], inst: Installningar, restFore: number, restEfter: number): Plan {
  const storlek = inst.storlek;
  const tom: Plan = { dagar: null, rader: [], kassa: [], ofardig: [] };
  if (!finns(storlek) || storlek <= 0 || !affarer.length) return tom;
  type Kvar = { a: Affar; kvar: number; kap: number | null; msek: number[]; klar: number | null };
  const lista: Kvar[] = affarer
    .filter((a) => finns(a.msek) && a.msek > 0)
    .map((a) => ({ a, kvar: a.msek!, kap: finns(a.perDag) && a.perDag > 0 ? a.perDag : null, msek: [], klar: null }));
  // Kassan som får användas till köp: skillnaden mellan restens vikt före och efter (negativ = kassan ska byggas upp).
  let kassa = ((restFore - restEfter) / 100) * storlek;
  const kassaSerie: number[] = [];
  const MAX = 250;
  let dag = 0;
  while (dag < MAX && lista.some((x) => x.kvar > 1e-9)) {
    dag++;
    // Sälj: en dags kapacitet (okänd volym: allt på en gång, flaggat).
    for (const x of lista.filter((x) => x.a.riktning === 'salj')) {
      const g = x.kvar > 0 ? Math.min(x.kvar, x.kap ?? x.kvar) : 0;
      x.msek.push(g);
      x.kvar -= g;
      kassa += g;
      if (x.kvar <= 1e-9 && x.klar == null && g > 0) x.klar = dag;
    }
    // Köp: en dags kapacitet – med sälj först bara så långt kassan räcker, fördelat efter kapaciteten.
    const kop = lista.filter((x) => x.a.riktning === 'kop');
    const onskat = kop.map((x) => (x.kvar > 0 ? Math.min(x.kvar, x.kap ?? x.kvar) : 0));
    const total = sum(onskat);
    const tillgangligt = inst.ordning === 'parallellt' ? total : Math.max(0, Math.min(total, kassa + 1e-9));
    const k = total > 0 ? tillgangligt / total : 0;
    kop.forEach((x, i) => {
      const g = onskat[i] * k;
      x.msek.push(g);
      x.kvar -= g;
      kassa -= g;
      if (x.kvar <= 1e-6 && x.klar == null && g > 0) {
        x.kvar = 0;
        x.klar = dag;
      }
    });
    kassaSerie.push(kassa);
    // Fastnar köpen (kassan räcker inte och inget mer säljs): bryt.
    if (inst.ordning !== 'parallellt' && tillgangligt <= 1e-9 && !lista.some((x) => x.a.riktning === 'salj' && x.kvar > 1e-9) && kop.some((x) => x.kvar > 1e-9)) break;
  }
  const ofardig = lista.filter((x) => x.kvar > 1e-6).map((x) => x.a.namn);
  return {
    dagar: dag || null,
    rader: lista.map((x) => ({
      id: x.a.id,
      namn: x.a.namn,
      riktning: x.a.riktning,
      msek: x.msek.concat(Array(Math.max(0, dag - x.msek.length)).fill(0)),
      aktier: perDagAktier(x.msek.concat(Array(Math.max(0, dag - x.msek.length)).fill(0)), x.a),
      klar: x.klar,
      okand: x.kap == null,
    })),
    kassa: kassaSerie,
    ofardig,
  };
}

/** Aktierna dag för dag: andelen av beloppet som gjorts till och med dagen, avrundad – så att dagarna tillsammans blir
 *  exakt affärens antal aktier. */
function perDagAktier(msek: number[], a: Affar): number[] {
  if (!finns(a.aktier) || !a.msek) return msek.map(() => 0);
  let acc = 0;
  let fore = 0;
  return msek.map((m) => {
    acc += m;
    const tom = Math.round(Math.min(1, acc / a.msek!) * a.aktier!);
    const idag = tom - fore;
    fore = tom;
    return idag;
  });
}

// ---------------------------------------------------------------- hela analysen

export function analysera(
  rader: Rad[],
  mal: Record<string, number>,
  inst: Installningar,
  risk: Riskmodell,
  namn: { faktorer: Record<string, string>; vardedrivare: Record<string, string>; korgar: Record<string, string> },
): Analys {
  const fore = new Map(rader.map((r) => [r.id, Math.max(0, r.vikt)]));
  const efter = new Map(rader.map((r) => [r.id, Math.max(0, finns(mal[r.id]) ? mal[r.id] : r.vikt)]));
  const rest = rader.find((r) => r.slag === 'rest');
  const summaMal = sum([...efter.values()]);
  const storlek = finns(inst.storlek) && inst.storlek > 0 ? inst.storlek : null;

  // Affärerna
  const affarer: Affar[] = [];
  for (const r of rader) {
    if (r.slag === 'rest') continue;
    const f = fore.get(r.id) ?? 0;
    const e = efter.get(r.id) ?? 0;
    const d = e - f;
    // Små skillnader är avrundning – men att sälja en hel post är alltid en affär, hur liten den än är.
    if (Math.abs(d) < 0.005 && !(e <= 0 && f > 0)) continue;
    const msek = storlek ? (Math.abs(d) / 100) * storlek : null;
    const kursSek = finns(r.kurs) && finns(r.fx) ? r.kurs * r.fx : null;
    const adv = advMsek(r, inst.advBas);
    const perDag = finns(adv) ? (adv * inst.deltagande) / 100 : null;
    const andelAdv = finns(msek) && finns(adv) && adv > 0 ? (msek / adv) * 100 : null;
    const klass = storleksklass(r.borsvarde, inst);
    const sigma = finns(r.sigma) ? r.sigma : risk.medianSigma;
    const riktning = d > 0 ? 'kop' : 'salj';
    // Marknadspåverkan kräver dagsvolymen – utom i en portfölj som inte räknar någon (k = 0), där kostnaden finns ändå.
    const paverkanBp = inst.paverkanK <= 0 ? 0 : andelAdv != null ? inst.paverkanK * (sigma / Math.sqrt(252)) * Math.sqrt(andelAdv / 100) * 1e4 : null;
    // Valutaväxlingen: en affär i annan valuta än kronor, vid köp och/eller sälj enligt portföljens regler.
    const valutaBp = (r.valuta || 'SEK').toUpperCase() !== 'SEK' && (inst.valutavaxlingVid ?? []).includes(riktning) ? (inst.valutavaxlingBp ?? 0) : 0;
    const kostnadDelar = paverkanBp != null ? { courtage: inst.courtageBp, spread: klass ? inst.spreadBp[klass] : inst.spreadBp.small, paverkan: paverkanBp, valuta: valutaBp } : null;
    const kostnadBp = kostnadDelar ? kostnadDelar.courtage + kostnadDelar.spread + kostnadDelar.paverkan + kostnadDelar.valuta : null;
    // Aktierna: en försäljning är en andel av det jag äger (hela posten = hela innehavet); ett köp beloppet delat med kursen.
    const agda = finns(r.antal) && r.antal > 0 && finns(inst.antalSkala) && inst.antalSkala > 0 ? r.antal * inst.antalSkala : null;
    const aktier = d < 0 && agda != null && f > 0 ? Math.round(agda * Math.min(1, -d / f)) : finns(msek) && finns(kursSek) && kursSek > 0 ? Math.round((msek * 1e6) / kursSek) : null;
    affarer.push({
      id: r.id,
      namn: r.namn,
      riktning,
      fran: f,
      till: e,
      delta: d,
      msek,
      aktier,
      advMsek: adv,
      perDag,
      dagar: finns(msek) && finns(perDag) && perDag > 0 ? msek / perDag : null,
      andelAdv,
      kostnadBp,
      kostnadMsek: kostnadBp != null && finns(msek) ? (msek * kostnadBp) / 1e4 : null,
      kostnadDelar,
      agarFore: storlek ? agarandel(r, (f / 100) * storlek) : null,
      agarEfter: storlek ? agarandel(r, (e / 100) * storlek) : null,
      ny: f <= 0,
      helt: e <= 0,
    });
  }
  affarer.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  const kop = sum(affarer.filter((a) => a.riktning === 'kop').map((a) => a.delta));
  const salj = -sum(affarer.filter((a) => a.riktning === 'salj').map((a) => a.delta));
  const medKostnad = affarer.filter((a) => a.kostnadMsek != null);
  const kostnadMsek = medKostnad.length ? sum(medKostnad.map((a) => a.kostnadMsek!)) : null;
  const handlat = sum(medKostnad.map((a) => a.msek!));

  const mF = matt(rader, fore, inst, risk);
  const mE = matt(rader, efter, inst, risk);
  const exponering = exponeringar(rader, fore, efter, inst, namn);

  // Regelvikterna för målportföljen.
  const medPoang = rader.filter((r) => r.slag !== 'rest');
  const rv = regelvikter(
    medPoang.map((r) => ({ poang: finns(r.overtygelse) && finns(r.riskReward) ? r.overtygelse! * r.riskReward! : null, vikt: efter.get(r.id) ?? 0 })),
    inst.modell,
  );
  const regelvikt: Record<string, number | null> = {};
  medPoang.forEach((r, i) => (regelvikt[r.id] = rv[i]));

  // Kontrollerna
  const k: Kontroll[] = [];
  const status = (ok: boolean, niva: 'varning' | 'over' = 'over') => (ok ? 'ok' : niva) as Kontroll['fore'];
  const restF = rest ? (fore.get(rest.id) ?? 0) : 0;
  const restE = rest ? (efter.get(rest.id) ?? 0) : 0;
  k.push({ id: 'summa', namn: 'Målvikterna summerar till 100 %', fore: 'ok', efter: status(Math.abs(summaMal - 100) < 0.05), text: `Summan är ${tal(summaMal, 2)} %${Math.abs(summaMal - 100) >= 0.05 ? ` – ${summaMal > 100 ? 'minska' : 'lägg resten i kassan eller öka'} ${tal(Math.abs(summaMal - 100), 2)} procentenheter` : ''}.` });
  if (inst.ucits.aktiv) {
    const maxF = mF.storsta?.vikt ?? 0;
    const maxE = mE.storsta?.vikt ?? 0;
    k.push({ id: 'ucits10', namn: `Högst ${inst.ucits.maxBolag} % i ett bolag (UCITS)`, fore: status(maxF <= inst.ucits.maxBolag + 1e-9), efter: status(maxE <= inst.ucits.maxBolag + 1e-9), text: `Största: ${mE.storsta?.namn ?? '–'} ${pe(maxE)} (i dag ${mF.storsta?.namn ?? '–'} ${pe(maxF)}).` });
    k.push({ id: 'ucits40', namn: `Innehav över ${inst.ucits.grans} % väger högst ${inst.ucits.summaOverGrans} % tillsammans (UCITS 5/10/40)`, fore: status(mF.overGrans <= inst.ucits.summaOverGrans + 1e-9), efter: status(mE.overGrans <= inst.ucits.summaOverGrans + 1e-9), text: `Summan över ${inst.ucits.grans} %: ${pe(mF.overGrans)} → ${pe(mE.overGrans)}.` });
  }
  k.push({ id: 'storsta', namn: `Största innehavet under ${inst.balans.storsta_tak} % (annars ses det över)`, fore: status((mF.storsta?.vikt ?? 0) <= inst.balans.storsta_tak, 'varning'), efter: status((mE.storsta?.vikt ?? 0) <= inst.balans.storsta_tak, 'varning'), text: `${pe(mF.storsta?.vikt)} → ${pe(mE.storsta?.vikt)}.` });
  k.push({ id: 'topp5', namn: `De fem största väger högst ${inst.balans.topp5_tak} %`, fore: status(mF.topp5 <= inst.balans.topp5_tak, 'varning'), efter: status(mE.topp5 <= inst.balans.topp5_tak, 'varning'), text: `${pe(mF.topp5)} → ${pe(mE.topp5)}.` });
  k.push({ id: 'neff', namn: `Effektivt antal innehav minst ${inst.balans.n_eff_min}`, fore: status((mF.nEff ?? 0) >= inst.balans.n_eff_min, 'varning'), efter: status((mE.nEff ?? 0) >= inst.balans.n_eff_min, 'varning'), text: `${tal(mF.nEff)} → ${tal(mE.nEff)}.` });
  const fakt = exponering.faktorer;
  const faktStatus = (val: 'fore' | 'efter') => {
    const max = Math.max(0, ...fakt.map((f) => f[val]));
    return max > inst.balans.faktor_tak ? 'over' : max > inst.balans.faktor_varning ? 'varning' : 'ok';
  };
  const topFakt = [...fakt].sort((a, b) => b.efter - a.efter)[0];
  k.push({ id: 'faktor', namn: `Ingen faktor bär mer än ${inst.balans.faktor_tak} % av portföljen`, fore: faktStatus('fore'), efter: faktStatus('efter'), text: topFakt ? `Störst efter: ${topFakt.namn} ${pe(topFakt.efter)} (i dag ${pe(topFakt.fore)}).` : 'Inga faktorer angivna.' });
  const drivare = (val: 'fore' | 'efter') => exponering.vardedrivare.filter((v) => v[val] >= 5).length;
  k.push({ id: 'drivare', namn: `Minst ${inst.balans.drivare_min} värdedrivare med 5 % var`, fore: status(drivare('fore') >= inst.balans.drivare_min, 'varning'), efter: status(drivare('efter') >= inst.balans.drivare_min, 'varning'), text: `${drivare('fore')} → ${drivare('efter')} värdedrivare.` });
  k.push({ id: 'kassa', namn: inst.restKassa ? 'Kassan är inte negativ' : 'Resten (övriga innehav och kassa) är inte negativ', fore: status(restF >= -1e-9), efter: status(restE >= -1e-9), text: `${pe(restF)} → ${pe(restE)}.` });
  if (storlek) {
    k.push({
      id: 'agarandel',
      namn: `Ingen position över ${inst.agarandelFlagga} % av bolaget (röster eller kapital)`,
      fore: status((mF.storstaAgarandel?.andel ?? 0) <= inst.agarandelFlagga),
      efter: status((mE.storstaAgarandel?.andel ?? 0) <= inst.agarandelFlagga),
      text: mE.storstaAgarandel ? `Störst efter: ${mE.storstaAgarandel.namn} ${pe(mE.storstaAgarandel.andel, 2)} av bolaget.` : 'Börsvärdet saknas.',
    });
    k.push({
      id: 'langsam',
      namn: `Inget innehav tar mer än ${inst.langsam} handelsdagar att sälja`,
      fore: status(mF.langsamAndel <= 0.05),
      efter: status(mE.langsamAndel <= 0.05),
      text: `Andel i innehav som tar längre tid att sälja: ${pe(mF.langsamAndel)} → ${pe(mE.langsamAndel)} vid ${tal(inst.deltagande, 0)} % av dagsvolymen.`,
    });
  } else {
    k.push({ id: 'agarandel', namn: `Ingen position över ${inst.agarandelFlagga} % av bolaget (röster eller kapital)`, fore: 'na', efter: 'na', text: 'Ange portföljens värde.' });
    k.push({ id: 'langsam', namn: `Inget innehav tar mer än ${inst.langsam} handelsdagar att sälja`, fore: 'na', efter: 'na', text: 'Ange portföljens värde.' });
  }
  const agerInte = (val: Map<string, number>) =>
    medPoang.filter((r) => (val.get(r.id) ?? 0) > 0 && finns(r.overtygelse) && finns(r.riskReward) && r.overtygelse! * r.riskReward! < inst.modell.ager_inte_under);
  const aiF = agerInte(fore);
  const aiE = agerInte(efter);
  k.push({ id: 'ager-inte', namn: `Inget innehav under ${inst.modell.ager_inte_under} poäng (bör inte ägas)`, fore: status(!aiF.length, 'varning'), efter: status(!aiE.length, 'varning'), text: aiE.length ? `Efter: ${aiE.map((r) => r.namn).join(', ')}.` : 'Inga.' });
  const avvik = medPoang.filter((r) => {
    const rvk = regelvikt[r.id];
    return finns(rvk) && Math.abs((efter.get(r.id) ?? 0) - rvk) > inst.modell.avvikelse_flagga;
  });
  k.push({ id: 'regelvikt', namn: `Målvikten inom ${inst.modell.avvikelse_flagga} procentenheter från regelvikten`, fore: 'na', efter: status(!avvik.length, 'varning'), text: avvik.length ? `${avvik.length} avviker: ${avvik.slice(0, 6).map((r) => `${r.namn} ${pe(efter.get(r.id))} mot ${pe(regelvikt[r.id])}`).join(', ')}${avvik.length > 6 ? ' …' : ''} – skriv varför i simuleringens kommentar.` : 'Alla bedömda ligger nära regelvikten.' });

  // Marginalerna: hur nära gränsen varje mätbar regel ligger, i dag och efter, och vad som ligger närmast.
  const naraPct = inst.nara ?? 10;
  const band = (grans: number, golv: number) => Math.max(Math.abs(grans) * (naraPct / 100), golv);
  const lista = (xs: { namn: string; v: number }[], fmt: (v: number) => string, n = 3) => xs.slice(0, n).map((x) => `${x.namn} ${fmt(x.v)}`).join(', ');
  const marg: Record<string, Marginal> = {};
  if (inst.ucits.aktiv) {
    const g = inst.ucits.grans;
    marg.ucits10 = {
      fore: mF.storsta?.vikt ?? 0, efter: mE.storsta?.vikt ?? 0, grans: inst.ucits.maxBolag, mot: 'max', enhet: '%', dec: 1, band: band(inst.ucits.maxBolag, 0.5),
      detalj: mE.vikter.length ? [`Störst efter: ${lista(mE.vikter.map((x) => ({ namn: x.namn, v: x.vikt })), (v) => pe(v))}.`] : undefined,
    };
    const over = mE.vikter.filter((x) => x.vikt > g + 1e-9);
    const strax = mE.vikter.filter((x) => x.vikt <= g + 1e-9 && x.vikt > g - 1 + 1e-9);
    const straxOver = over.filter((x) => x.vikt < g + 1 - 1e-9);
    const delar = [`Över ${g} % efter: ${over.length} innehav, ${pe(mE.overGrans)} tillsammans.`];
    if (strax.length)
      delar.push(`Strax under ${g} %: ${lista(strax.map((x) => ({ namn: x.namn, v: x.vikt })), (v) => pe(v), 6)} – växer ${strax.length === 1 ? 'den' : 'de'} över ${g} % blir summan ${pe(mE.overGrans + sum(strax.map((x) => x.vikt)))}.`);
    if (straxOver.length) delar.push(`Strax över ${g} %: ${lista(straxOver.map((x) => ({ namn: x.namn, v: x.vikt })), (v) => pe(v), 6)} – ned till ${g} % tar hela vikten ur summan.`);
    marg.ucits40 = { fore: mF.overGrans, efter: mE.overGrans, grans: inst.ucits.summaOverGrans, mot: 'max', enhet: '%', dec: 1, band: band(inst.ucits.summaOverGrans, 1), detalj: delar };
  }
  marg.storsta = { fore: mF.storsta?.vikt ?? 0, efter: mE.storsta?.vikt ?? 0, grans: inst.balans.storsta_tak, mot: 'max', enhet: '%', dec: 1, band: band(inst.balans.storsta_tak, 0.5), detalj: mE.storsta ? [`Störst efter: ${lista(mE.vikter.map((x) => ({ namn: x.namn, v: x.vikt })), (v) => pe(v))}.`] : undefined };
  marg.topp5 = {
    fore: mF.topp5, efter: mE.topp5, grans: inst.balans.topp5_tak, mot: 'max', enhet: '%', dec: 1, band: band(inst.balans.topp5_tak, 1),
    detalj: mE.vikter.length ? [`De fem efter: ${lista(mE.vikter.map((x) => ({ namn: x.namn, v: x.vikt })), (v) => pe(v), 5)}.`, ...(mE.vikter[5] ? [`Närmast efter dem: ${mE.vikter[5].namn} ${pe(mE.vikter[5].vikt)}.`] : [])] : undefined,
  };
  marg.neff = { fore: mF.nEff, efter: mE.nEff, grans: inst.balans.n_eff_min, mot: 'min', enhet: 'st', dec: 1, band: band(inst.balans.n_eff_min, 0.5) };
  const faktSort = [...fakt].sort((a, b) => b.efter - a.efter);
  marg.faktor = {
    fore: Math.max(0, ...fakt.map((f) => f.fore)), efter: Math.max(0, ...fakt.map((f) => f.efter)), grans: inst.balans.faktor_tak, mot: 'max', enhet: '%', dec: 1, band: band(inst.balans.faktor_tak, 1),
    detalj: faktSort.length ? [`Störst efter: ${lista(faktSort.map((f) => ({ namn: f.namn, v: f.efter })), (v) => pe(v))}.`] : undefined,
  };
  const vd = exponering.vardedrivare;
  const vdStrax = vd.filter((v) => v.efter < 5 && v.efter >= 4).sort((a, b) => b.efter - a.efter);
  const vdTunn = vd.filter((v) => v.efter >= 5 && v.efter < 6).sort((a, b) => a.efter - b.efter);
  marg.drivare = {
    fore: drivare('fore'), efter: drivare('efter'), grans: inst.balans.drivare_min, mot: 'min', enhet: 'st', dec: 0, band: 1,
    detalj: (() => {
      const d = [
        vdTunn.length ? `Strax över 5 % (faller ut vid en liten sänkning): ${lista(vdTunn.map((v) => ({ namn: v.namn, v: v.efter })), (v) => pe(v), 6)}` : '',
        vdStrax.length ? `Strax under 5 % (räknas inte än): ${lista(vdStrax.map((v) => ({ namn: v.namn, v: v.efter })), (v) => pe(v), 6)}` : '',
      ].filter(Boolean);
      return d.length ? d.map((x) => x + '.') : undefined;
    })(),
  };
  marg.kassa = { fore: restF, efter: restE, grans: 0, mot: 'min', enhet: '%', dec: 1, band: 1 };
  if (storlek) {
    marg.agarandel = {
      fore: mF.storstaAgarandel?.andel ?? null, efter: mE.storstaAgarandel?.andel ?? null, grans: inst.agarandelFlagga, mot: 'max', enhet: '%', dec: 2, band: band(inst.agarandelFlagga, 0.1),
      detalj: mE.agarandelar.length ? [`Störst efter: ${lista(mE.agarandelar.map((x) => ({ namn: x.namn, v: x.andel })), (v) => pe(v, 2))}.`] : undefined,
    };
    marg.langsam = {
      fore: mF.saljdagar[0]?.dagar ?? null, efter: mE.saljdagar[0]?.dagar ?? null, grans: inst.langsam, mot: 'max', enhet: 'dagar', dec: 0, band: band(inst.langsam, 1),
      detalj: mE.saljdagar.length ? [`Längst att sälja efter: ${lista(mE.saljdagar.map((x) => ({ namn: x.namn, v: x.dagar })), (v) => `${tal(v, v < 10 ? 1 : 0)} dagar`)} vid ${tal(inst.deltagande, 0)} % av dagsvolymen.`] : undefined,
    };
  }
  for (const kk of k) if (marg[kk.id]) kk.marginal = marg[kk.id];

  // De största förändringarna i klartext.
  const delta: string[] = [];
  if (finns(mF.vol) && finns(mE.vol) && Math.abs(mE.vol - mF.vol) >= 0.001)
    delta.push(`Volatiliteten går från ${pe(mF.vol * 100)} till ${pe(mE.vol * 100)} per år${finns(mF.te) && finns(mE.te) ? `, tracking error från ${pe(mF.te * 100)} till ${pe(mE.te * 100)}` : ''}.`);
  const dims: [string, Exponering[]][] = [
    ['sektor', exponering.sektor],
    ['land', exponering.land],
    ['valuta', exponering.valuta],
    ['storlek', exponering.storlek],
    ['faktor', exponering.faktorer],
    ['korg', exponering.korg],
  ];
  const kandidater = dims.flatMap(([d, lista]) => lista.map((x) => ({ d, x, diff: x.efter - x.fore }))).filter((y) => Math.abs(y.diff) >= 1);
  kandidater.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
  for (const y of kandidater.slice(0, 6)) delta.push(`${y.x.namn} ${pp(y.diff)} procentenheter (${pe(y.x.fore)} → ${pe(y.x.efter)}).`);
  if (Math.abs(mE.topp5 - mF.topp5) >= 1) delta.push(`De fem största väger ${pe(mE.topp5)} i stället för ${pe(mF.topp5)}.`);
  if (finns(mF.uppsida) && finns(mE.uppsida) && Math.abs(mE.uppsida - mF.uppsida) >= 0.5)
    delta.push(`Vägd uppsida mot målkurserna: ${pe(mF.uppsida)} → ${pe(mE.uppsida)} (täcker ${pe(mE.uppsidaTackning, 0)} av aktievikten).`);
  if (storlek && Math.abs(mE.langsamAndel - mF.langsamAndel) >= 0.5)
    delta.push(`Andelen i innehav som tar mer än ${inst.langsam} dagar att sälja: ${pe(mF.langsamAndel)} → ${pe(mE.langsamAndel)}.`);

  return {
    summaMal,
    rest: { fore: restF, efter: restE },
    affarer,
    omsattning: Math.max(kop, salj),
    kop,
    salj,
    kostnadBp: handlat > 0 && kostnadMsek != null ? (kostnadMsek / handlat) * 1e4 : null,
    kostnadMsek,
    fore: mF,
    efter: mE,
    exponering,
    kontroller: k,
    plan: handelsplan(affarer, inst, restF, restE),
    delta,
    regelvikt,
  };
}
