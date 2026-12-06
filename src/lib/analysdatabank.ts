// Analysdatabanken (analysdatabank/_om-analysdatabanken.md): min skrivna analys av ett bolag jag vill investera i –
// steget efter djupanalysen. Flödet per bolag och varv:
//   1. Utkastet – Claude skriver det när jag dömt Investera i Djupanalys (körningen Analysutkastet,
//      prompter/analysutkast.md) ur djupdykningen och mina markeringar, kommentarer och frågor: 2–3 sidor i en fast form.
//      Claudes ord, låst (analysdatabank/utkast/).
//   2. Mina versioner – jag skriver om utkastet på /analysdatabank/<bolag>/ och sparar; varje sparad version är ett
//      inlägg i dagboken (typ databank, besked version, avser = utkastets id), mina ord.
//   3. Granskningen – Sparringpartnern som djävulens advokat granskar den version jag har framför mig (knappen Granska,
//      Workern POST /api/analysgranskning, prompter/analysgranskning.md); svaret sparas i analysdatabank/granskning/.
//      Jag skriver om igen och kan granska igen – så många varv jag vill.
//   4. Godkänd – jag godkänner den slutliga versionen med riktkurs, köpintervall, övertygelse och risk/reward (besked
//      godkand). Först då står analysen i banken. Struken (besked struken) = läggs inte i banken, med mitt skäl.
// I banken har en godkänd analys ett läge: Ägs (bolaget finns i en portfölj), I köpläge (kursen inom eller under
// köpintervallet) eller Väntar på pris – och en omprövning när den är ett år gammal eller kursen nått riktkursen: skulle
// jag köpa i dag, till det här priset, med den här analysen? En omprövning är en ny version som godkänns på nytt.
//
// Här också två delar av flödet runt om: arkivet för bolagen jag sa nej till (de avfärdade på analyslistan, med kursen
// då och nu, och uppföljningen när kursen rört sig mycket – besked uppfoljd) och tratten (hur många bolag som går vidare
// i varje steg, hur länge de ligger där, var idéerna kommer ifrån och hur ofta förstudiens förslag stämde med mitt beslut).
import { getCollection, type CollectionEntry } from 'astro:content';
import { data, dagStart, idag, dagarMellan, plusManader, rentText, type DagbokPost } from './data';
import { analyslista, avfardade, iDjupanalys, arHoltScreen, type ListPost } from './analyslista';
import { forstudier } from './forstudie';
import { djupdykningar } from './djupdykning';
import { bevakningslista } from './bevakningslista';
import { regler } from './oversyn';
import { textnyckel } from './textnyckel';
import { originalsidor } from './loader';
import { fargkoda, rakna } from './fargkod';
import { forBolag, attBemota, type Markering } from './markeringar';
import { senastePerAvser, svarUrl, type Svar } from './sparring';
import { inprisat } from './inprisat';
import { dcfData } from './dcfdata';
import { scenarioFor } from './dcfscenario';

export type Utkast = CollectionEntry<'analysutkast'>;
export type Granskning = CollectionEntry<'analysgranskningar'>;

/** Körningens namn i bevakning/korningar.yaml. */
export const KORNING = 'Analysutkastet';
/** Djupanalysen har två platser (sidan Analyslistan) och ska avgöras inom tre veckor – därefter står bolaget i kön. */
export const DJUP_DAGAR = 21;
/** En godkänd analys omprövas efter ett år. */
export const OMPROVA_DAGAR = 365;
/** Utkasten skrivs för domar från och med den här dagen (då Analysdatabanken kom). */
export const FRAN = new Date('2026-11-07T00:00:00Z');

export type Status = 'utkast' | 'arbete' | 'granskad' | 'godkand' | 'struken';
export const STATUS: Record<Status, string> = {
  utkast: 'Claudes utkast',
  arbete: 'Under arbete',
  granskad: 'Granskad',
  godkand: 'Godkänd',
  struken: 'Struken',
};
export const STATUS_TAGG: Record<Status, string> = { utkast: 'tagg--massing', arbete: 'tagg--massing', granskad: 'tagg--bevaka', godkand: 'tagg--ljus', struken: '' };
/** Inriktningen: köpanalys, säljanalys eller neutral – som jag
 *  bad om. Utkasten före den saknar fältet och är neutrala. */
export type Inriktning = 'kop' | 'salj' | 'neutral';
export const INRIKTNING: Record<Inriktning, string> = { kop: 'Köpanalys', salj: 'Säljanalys', neutral: 'Neutral analys' };
export const INRIKTNING_TAGG: Record<Inriktning, string> = { kop: 'tagg--ljus', salj: 'tagg--varning', neutral: '' };
/** Utkastets inriktning när den är vald – null för de äldre utkasten (neutrala). */
export const inriktningAv = (u: Utkast): Inriktning | null => (u.data.inriktning as Inriktning | undefined) ?? null;
export const DOM_NAMN: Record<string, string> = { redo: 'Redo att godkänna', nastan: 'Nästan – några frågor kvar', inte: 'Inte än' };
export const DOM_TAGG: Record<string, string> = { redo: 'tagg--ljus', nastan: 'tagg--bevaka', inte: 'tagg--varning' };

export type Lage = 'ags' | 'kopläge' | 'vantar';
export const LAGE: Record<Lage, string> = { ags: 'Ägs', kopläge: 'I köpläge', vantar: 'Väntar på pris' };
export const LAGE_TAGG: Record<Lage, string> = { ags: 'tagg--ljus', kopläge: 'tagg--massing', vantar: '' };

/** Idékällorna – var bolaget kom ifrån när det lades på analyslistan (fältet kalla_ide, sedan 9 november 2026). */
export const IDEKALLA: Record<string, string> = {
  holt: 'HOLT-screen',
  screen: 'Annan screen',
  mote: 'Möte',
  innehav: 'Peer, kund eller leverantör till ett innehav',
  rapport: 'Rapport eller presentation',
  sparring: 'Sparringpartnern eller en agent',
  analytiker: 'Analytiker eller expertsamtal',
  media: 'Artikel, poddar, sociala medier',
  annat: 'Annat',
};

/** Fingeravtrycket av en text – samma i webbläsaren och i Workern (src/lib/textnyckel.ts). */
export const nyckel = textnyckel;

/** Ett tal ur en text som "45,97 USD (6 nov 2026, NYSE)" – kursen och valutan, eller null. */
export function kursUr(s: string | null | undefined): { kurs: number; valuta: string | null } | null {
  if (!s) return null;
  const m = /(\d[\d\s ]*(?:[.,]\d+)?)\s*([A-Z]{3})?/.exec(String(s));
  if (!m) return null;
  const kurs = Number(m[1].replace(/[\s ]/g, '').replace(',', '.'));
  return Number.isFinite(kurs) && kurs > 0 ? { kurs, valuta: m[2] ?? null } : null;
}

/** Äldst först: dagen inlägget gäller, sedan när det skrevs, sedan filnamnet. */
const aldstForst = (a: DagbokPost, b: DagbokPost) =>
  a.data.datum.getTime() - b.data.datum.getTime() || a.data.skriven.getTime() - b.data.skriven.getTime() || a.id.localeCompare(b.id);

/** Kursen nu för ett bolag: kursjobbets siffror (bevakningslistan, analyslistan och innehaven). */
export async function kursNu(id: string): Promise<{ kurs: number; valuta: string; dag: string | null } | null> {
  const bl = await bevakningslista();
  const t = bl.lista.find((b) => b.id === id)?.tal ?? bl.alla.find((b) => b.id === id)?.tal ?? bl.innehavTal[id] ?? bl.bolagTal[id] ?? null;
  if (!t || typeof t.kurs !== 'number' || !(t.kurs > 0)) return null;
  return { kurs: t.kurs, valuta: String(t.valuta ?? ''), dag: (t.kursdag as string | undefined) ?? null };
}

export type Analys = {
  bolag: string;
  namn: string;
  utkast: Utkast;
  /** Mina inlägg om utkastet – versionerna, godkännandena och strykningen – äldst först. */
  versioner: DagbokPost[];
  /** Granskningarna av analysen, senaste först. */
  granskningar: Granskning[];
  status: Status;
  /** Texten jag arbetar med nu: den senaste sparade versionen, annars utkastet. */
  text: string;
  html: string;
  /** Färgkoden i texten: antalet gröna och röda markeringar. */
  fargkod: { pos: number; neg: number };
  aktuell: { slag: 'utkast' | 'version'; id: string; datum: Date; skriven: Date };
  /** Den senaste godkända versionen – det som står i banken (också medan jag skriver på en ny version). */
  godkand: DagbokPost | null;
  struken: DagbokPost | null;
  /** Den senaste granskningen gäller texten jag har framför mig. */
  granskadNu: boolean;
  riktkurs: number | null;
  valuta: string | null;
  kopLag: number | null;
  kopHog: number | null;
  overtygelse: number | null;
  riskReward: number | null;
  kurs: { kurs: number; valuta: string; dag: string | null } | null;
  /** Uppsidan mot riktkursen i procent, när valutan är densamma. */
  uppsida: number | null;
  portfoljer: string[];
  /** Säljanalysen av ett bolag jag avfärdat (inriktningen salj och bolaget avfärdat på analyslistan, Eric 19 november
   *  2026): den står vid nejet och under arbete – aldrig i banken bland köpcasen, utan läge och utan i tratten. */
  nej: boolean;
  /** Läget i banken – bara för en godkänd analys som inte är ett nej. */
  lage: Lage | null;
  /** Varför analysen ska omprövas, eller null. */
  omprova: string | null;
  /** Spåret: varje röd och avgörande markering om bolaget – Sparringpartnerns svar och var analysen bemöter den. */
  spar: SparRad[];
  /** Röda och avgörande markeringar gjorda efter godkännandet – de sätter igång en omprövning. */
  nyaEfterGodkannande: Markering[];
  href: string;
};

/** En rad i spåret: markeringen, Sparringpartnerns senaste svar och var analysen bemöter den –
 *  utkastets fält sparet (prompt 1.3). bemott: analysen (ett avsnitt), utelamnad (Inte i analysen, med skälet), saknas
 *  (utkastet nämner den inte) eller ny (gjord efter utkastet – nästa omgång bemöter den). */
export type SparRad = {
  m: Markering;
  svar: { status: string; slag: string; url: string } | null;
  avsnitt: string | null;
  hur: string | null;
  bemott: 'analysen' | 'utelamnad' | 'saknas' | 'ny';
};

const href = (bolag: string) => `/analysdatabank/${bolag}/`;
export const analysHref = href;

let cache: Analys[] | null = null;

/** Alla analyser – den senaste omgången per bolag (det senaste utkastet), senast ändrad först. */
export async function analyser(): Promise<Analys[]> {
  if (cache) return cache;
  const d = await data();
  const utkastAlla = (await getCollection('analysutkast')).sort((a, b) => b.data.datum.getTime() - a.data.datum.getTime() || b.id.localeCompare(a.id));
  const granskAlla = (await getCollection('analysgranskningar')).sort((a, b) => b.data.skriven.getTime() - a.data.skriven.getTime() || b.id.localeCompare(a.id));
  const inlagg = d.dagbok.filter((p) => p.data.typ === 'databank' && p.data.besked !== 'uppfoljd').sort(aldstForst);
  const svaren: Map<string, Svar> = await senastePerAvser();
  const avfardadeNu = new Set(avfardade(await analyslista()).map((x) => x.id));
  const senasteUtkast = new Map<string, Utkast>();
  for (const u of utkastAlla) if (!senasteUtkast.has(u.data.bolag)) senasteUtkast.set(u.data.bolag, u);
  const ut: Analys[] = [];
  const nu = idag();
  for (const u of senasteUtkast.values()) {
    const versioner = inlagg.filter((p) => p.data.avser === u.id);
    const granskningar = granskAlla.filter((g) => g.data.utkast === u.id);
    const sista = versioner.at(-1) ?? null;
    const sparade = versioner.filter((p) => p.data.besked === 'version' || p.data.besked === 'godkand');
    const senasteText = sparade.at(-1) ?? null;
    const godkand = [...versioner].reverse().find((p) => p.data.besked === 'godkand') ?? null;
    const text = senasteText ? (senasteText.body ?? '').trim() : (u.body ?? '').trim();
    // Min version är ett dagboksinlägg: bilderna ur källorna får originalsidan som i utkastet (src/lib/loader.ts).
    // Färgkoden ({+ … +} grönt, {- … -} rött) blir färgade spann (src/lib/fargkod.ts).
    const html = fargkoda(senasteText ? originalsidor(senasteText.rendered?.html ?? '') : (u.rendered?.html ?? ''));
    const aktuell = senasteText
      ? { slag: 'version' as const, id: senasteText.id, datum: senasteText.data.datum, skriven: senasteText.data.skriven }
      : { slag: 'utkast' as const, id: u.id, datum: u.data.datum, skriven: u.data.datum };
    const g0 = granskningar[0] ?? null;
    const granskadNu = Boolean(g0 && g0.data.nyckel && g0.data.nyckel === nyckel(text));
    let status: Status;
    if (sista?.data.besked === 'struken') status = 'struken';
    else if (sista?.data.besked === 'godkand') status = 'godkand';
    else if (g0 && g0.data.skriven.getTime() >= aktuell.skriven.getTime()) status = 'granskad';
    else status = senasteText ? 'arbete' : 'utkast';
    const kalla = godkand ?? null;
    const tal = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
    const riktkurs = tal(kalla?.data.malkurs) ?? tal(u.data.riktkurs);
    const valuta = (kalla?.data.valuta as string | undefined) ?? u.data.valuta ?? null;
    const kopLag = tal(kalla?.data.kop_lag) ?? tal(u.data.kop_lag);
    const kopHog = tal(kalla?.data.kop_hog) ?? tal(u.data.kop_hog);
    const kurs = await kursNu(u.data.bolag);
    const sammaValuta = kurs && valuta && kurs.valuta.toUpperCase() === valuta.toUpperCase();
    const uppsida = riktkurs && kurs && sammaValuta ? Math.round((riktkurs / kurs.kurs - 1) * 1000) / 10 : null;
    const portfoljer = [...new Set(d.innehav.filter((i) => i.data.bolag_id === u.data.bolag && !i.data.salt).map((i) => i.data.portfolj))];
    const nej = inriktningAv(u) === 'salj' && avfardadeNu.has(u.data.bolag);
    let lage: Lage | null = null;
    let omprova: string | null = null;
    if (godkand && !nej) {
      lage = portfoljer.length ? 'ags' : kurs && sammaValuta && kopHog && kurs.kurs <= kopHog ? 'kopläge' : 'vantar';
      const alder = dagarMellan(dagStart(godkand.data.datum), nu);
      if (status === 'godkand' && alder >= OMPROVA_DAGAR) omprova = `ett år sedan analysen godkändes (${alder} dagar)`;
      else if (status === 'godkand' && riktkurs && kurs && sammaValuta && kurs.kurs >= riktkurs) omprova = 'kursen har nått riktkursen';
    }
    // Spåret: mina röda och avgörande markeringar om bolaget, äldst först.
    const bemota = (await forBolag(u.data.bolag)).filter(attBemota).sort((a, b) => a.skapad.localeCompare(b.skapad));
    const iUtkastet = new Map<string, { avsnitt: string; hur: string | null }>();
    for (const r of (u.data.sparet ?? []) as { mk: string[]; avsnitt: string; hur?: string }[]) for (const id of r.mk) iUtkastet.set(id, { avsnitt: r.avsnitt, hur: r.hur ?? null });
    const utkastDag = dagStart(u.data.datum).getTime();
    const spar: SparRad[] = bemota.map((m) => {
      const sv = svaren.get(m.id);
      const k = iUtkastet.get(m.id);
      const bemott: SparRad['bemott'] = k ? (/^inte i analysen/i.test(k.avsnitt) ? 'utelamnad' : 'analysen') : new Date(m.skapad).getTime() >= utkastDag ? 'ny' : 'saknas';
      return { m, svar: sv ? { status: sv.status, slag: sv.slag, url: svarUrl(sv) } : null, avsnitt: k?.avsnitt ?? null, hur: k?.hur ?? null, bemott };
    });
    // Efter godkännandet: en ny röd eller avgörande markering sätter igång en omprövning.
    const nyaEfterGodkannande = godkand ? bemota.filter((m) => new Date(m.skapad).getTime() > godkand.data.skriven.getTime()) : [];
    if (status === 'godkand' && !omprova && nyaEfterGodkannande.length) {
      const avg = nyaEfterGodkannande.filter((m) => m.avgorande).length;
      omprova = `${nyaEfterGodkannande.length === 1 ? 'en ny röd eller avgörande markering' : `${nyaEfterGodkannande.length} nya röda eller avgörande markeringar`} sedan godkännandet${avg ? `, varav ${avg} avgörande` : ''}`;
    }
    ut.push({
      bolag: u.data.bolag,
      namn: u.data.namn,
      utkast: u,
      versioner,
      granskningar,
      status,
      text,
      html,
      fargkod: (({ pos, neg }) => ({ pos, neg }))(rakna(text)),
      aktuell,
      godkand,
      struken: status === 'struken' ? sista : null,
      granskadNu,
      riktkurs,
      valuta,
      kopLag,
      kopHog,
      overtygelse: (kalla?.data.overtygelse as number | undefined) ?? null,
      riskReward: (kalla?.data.risk_reward as number | undefined) ?? null,
      kurs,
      uppsida,
      portfoljer,
      nej,
      lage,
      omprova,
      spar,
      nyaEfterGodkannande,
      href: href(u.data.bolag),
    });
  }
  const sistAndrad = (a: Analys) => Math.max(a.aktuell.skriven.getTime(), a.versioner.at(-1)?.data.skriven.getTime() ?? 0, a.granskningar[0]?.data.skriven.getTime() ?? 0);
  cache = ut.sort((a, b) => sistAndrad(b) - sistAndrad(a));
  return cache;
}

/** Analysen av ett bolag (den senaste omgången), eller null. */
export async function analysFor(bolag: string): Promise<Analys | null> {
  return (await analyser()).find((a) => a.bolag === bolag) ?? null;
}

/** Utkasten av ett bolag, senaste först – de tidigare omgångarna står kvar. */
export async function utkastFor(bolag: string): Promise<Utkast[]> {
  return (await getCollection('analysutkast')).filter((u) => u.data.bolag === bolag).sort((a, b) => b.data.datum.getTime() - a.data.datum.getTime());
}

/** Banken: de godkända analyserna (också de jag skriver om just nu). */
export async function banken(): Promise<Analys[]> {
  return (await analyser()).filter((a) => a.godkand && a.status !== 'struken' && !a.nej).sort((a, b) => a.namn.localeCompare(b.namn, 'sv'));
}
/** Under arbete: utkasten och versionerna som inte är godkända eller strukna. */
export async function underArbete(): Promise<Analys[]> {
  return (await analyser()).filter((a) => a.status === 'utkast' || a.status === 'arbete' || a.status === 'granskad');
}

// ---------------------------------------------------------------- Kön för utkasten

export type KoRad = {
  post: ListPost;
  /** Domen Gå vidare – eller avfärdandet där jag bad om en säljanalys. */
  dom: DagbokPost;
  djupdykning: CollectionEntry<'djupdykningar'> | null;
  /** Inriktningen körningen skriver: neutral efter Gå vidare, säljanalys efter ett avfärdande med säljanalys. */
  inriktning: Inriktning;
  /** Min DCF: utkastet skrivs bara när jag sparat en DCF för bolaget på sajten, så att den
   *  omvända DCF:n (src/lib/inprisat.ts) räknas på mina antaganden. Saknas den väntar bolaget i kön Analyser på den. */
  dcf: { klar: boolean; href: string; skal: string | null };
};

/** Länken till DCF:n för bolaget: bolagets sida när Börsdatas siffror finns, annars sidan för ett nytt bolag – med
 *  basfallet ur djupdykningen (annars förstudien) förifyllt när studien har ett, som knappen DCF med basfallet. */
export async function dcfLank(bolag: string, namn: string, djupdykning: CollectionEntry<'djupdykningar'> | null): Promise<string> {
  const harDcf = (await dcfData()).bolag.some((b) => b.id === bolag);
  const fs = (await forstudier()).filter((f) => f.data.bolag === bolag).sort((a, b) => b.data.datum.getTime() - a.data.datum.getTime());
  const scenario = (djupdykning ? scenarioFor('djupdykning', djupdykning) : null) ?? (fs[0] ? scenarioFor('forstudie', fs[0]) : null);
  const bas = harDcf ? `/dcf/${bolag}/` : '/dcf/ny/';
  if (scenario) return `${bas}?scenario=${encodeURIComponent(scenario.id)}`;
  return harDcf ? bas : `/dcf/ny/?namn=${encodeURIComponent(namn)}`;
}

/** Har jag en sparad DCF som den omvända DCF:n kan räknas på? Skälet när den saknas. */
async function minDcf(bolag: string): Promise<{ klar: boolean; skal: string | null }> {
  const ip = await inprisat(bolag);
  if ('saknas' in ip) return { klar: false, skal: (await dcfData()).bolag.some((b) => b.id === bolag) ? ip.saknas : 'ingen DCF sparad' };
  if (ip.kalla.slag !== 'min-dcf') return { klar: false, skal: 'ingen DCF sparad – bara DCF:ns förslag ur Börsdatas historik' };
  return { klar: true, skal: null };
}

/** Bolagen som väntar på ett utkast: min dom Investera (eller steget Investerat) från och med FRAN – eller ett avfärdande
 *  där jag bad om en säljanalys (inriktningen salj) – utan något utkast
 *  skrivet den dagen eller senare – äldst dom först. Sedan 20 november 2026 skrivs utkastet bara för dem med min sparade
 *  DCF (dcf.klar); de andra väntar på den (utkastKlara och utkastVantarDcf). */
let koCache: Promise<KoRad[]> | null = null;
export function utkastKo(): Promise<KoRad[]> {
  return (koCache ??= byggUtkastKo());
}
async function byggUtkastKo(): Promise<KoRad[]> {
  const d = await data();
  const lista = await analyslista();
  const utk = await getCollection('analysutkast');
  const djup = await djupdykningar();
  const ut: KoRad[] = [];
  for (const x of lista) {
    if (x.steg === 'raderad') continue;
    if (x.steg === 'avfardad') {
      // Avfärdat med säljanalys: det senaste avfärdandet, när jag kryssat i säljanalysen och
      // inget utkast skrivits sedan dess.
      const avf = x.inlagg.filter((p) => p.data.steg === 'avfardad').at(-1);
      if (!avf || avf.data.saljanalys !== true) continue;
      if (utk.some((u) => u.data.bolag === x.id && dagStart(u.data.datum) >= dagStart(avf.data.datum))) continue;
      const n = djup.find((y) => y.data.bolag === x.id) ?? null;
      ut.push({ post: x, dom: avf, djupdykning: n, inriktning: 'salj', dcf: { ...(await minDcf(x.id)), href: await dcfLank(x.id, x.namn, n) } });
      continue;
    }
    const domar = x.inlagg.filter((p) => (p.data.dom === 'investera' || p.data.steg === 'analys' || p.data.steg === 'investerad') && dagStart(p.data.datum) >= FRAN);
    const dom = domar.at(-1);
    if (!dom) continue;
    const finns = utk.some((u) => u.data.bolag === x.id && dagStart(u.data.datum) >= dagStart(domar[0].data.datum));
    if (finns) continue;
    const n = djup.find((y) => y.data.bolag === x.id) ?? null;
    ut.push({ post: x, dom, djupdykning: n, inriktning: 'neutral', dcf: { ...(await minDcf(x.id)), href: await dcfLank(x.id, x.namn, n) } });
  }
  void d;
  return ut.sort((a, b) => a.dom.data.datum.getTime() - b.dom.data.datum.getTime());
}
/** Kön som körningen Analysutkastet skriver ur: bolagen med min sparade DCF. */
export const utkastKlara = async () => (await utkastKo()).filter((r) => r.dcf.klar);
/** Bolagen som väntar på min DCF innan utkastet kan skrivas – i kön Analyser. */
export const utkastVantarDcf = async () => (await utkastKo()).filter((r) => !r.dcf.klar);

// ---------------------------------------------------------------- Djupanalysen som legat för länge

/** Bolagen i Djupanalys som legat där längre än DJUP_DAGAR utan dom – avgör: analys, avfärda eller tillbaka. */
export async function stillastaende(nu: Date = idag()): Promise<{ x: ListPost; dagar: number }[]> {
  return iDjupanalys(await analyslista())
    .filter((x) => !x.dom)
    .map((x) => ({ x, dagar: dagarMellan(x.sedan, nu) }))
    .filter((r) => r.dagar > DJUP_DAGAR);
}

// ---------------------------------------------------------------- Arkivet för nejen

/** Dagen som ÅÅÅÅ-MM-DD (dagStart ger UTC-midnatt). */
const isoDag = (d: Date) => d.toISOString().slice(0, 10);

export type Avfardad = {
  x: ListPost;
  /** Inlägget där jag avfärdade bolaget – uppföljningen pekar på det (avser). */
  avf: DagbokPost;
  /** Avfärdat efter djupanalys (bolaget låg i Djupanalys före avfärdandet), annars från listan. */
  efterDjup: boolean;
  /** Kursen när jag sa nej – ur förstudien eller djupdykningen närmast före – och kursen nu. */
  da: { kurs: number; valuta: string | null; kalla: string } | null;
  nu: { kurs: number; valuta: string; dag: string | null } | null;
  /** Kursutvecklingen sedan nejet i procent (bolagets egen valuta). */
  utv: number | null;
  /** Bolaget mot index sedan nejet, i procentenheter (båda i kronor; minus = rätt nej) – och indexet. Ur kursjobbet
   *  (bevakning/data/avfardade.yaml): OMXSPI för bolag med kursen i kronor, annars MSCI ACWI. */
  motIndex: number | null;
  index: string | null;
  /** Mot index efter 1, 3, 6 och 12 månader – de horisonter som passerat (procentenheter). */
  horisonter: Partial<Record<NejHorisont, number>>;
  dagar: number;
  /** Uppföljningen som väntar: horisonten (3m, 6m, 12m) när kursen rört sig mer än gränsen – annars null. */
  horisont: '3m' | '6m' | '12m' | null;
  /** Mina uppföljningar av nejet (besked uppfoljd), äldst först. */
  uppfoljningar: DagbokPost[];
  /** Säljanalysen av bolaget när jag bett om en vid nejet (Analys.nej) – utkastet eller min version. */
  saljanalys: Analys | null;
};

export const NEJ_HORISONTER = ['1m', '3m', '6m', '12m'] as const;
export type NejHorisont = (typeof NEJ_HORISONTER)[number];

export async function arkivet(nu: Date = idag()): Promise<Avfardad[]> {
  const d = await data();
  // Kursjobbets siffror för de avfärdade: stängningen den dag jag sa nej och sedan – gäller bara samma nej (dagen).
  const tal = new Map((await getCollection('avfardadeTal')).map((t) => [t.id, t.data]));
  const fs = await forstudier();
  const dd = await djupdykningar();
  const r = await regler();
  const upp = d.dagbok.filter((p) => p.data.typ === 'databank' && p.data.besked === 'uppfoljd').sort(aldstForst);
  const nejAnalyser = (await analyser()).filter((a) => a.nej);
  const ut: Avfardad[] = [];
  for (const x of avfardade(await analyslista())) {
    const avf = x.inlagg.filter((p) => p.data.steg === 'avfardad').at(-1) ?? x.senaste;
    const efterDjup = x.inlagg.some((p) => p.data.steg === 'djup' && aldstForst(p, avf) < 0);
    // Kursen då: studien närmast före nejet (högst 45 dagar gammal) – förstudien eller djupdykningen.
    const studier = [
      ...fs.filter((f) => f.data.bolag === x.id).map((f) => ({ datum: f.data.datum, kurs: f.data.kurs as string | undefined, kalla: `förstudien ${f.data.datum.toISOString().slice(0, 10)}` })),
      ...dd.filter((n) => n.data.bolag === x.id).map((n) => ({ datum: n.data.datum, kurs: n.data.kurs, kalla: `djupdykningen ${n.data.datum.toISOString().slice(0, 10)}` })),
    ]
      .filter((s) => s.kurs && s.datum.getTime() <= x.sedan.getTime() + 86400000 && dagarMellan(dagStart(s.datum), x.sedan) <= 45)
      .sort((a, b) => b.datum.getTime() - a.datum.getTime());
    const t = tal.get(x.id);
    const jobb = t && t.avfardad === isoDag(x.sedan) && t.da ? t : null;
    const k = studier.length ? kursUr(studier[0].kurs) : null;
    // Kursen då: stängningen den dag jag sa nej (kursjobbet) – annars studien närmast före.
    const da = jobb
      ? { kurs: jobb.da!.kurs, valuta: jobb.valuta ?? null, kalla: `stängningen ${jobb.da!.dag}` }
      : k
        ? { ...k, kalla: studier[0].kalla }
        : null;
    const knu = jobb?.nu ? { kurs: jobb.nu.kurs, valuta: jobb.valuta ?? '', dag: jobb.nu.dag } : await kursNu(x.id);
    const utv =
      jobb?.nu?.utv ?? (da && knu && (!da.valuta || da.valuta === knu.valuta) ? Math.round((knu.kurs / da.kurs - 1) * 1000) / 10 : null);
    const motIndex = jobb?.nu?.mot_index ?? null;
    const horisonter: Avfardad['horisonter'] = {};
    for (const h of NEJ_HORISONTER) {
      const v = jobb?.[h]?.mot_index;
      if (typeof v === 'number') horisonter[h] = v;
    }
    const dagar = dagarMellan(x.sedan, nu);
    const uppfoljningar = upp.filter((p) => p.data.avser === avf.id);
    // Uppföljningen: gränserna för stora utfall är procentenheter mot index – mot index vid horisonten när kursjobbet
    // har den, annars kursen i bolagets valuta.
    let horisont: Avfardad['horisont'] = null;
    for (const h of ['3m', '6m', '12m'] as const) {
      const fran = plusManader(x.sedan, Number(h.replace('m', '')));
      const inom = nu >= fran && dagarMellan(fran, nu) <= r.stora_utfall.fonster_dagar;
      const varde = horisonter[h] ?? motIndex ?? utv;
      if (inom && varde != null && Math.abs(varde) >= r.stora_utfall.grans[h] && !uppfoljningar.some((p) => p.data.horisont === h)) horisont = h;
    }
    const saljanalys = nejAnalyser.find((a) => a.bolag === x.id) ?? null;
    ut.push({ x, avf, efterDjup, da, nu: knu, utv, motIndex, index: jobb?.index ?? null, horisonter, dagar, horisont, uppfoljningar, saljanalys });
  }
  return ut;
}

/** Facit för nejen (sidan Facit): per horisont hur många nej som mätts mot index, hur många som var rätt (bolaget gick
 *  sämre än index, som en försäljning) och snittet mot index – och samma för nejen efter djupanalys. Sedan nejet är
 *  läget nu för alla. */
export type NejFacitRad = { k: NejHorisont | 'nu'; namn: string; antal: number; ratt: number; snitt: number | null; djup: { antal: number; ratt: number } };
export function nejFacit(nej: Avfardad[]): NejFacitRad[] {
  const NAMN: Record<NejHorisont | 'nu', string> = { '1m': '1 månad', '3m': '3 månader', '6m': '6 månader', '12m': '12 månader', nu: 'Sedan nejet' };
  return ([...NEJ_HORISONTER, 'nu'] as const).map((k) => {
    const v = nej.map((n) => ({ n, m: k === 'nu' ? n.motIndex : (n.horisonter[k] ?? null) })).filter((r): r is { n: Avfardad; m: number } => r.m != null);
    const d = v.filter((r) => r.n.efterDjup);
    return {
      k,
      namn: NAMN[k],
      antal: v.length,
      ratt: v.filter((r) => r.m < 0).length,
      snitt: v.length ? Math.round((v.reduce((a, r) => a + r.m, 0) / v.length) * 10) / 10 : null,
      djup: { antal: d.length, ratt: d.filter((r) => r.m < 0).length },
    };
  });
}

// ---------------------------------------------------------------- Tratten

export type Tratt = {
  steg: { namn: string; antal: number; not?: string }[];
  /** Mediantiden i dagar: på listan till Djupanalys, och i Djupanalys till domen. */
  medianListaDjup: number | null;
  medianDjupDom: number | null;
  /** Förstudiens förslag mot mitt beslut på listan: samma, annat, inget beslut än. */
  forstudie: { samma: number; annat: number; vantar: number; rader: { namn: string; forslag: string; beslut: string; samma: boolean | null }[] };
  /** Idékällorna: hur många bolag per källa och hur långt de kommit. */
  kallor: { id: string; namn: string; antal: number; djup: number; analys: number }[];
};

const median = (v: number[]) => {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

export async function tratten(): Promise<Tratt> {
  const alla = (await analyslista()).filter((x) => x.steg !== 'raderad');
  const fs = await forstudier();
  const dd = await djupdykningar();
  const an = await analyser();
  const d = await data();
  const ags = new Set(d.innehav.filter((i) => !i.data.salt).map((i) => i.data.bolag_id));
  const varDjup = (x: ListPost) => x.inlagg.some((p) => p.data.steg === 'djup') || x.steg === 'djup' || x.steg === 'analys' || x.steg === 'investerad';
  const medFs = alla.filter((x) => fs.some((f) => f.data.bolag === x.id));
  const iDjup = alla.filter(varDjup);
  const medDd = alla.filter((x) => dd.some((n) => n.data.bolag === x.id));
  const investera = alla.filter((x) => x.inlagg.some((p) => p.data.dom === 'investera' || p.data.steg === 'analys' || p.data.steg === 'investerad'));
  // Säljanalyserna av avfärdade bolag hör till nejen, inte till vägen mot köpet.
  const godk = an.filter((a) => a.godkand && !a.nej);
  // Ägs nu: bolag som gått genom Djupanalys och finns i en portfölj (inte innehav som bara lagts på listan).
  const agda = iDjup.filter((x) => ags.has(x.id));
  const steg = [
    { namn: 'På analyslistan', antal: alla.length },
    { namn: 'Förstudie', antal: medFs.length },
    { namn: 'Djupanalys', antal: iDjup.length },
    { namn: 'Djupdykning', antal: medDd.length },
    { namn: 'Dom Gå vidare', antal: investera.length },
    { namn: 'Godkänd analys', antal: godk.length },
    { namn: 'Ägs nu', antal: agda.length, not: 'bolag som gått genom Djupanalys och finns i en portfölj' },
  ];
  // Tiderna: första gången bolaget kom till Djupanalys, och domen i samma varv.
  const listaDjup: number[] = [];
  const djupDom: number[] = [];
  for (const x of alla) {
    const forstaDjup = x.inlagg.find((p) => p.data.steg === 'djup');
    if (forstaDjup) {
      listaDjup.push(dagarMellan(x.forst, dagStart(forstaDjup.data.datum)));
      // Domen: det första beslutet efter steget (Investera, Fortsätt, Avfärda – eller steget Investerat eller Avfärdat);
      // en dom i samma inlägg som steget räknas bara när inget senare finns.
      const arDom = (p: DagbokPost) => Boolean(p.data.dom) || p.data.steg === 'analys' || p.data.steg === 'investerad' || p.data.steg === 'avfardad';
      const dom = x.inlagg.find((p) => arDom(p) && aldstForst(p, forstaDjup) > 0) ?? (arDom(forstaDjup) ? forstaDjup : undefined);
      if (dom) djupDom.push(dagarMellan(dagStart(forstaDjup.data.datum), dagStart(dom.data.datum)));
    }
  }
  // Förstudiens förslag mot mitt beslut: det första steget jag tog efter förstudien.
  const FS: Record<string, string> = { djupanalys: 'Djupanalys', bevaka: 'Bevaka', avfarda: 'Avfärda' };
  const rader: Tratt['forstudie']['rader'] = [];
  for (const x of medFs) {
    const f = fs.filter((y) => y.data.bolag === x.id).sort((a, b) => a.data.datum.getTime() - b.data.datum.getTime())[0];
    const efter = x.inlagg.find((p) => dagStart(p.data.datum) >= dagStart(f.data.datum) && (p.data.steg === 'djup' || p.data.steg === 'avfardad' || p.data.steg === 'analys' || p.data.steg === 'investerad'));
    const beslut = efter ? (efter.data.steg === 'avfardad' ? 'Avfärda' : 'Djupanalys') : null;
    const forslag = FS[f.data.slutsats] ?? f.data.slutsats;
    // Bevaka mot inget beslut (kvar på listan) räknas som samma.
    const samma = beslut ? beslut === forslag : f.data.slutsats === 'bevaka' ? true : null;
    rader.push({ namn: x.namn, forslag, beslut: beslut ?? 'kvar på listan', samma });
  }
  // Idékällorna: fältet kalla_ide i inläggen, annars HOLT-screen när skälet är en skärmdump ur HOLT.
  const kallaFor = (x: ListPost) => (x.inlagg.find((p) => p.data.kalla_ide)?.data.kalla_ide as string | undefined) ?? (x.inlagg.some(arHoltScreen) ? 'holt' : 'okand');
  const per = new Map<string, { antal: number; djup: number; analys: number }>();
  for (const x of alla) {
    const k = kallaFor(x);
    const r = per.get(k) ?? { antal: 0, djup: 0, analys: 0 };
    r.antal++;
    if (varDjup(x)) r.djup++;
    if (godk.some((a) => a.bolag === x.id)) r.analys++;
    per.set(k, r);
  }
  const kallor = [...per.entries()]
    .map(([id, r]) => ({ id, namn: IDEKALLA[id] ?? 'Inte angiven', ...r }))
    .sort((a, b) => (a.id === 'okand' ? 1 : 0) - (b.id === 'okand' ? 1 : 0) || b.antal - a.antal);
  return {
    steg,
    medianListaDjup: median(listaDjup),
    medianDjupDom: median(djupDom),
    forstudie: { samma: rader.filter((r) => r.samma === true).length, annat: rader.filter((r) => r.samma === false).length, vantar: rader.filter((r) => r.samma === null).length, rader },
    kallor,
  };
}

/** Texten ur ett inlägg utan Markdown – till korpusen och utdragen. */
export const renText = (p: DagbokPost) => rentText(p.rendered?.html ?? '') || (p.body ?? '');
