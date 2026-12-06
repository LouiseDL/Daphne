// Vad kursen prisar in – den omvända DCF:n till analysutkastet (prompter/analysutkast.md, avsnittet Vad kursen prisar in;
// Eric 9 november 2026). Räknas i bygget med samma modell som DCF-sidan (src/lib/dcf.ts, rakna och omvand) och dagens
// kurs: med min senaste sparade DCF av bolaget, annars med DCF:ns förslag ur Börsdatas historik och standardvärdena i
// dcf/regler.yaml. Svaret står i kön för utkasten (dist/analysdatabank/ko.json, fältet inprisat) så att utkastet tar
// siffrorna härifrån och aldrig räknar en egen omvänd DCF i huvudet.
//
// - kraver: en drivare i taget, de andra som i modellen – tillväxten (snitt år 1–5 och 1–10), EBIT-marginalen år 1 och
//   år 10, avkastningen på eget kapital vid dagens kurs (den implicita avkastningen) och den eviga tillväxten g.
// - kurva: kombinationerna av snittillväxt år 1–10 och EBIT-marginal år 10 som tillsammans ger dagens kurs – underlaget
//   till grafen (scripts/graf.py, inprisat). Ovanför kurvan är aktien billig, under den dyr.
// - historik: bolagets egna år (tillväxt och EBIT-marginal ur Börsdata) att jämföra kraven med.
import { EGNA_AR, los, omvand, rakna, type Antaganden, type Bas } from './dcf';
import { basFor, dcfData } from './dcfdata';

export type Inprisat = {
  /** Vilka antaganden de andra drivarna har: min sparade DCF eller DCF:ns förslag. */
  kalla: { slag: 'min-dcf' | 'forslag'; datum: string | null; fil: string | null; text: string };
  kurs: { kurs: number; valuta: string; datum: string };
  rapportvaluta: string;
  /** Värdet per aktie i kursens valuta med antagandena som de står, och uppsidan i procent. */
  varde: number;
  uppsida: number;
  wacc: number;
  avkastningskrav: number;
  g: number;
  marginalrad: 'EBIT' | 'EBITA';
  /** Antagandena som de står, i procent. */
  mina: { tillvaxt_1_5: number; tillvaxt_1_10: number; marginal_ar1: number; marginal_ar10: number };
  /** Vad dagens kurs kräver, en drivare i taget (null när ingen rimlig nivå ger kursen). */
  kraver: {
    tillvaxt_1_5: number | null;
    tillvaxt_1_10: number | null;
    marginal_ar1: number | null;
    marginal_ar10: number | null;
    /** Avkastningen på eget kapital om kursen är rätt och antagandena håller – den implicita avkastningen. */
    avkastning: number | null;
    wacc: number | null;
    g: number | null;
  };
  /** Kombinationer av snittillväxt år 1–10 och EBIT-marginal år 10 som ger dagens kurs (procent). */
  kurva: { tillvaxt: number; marginal: number }[];
  /** Bolagets utfall år för år ur Börsdata (procent), äldst först – EBIT- och EBITDA-marginalen. */
  historik: { ar: number; tillvaxt: number | null; marginal: number | null; ebitda: number | null }[];
  /** Snitten de senaste 3, 5 och 10 åren: tillväxten per år (geometriskt, omsättningen första till sista året), snittet
   *  av EBIT- och EBITDA-marginalen och skillnaden mellan dem (avskrivningarna) – att jämföra kraven med, och för att
   *  räkna om ett mål för EBITDA-marginalen till EBIT. Organisk tillväxt och förvärv skiljs inte åt i Börsdata. */
  snitt: { ar: number; fran: number; till: number; tillvaxt: number | null; marginal: number | null; ebitda: number | null; avskrivningar: number | null }[];
};

const r1 = (x: number) => Math.round(x * 10) / 10;
const r2 = (x: number) => Math.round(x * 100) / 100;
const rn = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? null : r1(x));
const medel = (x: (number | null)[]) => {
  const v = x.filter((y): y is number => y != null && Number.isFinite(y));
  return v.length ? v.reduce((s, y) => s + y, 0) / v.length : null;
};

/** Snittet de senaste n åren (bara när alla n åren och året före finns för tillväxten). */
function snittAr(h: { ar: number; oms: number | null; marginal: number | null; ebitda: number | null }[], n: number) {
  const sista = h.slice(-n);
  if (sista.length < n) return null;
  const fore = h[h.length - n - 1];
  const forsta = fore?.oms ?? null;
  const slut = sista.at(-1)!.oms;
  const tillvaxt = forsta && forsta > 0 && slut && slut > 0 ? (Math.pow(slut / forsta, 1 / n) - 1) * 100 : null;
  const marginal = medel(sista.map((x) => x.marginal));
  const ebitda = medel(sista.map((x) => x.ebitda));
  return {
    ar: n,
    fran: sista[0].ar,
    till: sista.at(-1)!.ar,
    tillvaxt: rn(tillvaxt),
    marginal: rn(marginal),
    ebitda: rn(ebitda),
    avskrivningar: marginal != null && ebitda != null ? r1(ebitda - marginal) : null,
  };
}
const snitt = (x: number[], fran: number, till: number) => x.slice(fran - 1, till).reduce((s, y) => s + y, 0) / (till - fran + 1);

/** Den omvända DCF:n för ett bolag, eller ett skäl till att den saknas. */
export async function inprisat(bolag: string): Promise<Inprisat | { saknas: string }> {
  const { bolag: alla } = await dcfData();
  const b = alla.find((x) => x.id === bolag);
  if (!b) return { saknas: 'bolaget finns inte i DCF:n – lägg till det ("lägg till <bolag> i DCF:n") så räknas den vid nästa bygge' };
  if (b.varning) return { saknas: `en DCF på kassaflödet till företaget passar dåligt: ${b.varning}` };
  if (!b.kurs) return { saknas: 'kursen saknas i kursjobbet' };
  const sparad = b.sparade[0] ?? null;
  let A: Antaganden;
  let B: Bas;
  if (sparad) {
    A = sparad.antaganden;
    B = basFor(b, sparad);
  } else if (b.bas) {
    A = b.forslag;
    B = b.bas;
  } else return { saknas: 'Börsdatas årsrapporter saknas och ingen DCF är sparad' };
  const r = rakna(A, B);
  if (!r.giltig) return { saknas: `DCF:n går inte att räkna: ${r.fel ?? 'okänt fel'}` };
  const o = omvand(A, B);
  const tv = r.serier.tillvaxt;
  const mg = r.serier.marginal;
  const mina = { tillvaxt_1_5: snitt(tv, 1, 5), tillvaxt_1_10: snitt(tv, 1, EGNA_AR), marginal_ar1: mg[0], marginal_ar10: mg[EGNA_AR - 1] };
  // Kurvan: för varje marginalskift, tillväxtskiftet som ger dagens kurs (samma terminal-ROIC som omvand).
  const kurva: { tillvaxt: number; marginal: number }[] = [];
  for (let dm = -8; dm <= 8.001; dm += 0.5) {
    const dt = los((x) => {
      const q = rakna(A, B, { tillvaxt: x, marginal: dm }, r.terminalRoic);
      return q.giltig ? q.eget - r.borsvarde : NaN;
    }, -15, 25);
    if (dt == null) continue;
    const m = mina.marginal_ar10 + dm;
    if (m <= 0) continue;
    kurva.push({ tillvaxt: r2(mina.tillvaxt_1_10 + dt), marginal: r2(m) });
  }
  const datum = sparad?.datum ?? null;
  return {
    kalla: sparad
      ? { slag: 'min-dcf', datum, fil: sparad.id ? `dagbok/${sparad.id.slice(0, 4)}/${sparad.id}.md` : null, text: `min DCF ${sparad.datumText}, med dagens kurs` }
      : { slag: 'forslag', datum: null, fil: null, text: 'DCF:ns förslag ur Börsdatas historik och standardvärdena (dcf/regler.yaml) – ingen DCF sparad' },
    kurs: { kurs: b.kurs.kurs, valuta: b.kurs.valuta, datum: b.kurs.datum },
    rapportvaluta: b.rapportvaluta ?? b.kurs.valuta,
    varde: r2(r.vardeKurs),
    uppsida: r1(r.uppsida * 100),
    wacc: r2(r.wacc * 100),
    avkastningskrav: A.avkastningskrav,
    g: A.g,
    marginalrad: A.drivare === 'ebita' ? 'EBITA' : 'EBIT',
    mina: { tillvaxt_1_5: r1(mina.tillvaxt_1_5), tillvaxt_1_10: r1(mina.tillvaxt_1_10), marginal_ar1: r1(mina.marginal_ar1), marginal_ar10: r1(mina.marginal_ar10) },
    kraver: {
      tillvaxt_1_5: o.tillvaxt ? r1(o.tillvaxt.snitt5) : null,
      tillvaxt_1_10: o.tillvaxt ? r1(mina.tillvaxt_1_10 + o.tillvaxt.skift) : null,
      marginal_ar1: o.marginal ? r1(o.marginal.ar1) : null,
      marginal_ar10: o.marginal ? r1(mina.marginal_ar10 + o.marginal.skift) : null,
      avkastning: o.wacc && Number.isFinite(o.wacc.ke) ? r1(o.wacc.ke) : null,
      wacc: o.wacc ? r2(o.wacc.wacc) : null,
      g: o.g == null ? null : r1(o.g),
    },
    kurva,
    historik: b.historik.slice(-12).map((h) => ({ ar: h.ar, tillvaxt: rn(h.tillvaxt), marginal: rn(h.marginal), ebitda: rn(h.ebitda) })),
    snitt: [3, 5, 10].map((n) => snittAr(b.historik, n)).filter((x): x is NonNullable<typeof x> => x !== null),
  };
}
