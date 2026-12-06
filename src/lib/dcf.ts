// DCF-motorn: samma räkning som Louises Excel-modell (Börsdata_DCF_mall – bladen DCF-värdering, Sammanfattning och Motor).
// En ren modul utan sajtens data, så att samma räkning gäller i webbläsaren (sidan /dcf/<bolag>/) och vid bygget
// (översikten /dcf/ räknar om de sparade DCF:erna med dagens kurs).
//
// Drivarna per år, som raderna 9–37 i Excel: tillväxt, EBITDA- och EBIT-marginal, capex, rörelsekapital, skatt, övriga
// rörelseposter, aktierelaterade ersättningar (SBC) och nya leasingavtal – de som ger kassaflödet – och bruttomarginal, ränta på
// nettoskulden, utdelning, kortfristiga skulder och långfristiga skulder, som bara ger räkenskaperna. År 1–10 skrivs in;
// en tom ruta fylls från året före (som =J16 i Excel) och år 1 från utfallet senaste helåret. År 11–15 följer år 10,
// utom tillväxten, som glider rakt mot den eviga tillväxten g, och förvärven, som glider mot noll.
//
// Räkenskaperna år för år, som raderna 39–131 i Excel:
//   resultaträkningen: omsättning → bruttoresultat → EBITDA → EBIT → NOPAT; finansnetto = −nettoskulden året före × räntan,
//     resultat före skatt, skatt och nettoresultat;
//   balansräkningen: materiella anläggningstillgångar + capex + nya leasingavtal − avskrivningar, de andra anläggningstillgångarna som året
//     före, omsättningstillgångar = rörelsekapital + kassa + kortfristiga skulder, långfristiga skulder = andelen av
//     föregående års tillgångar, eget kapital som restpost (och vinst − utdelning bredvid, som kontroll);
//   kassaflödet: FCFF = NOPAT + avskrivningar + övriga poster − ökningen av rörelsekapitalet − capex − nya leasingavtal
//     − förvärv − SBC; FCFE = FCFF + ny upplåning + finansnettot efter skatt; utdelning; kassaöverskottet går till kassan
//     och nettoskulden.
// Värderingen bygger bara på FCFF:
//   WACC = E/V × avkastningskravet + D/V × låneräntan × (1 − skatten år 1), D/V = nettoskulden / (börsvärdet + nettoskulden),
//   noll vid nettokassa – konstant alla år (som Excel-modellens I143).
//   Terminalvärde, metod 1: FCFF år 15 × (1 + g) / (WACC − g); metod 2: (NOPAT år 15 × (1 − g/ROIC) − SBC)
//   × (1 + g) / (WACC − g), NOPAT före förvärvsavskrivningarna – återinvesteringen g/ROIC täcker capex, nya leasingavtal
//   och förvärv (SBC är noll i Excel-modellen).
//   Mitt i året: kassaflödet år t diskonteras t − 0,5 år, terminalvärdet 15 − 0,5 år.
//   Värdet per aktie = (EV − nettoskulden − minoriteter + intressebolag − preferensaktier − pensioner ± övrigt) / antalet
//   aktier, i rapportvalutan och omräknat till kursens valuta.
// Värderingsdagen är nettoskuldens balansdag (dag): ligger den efter senaste helåret (slut) räknas bara resten av år 1 och
// alla kassaflöden diskonteras från den dagen – värdet per balansdagen i senaste kvartalsrapporten. Utan dag gäller värdet
// vid ingången av prognosår 1, som i Excel-modellen.
//
// Utöver Excel-modellen: förvärv (% av omsättningen) dras från FCFF och läggs till de immateriella tillgångarna;
// marginalraden är EBIT eller EBITA (drivare), och förvärvsavskrivningarna (PPA) står för sig – EBIT = EBITA − PPA, de
// minskar de immateriella tillgångarna och ger skatteavdrag bara när ppa_avdrag (ett inkråmsförvärv) – annars, som
// standard, är skatten på rörelsen skatt på EBITA: i ett aktieförvärv är de inte avdragsgilla. Kassaflödet år 1–15
// bygger på EBITDA; EBIT eller EBITA avgör skatten och NOPAT, och ROIC, återinvesteringen och terminalvärdet med metod 2
// räknas på NOPAT före förvärvsavskrivningarna. Med förvärv, PPA, bryggposter och dag tomma är räkningen exakt
// Excel-modellens. Förvärvsavskrivningarna utfallsåren (ppa0 senaste helåret, ppa_hist åren före) ger EBITA-historiken.
// Raden leasing är sedan 1 november 2026 nya leasingavtal (nyttjanderätter, IFRS 16) och räknas som capex: de dras från
// FCFF och FCFE, läggs till de materiella tillgångarna och ingår i återinvesteringen – i terminalvärdet med metod 2 täcks
// de av g/ROIC i stället för att dras en gång till. Med leasingen noll, som i Excel-modellen, ändrar det ingenting.
//
// Omvänd DCF (vad kursen kräver): en drivare i taget, de andra som i modellen – tillväxtskift alla år, EBIT-marginalskift
// alla år (EBITDA följer), WACC (och avkastningskravet på eget kapital, den implicita avkastningen vid dagens kurs) och g.

export const AR = 15;
/** År med egna antaganden; år 11–15 följer år 10. */
export const EGNA_AR = 10;

/** Drivarna per år – de som ger kassaflödet först. */
export const DRIVARE = [
  'tillvaxt',
  'ebitda',
  'marginal',
  'ppa',
  'capex',
  'forvarv',
  'rorelsekapital',
  'skatt',
  'ovriga',
  'sbc',
  'leasing',
  'brutto',
  'ranta',
  'utdelning',
  'kortfristiga',
  'skuldandel',
] as const;
export type Drivare = (typeof DRIVARE)[number];
/** Drivarna som bara ger räkenskaperna – värdet beror inte på dem. */
export const BARA_RAKENSKAPER: Drivare[] = ['brutto', 'ranta', 'utdelning', 'kortfristiga', 'skuldandel'];

/** År 1–10: ett tal (procent) eller null = som året före. */
export type Rad = (number | null)[];

/** Antagandena i procent (8,4 = 8,4 %) – så som de skrivs i formuläret och sparas i dagboken. */
export type Antaganden = Record<Drivare, Rad> & {
  version: 2;
  /** Avkastningskravet på eget kapital (hurdle rate). */
  avkastningskrav: number;
  /** Låneräntan före skatt, för WACC. */
  laneranta: number;
  /** Evig tillväxt efter år 15. */
  g: number;
  /** 1 = FCFF år 15 växer med g; 2 = NOPAT år 15 × (1 − g/ROIC). */
  terminal: 1 | 2;
  /** ROIC i terminalperioden (metod 2), procent; null = modellens ROIC år 15. */
  terminal_roic: number | null;
  /** Kassaflödena mitt i året. */
  mitt_ar: boolean;
  /** Vad marginalraden är: EBIT (som Excel-modellen) eller EBITA – då är EBIT = EBITA − förvärvsavskrivningarna. */
  drivare: 'ebit' | 'ebita';
  /** Förvärvsavskrivningarna avdragsgilla: skatten räknas på EBIT (true – ett inkråmsförvärv, eller där köpta
   *  immateriella tillgångar skrivs av skattemässigt, som i USA) eller på EBITA (false, standard sedan 1 november 2026 –
   *  i ett aktieförvärv är de inte avdragsgilla; den uppskjutna skatten som löses upp gör bara att den redovisade
   *  skattesatsen ser normal ut). Utan förvärvsavskrivningar spelar valet ingen roll. */
  ppa_avdrag: boolean;
};

/** Posterna mellan företagsvärdet och aktievärdet utöver nettoskulden, i miljoner i rapportvalutan (positiva tal):
 *  minoriteter, preferensaktier och pensioner utanför nettoskulden dras av; intressebolag och andra finansiella
 *  tillgångar läggs till; övrigt läggs till med sitt tecken. Börsdata har ingen av dem. */
export type Brygga = { minoritet?: number; intressebolag?: number; preferens?: number; pension?: number; ovrigt?: number };

/** Drivarna senaste helåret (procent) – det år 1 fylls från när rutan är tom. */
export type Utfall = Partial<Record<Drivare, number>>;

/** Balansräkningen senaste helåret (miljoner i rapportvalutan) – utgångsläget för prognosens balansräkning. */
export type Balans = {
  kassa: number;
  /** Kortfristiga skulder. */
  ks: number;
  /** Materiella, finansiella, immateriella och övriga anläggningstillgångar. */
  mat: number;
  fin: number;
  imm: number;
  ovriga: number;
  /** Summa tillgångar, långfristiga skulder och eget kapital. */
  ta: number;
  ls: number;
  ek: number;
};

/** Utgångsläget: senaste helåret ur Börsdata (eller egna siffror), kursen och valutan. Belopp i miljoner i rapportvalutan. */
export type Bas = {
  /** Senaste helåret – prognosår 1 är året efter. */
  ar: number;
  omsattning: number;
  /** Rörelsekapitalet vid årets slut: omsättningstillgångar − kassa − kortfristiga skulder (som i Excel-modellen). */
  rorelsekapital: number;
  /** Investerat kapital: anläggningstillgångar + rörelsekapital; null när det inte finns (ingen ROIC). */
  investerat: number | null;
  nettoskuld: number;
  /** Antal aktier, miljoner. */
  aktier: number;
  /** Kursen i kursvalutan. */
  kurs: number;
  /** Kursvaluta per enhet rapportvaluta (1 när de är samma; 100 för pence mot pund). */
  fx: number;
  /** ROIC senaste helåret (andel) – reserv för terminalvärdet med metod 2. */
  roic0?: number | null;
  utfall?: Utfall;
  balans?: Balans | null;
  /** Senaste helårets balansdag och nettoskuldens balansdag (ÅÅÅÅ-MM-DD) – värderingsdagen. */
  slut?: string | null;
  dag?: string | null;
  /** Nettoskulden vid senaste helåret, när nettoskulden ovan är en senare rapports – räkenskaperna börjar från den. */
  nettoskuld0?: number | null;
  /** Förvärvsavskrivningarna (PPA) senaste helåret, miljoner – Börsdata skiljer inte ut dem. */
  ppa0?: number | null;
  /** Förvärvsavskrivningarna åren före senaste helåret, miljoner per år ({ "2024": 98.2 }) – för EBITA-historiken. */
  ppa_hist?: Record<string, number> | null;
  brygga?: Brygga | null;
};

/** En chock i procentenheter, lagd på alla prognosår (tornado och omvänd DCF). */
export type Chock = Partial<Record<'tillvaxt' | 'marginal' | 'capex' | 'rorelsekapital' | 'skatt' | 'wacc' | 'g', number>>;

/** Ett år i räkenskaperna – prognos eller utfall. Belopp i miljoner med Excel-modellens tecken (kostnader negativa). */
export type Ar = {
  ar: number;
  /** 0 = utfall, 1–15 = prognosår. */
  t: number;
  oms: number;
  tillvaxt: number;
  kostnadSalda: number;
  brutto: number;
  rorelsekostnader: number;
  ebitda: number;
  /** Avskrivningar, negativt (EBIT − EBITDA): alla, och utan förvärvsavskrivningarna (EBITA − EBITDA). */
  avskr: number;
  avskrOrd: number;
  ebita: number;
  /** Förvärvsavskrivningarna (PPA), negativt. */
  ppa: number;
  ebit: number;
  skattEbit: number;
  nopat: number;
  /** NOPAT före förvärvsavskrivningarna (EBITA − skatten på rörelsen) – för ROIC och återinvesteringen. */
  nopatA: number;
  finansnetto: number;
  ptax: number;
  skatt: number;
  skatteskold: number;
  vinst: number;
  /** Vinst per aktie (rapportvalutan): prognosen med dagens antal aktier. */
  eps: number;
  /** Balansräkningen. */
  ot: number;
  kassa: number;
  ovrigaOt: number;
  at: number;
  mat: number;
  fin: number;
  imm: number;
  ovrigaAt: number;
  ta: number;
  ks: number;
  ls: number;
  tl: number;
  ek: number;
  /** Eget kapital räknat som förra årets + vinsten + utdelningen (negativ) – bör vara lika med det i balansräkningen. */
  ekVinst: number;
  /** Eget kapital i balansräkningen − det via vinsten (Excel-modellens rad 82): noll när räkenskaperna går ihop; övriga
   *  rörelseposter och aktierelaterade ersättningar gör att de skiljer. */
  ekDiff: number;
  nwc: number;
  nd: number;
  ic: number;
  roic: number;
  ndEbitda: number;
  /** Kassaflödet. */
  ovrigaPoster: number;
  sbc: number;
  /** Förändringen av rörelsekapitalet med kassaflödets tecken (en ökning är negativ). */
  dNwc: number;
  /** Capex, förvärv och nya leasingavtal med kassaflödets tecken (negativa). */
  capex: number;
  forvarv: number;
  leasing: number;
  /** FCFF före aktierelaterade ersättningar. */
  fcffFore: number;
  fcff: number;
  nyUpplaning: number;
  finansnettoEfterSkatt: number;
  fcfe: number;
  utdelning: number;
  kassaoverskott: number;
  /** Återinvesteringen: andelen av NOPAT (före förvärvsavskrivningarna) som inte blir FCFF – capex, nya leasingavtal och
   *  förvärv minus avskrivningarna, plus ökningen av rörelsekapitalet. */
  aterinvestering: number;
  /** Diskonteringen (bara prognosår): andelen av året som räknas (år 1 efter värderingsdagen), tiden och faktorn. */
  andel: number;
  tid: number;
  faktor: number;
  pv: number;
};

/** Ett prognosår med drivarna som andelar. */
export type PrognosAr = Ar & { marginal: number; ebitdaMarginal: number };

export type Resultat = {
  giltig: boolean;
  fel: string | null;
  ar: PrognosAr[];
  /** Drivarna år 1–15 i procent, som de används (utfyllda, med glidningen år 11–15). */
  serier: Record<Drivare, number[]>;
  wacc: number;
  dv: number;
  /** Börsvärdet och marknadens EV i rapportvalutan, miljoner. */
  borsvarde: number;
  evMarknad: number;
  pvPrognos: number;
  pvTerminal: number;
  /** Terminalvärdet vid år 15, odiskonterat. */
  tv: number;
  ev: number;
  eget: number;
  /** Värdet per aktie i rapportvalutan och i kursens valuta. */
  varde: number;
  vardeKurs: number;
  uppsida: number;
  /** Avkastning per år om kursen når värdet på fem år och värdet växer med avkastningskravet (Excel B152–B153). */
  femAr: number | null;
  tvAndel: number;
  terminalFcff: number;
  terminalRoic: number;
  /** FCFF / NOPAT år 15 – över 1 betyder att bolaget växer i evighet utan att investera netto. */
  fcffNopat15: number | null;
  /** År från senaste helåret till värderingsdagen, och bryggposternas summa (läggs till aktievärdet). */
  stub: number;
  brygga: number;
  evEbit15: number | null;
  evEbitda15: number | null;
};

const P = (x: number) => x / 100;
export const finns = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const tal = (x: unknown, reserv = 0) => (finns(x) ? x : reserv);

/** Vad år 1 fylls från när rutan är tom och utfallet saknas. */
function noll(a: Antaganden, d: Drivare): number {
  if (d === 'ranta') return a.laneranta;
  if (d === 'brutto') return NaN;
  return 0;
}

type BasUtfall = Partial<Pick<Bas, 'utfall' | 'ppa0' | 'omsattning'>>;

/** Förvärvsavskrivningarna senaste helåret i procent av omsättningen (0 när de inte skrivits in). */
const ppaUtfall = (b: BasUtfall) => (finns(b.ppa0) && finns(b.omsattning) && b.omsattning > 0 ? (b.ppa0 / b.omsattning) * 100 : finns(b.utfall?.ppa) ? b.utfall!.ppa! : 0);

/** Förvärvsavskrivningarna utfallsåren i procent av omsättningen – det EBITA-historiken (EBIT + PPA) räknas med: ppa0
 *  senaste helåret och ppa_hist åren före. Ett år utan uppgift tar närmaste år med en (helst ett senare – avskrivningarna
 *  på ett förvärv löper i flera år), och utan några uppgifter alls gäller reserven (prognosens år 1). `ifylld` säger om
 *  talet skrivits in för just det året. */
export function ppaUtfallsar(b: Pick<Bas, 'ar' | 'omsattning'> & Partial<Pick<Bas, 'ppa0' | 'ppa_hist'>>, h: Pick<HistAr, 'ar' | 'oms'>[], reserv = 0): Map<number, { andel: number; ifylld: boolean }> {
  const ar = [...new Set([...h.map((x) => x.ar), b.ar])].filter((x) => x <= b.ar).sort((x, y) => x - y);
  const ifyllda = new Map<number, number>();
  for (const a of ar) {
    const belopp = a === b.ar ? b.ppa0 : b.ppa_hist?.[String(a)];
    const oms = a === b.ar ? b.omsattning : h.find((x) => x.ar === a)?.oms;
    if (finns(belopp) && belopp >= 0 && finns(oms) && oms > 0) ifyllda.set(a, (belopp / oms) * 100);
  }
  const ut = new Map<number, { andel: number; ifylld: boolean }>();
  for (const a of ar) {
    if (ifyllda.has(a)) {
      ut.set(a, { andel: ifyllda.get(a)!, ifylld: true });
      continue;
    }
    const senare = [...ifyllda.keys()].filter((x) => x > a).sort((x, y) => x - y)[0];
    const tidigare = [...ifyllda.keys()].filter((x) => x < a).sort((x, y) => y - x)[0];
    const fran = senare ?? tidigare;
    ut.set(a, { andel: fran !== undefined ? ifyllda.get(fran)! : finns(reserv) ? reserv : 0, ifylld: false });
  }
  return ut;
}

/** Utfallet senaste helåret för en drivare (procent): marginalraden är EBITA-marginalen när drivaren är EBITA. */
function startvarde(a: Antaganden, b: BasUtfall, d: Drivare): number {
  if (d === 'ppa') return ppaUtfall(b);
  const u = finns(b.utfall?.[d]) ? b.utfall![d]! : noll(a, d);
  return d === 'marginal' && a.drivare === 'ebita' ? u + ppaUtfall(b) : u;
}

/** En drivare år 1–15 i procent: ifyllt, annars som året före (år 1: utfallet), år 11–15 som år 10 – utom tillväxten,
 *  som glider rakt mot g, och förvärven, som glider mot noll: den eviga tillväxten är organisk. */
export function serie(a: Antaganden, b: BasUtfall, d: Drivare): number[] {
  const rad = a[d] ?? [];
  const ut: number[] = [];
  let forra = startvarde(a, b, d);
  for (let t = 1; t <= EGNA_AR; t++) {
    const v = rad[t - 1];
    if (finns(v)) forra = v;
    ut.push(forra);
  }
  const tio = ut[EGNA_AR - 1];
  const mal = d === 'tillvaxt' ? a.g : d === 'forvarv' ? 0 : null;
  for (let t = EGNA_AR + 1; t <= AR; t++) ut.push(mal != null ? tio + ((mal - tio) * (t - EGNA_AR)) / (AR - EGNA_AR) : tio);
  return ut;
}

/** Alla drivare år 1–15 (procent). */
export function serier(a: Antaganden, b: BasUtfall): Record<Drivare, number[]> {
  return Object.fromEntries(DRIVARE.map((d) => [d, serie(a, b, d)])) as Record<Drivare, number[]>;
}

/** Antagandena i korthet (procent): snittillväxten år 1–5 och 6–10 och EBIT-marginalen år 1 och år 10. */
export function iKorthet(a: Antaganden, b: BasUtfall) {
  const t = serie(a, b, 'tillvaxt');
  const m = serie(a, b, 'marginal');
  const snitt = (x: number[]) => x.reduce((sum, y) => sum + y, 0) / x.length;
  return { tillvaxt15: snitt(t.slice(0, 5)), tillvaxt610: snitt(t.slice(5, EGNA_AR)), marginal1: m[0], marginal10: m[EGNA_AR - 1] };
}

/** År från senaste helårets slut till värderingsdagen (nettoskuldens balansdag), 0–0,999; 0 utan datum. */
export function stubAr(b: Pick<Bas, 'slut' | 'dag'>): number {
  const tid = (x: string | null | undefined) => (x && /^\d{4}-\d{2}-\d{2}/.test(x) ? Date.parse(`${x.slice(0, 10)}T00:00:00Z`) : NaN);
  const d = (tid(b.dag) - tid(b.slut)) / (365.25 * 86400000);
  return finns(d) ? Math.min(0.999, Math.max(0, d)) : 0;
}

/** Värderingsdagen för en sparad DCF: den sparade, och för en DCF sparad utan dag (före 1 november 2026) nettoskuldens
 *  dag – senaste rapportens när nettoskulden är den ur senaste rapporten, helårets när den är helårets, annars ingen
 *  (som förut). Samma helår som i Börsdata krävs. */
export function dagFor(
  sparad: { dag?: string | null; nettoskuld: number; ar: number },
  senaste: { slut?: string | null; nd?: number | null } | null | undefined,
  helar: { slut?: string | null; nd?: number | null } | null | undefined,
  ar: number | null | undefined,
): string | null {
  if (sparad.dag !== undefined) return sparad.dag ?? null;
  if (ar == null || ar !== sparad.ar) return null;
  const lika = (x: number | null | undefined) => finns(x) && Math.abs(x - sparad.nettoskuld) < 0.5;
  if (senaste?.slut && lika(senaste.nd)) return senaste.slut;
  if (helar?.slut && lika(helar.nd)) return helar.slut;
  return null;
}

/** Bryggposternas summa (läggs till aktievärdet): − minoriteter + intressebolag − preferensaktier − pensioner + övrigt. */
export function bryggSumma(b: Pick<Bas, 'brygga'>): number {
  const x = b.brygga ?? {};
  return -tal(x.minoritet) + tal(x.intressebolag) - tal(x.preferens) - tal(x.pension) + tal(x.ovrigt);
}

/** WACC ur antagandena och utgångsläget (D/V till dagens börsvärde, skatten år 1). */
export function wacc(a: Antaganden, b: Bas): { wacc: number; dv: number; borsvarde: number } {
  const borsvarde = (b.kurs / b.fx) * b.aktier;
  const v = borsvarde + b.nettoskuld;
  const dv = v > 0 ? Math.max(0, b.nettoskuld / v) : 0;
  const skatt1 = serie(a, b, 'skatt')[0];
  return { wacc: (1 - dv) * P(a.avkastningskrav) + dv * P(a.laneranta) * (1 - P(skatt1)), dv, borsvarde };
}

/** Hela modellen. `fastRoic` håller terminalens ROIC fast (andel) när en chock räknas – som Motor-bladet i Excel. */
export function rakna(a: Antaganden, b: Bas, c: Chock = {}, fastRoic?: number): Resultat {
  const w0 = wacc(a, b);
  const w = w0.wacc + P(tal(c.wacc));
  const g = P(a.g + tal(c.g));
  const mitt = a.mitt_ar ? 0.5 : 0;
  const stub = stubAr(b);
  const s = serier(a, b);
  const bal = b.balans ?? null;
  const ebita_ = a.drivare === 'ebita';
  const ar: PrognosAr[] = [];
  let oms = b.omsattning;
  let nwcForra = b.rorelsekapital;
  let icForra = b.investerat;
  // Räkenskaperna börjar vid helåret: med en senare värderingsdag är nettoskulden ovan den dagens, så finansnettot och
  // nettoskulden år för år räknas från helårets (värdet påverkas inte).
  let ndForra = stub > 0 && finns(b.nettoskuld0) ? b.nettoskuld0 : b.nettoskuld;
  let kassa = bal?.kassa ?? NaN;
  let mat = bal?.mat ?? NaN;
  const fin = bal?.fin ?? NaN;
  let imm = bal?.imm ?? NaN;
  const ovrigaAt = bal?.ovriga ?? NaN;
  let taForra = bal?.ta ?? NaN;
  let lsForra = bal?.ls ?? NaN;
  let ekVinst = bal?.ek ?? NaN;
  for (let t = 1; t <= AR; t++) {
    const i = t - 1;
    const tillvaxt = P(s.tillvaxt[i]) + P(tal(c.tillvaxt));
    const marginal = P(s.marginal[i]) + P(tal(c.marginal));
    // Marginalchocken flyttar EBITDA lika mycket (avskrivningarna står kvar), som Motor-bladet.
    const ebitdaMarginal = P(s.ebitda[i]) + P(tal(c.marginal));
    const skattsats = P(s.skatt[i]) + P(tal(c.skatt));
    const o = oms * (1 + tillvaxt);
    const brutto = P(s.brutto[i]) * o;
    const ebitda = ebitdaMarginal * o;
    // Marginalraden är EBIT eller EBITA; förvärvsavskrivningarna (PPA) skiljer dem åt.
    const ppa = -P(s.ppa[i]) * o;
    const ebita = ebita_ ? marginal * o : marginal * o - ppa;
    const ebit = ebita + ppa;
    const avskr = ebit - ebitda;
    const avskrOrd = ebita - ebitda;
    // Skatten på rörelsen: på EBITA när förvärvsavskrivningarna inte är avdragsgilla, annars på EBIT.
    const skattEbit = -skattsats * (a.ppa_avdrag ? ebit : ebita);
    const nopat = ebit + skattEbit;
    const nopatA = nopat - ppa;
    const finansnetto = -ndForra * P(s.ranta[i]);
    const ptax = ebit + finansnetto;
    // Skatten i resultaträkningen: förvärvsavskrivningar som inte är avdragsgilla läggs tillbaka i underlaget, så att
    // den betalda skatten blir densamma som i kassaflödet.
    const skatt = -(ptax - (a.ppa_avdrag ? 0 : ppa)) * skattsats;
    const skatteskold = -finansnetto * skattsats;
    const vinst = ptax + skatt;
    const nwc = (P(s.rorelsekapital[i]) + P(tal(c.rorelsekapital))) * o;
    const dNwc = nwcForra - nwc;
    const ovrigaPoster = P(s.ovriga[i]) * o;
    const sbc = P(s.sbc[i]) * o;
    // Nya leasingavtal (nyttjanderätter) räknas som capex – hyrda lokaler och maskiner ersätts som egna.
    const leasing = -P(s.leasing[i]) * o;
    const capex = -(P(s.capex[i]) + P(tal(c.capex))) * o;
    const forvarv = -P(s.forvarv[i]) * o;
    const fcffFore = nopat - avskr + ovrigaPoster + dNwc + capex + leasing + forvarv;
    const fcff = fcffFore - sbc;
    // Balansräkningen och finansieringen.
    const ls = P(s.skuldandel[i]) * taForra;
    const nyUpplaning = bal ? ls - lsForra : 0;
    const finansnettoEfterSkatt = finansnetto + skatteskold;
    const fcfe = fcff + nyUpplaning + finansnettoEfterSkatt;
    const utdelning = -Math.max(0, fcfe) * P(s.utdelning[i]);
    const kassaoverskott = fcfe + utdelning;
    // Capex, nya leasingavtal och de vanliga avskrivningarna går mot de materiella tillgångarna, förvärven och
    // förvärvsavskrivningarna mot de immateriella (med PPA och förvärv noll: alla avskrivningar mot de materiella, som
    // Excel-modellen).
    mat = mat - capex - leasing + avskrOrd;
    imm = imm - forvarv + ppa;
    kassa = kassa + kassaoverskott;
    const ks = P(s.kortfristiga[i]) * o;
    const at = mat + fin + imm + ovrigaAt;
    const ot = nwc + kassa + ks;
    const ta = at + ot;
    const tl = ls + ks;
    const ek = ta - tl;
    ekVinst = ekVinst + vinst + utdelning;
    const nd = ndForra + nyUpplaning - kassaoverskott;
    const ic = bal ? at + nwc : icForra == null ? NaN : icForra - capex - leasing - forvarv + avskr - dNwc;
    const snitt = icForra == null || !finns(ic) ? NaN : (icForra + ic) / 2;
    // Värderingsdagen: år 1 räknas bara efter den, och alla kassaflöden diskonteras från den.
    const andel = t === 1 ? 1 - stub : 1;
    const tid = t === 1 ? (mitt ? andel / 2 : andel) : t - mitt - stub;
    const faktor = 1 / Math.pow(1 + w, tid);
    ar.push({
      ar: b.ar + t,
      t,
      oms: o,
      tillvaxt,
      kostnadSalda: brutto - o,
      brutto,
      rorelsekostnader: ebitda - brutto,
      ebitda,
      avskr,
      avskrOrd,
      ebita,
      ppa,
      ebit,
      skattEbit,
      nopat,
      nopatA,
      finansnetto,
      ptax,
      skatt,
      skatteskold,
      vinst,
      eps: vinst / b.aktier,
      ot,
      kassa,
      ovrigaOt: ot - kassa,
      at,
      mat,
      fin,
      imm,
      ovrigaAt,
      ta,
      ks,
      ls,
      tl,
      ek,
      ekVinst,
      ekDiff: bal ? ek - ekVinst : NaN,
      nwc,
      nd,
      ic,
      roic: snitt > 0 ? nopatA / snitt : NaN,
      ndEbitda: ebitda > 0 ? nd / ebitda : NaN,
      ovrigaPoster,
      sbc: -sbc,
      dNwc,
      capex,
      forvarv,
      leasing,
      fcffFore,
      fcff,
      nyUpplaning,
      finansnettoEfterSkatt,
      fcfe,
      utdelning,
      kassaoverskott,
      aterinvestering: nopatA > 0 ? (nopatA - fcffFore) / nopatA : NaN,
      andel,
      tid,
      faktor,
      pv: fcff * andel * faktor,
      marginal,
      ebitdaMarginal,
    });
    oms = o;
    nwcForra = nwc;
    icForra = finns(ic) ? ic : null;
    ndForra = nd;
    taForra = ta;
    lsForra = ls;
  }
  const sista = ar[AR - 1];
  const pvPrognos = ar.reduce((sum, x) => sum + x.pv, 0);
  const terminalRoic =
    fastRoic ??
    (a.terminal_roic != null && a.terminal_roic > 0 ? P(a.terminal_roic) : finns(sista.roic) && sista.roic > 0 ? sista.roic : b.roic0 != null && b.roic0 > 0 ? b.roic0 : 0.1);
  // Metod 2: återinvesteringen – capex, nya leasingavtal och förvärv – följer av g och ROIC; de aktierelaterade
  // ersättningarna dras som i FCFF.
  const terminalFcff = a.terminal === 2 ? sista.nopatA * (1 - g / terminalRoic) + sista.sbc : sista.fcff;
  const fel =
    !(b.omsattning > 0) || !(b.aktier > 0) || !(b.kurs > 0) || !(b.fx > 0)
      ? 'Utgångsläget saknar omsättning, antal aktier eller kurs.'
      : w <= g
        ? 'WACC är lika med eller lägre än den eviga tillväxten – terminalvärdet går inte att räkna.'
        : a.terminal === 2 && terminalRoic <= g
          ? 'ROIC i terminalen är lägre än den eviga tillväxten – terminalvärdet blir negativt.'
          : null;
  const tv = fel ? NaN : (terminalFcff * (1 + g)) / (w - g);
  const pvTerminal = tv / Math.pow(1 + w, AR - mitt - stub);
  const ev = pvPrognos + pvTerminal;
  const brygga = bryggSumma(b);
  const eget = ev - b.nettoskuld + brygga;
  const varde = eget / b.aktier;
  const uppsida = eget / w0.borsvarde - 1;
  const fem = Math.pow(1 + P(a.avkastningskrav), 5) * (1 + uppsida);
  return {
    giltig: !fel && Number.isFinite(varde),
    fel,
    ar,
    serier: s,
    wacc: w,
    dv: w0.dv,
    borsvarde: w0.borsvarde,
    evMarknad: w0.borsvarde + b.nettoskuld - brygga,
    pvPrognos,
    pvTerminal,
    tv,
    ev,
    eget,
    varde,
    vardeKurs: varde * b.fx,
    uppsida,
    femAr: fem > 0 ? Math.pow(fem, 1 / 5) - 1 : null,
    tvAndel: ev !== 0 ? pvTerminal / ev : NaN,
    terminalFcff,
    terminalRoic,
    fcffNopat15: sista.nopatA !== 0 ? sista.fcff / sista.nopatA : null,
    stub,
    brygga,
    evEbit15: sista.ebit > 0 ? tv / sista.ebit : null,
    evEbitda15: sista.ebitda > 0 ? tv / sista.ebitda : null,
  };
}

/** Roten till f(x) = 0 mellan lo och hi med intervallhalvering, eller null när f har samma tecken i båda ändarna. */
export function los(f: (x: number) => number, lo: number, hi: number, varv = 80): number | null {
  let flo = f(lo);
  const fhi = f(hi);
  if (!Number.isFinite(flo) || !Number.isFinite(fhi) || flo === 0 || fhi === 0) return flo === 0 ? lo : fhi === 0 ? hi : null;
  if (Math.sign(flo) === Math.sign(fhi)) return null;
  for (let i = 0; i < varv; i++) {
    const m = (lo + hi) / 2;
    const fm = f(m);
    if (!Number.isFinite(fm)) return null;
    if (Math.sign(fm) === Math.sign(flo)) {
      lo = m;
      flo = fm;
    } else hi = m;
  }
  return (lo + hi) / 2;
}

export type Omvand = {
  /** Tillväxtskiftet (procentenheter, alla år) som ger dagens kurs, och snittillväxten år 1–5 och 1–15 det betyder. */
  tillvaxt: { skift: number; snitt5: number; snitt15: number } | null;
  /** EBIT-marginalskiftet (procentenheter, alla år) och marginalen år 1 och år 15 det betyder. */
  marginal: { skift: number; ar1: number; ar15: number } | null;
  /** WACC som ger dagens kurs, och avkastningskravet på eget kapital – den implicita avkastningen vid dagens kurs. */
  wacc: { wacc: number; ke: number } | null;
  /** Den eviga tillväxten som kursen kräver. */
  g: number | null;
  /** Dina antaganden att jämföra med (procent). */
  mina: { snitt5: number; snitt15: number; ar1: number; ar15: number; wacc: number; ke: number; g: number };
};

/** Omvänd DCF: vad dagens kurs kräver, en drivare i taget – de andra som i modellen. Svaren i procent. */
export function omvand(a: Antaganden, b: Bas): Omvand {
  const bas = rakna(a, b);
  const fast = bas.terminalRoic;
  const mal = bas.borsvarde;
  const egetMed = (c: Chock) => {
    const r = rakna(a, b, c, fast);
    return r.giltig ? r.eget - mal : NaN;
  };
  const tv = bas.serier.tillvaxt;
  const snitt = (fran: number, till: number) => tv.slice(fran - 1, till).reduce((x, y) => x + y, 0) / (till - fran + 1);
  const mina = {
    snitt5: snitt(1, 5),
    snitt15: snitt(1, AR),
    ar1: bas.serier.marginal[0],
    ar15: bas.serier.marginal[AR - 1],
    wacc: bas.wacc * 100,
    ke: a.avkastningskrav,
    g: a.g,
  };
  const dt = los((x) => egetMed({ tillvaxt: x }), -10, 15);
  const dm = los((x) => egetMed({ marginal: x }), -10, 10);
  const gMin = Math.min(a.g, -5);
  const dw = los((x) => egetMed({ wacc: x }), (P(a.g) - bas.wacc) * 100 + 0.01, 30 - bas.wacc * 100);
  const dg = los((x) => egetMed({ g: x }), gMin - a.g, bas.wacc * 100 - a.g - 0.01);
  const w = dw == null ? null : bas.wacc + P(dw);
  const skattSkold = bas.dv * P(a.laneranta) * (1 - P(bas.serier.skatt[0]));
  return {
    tillvaxt: dt == null ? null : { skift: dt, snitt5: mina.snitt5 + dt, snitt15: mina.snitt15 + dt },
    marginal: dm == null ? null : { skift: dm, ar1: mina.ar1 + dm, ar15: mina.ar15 + dm },
    wacc: w == null ? null : { wacc: w * 100, ke: bas.dv < 1 ? ((w - skattSkold) / (1 - bas.dv)) * 100 : NaN },
    g: dg == null ? null : a.g + dg,
    mina,
  };
}

export type TornadoRad = { id: keyof Chock; namn: string; storlek: number; lag: number; hog: number; spann: number };

/** Chockstorlekarna (procentenheter) – samma som Motor-bladet i Excel. */
export const CHOCKER: { id: keyof Chock; namn: string; storlek: number }[] = [
  { id: 'tillvaxt', namn: 'Omsättningstillväxt, alla år', storlek: 1 },
  { id: 'marginal', namn: 'EBIT-marginal, alla år', storlek: 1 },
  { id: 'capex', namn: 'Capex, % av omsättningen', storlek: 0.5 },
  { id: 'rorelsekapital', namn: 'Rörelsekapital, % av omsättningen', storlek: 2 },
  { id: 'skatt', namn: 'Skattesats', storlek: 2 },
  { id: 'wacc', namn: 'WACC', storlek: 0.5 },
  { id: 'g', namn: 'Evig tillväxt g', storlek: 0.5 },
];

/** Vad driver värdet: värdet per aktie (kursens valuta) med varje drivare ± sin chock, störst spann först. */
export function tornado<T extends { id: keyof Chock; storlek: number }>(a: Antaganden, b: Bas, chocker: T[]): (T & { lag: number; hog: number; spann: number })[] {
  const fast = rakna(a, b).terminalRoic;
  return chocker
    .map((c) => {
      const lag = rakna(a, b, { [c.id]: -c.storlek }, fast);
      const hog = rakna(a, b, { [c.id]: c.storlek }, fast);
      const l = lag.giltig ? lag.vardeKurs : NaN;
      const h = hog.giltig ? hog.vardeKurs : NaN;
      return { ...c, lag: l, hog: h, spann: Math.abs(h - l) };
    })
    .sort((x, y) => (Number.isFinite(y.spann) ? y.spann : -1) - (Number.isFinite(x.spann) ? x.spann : -1));
}

/** Känsligheten: värdet per aktie (kursens valuta) för avkastningskravet (rader) mot g (kolumner), i procentenheter. */
export function kanslighet(a: Antaganden, b: Bas, krav = [-2, -1, 0, 1, 2], gSteg = [-1, -0.5, 0, 0.5, 1]) {
  return {
    krav: krav.map((d) => a.avkastningskrav + d),
    g: gSteg.map((d) => a.g + d),
    varden: krav.map((dk) =>
      gSteg.map((dg) => {
        const r = rakna({ ...a, avkastningskrav: a.avkastningskrav + dk }, b, { g: dg });
        return r.giltig ? r.vardeKurs : NaN;
      }),
    ),
  };
}

// ---------------------------------------------------------------- historiken ur Börsdata

/** En årsrad i bevakning/data/arsrapporter.yaml (belopp i miljoner i rapportvalutan). */
export type ArRad = {
  ar: number;
  slut?: string;
  oms?: number;
  brutto?: number;
  ebit?: number;
  ebitda?: number;
  ptax?: number;
  vinst?: number;
  eps?: number;
  aktier?: number;
  utd?: number;
  imm?: number;
  mat?: number;
  fin?: number;
  at?: number;
  kassa?: number;
  ot?: number;
  ta?: number;
  ek?: number;
  ls?: number;
  ks?: number;
  nd?: number;
  cfo?: number;
  cfi?: number;
  cff?: number;
  pe?: number;
  evebit?: number;
};

/** Historiken år för år, i procent – samma mått som drivarna, så att de går att jämföra. */
export type HistAr = {
  ar: number;
  oms: number | null;
  tillvaxt: number | null;
  brutto: number | null;
  marginal: number | null;
  ebitda: number | null;
  avskrivningar: number | null;
  /** Investeringskassaflödet (inkl. förvärv) i procent av omsättningen – Börsdata har ingen ren capex. */
  capex: number | null;
  rorelsekapital: number | null;
  skatt: number | null;
  ranta: number | null;
  utdelning: number | null;
  kortfristiga: number | null;
  skuldandel: number | null;
  ovriga: number | null;
  sbc: number | null;
  leasing: number | null;
  /** Förvärvsavskrivningar och förvärv: Börsdata skiljer inte ut dem (förvärven ingår i investeringskassaflödet). */
  ppa: number | null;
  forvarv: number | null;
  roic: number | null;
  /** Andelen av NOPAT som inte blev fritt kassaflöde (rörelse + investeringar) – återinvesteringen, förvärv inräknade. */
  aterinvestering: number | null;
  fcfMarginal: number | null;
  ndEbitda: number | null;
  pe: number | null;
  evebit: number | null;
};

const kvot = (a: unknown, b: unknown) => (finns(a) && finns(b) && b !== 0 ? a / b : null);
const pr = (x: number | null) => (x == null || !Number.isFinite(x) ? null : x * 100);

/** Omsättningstillgångarna – rättade till summa tillgångar − anläggningstillgångar när Börsdatas balansräkning inte går
 *  ihop (som Excel-modellens rad 57). */
export const otAv = (r: ArRad) => (finns(r.ta) && finns(r.at) && finns(r.ot) && Math.abs(r.ta - (r.at + r.ot)) > 0.5 ? r.ta - r.at : (r.ot ?? null));
export const nwcAv = (r: ArRad) => {
  const ot = otAv(r);
  return ot != null && finns(r.kassa) && finns(r.ks) ? ot - r.kassa - r.ks : null;
};
export const icAv = (r: ArRad) => {
  const n = nwcAv(r);
  return finns(r.at) && n != null ? r.at + n : null;
};

/** Effektiv skatt ett år (andel), när resultatet före skatt är positivt och skatten rimlig (0–50 %). */
const skattAr = (r: ArRad) => {
  const s = finns(r.ptax) && finns(r.vinst) && r.ptax > 0 ? (r.ptax - r.vinst) / r.ptax : null;
  return s != null && s > 0 && s < 0.5 ? s : null;
};
/** Skattesatsen Excel-modellen räknar NOPAT med ett historiskt år: årets om den är rimlig, annars medianen (0–50 %). */
function skattsatser(rader: ArRad[], reserv: number): number[] {
  const median_ = median(rader.map(skattAr).filter(finns));
  const fall = Math.min(Math.max(median_ ?? P(reserv), 0), 0.5);
  return rader.map((r) => skattAr(r) ?? fall);
}

export function historik(rader: ArRad[], skattReserv = 22): HistAr[] {
  const sorterade = [...rader].sort((a, b) => a.ar - b.ar);
  const satser = skattsatser(sorterade, skattReserv);
  return sorterade.map((r, i) => {
    const forra = i > 0 && sorterade[i - 1].ar === r.ar - 1 ? sorterade[i - 1] : null;
    const oms = finns(r.oms) ? r.oms : null;
    const avskr = finns(r.ebitda) && finns(r.ebit) ? r.ebitda - r.ebit : null;
    const s = satser[i];
    const ic = icAv(r);
    const icForra = forra ? icAv(forra) : null;
    const nopat = finns(r.ebit) ? r.ebit * (1 - s) : null;
    const snitt = ic != null && icForra != null ? (ic + icForra) / 2 : null;
    const finansnetto = finns(r.ptax) && finns(r.ebit) ? r.ptax - r.ebit : null;
    const utdelning = finns(r.utd) && finns(r.aktier) ? r.utd * r.aktier : null;
    const fcf = finns(r.cfo) && finns(r.cfi) ? r.cfo + r.cfi : null;
    // Övriga rörelseposter: det som skiljer kassaflödet från rörelsen från NOPAT + avskrivningar − ökningen av
    // rörelsekapitalet (Excel-modellens rad 103).
    const nwc = nwcAv(r);
    const nwcForra = forra ? nwcAv(forra) : null;
    const plugg =
      finns(r.cfo) && nopat != null && finns(r.ebitda) && finns(r.ebit) && nwc != null && nwcForra != null
        ? r.cfo - nopat - (r.ebitda - r.ebit) + nwc - nwcForra
        : null;
    return {
      ar: r.ar,
      oms,
      tillvaxt: pr(forra && finns(forra.oms) && forra.oms > 0 && oms != null ? oms / forra.oms - 1 : null),
      brutto: pr(kvot(r.brutto, oms)),
      marginal: pr(kvot(r.ebit, oms)),
      ebitda: pr(kvot(r.ebitda, oms)),
      avskrivningar: pr(avskr != null && avskr >= 0 ? kvot(avskr, oms) : null),
      capex: pr(finns(r.cfi) ? kvot(-r.cfi, oms) : null),
      rorelsekapital: pr(kvot(nwcAv(r), oms)),
      skatt: pr(skattAr(r)),
      ranta: pr(finansnetto != null && forra && finns(forra.nd) && forra.nd > 0 ? -finansnetto / forra.nd : null),
      utdelning: pr(utdelning != null && fcf != null && fcf > 0 ? utdelning / fcf : null),
      kortfristiga: pr(kvot(r.ks, oms)),
      skuldandel: pr(kvot(r.ls, r.ta)),
      ovriga: pr(kvot(plugg, oms)),
      sbc: null,
      leasing: null,
      ppa: null,
      forvarv: null,
      roic: pr(nopat != null && snitt != null && snitt > 0 ? nopat / snitt : null),
      aterinvestering: pr(nopat != null && nopat > 0 && fcf != null ? (nopat - fcf) / nopat : null),
      fcfMarginal: pr(kvot(fcf, oms)),
      ndEbitda: finns(r.nd) && finns(r.ebitda) && r.ebitda > 0 ? r.nd / r.ebitda : null,
      pe: finns(r.pe) && r.pe > 0 ? r.pe : null,
      evebit: finns(r.evebit) && r.evebit > 0 ? r.evebit : null,
    };
  });
}

/** Räkenskaperna för de historiska åren, med samma rader som prognosen (Excel-modellens kolumner B–I). Kassaflödet:
 *  FCFF = kassaflödet från rörelsen + investeringarna (Börsdatas fria kassaflöde), övriga poster är pluggen mot det
 *  rapporterade kassaflödet från rörelsen, och ny upplåning är finansieringskassaflödet utan utdelningen – så att
 *  kassaöverskottet blir årets kassaflöde. Räntan ingår redan i kassaflödet från rörelsen. */
export function rakenskaperHistorik(rader: ArRad[], skattReserv = 22): Ar[] {
  const sorterade = [...rader].sort((a, b) => a.ar - b.ar);
  const satser = skattsatser(sorterade, skattReserv);
  const v = (x: unknown) => (finns(x) ? x : NaN);
  return sorterade.map((r, i) => {
    const forra = i > 0 && sorterade[i - 1].ar === r.ar - 1 ? sorterade[i - 1] : null;
    const s = satser[i];
    const oms = v(r.oms);
    const brutto = v(r.brutto);
    const ebitda = v(r.ebitda);
    const ebit = v(r.ebit);
    const skattEbit = -s * ebit;
    const nopat = ebit + skattEbit;
    const ptax = v(r.ptax);
    const vinst = v(r.vinst);
    const finansnetto = ptax - ebit;
    const ot = v(otAv(r));
    const kassa = v(r.kassa);
    const at = v(r.at);
    const mat = v(r.mat);
    const fin = v(r.fin);
    const imm = v(r.imm);
    const ta = v(r.ta);
    const ks = v(r.ks);
    const ls = v(r.ls);
    const ek = v(r.ek);
    const nwc = v(nwcAv(r));
    const nwcForra = forra ? v(nwcAv(forra)) : NaN;
    const ic = v(icAv(r));
    const icForra = forra ? v(icAv(forra)) : NaN;
    const snitt = (ic + icForra) / 2;
    const dNwc = nwcForra - nwc;
    const cfo = v(r.cfo);
    const cfi = v(r.cfi);
    const cff = v(r.cff);
    const utdelning = finns(r.utd) && finns(r.aktier) ? -r.utd * r.aktier : NaN;
    const fcff = cfo + cfi;
    const nyUpplaning = cff - (finns(utdelning) ? utdelning : 0);
    const nd = v(r.nd);
    return {
      ar: r.ar,
      t: 0,
      oms,
      tillvaxt: forra && finns(forra.oms) && forra.oms > 0 ? oms / forra.oms - 1 : NaN,
      kostnadSalda: brutto - oms,
      brutto,
      rorelsekostnader: ebitda - brutto,
      ebitda,
      avskr: ebit - ebitda,
      avskrOrd: ebit - ebitda,
      ebita: NaN,
      ppa: NaN,
      ebit,
      skattEbit,
      nopat,
      nopatA: nopat,
      finansnetto,
      ptax,
      skatt: vinst - ptax,
      skatteskold: -finansnetto * s,
      vinst,
      eps: finns(r.eps) ? r.eps : finns(r.aktier) && r.aktier > 0 ? vinst / r.aktier : NaN,
      ot,
      kassa,
      ovrigaOt: ot - kassa,
      at,
      mat,
      fin,
      imm,
      ovrigaAt: at - mat - fin - imm,
      ta,
      ks,
      ls,
      tl: ks + ls,
      ek,
      ekVinst: NaN,
      ekDiff: NaN,
      nwc,
      nd,
      ic,
      roic: snitt > 0 ? nopat / snitt : NaN,
      ndEbitda: ebitda > 0 ? nd / ebitda : NaN,
      ovrigaPoster: cfo - nopat + (ebit - ebitda) - dNwc,
      sbc: NaN,
      dNwc,
      capex: cfi,
      forvarv: NaN,
      leasing: NaN,
      fcffFore: fcff,
      fcff,
      nyUpplaning,
      finansnettoEfterSkatt: NaN,
      fcfe: fcff + nyUpplaning,
      utdelning,
      kassaoverskott: cfo + cfi + cff,
      aterinvestering: nopat > 0 ? (nopat - fcff) / nopat : NaN,
      andel: NaN,
      tid: NaN,
      faktor: NaN,
      pv: NaN,
    };
  });
}

export function median(x: number[]): number | null {
  const s = x.filter(finns).sort((a, b) => a - b);
  if (!s.length) return null;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Min, median och max för ett mått de senaste n åren. */
export function spann(h: HistAr[], falt: keyof HistAr, n = 8): { min: number; median: number; max: number; antal: number } | null {
  const v = h
    .slice(-n)
    .map((x) => x[falt])
    .filter(finns);
  if (!v.length) return null;
  return { min: Math.min(...v), median: median(v)!, max: Math.max(...v), antal: v.length };
}

export type Standard = { avkastningskrav: number; laneranta: number; g: number; skatt: number; terminal: 1 | 2; mitt_ar: boolean; ppa_avdrag?: boolean };

const avrunda = (x: number, steg = 0.5) => Math.round(x / steg) * steg;
const klamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const tomRad = (): Rad => Array.from({ length: EGNA_AR }, () => null);
const radMed = (varden: Record<number, number>): Rad => {
  const r = tomRad();
  for (const [t, v] of Object.entries(varden)) r[Number(t) - 1] = v;
  return r;
};

/** Ankaråren i antagandetabellens korta vy (sedan 2 november 2026): år 1 och 2 (det man vet något om), år 5 och år 10.
 *  Åren emellan räknas som en rak linje mellan ankaren; vyn Alla år visar och låter en ändra varje år. */
export const ANKAR: readonly number[] = [1, 2, 5, 10];
/** Raden med åren mellan ankaråren fyllda rakt: mellan två ankare där det senare är ifyllt och skiljer sig från det
 *  förra (ifyllt eller ärvt) blir åren emellan en rak linje (två decimaler); är det senare ankaret tomt eller lika ärvs
 *  värdet (tomma rutor). `v1` är utfallet år 1 fylls från när rutan är tom. */
export function interpolera(rad: Rad, v1: number): Rad {
  const r: Rad = Array.from({ length: EGNA_AR }, (_, i) => rad[i] ?? null);
  let eff = finns(r[0]) ? r[0] : v1;
  for (let k = 1; k < ANKAR.length; k++) {
    const a = ANKAR[k - 1];
    const b = ANKAR[k];
    const vb = r[b - 1];
    for (let t = a + 1; t < b; t++) r[t - 1] = finns(vb) && Math.abs(vb - eff) > 1e-9 ? Math.round((eff + ((vb - eff) * (t - a)) / (b - a)) * 100) / 100 : null;
    if (finns(vb)) eff = vb;
  }
  return r;
}
/** Sant när raden går att visa med bara ankaråren: åren emellan är tomma (ärvda) eller den raka linjen mellan ankaren. */
export function ankarKompatibel(rad: Rad, v1: number): boolean {
  const fyll = (x: Rad) => {
    let f = v1;
    return x.map((v) => (finns(v) ? (f = v) : f));
  };
  const a = fyll(Array.from({ length: EGNA_AR }, (_, i) => rad[i] ?? null));
  const b = fyll(interpolera(rad, v1));
  return a.every((v, i) => Math.abs(v - b[i]) < 0.0051);
}

/** Utfallet senaste helåret som drivare (procent) – det år 1 fylls från. Rimliga gränser; leasing, SBC och övriga poster
 *  börjar på noll (som i Excel-modellen), räntan på låneräntan när utfallet är orimligt. */
export function utfallUr(h: HistAr[]): Utfall {
  const s = h.at(-1);
  if (!s) return {};
  // Övriga poster, SBC och leasing börjar på noll som i Excel-modellen; utdelningen på senaste årets andel av det fria
  // kassaflödet (högst 100 %), så att kassan inte växer orimligt i balansräkningen.
  const ut: Utfall = { ovriga: 0, sbc: 0, leasing: 0, forvarv: 0, utdelning: s.utdelning != null && Number.isFinite(s.utdelning) ? Math.round(Math.min(100, Math.max(0, s.utdelning)) * 100) / 100 : 0 };
  const satt = (d: Drivare, v: number | null, lo = -Infinity, hi = Infinity) => {
    if (v != null && Number.isFinite(v) && v >= lo && v <= hi) ut[d] = Math.round(v * 1e4) / 1e4;
  };
  satt('tillvaxt', s.tillvaxt);
  satt('brutto', s.brutto);
  satt('ebitda', s.ebitda);
  satt('marginal', s.marginal);
  satt('capex', s.capex, 0);
  satt('rorelsekapital', s.rorelsekapital);
  satt('skatt', s.skatt, 0, 60);
  satt('ranta', s.ranta, 0, 20);
  satt('kortfristiga', s.kortfristiga, 0);
  satt('skuldandel', s.skuldandel, 0, 100);
  return ut;
}

/** Förslag ur historiken – en utgångspunkt att ändra, inte en prognos: medianen de senaste fem åren (rörelsekapitalet:
 *  snittet de senaste tre, som i Excel-modellen), inom rimliga gränser. År 1 skrivs ut, de andra åren fylls från året
 *  före; tillväxten glider mot g fram till år 5 (ankaråret – åren 3 och 4 är en rak linje, så att förslaget går att visa
 *  med ankaråren; till 2 november 2026 ett steg år 4). Bruttomarginalen, räntan och skulderna följer utfallet (som i
 *  Excel). Investeringskassaflödet utöver capex (som ligger mellan en och en och en halv gånger avskrivningarna) blir
 *  förvärv, halverade till år 5 som tillväxten – så att tillväxten med förvärv också betalar för dem. Med metod 2 är ROIC i
 *  terminalen medianen de senaste fem åren (minst g + 2 procentenheter). */
export function forslag(h: HistAr[], s: Standard): Antaganden {
  const sista = (falt: keyof HistAr, n: number) =>
    h
      .slice(-n)
      .map((x) => x[falt])
      .filter(finns);
  const med = (falt: keyof HistAr, n = 5) => median(sista(falt, n));
  const t = klamp(avrunda(med('tillvaxt') ?? 4), -5, 15);
  const m = klamp(avrunda(med('marginal') ?? 10), -20, 60);
  const avskr = klamp(avrunda(med('avskrivningar') ?? 3), 0, 40);
  const inv = med('capex');
  const capex = avrunda(klamp(inv != null ? Math.max(inv, 0) : avskr, avskr, Math.max(avskr * 1.5, avskr + 1)));
  const forvarv = avrunda(klamp(inv != null ? Math.max(0, inv - capex) : 0, 0, 40));
  const nwc3 = sista('rorelsekapital', 3);
  const nwc = klamp(avrunda(nwc3.length ? nwc3.reduce((x, y) => x + y, 0) / nwc3.length : 10), -50, 100);
  const skatt = med('skatt');
  const roic5 = med('roic');
  return {
    version: 2,
    tillvaxt: interpolera(radMed({ 1: t, 5: klamp(avrunda((t + s.g) / 2), s.g, 8) }), t),
    ebitda: radMed({ 1: m + avskr }),
    marginal: radMed({ 1: m }),
    ppa: tomRad(),
    capex: radMed({ 1: capex }),
    forvarv: forvarv > 0 ? interpolera(radMed({ 1: forvarv, 5: avrunda(forvarv / 2) }), forvarv) : tomRad(),
    rorelsekapital: radMed({ 1: nwc }),
    skatt: radMed({ 1: skatt != null && skatt >= 10 && skatt <= 40 ? avrunda(skatt) : s.skatt }),
    ovriga: tomRad(),
    sbc: tomRad(),
    leasing: tomRad(),
    brutto: tomRad(),
    ranta: tomRad(),
    utdelning: tomRad(),
    kortfristiga: tomRad(),
    skuldandel: tomRad(),
    avkastningskrav: s.avkastningskrav,
    laneranta: s.laneranta,
    g: s.g,
    terminal: s.terminal,
    terminal_roic: s.terminal === 2 && roic5 != null ? klamp(avrunda(roic5), s.g + 2, 50) : null,
    mitt_ar: s.mitt_ar,
    drivare: 'ebit',
    // Förvärvsavskrivningar i ett aktieförvärv är inte avdragsgilla (dcf/regler.yaml) – skatten räknas på EBITA.
    ppa_avdrag: s.ppa_avdrag === true,
  };
}

/** Antagandena i dagens form (version 2). Den första formen – tillväxt och EBIT-marginal år 1–3, ett tal för år 4–10 och
 *  avskrivningarna i procent – blir samma modell: år 4 får mellanperiodens tal och EBITDA-marginalen = EBIT + avskrivningar. */
export function normalisera(x: unknown): Antaganden {
  const a = (x ?? {}) as Record<string, unknown>;
  const rad = (v: unknown): Rad => {
    const r = tomRad();
    if (Array.isArray(v)) v.slice(0, EGNA_AR).forEach((y, i) => (r[i] = finns(y) ? y : null));
    return r;
  };
  const skalar = {
    avkastningskrav: tal(a.avkastningskrav, 9),
    laneranta: tal(a.laneranta, 5),
    g: tal(a.g, 2),
    terminal: (a.terminal === 2 ? 2 : 1) as 1 | 2,
    terminal_roic: finns(a.terminal_roic) ? a.terminal_roic : null,
    mitt_ar: a.mitt_ar !== false,
    drivare: (a.drivare === 'ebita' ? 'ebita' : 'ebit') as 'ebit' | 'ebita',
    // Utan uppgift: inte avdragsgilla (standard sedan 1 november 2026; en DCF sparad före dess har inga
    // förvärvsavskrivningar, så valet gör ingen skillnad för den).
    ppa_avdrag: a.ppa_avdrag === true,
  };
  if (a.version === 2) return { version: 2, ...(Object.fromEntries(DRIVARE.map((d) => [d, rad(a[d])])) as Record<Drivare, Rad>), ...skalar };
  const t = Array.isArray(a.tillvaxt) ? a.tillvaxt : [];
  const m = Array.isArray(a.marginal) ? a.marginal : [];
  const avskr = tal(a.avskrivningar, 0);
  const fyra = (v: unknown[], mellan: unknown, plus = 0) => radMed({ 1: tal(v[0]) + plus, 2: tal(v[1]) + plus, 3: tal(v[2]) + plus, 4: tal(mellan) + plus });
  return {
    version: 2,
    tillvaxt: fyra(t, a.tillvaxt_mellan),
    marginal: fyra(m, a.marginal_mellan),
    ebitda: fyra(m, a.marginal_mellan, avskr),
    ppa: tomRad(),
    capex: radMed({ 1: tal(a.capex) }),
    forvarv: radMed({ 1: 0 }),
    rorelsekapital: radMed({ 1: tal(a.rorelsekapital) }),
    skatt: radMed({ 1: tal(a.skatt, 22) }),
    ovriga: radMed({ 1: 0 }),
    sbc: radMed({ 1: 0 }),
    leasing: radMed({ 1: 0 }),
    brutto: tomRad(),
    ranta: tomRad(),
    utdelning: tomRad(),
    kortfristiga: tomRad(),
    skuldandel: tomRad(),
    ...skalar,
  };
}

/** Utgångsläget ur senaste helåret (årsraden) – kursen och valutakvoten läggs till av sidan. */
export function basUr(r: ArRad, h: HistAr[] = []): Omit<Bas, 'kurs' | 'fx'> | null {
  const nwc = nwcAv(r);
  if (!finns(r.oms) || r.oms <= 0 || !finns(r.aktier) || r.aktier <= 0 || nwc == null) return null;
  const balans: Balans | null =
    finns(r.kassa) && finns(r.ks) && finns(r.mat) && finns(r.fin) && finns(r.imm) && finns(r.at) && finns(r.ta) && finns(r.ls) && finns(r.ek)
      ? { kassa: r.kassa, ks: r.ks, mat: r.mat, fin: r.fin, imm: r.imm, ovriga: r.at - r.mat - r.fin - r.imm, ta: r.ta, ls: r.ls, ek: r.ek }
      : null;
  return {
    ar: r.ar,
    slut: r.slut ?? null,
    omsattning: r.oms,
    rorelsekapital: nwc,
    investerat: icAv(r),
    nettoskuld: finns(r.nd) ? r.nd : 0,
    aktier: r.aktier,
    utfall: utfallUr(h.filter((x) => x.ar <= r.ar)),
    balans,
  };
}

/** Rullar antagandena framåt när ett nytt helår kommit: år 2–10 blir år 1–9 och år 10 fylls från året före. År 1 får
 *  det värde det hade som år 2 – en tom ruta ärver år 1 – och en rad som följt utfallet fortsätter göra det, nu det nya. */
export function rullaFram(a: Antaganden, steg = 1): Antaganden {
  const x: Antaganden = JSON.parse(JSON.stringify(a));
  for (let i = 0; i < steg; i++)
    for (const d of DRIVARE) {
      const rad = x[d] ?? tomRad();
      x[d] = [rad[1] ?? rad[0] ?? null, ...rad.slice(2), null];
    }
  return x;
}

/** Gränserna för varje drivare (procent) – samma i formuläret, i Workern och i kontrollen. */
export const GRANSER: Record<Drivare | 'avkastningskrav' | 'laneranta' | 'g' | 'terminal_roic', [number, number]> = {
  tillvaxt: [-50, 100],
  ebitda: [-100, 100],
  marginal: [-100, 100],
  ppa: [0, 50],
  capex: [0, 100],
  forvarv: [0, 100],
  rorelsekapital: [-100, 200],
  skatt: [0, 60],
  ovriga: [-50, 50],
  sbc: [0, 50],
  leasing: [0, 50],
  brutto: [-100, 100],
  ranta: [0, 30],
  utdelning: [0, 100],
  kortfristiga: [0, 1000],
  skuldandel: [0, 100],
  avkastningskrav: [1, 30],
  laneranta: [0, 30],
  g: [-5, 10],
  terminal_roic: [1, 200],
};
