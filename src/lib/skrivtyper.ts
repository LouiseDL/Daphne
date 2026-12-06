// Skrivsidans dataavtal: formen på underlaget som src/lib/skrivdata.ts räknar vid bygget och som skriptet på
// /dagbok/skriv/ läser (dagbok-data). Typerna står här – inte i sidans skript – så att båda sidor av avtalet ser
// samma sak och en ändring syns på båda ställena.
import type { LardomKort, Namn as LardomNamn } from './lardomsmatch';
import type { AnalysInfo } from './dagboksanalyser';

export type Bolag = { id: string; namn: string; alias: string[]; portfoljer: string[]; tes: string | null };
export type Punkt = { id: string; namn: string; status: string; statusNamn: string; citat: string; atgard: string; bolag: string; tes: string; saknarAtgard: boolean };
/** agsI: portföljerna som redan ägde bolaget på affärens dag – då är ett köp ett tillköp i enheten, ingen nyinvestering
 *  (bolaget är en enhet över portföljerna). Saknas för affärer som lagts till i webbläsaren efter bygget. */
export type Affar = { id: string; datum: string; datumText: string; bolag: string; bolagId: string; portfolj: string; atgard: string; storlek: string; kurs: string; typ: string; kalla: string; agsI?: string[] };
export type Inlagg = { id: string; typ: string; typNamn: string; datumText: string; bolag: string[]; bolagIds: string[]; utdrag: string; forvantan: string; forvantanDatum: string; forfallen: boolean; felOm: string; uppfoljd: boolean };
export type Oversyn = {
  malkurs: string;
  malkursDag: string;
  valuta: string;
  kurs: string;
  kursDag: string;
  kvar: string;
  sist: string;
  tesen: string;
  nastaRapport: string;
  paminnelser: { typ: string; marke: string; rubrik: string; signal: string }[];
};
export type Bedom = {
  id: string;
  namn: string;
  portfolj: string;
  vikt: string;
  viktTal: number | null;
  malviktTal: number | null;
  overtygelse: number | null;
  overtygelseKalla: string;
  riskReward: number | null;
  riskRewardKalla: string;
  poang: number | null;
  malvikt: string;
  korg: string | null;
  vardedrivare: string[];
  faktorer: string[];
  taggKalla: 'bedomning' | 'utkast' | null;
  bedomningDag: string;
  saknar: boolean;
};
export type FacitRad = { n1: number; ratt1: number; snitt1: number | null; n3: number; ratt3: number; snitt3: number | null; nNu: number; rattNu: number; snittNu: number | null };
export type Utfall = {
  nyckel: string;
  id: string;
  bolag: string;
  bolagId: string;
  portfolj: string;
  typ: string;
  atgard: string;
  antal: number;
  datum: string;
  datumText: string;
  horisont: string;
  horisontNamn: string;
  utfall: number;
  ratt: boolean;
  abs: number | null;
  index: number | null;
  motivering: string;
  overtygelse: number | null;
  riskReward: number | null;
  varfor: string;
  forvantan: string;
  felOm: string;
  tidigare: { horisont: string; bedomning: string; text: string; datumText: string }[];
};

/** Hela underlaget, som skriptet läser det. */
export type SkrivData = {
  lardomar: LardomKort[];
  lardomBolag: Record<string, { korg: string | null; vardedrivare: string[]; sektor: string | null }>;
  lardomNamn: LardomNamn;
  egenTillvaxt: Record<string, { varde: number; datumText: string }>;
  mojStandard: Record<string, number>;
  bolag: Bolag[];
  analyser: AnalysInfo[];
  bedom: Bedom[];
  konstr: { vardedrivare: { id: string; namn: string }[]; faktorer: { id: string; namn: string }[]; korgar: { id: string; namn: string }[] };
  punkter: Punkt[];
  utanMotivering: Affar[];
  komplettera: (Affar & { saknas: string[]; ny: boolean; motivering: string | null; overtygelse: number | null; skal: string[]; varfor: string | null; vardedrivare: string[]; forvantan: string | null })[];
  motiveringar: {
    affar: string;
    inlagg: string | null;
    datum: string;
    datumText: string;
    bolagId: string;
    portfolj: string;
    typ: string;
    atgard: string;
    text: string;
    overtygelse: number | null;
    riskReward: number | null;
  }[];
  malkurser: { bolagId: string; datum: string; datumText: string; skriven: string; kurs: number; valuta: string; typ: string; inlagg: string | null }[];
  senast: Record<string, { kurs: number; valuta: string; text: string; dag: string }>;
  uppgifter: Record<string, string>;
  skalNamn: Record<string, string>;
  varforNamn: Record<string, string>;
  varforHjalp: Record<string, { innehav: string; nytt: string; matare: string }>;
  varforInfo: Record<string, string>;
  trotsNamn: Record<string, string>;
  utfall: Utfall[];
  utfallGrans: Record<string, number>;
  facit: Record<string, FacitRad>;
  briefFlaggor: { datum: string; f: Record<string, string> }[];
  fore1: Record<string, number>;
  fore3: Record<string, number>;
  affarKontext: Record<
    string,
    { rapportSedan: number | null; rapportTill: number | null; m1: number | null; m3: number | null; analysDagar: number | null; oversynDagar: number | null; byte: { bolag: string; typ: string; datum: string }[] }
  >;
  rapportDagar: Record<string, { d: string; r: string }[]>;
  oversynDagar: Record<string, string[]>;
  kursDag: string;
  inlagg: Inlagg[];
  portfoljer: { id: string; namn: string }[];
  salda: {
    id: string;
    namn: string;
    portfolj: string;
    salt: string;
    saljkurs: string;
    kurs: string;
    kursDag: string;
    sedan: string;
    valuta: string;
    vaknar: string;
    niva: { kurs: string; valuta: string; riktning: string } | null;
    slapp: boolean;
    villkorDag: string;
  }[];
  oversyn: Record<string, Oversyn>;
  ko: { id: string; namn: string; anledning: string; signal: string }[];
  listan: { id: string; namn: string; steg: string; prioritet: number | null; tes: string | null; fraga: string | null; lutning: string | null; vaknar: string | null; dom: string | null; sedan: string }[];
  veckor: string[];
  planer: Record<string, { mal: string[]; gora: string[] } | null>;
  idag: string;
};
