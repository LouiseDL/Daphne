// DCF-sidans skript (/dcf/<bolag>/ och /dcf/ny/): läser antagandena i tabellen – drivarna år 1–10, en tom ruta är som
// året före – och bryggan till aktievärdet (värderingsdagen, nettoskulden, minoriteter och de andra posterna), räknar med
// src/lib/dcf.ts och ritar värdet, flikarna Värdering, Räkenskaper (resultat- och balansräkning och kassaflöde, utfall
// och prognos som i Excel-modellen) och Grafer (src/lib/dcfgraf.ts) vid varje ändring. Sparar DCF:n som ett inlägg i dagboken (typ dcf) via /api/dagbok. Osparade ändringar ligger kvar i
// webbläsaren (utkastet), och en sparad DCF visas här tills sajten byggts om.
import {
  ANKAR,
  AR,
  EGNA_AR,
  GRANSER,
  ankarKompatibel,
  dagFor,
  interpolera,
  iKorthet,
  kanslighet,
  normalisera,
  omvand,
  ppaUtfallsar,
  rakenskaperHistorik,
  rakna,
  rullaFram,
  serier,
  spann,
  tornado,
  wacc as waccAv,
  type Antaganden,
  type Ar,
  type ArRad,
  type Bas,
  type Brygga,
  type Drivare,
  type HistAr,
  type Omvand,
  type Resultat,
} from './dcf';
import { FARG, finns, fmt, kopplaGrafer, ritaGraf, ritaVattenfall, type Graf } from './dcfgraf';
import { ANVANDBARA, nyckelFor, type Granskning, type LeasingRapport, type Punkt } from './dcfgranskning';
import { kopplaGranskning } from './dcfclaude';
import type { Scenario } from './dcfscenario';

export type BasM = Bas & { rapportvaluta: string; kursvaluta: string; kalla: 'borsdata' | 'egen'; period?: string };
export type Sparad = {
  id: string;
  datum: string;
  datumText: string;
  skriven: string;
  antaganden: Antaganden;
  bas: BasM;
  resultat: { varde: number; uppsida?: number; wacc?: number; irr?: number; tv_andel?: number };
  malkurs: number | null;
  valuta: string | null;
  text: string;
  href: string;
  lokal?: boolean;
};
export type Regler = {
  standard: { avkastningskrav: number; laneranta: number; g: number; skatt: number; terminal: 1 | 2; mitt_ar: boolean; ppa_avdrag?: boolean };
  chocker: Record<'tillvaxt' | 'marginal' | 'capex' | 'rorelsekapital' | 'skatt' | 'wacc' | 'g', number>;
  kanslighet: { krav: number[]; g: number[] };
};
export type SidData = {
  /** Bolagets id – tomt på sidan för ett nytt bolag. */
  id: string;
  namn: string;
  ny: boolean;
  varning: string | null;
  ticker: string | null;
  kurs: { kurs: number; valuta: string; datum: string } | null;
  /** Utgångsläget ur Börsdata med dagens kurs – nettoskulden och aktierna per senaste rapporten (värderingsdagen). */
  bas: BasM | null;
  senaste: { period: string; slut?: string; nd?: number; aktier?: number } | null;
  /** Nettoskulden och aktierna vid senaste helåret – för att värdera per helåret, som Excel-modellen. */
  helar: { slut: string | null; nd: number | null; aktier: number | null } | null;
  /** Börsdatas årsrader – utfallsåren i räkenskaperna. */
  rader: ArRad[];
  historik: HistAr[];
  forslag: Antaganden;
  forslagAr: number;
  sparade: Sparad[];
  malkurs: { kurs: number; valuta: string; datum: string; kalla: string; href: string } | null;
  regler: Regler;
  /** Kronor per enhet valuta (senaste kursfilen) – för valutakvoten på sidan för ett nytt bolag. */
  valutor: Record<string, number>;
  /** Bolagen som redan har en DCF-sida. */
  befintliga: string[];
  sektor: string | null;
  /** Claudes senaste granskning ur bygget (dcf/granskning/<bolag>/) och granskningens prompt – null på sidan för ett nytt bolag. */
  granskning: Granskning | null;
  granskningInfo: { version: string; mal_dagar: number } | null;
  /** Raderna om nettoskuld och leasing ur bolagets senaste kvartalsrapport – går med i underlaget till granskningen. */
  leasingRapport: LeasingRapport | null;
};

// ---------------------------------------------------------------- antagandetabellen

export type GruppId = 'drift' | 'kapital' | 'ovrigt' | 'rakenskaper';
export const GRUPPER: { id: GruppId; namn: string; oppen: boolean; not: string }[] = [
  { id: 'drift', namn: 'Tillväxt och marginaler', oppen: true, not: '' },
  { id: 'kapital', namn: 'Kapital och skatt', oppen: true, not: '' },
  { id: 'ovrigt', namn: 'Övrigt i kassaflödet', oppen: false, not: 'noll om inget annat skrivs' },
  { id: 'rakenskaper', namn: 'Bara räkenskaperna', oppen: false, not: 'påverkar inte värdet' },
];
export type RadInfo = { d: Drivare; namn: string; enhet: string; grupp: GruppId; hist: keyof HistAr | null; hjalp: string };
/** Raderna i antagandetabellen – samma drivare som raderna 9–37 i Excel-modellen. */
export const RADER: RadInfo[] = [
  { d: 'tillvaxt', namn: 'Omsättningstillväxt', enhet: '%', grupp: 'drift', hist: 'tillvaxt', hjalp: 'År 11–15 glider tillväxten rakt mot den eviga tillväxten g.' },
  {
    d: 'ebitda',
    namn: 'EBITDA-marginal',
    enhet: '%',
    grupp: 'drift',
    hist: 'ebitda',
    hjalp:
      'Kassaflödet år 1–15 bygger på EBITDA: FCFF = EBITDA − skatten − capex − nya leasingavtal − ökningen av rörelsekapitalet − förvärv (± övrigt). Avskrivningarna = EBITDA- minus EBIT-marginalen. Vad EBITDA är före beror på redovisningen: med IFRS före alla hyror (IFRS 16) och före den aktiverade utvecklingen; med US GAAP efter hyran för operationell leasing och efter utvecklingen, som kostnadsförs. Börsdatas EBITDA är rörelseresultatet plus avskrivningarna, efter aktierelaterade ersättningar.',
  },
  {
    d: 'marginal',
    namn: 'EBIT-marginal',
    enhet: '%',
    grupp: 'drift',
    hist: 'marginal',
    hjalp:
      'Marginalraden: EBIT-marginalen – eller EBITA-marginalen när marginalraden är EBITA (valet i gruppens rubrik); raden under visar den andra. EBIT = EBITA − förvärvsavskrivningarna. Byter du räknas de ifyllda marginalerna om så att EBIT står kvar. Kassaflödet år 1–15 bygger på EBITDA-marginalen; EBIT eller EBITA avgör skatten och NOPAT, som ROIC och terminalvärdet med metod 2 räknas på. Historiken: Börsdatas EBIT, och EBITA med förvärvsavskrivningarna under Utgångsläget.',
  },
  {
    d: 'ppa',
    namn: 'Förvärvsavskrivningar (PPA)',
    enhet: '% av oms.',
    grupp: 'drift',
    hist: 'ppa',
    hjalp:
      'Avskrivningar på förvärvade immateriella tillgångar – kundrelationer, varumärken – i procent av omsättningen. Börsdata skiljer inte ut dem: skriv beloppen de tre senaste åren under Utgångsläget (år 1 här fylls från senaste helåret) eller år för år här. Utfallsåren utan belopp tar närmaste år med ett (grått), och ger EBITA-historiken. De ingår i avskrivningarna och minskar de immateriella tillgångarna, men påverkar kassaflödet bara genom skatten: i ett aktieförvärv är de inte avdragsgilla – den uppskjutna skatten som löses upp gör att den redovisade skattesatsen ser normal ut, men den betalda skatten räknas på EBITA. Kryssa i PPA avdragsgill bara för inkråmsförvärv, eller bolag där köpta immateriella tillgångar skrivs av skattemässigt (som i USA); då räknas skatten på EBIT.',
  },
  {
    d: 'capex',
    namn: 'Capex',
    enhet: '% av oms.',
    grupp: 'kapital',
    hist: 'capex',
    hjalp:
      'Investeringar i materiella och immateriella tillgångar, aktiverad utveckling inräknad – och nya leasingavtal när de inte står på egen rad. Inte förvärv (raden Förvärv). Utfallet är hela investeringskassaflödet, förvärv inräknade och nya leasingavtal oräknade – Börsdata har ingen ren capex. Förslaget ligger mellan en och en och en halv gånger avskrivningarna – med IFRS 16 ingår nyttjanderätterna i dem, så de nya leasingavtalen ryms i capex – och resten av investeringarna blir förvärv. Capex och nya leasingavtal ska i längden täcka avskrivningarna utan PPA, och mer när bolaget växer.',
  },
  {
    d: 'leasing',
    namn: 'Nya leasingavtal',
    enhet: '% av oms.',
    grupp: 'kapital',
    hist: null,
    hjalp:
      'Hyrda lokaler, fordon och maskiner. Med IFRS 16 (och finansiell leasing i USA) är EBITDA före hyrorna, så hyran ska dras på exakt ett ställe – och Börsdatas nettoskuld har leasingskulderna med för vissa bolag men inte för andra (jämför med bolagets nettoskuld med och utan leasing; Granska med Claude gör det). Ingår de i nettoskulden: skriv nya leasingavtal, ungefär amorteringen av leasingskulderna i kassaflödesanalysen (finansieringen), i procent av omsättningen – räntan är finansiering. Ingår de inte: skriv hela hyran, amorteringen plus räntan. För sig eller i capex, inte båda: förslaget har dem i capex, så sänk capex till den egna när du skriver dem här. Räknas som capex: dras från FCFF och läggs till anläggningstillgångarna, och i terminalvärdet med metod 2 ingår de i återinvesteringen. Noll för operationell leasing i USA och för J-GAAP – där ligger hyran redan i EBITDA. Finns inte i Börsdata.',
  },
  {
    d: 'forvarv',
    namn: 'Förvärv',
    enhet: '% av oms.',
    grupp: 'kapital',
    hist: null,
    hjalp:
      'Köpeskillingarna för förvärv i procent av omsättningen: dras från FCFF och läggs till de immateriella tillgångarna (goodwill). Börsdata skiljer inte ut dem – de ingår i investeringskassaflödet på capexraden. Med förvärv ska tillväxten innehålla den förvärvade; utan förvärv bara den organiska. År 11–15 glider förvärven mot noll, som tillväxten mot g – den eviga tillväxten är organisk.',
  },
  { d: 'rorelsekapital', namn: 'Rörelsekapital', enhet: '% av oms.', grupp: 'kapital', hist: 'rorelsekapital', hjalp: 'Omsättningstillgångar − kassa − kortfristiga skulder.' },
  { d: 'skatt', namn: 'Skattesats', enhet: '%', grupp: 'kapital', hist: 'skatt', hjalp: 'På rörelseresultatet (NOPAT) – EBITA, eller EBIT när PPA är avdragsgill – och på resultatet före skatt.' },
  {
    d: 'ovriga',
    namn: 'Övriga rörelseposter',
    enhet: '% av oms.',
    grupp: 'ovrigt',
    hist: 'ovriga',
    hjalp:
      'Utfallet: det som skiljer kassaflödet från rörelsen från NOPAT + avskrivningar − rörelsekapitalet. Låt den vara noll om posten inte är varaktig – i amerikanska bolag är den ofta till stor del aktierelaterade ersättningar som läggs tillbaka i kassaflödet, och de är en verklig kostnad.',
  },
  {
    d: 'sbc',
    namn: 'Aktierelaterade ersättningar',
    enhet: '% av oms.',
    grupp: 'ovrigt',
    hist: null,
    hjalp:
      'Dras från FCFF – bara när marginalen är justerad, före aktierelaterade ersättningar (som amerikanska bolags adjusted EBITDA). Börsdatas EBIT är efter dem: både IFRS och US GAAP kostnadsför dem. Finns inte i Börsdata.',
  },
  { d: 'brutto', namn: 'Bruttomarginal', enhet: '%', grupp: 'rakenskaper', hist: 'brutto', hjalp: 'Delar upp kostnaderna mellan sålda varor och rörelsen.' },
  { d: 'ranta', namn: 'Ränta på nettoskulden', enhet: '%', grupp: 'rakenskaper', hist: 'ranta', hjalp: 'Finansnettot = −nettoskulden året före × räntan.' },
  { d: 'utdelning', namn: 'Utdelning', enhet: '% av FCFE', grupp: 'rakenskaper', hist: 'utdelning', hjalp: 'Utfallet: utdelningen mot det fria kassaflödet.' },
  { d: 'kortfristiga', namn: 'Kortfristiga skulder', enhet: '% av oms.', grupp: 'rakenskaper', hist: 'kortfristiga', hjalp: '' },
  { d: 'skuldandel', namn: 'Långfristiga skulder', enhet: '% av tillgångarna året före', grupp: 'rakenskaper', hist: 'skuldandel', hjalp: 'Förändringen är ny upplåning i kassaflödet.' },
];
/** Antal utfallsår i antagandetabellen. */
export const HIST_AR = 3;

export type HarleddId = 'andramarginal' | 'avskrivningar' | 'roic' | 'aterinvestering';
/** De härledda raderna i tabellen – räknade ur antagandena, inte ifyllda. `efter`: raden står direkt under drivaren. */
export const HARLEDDA: { id: HarleddId; grupp: GruppId; forst: boolean; efter?: Drivare; namn: string; enhet: string; hjalp: string }[] = [
  {
    id: 'andramarginal',
    grupp: 'drift',
    forst: false,
    efter: 'marginal',
    namn: 'EBITA-marginal',
    enhet: '%',
    hjalp:
      'Den andra marginalen, räknad: EBITA = EBIT + förvärvsavskrivningarna (raden PPA). Historiken är Börsdatas EBIT och förvärvsavskrivningarna under Utgångsläget – år utan belopp tar närmaste år med ett, och utan några belopp är EBITA lika med EBIT.',
  },
  {
    id: 'avskrivningar',
    grupp: 'kapital',
    forst: true,
    namn: 'Avskrivningar',
    enhet: 'EBITDA − EBIT',
    hjalp:
      'EBITDA-marginalen minus EBIT-marginalen. Med förvärvsavskrivningarna för sig: minus EBITA-marginalen – de vanliga avskrivningarna, att jämföra med capex. Historiken är Börsdatas, med förvärvsavskrivningarna under Utgångsläget dragna år för år.',
  },
  {
    id: 'roic',
    grupp: 'kapital',
    forst: false,
    namn: 'ROIC',
    enhet: '%',
    hjalp:
      'NOPAT före förvärvsavskrivningarna mot det investerade kapitalet (snittet av årets början och slut), goodwill inräknad. Kolumnen år 11–15 är år 15; historiken är Börsdatas EBIT efter skatt.',
  },
  {
    id: 'aterinvestering',
    grupp: 'kapital',
    forst: false,
    namn: 'Återinvestering',
    enhet: '% av NOPAT',
    hjalp:
      'Den del av NOPAT som inte blir FCFF: capex och förvärv minus avskrivningarna plus ökningen av rörelsekapitalet. Tillväxt kräver återinvestering – i längden ungefär tillväxten delad med ROIC. Kolumnen år 11–15 är år 15; historiken är NOPAT minus kassaflödet från rörelsen och investeringarna.',
  },
];
/** Bryggans poster (miljoner i rapportvalutan) – namnen och tecknet mot aktievärdet. */
export const BRYGGA: { k: keyof Brygga; namn: string; tecken: 1 | -1 | 0; hint: string }[] = [
  { k: 'minoritet', namn: 'Minoritetsintressen', tecken: -1, hint: 'dras av – minoritetens andel av eget kapital (eller dess marknadsvärde)' },
  { k: 'intressebolag', namn: 'Intressebolag och finansiella tillgångar', tecken: 1, hint: 'läggs till – det som inte ger EBIT' },
  { k: 'preferens', namn: 'Preferensaktier', tecken: -1, hint: 'dras av – till marknadsvärdet' },
  { k: 'pension', namn: 'Pensioner och skulder utanför nettoskulden', tecken: -1, hint: 'dras av – bara det som inte redan ingår i nettoskulden' },
  { k: 'ovrigt', namn: 'Övrigt', tecken: 0, hint: 'läggs till med sitt tecken – en tilläggsköpeskilling (−), en fordran (+)' },
];

type Kalla = { typ: 'sparad'; sparad: Sparad } | { typ: 'forslag' } | { typ: 'utkast'; tid: string };
/** Flikarna under antagandena (sedan 2 november 2026): Pris mot värde (vad kursen kräver, känsligheten, tornadon),
 *  Värdet i delar (vattenfallet och diskonteringen), Grafer (med multiplarna), Räkenskaper och Historik (de sparade). */
type FlikId = 'pris' | 'delar' | 'grafer' | 'rakenskaper' | 'historik';
const FLIKAR: FlikId[] = ['pris', 'delar', 'grafer', 'rakenskaper', 'historik'];
/** Den gamla fliken Värdering (adresser och sparat val) öppnar Pris mot värde. */
const flikUr = (v: string | null | undefined): FlikId | null => (v === 'vardering' ? 'pris' : FLIKAR.includes(v as FlikId) ? (v as FlikId) : null);
/** Antagandetabellens vy: ankaråren (år 1, 2, 5 och 10 – åren emellan en rak linje) eller alla år. */
type ArLage = 'ankar' | 'alla';
const AR_LAGE = 'noterat-dcf-ar';

// ---------------------------------------------------------------- hjälpare

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T | null;
const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
/** Andel som procent. */
const pct = (x: number | null | undefined, d = 1) => (finns(x) ? `${fmt(x * 100, d)} %` : '–');
/** Andel som procent med tecken. */
const pctT = (x: number | null | undefined, d = 1) => (finns(x) ? `${x > 0.0000001 ? '+' : ''}${fmt(x * 100, d)} %` : '–');
/** Procent (redan i procent). */
const proc = (x: number | null | undefined, d = 1) => (finns(x) ? `${fmt(x, d)} %` : '–');
/** Ett antagande i procent, som det skrevs: högst två decimaler, inga nollor i onödan. */
const talA = (x: number | null | undefined) => {
  if (!finns(x)) return '–';
  const c = Math.round(Math.abs(x) * 100);
  return fmt(x, c % 10 ? 2 : c % 100 ? 1 : 0);
};
const procA = (x: number | null | undefined) => (finns(x) ? `${talA(x)} %` : '–');
/** Procentenheter med tecken. */
const pe = (x: number | null | undefined, d = 1) => (finns(x) ? `${x > 0.00001 ? '+' : ''}${fmt(x, d)} pe` : '–');
const dec = (x: number) => (Math.abs(x) >= 1000 ? 0 : Math.abs(x) >= 100 ? 1 : 2);
const klass = (x: number | null | undefined) => (finns(x) ? (x > 0.0005 ? 'pos' : x < -0.0005 ? 'neg' : '') : '');
/** Miljoner: heltal från 100, annars en decimal. */
const mkr = (v: number | null | undefined) => (finns(v) ? (Math.abs(v) < 0.05 ? '0' : fmt(v, Math.abs(v) >= 100 ? 0 : 1)) : '–');
/** Ett tal ur ett fält: komma eller punkt, mellanslag, minustecken och procenttecken går bra. */
function las(s: string | null | undefined): number {
  const t = String(s ?? '')
    .replace(/[\s  ]/g, '')
    .replace(/[−–]/g, '-')
    .replace('%', '')
    .replace(',', '.');
  return t === '' ? NaN : Number(t);
}
/** Ett tal till ett fält: högst fyra decimaler, komma, inga tusentalsavgränsare. */
const ut = (x: number | null | undefined, d = 4) => (finns(x) ? String(Math.round(x * 10 ** d) / 10 ** d).replace('.', ',').replace('-', '−') : '');
const SVENSKA: Record<string, string> = { å: 'a', ä: 'a', ö: 'o', é: 'e', ü: 'u' };
const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[åäöéü]/g, (c) => SVENSKA[c])
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
const idag = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const MAN = ['jan', 'feb', 'mars', 'apr', 'maj', 'juni', 'juli', 'aug', 'sep', 'okt', 'nov', 'dec'];
const kortTid = (isoTid: string) => {
  const d = new Date(isoTid);
  if (Number.isNaN(d.getTime())) return '';
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return `${Number(p.day)} ${MAN[Number(p.month) - 1]} kl. ${p.hour}.${p.minute}`;
};
const kortDag = (dag: string) => `${Number(dag.slice(8, 10))} ${MAN[Number(dag.slice(5, 7)) - 1]}`;
const kortDatum = (dag: string) => `${kortDag(dag)} ${dag.slice(0, 4)}`;
/** Dagar från a till b (ÅÅÅÅ-MM-DD). */
const dagarMellan = (a: string, b: string) => (Date.parse(`${b.slice(0, 10)}T00:00:00Z`) - Date.parse(`${a.slice(0, 10)}T00:00:00Z`)) / 86400000;

// ---------------------------------------------------------------- lagringen i webbläsaren

const UTKAST = 'noterat-dcf-utkast';
const SPARADE = 'noterat-dcf-sparad';
const FLIK = 'noterat-dcf-flik';
type Utkast = { A: Antaganden; B: BasM; namn?: string; ticker?: string; tid: string };
function lasLager<T>(nyckel: string): Record<string, T> {
  try {
    return JSON.parse(localStorage.getItem(nyckel) ?? '{}') as Record<string, T>;
  } catch {
    return {};
  }
}
function skrivLager<T extends { tid: string }>(nyckel: string, id: string, v: T | null) {
  try {
    const k = lasLager<T>(nyckel);
    if (v) k[id] = v;
    else delete k[id];
    const poster = Object.entries(k)
      .sort((a, b) => String(b[1].tid).localeCompare(String(a[1].tid)))
      .slice(0, 60);
    localStorage.setItem(nyckel, JSON.stringify(Object.fromEntries(poster)));
  } catch {
    /* privat läge eller full lagring – utkastet sparas inte */
  }
}

// ---------------------------------------------------------------- sidan

export function starta() {
  const rot = $('dcf');
  const dataEl = $('dcf-data');
  if (!rot || !dataEl) return;
  const D = JSON.parse(dataEl.textContent ?? '{}') as SidData;
  const form = $<HTMLFormElement>('dcf-form')!;
  const sparaForm = $<HTMLFormElement>('dcf-spara')!;
  const byggd = Date.parse(document.body.dataset.byggd ?? '') || 0;
  const nyckel = D.ny ? 'ny' : D.id;
  const R = D.regler;
  const chocker = [
    { id: 'tillvaxt' as const, namn: 'Omsättningstillväxt', bestamd: 'omsättningstillväxten', not: 'alla år', storlek: R.chocker.tillvaxt },
    { id: 'marginal' as const, namn: 'EBIT-marginal', bestamd: 'EBIT-marginalen', not: 'alla år', storlek: R.chocker.marginal },
    { id: 'wacc' as const, namn: 'WACC', bestamd: 'WACC', not: '', storlek: R.chocker.wacc },
    { id: 'g' as const, namn: 'Evig tillväxt g', bestamd: 'den eviga tillväxten', not: '', storlek: R.chocker.g },
    { id: 'capex' as const, namn: 'Capex', bestamd: 'capex', not: '% av omsättningen', storlek: R.chocker.capex },
    { id: 'rorelsekapital' as const, namn: 'Rörelsekapital', bestamd: 'rörelsekapitalet', not: '% av omsättningen', storlek: R.chocker.rorelsekapital },
    { id: 'skatt' as const, namn: 'Skattesats', bestamd: 'skattesatsen', not: '', storlek: R.chocker.skatt },
  ];

  /** Utfallet, balansräkningen och helårets slut ur Börsdata när utgångsläget är samma helår – för sparade DCF:er och
   *  utkast i äldre former, som saknar dem; ett utkast utan värderingsdag får nettoskuldens dag. */
  const komplettera = (b: BasM): BasM => {
    if (!(D.bas && b.ar === D.bas.ar && b.kalla === 'borsdata')) return b;
    return {
      ...b,
      utfall: b.utfall ?? D.bas.utfall,
      balans: b.balans ?? D.bas.balans,
      roic0: b.roic0 ?? D.bas.roic0,
      slut: b.slut ?? D.bas.slut ?? null,
      dag: dagFor(b, D.senaste, D.helar, D.bas.ar),
      nettoskuld0: b.nettoskuld0 ?? D.bas.nettoskuld0 ?? null,
    };
  };

  // De sparade: sajtens och de jag sparat efter bygget (bara i den här webbläsaren tills sajten byggts om).
  const lokala = lasLager<{ sparad: Sparad; tid: string }>(SPARADE)[nyckel];
  const sparade: Sparad[] = [...D.sparade];
  if (lokala && Date.parse(lokala.tid) > byggd && !sparade.some((s) => s.skriven >= lokala.sparad.skriven))
    sparade.unshift({ ...lokala.sparad, antaganden: normalisera(lokala.sparad.antaganden), lokal: true });
  else if (lokala && Date.parse(lokala.tid) <= byggd) skrivLager(SPARADE, nyckel, null);

  const tomBas = (): BasM => ({
    ar: D.forslagAr,
    omsattning: NaN,
    rorelsekapital: NaN,
    investerat: null,
    nettoskuld: 0,
    aktier: NaN,
    kurs: D.kurs?.kurs ?? NaN,
    fx: 1,
    rapportvaluta: D.kurs?.valuta ?? 'SEK',
    kursvaluta: D.kurs?.valuta ?? 'SEK',
    kalla: 'egen',
    utfall: {},
    balans: null,
    slut: null,
    dag: null,
    nettoskuld0: null,
    ppa0: null,
    brygga: null,
  });
  /** Utgångsläget en sparad DCF räknas med (som src/lib/dcfdata.ts): samma helår som Börsdata ger Börsdatas siffror med
   *  mina justeringar – nettoskulden, aktierna, värderingsdagen, förvärvsavskrivningarna och bryggan – annars den sparade;
   *  dagens kurs när den finns. */
  const basFor = (s: Sparad): BasM => {
    const nu = D.bas && finns(D.bas.kurs) ? { kurs: D.bas.kurs, fx: D.bas.fx, kursvaluta: D.bas.kursvaluta } : {};
    const mina = {
      nettoskuld: s.bas.nettoskuld,
      aktier: s.bas.aktier,
      dag: dagFor(s.bas, D.senaste, D.helar, D.bas?.ar ?? null),
      ppa0: s.bas.ppa0 ?? null,
      ...(s.bas.ppa_hist && Object.keys(s.bas.ppa_hist).length ? { ppa_hist: s.bas.ppa_hist } : {}),
      brygga: s.bas.brygga ?? null,
    };
    if (D.bas && s.bas.kalla === 'borsdata' && s.bas.ar === D.bas.ar) return { ...D.bas, ...mina, ...nu };
    return { ...s.bas, ...mina, slut: s.bas.slut ?? (D.helar?.slut && D.bas?.ar === s.bas.ar ? D.helar.slut : null), roic0: s.bas.roic0 ?? D.bas?.roic0 ?? null, ...nu };
  };

  let A: Antaganden;
  let B: BasM;
  let kalla: Kalla;
  // Det jag jämför med: den sparade DCF:n (eller förslaget) – ändrat mot den blir ett utkast.
  let ref: { A: Antaganden; B: BasM };
  let refKalla: Kalla;
  let namn = D.namn;
  let ticker = D.ticker ?? '';
  const sattTill = (k: Kalla, a: Antaganden, b: BasM) => {
    kalla = k;
    A = normalisera(structuredClone(a));
    B = structuredClone(b);
    if (k.typ !== 'utkast') {
      ref = { A: structuredClone(A), B: structuredClone(B) };
      refKalla = k;
    }
  };
  const arAndrad = () => JSON.stringify(ref) !== JSON.stringify({ A, B });
  /** Efter en ändring: ett utkast (sparat i webbläsaren) när det skiljer sig från det sparade, annars det sparade. */
  const efterAndring = () => {
    if (arAndrad()) {
      const tid = kalla.typ === 'utkast' ? kalla.tid : new Date().toISOString();
      kalla = { typ: 'utkast', tid };
      skrivLager<Utkast>(UTKAST, nyckel, { A, B, namn: D.ny ? namn : undefined, ticker: D.ny ? ticker : undefined, tid: new Date().toISOString() });
    } else {
      kalla = refKalla;
      skrivLager<Utkast>(UTKAST, nyckel, null);
    }
  };
  const sparadNu = sparade[0] ?? null;
  if (sparadNu) sattTill({ typ: 'sparad', sparad: sparadNu }, sparadNu.antaganden, basFor(sparadNu));
  else sattTill({ typ: 'forslag' }, D.forslag, D.bas ?? tomBas());
  if (D.ny) ticker = '';
  const utkast = lasLager<Utkast>(UTKAST)[nyckel];
  if (utkast && (!sparadNu || utkast.tid > sparadNu.skriven)) {
    const ub = komplettera({ ...utkast.B, ...(D.bas && utkast.B.kalla === 'borsdata' && finns(D.bas.kurs) ? { kurs: D.bas.kurs, fx: D.bas.fx } : {}) });
    sattTill({ typ: 'utkast', tid: utkast.tid }, utkast.A, ub);
    if (utkast.namn) namn = utkast.namn;
    if (utkast.ticker) ticker = utkast.ticker;
  }
  // Adressen: ?namn= och ?ticker= förifyller sidan för ett nytt bolag (från /dcf/), och ?scenario=<kalla>:<studiens id>
  // fyller i basfallet ur en djupdykning eller förstudie (knappen DCF med basfallet) – som ett utkast, när sidan ritats.
  const fraga = new URLSearchParams(location.search);
  if (D.ny) {
    const qn = (fraga.get('namn') ?? '').trim();
    const qt = (fraga.get('ticker') ?? '').trim().toUpperCase();
    if (qn) namn = qn;
    if (qt) ticker = qt;
  }
  const scenarioId = (fraga.get('scenario') ?? '').trim();
  /** Scenariot sidan fyllts från – visas i lägesraden tills ändringarna slängs eller DCF:n sparas. */
  let scenarioInfo: Scenario | null = null;
  const tagBortFraga = (...nycklar: string[]) => {
    const q = new URLSearchParams(location.search);
    for (const k of nycklar) q.delete(k);
    const sok = q.toString();
    history.replaceState(null, '', location.pathname + (sok ? `?${sok}` : '') + location.hash);
  };
  if (D.ny && (fraga.has('namn') || fraga.has('ticker'))) tagBortFraga('namn', 'ticker');
  /** Rubriken på sidan för ett nytt bolag: bolagets namn när det finns. */
  const visaNamn = () => {
    if (!D.ny) return;
    const h = document.querySelector<HTMLElement>('main h1, h1');
    if (h) h.textContent = namn.trim() ? `${namn.trim()} – ny DCF` : 'Nytt bolag';
  };
  visaNamn();

  // ------------------------------------------------------------ formuläret

  const falt = (n: string) => form.elements.namedItem(n) as HTMLInputElement | null;
  const arTal = (t: number) => B.ar + t;
  let fxRord = false;
  falt('b_fx')?.addEventListener('input', () => (fxRord = true));
  const radio = (n: string) => [...form.querySelectorAll<HTMLInputElement>(`input[name="${n}"]`)];
  /** Fältet som senast ändrades (för WACC-målet och avkastningskravet, som styr varandra). */
  let sistaFalt = '';
  form.addEventListener('input', (e) => (sistaFalt = (e.target as HTMLInputElement).name ?? ''));

  // Antagandetabellens vy: ankaråren som standard, alla år när DCF:n har egna värden på andra år.
  const tabell = form.querySelector<HTMLTableElement>('table.ant');
  let arLage: ArLage = (() => {
    try {
      return localStorage.getItem(AR_LAGE) === 'alla' ? 'alla' : 'ankar';
    } catch {
      return 'ankar';
    }
  })();
  /** Går antagandena att visa med ankaråren – alla rader tomma eller raka linjer mellan ankaren? */
  const ankarGar = (a: Antaganden = A, b: BasM = B) => {
    const s = serier(a, b);
    return RADER.every((x) => ankarKompatibel(a[x.d], s[x.d][0]));
  };
  function ritaArLage() {
    if (tabell) tabell.dataset.lage = arLage;
    for (const k of form.querySelectorAll<HTMLButtonElement>('[data-ar-lage]')) k.setAttribute('aria-pressed', String(k.dataset.arLage === arLage));
    const not = $('dcf-ar-not');
    if (not)
      not.textContent =
        arLage === 'ankar'
          ? `Åren mellan ankaråren är en rak linje; år ${ANKAR[ANKAR.length - 1] + 1}–${AR} följer år ${EGNA_AR}.`
          : ankarGar()
            ? ''
            : 'DCF:n har egna värden på andra år än ankaråren – visas med alla år.';
  }
  /** Byter vy. Till ankaråren bara om raderna går att visa så – annars frågar sidan om åren emellan får bli raka linjer. */
  function sattArLage(lage: ArLage, fraga = true) {
    if (lage === 'ankar' && !ankarGar()) {
      if (!fraga || !window.confirm('Åren mellan ankaråren (3–4 och 6–9) får värden på en rak linje mellan år 2, 5 och 10 – de egna värdena där skrivs över. Fortsätt?')) {
        arLage = 'alla';
        ritaArLage();
        return;
      }
      const s = serier(A, B);
      for (const x of RADER) A[x.d] = interpolera(A[x.d], s[x.d][0]);
      arLage = 'ankar';
      try {
        localStorage.setItem(AR_LAGE, arLage);
      } catch {
        /* lagringen avstängd */
      }
      if (kalla.typ !== 'utkast') kalla = { typ: 'utkast', tid: new Date().toISOString() };
      uppdatera('kod');
      efterAndring();
      ritaLage();
      return;
    }
    arLage = lage;
    try {
      localStorage.setItem(AR_LAGE, arLage);
    } catch {
      /* lagringen avstängd */
    }
    ritaArLage();
  }
  for (const k of form.querySelectorAll<HTMLButtonElement>('[data-ar-lage]')) k.addEventListener('click', () => sattArLage(k.dataset.arLage as ArLage));
  function skrivForm() {
    const satt = (n: string, v: number | null | undefined, d = 4) => {
      const f = falt(n);
      if (f) {
        f.value = ut(v, d);
        f.removeAttribute('aria-invalid');
      }
    };
    for (const info of RADER) for (let t = 1; t <= EGNA_AR; t++) satt(`${info.d}-${t}`, A[info.d][t - 1]);
    for (const k of ['avkastningskrav', 'laneranta', 'g'] as const) satt(k, A[k]);
    satt('terminal_roic', A.terminal_roic);
    for (const r of radio('terminal')) r.checked = Number(r.value) === A.terminal;
    for (const r of radio('drivare')) r.checked = r.value === A.drivare;
    const mitt = falt('mitt_ar');
    if (mitt) mitt.checked = A.mitt_ar;
    const avdrag = falt('ppa_avdrag');
    if (avdrag) avdrag.checked = A.ppa_avdrag;
    satt('b_ar', B.ar, 0);
    satt('b_omsattning', B.omsattning);
    satt('b_rorelsekapital', B.rorelsekapital);
    satt('b_investerat', B.investerat);
    satt('b_nettoskuld', B.nettoskuld);
    satt('b_aktier', B.aktier);
    satt('b_kurs', B.kurs);
    satt('b_fx', B.fx, 6);
    satt('b_ppa0', B.ppa0 ?? null);
    for (const k of [1, 2]) satt(`b_ppah-${k}`, B.ppa_hist?.[String(B.ar - k)] ?? null);
    for (const x of BRYGGA) satt(`b_${x.k}`, B.brygga?.[x.k] ?? null);
    const dagF = falt('b_dag');
    if (dagF) {
      dagF.value = B.dag ?? '';
      dagF.removeAttribute('aria-invalid');
    }
    const tf = (n: string, v: string) => {
      const f = falt(n);
      if (f) f.value = v;
    };
    tf('b_namn', D.ny ? namn : '');
    tf('b_ticker', ticker);
    tf('b_rapportvaluta', B.rapportvaluta);
    tf('b_kursvaluta', B.kursvaluta);
  }

  /** Formulärets värden till A och B. Fält utanför gränserna markeras och behåller det förra värdet. Returnerar felen. */
  function lasForm(): string[] {
    const fel: string[] = [];
    const tal = (n: string, grans: [number, number] | null, tomt: number | null = NaN): number | null => {
      const f = falt(n);
      if (!f) return null;
      const v = las(f.value);
      const tom = f.value.trim() === '';
      const ok = tom ? tomt !== null && !Number.isNaN(tomt) : finns(v) && (!grans || (v >= grans[0] && v <= grans[1]));
      f.setAttribute('aria-invalid', ok || (tom && tomt === null) ? 'false' : 'true');
      if (!ok && !(tom && tomt === null)) fel.push(f.getAttribute('aria-label') ?? form.querySelector(`label[for="${f.id}"]`)?.textContent?.trim() ?? n);
      return tom ? tomt : ok ? v : NaN;
    };
    const nytt = structuredClone(A);
    // Marginalraden: byts EBIT mot EBITA (eller tvärtom) räknas de ifyllda marginalerna om med förvärvsavskrivningarna
    // samma år, så att EBIT – och värdet – står kvar.
    const valdDrivare = radio('drivare').find((r) => r.checked)?.value === 'ebita' ? 'ebita' : 'ebit';
    if (valdDrivare !== A.drivare) {
      const ppaSerie = serier(A, B).ppa;
      const tecken = valdDrivare === 'ebita' ? 1 : -1;
      for (let t = 1; t <= EGNA_AR; t++) {
        const f = falt(`marginal-${t}`);
        const v = f ? las(f.value) : NaN;
        if (f && f.value.trim() !== '' && finns(v)) f.value = ut(Math.round((v + tecken * ppaSerie[t - 1]) * 100) / 100);
      }
    }
    nytt.drivare = valdDrivare;
    nytt.ppa_avdrag = Boolean(falt('ppa_avdrag')?.checked);
    // Drivarna år 1–10: en tom ruta är som året före.
    for (const info of RADER) {
      const rad = [...A[info.d]];
      for (let t = 1; t <= EGNA_AR; t++) {
        const v = tal(`${info.d}-${t}`, GRANSER[info.d], null);
        if (v === null) rad[t - 1] = null;
        else if (finns(v)) rad[t - 1] = v;
      }
      nytt[info.d] = rad;
    }
    // Ankaråren: åren emellan följer en rak linje mellan ankaren (år 1 utfyllt från utfallet).
    if (arLage === 'ankar') {
      const s = serier(nytt, B);
      for (const info of RADER) {
        nytt[info.d] = interpolera(nytt[info.d], s[info.d][0]);
        // De dolda rutorna får linjens tal, så att vyn Alla år visar samma modell.
        for (let t = 1; t <= EGNA_AR; t++) {
          if (ANKAR.includes(t)) continue;
          const f = falt(`${info.d}-${t}`);
          if (f) f.value = ut(nytt[info.d][t - 1], 2);
        }
      }
    }
    for (const k of ['avkastningskrav', 'laneranta', 'g'] as const) {
      const v = tal(k, GRANSER[k]);
      if (finns(v)) nytt[k] = v;
    }
    const roic = tal('terminal_roic', GRANSER.terminal_roic, null);
    nytt.terminal_roic = finns(roic) ? roic : null;
    const valdMetod = radio('terminal').find((r) => r.checked);
    nytt.terminal = valdMetod?.value === '2' ? 2 : 1;
    nytt.mitt_ar = Boolean(falt('mitt_ar')?.checked);
    if (nytt.g >= nytt.avkastningskrav) {
      falt('g')?.setAttribute('aria-invalid', 'true');
      fel.push('Evig tillväxt g (ska vara under avkastningskravet)');
    }
    A = nytt;

    const nb = structuredClone(B);
    const ar = tal('b_ar', [1990, 2100]);
    if (finns(ar)) nb.ar = Math.round(ar);
    const oms = tal('b_omsattning', [0.000001, 1e9]);
    if (finns(oms)) nb.omsattning = oms;
    const aktier = tal('b_aktier', [0.000001, 1e6]);
    if (finns(aktier)) nb.aktier = aktier;
    const kurs = tal('b_kurs', [0.000001, 1e7]);
    if (finns(kurs)) nb.kurs = kurs;
    const nd = tal('b_nettoskuld', [-1e9, 1e9], 0);
    if (finns(nd)) nb.nettoskuld = nd;
    // Rörelsekapitalet år 0: tomt = samma andel av omsättningen som antagandet år 1.
    const nwc = tal('b_rorelsekapital', [-1e9, 1e9], null);
    const nwcAr1 = serier(A, nb).rorelsekapital[0];
    nb.rorelsekapital = finns(nwc) ? nwc : finns(nb.omsattning) ? (nwcAr1 / 100) * nb.omsattning : NaN;
    const ic = tal('b_investerat', [-1e9, 1e9], null);
    nb.investerat = finns(ic) ? ic : null;
    // Förvärvsavskrivningarna senaste helåret (frivilligt) och bryggan till aktievärdet – tomt är noll.
    const ppa0 = tal('b_ppa0', [0, 1e9], null);
    nb.ppa0 = finns(ppa0) && ppa0 > 0 ? ppa0 : null;
    // Förvärvsavskrivningarna de två åren före (EBITA-historiken); äldre år – efter att DCF:n flyttats fram – står kvar.
    const ppaHistNy: Record<string, number> = { ...(B.ppa_hist ?? {}) };
    for (const k of [1, 2]) {
      const v = tal(`b_ppah-${k}`, [0, 1e9], null);
      const arK = String(nb.ar - k);
      if (v === null || (finns(v) && v <= 0)) delete ppaHistNy[arK];
      else if (finns(v)) ppaHistNy[arK] = v;
    }
    if (Object.keys(ppaHistNy).length) nb.ppa_hist = ppaHistNy;
    else delete nb.ppa_hist;
    const brygga: Brygga = {};
    for (const x of BRYGGA) {
      const v = tal(`b_${x.k}`, x.tecken === 0 ? [-1e9, 1e9] : [0, 1e9], null);
      if (finns(v) && v !== 0) brygga[x.k] = v;
    }
    nb.brygga = Object.keys(brygga).length ? brygga : null;
    // Helårets slut: Börsdatas för samma helår, annars samma dag ett annat år (31 december utan Börsdata).
    nb.slut = D.bas && nb.ar === D.bas.ar ? (D.bas.slut ?? null) : B.slut ? `${nb.ar}${B.slut.slice(4, 10)}` : `${nb.ar}-12-31`;
    if (nb.ar !== B.ar) nb.nettoskuld0 = D.bas && nb.ar === D.bas.ar ? (D.bas.nettoskuld0 ?? null) : null;
    // Värderingsdagen: nettoskuldens balansdag, inom prognosår 1; tom = helårets slut (som Excel-modellen).
    const dagF = falt('b_dag');
    if (dagF) {
      const v = dagF.value.trim();
      const ok = v === '' || (/^\d{4}-\d{2}-\d{2}$/.test(v) && (!nb.slut || (dagarMellan(nb.slut, v) >= 0 && dagarMellan(nb.slut, v) <= 366)));
      dagF.setAttribute('aria-invalid', ok ? 'false' : 'true');
      if (ok) nb.dag = v === '' ? null : v;
      else fel.push(`Värderingsdagen (inom året efter helåret${nb.slut ? `, från ${kortDatum(nb.slut)}` : ''})`);
    }
    if (D.ny) {
      namn = (falt('b_namn')?.value ?? '').trim();
      ticker = (falt('b_ticker')?.value ?? '').trim().toUpperCase();
      const rv = (falt('b_rapportvaluta')?.value ?? '').trim().toUpperCase() || 'SEK';
      const kv = (falt('b_kursvaluta')?.value ?? '').trim().toUpperCase() || rv;
      nb.rapportvaluta = rv;
      nb.kursvaluta = kv;
      const kr = (v: string) => (v === 'SEK' ? 1 : v === 'GBX' ? (D.valutor.GBP ?? NaN) / 100 : (D.valutor[v] ?? NaN));
      // Valutakvoten: räknad ur dagens valutakurser tills jag skrivit en egen.
      const fxRad = rot!.querySelector<HTMLElement>('[data-visa-fx]');
      const fxFalt = falt('b_fx');
      if (rv === kv) {
        nb.fx = 1;
        if (fxRad) fxRad.hidden = true;
        if (fxFalt && !fxRord) fxFalt.value = '1';
      } else {
        const rakna_ = kr(rv) / kr(kv);
        if (fxRad) fxRad.hidden = false;
        if (fxFalt && !fxRord) fxFalt.value = finns(rakna_) ? ut(rakna_, 6) : '';
        const egen = tal('b_fx', [0.000001, 1e6], null);
        nb.fx = finns(egen) ? egen : rakna_;
      }
      nb.kalla = 'egen';
    } else if (D.bas) {
      const lika = (x: number | null, y: number | null) => (x == null && y == null) || (x != null && y != null && Math.abs(x - y) < 1e-6 * Math.max(1, Math.abs(y)));
      nb.kalla = nb.ar === D.bas.ar && lika(nb.omsattning, D.bas.omsattning) && lika(nb.rorelsekapital, D.bas.rorelsekapital) && lika(nb.investerat, D.bas.investerat) ? 'borsdata' : 'egen';
      if (nb.kalla === 'borsdata') {
        nb.roic0 = D.bas.roic0 ?? null;
        nb.utfall = D.bas.utfall;
        nb.balans = D.bas.balans;
      }
    }
    B = nb;
    // WACC-målet: ifyllt räknas avkastningskravet på eget kapital baklänges så att WACC blir målet – med dagens
    // skuldandel, låneränta och skatt år 1. Skrivs kravet självt ändras tömt målet; kravet står alltid i sitt fält.
    const malF = falt('wacc_mal');
    if (malF) {
      if (sistaFalt === 'avkastningskrav' && malF.value.trim() !== '') {
        malF.value = '';
        malF.removeAttribute('aria-invalid');
      }
      const mal = tal('wacc_mal', [1, 30], null);
      if (finns(mal) && !ofullstandig()) {
        const w = waccAv({ ...A, avkastningskrav: 0 }, B);
        // WACC = (1 − D/V) × ke + D/V × rd × (1 − t)  ⇒  ke = (mål − skulddelen) / (1 − D/V).
        const ke = w.dv < 1 ? ((mal - w.wacc * 100) / (1 - w.dv)) : NaN;
        const [lo, hi] = GRANSER.avkastningskrav;
        if (finns(ke) && ke >= lo && ke <= hi) {
          A.avkastningskrav = Math.round(ke * 100) / 100;
          const kf = falt('avkastningskrav');
          if (kf) {
            kf.value = ut(A.avkastningskrav, 2);
            kf.removeAttribute('aria-invalid');
          }
        } else {
          malF.setAttribute('aria-invalid', 'true');
          fel.push(`WACC-målet (ger ett avkastningskrav utanför ${lo}–${hi} %)`);
        }
      }
    }
    return fel;
  }

  // ------------------------------------------------------------ räkningen

  let senaste: { r: Resultat; o: Omvand | null; fel: string[] } | null = null;
  const vk = () => B.kursvaluta;
  const rv = () => B.rapportvaluta;
  const vardeText = (x: number) => `${fmt(x, dec(x))} ${vk()}`;
  const vardeTextMed = (x: number, valuta: string) => `${fmt(x, dec(x))} ${esc(valuta)}`;
  /** Börsdatas utfallsår fram till utgångsläget. */
  const histRader = () => D.rader.filter((x) => x.ar <= B.ar);
  const historik = () => D.historik.filter((x) => x.ar <= B.ar);
  const ofullstandig = () => !finns(B.omsattning) || !finns(B.aktier) || !finns(B.kurs) || !finns(B.fx) || !finns(B.rorelsekapital);

  function berakna(fel: string[]) {
    if (ofullstandig()) {
      senaste = null;
      return;
    }
    const r = rakna(A, B);
    const o = r.giltig ? omvand(A, B) : null;
    senaste = { r, o, fel };
  }

  // ------------------------------------------------------------ antagandetabellen

  /** Förvärvsavskrivningarna senaste helåret i procent av omsättningen (0 utan dem). */
  const ppa0Andel = () => (finns(B.ppa0) && B.omsattning > 0 ? (B.ppa0 / B.omsattning) * 100 : 0);
  const margNamn = () => (A.drivare === 'ebita' ? 'EBITA' : 'EBIT');
  /** Förvärvsavskrivningarna för sig: EBITA som drivare, PPA i prognosen eller ett utfall senaste helåret. */
  const medPpa = (s: Record<Drivare, number[]> = senaste?.r.serier ?? serier(A, B)) =>
    A.drivare === 'ebita' || s.ppa.some((x) => x > 0) || ppa0Andel() > 0 || Object.values(B.ppa_hist ?? {}).some((x) => x > 0);
  /** Förvärvsavskrivningarna utfallsåren (procent av omsättningen): beloppen under Utgångsläget, ett år utan belopp som
   *  närmaste år med ett, och utan några belopp prognosens år 1. */
  const ppaHist = (s: Record<Drivare, number[]> = senaste?.r.serier ?? serier(A, B)) => ppaUtfallsar(B, historik(), s.ppa[0]);
  /** EBITA-marginalen år för år (procent) – marginalraden, eller EBIT plus PPA. */
  const ebitaSerie = (s: Record<Drivare, number[]>) => (A.drivare === 'ebita' ? s.marginal : s.marginal.map((m, i) => m + s.ppa[i]));
  const ebitSerie = (s: Record<Drivare, number[]>) => (A.drivare === 'ebita' ? s.marginal.map((m, i) => m - s.ppa[i]) : s.marginal);

  function ritaTabell() {
    const s = senaste?.r.serier ?? serier(A, B);
    const pr = senaste?.r.ar ?? null;
    const h = historik();
    const hAr = (k: number) => B.ar - (HIST_AR - 1) + k;
    const ppa = medPpa(s);
    // Historiken: EBIT ur Börsdata, EBITA = EBIT + förvärvsavskrivningarna samma år – marginalraden visar drivarens
    // mått och raden under det andra; de vanliga avskrivningarna är avskrivningarna minus förvärvsavskrivningarna.
    const pph = ppaHist(s);
    const ppaAr = (ar: number) => pph.get(ar)?.andel ?? 0;
    const hEbita = h.map((x) => ({ ...x, marginal: finns(x.marginal) ? x.marginal + ppaAr(x.ar) : x.marginal }));
    const hMarginal = A.drivare === 'ebita' ? hEbita : h;
    const hAndra = A.drivare === 'ebita' ? h : hEbita;
    const hPpa = h.map((x) => ({ ...x, ppa: pph.get(x.ar)?.ifylld ? ppaAr(x.ar) : null }));
    for (const el of form.querySelectorAll<HTMLElement>('[data-ar]')) el.firstChild!.textContent = String(arTal(Number(el.dataset.ar)));
    for (const el of form.querySelectorAll<HTMLElement>('[data-har]')) el.firstChild!.textContent = String(hAr(Number(el.dataset.har)));
    const efter = form.querySelector<HTMLElement>('[data-efter-ar]');
    if (efter) efter.firstChild!.textContent = `${arTal(EGNA_AR + 1)}–${String(arTal(AR)).slice(2)}`;
    const radAv = (d: string) => form.querySelector<HTMLTableRowElement>(`tr[data-d="${d}"]`);
    // Marginalraden heter efter drivaren.
    const mRad = radAv('marginal');
    const mNamn = mRad?.querySelector<HTMLElement>('.namn');
    if (mNamn) mNamn.textContent = `${margNamn()}-marginal`;
    for (let t = 1; t <= EGNA_AR; t++) falt(`marginal-${t}`)?.setAttribute('aria-label', `${margNamn()}-marginal år ${t}, procent`);
    for (const info of RADER) {
      const tr = radAv(info.d);
      if (!tr) continue;
      const v = s[info.d];
      for (let t = 1; t <= EGNA_AR; t++) {
        const f = falt(`${info.d}-${t}`);
        if (f) f.placeholder = f.value.trim() === '' ? talA(v[t - 1]) : '';
      }
      const hh = info.d === 'marginal' ? hMarginal : info.d === 'ppa' ? hPpa : h;
      for (const td of tr.querySelectorAll<HTMLElement>('[data-h]')) {
        const ar = hAr(Number(td.dataset.h));
        // PPA: beloppen under Utgångsläget; ett år utan belopp som närmaste år med ett (grått).
        if (info.d === 'ppa') {
          const p = pph.get(ar);
          td.textContent = ppa && p && (p.ifylld || p.andel > 0) ? fmt(p.andel, 1) : '–';
          td.classList.toggle('uppskattad', Boolean(ppa && p && !p.ifylld && p.andel > 0));
          td.title = p && !p.ifylld && p.andel > 0 ? 'Uppskattat – som närmaste år med förvärvsavskrivningarna under Utgångsläget' : '';
          continue;
        }
        const hv = info.hist ? hh.find((x) => x.ar === ar)?.[info.hist] : null;
        td.textContent = finns(hv) ? fmt(hv as number, 1) : '–';
      }
      const tom = tr.querySelector<HTMLElement>('[data-gor="tom-rad"]');
      if (tom) tom.hidden = A[info.d].slice(1).every((x) => x == null);
      const efterTd = tr.querySelector<HTMLElement>('[data-efter]');
      if (efterTd) efterTd.textContent = info.d === 'tillvaxt' ? `→ ${talA(A.g)}` : info.d === 'forvarv' && v[EGNA_AR - 1] > 0 ? '→ 0' : talA(v[EGNA_AR - 1]);
      const sum = tr.querySelector<HTMLElement>('[data-sum]');
      if (sum) sum.innerHTML = info.hist ? histSumma(info.hist, v.slice(0, EGNA_AR), 0, 1, hh) : '<span class="svag">–</span>';
    }
    // De härledda raderna: avskrivningarna (EBITDA − EBIT, med PPA för sig EBITDA − EBITA), ROIC och återinvesteringen.
    const ebita = ebitaSerie(s);
    const avskr = s.ebitda.map((x, i) => x - (ppa ? ebita[i] : s.marginal[i]));
    // Den andra marginalen: EBITA när marginalraden är EBIT, och tvärtom.
    const andra = A.drivare === 'ebita' ? ebitSerie(s) : ebita;
    const hAvskr = ppa ? h.map((x) => ({ ...x, avskrivningar: finns(x.avskrivningar) ? x.avskrivningar - ppaAr(x.ar) : x.avskrivningar })) : h;
    const harledda: Record<HarleddId, { prognos: (t: number) => number; hist: keyof HistAr; hh: HistAr[]; efter: string; d: number }> = {
      andramarginal: { prognos: (t) => andra[t - 1], hist: 'marginal', hh: hAndra, efter: finns(andra[EGNA_AR - 1]) ? fmt(andra[EGNA_AR - 1], 1) : '–', d: 1 },
      avskrivningar: { prognos: (t) => avskr[t - 1], hist: 'avskrivningar', hh: hAvskr, efter: talA(avskr[EGNA_AR - 1]), d: 2 },
      roic: { prognos: (t) => (pr ? pr[t - 1].roic * 100 : NaN), hist: 'roic', hh: h, efter: pr && finns(pr[AR - 1].roic) ? fmt(pr[AR - 1].roic * 100, 1) : '–', d: 1 },
      aterinvestering: {
        prognos: (t) => (pr ? pr[t - 1].aterinvestering * 100 : NaN),
        hist: 'aterinvestering',
        hh: h,
        efter: pr && finns(pr[AR - 1].aterinvestering) ? fmt(pr[AR - 1].aterinvestering * 100, 0) : '–',
        d: 0,
      },
    };
    const andraRad = form.querySelector<HTMLElement>('tr[data-harledd="andramarginal"] .namn');
    if (andraRad) andraRad.textContent = A.drivare === 'ebita' ? 'EBIT-marginal' : 'EBITA-marginal';
    const enhetAvskr = form.querySelector<HTMLElement>('[data-enhet="avskrivningar"]');
    if (enhetAvskr) enhetAvskr.textContent = ppa ? 'exkl. PPA · EBITDA − EBITA' : 'EBITDA − EBIT';
    for (const [id, x] of Object.entries(harledda) as [HarleddId, (typeof harledda)[HarleddId]][]) {
      const tr = form.querySelector<HTMLTableRowElement>(`tr[data-harledd="${id}"]`);
      if (!tr) continue;
      const v = Array.from({ length: EGNA_AR }, (_, i) => x.prognos(i + 1));
      for (const td of tr.querySelectorAll<HTMLElement>('[data-t]')) {
        const y = v[Number(td.dataset.t) - 1];
        td.textContent = finns(y) ? (x.d === 2 ? talA(y) : fmt(y, x.d)) : '–';
      }
      for (const td of tr.querySelectorAll<HTMLElement>('[data-h]')) {
        const hv = x.hh.find((y) => y.ar === hAr(Number(td.dataset.h)))?.[x.hist];
        td.textContent = finns(hv) ? fmt(hv as number, x.d === 0 ? 0 : 1) : '–';
      }
      const efterTd = tr.querySelector<HTMLElement>('[data-efter]');
      if (efterTd) efterTd.textContent = x.efter;
      const sum = tr.querySelector<HTMLElement>('[data-sum]');
      if (sum) {
        // Återinvesteringen ett enskilt år kan vara vad som helst (ett förvärvsår, ett svagt år) – historiken är de åtta
        // åren sammantagna: NOPAT minus det fria kassaflödet mot NOPAT.
        const agg = id === 'aterinvestering' ? aterinvesteringHist() : null;
        sum.innerHTML =
          id === 'aterinvestering'
            ? agg
              ? `<span class="med">${fmt(agg.v, 0)}</span><span class="spann">${agg.antal} år sammantaget</span>`
              : '<span class="svag">–</span>'
            : histSumma(x.hist, v, 0, x.d === 0 ? 0 : 1, x.hh);
      }
    }
    // En stängd grupp med egna värden säger det i rubriken.
    for (const g of GRUPPER) {
      const not = form.querySelector<HTMLElement>(`[data-grupp-andrad="${g.id}"]`);
      if (!not) continue;
      const andrade = RADER.filter((x) => x.grupp === g.id && A[x.d].some((v) => v != null && (g.id !== 'ovrigt' || v !== 0)));
      not.textContent = andrade.length ? `egna värden: ${andrade.map((x) => x.namn.toLowerCase()).join(', ')}` : '';
    }
  }

  /** Historiken bredvid ett antagande: median och spann de senaste åtta åren (med plus lagt på, t.ex. PPA mot EBITA),
   *  och en flagga när snittet år 1–10 ligger utanför (som kolumnerna Z–AD i Excel-modellen). */
  function histSumma(falt: keyof HistAr, prognos: number[], plus = 0, d = 1, hh: HistAr[] = historik()): string {
    const sp0 = spann(hh, falt, 8);
    if (!sp0) return '<span class="svag">–</span>';
    const sp = { ...sp0, min: sp0.min + plus, median: sp0.median + plus, max: sp0.max + plus };
    const snitt = prognos.reduce((a, b) => a + b, 0) / prognos.length;
    const flagga = sp.antal >= 3 && snitt > sp.max + 0.05 ? '<span class="flagga" title="Snittet år 1–10 över historikens högsta">över</span>' : sp.antal >= 3 && snitt < sp.min - 0.05 ? '<span class="flagga" title="Snittet år 1–10 under historikens lägsta">under</span>' : '';
    return `<span class="med">${fmt(sp.median, d)}</span>${flagga}<span class="spann">${fmt(sp.min, d)} – ${fmt(sp.max, d)}</span>`;
  }

  // ------------------------------------------------------------ resultatraden och läget

  /** Formuläret och flikarna under resultatraden: radens höjd som CSS-variabel. */
  const radHojd = () => {
    const el = $('dcf-resultat');
    if (el) rot!.style.setProperty('--rad', `${Math.ceil(el.getBoundingClientRect().height)}px`);
  };

  /** Rutorna med resultatet – i raden som står kvar på smal skärm och överst i högerspalten på bred. */
  function resultatHtml(): { html: string; ok: boolean } {
    if (!senaste) return { ok: false, html: `<p class="fel">${esc(D.ny ? 'Fyll i utgångsläget: omsättning, antal aktier och kurs (och valutorna).' : 'Utgångsläget saknar omsättning, antal aktier eller kurs.')}</p>` };
    const { r, o, fel } = senaste;
    if (!r.giltig) return { ok: false, html: `<p class="fel">${esc(r.fel ?? 'Modellen går inte att räkna.')}</p>` };
    const irr = o?.wacc?.ke;
    return {
      ok: true,
      html: `
      <div class="ruta ruta--stor"><span class="etikett">Värde per aktie</span><span class="tal">${vardeText(r.vardeKurs)}</span><span class="under">${B.dag ? `per ${esc(kortDatum(B.dag))} · ` : ''}kurs ${fmt(B.kurs, dec(B.kurs))}${D.kurs && B.kurs === D.kurs.kurs ? ` (${esc(kortDag(D.kurs.datum))})` : ''}</span></div>
      <div class="ruta"><span class="etikett">Upp-/nedsida</span><span class="tal ${klass(r.uppsida)}">${pctT(r.uppsida)}</span><span class="under">mot kursen</span></div>
      <div class="ruta"><span class="etikett">Implicit avkastning</span><span class="tal">${finns(irr) ? proc(irr) : '–'}</span><span class="under">per år vid dagens kurs · krav ${procA(A.avkastningskrav)}</span></div>
      <div class="ruta ruta--valfri"><span class="etikett">WACC</span><span class="tal">${pct(r.wacc)}</span><span class="under">D/V ${pct(r.dv, 0)}</span></div>
      <div class="ruta ruta--valfri"><span class="etikett">Terminalvärdet</span><span class="tal">${pct(r.tvAndel, 0)}</span><span class="under">av EV</span></div>
      ${fel.length ? `<p class="fel">Rätta: ${esc(fel.join(', '))}</p>` : ''}`,
    };
  }

  function ritaResultat() {
    const el = $('dcf-resultat')!;
    requestAnimationFrame(radHojd);
    const { html } = resultatHtml();
    el.innerHTML = `${html}<button type="button" class="radknapp till-spara" data-gor="spara-oppna">Spara →</button>`;
  }

  // ------------------------------------------------------------ högerspalten

  /** Högerspalten (bred skärm) – och under formuläret på smal: resultatet, värdet i delar, de största drivarna och
   *  kontrollerna, allt omritat vid varje ändring så att orsak och verkan står på samma skärm. */
  function ritaHoger() {
    const huvud = $('dcf-hoger-huvud');
    const delar = $('dcf-hoger-delar');
    const torn = $('dcf-hoger-tornado');
    const kontroll = $('dcf-kontroll');
    if (!huvud || !delar || !torn || !kontroll) return;
    const res = resultatHtml();
    huvud.innerHTML = res.html;
    if (!res.ok || !senaste?.r.giltig) {
      delar.innerHTML = '';
      torn.innerHTML = '';
      kontroll.innerHTML = '';
      const rim = $('dcf-rimlighet');
      if (rim) rim.innerHTML = '';
      return;
    }
    const r = senaste.r;
    // Värdet i delar som en stapel: nuvärdena år 1–5 och 6–15 och terminalvärdet, i procent av EV.
    const p15 = r.ar.slice(0, 5).reduce((s, x) => s + x.pv, 0);
    const p615 = r.ar.slice(5).reduce((s, x) => s + x.pv, 0);
    const bitar = [
      { kls: 'p15', namn: 'År 1–5', v: p15 },
      { kls: 'p615', namn: 'År 6–15', v: p615 },
      { kls: 'tv', namn: 'Terminalvärdet', v: r.pvTerminal },
    ];
    const andel = (v: number) => (r.ev !== 0 ? v / r.ev : NaN);
    const positiva = bitar.every((d) => d.v >= 0) && r.ev > 0;
    delar.innerHTML = `<h3 class="hoger-rubrik">Värdet i delar <span class="svag">av EV</span></h3>${
      positiva ? `<div class="brygga" role="img" aria-label="${esc(bitar.map((d) => `${d.namn} ${pct(andel(d.v), 0)}`).join(', '))} av EV">${bitar.map((d) => `<span class="${d.kls}" style="width:${(andel(d.v) * 100).toFixed(2)}%"></span>`).join('')}</div>` : ''
    }<p class="forklaring">${bitar.map((d) => `<span><span class="nyckel nyckel--${d.kls}"></span>${d.namn} ${pct(andel(d.v), 0)}</span>`).join('')}</p>
      <p class="hoger-not">EV ${mkr(r.ev)} − nettoskuld ${mkr(B.nettoskuld)}${r.brygga !== 0 ? ` ${r.brygga > 0 ? '+' : '−'} ${mkr(Math.abs(r.brygga))} (bryggan)` : ''} = ${mkr(r.eget)} miljoner ${esc(rv())} · <a href="#delar" data-flik-lank="delar">hela bryggan</a></p>`;
    // De fyra största drivarna ur tornadon.
    const marg = (c: (typeof chocker)[number]) => (c.id === 'marginal' ? { ...c, namn: `${margNamn()}-marginal` } : c);
    const rader = tornado(A, B, chocker)
      .filter((x) => finns(x.lag) && finns(x.hog))
      .slice(0, 4)
      .map((x) => ({ ...x, info: marg(chocker.find((c) => c.id === x.id)!) }));
    if (rader.length) {
      const bas = r.vardeKurs;
      const alla = [...rader.flatMap((x) => [x.lag, x.hog]), bas, B.kurs];
      let lo = Math.min(...alla);
      let hi = Math.max(...alla);
      const pad = (hi - lo) * 0.06 || Math.abs(bas) * 0.1 || 1;
      lo -= pad;
      hi += pad;
      const x = (v: number) => ((v - lo) / (hi - lo)) * 100;
      const segment = (fran_: number, till: number, kls: string) => {
        const a = Math.min(x(fran_), x(till));
        const b = Math.max(x(fran_), x(till));
        return `<span class="stapel ${kls}" style="left:${a.toFixed(2)}%;width:${Math.max(b - a, 0.4).toFixed(2)}%"></span>`;
      };
      torn.innerHTML = `<h3 class="hoger-rubrik">Vad driver värdet <span class="svag">±chock, ${esc(vk())} per aktie</span></h3>
        <ul class="tornado tornado--liten">${rader
          .map(
            (t) => `<li><span class="namn">${esc(t.info.namn)} <span class="svag">±${fmt(t.storlek, t.storlek % 1 ? 1 : 0)} pe</span><small>${fmt(Math.min(t.lag, t.hog), dec(t.lag))} – ${fmt(Math.max(t.lag, t.hog), dec(t.hog))}</small></span>
            <span class="spar" role="img" aria-label="${esc(`${t.info.namn}: ${fmt(t.lag, dec(t.lag))} till ${fmt(t.hog, dec(t.hog))} ${vk()}`)}">${segment(bas, t.lag, 'stapel--lag')}${segment(bas, t.hog, 'stapel--hog')}${
              finns(B.kurs) && B.kurs >= lo && B.kurs <= hi ? `<span class="linje linje--kurs" style="left:${x(B.kurs).toFixed(2)}%"></span>` : ''
            }<span class="linje" style="left:${x(bas).toFixed(2)}%"></span></span></li>`,
          )
          .join('')}</ul>
        <p class="hoger-not"><span class="nyckel nyckel--bas"></span> värdet · <span class="nyckel nyckel--kurs"></span> kursen · <a href="#pris" data-flik-lank="pris">alla drivare</a></p>`;
    } else torn.innerHTML = '';
    kontroll.innerHTML = `<h3 class="hoger-rubrik">Kontroller</h3><ul class="kontroll-lista">${kontroller(r)
      .map((k) => `<li class="kontroll kontroll--${k.lage}"><span class="kontroll-tecken" aria-hidden="true">${k.lage === 'ok' ? '✓' : k.lage === 'overvag' ? '?' : '!'}</span><span>${k.text}</span></li>`)
      .join('')}</ul>`;
    ritaRimlighet(r);
  }

  /** De korta kontrollerna i högerspalten – ja/nej-frågorna, med hela resonemanget under Alla kontroller. */
  function kontroller(r: Resultat): { lage: 'ok' | 'overvag' | 'andra'; text: string }[] {
    const ut: { lage: 'ok' | 'overvag' | 'andra'; text: string }[] = [];
    const sista = r.ar[AR - 1];
    const s = r.serier;
    const h = historik();
    if (finns(sista.roic)) ut.push({ lage: sista.roic > r.wacc ? 'ok' : 'andra', text: `ROIC år 15 <strong>${pct(sista.roic)}</strong> mot WACC ${pct(r.wacc)} – ${sista.roic > r.wacc ? 'tillväxten skapar värde' : 'tillväxten förstör värde'}` });
    ut.push({ lage: r.tvAndel > 0.75 ? 'andra' : r.tvAndel > 0.6 ? 'overvag' : 'ok', text: `Terminalvärdet <strong>${pct(r.tvAndel, 0)}</strong> av EV${r.tvAndel > 0.75 ? ' – det mesta ligger efter år 15' : ''}` });
    const evebit = spann(h, 'evebit', 12);
    if (finns(r.evEbit15))
      ut.push({
        lage: evebit && r.evEbit15 > evebit.median * 1.25 ? 'overvag' : 'ok',
        text: `EV/EBIT <strong>${fmt(r.evEbit15, 1)}</strong> i terminalen${evebit ? ` mot bolagets median ${fmt(evebit.median, 1)}` : ''}`,
      });
    if (A.terminal === 2 && finns(r.fcffNopat15)) {
      const hopp = sista.fcff > 0 ? r.terminalFcff / sista.fcff - 1 : NaN;
      if (finns(hopp)) ut.push({ lage: Math.abs(hopp) > 0.15 ? 'overvag' : 'ok', text: `Kassaflödet efter år 15 ${pctT(hopp, 0)} mot år 15${Math.abs(hopp) > 0.15 ? ' – år 15 är inget jämviktsår' : ''}` });
    }
    // Antagandena mot historiken: snittet år 1–10 mot de senaste åtta åren.
    const utanfor: string[] = [];
    const jamfor = (namnet: string, falt: keyof HistAr, varden: number[]) => {
      const sp = spann(h, falt, 8);
      if (!sp || sp.antal < 3) return;
      const snitt = varden.slice(0, EGNA_AR).reduce((a, b) => a + b, 0) / EGNA_AR;
      if (snitt > sp.max + 0.05) utanfor.push(`${namnet} över`);
      else if (snitt < sp.min - 0.05) utanfor.push(`${namnet} under`);
    };
    if (h.length >= 3) {
      jamfor('tillväxten', 'tillvaxt', s.tillvaxt);
      jamfor('EBIT-marginalen', 'marginal', ebitSerie(s));
      jamfor('EBITDA-marginalen', 'ebitda', s.ebitda);
      jamfor('rörelsekapitalet', 'rorelsekapital', s.rorelsekapital);
      jamfor('skatten', 'skatt', s.skatt);
      ut.push(utanfor.length ? { lage: 'overvag', text: `Utanför historiken: ${esc(utanfor.join(', '))} de senaste åtta årens spann` } : { lage: 'ok', text: 'Tillväxt, marginaler, rörelsekapital och skatt inom historikens spann' });
    }
    const ebita = ebitaSerie(s);
    const ppa = medPpa(s);
    const avskr10 = s.ebitda[EGNA_AR - 1] - (ppa ? ebita[EGNA_AR - 1] : s.marginal[EGNA_AR - 1]);
    if (s.tillvaxt[EGNA_AR - 1] > 0 && s.capex[EGNA_AR - 1] + s.leasing[EGNA_AR - 1] < avskr10 - 0.05)
      ut.push({ lage: 'andra', text: `Capex år 10 ${procA(s.capex[EGNA_AR - 1])} under avskrivningarna ${procA(avskr10)} trots tillväxt` });
    // Claudes granskning: läget i ett ord.
    const g = claude?.senaste();
    if (claude) {
      if (!g) ut.push({ lage: 'overvag', text: 'Inte granskad av Claude – knappen Granska med Claude ovanför antagandena' });
      else {
        const n = (b: string) => g.punkter.filter((p) => p.bedomning === b && p.id !== 'data').length;
        const inakt = claude.inaktuell();
        const text = [n('andra') ? `${n('andra')} att ändra` : '', n('overvag') ? `${n('overvag')} att överväga` : ''].filter(Boolean).join(', ') || 'antagandena rimliga';
        ut.push({ lage: n('andra') ? 'andra' : n('overvag') || inakt ? 'overvag' : 'ok', text: `Claude ${esc(kortTid(g.skriven))}: ${text}${inakt ? ' – antagandena har ändrats sedan dess' : ''}` });
      }
    }
    return ut;
  }

  function ritaInfo() {
    for (const el of rot!.querySelectorAll<HTMLElement>('[data-valuta]')) el.textContent = el.dataset.valuta === 'rv' ? `miljoner ${B.rapportvaluta}` : B.kursvaluta;
    const metod2 = form.querySelector<HTMLElement>('[data-visa-metod="2"]');
    if (metod2) metod2.hidden = A.terminal !== 2;
    const info = (n: string, html: string) => {
      const el = form.querySelector<HTMLElement>(`[data-info="${n}"]`);
      if (el) el.innerHTML = html;
    };
    const r = senaste?.r;
    info('wacc', r?.giltig ? `WACC ${pct(r.wacc)} (D/V ${pct(r.dv, 0)})` : '');
    const roicFalt = falt('terminal_roic');
    if (roicFalt && r?.giltig) roicFalt.placeholder = ut(rakna({ ...A, terminal_roic: null }, B).terminalRoic * 100, 1);
    // Bryggan: nettoskulden och aktierna per senaste rapporten och per helåret, och värderingsdagen.
    const samma = Boolean(D.bas && B.ar === D.bas.ar);
    const nyRapport = Boolean(samma && D.senaste?.slut && finns(D.senaste.nd) && (!B.slut || D.senaste.slut > B.slut));
    const tva = (sen: number | null | undefined, hel: number | null | undefined, d: number) =>
      [nyRapport && finns(sen) ? `senaste rapporten (${esc(D.senaste!.period)}): ${fmt(sen, d)}` : '', samma && finns(hel) ? `helåret ${B.ar}: ${fmt(hel, d)}` : ''].filter(Boolean).join(' · ');
    info('senaste-nd', tva(D.senaste?.nd, D.helar?.nd, 0));
    info('senaste-aktier', tva(D.senaste?.aktier, D.helar?.aktier, 2));
    const stub = r ? r.stub : 0;
    info(
      'dag',
      !B.dag || stub <= 0
        ? `tom eller ${B.slut ? esc(kortDatum(B.slut)) : 'helårets slut'}: hela år ${arTal(1)} räknas, som Excel-modellen`
        : `år ${arTal(1)} räknas till ${pct(1 - stub, 0)} – resten av året – och kassaflödena diskonteras från dagen`,
    );
    info('fin', B.balans && finns(B.balans.fin) && B.kalla === 'borsdata' ? `Börsdata: finansiella anläggningstillgångar ${mkr(B.balans.fin)} (helåret ${B.ar})` : '');
    for (const knapp of rot!.querySelectorAll<HTMLElement>('[data-gor="senaste"]')) {
      knapp.hidden = !nyRapport;
      knapp.textContent = D.senaste ? `Per senaste rapporten (${D.senaste.period}${D.senaste.slut ? `, ${kortDatum(D.senaste.slut)}` : ''})` : 'Per senaste rapporten';
    }
    for (const knapp of rot!.querySelectorAll<HTMLElement>('[data-gor="helar"]')) {
      knapp.hidden = !(samma && D.helar && D.helar.nd != null);
      knapp.textContent = `Per helåret ${B.ar} – som Excel-modellen`;
    }
    info('kurs', D.kurs ? `stängning ${esc(kortDag(D.kurs.datum))}: ${fmt(D.kurs.kurs, dec(D.kurs.kurs))}` : '');
    for (const el of form.querySelectorAll<HTMLElement>('[data-ppa-ar]')) {
      const arK = B.ar - Number(el.dataset.ppaAr);
      el.textContent = String(arK);
      el.nextElementSibling?.setAttribute('aria-label', `Förvärvsavskrivningar ${arK}, miljoner`);
    }
    info(
      'ppa0',
      `ur årsredovisningen – Börsdata skiljer inte ut dem; ger EBITA-historiken${ppa0Andel() > 0 ? `, och år 1 på raden PPA fylls från ${B.ar} (${proc(ppa0Andel(), 2)} av omsättningen)` : ''}`,
    );
    // Valet av marginalrad och avdragsrätten för PPA: rutan syns när förvärvsavskrivningarna gör skillnad.
    for (const el of form.querySelectorAll<HTMLElement>('[data-visa-ppa]')) el.hidden = !medPpa();
    const roicH = spann(historik(), 'roic', 5);
    info('roic', [A.terminal_roic == null && r?.giltig ? 'tomt = modellens ROIC år 15' : '', roicH ? `median fem år ${proc(roicH.median)}` : '', r?.giltig && finns(r.ar[AR - 1].roic) ? `modellens år 15 ${pct(r.ar[AR - 1].roic)}` : ''].filter(Boolean).join(' · '));
    const rubrik = $('dcf-utgang-rubrik');
    if (rubrik)
      rubrik.textContent = `${B.kalla === 'borsdata' ? 'Börsdata' : 'egna siffror'}, helåret ${B.ar}${
        finns(B.omsattning) ? ` · omsättning ${fmt(B.omsattning, B.omsattning >= 100 ? 0 : 1)} miljoner ${B.rapportvaluta}` : ''
      }${finns(B.ppa0) && B.ppa0 > 0 ? ` · PPA ${mkr(B.ppa0)}` : ''}`;
    // De hopfällda korten säger det viktigaste i rubriken.
    const kapital = $('dcf-kapital-rad');
    if (kapital)
      kapital.textContent = [
        r?.giltig ? `WACC ${pct(r.wacc)}` : '',
        `krav ${procA(A.avkastningskrav)}`,
        r?.giltig && r.dv > 0 ? `D/V ${pct(r.dv, 0)}` : '',
        `g ${procA(A.g)}`,
        A.terminal === 2 ? 'NOPAT × (1 − g/ROIC)' : 'FCFF × (1 + g)',
      ]
        .filter(Boolean)
        .join(' · ');
    const bryggRad = $('dcf-brygga-rad');
    if (bryggRad) {
      const poster = BRYGGA.filter((x) => finns(B.brygga?.[x.k]) && B.brygga![x.k] !== 0);
      bryggRad.textContent = [
        finns(B.nettoskuld) ? `${B.nettoskuld >= 0 ? 'nettoskuld' : 'nettokassa'} ${mkr(Math.abs(B.nettoskuld))}${B.dag ? ` per ${kortDatum(B.dag)}` : ''}` : '',
        finns(B.aktier) ? `${fmt(B.aktier, B.aktier >= 100 ? 1 : 2)} miljoner aktier` : '',
        poster.length ? `${poster.length === 1 ? poster[0].namn.toLowerCase() : `${poster.length} poster`} till aktievärdet` : '',
      ]
        .filter(Boolean)
        .join(' · ');
    }
  }

  function ritaLage() {
    const el = $('dcf-lage')!;
    const andrad = arAndrad();
    const delar: string[] = [];
    const sparadSenast = sparade[0] ?? null;
    if (kalla.typ === 'utkast' && scenarioInfo) {
      const s = scenarioInfo;
      delar.push(
        `<span class="lage-tagg">Basfallet ur ${s.kalla === 'djupdykning' ? 'djupdykningen' : 'förstudien'}</span><span class="lage-not">– <a href="${esc(s.sida)}">${esc(s.namn)} ${esc(kortDatum(s.datum))}</a>, Claudes förslag${
          s.ur === 'tabell' ? ' (ur tabellen i texten)' : ''
        } – ett utkast tills du sparar</span><button type="button" class="litenknapp" data-gor="slang">Släng</button>`,
      );
    } else if (kalla.typ === 'utkast') {
      delar.push(`<span class="lage-tagg">Osparade ändringar</span><span class="lage-not">från ${esc(kortTid(kalla.tid))}</span><button type="button" class="litenknapp" data-gor="slang">Släng ändringarna</button>`);
    } else if (kalla.typ === 'sparad') {
      const s = kalla.sparad;
      // En DCF sparad före värderingsdagen (1 november 2026) räknas nu per nettoskuldens balansdag.
      const nuDag = s.bas.dag === undefined && B.dag && B.slut && B.dag > B.slut ? `; räknas nu per ${kortDatum(B.dag)}, nettoskuldens balansdag` : '';
      delar.push(
        `<span class="lage-tagg">Sparad DCF ${esc(s.datumText)}</span><span class="lage-not">– ${vardeTextMed(s.resultat.varde, s.bas.kursvaluta)} per aktie när den sparades${esc(nuDag)}${s.lokal ? ', syns i listorna när sajten byggts om' : ''}</span>${
          andrad ? '<button type="button" class="litenknapp" data-gor="aterstall">Återställ</button>' : ''
        }`,
      );
    } else {
      delar.push(`<span class="lage-tagg">${D.ny ? 'Nytt bolag' : 'Förslag ur historiken'}</span><span class="lage-not">– ${D.ny ? 'fyll i utgångsläget och antagandena' : 'ingen sparad DCF än; ändra antagandena och spara'}</span>`);
    }
    if (!D.ny && D.bas && (kalla.typ !== 'forslag' || andrad)) delar.push('<button type="button" class="litenknapp" data-gor="forslag">Förslag ur historiken</button>');
    if (sparadSenast && D.bas && sparadSenast.bas.ar < D.bas.ar && B.ar < D.bas.ar)
      delar.push(`<span class="lage-not">Börsdata har nu helåret ${D.bas.ar}.</span><button type="button" class="litenknapp" data-gor="rulla">Flytta fram till ${D.bas.ar}</button>`);
    el.innerHTML = delar.join(' ');
  }

  // ------------------------------------------------------------ flikarna

  const flikKnappar = [...rot.querySelectorAll<HTMLButtonElement>('[role="tab"][data-flik]')];
  const panel = (id: FlikId) => $(`dcf-panel-${id}`);
  let flik: FlikId =
    flikUr(location.hash.slice(1)) ??
    (() => {
      try {
        return flikUr(localStorage.getItem(FLIK)) ?? 'pris';
      } catch {
        return 'pris';
      }
    })();
  const inaktuella = new Set<FlikId>(FLIKAR);
  function valjFlik(id: FlikId, fokus = false) {
    flik = id;
    for (const k of flikKnappar) {
      const vald = k.dataset.flik === id;
      k.setAttribute('aria-selected', String(vald));
      k.tabIndex = vald ? 0 : -1;
      if (vald && fokus) k.focus();
    }
    for (const f of FLIKAR) {
      const p = panel(f);
      if (p) p.hidden = f !== id;
    }
    if (inaktuella.has(id)) ritaPanel(id);
    try {
      localStorage.setItem(FLIK, id);
    } catch {
      /* lagringen är avstängd – fliken glöms */
    }
  }
  for (const k of flikKnappar) {
    k.addEventListener('click', () => {
      valjFlik(k.dataset.flik as FlikId);
      history.replaceState(null, '', k.dataset.flik === 'pris' ? location.pathname + location.search : `#${k.dataset.flik}`);
    });
    k.addEventListener('keydown', (e) => {
      const i = FLIKAR.indexOf(k.dataset.flik as FlikId);
      const j = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? FLIKAR.length - 1 : null;
      if (j == null) return;
      e.preventDefault();
      valjFlik(FLIKAR[(j + FLIKAR.length) % FLIKAR.length], true);
    });
  }

  function ritaPaneler() {
    for (const f of FLIKAR) inaktuella.add(f);
    ritaPanel(flik);
  }

  function ritaPanel(id: FlikId) {
    inaktuella.delete(id);
    const p = panel(id);
    if (!p) return;
    const tomt = !senaste ? 'Fyll i utgångsläget först.' : !senaste.r.giltig ? (senaste.r.fel ?? 'Modellen går inte att räkna med de här antagandena.') : null;
    const malar = p.querySelectorAll<HTMLElement>('[data-mal]');
    if (tomt) {
      for (const el of malar) el.innerHTML = `<p class="meta">${esc(tomt)}</p>`;
      return;
    }
    const { r, o } = senaste!;
    if (id === 'pris') {
      ritaOmvand(r, o!);
      ritaKanslighet();
      ritaTornado(r);
    } else if (id === 'delar') {
      ritaBrygga(r);
      ritaDiskontering(r);
    } else if (id === 'grafer') {
      ritaGrafer(r);
      ritaMultiplar(r);
    } else if (id === 'rakenskaper') ritaRakenskaper(r);
  }
  // Länkarna i högerspalten till en flik: välj den och rulla dit.
  rot.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[data-flik-lank]');
    if (!a) return;
    e.preventDefault();
    const id = a.dataset.flikLank as FlikId;
    valjFlik(id);
    history.replaceState(null, '', `#${id}`);
    rot.querySelector('.flikar')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  // ------------------------------------------------------------ fliken Värdering

  function ritaOmvand(r: Resultat, o: Omvand) {
    const m = o.mina;
    const rad = (namn: string, kraver: number | null | undefined, ditt: number, d = 1, not = '') =>
      `<tr><th scope="row">${namn}${not ? ` <span class="svag">${not}</span>` : ''}</th><td class="num">${finns(kraver) ? proc(kraver, d) : '<span class="svag">utanför</span>'}</td><td class="num">${proc(ditt, d)}</td><td class="num">${finns(kraver) ? pe(kraver - ditt, d) : '–'}</td></tr>`;
    const skift = [
      { namn: 'tillväxten', d: o.tillvaxt?.skift ?? null },
      { namn: `${margNamn()}-marginalen`, d: o.marginal?.skift ?? null },
      { namn: 'avkastningskravet', d: o.wacc ? o.wacc.ke - m.ke : null },
      { namn: 'den eviga tillväxten', d: finns(o.g) ? o.g - m.g : null },
    ].filter((x) => finns(x.d)) as { namn: string; d: number }[];
    const narmast = [...skift].sort((a, b) => Math.abs(a.d) - Math.abs(b.d))[0];
    const langst = [...skift].sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0];
    const irr = o.wacc?.ke;
    const delar: string[] = [];
    if (o.tillvaxt) delar.push(`<strong>${proc(o.tillvaxt.snitt5)} tillväxt</strong> per år de första fem åren (du räknar med ${proc(m.snitt5)})`);
    if (o.marginal) delar.push(`en ${margNamn()}-marginal på <strong>${proc(o.marginal.ar15)}</strong> år 15 (du: ${proc(m.ar15)})`);
    if (finns(o.g)) delar.push(`en evig tillväxt på ${proc(o.g)} (du: ${procA(m.g)})`);
    $('dcf-omvand')!.innerHTML = `
      <p class="lasning">Dagens kurs kräver ${delar.length > 1 ? `${delar.slice(0, -1).join(', ')} – eller ${delar.at(-1)}` : (delar[0] ?? '–')}. ${
        finns(irr) ? `Vid dina antaganden ger aktien <strong>${proc(irr)} per år</strong> – ${irr >= m.ke ? 'över' : 'under'} avkastningskravet ${procA(m.ke)}.` : ''
      }</p>
      <div class="tabell-ram"><table class="tabell kort-tabell">
        <thead><tr><th scope="col">Drivare</th><th scope="col" class="num">Kursen kräver</th><th scope="col" class="num">Ditt antagande</th><th scope="col" class="num">Skillnad</th></tr></thead>
        <tbody>
          ${rad('Tillväxt år 1–5', o.tillvaxt?.snitt5, m.snitt5, 1, 'snitt')}
          ${rad('Tillväxt år 1–15', o.tillvaxt?.snitt15, m.snitt15, 1, 'snitt')}
          ${rad(`${margNamn()}-marginal år 1`, o.marginal?.ar1, m.ar1)}
          ${rad(`${margNamn()}-marginal år 15`, o.marginal?.ar15, m.ar15)}
          ${rad('WACC', o.wacc?.wacc, m.wacc, 2)}
          ${rad('Avkastningskrav, eget kapital', o.wacc?.ke, m.ke, 2, '= implicit avkastning')}
          ${rad('Evig tillväxt g', o.g, m.g, 2)}
        </tbody>
      </table></div>
      <p class="meta">En drivare i taget, de andra som i modellen; tillväxten och marginalen flyttas lika mycket alla år. ${
        narmast && langst && narmast !== langst
          ? `Närmast överens med marknaden är du om ${narmast.namn} (${pe(narmast.d)}); längst ifrån om ${langst.namn} (${pe(langst.d)}) – där sitter frågan att pröva.`
          : ''
      }</p>`;
    void r;
  }

  function ritaTornado(r: Resultat) {
    const marg = (c: (typeof chocker)[number]) => (c.id === 'marginal' ? { ...c, namn: `${margNamn()}-marginal`, bestamd: `${margNamn()}-marginalen` } : c);
    const rader = tornado(A, B, chocker).map((x) => ({ ...x, info: marg(chocker.find((c) => c.id === x.id)!) }));
    const giltiga = rader.filter((x) => finns(x.lag) && finns(x.hog));
    if (!giltiga.length) {
      $('dcf-tornado')!.innerHTML = '';
      return;
    }
    const bas = r.vardeKurs;
    const alla = [...giltiga.flatMap((x) => [x.lag, x.hog]), bas, B.kurs];
    let lo = Math.min(...alla);
    let hi = Math.max(...alla);
    const pad = (hi - lo) * 0.06 || Math.abs(bas) * 0.1 || 1;
    lo -= pad;
    hi += pad;
    const x = (v: number) => ((v - lo) / (hi - lo)) * 100;
    const segment = (fran_: number, till: number, kls: string) => {
      const a = Math.min(x(fran_), x(till));
      const b = Math.max(x(fran_), x(till));
      return `<span class="stapel ${kls}" style="left:${a.toFixed(2)}%;width:${Math.max(b - a, 0.4).toFixed(2)}%"></span>`;
    };
    const etikett = (v: number, hoger: boolean) =>
      `<span class="v" style="${hoger ? `left:calc(${x(v).toFixed(2)}% + 4px)` : `right:calc(${(100 - x(v)).toFixed(2)}% + 4px)`}">${fmt(v, dec(v))}</span>`;
    const storst = giltiga[0];
    $('dcf-tornado')!.innerHTML = `
      <p class="lasning">Störst påverkan: <strong>${esc(storst.info.bestamd)}</strong> – ±${fmt(storst.storlek, storst.storlek % 1 ? 1 : 0)} pe flyttar värdet mellan ${vardeText(Math.min(storst.lag, storst.hog))} och ${vardeText(Math.max(storst.lag, storst.hog))}.</p>
      <ul class="tornado">${giltiga
        .map(
          (t) => `<li><span class="namn">${esc(t.info.namn)} ±${fmt(t.storlek, t.storlek % 1 ? 1 : 0)} pe<small>${esc(t.info.not)}${t.info.not ? ' · ' : ''}lägre ${fmt(t.lag, dec(t.lag))} · högre ${fmt(t.hog, dec(t.hog))}</small></span>
          <span class="spar" role="img" aria-label="${esc(`${t.info.namn}: lägre antagande ger ${fmt(t.lag, dec(t.lag))}, högre ${fmt(t.hog, dec(t.hog))} ${vk()}`)}">
            ${segment(bas, t.lag, 'stapel--lag')}${segment(bas, t.hog, 'stapel--hog')}
            ${finns(B.kurs) && B.kurs >= lo && B.kurs <= hi ? `<span class="linje linje--kurs" style="left:${x(B.kurs).toFixed(2)}%"></span>` : ''}
            <span class="linje" style="left:${x(bas).toFixed(2)}%"></span>
            ${etikett(Math.min(t.lag, t.hog), false)}${etikett(Math.max(t.lag, t.hog), true)}
          </span></li>`,
        )
        .join('')}</ul>
      <p class="forklaring"><span><span class="nyckel nyckel--lag"></span>lägre antagande</span><span><span class="nyckel nyckel--hog"></span>högre antagande</span><span><span class="nyckel nyckel--bas"></span>ditt värde ${vardeText(bas)}</span><span><span class="nyckel nyckel--kurs"></span>kursen ${fmt(B.kurs, dec(B.kurs))}</span></p>`;
  }

  function ritaBrygga(r: Resultat) {
    const p15 = r.ar.slice(0, 5).reduce((s, x) => s + x.pv, 0);
    const p615 = r.ar.slice(5).reduce((s, x) => s + x.pv, 0);
    const delar = [
      { kls: 'p15', namn: 'År 1–5', v: p15 },
      { kls: 'p615', namn: 'År 6–15', v: p615 },
      { kls: 'tv', namn: 'Terminalvärdet', v: r.pvTerminal },
    ];
    const positiva = delar.every((d) => d.v >= 0) && r.ev > 0;
    const andel = (v: number) => (r.ev !== 0 ? v / r.ev : NaN);
    $('dcf-brygga')!.innerHTML = `
      ${positiva ? `<div class="brygga" role="img" aria-label="${esc(delar.map((d) => `${d.namn} ${pct(andel(d.v), 0)}`).join(', '))} av EV">${delar.map((d) => `<span class="${d.kls}" style="width:${(andel(d.v) * 100).toFixed(2)}%"></span>`).join('')}</div>` : ''}
      <p class="forklaring">${delar.map((d) => `<span><span class="nyckel nyckel--${d.kls}"></span>${d.namn}: ${mkr(d.v)} (${pct(andel(d.v), 0)})</span>`).join('')}</p>
      <div class="tabell-ram"><table class="tabell kort-tabell">
        <tbody>
          <tr><th scope="row">Nuvärdet av kassaflödena år 1–15</th><td class="num">${mkr(r.pvPrognos)}</td></tr>
          <tr><th scope="row">+ Nuvärdet av terminalvärdet</th><td class="num">${mkr(r.pvTerminal)}</td></tr>
          <tr><th scope="row">= Företagsvärde (EV)${B.dag && r.stub > 0 ? ` <span class="svag">per ${esc(kortDatum(B.dag))}</span>` : ''}</th><td class="num"><strong>${mkr(r.ev)}</strong></td></tr>
          <tr><th scope="row">${B.nettoskuld >= 0 ? '− Nettoskuld' : '+ Nettokassa'}${B.dag ? ` <span class="svag">${esc(kortDatum(B.dag))}</span>` : ''}</th><td class="num">${mkr(Math.abs(B.nettoskuld))}</td></tr>
          ${BRYGGA.filter((x) => finns(B.brygga?.[x.k]) && B.brygga![x.k] !== 0)
            .map((x) => {
              const v = B.brygga![x.k]!;
              const plus = x.tecken === 0 ? v >= 0 : x.tecken > 0;
              return `<tr><th scope="row">${plus ? '+' : '−'} ${esc(x.namn)}</th><td class="num">${mkr(Math.abs(v))}</td></tr>`;
            })
            .join('')}
          <tr><th scope="row">= Aktievärde (eget kapital)</th><td class="num"><strong>${mkr(r.eget)}</strong></td></tr>
          <tr><th scope="row">÷ Antal aktier (miljoner)</th><td class="num">${fmt(B.aktier, B.aktier >= 100 ? 1 : 3)}</td></tr>
          <tr><th scope="row">= Värde per aktie</th><td class="num"><strong>${fmt(r.varde, dec(r.varde))} ${esc(rv())}</strong>${rv() !== vk() ? ` = ${vardeText(r.vardeKurs)}` : ''}</td></tr>
          <tr><th scope="row">Börsvärdet i dag</th><td class="num">${mkr(r.borsvarde)}</td></tr>
          <tr><th scope="row">Marknadens EV i dag</th><td class="num">${mkr(r.evMarknad)}</td></tr>
        </tbody>
      </table></div>
      <p class="meta">Miljoner ${esc(rv())}.${rv() !== vk() ? ` Omräknat till ${esc(vk())} med ${fmt(B.fx, 4)} ${esc(vk())} per ${esc(rv())}.` : ''}${
        B.dag && r.stub > 0 ? ` Värdet gäller per ${esc(kortDatum(B.dag))}, nettoskuldens balansdag – kursen är från ${D.kurs ? esc(kortDatum(D.kurs.datum)) : 'i dag'}.` : ''
      }${!B.brygga ? ' Minoriteter, intressebolag och andra poster mellan företagsvärdet och aktievärdet skrivs in under Från företagsvärde till aktievärde – Börsdata har dem inte.' : ''}</p>`;
  }

  /** Kassaflödet som värderas, år för år: FCFF, diskonteringsfaktorn och nuvärdet. */
  function ritaDiskontering(r: Resultat) {
    const kol = (t: number) => (t === EGNA_AR + 1 ? ' grupp-start' : '');
    const rad = (namn: string, f: (x: Resultat['ar'][number]) => string, kls = '') =>
      `<tr class="${kls}"><th scope="row">${namn}</th>${r.ar.map((x) => `<td class="num${kol(x.t)}">${f(x)}</td>`).join('')}</tr>`;
    $('dcf-diskontering')!.innerHTML = `
      <div class="tabell-ram"><table class="tabell lang-tabell">
        <thead><tr><th scope="col">Miljoner ${esc(rv())}</th>${r.ar.map((x) => `<th scope="col" class="num${kol(x.t)}">${x.ar}<br><span class="svag">år ${x.t}</span></th>`).join('')}</tr></thead>
        <tbody>
          ${rad('FCFF', (x) => mkr(x.fcff), 'summa')}
          ${r.stub > 0 ? rad('Andel som räknas', (x) => pct(x.andel, 0)) : ''}
          ${rad('Diskonteras, år', (x) => fmt(x.tid, 2))}
          ${rad('Diskonteringsfaktor', (x) => fmt(x.faktor, 3))}
          ${rad('Nuvärde', (x) => mkr(x.pv))}
        </tbody>
      </table></div>
      <p class="meta">WACC ${pct(r.wacc, 2)}${A.mitt_ar ? ', kassaflödena mitt i året' : ''}.${
        r.stub > 0 && B.dag
          ? ` Värderingsdagen är ${esc(kortDatum(B.dag))}: av år ${arTal(1)} räknas bara resten av året (${pct(1 - r.stub, 0)}), och alla kassaflöden – terminalvärdet också – diskonteras från den dagen.`
          : A.mitt_ar
            ? ' År t diskonteras t − 0,5 år från helårets slut.'
            : ''
      } Hela kassaflödet står under fliken Räkenskaper.</p>`;
  }

  function ritaKanslighet() {
    const k = kanslighet(A, B, R.kanslighet.krav, R.kanslighet.g);
    const mittRad = R.kanslighet.krav.indexOf(0);
    const mittKol = R.kanslighet.g.indexOf(0);
    $('dcf-kanslighet')!.innerHTML = `
      <p class="meta">Värdet per aktie (${esc(vk())}) när avkastningskravet och g ändras – WACC räknas om för varje krav. Grönt över dagens kurs ${fmt(B.kurs, dec(B.kurs))}, rött under.</p>
      <div class="tabell-ram"><table class="tabell kansla kort-tabell">
        <thead><tr><th scope="col">Krav ↓ · g →</th>${k.g.map((g) => `<th scope="col" class="num">${proc(g)}</th>`).join('')}</tr></thead>
        <tbody>${k.varden
          .map(
            (rad, i) =>
              `<tr><th scope="row">${proc(k.krav[i])}</th>${rad
                .map((v, j) => `<td class="num ${finns(v) ? (v >= B.kurs ? 'pos' : 'neg') : 'svag'}${i === mittRad && j === mittKol ? ' bas' : ''}">${finns(v) ? fmt(v, dec(v)) : '–'}</td>`)
                .join('')}</tr>`,
          )
          .join('')}</tbody>
      </table></div>`;
  }

  /** Utfallet för utgångslägets helår ur Börsdata – bara när utgångsläget är Börsdatas. */
  const utfall0 = (): Ar | null => {
    if (B.kalla !== 'borsdata' || !D.bas || B.ar !== D.bas.ar) return null;
    return rakenskaperHistorik(histRader(), R.standard.skatt).find((x) => x.ar === B.ar) ?? null;
  };

  function ritaRimlighet(r: Resultat) {
    const punkter: string[] = [];
    const tv = r.tvAndel;
    const s = r.serier;
    const sista = r.ar[AR - 1];
    punkter.push(`Terminalvärdet är <strong>${pct(tv, 0)}</strong> av företagsvärdet${tv > 0.75 ? ' – <span class="varn">det mesta av värdet ligger efter år 15</span>' : ''}.`);
    // Värderingsdagen och nettoskulden hör ihop: med en senare dag och helårets nettoskuld faller kassaflödet emellan bort.
    if (
      r.stub > 0 &&
      B.dag &&
      D.bas &&
      B.ar === D.bas.ar &&
      D.helar?.nd != null &&
      D.senaste &&
      finns(D.senaste.nd) &&
      Math.abs(B.nettoskuld - D.helar.nd) < 0.5 &&
      Math.abs(D.senaste.nd - D.helar.nd) >= 0.5
    )
      punkter.push(
        `<span class="varn">Värderingsdagen är ${esc(kortDatum(B.dag))} men nettoskulden är helårets ${B.ar}</span> – kassaflödet mellan helåret och värderingsdagen kommer då inte med någonstans. Välj Per senaste rapporten eller Per helåret under Från företagsvärde till aktievärde.`,
      );
    const h = historik();
    const evebit = spann(h, 'evebit', 12);
    const f0 = utfall0();
    const nuEvEbit = f0 && finns(f0.ebit) && f0.ebit > 0 ? r.evMarknad / f0.ebit : null;
    if (finns(r.evEbit15)) {
      const over = evebit && r.evEbit15 > evebit.median * 1.25;
      punkter.push(
        `Terminalvärdet motsvarar <strong>EV/EBIT ${fmt(r.evEbit15, 1)}</strong> år 15${finns(r.evEbitda15) ? ` (EV/EBITDA ${fmt(r.evEbitda15, 1)})` : ''}${
          evebit ? ` – bolagets egen historik: median ${fmt(evebit.median, 1)} (${fmt(evebit.min, 1)}–${fmt(evebit.max, 1)}, ${evebit.antal} år, årets snittkurs)` : ''
        }${finns(nuEvEbit) ? `, i dag ${fmt(nuEvEbit, 1)} på ${B.ar}` : ''}.${over ? ' <span class="varn">Klart över historiken – terminalvärdet bär mycket av tesen.</span>' : ''}`,
      );
    }
    // Återinvesteringen i terminalen mot vad tillväxten kräver (g / ROIC).
    if (finns(r.fcffNopat15)) {
      const aterinv = 1 - r.fcffNopat15;
      const behov = r.terminalRoic > 0 ? A.g / 100 / r.terminalRoic : NaN;
      if (A.terminal === 1) {
        // Metod 1 låter FCFF år 15 växa med g: återinvesteras för lite av NOPAT växer bolaget utan att investera.
        const varn =
          r.fcffNopat15 > 1.005
            ? ' <span class="varn">Över 1 – bolaget växer i evighet utan att investera netto. Pröva metod 2 eller högre capex.</span>'
            : finns(behov) && behov > 0 && aterinv < behov / 2
              ? ' <span class="varn">Mindre än hälften av vad tillväxten kräver – pröva metod 2 eller högre capex.</span>'
              : '';
        punkter.push(
          `År 15 återinvesteras <strong>${pct(aterinv, 0)}</strong> av NOPAT (FCFF/NOPAT ${fmt(r.fcffNopat15, 2)}); med g ${procA(A.g)} och ROIC ${pct(r.terminalRoic, 0)} behövs ${pct(behov, 0)}.${varn}`,
        );
      } else {
        // Metod 2: återinvesteringen följer av g och ROIC. Ett hopp mot FCFF år 15 betyder att år 15 inte är ett
        // jämviktsår – eller att ROIC i terminalen inte är modellens.
        const hopp = sista.fcff > 0 ? r.terminalFcff / sista.fcff - 1 : NaN;
        const roic15 = sista.roic;
        punkter.push(
          `I terminalen återinvesteras <strong>${pct(behov, 0)}</strong> av NOPAT – g ${procA(A.g)} delat med ROIC ${pct(r.terminalRoic, 0)}${finns(roic15) ? ` (modellens ROIC år 15: ${pct(roic15, 0)})` : ''} – mot ${pct(aterinv, 0)} år 15. Kassaflödet efter år 15 blir ${mkr(r.terminalFcff)} mot FCFF år 15 ${mkr(sista.fcff)}${finns(hopp) ? ` (${pctT(hopp, 0)})` : ''}.${
            finns(hopp) && Math.abs(hopp) > 0.15
              ? ` <span class="varn">Ett hopp på ${pct(Math.abs(hopp), 0)} – ${
                  hopp > 0 ? 'terminalen investerar mindre än år 15: sänk ROIC i terminalen eller capex, nya leasingavtal och förvärv år 10' : 'terminalen investerar mer än år 15: höj ROIC i terminalen eller capex, nya leasingavtal och förvärv år 10'
                }.</span>`
              : ''
          }`,
        );
      }
    }
    // Tillväxten mot kapitalet år 1–10: omsättningen och det investerade kapitalet per år, och ROIC.
    const ic0 = B.investerat;
    const ic10 = r.ar[EGNA_AR - 1].ic;
    const oms10 = r.ar[EGNA_AR - 1].oms;
    if (finns(ic0) && ic0 > 0 && finns(ic10) && ic10 > 0 && B.omsattning > 0) {
      const gOms = Math.pow(oms10 / B.omsattning, 1 / EGNA_AR) - 1;
      const gIc = Math.pow(ic10 / ic0, 1 / EGNA_AR) - 1;
      const roic1 = r.ar[0].roic;
      const roic10 = r.ar[EGNA_AR - 1].roic;
      const aterSnitt = r.ar.slice(0, EGNA_AR).map((x) => x.aterinvestering).filter(finns);
      const snittA = aterSnitt.length ? aterSnitt.reduce((a, b) => a + b, 0) / aterSnitt.length : NaN;
      const skillnad = (gOms - gIc) * 100;
      punkter.push(
        `År 1–10 växer omsättningen <strong>${pct(gOms)}</strong> per år och det investerade kapitalet ${pct(gIc)}${finns(snittA) ? ` – återinvesteringen är i snitt ${pct(snittA, 0)} av NOPAT` : ''}${
          finns(roic1) && finns(roic10) ? `; ROIC går från ${pct(roic1, 0)} till ${pct(roic10, 0)}` : ''
        }.${
          skillnad > 4
            ? ' <span class="varn">Tillväxten investeras inte fullt ut – rimligt för en affär som skalar, annars höj capex, förvärv eller rörelsekapitalet (eller sänk tillväxten).</span>'
            : skillnad < -4
              ? ' <span class="varn">Kapitalet växer snabbare än omsättningen och ROIC faller – pröva lägre capex eller förvärv, eller högre tillväxt.</span>'
              : ''
        }`,
      );
    }
    const roic15 = sista.roic;
    if (finns(roic15)) {
      punkter.push(`ROIC år 15 är <strong>${pct(roic15)}</strong> mot WACC ${pct(r.wacc)} – ${roic15 > r.wacc ? 'tillväxten skapar värde' : '<span class="varn">tillväxten förstör värde (ROIC under WACC)</span>'}.`);
    }
    const hSista = h.at(-1);
    if (hSista?.roic != null && hSista.ar === B.ar) punkter.push(`ROIC senaste helåret (${B.ar}): ${proc(hSista.roic)}.`);
    // Capex mot de vanliga avskrivningarna i längden (förvärvsavskrivningarna hör till förvärven).
    const ebita = ebitaSerie(s);
    const ppa = medPpa(s);
    const avskr10 = s.ebitda[EGNA_AR - 1] - (ppa ? ebita[EGNA_AR - 1] : s.marginal[EGNA_AR - 1]);
    const capex10 = s.capex[EGNA_AR - 1];
    const leasing10 = s.leasing[EGNA_AR - 1];
    if (s.tillvaxt[EGNA_AR - 1] > 0 && capex10 + leasing10 < avskr10 - 0.05)
      punkter.push(
        `År 10 är capex ${procA(capex10)}${leasing10 > 0 ? ` och nya leasingavtal ${procA(leasing10)}` : ''} mot avskrivningar ${procA(avskr10)} av omsättningen – <span class="varn">nettoinvesteringen är negativ trots ${procA(s.tillvaxt[EGNA_AR - 1])} tillväxt</span>.${
          leasing10 > 0 ? '' : ' Hyr bolaget lokaler eller maskiner (IFRS 16): nya leasingavtal – ungefär amorteringen av leasingskulderna – ska med, i capex eller på raden Nya leasingavtal.'
        }${ppa ? '' : ' Är en del av avskrivningarna förvärvsavskrivningar, skriv dem under Utgångsläget – då jämförs capex med de vanliga.'}`,
      );
    // Förvärvsavskrivningarna ingår i avskrivningarna: större än alla avskrivningar ger negativa vanliga avskrivningar.
    if (ppa) {
      const pph = ppaHist(s);
      const forStora = h
        .filter((x) => {
          const p = pph.get(x.ar);
          return Boolean(p?.ifylld) && finns(x.avskrivningar) && (p?.andel ?? 0) > (x.avskrivningar as number) + 0.05;
        })
        .map((x) => String(x.ar));
      const negAr = s.ebitda.slice(0, EGNA_AR).findIndex((e, i) => e - ebita[i] < -0.05);
      if (forStora.length)
        punkter.push(
          `<span class="varn">Förvärvsavskrivningarna ${forStora.length > 1 ? `${forStora.slice(0, -1).join(', ')} och ${forStora.at(-1)}` : forStora[0]} är större än alla avskrivningar (EBITDA − EBIT)</span> – stämmer beloppen under Utgångsläget? Bara avskrivningarna på förvärvade immateriella tillgångar, i miljoner.`,
        );
      else if (negAr >= 0)
        punkter.push(
          `<span class="varn">År ${negAr + 1} är EBITA-marginalen ${procA(ebita[negAr])} högre än EBITDA-marginalen ${procA(s.ebitda[negAr])}</span> – de vanliga avskrivningarna blir negativa. Sänk PPA eller ${margNamn()}-marginalen, eller höj EBITDA-marginalen.`,
        );
    }
    const f1 = r.ar[0];
    if (finns(f1.dNwc) && Math.abs(f1.dNwc) > Math.max(0.25 * Math.abs(f1.nopat), 0.005 * f1.oms) && B.omsattning > 0) {
      const andelEv = r.ev > 0 ? Math.abs(f1.dNwc * f1.andel * f1.faktor) / r.ev : NaN;
      punkter.push(
        `År 1 ${f1.dNwc > 0 ? 'frigörs' : 'binds'} ${mkr(Math.abs(f1.dNwc))} miljoner ${esc(rv())} i rörelsekapital – från ${proc((B.rorelsekapital / B.omsattning) * 100)} till ${procA(s.rorelsekapital[0])} av omsättningen. <span class="varn">En engångseffekt på ${pct(andelEv, 0)} av EV</span>; låt rörelsekapitalet år 1 ligga nära utfallet om förändringen inte är tänkt.`,
      );
    }
    const negativ = r.ar.find((x) => finns(x.mat) && x.mat < 0);
    if (negativ)
      punkter.push(
        `De materiella anläggningstillgångarna blir negativa år ${negativ.t} (${negativ.ar}): modellen drar de vanliga avskrivningarna från dem, som Excel-modellen. Värdet påverkas inte, men balansräkningen blir svår att läsa – höj capex eller nya leasingavtal, sänk avskrivningarna (EBITDA-marginalen), eller skriv förvärvsavskrivningarna under Utgångsläget.`,
      );
    const annan = rakna({ ...A, terminal: A.terminal === 1 ? 2 : 1 }, B);
    if (annan.giltig)
      punkter.push(
        `Med metod ${A.terminal === 1 ? 2 : 1} för terminalvärdet${A.terminal === 1 ? ` (ROIC ${pct(annan.terminalRoic, 0)})` : ''} blir värdet ${vardeText(annan.vardeKurs)} (${pctT(annan.vardeKurs / r.vardeKurs - 1)}).`,
      );
    // Antagandena mot historiken (som kolumnerna Z–AD i Excel-modellen): snittet år 1–10. EBIT jämförs som EBIT också
    // med EBITA som drivare – Börsdata har ingen EBITA.
    const utanfor: string[] = [];
    const jamfor = (namnet: string, falt: keyof HistAr, varden: number[]) => {
      const sp = spann(h, falt, 8);
      if (!sp || sp.antal < 3) return;
      const snitt = varden.slice(0, EGNA_AR).reduce((a, b) => a + b, 0) / EGNA_AR;
      if (snitt > sp.max + 0.05) utanfor.push(`${namnet} ${proc(snitt)} över historikens högsta ${proc(sp.max)}`);
      else if (snitt < sp.min - 0.05) utanfor.push(`${namnet} ${proc(snitt)} under historikens lägsta ${proc(sp.min)}`);
    };
    if (h.length) {
      jamfor('tillväxten', 'tillvaxt', s.tillvaxt);
      jamfor('EBIT-marginalen', 'marginal', ebitSerie(s));
      jamfor('EBITDA-marginalen', 'ebitda', s.ebitda);
      jamfor('rörelsekapitalet', 'rorelsekapital', s.rorelsekapital);
      jamfor('skatten', 'skatt', s.skatt);
    }
    if (utanfor.length) punkter.push(`<span class="varn">Utanför historiken (snittet år 1–10 mot de senaste åtta åren):</span> ${esc(utanfor.join('; '))}.`);
    else if (h.length >= 3) punkter.push('Tillväxten, marginalerna, rörelsekapitalet och skatten ligger i snitt år 1–10 inom de senaste åtta årens spann.');
    $('dcf-rimlighet')!.innerHTML = `<ul class="flagg-lista">${punkter.map((p) => `<li>${p}</li>`).join('')}</ul>`;
  }

  function ritaMultiplar(r: Resultat) {
    const ev = r.evMarknad;
    const mc = r.borsvarde;
    const f0 = utfall0();
    const kol = [
      ...(f0 ? [{ namn: `${B.ar}`, under: 'utfall', oms: f0.oms, ebitda: f0.ebitda, ebit: f0.ebit, vinst: f0.vinst, fcf: f0.fcff }] : []),
      ...r.ar.slice(0, 5).map((x) => ({ namn: `${x.ar}`, under: `år ${x.t}`, oms: x.oms, ebitda: x.ebitda, ebit: x.ebit, vinst: x.vinst, fcf: x.fcff })),
    ];
    // En multipel kräver ett positivt EV (eller börsvärde): med en nettokassa större än börsvärdet säger den inget.
    const mult = (v: number | null | undefined, bas: number) => (finns(v) && v > 0 && bas > 0 ? fmt(bas / v, 1) : '–');
    const rad = (namn: string, f: (k: (typeof kol)[number]) => string) => `<tr><th scope="row">${namn}</th>${kol.map((k) => `<td class="num">${f(k)}</td>`).join('')}</tr>`;
    const h = historik();
    const peH = spann(h, 'pe', 8);
    const evH = spann(h, 'evebit', 8);
    const egen = [peH ? `P/E median ${fmt(peH.median, 1)} (${fmt(peH.min, 1)}–${fmt(peH.max, 1)})` : '', evH ? `EV/EBIT median ${fmt(evH.median, 1)} (${fmt(evH.min, 1)}–${fmt(evH.max, 1)})` : ''].filter(Boolean);
    $('dcf-multiplar')!.innerHTML = `
      <div class="tabell-ram"><table class="tabell kort-tabell">
        <thead><tr><th scope="col"></th>${kol.map((k) => `<th scope="col" class="num">${k.namn}<br><span class="svag">${k.under}</span></th>`).join('')}</tr></thead>
        <tbody>
          ${rad('EV/omsättning', (k) => mult(k.oms, ev))}
          ${rad('EV/EBITDA', (k) => mult(k.ebitda, ev))}
          ${rad('EV/EBIT', (k) => mult(k.ebit, ev))}
          ${rad('P/E', (k) => mult(k.vinst, mc))}
          ${rad('FCF-avkastning', (k) => (finns(k.fcf) && ev > 0 ? pct(k.fcf / ev) : '–'))}
        </tbody>
      </table></div>
      <p class="meta">Börsvärdet och marknadens EV i dag mot utfallet och prognosen; P/E på prognosens nettoresultat (finansnettot med räntan på nettoskulden). FCF-avkastning = FCFF / EV.${
        egen.length ? ` Bolagets egen historik, årets snittkurs de senaste åtta åren: ${egen.join(', ')}.` : ''
      }${
        ev > 0
          ? ''
          : ` <span class="varn">Marknadens EV är negativt (${mkr(ev)} miljoner ${esc(rv())}): nettokassan är större än börsvärdet, så EV-multiplarna säger inget.</span> För en bank eller ett finansbolag hör kassan till rörelsen – då passar varken EV eller ett kassaflöde till hela företaget, och P/E och eget kapital säger mer.`
      }</p>`;
    ritaMultipelGrafer(r);
  }

  // EBIT, EBIT-marginalen och EV/EBIT – åtta års utfall och prognosen år 1–3, tre grafer med samma år under
  // multiplarna: sticker prognosens EBIT eller marginal ut, och är dagens EV/EBIT lågt för att EBIT är högt?
  const multipelRuta = $('dcf-multipelgrafer');
  if (multipelRuta) kopplaGrafer(multipelRuta);
  function ritaMultipelGrafer(r: Resultat) {
    const ruta = multipelRuta;
    if (!ruta) return;
    const hist = histRakenskaper().slice(-8);
    const fram = r.ar.slice(0, 3);
    const rader = [...hist, ...fram];
    const ar = rader.map((x) => String(x.ar));
    const arNot = [...hist.map(() => 'utfall'), ...fram.map((x) => `år ${x.t}`)];
    const bas = { ar, arNot, utfall: hist.length };
    const ingen = (v: number) => (finns(v) ? v : null);
    const ebit = rader.map((x) => ingen(x.ebit));
    const marg = rader.map((x) => (x.oms > 0 ? ingen(x.ebit / x.oms) : null));
    // EV/EBIT vid årets snittkurs (Börsdata – vad marknaden betalade då) och vid dagens kurs: marknadens EV i dag mot
    // EBIT senaste helåret och prognosen.
    const h = historik();
    const evHist = [...hist.map((x) => h.find((y) => y.ar === x.ar)?.evebit ?? null), ...fram.map(() => null)];
    const ev = r.evMarknad;
    const sistaUtfall = hist.length - 1;
    const evNu = rader.map((x, i) => (ev > 0 && (i >= hist.length || (i === sistaUtfall && x.ar === B.ar)) && x.ebit > 0 ? ev / x.ebit : null));
    const med = (v: (number | null)[]) => {
      const s = v.filter(finns).sort((a, b) => a - b);
      if (!s.length) return null;
      const m = s.length >> 1;
      return { median: s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2, min: s[0], max: s[s.length - 1], antal: s.length };
    };
    const mH = med(marg.slice(0, hist.length));
    const evH = med(evHist);
    const ebitaRad = A.drivare === 'ebita';
    const grafer: Graf[] = [
      {
        id: 'g-m-ebit',
        titel: 'EBIT',
        under: `miljoner ${rv()} – utfallet och prognosen år 1–3`,
        ...bas,
        enhet: 'belopp',
        serier: [{ namn: 'EBIT', typ: 'stapel', farg: FARG.prognos, varden: ebit }],
      },
      {
        id: 'g-m-marg',
        titel: 'EBIT-marginal',
        under: `i procent av omsättningen${mH ? `, mot medianen de senaste ${mH.antal} åren` : ''}`,
        ...bas,
        enhet: 'procent',
        serier: [{ namn: 'EBIT-marginal', typ: 'linje', farg: FARG.prognos, varden: marg }],
        referens: mH ? { namn: 'Median', varde: mH.median } : null,
        not: ebitaRad ? 'Marginalraden är EBITA: prognosens EBIT är EBITA minus förvärvsavskrivningarna.' : undefined,
      },
      {
        id: 'g-m-evebit',
        titel: 'EV/EBIT',
        under: 'gånger – vid årets snittkurs och vid dagens kurs',
        ...bas,
        enhet: 'ggr',
        serier: [
          { namn: 'Vid årets snittkurs', typ: 'linje', farg: FARG.prognos, varden: evHist },
          { namn: 'Vid dagens kurs', typ: 'linje', farg: FARG.andra, varden: evNu },
        ],
        referens: evH ? { namn: 'Median', varde: evH.median } : null,
        not: 'Årets snittkurs: vad marknaden betalade då, ur Börsdata. Dagens kurs: marknadens EV i dag mot EBIT senaste helåret och prognosen – samma som tabellen ovanför.',
      },
    ];
    const bredd = ruta.clientWidth || ruta.parentElement?.clientWidth || 0;
    const W = Math.max(280, Math.min(bredd, 760));
    // Läsningen: prognosens marginal år 1–3 och dagens EV/EBIT mot historiken.
    const lasning: string[] = [];
    const m3 = marg.at(-1);
    if (mH && finns(m3)) {
      const over = m3 > mH.max + 0.0005;
      const under = m3 < mH.min - 0.0005;
      lasning.push(
        `EBIT-marginalen år 1–3 är ${fram.map((x) => pct(x.oms > 0 ? x.ebit / x.oms : NaN)).join(', ')} mot medianen ${pct(mH.median)} (${pct(mH.min)}–${pct(mH.max)}) de senaste ${mH.antal} åren${
          over ? ' – <span class="varn">över historikens högsta</span>' : under ? ' – under historikens lägsta' : ''
        }.`,
      );
    }
    const nu0 = evNu[sistaUtfall];
    const nu3 = evNu.at(-1);
    if (evH && (finns(nu0) || finns(nu3))) {
      const lag = finns(nu3) && nu3 < evH.min;
      const hog = finns(nu3) && nu3 > evH.max;
      lasning.push(
        `EV/EBIT vid dagens kurs är ${[finns(nu0) ? `${fmt(nu0, 1)} på utfallet ${B.ar}` : '', finns(nu3) ? `${fmt(nu3, 1)} på prognosen år 3` : ''].filter(Boolean).join(' och ')}, mot medianen ${fmt(evH.median, 1)} (${fmt(evH.min, 1)}–${fmt(evH.max, 1)}) vid årets snittkurs${
          lag ? ' – <span class="varn">under historikens lägsta: billigt om prognosen håller, annars ett tecken på att marknaden inte tror på den</span>' : hog ? ' – över historikens högsta' : ''
        }.`,
      );
    }
    if (!(ev > 0)) lasning.push('EV/EBIT visas inte: marknadens EV är negativt, så multipeln säger inget.');
    const visas = grafer.filter((g) => g.id !== 'g-m-evebit' || ev > 0);
    ruta.innerHTML = (lasning.length ? `<p class="meta multipel-lasning">${lasning.join(' ')}</p>` : '') + visas.map((g) => ritaGraf(g, W)).join('');
  }

  // ------------------------------------------------------------ fliken Räkenskaper

  type RadDef = { namn: string; f: (x: Ar) => number; typ?: 'mkr' | 'pct' | 'ggr' | 'aktie' | 'faktor'; kls?: string; dold?: boolean };
  /** Återinvesteringen de senaste åtta åren sammantagna (procent av NOPAT), när NOPAT var positivt sammantaget. */
  const aterinvesteringHist = () => {
    const hr = histRakenskaper()
      .slice(-8)
      .filter((x) => finns(x.nopat) && finns(x.fcff));
    const n = hr.reduce((sum, x) => sum + x.nopat, 0);
    return hr.length >= 3 && n > 0 ? { v: (hr.reduce((sum, x) => sum + x.nopat - x.fcff, 0) / n) * 100, antal: hr.length } : null;
  };
  /** Utfallsåren i räkenskaperna med förvärvsavskrivningarna (EBITA = EBIT + PPA): beloppen under Utgångsläget, och ett år
   *  utan belopp som närmaste år med ett – samma som tabellen. */
  const histRakenskaper = () => {
    const pph = ppaHist();
    return rakenskaperHistorik(histRader(), R.standard.skatt).map((x) => {
      const andel = pph.get(x.ar)?.andel ?? 0;
      if (!(andel > 0) || !finns(x.oms)) return x;
      const p = x.ar === B.ar && finns(B.ppa0) && B.ppa0 > 0 ? B.ppa0 : (andel / 100) * x.oms;
      return { ...x, ppa: -p, ebita: x.ebit + p, avskrOrd: x.avskr + p, nopatA: x.nopat + p * (1 - (x.ebit !== 0 ? -x.skattEbit / x.ebit : 0)) };
    });
  };

  function ritaRakenskaper(r: Resultat) {
    const alla = (form.ownerDocument.getElementById('dcf-alla-ar') as HTMLInputElement | null)?.checked ?? false;
    const hist = histRakenskaper().slice(alla ? -8 : -HIST_AR);
    const prog = r.ar.slice(0, alla ? AR : EGNA_AR);
    const kolumner: { x: Ar; kls: string }[] = [
      ...hist.map((x, i) => ({ x, kls: `utfall${i === hist.length - 1 ? ' sista-utfall' : ''}` })),
      ...prog.map((x) => ({ x: x as Ar, kls: x.t === EGNA_AR + 1 ? 'grupp-start' : '' })),
    ];
    const harBalans = Boolean(B.balans);
    const allaNoll = (f: (x: Ar) => number) => r.ar.every((x) => !finns(f(x)) || Math.abs(f(x)) < 1e-9) && hist.every((x) => !finns(f(x)) || Math.abs(f(x)) < 1e-9);
    const cell = (v: number, typ: RadDef['typ']) => {
      if (!finns(v)) return '–';
      if (typ === 'pct') return fmt(v * 100, 1);
      if (typ === 'ggr') return fmt(v, 1);
      if (typ === 'faktor') return fmt(v, 3);
      if (typ === 'aktie') return fmt(v, dec(v));
      return mkr(v);
    };
    const huvud = `<thead><tr><th scope="col">Miljoner ${esc(rv())}</th>${kolumner
      .map(({ x, kls }) => `<th scope="col" class="num ${kls}">${x.ar}<br><span class="svag">${x.t ? `år ${x.t}` : 'utfall'}</span></th>`)
      .join('')}</tr></thead>`;
    const tabell = (id: string, rader: RadDef[]) =>
      `<div class="tabell-ram"><table class="tabell lang-tabell rakenskap" id="${id}">${huvud}<tbody>${rader
        .filter((d) => !d.dold)
        .map((d) => `<tr class="${d.kls ?? ''}"><th scope="row">${d.namn}</th>${kolumner.map(({ x, kls }) => `<td class="num ${kls}">${cell(d.f(x), d.typ)}</td>`).join('')}</tr>`)
        .join('')}</tbody></table></div>`;
    const andel = (f: (x: Ar) => number) => (x: Ar) => (finns(f(x)) && x.oms > 0 ? f(x) / x.oms : NaN);
    // Förvärvsavskrivningarna för sig: EBITA, PPA och skatten på rörelsen som den räknas.
    const ppa = medPpa(r.serier);
    const skattNamn = ppa && !A.ppa_avdrag ? 'Skatt på EBITA' : 'Skatt på EBIT';
    const resultat: RadDef[] = [
      { namn: 'Omsättning', f: (x) => x.oms, kls: 'summa' },
      { namn: 'Tillväxt, %', f: (x) => x.tillvaxt, typ: 'pct', kls: 'andel' },
      { namn: 'Kostnad för sålda varor', f: (x) => x.kostnadSalda },
      { namn: 'Bruttoresultat', f: (x) => x.brutto, kls: 'summa' },
      { namn: 'Bruttomarginal, %', f: andel((x) => x.brutto), typ: 'pct', kls: 'andel' },
      { namn: 'Rörelsekostnader exkl. avskrivningar', f: (x) => x.rorelsekostnader },
      { namn: 'EBITDA', f: (x) => x.ebitda, kls: 'summa' },
      { namn: 'EBITDA-marginal, %', f: andel((x) => x.ebitda), typ: 'pct', kls: 'andel' },
      { namn: ppa ? 'Avskrivningar exkl. förvärvsavskrivningar' : 'Avskrivningar', f: (x) => (ppa ? x.avskrOrd : x.avskr) },
      { namn: 'EBITA', f: (x) => x.ebita, kls: 'summa', dold: !ppa },
      { namn: 'EBITA-marginal, %', f: andel((x) => x.ebita), typ: 'pct', kls: 'andel', dold: !ppa },
      { namn: 'Förvärvsavskrivningar (PPA)', f: (x) => x.ppa, dold: !ppa },
      { namn: 'EBIT', f: (x) => x.ebit, kls: 'summa' },
      { namn: 'EBIT-marginal, %', f: andel((x) => x.ebit), typ: 'pct', kls: 'andel' },
      { namn: skattNamn, f: (x) => x.skattEbit },
      { namn: 'NOPAT', f: (x) => x.nopat, kls: 'summa' },
      { namn: 'NOPAT före förvärvsavskrivningar', f: (x) => x.nopatA, kls: 'memo', dold: !ppa },
      { namn: 'Finansnetto', f: (x) => x.finansnetto },
      { namn: 'Resultat före skatt', f: (x) => x.ptax, kls: 'summa' },
      { namn: 'Skatt', f: (x) => x.skatt },
      { namn: 'Nettoresultat', f: (x) => x.vinst, kls: 'summa stark' },
      { namn: 'Nettomarginal, %', f: andel((x) => x.vinst), typ: 'pct', kls: 'andel' },
      { namn: `Vinst per aktie, ${esc(rv())}`, f: (x) => x.eps, typ: 'aktie' },
      { namn: 'Skattesköld på finansnettot', f: (x) => x.skatteskold, kls: 'memo' },
    ];
    const balans: RadDef[] = [
      { namn: 'Kassa', f: (x) => x.kassa },
      { namn: 'Övriga omsättningstillgångar', f: (x) => x.ovrigaOt },
      { namn: 'Omsättningstillgångar', f: (x) => x.ot, kls: 'summa' },
      { namn: 'Materiella anläggningstillgångar', f: (x) => x.mat },
      { namn: 'Finansiella anläggningstillgångar', f: (x) => x.fin },
      { namn: 'Immateriella inkl. goodwill', f: (x) => x.imm },
      { namn: 'Övriga anläggningstillgångar', f: (x) => x.ovrigaAt },
      { namn: 'Anläggningstillgångar', f: (x) => x.at, kls: 'summa' },
      { namn: 'Summa tillgångar', f: (x) => x.ta, kls: 'summa stark' },
      { namn: 'Kortfristiga skulder', f: (x) => x.ks },
      { namn: 'Långfristiga skulder', f: (x) => x.ls },
      { namn: 'Summa skulder', f: (x) => x.tl, kls: 'summa' },
      { namn: 'Eget kapital', f: (x) => x.ek, kls: 'summa' },
      { namn: 'Summa skulder och eget kapital', f: (x) => x.tl + x.ek, kls: 'summa stark' },
      { namn: 'Eget kapital via resultatet', f: (x) => x.ekVinst, kls: 'memo' },
      { namn: 'Skillnad mot balansräkningen', f: (x) => x.ekDiff, kls: 'memo' },
      { namn: 'Rörelsekapital', f: (x) => x.nwc, kls: 'avdelare' },
      { namn: 'Investerat kapital', f: (x) => x.ic },
      { namn: ppa ? 'ROIC, % (NOPAT före PPA)' : 'ROIC, %', f: (x) => x.roic, typ: 'pct', kls: 'andel' },
      { namn: 'Nettoskuld', f: (x) => x.nd },
      { namn: 'Nettoskuld/EBITDA, ggr', f: (x) => x.ndEbitda, typ: 'ggr', kls: 'andel' },
    ];
    const utanLeasing = allaNoll((x) => x.leasing);
    const utanSbc = allaNoll((x) => x.sbc);
    const utanForvarv = allaNoll((x) => x.forvarv);
    const kassaflode: RadDef[] = [
      { namn: 'NOPAT', f: (x) => x.nopat },
      { namn: ppa ? '+ Avskrivningar, PPA inräknade' : '+ Avskrivningar', f: (x) => -x.avskr },
      { namn: '+ Övriga rörelseposter', f: (x) => x.ovrigaPoster },
      { namn: '− Ökning av rörelsekapitalet', f: (x) => x.dNwc },
      { namn: utanForvarv ? '− Capex' : '− Capex (utfallet: investeringarna, förvärv inräknade)', f: (x) => x.capex },
      { namn: '− Nya leasingavtal', f: (x) => x.leasing, dold: utanLeasing },
      { namn: '− Förvärv', f: (x) => x.forvarv, dold: utanForvarv },
      { namn: '= FCFF före aktierelaterade ersättningar', f: (x) => x.fcffFore, kls: 'summa', dold: utanSbc },
      { namn: '− Aktierelaterade ersättningar', f: (x) => x.sbc, dold: utanSbc },
      { namn: '= FCFF', f: (x) => x.fcff, kls: 'summa stark' },
      { namn: 'FCF-marginal, %', f: andel((x) => x.fcff), typ: 'pct', kls: 'andel' },
      { namn: 'Återinvestering, % av NOPAT', f: (x) => x.aterinvestering, typ: 'pct', kls: 'andel' },
      { namn: '+ Nya finansiella skulder, netto', f: (x) => x.nyUpplaning },
      { namn: '+ Finansnetto efter skatt', f: (x) => x.finansnettoEfterSkatt },
      { namn: '= FCFE', f: (x) => x.fcfe, kls: 'summa' },
      { namn: '− Utdelning', f: (x) => x.utdelning },
      { namn: '= Kassaöverskott', f: (x) => x.kassaoverskott, kls: 'summa stark' },
      { namn: 'Andel av året som räknas, %', f: (x) => x.andel, typ: 'pct', kls: 'memo', dold: !(r.stub > 0) },
      { namn: 'Diskonteringsfaktor', f: (x) => x.faktor, typ: 'faktor', kls: 'memo' },
      { namn: 'Nuvärde av FCFF', f: (x) => x.pv, kls: 'memo' },
    ];
    $('dcf-resultatrakning')!.innerHTML = tabell('rr', resultat);
    $('dcf-balansrakning')!.innerHTML = `${tabell('br', balans)}${
      harBalans
        ? `<p class="meta">Eget kapital är restposten (tillgångar − skulder); raden under räknar det via resultatet – förra årets plus vinsten minus utdelningen. De skiljer bara när övriga rörelseposter eller aktierelaterade ersättningar går förbi resultaträkningen.</p>`
        : '<p class="meta">Prognosens balansräkning kräver Börsdatas balansräkning för utgångsåret – med egna siffror räknas bara rörelsekapitalet, det investerade kapitalet och nettoskulden.</p>'
    }`;
    $('dcf-kassaflode')!.innerHTML = `${tabell('kf', kassaflode)}
      <p class="meta">Prognosen: FCFF är kassaflödet som värderas${r.stub > 0 && B.dag ? ` – år ${arTal(1)} bara efter värderingsdagen ${esc(kortDatum(B.dag))}` : ''}. Återinvesteringen är den del av NOPAT${ppa ? ' före förvärvsavskrivningarna' : ''} som inte blir FCFF. Ny upplåning = förändringen av de långfristiga skulderna; kassaöverskottet går till kassan och minskar nettoskulden. Utfallsåren: FCFF = kassaflödet från rörelsen + investeringarna, övriga rörelseposter är skillnaden mot det rapporterade kassaflödet från rörelsen och nya finansiella skulder är finansieringskassaflödet utan utdelningen (återköp och emissioner ingår). Räntan ingår där redan i kassaflödet från rörelsen, så finansnettot läggs inte till igen.</p>`;
  }

  // ------------------------------------------------------------ fliken Grafer

  const grafRuta = $('dcf-grafer');
  if (grafRuta) kopplaGrafer(grafRuta);
  function ritaGrafer(r: Resultat) {
    const ruta = grafRuta;
    if (!ruta) return;
    const histAlla = histRakenskaper();
    const hist = histAlla.slice(-8);
    const ar = [...hist.map((x) => String(x.ar)), ...r.ar.map((x) => String(x.ar))];
    const ppa = medPpa(r.serier);
    const arNot = [...hist.map(() => 'utfall'), ...r.ar.map((x) => `år ${x.t}`)];
    const v = (f: (x: Ar) => number) => [...hist.map(f), ...r.ar.map((x) => f(x as Ar))].map((x) => (finns(x) ? x : null));
    const bas = { ar, arNot, utfall: hist.length };
    const andel = (f: (x: Ar) => number) => (x: Ar) => (x.oms > 0 ? f(x) / x.oms : NaN);
    // Värdeskapandet i HOLT:s anda – ROIC mot WACC, ekonomisk vinst, ROIC i delar (marginal × kapitalomsättning) och
    // tillväxten i omsättning och investerat kapital. Det genomsnittliga investerade kapitalet räknas ur två år i rad
    // över hela kedjan utfall → prognos, så att första prognosåret får utgångsårets kapital som året före.
    const kedja: Ar[] = [...histAlla, ...(r.ar as Ar[])];
    const forra = (i: number) => (i > 0 && finns(kedja[i - 1].ic) && kedja[i - 1].ic > 0 ? kedja[i - 1].ic : NaN);
    const snittIk = kedja.map((x, i) => (finns(x.ic) && x.ic > 0 && finns(forra(i)) ? (x.ic + forra(i)) / 2 : NaN));
    const ikTillvaxt = kedja.map((x, i) => (finns(x.ic) && finns(forra(i)) ? x.ic / forra(i) - 1 : NaN));
    const fran = histAlla.length - hist.length;
    const vk2 = (f: (x: Ar, i: number) => number) => kedja.slice(fran).map((x, i) => f(x, i + fran)).map((x) => (finns(x) ? x : null));
    const nopatNamn = ppa ? 'NOPAT före förvärvsavskrivningar' : 'NOPAT';
    const grupp = (rubrik: string, text: string) => `<h3 class="graf-grupp">${esc(rubrik)}<span>${esc(text)}</span></h3>`;
    const varde: Graf[] = [
      {
        id: 'g-roic',
        titel: 'ROIC mot WACC',
        under: `${nopatNamn} i procent av genomsnittligt investerat kapital – över WACC skapar tillväxten värde`,
        ...bas,
        enhet: 'procent',
        serier: [{ namn: 'ROIC', typ: 'stapel', farg: FARG.prognos, varden: v((x) => x.roic) }],
        referens: { namn: 'WACC', varde: r.wacc },
        not: hist.length ? 'Dagens WACC läggs också över utfallsåren.' : undefined,
      },
      {
        id: 'g-ep',
        titel: 'Ekonomisk vinst',
        under: `miljoner ${rv()} – (ROIC − WACC) × genomsnittligt investerat kapital: det NOPAT som blir över när kapitalet fått sin ränta`,
        ...bas,
        enhet: 'belopp',
        serier: [{ namn: 'Ekonomisk vinst', typ: 'stapel', farg: FARG.prognos, varden: vk2((x, i) => (finns(x.roic) ? (x.roic - r.wacc) * snittIk[i] : NaN)) }],
        not: 'Under noll tjänar bolaget mindre på kapitalet än det kostar – då förstör tillväxt värde, hur snabb den än är.',
      },
    ];
    const roicDelar: Graf[] = [
      {
        id: 'g-nopatmarg',
        titel: 'Marginal efter skatt',
        under: `${nopatNamn} i procent av omsättningen – ROIC:s första faktor`,
        ...bas,
        enhet: 'procent',
        serier: [{ namn: 'NOPAT-marginal', typ: 'stapel', farg: FARG.prognos, varden: v(andel((x) => x.nopatA)) }],
      },
      {
        id: 'g-turns',
        titel: 'Kapitalomsättning',
        under: 'gånger – omsättningen delad med genomsnittligt investerat kapital: ROIC:s andra faktor',
        ...bas,
        enhet: 'ggr',
        serier: [{ namn: 'Omsättning / investerat kapital', typ: 'stapel', farg: FARG.prognos, varden: vk2((x, i) => (x.oms > 0 ? x.oms / snittIk[i] : NaN)) }],
        not: 'Investerat kapital = anläggningstillgångar + rörelsekapital. Faller omsättningen per krona kapital måste marginalen stiga för att hålla ROIC uppe.',
      },
    ];
    const tillvaxt: Graf[] = [
      {
        id: 'g-tillvaxt',
        titel: 'Tillväxt i omsättning och investerat kapital',
        under: 'procent per år – växer kapitalet snabbare än omsättningen faller kapitalomsättningen',
        ...bas,
        enhet: 'procent',
        serier: [
          { namn: 'Omsättningstillväxt', typ: 'stapel', farg: FARG.prognos, varden: v((x) => x.tillvaxt) },
          { namn: 'Tillväxt i investerat kapital', typ: 'linje', farg: FARG.andra, varden: vk2((_, i) => ikTillvaxt[i]) },
        ],
        not: hist.length ? 'Utfallets omsättningstillväxt är nominell och förvärv inräknade.' : undefined,
      },
      {
        id: 'g-aterinv',
        titel: 'Återinvestering och hållbar tillväxt',
        under: `återinvesteringen i procent av ${nopatNamn}, och tillväxten den räcker till: återinvestering × ROIC`,
        ...bas,
        enhet: 'procent',
        serier: [
          { namn: 'Återinvestering, % av NOPAT', typ: 'stapel', farg: FARG.prognos, varden: v((x) => (finns(x.aterinvestering) && Math.abs(x.aterinvestering) <= 2 ? x.aterinvestering : NaN)) },
          { namn: 'Hållbar tillväxt', typ: 'linje', farg: FARG.andra, varden: v((x) => (finns(x.aterinvestering) && finns(x.roic) && Math.abs(x.aterinvestering) <= 2 ? x.aterinvestering * x.roic : NaN)) },
        ],
        not: 'Ett bolag som växer snabbare än återinvesteringen × ROIC lever på kapital det redan har – eller på att ROIC stiger. År där återinvesteringen överstiger 200 % av NOPAT (stora förvärv eller nästan ingen vinst) utelämnas.',
      },
    ];
    const grafer: Graf[] = [
      { id: 'g-oms', titel: 'Omsättning', under: `miljoner ${rv()}`, ...bas, enhet: 'belopp', serier: [{ namn: 'Omsättning', typ: 'stapel', farg: FARG.prognos, varden: v((x) => x.oms) }] },
      {
        id: 'g-marg',
        titel: 'Marginaler',
        under: `${ppa ? 'EBITA, EBIT' : 'EBIT'} och fritt kassaflöde till företaget i procent av omsättningen`,
        ...bas,
        enhet: 'procent',
        serier: [
          ...(ppa ? [{ namn: 'EBITA-marginal', typ: 'linje' as const, farg: FARG.ljus, varden: v(andel((x) => x.ebita)) }] : []),
          { namn: 'EBIT-marginal', typ: 'linje', farg: FARG.prognos, varden: v(andel((x) => x.ebit)) },
          { namn: 'FCF-marginal', typ: 'linje', farg: FARG.andra, varden: v(andel((x) => x.fcff)) },
        ],
        not: hist.length ? 'Utfallets fria kassaflöde är kassaflödet från rörelsen plus investeringarna – förvärv inräknade.' : undefined,
      },
      {
        id: 'g-fcf',
        titel: 'Fritt kassaflöde och NOPAT',
        under: `miljoner ${rv()} – det NOPAT som inte blir kassaflöde återinvesteras`,
        ...bas,
        enhet: 'belopp',
        serier: [
          { namn: 'FCFF', typ: 'stapel', farg: FARG.prognos, varden: v((x) => x.fcff) },
          { namn: 'NOPAT', typ: 'linje', farg: FARG.andra, varden: v((x) => x.nopat) },
        ],
        not: hist.length ? 'Utfallets FCFF: kassaflödet från rörelsen plus investeringarna, förvärv inräknade.' : undefined,
      },
      {
        id: 'g-nd',
        titel: 'Nettoskuld/EBITDA',
        under: 'gånger – under noll är nettokassa',
        ...bas,
        enhet: 'ggr',
        serier: [{ namn: 'Nettoskuld/EBITDA', typ: 'linje', farg: FARG.prognos, varden: v((x) => x.ndEbitda) }],
        not: B.balans ? undefined : 'Utan Börsdatas balansräkning följer nettoskulden bara kassaöverskottet.',
      },
    ];
    const perAktie = (x: number) => (x / B.aktier) * B.fx;
    // Bryggposterna: en post med sitt namn, flera som en.
    const poster = BRYGGA.filter((x) => finns(B.brygga?.[x.k]) && B.brygga![x.k] !== 0);
    const bryggNamn = poster.length === 1 ? poster[0].namn : 'Minoriteter m.m.';
    const p15 = r.ar.slice(0, 5).reduce((s, x) => s + x.pv, 0);
    const p615 = r.ar.slice(5).reduce((s, x) => s + x.pv, 0);
    const bredd = ruta.clientWidth;
    const kol = bredd >= 760 ? 2 : 1;
    ruta.dataset.kol = String(kol);
    const W = Math.max(280, Math.floor((bredd - (kol - 1) * 28) / kol));
    ruta.innerHTML =
      ritaVattenfall(
        {
          id: 'g-varde',
          titel: 'Värdet per aktie i delar',
          under: `${vk()} per aktie – nuvärdena, terminalvärdet och nettoskulden${r.brygga !== 0 ? ' och de andra posterna till aktievärdet' : ''}${B.dag && r.stub > 0 ? `, per ${kortDatum(B.dag)}` : ''}`,
          steg: [
            { namn: 'Nuvärde år 1–5', varde: perAktie(p15), farg: FARG.prognos },
            { namn: 'Nuvärde år 6–15', varde: perAktie(p615), farg: FARG.ljus },
            { namn: 'Terminalvärdet', varde: perAktie(r.pvTerminal), farg: FARG.andra },
            { namn: B.nettoskuld >= 0 ? '− Nettoskuld' : '+ Nettokassa', varde: perAktie(-B.nettoskuld), farg: FARG.utfall },
            ...(r.brygga !== 0 ? [{ namn: `${r.brygga < 0 ? '−' : '+'} ${bryggNamn}`, varde: perAktie(r.brygga), farg: FARG.utfall }] : []),
            { namn: 'Värde per aktie', varde: r.vardeKurs, farg: FARG.bläck, summa: true },
          ],
          kurs: B.kurs,
          enhet: vk(),
          not: `Kursen ${fmt(B.kurs, dec(B.kurs))} ${vk()} – ${r.uppsida >= 0 ? 'uppsida' : 'nedsida'} ${pctT(r.uppsida)}.`,
          bred: true,
        },
        Math.max(280, Math.min(bredd, 760)),
      ) +
      grupp('Skapar bolaget värde?', 'Bara ett bolag som tjänar mer på kapitalet än det kostar skapar värde när det växer.') +
      varde.map((g) => ritaGraf(g, W)).join('') +
      grupp('Varifrån kommer ROIC?', 'ROIC = marginal efter skatt × kapitalomsättning – samma avkastning kan komma från hög marginal eller från lite kapital.') +
      roicDelar.map((g) => ritaGraf(g, W)).join('') +
      grupp('Hur snabbt växer bolaget – och investerar det?', 'Värde över tid kräver både avkastning över WACC och ett kapital som växer.') +
      tillvaxt.map((g) => ritaGraf(g, W)).join('') +
      grupp('Räkenskaperna', 'Omsättningen, marginalerna, kassaflödet och skuldsättningen år för år.') +
      grafer.map((g) => ritaGraf(g, W)).join('');
  }
  let storlek = 0;
  window.addEventListener('resize', () => {
    radHojd();
    window.clearTimeout(storlek);
    storlek = window.setTimeout(() => {
      if (flik === 'grafer' && senaste?.r.giltig) {
        ritaGrafer(senaste.r);
        ritaMultipelGrafer(senaste.r);
      } else inaktuella.add('grafer');
    }, 150);
  });

  // ------------------------------------------------------------ sparade

  function ritaSparade() {
    const el = $('dcf-sparade')!;
    if (!sparade.length) {
      el.innerHTML = '<p class="meta">Ingen sparad DCF för bolaget än. Varje sparad DCF blir ett inlägg i dagboken; den senaste är bolagets.</p>';
      return;
    }
    el.innerHTML = `
      <div class="tabell-ram"><table class="tabell">
        <thead><tr><th scope="col">Sparad</th><th scope="col" class="num">Värde</th><th scope="col" class="num">Kurs då</th><th scope="col" class="num">Uppsida då</th><th scope="col" class="num">Tillväxt år 1–5 · 6–10</th><th scope="col" class="num">EBIT-marg. år 1 → 10</th><th scope="col" class="num">Krav</th><th scope="col" class="num">g</th><th scope="col" class="num">Målkurs</th><th scope="col"><span class="dold">Öppna</span></th></tr></thead>
        <tbody>${sparade
          .map((s, i) => {
            const k = iKorthet(s.antaganden, basFor(s));
            return `<tr>
              <td>${s.lokal ? esc(s.datumText) : `<a href="${esc(s.href)}">${esc(s.datumText)}</a>`}${i === 0 ? ' <span class="svag">gäller</span>' : ''}</td>
              <td class="num">${vardeTextMed(s.resultat.varde, s.bas.kursvaluta)}</td>
              <td class="num">${fmt(s.bas.kurs, dec(s.bas.kurs))}</td>
              <td class="num ${klass(s.resultat.uppsida)}">${finns(s.resultat.uppsida) ? `${s.resultat.uppsida > 0 ? '+' : ''}${fmt(s.resultat.uppsida, 1)} %` : '–'}</td>
              <td class="num">${fmt(k.tillvaxt15, 1)} · ${fmt(k.tillvaxt610, 1)} %</td>
              <td class="num">${talA(k.marginal1)} → ${talA(k.marginal10)} %${s.antaganden.drivare === 'ebita' ? ' <span class="svag">EBITA</span>' : ''}</td>
              <td class="num">${procA(s.antaganden.avkastningskrav)}</td>
              <td class="num">${procA(s.antaganden.g)}</td>
              <td class="num">${s.malkurs != null ? vardeTextMed(s.malkurs, s.valuta ?? '') : '–'}</td>
              <td><button type="button" class="litenknapp" data-gor="oppna" data-id="${esc(s.id)}">Öppna</button></td>
            </tr>${s.text && !/^DCF: /.test(s.text) ? `<tr class="kommentar-rad"><td colspan="10" class="svag">${esc(s.text.length > 400 ? `${s.text.slice(0, 400)} …` : s.text)}</td></tr>` : ''}`;
          })
          .join('')}</tbody>
      </table></div>`;
  }

  function ritaMalkursNu() {
    const el = $('dcf-malkurs-nu');
    if (!el) return;
    el.innerHTML = D.malkurs
      ? `Bolagets målkurs nu: <a href="${esc(D.malkurs.href)}">${vardeTextMed(D.malkurs.kurs, D.malkurs.valuta)}</a> (${esc(D.malkurs.kalla)} ${esc(D.malkurs.datum)}). Sparar du värdet som målkurs blir det bolagets senaste – på bolagssidan, i Se över och på Möjlighetstavlan.`
      : 'Ingen målkurs satt för bolaget. Sparar du värdet som målkurs syns det på bolagssidan, i Se över och på Möjlighetstavlan.';
  }

  // ------------------------------------------------------------ händelserna

  let vantar = 0;
  /** Claudes rad ritas om efter varje ändring (kopplas längre ned, när underlaget går att räkna). */
  let claudeRita: () => void = () => {};
  function uppdatera(fran_: 'form' | 'kod') {
    const fel = fran_ === 'form' ? lasForm() : [];
    if (fran_ === 'kod') skrivForm();
    berakna(fel);
    // Antagandena med egna värden på andra år än ankaråren visas med alla år.
    if (arLage === 'ankar' && !ankarGar()) arLage = 'alla';
    ritaArLage();
    ritaResultat();
    ritaTabell();
    ritaInfo();
    ritaPaneler();
    ritaLage();
    uppdateraMalkurs(false);
    claudeRita();
    ritaHoger();
    if (fran_ === 'form') {
      window.clearTimeout(vantar);
      vantar = window.setTimeout(() => {
        efterAndring();
        ritaLage();
      }, 400);
    }
  }

  form.addEventListener('input', () => uppdatera('form'));
  form.addEventListener('change', () => uppdatera('form'));
  form.addEventListener('submit', (e) => e.preventDefault());

  // Tabellen som ett kalkylark: Enter och pilarna upp och ned flyttar en rad, och en rad (eller flera) inklistrad ur
  // Excel fyller åren åt höger.
  const synligaRader = () => RADER.filter((x) => form.querySelector<HTMLElement>(`tbody[data-grupp="${x.grupp}"]`)?.dataset.oppen !== 'false');
  form.addEventListener('keydown', (e) => {
    const f = e.target as HTMLInputElement;
    const m = /^([a-z]+)-(\d+)$/.exec(f.name ?? '');
    if (!m || !['ArrowUp', 'ArrowDown', 'Enter'].includes(e.key)) return;
    const rader = synligaRader();
    const i = rader.findIndex((x) => x.d === m[1]);
    const j = e.key === 'ArrowUp' || (e.key === 'Enter' && e.shiftKey) ? i - 1 : i + 1;
    e.preventDefault();
    const mal = rader[j] ? falt(`${rader[j].d}-${m[2]}`) : null;
    if (mal) {
      mal.focus();
      mal.select();
    }
  });
  form.addEventListener('paste', (e) => {
    const f = e.target as HTMLInputElement;
    const m = /^([a-z]+)-(\d+)$/.exec(f.name ?? '');
    if (!m) return;
    const text = e.clipboardData?.getData('text') ?? '';
    const celler = text
      .replace(/\r/g, '')
      .split('\n')
      .filter((x) => x.trim() !== '')
      .map((x) => x.split('\t'));
    if (celler.length <= 1 && (celler[0]?.length ?? 0) <= 1) return;
    e.preventDefault();
    const rader = synligaRader();
    const i0 = rader.findIndex((x) => x.d === m[1]);
    const t0 = Number(m[2]);
    celler.forEach((rad, i) => {
      const info = rader[i0 + i];
      if (!info) return;
      rad.forEach((c, j) => {
        const el = t0 + j <= EGNA_AR ? falt(`${info.d}-${t0 + j}`) : null;
        if (el) el.value = c.trim();
      });
    });
    uppdatera('form');
  });

  // Grupperna som fälls ihop: öppna från början när de har egna värden.
  for (const knapp of form.querySelectorAll<HTMLButtonElement>('[data-grupp-knapp]')) {
    const tb = knapp.closest('tbody')!;
    const satt = (oppen: boolean) => {
      tb.dataset.oppen = String(oppen);
      knapp.setAttribute('aria-expanded', String(oppen));
    };
    const id = knapp.dataset.gruppKnapp as GruppId;
    if (RADER.some((x) => x.grupp === id && A[x.d].some((v) => v != null && (id !== 'ovrigt' || v !== 0)))) satt(true);
    knapp.addEventListener('click', () => satt(tb.dataset.oppen === 'false'));
  }
  $<HTMLInputElement>('dcf-alla-ar')?.addEventListener('change', () => senaste?.r.giltig && ritaRakenskaper(senaste.r));

  // Spara-rutan: öppnas från högerspalten (eller raden som står kvar), och av adressen #spara.
  const sparaDialog = $<HTMLDialogElement>('spara');
  function oppnaSpara() {
    if (!sparaDialog) return;
    uppdateraMalkurs(false);
    ritaMalkursNu();
    if (typeof sparaDialog.showModal === 'function') {
      if (!sparaDialog.open) sparaDialog.showModal();
    } else sparaDialog.setAttribute('open', '');
    sparaDialog.querySelector<HTMLElement>('textarea')?.focus();
  }
  sparaDialog?.addEventListener('click', (e) => {
    // Ett klick utanför rutan (på bakgrunden) stänger den.
    if (e.target === sparaDialog) sparaDialog.close();
  });

  rot.addEventListener('click', (e) => {
    const knapp = (e.target as HTMLElement).closest<HTMLElement>('[data-gor]');
    if (!knapp) return;
    const gor = knapp.dataset.gor;
    if (gor === 'spara-oppna') {
      oppnaSpara();
      return;
    }
    if (gor === 'spara-stang') {
      sparaDialog?.close();
      return;
    }
    scenarioInfo = null;
    if (gor === 'slang' || gor === 'aterstall') {
      A = structuredClone(ref.A);
      B = structuredClone(ref.B);
    } else if (gor === 'forslag' && D.bas) {
      A = structuredClone(D.forslag);
      B = structuredClone(D.bas);
    } else if (gor === 'rulla' && D.bas) {
      // Förvärvsavskrivningarna följer med: senaste helårets belopp blir ett år före, och raden PPA behåller sin nivå år 1.
      // Bara de tolv åren före det nya helåret, som Workern tar emot.
      const nyttAr = D.bas.ar;
      const hist = Object.fromEntries(
        Object.entries({ ...(B.ppa_hist ?? {}), ...(finns(B.ppa0) && B.ppa0 > 0 ? { [String(B.ar)]: B.ppa0 } : {}) }).filter(
          ([ar]) => Number(ar) >= nyttAr - 12 && Number(ar) < nyttAr,
        ),
      );
      const ppaAr1 = serier(A, B).ppa[0];
      A = rullaFram(A, D.bas.ar - B.ar);
      if (!A.ppa.some((x) => x != null) && ppaAr1 > 0) A.ppa[0] = Math.round(ppaAr1 * 100) / 100;
      B = { ...structuredClone(D.bas), ...(Object.keys(hist).length ? { ppa_hist: hist } : {}) };
    } else if (gor === 'oppna') {
      const s = sparade.find((x) => x.id === knapp.dataset.id);
      if (!s) return;
      A = normalisera(structuredClone(s.antaganden));
      B = basFor(s);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (gor === 'senaste' && D.senaste) {
      // Nettoskulden och aktierna per senaste rapporten, med dess balansdag som värderingsdag.
      if (finns(D.senaste.nd)) B.nettoskuld = D.senaste.nd;
      if (finns(D.senaste.aktier)) B.aktier = D.senaste.aktier;
      if (D.senaste.slut) B.dag = D.senaste.slut;
    } else if (gor === 'helar' && D.helar) {
      // Per helåret, som Excel-modellen: helårets nettoskuld och aktier, hela år 1.
      if (D.helar.nd != null) B.nettoskuld = D.helar.nd;
      if (D.helar.aktier != null) B.aktier = D.helar.aktier;
      B.dag = D.helar.slut ?? B.slut ?? null;
    } else if (gor === 'borsdata' && D.bas) {
      // Utgångsläget ur Börsdata; samma helår: värderingsdagen, nettoskulden, aktierna, PPA och bryggan står kvar.
      B =
        B.ar === D.bas.ar
          ? { ...structuredClone(D.bas), nettoskuld: B.nettoskuld, aktier: B.aktier, dag: B.dag, brygga: B.brygga, ppa0: B.ppa0, ...(B.ppa_hist ? { ppa_hist: B.ppa_hist } : {}) }
          : structuredClone(D.bas);
    } else if (gor === 'tom-rad') {
      // Tömmer år 2–10 i en rad – den följer år 1 igen.
      const d = knapp.dataset.d as Drivare;
      A[d] = [A[d][0], ...Array.from({ length: EGNA_AR - 1 }, () => null)];
    } else return;
    if (kalla.typ !== 'utkast') kalla = { typ: 'utkast', tid: new Date().toISOString() };
    uppdatera('kod');
    efterAndring();
    ritaLage();
  });

  // ------------------------------------------------------------ sparandet

  const somMalkurs = sparaForm.elements.namedItem('som_malkurs') as HTMLInputElement;
  const malkursFalt = sparaForm.elements.namedItem('malkurs') as HTMLInputElement;
  const status = $('dcf-spara-status')!;
  const avrundaMal = (x: number) => (Math.abs(x) >= 100 ? Math.round(x) : Math.abs(x) >= 10 ? Math.round(x * 10) / 10 : Math.round(x * 100) / 100);
  let malkursRord = false;
  function uppdateraMalkurs(tvinga: boolean) {
    malkursFalt.disabled = !somMalkurs.checked;
    if (somMalkurs.checked && senaste?.r.giltig && (tvinga || !malkursRord)) malkursFalt.value = ut(avrundaMal(senaste.r.vardeKurs), 2);
    if (!somMalkurs.checked) malkursFalt.value = '';
  }
  somMalkurs.addEventListener('change', () => {
    malkursRord = false;
    uppdateraMalkurs(true);
    if (somMalkurs.checked) malkursFalt.focus();
  });
  malkursFalt.addEventListener('input', () => (malkursRord = true));

  sparaForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fel = lasForm();
    berakna(fel);
    status.classList.remove('spara-status--fel');
    const visaFel = (t: string) => {
      status.textContent = t;
      status.classList.add('spara-status--fel');
    };
    if (fel.length) return visaFel(`Rätta först: ${fel.join(', ')}.`);
    if (!senaste?.r.giltig) return visaFel('Modellen går inte att räkna – rätta utgångsläget eller antagandena först.');
    const id = D.ny ? slug(namn) : D.id;
    if (!id) return visaFel('Skriv bolagets namn under Utgångsläget.');
    let mk: number | null = null;
    if (somMalkurs.checked) {
      mk = las(malkursFalt.value);
      if (!finns(mk) || mk <= 0) return visaFel('Målkursen ska vara ett tal över noll.');
    }
    const { r, o } = senaste;
    const text = ((sparaForm.elements.namedItem('text') as HTMLTextAreaElement).value ?? '').trim();
    const utfall = Object.fromEntries(Object.entries(B.utfall ?? {}).filter(([, v]) => finns(v)));
    const bas = {
      ar: B.ar,
      omsattning: B.omsattning,
      rorelsekapital: B.rorelsekapital,
      investerat: B.investerat,
      nettoskuld: B.nettoskuld,
      aktier: B.aktier,
      kurs: B.kurs,
      fx: B.fx,
      rapportvaluta: B.rapportvaluta,
      kursvaluta: B.kursvaluta,
      kalla: B.kalla,
      period: `FY ${B.ar}`,
      // Värderingsdagen (nettoskuldens balansdag) och helårets slut; helårets nettoskuld för räkenskaperna.
      ...(B.slut ? { slut: B.slut } : {}),
      dag: B.dag ?? null,
      ...(finns(B.nettoskuld0) && B.dag && B.slut && B.dag > B.slut ? { nettoskuld0: B.nettoskuld0 } : {}),
      ...(finns(B.ppa0) && B.ppa0 > 0 ? { ppa0: B.ppa0 } : {}),
      ...(B.ppa_hist && Object.keys(B.ppa_hist).length ? { ppa_hist: B.ppa_hist } : {}),
      ...(B.brygga && Object.keys(B.brygga).length ? { brygga: B.brygga } : {}),
      ...(Object.keys(utfall).length ? { utfall } : {}),
      ...(B.balans ? { balans: B.balans } : {}),
    };
    const resultat = {
      varde: r.vardeKurs,
      uppsida: r.uppsida * 100,
      wacc: r.wacc * 100,
      ...(finns(o?.wacc?.ke) ? { irr: o!.wacc!.ke } : {}),
      tv_andel: r.tvAndel * 100,
    };
    const knapp = sparaForm.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    knapp.disabled = true;
    status.textContent = 'Sparar …';
    try {
      const svar = await fetch('/api/dagbok', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          typ: 'dcf',
          datum: idag(),
          bolag: [id],
          namn: D.ny ? namn : D.namn,
          ...(ticker ? { ticker } : {}),
          antaganden: A,
          bas,
          resultat,
          ...(mk ? { malkurs: mk, valuta: B.kursvaluta } : {}),
          ...(text ? { text } : {}),
        }),
      });
      const j = await svar.json().catch(() => ({}));
      if (!svar.ok) throw new Error(j.fel || `Servern svarade ${svar.status}.`);
      const tid = new Date().toISOString();
      const ny: Sparad = {
        id: j.id ?? `lokal-${tid}`,
        datum: idag(),
        datumText: `${kortDag(idag())} ${idag().slice(0, 4)}`,
        skriven: tid,
        antaganden: structuredClone(A),
        bas: { ...bas, roic0: B.roic0 ?? null },
        resultat: { ...resultat, varde: Math.round(resultat.varde * 100) / 100, uppsida: Math.round(resultat.uppsida * 10) / 10 },
        malkurs: mk,
        valuta: mk ? B.kursvaluta : null,
        text: text || 'DCF: sparad på sidan.',
        href: j.id ? `/dagbok/#${j.id}` : '/dagbok/',
        lokal: true,
      };
      skrivLager(SPARADE, D.ny ? id : nyckel, { sparad: ny, tid });
      skrivLager<Utkast>(UTKAST, nyckel, null);
      if (!D.ny) {
        sparade.unshift(ny);
        scenarioInfo = null;
        sattTill({ typ: 'sparad', sparad: ny }, A, B);
        ritaSparade();
        if (mk) D.malkurs = { kurs: mk, valuta: B.kursvaluta, datum: ny.datumText, kalla: 'DCF', href: ny.href };
        ritaMalkursNu();
      }
      ritaLage();
      status.innerHTML = D.ny
        ? `Sparad ${esc(kortTid(tid))}. Sidan <a href="/dcf/${esc(id)}/">/dcf/${esc(id)}/</a> finns när sajten byggts om – ett par minuter.${ticker ? ' Med tickern hämtar kursjobbet Börsdatas årsrapporter vid nästa körning.' : ''}`
        : `Sparad ${esc(kortTid(tid))} i dagboken${mk ? ` – och som målkurs ${esc(vardeTextMed(mk, B.kursvaluta))}` : ''}. Syns i listorna när sajten byggts om.`;
      (sparaForm.elements.namedItem('text') as HTMLTextAreaElement).value = '';
    } catch (err) {
      visaFel(`Gick inte att spara: ${(err as Error).message}`);
    } finally {
      knapp.disabled = false;
    }
  });

  // ------------------------------------------------------------ Claudes granskning

  /** Underlaget till Claudes granskning (prompter/dcf-granskning.md): historiken och Börsdatas rader, antagandena som
   *  modellen räknar med och de rutor jag fyllt i, resultatet, tornadon, den omvända DCF:n och sidans egna kontroller. */
  function granskningsUnderlag(): Record<string, unknown> | null {
    if (!senaste?.r.giltig) return null;
    const { r, o } = senaste;
    const s = r.serier;
    const t = (x: number | null | undefined, d = 2) => (finns(x) ? Math.round(x * 10 ** d) / 10 ** d : null);
    const tio = (v: number[]) => v.slice(0, EGNA_AR).map((x) => t(x));
    const kort = (x: Record<string, unknown>) => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== null && v !== undefined));
    const drivare = ['tillvaxt', 'ebitda', 'marginal', 'ppa', 'capex', 'forvarv', 'rorelsekapital', 'skatt', 'ovriga', 'sbc', 'leasing'] as const;
    // Sidans egna kontroller, som de står under Värdering (ritas här, så att de gäller antagandena just nu).
    ritaRimlighet(r);
    const rimlighet = [...document.querySelectorAll('#dcf-rimlighet li')].map((li) => (li.textContent ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean);
    const torn = tornado(A, B, chocker).map((x) => ({ drivare: x.id === 'marginal' ? `${margNamn()}-marginal` : x.namn, chock_pe: x.storlek, lagre: t(x.lag), hogre: t(x.hog) }));
    const ar = (i: number) => r.ar[i];
    const pph = ppaHist(s);
    return {
      bolag: kort({ id: D.id, namn, ticker: ticker || null, sektor: D.sektor, rapportvaluta: B.rapportvaluta, kursvaluta: B.kursvaluta, belopp: `miljoner ${B.rapportvaluta}` }),
      kurs: kort({ kurs: t(B.kurs), datum: D.kurs?.datum ?? null }),
      utgangslage: kort({
        helar: B.ar,
        omsattning: t(B.omsattning, 1),
        nettoskuld: t(B.nettoskuld, 1),
        aktier_miljoner: t(B.aktier, 3),
        vardedag: B.dag ?? null,
        ppa_senaste_helar: t(B.ppa0, 1),
        ppa_aren_fore: B.ppa_hist ?? null,
        brygga: B.brygga ?? null,
      }),
      // Bolagets egna rader om nettoskuld och leasing – för att avgöra om Börsdatas nettoskuld har leasingskulderna med.
      ...(D.leasingRapport ? { leasing_i_rapporten: D.leasingRapport } : {}),
      historik: historik().map((h) =>
        kort({
          ar: h.ar,
          omsattning: t(h.oms, 1),
          tillvaxt: t(h.tillvaxt, 1),
          ebitda_marginal: t(h.ebitda, 1),
          ebit_marginal: t(h.marginal, 1),
          ...(() => {
            // EBITA = EBIT + förvärvsavskrivningarna – ifyllda under Utgångsläget eller uppskattade som närmaste år.
            const p = pph.get(h.ar);
            return p && p.andel > 0 ? { ebita_marginal: t(finns(h.marginal) ? h.marginal + p.andel : null, 1), ppa: t(p.andel, 2), ppa_uppskattad: !p.ifylld } : {};
          })(),
          avskrivningar: t(h.avskrivningar, 1),
          investeringar: t(h.capex, 1),
          rorelsekapital: t(h.rorelsekapital, 1),
          skatt: t(h.skatt, 1),
          roic: t(h.roic, 1),
          aterinvestering: t(h.aterinvestering, 0),
          fcf_marginal: t(h.fcfMarginal, 1),
          nettoskuld_ebitda: t(h.ndEbitda, 1),
          ev_ebit: t(h.evebit, 1),
        }),
      ),
      rader: D.rader.filter((x) => x.ar <= B.ar).map((x) => kort({ ...x, slut: undefined })),
      rader_falt:
        'miljoner: oms omsättning, brutto bruttoresultat, ebitda, ebit, ptax resultat före skatt, vinst nettoresultat, imm immateriella, mat materiella och fin finansiella anläggningstillgångar, at anläggningstillgångar, kassa, ot omsättningstillgångar, ta summa tillgångar, ek eget kapital, ls långfristiga och ks kortfristiga skulder, nd nettoskuld, cfo kassaflöde från rörelsen, cfi från investeringar, cff från finansieringen; aktier i miljoner, eps och utd per aktie, pe och evebit multiplar på årets snittkurs',
      antaganden: {
        marginalrad: margNamn(),
        ppa_avdragsgill: A.ppa_avdrag,
        ar: Array.from({ length: EGNA_AR }, (_, i) => B.ar + i + 1),
        drivare: Object.fromEntries(drivare.map((d) => [d, tio(s[d])])),
        ifyllda: Object.fromEntries(RADER.filter((x) => A[x.d].some((v) => v != null)).map((x) => [x.d, A[x.d].map((v) => (v == null ? null : t(v)))])),
        avkastningskrav: A.avkastningskrav,
        laneranta: A.laneranta,
        g: A.g,
        terminal: A.terminal,
        terminal_roic: t(r.terminalRoic * 100, 1),
        terminal_roic_ifylld: A.terminal_roic,
        mitt_ar: A.mitt_ar,
      },
      resultat: kort({
        varde_per_aktie: t(r.vardeKurs),
        uppsida_procent: t(r.uppsida * 100, 1),
        implicit_avkastning: t(o?.wacc?.ke, 1),
        wacc: t(r.wacc * 100, 2),
        terminalvarde_andel_av_ev: t(r.tvAndel * 100, 0),
        ev: t(r.ev, 0),
        ev_marknad: t(r.evMarknad, 0),
        ev_ebit_ar15: t(r.evEbit15, 1),
        ev_ebitda_ar15: t(r.evEbitda15, 1),
        fcff_nopat_ar15: t(r.fcffNopat15),
        terminal_fcff: t(r.terminalFcff, 0),
        fcff_ar15: t(ar(AR - 1)?.fcff, 0),
        roic: { ar1: t(ar(0)?.roic * 100, 1), ar5: t(ar(4)?.roic * 100, 1), ar10: t(ar(EGNA_AR - 1)?.roic * 100, 1), ar15: t(ar(AR - 1)?.roic * 100, 1) },
        aterinvestering: { ar1: t(ar(0)?.aterinvestering * 100, 0), ar5: t(ar(4)?.aterinvestering * 100, 0), ar10: t(ar(EGNA_AR - 1)?.aterinvestering * 100, 0), ar15: t(ar(AR - 1)?.aterinvestering * 100, 0) },
      }),
      tornado: torn,
      omvand: o
        ? kort({
            tillvaxt: o.tillvaxt ? { skift_pe: t(o.tillvaxt.skift, 1), snitt_ar1_5: t(o.tillvaxt.snitt5, 1), snitt_ar1_15: t(o.tillvaxt.snitt15, 1) } : null,
            marginal: o.marginal ? { skift_pe: t(o.marginal.skift, 1), ar1: t(o.marginal.ar1, 1), ar15: t(o.marginal.ar15, 1) } : null,
            wacc: o.wacc ? { wacc: t(o.wacc.wacc, 2), avkastningskrav: t(o.wacc.ke, 2) } : null,
            g: t(o.g, 2),
            mina: o.mina,
          })
        : null,
      rimlighet,
    };
  }

  /** Claudes förslag i rutorna: en drivare år 1, 2, 3 … (resten följer året före), ett fält, terminalmetoden. */
  function anvandForslag(p: Punkt): string | null {
    const v = p.nya_varden;
    const d = ANVANDBARA[p.id];
    if (d) {
      const [lo, hi] = GRANSER[d] ?? [-1e9, 1e9];
      if (!v.length || v.some((x) => x < lo || x > hi)) return `Förslaget ligger utanför gränserna för raden (${lo}–${hi}).`;
      A[d] = Array.from({ length: EGNA_AR }, (_, i) => (i < v.length ? v[i] : null));
    } else if (p.id === 'avkastningskrav' || p.id === 'g' || p.id === 'terminal_roic') {
      const [lo, hi] = GRANSER[p.id];
      if (!finns(v[0]) || v[0] < lo || v[0] > hi) return `Förslaget ligger utanför gränserna (${lo}–${hi}).`;
      A[p.id] = v[0];
    } else if (p.id === 'terminal' && (v[0] === 1 || v[0] === 2)) A.terminal = v[0];
    else return 'Förslaget har inga tal att använda.';
    if (kalla.typ !== 'utkast') kalla = { typ: 'utkast', tid: new Date().toISOString() };
    uppdatera('kod');
    efterAndring();
    ritaLage();
    return null;
  }

  const claude =
    !D.ny && D.id && D.granskningInfo
      ? kopplaGranskning({
          rot,
          bolag: D.id,
          namn: D.namn,
          ticker: D.ticker,
          fran: D.granskning,
          malDagar: D.granskningInfo.mal_dagar,
          version: D.granskningInfo.version,
          byggd,
          underlag: granskningsUnderlag,
          nyckel: () => nyckelFor(A, B),
          anvand: anvandForslag,
          margNamn,
        })
      : null;
  claudeRita = () => claude?.rita();

  // ------------------------------------------------------------ första ritningen

  if (D.ny) {
    const nf = falt('b_namn');
    nf?.addEventListener('change', () => {
      namn = nf.value.trim();
      visaNamn();
      const id = slug(nf.value);
      const finnsRedan = id && D.befintliga.includes(id);
      status.innerHTML = finnsRedan ? `Bolaget har redan en sida: <a href="/dcf/${esc(id)}/">/dcf/${esc(id)}/</a> – där finns Börsdatas siffror.` : '';
    });
  }
  /** Basfallet ur en studie (?scenario=): antagandena läggs över de nuvarande (sparade, förslaget eller utkastet), och
   *  för ett nytt bolag också namnet, tickern och utgångsläget – som ett utkast. Adressen rensas, så att en omladdning
   *  inte skriver över det jag ändrat. */
  async function laddaScenario(id: string) {
    let s: Scenario | undefined;
    try {
      const svar = await fetch('/dcf/scenarier.json', { cache: 'no-cache' });
      if (!svar.ok) throw new Error(String(svar.status));
      const alla = (await svar.json()) as { scenarier: Scenario[] };
      s = alla.scenarier.find((x) => x.id === id);
    } catch {
      /* hämtningen gick inte – sidan står som den är */
    }
    tagBortFraga('scenario');
    if (!s) {
      $('dcf-lage')!.insertAdjacentHTML('beforeend', ` <span class="lage-not fel">Basfallet ${esc(id)} finns inte i bygget – sidan står som den är.</span>`);
      return;
    }
    if (!D.ny && s.bolag !== D.id) {
      $('dcf-lage')!.insertAdjacentHTML('beforeend', ` <span class="lage-not fel">Basfallet gäller ${esc(s.namn)}, inte ${esc(D.namn)} – inget fylldes i.</span>`);
      return;
    }
    const a = structuredClone(A) as Antaganden;
    for (const info of RADER) {
      const rad = s.antaganden[info.d];
      if (rad) a[info.d] = Array.from({ length: EGNA_AR }, (_, i) => (finns(rad[i]) ? rad[i] : null));
    }
    for (const k of ['avkastningskrav', 'laneranta', 'g', 'terminal_roic'] as const) {
      const v = s.antaganden[k];
      if (finns(v)) a[k] = v;
    }
    if (s.antaganden.terminal === 1 || s.antaganden.terminal === 2) a.terminal = s.antaganden.terminal;
    let b = structuredClone(B);
    if (D.ny) {
      if (s.namn) namn = s.namn;
      if (s.ticker) ticker = s.ticker;
      visaNamn();
      const u = s.utgang;
      if (u) {
        // Rapportvalutan ur studien; saknas den: kursens valuta (de flesta bolag rapporterar i den de handlas i).
        const rv = u.rapportvaluta ?? u.kursvaluta ?? b.rapportvaluta;
        const kv = u.kursvaluta ?? rv;
        const kr = (v: string) => (v === 'SEK' ? 1 : v === 'GBX' ? (D.valutor.GBP ?? NaN) / 100 : (D.valutor[v] ?? NaN));
        b = {
          ...b,
          ar: u.ar ?? b.ar,
          omsattning: u.omsattning ?? b.omsattning,
          rorelsekapital: u.rorelsekapital ?? b.rorelsekapital,
          investerat: u.investerat ?? b.investerat,
          nettoskuld: u.nettoskuld ?? b.nettoskuld,
          aktier: u.aktier ?? b.aktier,
          kurs: u.kurs ?? b.kurs,
          dag: u.dag ?? b.dag ?? null,
          rapportvaluta: rv,
          kursvaluta: kv,
          fx: rv === kv ? 1 : finns(kr(rv) / kr(kv)) ? kr(rv) / kr(kv) : b.fx,
          kalla: 'egen',
        };
      }
    }
    scenarioInfo = s;
    sattTill({ typ: 'utkast', tid: new Date().toISOString() }, a, b);
    uppdatera('kod');
    efterAndring();
    ritaLage();
    // Utgångsläget är öppet när det ska fyllas i; annars visas antagandena.
    const ug = $<HTMLDetailsElement>('dcf-utgang');
    if (ug && D.ny && !(s.utgang && finns(s.utgang.omsattning) && finns(s.utgang.aktier))) ug.open = true;
  }

  valjFlik(flik);
  uppdatera('kod');
  ritaSparade();
  ritaMalkursNu();
  if (location.hash === '#spara') oppnaSpara();
  if (scenarioId) void laddaScenario(scenarioId);
}
