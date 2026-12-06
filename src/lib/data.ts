// Hjälpfunktioner för datum, status och uppföljning. Allt räknas vid bygget; listorna med
// datum får dessutom relativa etiketter i webbläsaren (se Base.astro), så att "om 3 dagar"
// stämmer även om sajten inte byggts om sedan i går.
import { getCollection, type CollectionEntry } from 'astro:content';

// ---------- Datum ----------

const MANAD = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];
const MAN_KORT = ['jan', 'feb', 'mars', 'apr', 'maj', 'juni', 'juli', 'aug', 'sep', 'okt', 'nov', 'dec'];
const VECKODAG = ['söndag', 'måndag', 'tisdag', 'onsdag', 'torsdag', 'fredag', 'lördag'];

export function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}
export function dagStart(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}
/** Dagens datum i Stockholm, som UTC-midnatt. */
export function idag(): Date {
  const s = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return new Date(s + 'T00:00:00Z');
}
export function plusDagar(d: Date, n: number): Date {
  return new Date(d.getTime() + n * 86400000);
}
export function plusManader(d: Date, n: number): Date {
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + n;
  const dag = d.getUTCDate();
  const sista = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(dag, sista)));
}
export function dagarMellan(a: Date, b: Date): number {
  return Math.round((dagStart(b).getTime() - dagStart(a).getTime()) / 86400000);
}
export function kort(d: Date): string {
  return `${d.getUTCDate()} ${MAN_KORT[d.getUTCMonth()]}`;
}
export function kortAr(d: Date): string {
  return `${d.getUTCDate()} ${MAN_KORT[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
export function lang(d: Date): string {
  return `${d.getUTCDate()} ${MANAD[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
export function medVeckodag(d: Date): string {
  const v = VECKODAG[d.getUTCDay()];
  return `${v[0].toUpperCase()}${v.slice(1)} ${lang(d)}`;
}
export function manadsnamn(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  const n = MANAD[m - 1];
  return `${n[0].toUpperCase()}${n.slice(1)} ${y}`;
}
/** Klockslag i svensk tid, "16.23", ur en ISO-tidsstämpel (t.ex. när en fil sparades i Drive). */
export function klockslag(tid: string | Date | undefined | null): string | null {
  if (!tid) return null;
  const d = typeof tid === 'string' ? new Date(tid) : tid;
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit' }).format(d).replace(':', '.');
}
/** Dagen i Stockholm för en tidpunkt, "2026-10-25". */
export function stockholmIso(tid: Date | string): string {
  const d = typeof tid === 'string' ? new Date(tid) : tid;
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
/** "25 okt" för dagen i Stockholm (för tidpunkter, t.ex. när ett dagboksinlägg skrevs). */
export function kortStockholm(tid: Date | string): string {
  return kort(new Date(stockholmIso(tid) + 'T00:00:00Z'));
}
/** "25 okt 2026" för dagen i Stockholm (för tidpunkter). */
export function kortArStockholm(tid: Date | string): string {
  return kortAr(new Date(stockholmIso(tid) + 'T00:00:00Z'));
}
/** Hårda mellanslag i tal ("5 138" bryts inte över två rader). */
export function hela(s: string): string {
  return s.replace(/(\d) (?=\d{3}(?!\d))/g, '$1\u00a0');
}

/** ISO-veckan för ett datum. */
export function isoVecka(d: Date): { ar: number; vecka: number } {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dag = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dag);
  const ar = t.getUTCFullYear();
  const vecka = Math.ceil(((t.getTime() - Date.UTC(ar, 0, 1)) / 86400000 + 1) / 7);
  return { ar, vecka };
}
export function veckoId(ar: number, vecka: number): string {
  return `${ar}-V${String(vecka).padStart(2, '0')}`;
}
/** Måndagen i en ISO-vecka ("2026-V43" eller år och vecka). */
export function veckansMandag(ar: number | string, vecka?: number): Date {
  if (typeof ar === 'string') {
    const m = ar.match(/^(\d{4})-V(\d{1,2})/);
    if (!m) throw new Error(`Okänd vecka: ${ar}`);
    return veckansMandag(Number(m[1]), Number(m[2]));
  }
  const jan4 = new Date(Date.UTC(ar, 0, 4));
  const forsta = plusDagar(jan4, -((jan4.getUTCDay() || 7) - 1));
  return plusDagar(forsta, (vecka! - 1) * 7);
}
/** Veckan som veckobrevet gäller: innevarande vecka fredag–söndag, annars förra veckan. */
export function motesVecka(nu: Date = idag()): string {
  const ref = [5, 6, 0].includes(nu.getUTCDay()) ? nu : plusDagar(nu, -7);
  const { ar, vecka } = isoVecka(ref);
  return veckoId(ar, vecka);
}

export function relativ(d: Date, fran: Date = idag()): string {
  const n = dagarMellan(fran, d);
  if (n === 0) return 'i dag';
  if (n === 1) return 'i morgon';
  if (n === -1) return 'i går';
  return n > 0 ? `om ${n} dagar` : `för ${-n} dagar sedan`;
}

// ---------- Status ----------

export type Status = 'oppen' | 'nara' | 'utlost' | 'bekraftad' | 'stangd';
export const STATUS_NAMN: Record<Status, string> = {
  oppen: 'öppen',
  nara: 'nära',
  utlost: 'utlöst',
  bekraftad: 'bekräftad',
  stangd: 'stängd',
};
export const STATUS_PLURAL: Record<Status, string> = {
  oppen: 'öppna',
  nara: 'nära',
  utlost: 'utlösta',
  bekraftad: 'bekräftade',
  stangd: 'stängda',
};
export const FLAGG_NAMN: Record<string, string> = { atgard: 'Åtgärd', bevaka: 'Bevaka', ljuspunkt: 'Ljuspunkt' };
export const FLAGG_KLASS: Record<string, string> = { atgard: 'tagg--varning', bevaka: 'tagg--bevaka', ljuspunkt: 'tagg--ljus' };
export const STATUS_ORDNING: Status[] = ['utlost', 'nara', 'bekraftad', 'oppen', 'stangd'];
// En affär ur transaktionslistan som inte finns i dagboken har motiveringen '–' tills dagboken lämnas.
export function saknarMotivering(motivering: string): boolean {
  return ['–', '-'].includes(motivering.trim());
}

/** Räknas affären i Facit och Skicklighet? Inte när den gjordes före portföljens facit_fran (PA-Mini: före 4 augusti 2026
 *  fick jag inte handla som jag ville). Den står ändå kvar i Beslutsloggen och på Transaktioner. */
export function iFacit(
  b: { data: { portfolj: string; datum: Date } },
  portfoljer: { id: string; data: { facit_fran?: Date | null } }[],
): boolean {
  const fran = portfoljer.find((p) => p.id === b.data.portfolj)?.data.facit_fran;
  return !fran || b.data.datum.getTime() >= new Date(Date.UTC(fran.getUTCFullYear(), fran.getUTCMonth(), fran.getUTCDate())).getTime();
}

// ---------- Bolaget som enhet över portföljerna ----------
// Eric 6 november 2026: ett bolag är en enhet över alla portföljer. Har jag redan investerat i bolaget i en portfölj
// är ett köp i en annan portfölj ingen nyinvestering – det är samma investering som jag lägger till i ännu en portfölj
// (ett tillköp i enheten). Utfallen mäts ändå per portfölj, mot portföljens index, och totalt.

export type AffarKategori = 'ny' | 'okning' | 'minskning' | 'avslut';
/** Kategorin i den egna portföljen ur åtgärden och storleken ("0 → 4 000" = ny post, "→ 0" = hela posten). */
export function kategoriIPortfoljen(typ: 'kop' | 'salj', atgard: string, storlek: string): AffarKategori {
  const m = storlek.replace(/ /g, ' ').match(/(\d[\d ]*|liten post)\s*→\s*(\d[\d ]*|ej angiven)/);
  if (m) {
    const fran = m[1].startsWith('liten') ? 1 : Number(m[1].replace(/ /g, ''));
    const till = m[2].startsWith('ej') ? NaN : Number(m[2].replace(/ /g, ''));
    if (fran === 0) return 'ny';
    if (till === 0) return 'avslut';
  }
  if (/ny post/i.test(atgard)) return 'ny';
  if (/hela posten/i.test(atgard) || /→\s*0\b/.test(storlek)) return 'avslut';
  return typ === 'kop' ? 'okning' : 'minskning';
}

/** Portföljernas ordning samma dag: en affär i PA samma dag som i fonden eller PA-Mini räknas som den första. */
const PORTFOLJ_ORDNING = ['fond1', 'fond2', 'fond3', 'pa', 'globalfond', 'pa-mini'];
const pfOrdning = (p: string) => (PORTFOLJ_ORDNING.includes(p) ? PORTFOLJ_ORDNING.indexOf(p) : PORTFOLJ_ORDNING.length);
const dagTal = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

export type EnhetsFraga = { id?: string; bolagId: string; portfolj: string; datum: Date };
let agareCache: Promise<(x: EnhetsFraga) => string[]> | null = null;

/** Vilka andra portföljer som ägde bolaget när affären gjordes – tomt när ingen gjorde det. Räknat ur Beslutsloggen
 *  och portföljfilerna:
 *  - en portfölj äger bolaget efter ett köp tills hela posten sålts (Beslutsloggens kategori), och ett innehav som stod
 *    i portföljen redan när loggen började (första affären är inte en ny post, eller ingen affär alls) från loggens
 *    första dag – för en portfölj utan affärer från dagen i portföljfilen (`per`);
 *  - en portfölj med `facit_fran` (PA-Mini) räknas bara med poster jag köpt därefter – innehav från tiden då jag inte
 *    fick handla som jag ville gör inte ett köp i en annan portfölj till ett tillköp;
 *  - en avslutad portfölj äger ingenting efter `avslutad`, och motvikter (`hedge`) räknas inte;
 *  - samma dag räknas PA före Globalfond före PA-Mini, så att bara den första av två nya poster är nyinvesteringen. */
export function agareIAndraPortfoljer(): Promise<(x: EnhetsFraga) => string[]> {
  if (!agareCache) agareCache = byggAgare();
  return agareCache;
}

async function byggAgare(): Promise<(x: EnhetsFraga) => string[]> {
  const { beslut, innehav, portfoljer } = await data();
  type H = { id: string; dag: number; ord: number; kat: AffarKategori };
  const handelser = new Map<string, H[]>();
  for (const b of beslut) {
    if (b.data.hedge) continue;
    const k = `${b.data.portfolj}:${b.data.bolag_id}`;
    const lista = handelser.get(k) ?? [];
    lista.push({ id: b.id, dag: dagTal(b.data.datum), ord: pfOrdning(b.data.portfolj), kat: kategoriIPortfoljen(b.data.typ, b.data.atgard, b.data.storlek) });
    handelser.set(k, lista);
  }
  for (const v of handelser.values()) v.sort((a, b) => a.dag - b.dag || a.id.localeCompare(b.id));
  const pf = new Map(portfoljer.map((p) => [p.id, p.data]));
  // Loggens första dag per portfölj – från den dagen vet jag vad som fanns i portföljen.
  const loggStart = new Map<string, number>();
  for (const b of beslut) {
    const t = dagTal(b.data.datum);
    if (!loggStart.has(b.data.portfolj) || t < loggStart.get(b.data.portfolj)!) loggStart.set(b.data.portfolj, t);
  }
  const agerVid = (q: string, bolagId: string, dag: number, ord: number, egenId?: string): boolean => {
    const p = pf.get(q);
    if (!p) return false;
    if (p.avslutad && dag > dagTal(p.avslutad)) return false;
    const fran = p.facit_fran ? dagTal(p.facit_fran) : null;
    const alla = handelser.get(`${q}:${bolagId}`) ?? [];
    // Händelserna före affären: tidigare dagar, och samma dag bara i en portfölj som räknas före.
    const fore = alla.filter((h) => h.id !== egenId && (h.dag < dag || (h.dag === dag && h.ord < ord)));
    if (fran !== null) {
      // Bara poster jag köpt efter facit_fran, och bara tills hela posten sålts.
      let ager = false;
      for (const h of fore) {
        if (h.dag < fran) continue;
        if (h.kat === 'ny' || h.kat === 'okning') ager = true;
        if (h.kat === 'avslut') ager = false;
      }
      return ager;
    }
    if (fore.length) return fore.at(-1)!.kat !== 'avslut';
    // Inga affärer före: ägt sedan före loggen om bolaget står i portföljen och den första affären inte är en ny post.
    const start = loggStart.get(q) ?? (p.per ? dagTal(p.per) : null);
    if (start === null || dag < start) return false;
    const forstaEfter = alla.find((h) => h.id !== egenId);
    if (forstaEfter) return forstaEfter.kat !== 'ny';
    return innehav.some((i) => i.data.portfolj === q && i.data.bolag_id === bolagId && (!i.data.salt || dagTal(i.data.salt) > dag));
  };
  return (x) => {
    const dag = dagTal(x.datum);
    const ord = pfOrdning(x.portfolj);
    return portfoljer.map((p) => p.id).filter((q) => q !== x.portfolj && agerVid(q, x.bolagId, dag, ord, x.id));
  };
}

/** Facit i procentenheter mot index ur texten ("+1,2 pe", "−3,4 pe"); null när talet saknas. */
export function motIndex(s?: string | null): number | null {
  const n = s ? Number.parseFloat(s.replace(/[−–]/g, '-').replace(/\s/g, '').replace(',', '.')) : Number.NaN;
  return Number.isFinite(n) ? n : null;
}
/** Har beslutet gått rätt hittills? Ett köp när aktien slagit index, en försäljning när den gått sämre. */
export function rattBeslut(typ: string, s?: string | null): boolean | null {
  const n = motIndex(s);
  if (n === null || n === 0) return null;
  return typ === 'kop' ? n > 0 : n < 0;
}
/** Briefens flagga när beslutet togs, ur Beslutsloggens fält flagga. */
export type FlaggaVidBeslut = 'atgard' | 'bevaka' | 'ingen' | 'ingen-brief' | 'ej-bevakad' | 'okand';
export function flaggaVidBeslut(flagga: string): FlaggaVidBeslut {
  const f = flagga.trim();
  if (/^ingen brief/i.test(f)) return 'ingen-brief';
  if (/^ej i innehavstabellen/i.test(f)) return 'ej-bevakad';
  const i = (t: string) => {
    const n = f.indexOf(t);
    return n < 0 ? Infinity : n;
  };
  const forsta = Math.min(i('🔴'), i('🟡'), i('⚪'));
  if (forsta === Infinity) return 'okand';
  return forsta === i('🔴') ? 'atgard' : forsta === i('🟡') ? 'bevaka' : 'ingen';
}
export const FLAGGA_VID_BESLUT: Record<FlaggaVidBeslut, string> = {
  atgard: '🔴 överväg åtgärd',
  bevaka: '🟡 bevaka',
  ingen: '⚪ ingen åtgärd',
  'ingen-brief': 'ingen brief',
  'ej-bevakad': 'ej bevakad',
  okand: 'okänd',
};

// ---------- Innehåll ----------

export type Dag = CollectionEntry<'dag'>;
export type Tes = CollectionEntry<'teser'>;
export type Punkt = Tes['data']['punkter'][number];

let cache: Awaited<ReturnType<typeof las>> | null = null;

async function las() {
  const [dag, vecka, manad, analyser, teser, tesbank, beslut, innehav, portfoljer, prompter, dagbok, transaktioner] = await Promise.all([
    getCollection('dag'),
    getCollection('vecka'),
    getCollection('manad'),
    getCollection('analyser'),
    getCollection('teser'),
    getCollection('tesbank'),
    getCollection('beslut'),
    getCollection('innehav'),
    getCollection('portfoljer'),
    getCollection('prompter'),
    getCollection('dagbok'),
    getCollection('transaktioner'),
  ]);
  const oversikt = tesbank.find((t) => t.id === 'oversikt');
  if (!oversikt) throw new Error('tesbank/oversikt.md saknas');
  const sorteraDag = (a: Dag, b: Dag) =>
    (b.data.datum?.getTime() ?? 0) - (a.data.datum?.getTime() ?? 0) ||
    (b.data.upplaga === 'kväll' ? 1 : 0) - (a.data.upplaga === 'kväll' ? 1 : 0) ||
    (a.data.portfolj ? 1 : 0) - (b.data.portfolj ? 1 : 0);
  const dagar = dag.filter((d) => !d.data.tidigare_version).sort(sorteraDag);
  const tidigare = dag.filter((d) => d.data.tidigare_version).sort(sorteraDag);
  // Nyast först; samma period: det kombinerade brevet före brev för en enskild portfölj.
  const enPortfolj = (x: { data: { portfolj?: string } }) => (x.data.portfolj ? 1 : 0);
  const veckor = vecka.sort((a, b) => (b.data.vecka ?? b.id).localeCompare(a.data.vecka ?? a.id) || enPortfolj(a) - enPortfolj(b));
  const manader = manad.sort((a, b) => (b.data.manad ?? b.id).localeCompare(a.data.manad ?? a.id) || enPortfolj(a) - enPortfolj(b));
  const portfoljSort = portfoljer.sort((a, b) => a.data.ordning - b.data.ordning);
  for (const p of portfoljSort) PORTFOLJNAMN.set(p.id, p.data.namn);
  const ordning = (p: string) => portfoljSort.findIndex((x) => x.id === p);
  // Portfölj för portfölj (PA först), störst vikt först.
  const innehavSort = innehav.sort((a, b) => ordning(a.data.portfolj) - ordning(b.data.portfolj) || (b.data.vikt ?? -1) - (a.data.vikt ?? -1));
  const beslutSort = beslut.sort((a, b) => b.data.datum.getTime() - a.data.datum.getTime() || a.id.localeCompare(b.id));
  const allaPunkter = teser.flatMap((t) => t.data.punkter.map((p) => ({ ...p, tes: t })));
  return {
    dagar,
    tidigare,
    veckor,
    manader,
    analyser: analyser.sort((a, b) => (b.data.datum?.getTime() ?? 0) - (a.data.datum?.getTime() ?? 0)),
    teser,
    oversikt,
    bilaga: tesbank.find((t) => t.id === 'bilaga'),
    beslut: beslutSort,
    innehav: innehavSort,
    portfoljer: portfoljSort,
    prompter,
    allaPunkter,
    // Dagboken, nyast först.
    dagbok: dagbok.sort((a, b) => b.data.skriven.getTime() - a.data.skriven.getTime() || b.id.localeCompare(a.id)),
    // Uppladdade transaktionslistor, nyast först.
    transaktioner: transaktioner.sort((a, b) => b.id.localeCompare(a.id)),
  };
}

export async function data() {
  if (!cache) cache = await las();
  return cache;
}

/** Portföljens namn ("PA", "Globalfond") ur dess fil. */
export async function portfoljNamn(id: string): Promise<string> {
  const { portfoljer } = await data();
  return portfoljer.find((p) => p.id === id)?.data.namn ?? id;
}

export type Innehav = CollectionEntry<'innehav'>;

/** Bolagen samlade över portföljerna: ett bolag som finns i både PA och Globalfond blir en post. */
export async function bolagen(): Promise<Map<string, { id: string; namn: string; innehav: Innehav[] }>> {
  const { innehav } = await data();
  const m = new Map<string, { id: string; namn: string; innehav: Innehav[] }>();
  for (const i of innehav) {
    const post = m.get(i.data.bolag_id) ?? { id: i.data.bolag_id, namn: i.data.bolag, innehav: [] };
    post.innehav.push(i);
    m.set(i.data.bolag_id, post);
  }
  return m;
}

// ---------- Länkar ----------

export const url = {
  dag: (id: string) => `/dag/${id}/`,
  vecka: (id: string) => `/vecka/${id}/`,
  manad: (id: string) => `/manad/${id}/`,
  analys: (id: string) => `/analyser/${id}/`,
  /** En AI-analys – Claudes, inte mina (ai-analyser/). */
  aiAnalys: (id: string) => `/ai-analyser/${id}/`,
  /** Den interaktiva versionen av en AI-analys – Claudes artefakt i en spärrad ruta (ai-analyser/_om-ai-analyser.md). */
  aiAnalysInteraktiv: (id: string) => `/ai-analyser/${id}/interaktiv/`,
  tes: (id: string) => `/tesbank/${id}/`,
  punkt: (tes: string, punkt: string) => `/tesbank/${tes}/#${punkt.toLowerCase()}`,
  bolag: (id: string) => `/bolag/${id}/`,
  beslut: (id: string) => `/beslut/#${id}`,
  dagbok: (id: string) => `/dagbok/#${id}`,
  /** Skrivsidan, förifylld: skriv({ typ: 'atgard', punkt: 'HOFI-1' }). */
  skriv: (param: Record<string, string> = {}) => {
    const q = new URLSearchParams(param).toString();
    return `/dagbok/skriv/${q ? `?${q}` : ''}`;
  },
};

// ---------- Dagboken ----------

export type DagbokPost = CollectionEntry<'dagbok'>;

export const DAGBOK_TYP: Record<DagbokPost['data']['typ'], string> = {
  beslut: 'Beslut',
  oversyn: 'Översyn',
  tanke: 'Tanke',
  atgard: 'Åtgärd',
  uppfoljning: 'Uppföljning',
  tillagg: 'Tillägg',
  pipeline: 'Analyslistan',
  veckoplan: 'Veckoplan',
  avbock: 'Avbockat',
  komplettering: 'Komplettering',
  salt: 'Sålt – väcks om',
  bedomning: 'Bedömning',
  forslag: 'Förslag',
  dcf: 'DCF',
  markering: 'Markeringar',
  sparring: 'Sparring – läst',
  simulering: 'Simulering',
  rapport: 'Rapport – läst',
  malkurs: 'Målkurs',
  sparat: 'Sparat',
  text: 'Text',
  bevakningslista: 'Bevakningslistan',
  databank: 'Analysdatabanken',
  anteckning: 'Anteckning',
  ide: 'Idé – min dom',
};
/** Mitt besked om en text (Logg → Texter): skickat, publicerat, skickas inte eller tillbaka till utkast. */
export const TEXT_BESKED: Record<string, string> = { skickad: 'Skickat', publicerad: 'Publicerat', struken: 'Skickas inte', utkast: 'Tillbaka till utkast' };
/** Mitt besked om ett förslag i Tes-banken – på knapparna, i dagboken och i listorna. */
export const BESKED: Record<string, string> = { godkant: 'Godkänt', andrat: 'Ändrat', avvisat: 'Avvisat', angrat: 'Ångrat' };
/** Analyslistans steg och domen i djupanalysen – samma ord i formuläret och på sidan. Raderat: borttaget från listan
 *  utan att avfärdas (knappen radera på kortet) – inget steg att välja i formuläret. */
// Flödet sedan 9 november 2026: listan → Djupanalys → domen Gå vidare (värdet investera) → Min analys (steget analys:
// utkastet, mina versioner, granskningen och godkännandet i Analysdatabanken) → köpet → Investerat.
export const STEG: Record<string, string> = { lista: 'På listan', djup: 'Djupanalys', analys: 'Min analys', avfardad: 'Avfärdat', investerad: 'Investerat', raderad: 'Raderat' };
export const DOM: Record<string, string> = { investera: 'Gå vidare – skriv analysen', fortsatt: 'Fortsätt – ny fråga', avfarda: 'Avfärda' };
export const PRIORITET: Record<number, string> = { 1: 'Nu', 2: 'Snart', 3: 'Sen' };
/** Hur en målkurs satt direkt satts (rutan Sätt målkurs, typ malkurs) – samma ord i rutan, i dagboken och på sajten. */
export const MALKURS_METOD: Record<string, string> = {
  multipel: 'Multipel',
  konsensus: 'Analytikernas konsensus',
  delar: 'Summan av delarna',
  omdome: 'Eget omdöme',
};
/** Varför en översyn av tesen och målkursen görs – samma ord i formuläret, i påminnelserna och på sajten. */
export const ANLEDNING: Record<string, string> = {
  rapport: 'Rapport',
  handelse: 'Händelse',
  kurs: 'Kursrörelse',
  malkurs: 'Målkursen nådd',
  regelbunden: 'Regelbunden',
  signal: 'Signal',
  annat: 'Annat',
};
/** Tesens läge efter en översyn: valen i formuläret och i tabeller … */
export const TESEN: Record<string, string> = { haller: 'Håller', starkare: 'Starkare', svagare: 'Svagare', bruten: 'Bruten' };
/** … och samma sak i löptext ("Senaste översynen 25 okt – tesen håller"). */
export const TESEN_FRAS: Record<string, string> = { haller: 'tesen håller', starkare: 'tesen har stärkts', svagare: 'tesen har försvagats', bruten: 'tesen är bruten' };
/** Varför nu – det som avgjorde att en affär görs just då. Ett obligatoriskt val per affär sedan 30 oktober 2026;
 *  ersätter Typ av skäl (SKAL nedan, som står kvar på de äldre besluten). Tesen – varför just det här bolaget –
 *  är något annat: den står i texten, i Tes-banken och, vid en nyinvestering, i värdedrivarna. */
export const VARFOR: Record<string, string> = {
  bolaget: 'Bolaget',
  priset: 'Priset',
  analysen: 'Analysen eller planen',
  portfoljen: 'Portföljen',
  byte: 'Byte',
};
/** Hur varje svar fylls i – för ett innehav jag redan äger och för ett nytt bolag – och vad det betyder för mätarna. */
export const VARFOR_HJALP: Record<string, { innehav: string; nytt: string; matare: string }> = {
  bolaget: {
    innehav: 'Ny information om bolaget – en rapport, en händelse, något i analysen.',
    nytt: 'Något har hänt som gör bolaget köpvärt nu – en rapport, ny vd, en strukturaffär.',
    matare: 'Övertygelsen bör ha rört sig.',
  },
  priset: {
    innehav: 'Kursen har flyttat uppsidan mot nedsidan – bolaget är detsamma.',
    nytt: 'Ett bolag du följt har blivit billigt nog.',
    matare: 'Risk/reward bör ha rört sig.',
  },
  analysen: {
    innehav: 'Något du bestämt i förväg: nästa tranch, ”då gör jag”, målkursen nådd.',
    nytt: 'Analysen är klar.',
    matare: '',
  },
  portfoljen: {
    innehav: 'Vikt, limit, balans eller flöde – inte bolaget eller priset.',
    nytt: 'Portföljen saknar exponeringen.',
    matare: 'Mätarna står kvar – sätt samma siffror som om du inte handlat.',
  },
  byte: {
    innehav: 'Kapitalet gör mer nytta i ett annat bolag.',
    nytt: 'Bolaget ersätter ett innehav.',
    matare: '',
  },
};
/** Ankarna för övertygelse och risk/reward, 1–5 (sedan 30 oktober 2026): övertygelsen jämfört med de andra
 *  innehaven, så att skalan sprids och målvikterna i Portföljkonstruktion skiljer sig åt; risk/reward som kvoten
 *  mellan uppsidan till bull och nedsidan till bear från dagens kurs. Samma texter i formuläret och handboken. */
export const OVERTYGELSE_ANKARE: Record<number, string> = {
  5: 'bland de 2–3 starkaste idéerna i portföljen',
  4: 'starkare än de flesta innehaven',
  3: 'ett normalt innehav – tesen håller',
  2: 'svagare än de flesta – öppna frågor',
  1: 'skulle inte ägas om portföljen byggdes från noll i dag',
};
export const RISK_REWARD_ANKARE: Record<number, string> = {
  5: 'uppsidan minst tre gånger nedsidan',
  4: 'uppsidan två till tre gånger nedsidan',
  3: 'uppsidan en och en halv till två gånger nedsidan',
  2: 'uppsida och nedsida ungefär lika stora',
  1: 'mer nedsida än uppsida',
};
/** Vad ett köp gick emot när jag skrev en extra mening (trots): briefens flagga eller en tes som saknades. */
export const TROTS: Record<string, string> = { bevaka: '🟡 bevaka', atgard: '🔴 överväg åtgärd', 'utan-tes': 'ingen tes i Tes-banken' };
/** Varför nu sammanslaget för analysen när grupperna är små: information (Bolaget, Analysen eller planen) mot inte
 *  information (Priset, Portföljen, Byte) – två grupper ger tal tidigare än fem. */
export const VARFOR_INFO: Record<string, 'ja' | 'nej'> = { bolaget: 'ja', analysen: 'ja', priset: 'nej', portfoljen: 'nej', byte: 'nej' };
export const INFO_NAMN: Record<'ja' | 'nej', string> = { ja: 'Information – bolaget eller analysen', nej: 'Inte information – priset, portföljen eller byte' };
/** Typ av skäl till ett beslut – det gamla valet, till och med 30 oktober 2026. Står kvar på de äldre besluten. */
export const SKAL: Record<string, string> = {
  varde: 'Värdering',
  kvalitet: 'Kvalitet',
  katalysator: 'Katalysator',
  agare: 'Ledning och ägare',
  makro: 'Makro och tema',
  flode: 'Flöde och teknik',
  risk: 'Risk och storlek',
};
export const VAL: Record<string, string> = {
  foljer: 'Följer planen',
  avviker: 'Avviker från planen',
  andrar: 'Ändrar planen',
  'i-forvag': 'Bestämt i förväg',
  stanger: 'Stänger punkten',
};
export const BEDOMNING: Record<string, string> = {
  'ratt-ratt': 'Rätt av rätt skäl',
  'ratt-fel': 'Rätt av fel skäl – tur',
  'fel-ratt': 'Fel av rätt skäl – otur',
  'fel-fel': 'Fel av fel skäl',
};
export const MARKNING: Record<string, string> = { mote: 'Till måndagen', pipeline: 'Pipeline', manadsbrev: 'Att skriva om', lardom: 'Till lärdomsbanken' };
export const TES_EFFEKT: Record<string, string> = { starkare: 'starkare', oforandrad: 'oförändrad', svagare: 'svagare' };

/** Inlägg som gäller ett bolag, nyast först. */
export async function dagbokFor(bolagId: string): Promise<DagbokPost[]> {
  const { dagbok } = await data();
  return dagbok.filter((p) => p.data.bolag.includes(bolagId));
}

/** Motiveringen till en post i Beslutsloggen ur dagboken: inlägget som posten pekar på, eller som pekar på posten. */
export async function dagbokMotivering(beslutId: string, dagbokId?: string): Promise<DagbokPost | undefined> {
  const { dagbok } = await data();
  return dagbok.find((p) => p.data.typ === 'beslut' && (p.id === dagbokId || p.data.avser_beslut === beslutId));
}

// ---------- Analyser som texten hänvisar till ----------
// Skrivsidan lägger in [Analys: <titel>](/analyser/<id>/) när en analys bifogas eller hänvisas till i ett beslut
// eller en komplettering (src/lib/dagboksanalyser.ts). Länken står ordagrant i dagboken och i Beslutsloggen.

/** Analysernas id i en text, i textens ordning och var och en en gång. */
export function analysLankar(text?: string | null): string[] {
  return [...new Set([...(text ?? '').matchAll(/\]\(\/analyser\/([a-z0-9][a-z0-9-]*)\/?\)/g)].map((m) => m[1]))];
}

/** Analyserna som hör till en post i Beslutsloggen: länkarna i motiveringen (loggens eller dagbokens) och i
 *  kompletteringarna av posten. */
export async function analyserForBeslut(b: CollectionEntry<'beslut'>): Promise<CollectionEntry<'analyser'>[]> {
  const { dagbok, analyser } = await data();
  const mot = await dagbokMotivering(b.id, b.data.dagbok);
  const texter = [b.data.motivering, mot?.body, ...dagbok.filter((p) => p.data.typ === 'komplettering' && p.data.avser_beslut === b.id).map((p) => p.body)];
  const ids = [...new Set(texter.flatMap((t) => analysLankar(t)))];
  return ids.map((id) => analyser.find((a) => a.id === id)).filter((a): a is CollectionEntry<'analyser'> => Boolean(a));
}

/** Inläggen i dagboken som hänvisar till en analys, nyast först. */
export async function hanvisningarTill(analysId: string): Promise<DagbokPost[]> {
  const { dagbok } = await data();
  return dagbok.filter((p) => analysLankar(p.body).includes(analysId));
}

/** En affär som väntar på min motivering: en post i Beslutsloggen med '–', eller en uppladdad transaktion som ännu
 *  inte står i loggen. Samma form för båda, så att skrivsidan, startsidan och Beslutsloggen kan beta av dem i en kö. */
export type AffarUtanMotivering = {
  id: string;
  datum: Date;
  bolag: string;
  bolagId: string;
  portfolj: string;
  typ: 'kop' | 'salj';
  atgard: string;
  storlek: string;
  kurs: string;
  /** Varifrån: 'beslutslogg' (posten står med '–') eller 'transaktion' (uppladdad, inte i loggen än). */
  kalla: 'beslutslogg' | 'transaktion';
  /** Uppladdningen (transaktioner/<id>.yaml) när affären kommer därifrån. */
  uppladdning?: string;
};

const talText = (n: number) => n.toLocaleString('sv-SE', { maximumFractionDigits: 2 });

/** Alla uppladdade affärer, med dubbletter (samma id i en senare uppladdning) borträknade – den senaste gäller. */
export async function uppladdadeAffarer(): Promise<(CollectionEntry<'transaktioner'>['data']['affarer'][number] & { uppladdning: string })[]> {
  const { transaktioner } = await data();
  const m = new Map<string, CollectionEntry<'transaktioner'>['data']['affarer'][number] & { uppladdning: string }>();
  for (const t of transaktioner) for (const a of t.data.affarer) if (!m.has(a.id)) m.set(a.id, { ...a, uppladdning: t.id });
  return [...m.values()].sort((a, b) => b.datum.getTime() - a.datum.getTime() || a.id.localeCompare(b.id));
}

/** Köernas ordning: den äldsta affären först, så att den första motiveringen i ett bolag skrivs först och kan
 *  användas igen i de senare affärerna (skrivsidan erbjuder det). Samma dag: i id-ordning. */
const aldstForst = (a: { datum: Date; id: string }, b: { datum: Date; id: string }) => a.datum.getTime() - b.datum.getTime() || a.id.localeCompare(b.id);

/** Affärerna som väntar på min motivering, äldst först: Beslutsloggens '–'-poster utan motivering i dagboken och
 *  uppladdade transaktioner som varken står i loggen eller fått ett beslut i dagboken (avser_beslut). */
export async function affarerUtanMotivering(): Promise<AffarUtanMotivering[]> {
  const { beslut, dagbok, innehav } = await data();
  const motiverade = new Set(dagbok.filter((p) => p.data.typ === 'beslut').map((p) => p.data.avser_beslut).filter(Boolean));
  const iLoggen = new Set(beslut.map((b) => b.id));
  // ingen_motivering: en äldre affär där ingen motivering begärs (PA-Mini före augusti 2026) – den står inte i kön.
  const ut: AffarUtanMotivering[] = beslut
    .filter((b) => saknarMotivering(b.data.motivering) && !b.data.dagbok && !motiverade.has(b.id) && !b.data.ingen_motivering)
    .map((b) => ({
      id: b.id,
      datum: b.data.datum,
      bolag: b.data.bolag,
      bolagId: b.data.bolag_id,
      portfolj: b.data.portfolj,
      typ: b.data.typ,
      atgard: b.data.atgard,
      storlek: b.data.storlek,
      kurs: b.data.kurs,
      kalla: 'beslutslogg' as const,
    }));
  for (const a of await uppladdadeAffarer()) {
    if (iLoggen.has(a.id) || motiverade.has(a.id)) continue;
    const namn = innehav.find((i) => i.data.bolag_id === a.bolag)?.data.bolag ?? a.namn;
    ut.push({
      id: a.id,
      datum: a.datum,
      bolag: namn,
      bolagId: a.bolag,
      portfolj: a.portfolj,
      typ: a.typ,
      atgard: a.typ === 'kop' ? 'Köp' : 'Sälj',
      storlek: `${talText(a.antal)} st`,
      kurs: `${talText(a.kurs)}${a.valuta ? ` ${a.valuta}` : ''}`,
      kalla: 'transaktion' as const,
      uppladdning: a.uppladdning,
    });
  }
  return ut.sort(aldstForst);
}

/** Vad som kan saknas i ett beslut, i den ordning kön frågar efter dem. */
export const BESLUT_UPPGIFTER: Record<string, string> = {
  motivering: 'motivering',
  overtygelse: 'övertygelse',
  risk_reward: 'risk/reward',
  varfor: 'varför nu',
  malkurs: 'målkurs',
  vardedrivare: 'värdedrivare',
  forvantan: 'vad som ska hända (med datum)',
  fel_om: 'jag har fel om',
  da: 'då gör jag',
  premortem: 'pre-mortem',
};

/** Är affären en nyinvestering – ett bolag jag inte ägde i någon portfölj? Ur rutan i dagboken, åtgärden ("ny post") eller storleken ("0 → …").
 *  För en nyinvestering är Fyll i allt förvalt i formuläret; obligatoriskt är för alla affärer bara motivering,
 *  övertygelse och risk/reward. */
export function arNyinvestering(a: { atgard?: string | null; storlek?: string | null }, flagga?: boolean | null, agsIAndra?: string[]): boolean {
  // Bolaget är en enhet över portföljerna: ägde en annan portfölj det redan är köpet ett tillköp i enheten, också när
  // posten är ny i den här portföljen eller rutan kryssats i (agareIAndraPortfoljer).
  if (agsIAndra?.length) return false;
  if (flagga) return true;
  return /ny post|nyköp|ny position|nyinvestering/i.test(a.atgard ?? '') || /(^|\()0\s*→/.test((a.storlek ?? '').replace(/ /g, ' '));
}

/** Säljs hela posten? Då frågar kön inte efter någon målkurs – ett sålt innehav följs med inlägget Sålt. */
export function arHelaPosten(a: { atgard?: string | null; storlek?: string | null }): boolean {
  return /hela posten/i.test(a.atgard ?? '') || /→\s*0\b(?![,.]\d)/.test(a.storlek ?? '');
}

/** Ett besluts uppgifter sammanlagda ur Beslutsloggen och dagboken (beslutet och kompletteringarna som pekar på det). */
export function beslutsUppgifter(
  beslutId: string,
  dagbok: DagbokPost[],
  post?: { dagbok?: string; overtygelse?: number | null; datapunkt?: string | null; motivering?: string; speglar?: string },
): {
  overtygelse: number | null;
  riskReward: number | null;
  malkurs: { kurs: number; valuta: string } | null;
  skal: string[];
  /** Varför nu (VARFOR) – sedan 30 oktober 2026. */
  varfor: string | null;
  /** Värdedrivarna vid en nyinvestering (id:n ur konstruktion/regler.yaml). */
  vardedrivare: string[];
  /** Den extra meningen när ett köp gick emot briefens flagga eller saknade tes. */
  trots: string | null;
  /** Vikten och målvikten när beslutet skrevs – formulärets ögonblicksbild (sedan 30 oktober 2026). */
  kontext: { vikt: number | null; malvikt: number | null } | null;
  forvantan: string | null;
  forvantanDatum: Date | null;
  felOm: string | null;
  da: string | null;
  premortem: string | null;
  nyinvestering: boolean;
  motivering: boolean;
  inlagg: DagbokPost[];
} {
  // En speglad affär (speglar: <id> – samma beslut i en annan portfölj, t.ex. PA-Mini efter PA) har den affärens uppgifter:
  // beslutet och kompletteringarna i dagboken som pekar på den räknas som affärens egna.
  const ids = new Set([beslutId, ...(post?.speglar ? [post.speglar] : [])]);
  const inlagg = dagbok.filter(
    (p) =>
      (p.data.typ === 'beslut' && (p.id === post?.dagbok || (p.data.avser_beslut != null && ids.has(p.data.avser_beslut)))) ||
      (p.data.typ === 'komplettering' && p.data.avser_beslut != null && ids.has(p.data.avser_beslut)),
  );
  const forst = <T,>(f: (p: DagbokPost) => T | undefined | null): T | null => {
    for (const p of inlagg) {
      const v = f(p);
      if (v !== undefined && v !== null && v !== '') return v;
    }
    return null;
  };
  const datapunktEgen = Boolean(post?.datapunkt && !/^tolkning/i.test(post.datapunkt.trim()));
  return {
    overtygelse: post?.overtygelse ?? forst((p) => p.data.overtygelse),
    riskReward: forst((p) => p.data.risk_reward),
    malkurs: forst((p) => (p.data.malkurs && p.data.valuta ? { kurs: p.data.malkurs, valuta: p.data.valuta.toUpperCase() } : null)),
    skal: [...new Set(inlagg.flatMap((p) => p.data.skal ?? []))],
    varfor: forst((p) => p.data.varfor),
    vardedrivare: inlagg.find((p) => p.data.vardedrivare?.length)?.data.vardedrivare ?? [],
    trots: forst((p) => p.data.trots),
    kontext: forst((p) => (p.data.kontext ? { vikt: p.data.kontext.vikt ?? null, malvikt: p.data.kontext.malvikt ?? null } : null)),
    forvantan: forst((p) => p.data.forvantan) ?? (datapunktEgen ? post!.datapunkt! : null),
    forvantanDatum: forst((p) => p.data.forvantan_datum) ?? null,
    felOm: forst((p) => p.data.fel_om),
    da: forst((p) => p.data.da),
    premortem: forst((p) => p.data.premortem),
    nyinvestering: inlagg.some((p) => p.data.nyinvestering === true),
    motivering: (post ? !saknarMotivering(post.motivering ?? '–') : false) || inlagg.some((p) => p.data.typ === 'beslut'),
    inlagg,
  };
}

/** En affär i kön "Komplettera besluten": vad som saknas och det som redan finns. */
export type AffarAttKomplettera = AffarUtanMotivering & {
  /** Det obligatoriska som saknas: motivering, övertygelse, risk/reward. */
  saknas: string[];
  /** Det frivilliga som saknas och erbjuds i formuläret: varför nu, målkurs, värdedrivare, förväntan, jag har fel om,
   *  då gör jag, pre-mortem. En affär hamnar aldrig i kön för dem. */
  frivilliga: string[];
  ny: boolean;
  motiveringText: string | null;
  overtygelse: number | null;
  skal: string[];
  varfor: string | null;
  vardedrivare: string[];
  forvantan: string | null;
};

/** Besluten och de uppladdade affärerna där någon obligatorisk uppgift saknas, äldst först. Regeln (sedan 9 november
 *  2026): för varje affär – också en nyinvestering – är bara motivering och övertygelse skäl att hamna i kön; risk/reward
 *  frågas efter när affären ändå ska kompletteras. Resten (varför nu, målkurs, värdedrivare, förväntan med datum, jag
 *  har fel om, då gör jag, pre-mortem) är frivilligt och erbjuds då i formuläret – förvalt för en nyinvestering. */
export async function affarerAttKomplettera(): Promise<AffarAttKomplettera[]> {
  const { beslut, dagbok, portfoljer } = await data();
  const ut: AffarAttKomplettera[] = [];
  const avslutade = new Set(portfoljer.filter((p) => p.data.avslutad).map((p) => p.id));
  const saknasFor = (u: ReturnType<typeof beslutsUppgifter>, _ny: boolean, hela = false): { saknas: string[]; frivilliga: string[] } => {
    const s: string[] = [];
    if (!u.motivering) s.push('motivering');
    if (u.overtygelse == null) s.push('overtygelse');
    // Ingen affär hamnar i kön bara för risk/reward eller det frivilliga.
    if (!s.length) return { saknas: s, frivilliga: [] };
    if (u.riskReward == null) s.push('risk_reward');
    const f: string[] = [];
    if (!u.varfor) f.push('varfor');
    // Målkursen erbjuds inte när hela posten såldes.
    if (!u.malkurs && !hela) f.push('malkurs');
    // Värdedrivarna – eller, för beslut före 30 oktober 2026, typ av skäl.
    if (!u.vardedrivare.length && !u.skal.length) f.push('vardedrivare');
    if (!u.forvantan || !u.forvantanDatum) f.push('forvantan');
    if (!u.felOm) f.push('fel_om');
    if (!u.da) f.push('da');
    if (!u.premortem) f.push('premortem');
    return { saknas: s, frivilliga: f };
  };
  const agare = await agareIAndraPortfoljer();
  for (const b of beslut) {
    if (avslutade.has(b.data.portfolj) || b.data.hedge) continue;
    // En speglad affär kompletteras i affären den speglar (uppgifterna hämtas därifrån), och en äldre affär utan begärd
    // motivering kompletteras inte alls.
    if (b.data.speglar || b.data.ingen_motivering) continue;
    const u = beslutsUppgifter(b.id, dagbok, b.data);
    const agsI = b.data.typ === 'kop' ? agare({ id: b.id, bolagId: b.data.bolag_id, portfolj: b.data.portfolj, datum: b.data.datum }) : [];
    const ny = arNyinvestering(b.data, u.nyinvestering, agsI);
    const { saknas, frivilliga } = saknasFor(u, ny, arHelaPosten(b.data));
    if (!saknas.length) continue;
    ut.push({
      id: b.id,
      datum: b.data.datum,
      bolag: b.data.bolag,
      bolagId: b.data.bolag_id,
      portfolj: b.data.portfolj,
      typ: b.data.typ,
      atgard: b.data.atgard,
      storlek: b.data.storlek,
      kurs: b.data.kurs,
      kalla: 'beslutslogg',
      saknas,
      frivilliga,
      ny,
      motiveringText: u.motivering ? (saknarMotivering(b.data.motivering) ? (u.inlagg.find((p) => p.data.typ === 'beslut')?.body ?? null) : b.data.motivering) : null,
      overtygelse: u.overtygelse,
      skal: u.skal,
      varfor: u.varfor,
      vardedrivare: u.vardedrivare,
      forvantan: u.forvantan,
    });
  }
  const iLoggen = new Set(beslut.map((b) => b.id));
  for (const a of await affarerUtanMotivering()) {
    if (a.kalla !== 'transaktion' || iLoggen.has(a.id)) continue;
    const u = beslutsUppgifter(a.id, dagbok);
    const ny = arNyinvestering(a, u.nyinvestering, a.typ === 'kop' ? agare(a) : []);
    const sf = saknasFor(u, ny, arHelaPosten(a));
    if (!sf.saknas.length) continue;
    ut.push({ ...a, ...sf, ny, motiveringText: null, overtygelse: u.overtygelse, skal: u.skal, varfor: u.varfor, vardedrivare: u.vardedrivare, forvantan: u.forvantan });
  }
  // Uppladdade affärer som fått sin motivering i dagboken men saknar annat tas också med.
  const { transaktioner } = await data();
  for (const t of transaktioner)
    for (const a of t.data.affarer) {
      if (iLoggen.has(a.id) || ut.some((x) => x.id === a.id)) continue;
      const u = beslutsUppgifter(a.id, dagbok);
      const ny = arNyinvestering({ atgard: a.typ === 'kop' ? 'Köp' : 'Sälj' }, u.nyinvestering, a.typ === 'kop' ? agare({ id: a.id, bolagId: a.bolag, portfolj: a.portfolj, datum: a.datum }) : []);
      const { saknas, frivilliga } = saknasFor(u, ny);
      if (!saknas.length) continue;
      const namn = (await data()).innehav.find((i) => i.data.bolag_id === a.bolag)?.data.bolag ?? a.namn;
      ut.push({
        id: a.id, datum: a.datum, bolag: namn, bolagId: a.bolag, portfolj: a.portfolj, typ: a.typ, atgard: a.typ === 'kop' ? 'Köp' : 'Sälj',
        storlek: `${talText(a.antal)} st`, kurs: `${talText(a.kurs)}${a.valuta ? ` ${a.valuta}` : ''}`, kalla: 'transaktion', uppladdning: t.id,
        saknas, frivilliga, ny, motiveringText: u.inlagg.find((p) => p.data.typ === 'beslut')?.body ?? null, overtygelse: u.overtygelse, skal: u.skal, varfor: u.varfor, vardedrivare: u.vardedrivare, forvantan: u.forvantan,
      });
    }
  return ut.sort(aldstForst);
}

/** Riktningen i en åtgärd: köp ("Köp, ny post", "Köp, ökar befintligt") eller sälj ("Minska", "Sälj, hela posten"). */
export function riktning(atgard: string): 'kop' | 'salj' {
  return /^\s*(sälj|minsk)/i.test(atgard) ? 'salj' : 'kop';
}

/** En motivering jag redan skrivit till en affär – skrivsidan erbjuder den igen när jag motiverar en affär i samma
 *  bolag och samma riktning inom en månad, så att jag slipper skriva samma skäl flera gånger. */
export type TidigareMotivering = {
  /** Affären: Beslutsloggens id, eller dagboksinläggets när affären inte står i loggen än. */
  affar: string;
  /** Dagboksinlägget när motiveringen står där. */
  inlagg: string | null;
  datum: Date;
  bolagId: string;
  portfolj: string;
  typ: 'kop' | 'salj';
  atgard: string;
  /** Mina ord ordagrant. */
  text: string;
  overtygelse: number | null;
  riskReward: number | null;
};

/** Motiveringarna till affärerna i portföljerna som är igång (inte avslutade), ur dagboken och Beslutsloggen. En affär
 *  som står i båda räknas en gång, med dagbokens text och uppgifter. */
export async function tidigareMotiveringar(): Promise<TidigareMotivering[]> {
  const { beslut, dagbok, portfoljer } = await data();
  const avslutade = new Set(portfoljer.filter((p) => p.data.avslutad).map((p) => p.id));
  const ut: TidigareMotivering[] = [];
  const affarer = new Set<string>();
  const inlagg = new Set<string>();
  for (const p of dagbok) {
    if (p.data.typ !== 'beslut' || !p.data.bolag.length || !p.data.portfolj || avslutade.has(p.data.portfolj)) continue;
    const text = (p.body ?? '').trim();
    if (!text) continue;
    const post = beslut.find((b) => b.data.dagbok === p.id || b.id === p.data.avser_beslut);
    const atgard = p.data.atgard ?? post?.data.atgard ?? '';
    const affar = p.data.avser_beslut ?? post?.id ?? p.id;
    affarer.add(affar);
    inlagg.add(p.id);
    // Övertygelse och risk/reward ur inlägget, annars ur en komplettering av samma affär.
    const u = beslutsUppgifter(affar, dagbok, post?.data);
    ut.push({
      affar,
      inlagg: p.id,
      datum: p.data.datum,
      bolagId: p.data.bolag[0],
      portfolj: p.data.portfolj,
      typ: post?.data.typ ?? riktning(atgard),
      atgard,
      text,
      overtygelse: p.data.overtygelse ?? u.overtygelse,
      riskReward: p.data.risk_reward ?? u.riskReward,
    });
  }
  for (const b of beslut) {
    if (avslutade.has(b.data.portfolj) || b.data.hedge || saknarMotivering(b.data.motivering)) continue;
    if (affarer.has(b.id) || (b.data.dagbok && inlagg.has(b.data.dagbok))) continue;
    const u = beslutsUppgifter(b.id, dagbok, b.data);
    ut.push({
      affar: b.id,
      inlagg: null,
      datum: b.data.datum,
      bolagId: b.data.bolag_id,
      portfolj: b.data.portfolj,
      typ: b.data.typ,
      atgard: b.data.atgard,
      text: b.data.motivering.trim(),
      overtygelse: u.overtygelse,
      riskReward: u.riskReward,
    });
  }
  return ut.sort((a, b) => a.datum.getTime() - b.datum.getTime() || a.affar.localeCompare(b.affar));
}

/** Mina svar i dagboken på en punkt i Tes-banken, nyast först. */
export async function dagbokSvar(punktId: string): Promise<DagbokPost[]> {
  const { dagbok } = await data();
  return dagbok.filter((p) => p.data.typ === 'atgard' && p.data.punkt === punktId);
}

/** Beslut i dagboken vars förväntan har passerat sitt datum utan uppföljning, äldst först. */
export async function forfallnaUppfoljningar(nu: Date = idag()): Promise<DagbokPost[]> {
  const { dagbok } = await data();
  const uppfoljda = new Set(dagbok.filter((p) => p.data.typ === 'uppfoljning' && p.data.avser).map((p) => p.data.avser!));
  return dagbok
    .filter((p) => p.data.typ === 'beslut' && p.data.forvantan_datum && dagStart(p.data.forvantan_datum) <= nu && !uppfoljda.has(p.id))
    .sort((a, b) => a.data.forvantan_datum!.getTime() - b.data.forvantan_datum!.getTime());
}

export type Forslag = NonNullable<CollectionEntry<'tesbank'>['data']['forslag']>[number];

/** Det senaste beskedet i dagboken per förslag i Tes-banken (typ forslag) – ett ångrat besked räknas, och tar
 *  tillbaka det förra. */
export async function senasteBesked(): Promise<Map<string, DagbokPost>> {
  const { dagbok } = await data();
  const m = new Map<string, DagbokPost>();
  // Dagboken är sorterad nyast först: det första inlägget per förslag är det senaste.
  for (const p of dagbok) if (p.data.typ === 'forslag' && p.data.forslag && !m.has(p.data.forslag)) m.set(p.data.forslag, p);
  return m;
}

/** Beskedet om ett förslag som väntar på att föras in: förslaget väntar fortfarande i Tes-banken och har ett
 *  besked i dagboken som inte är ångrat. Annars undefined. */
export function beskedSomVantar(f: Forslag, besked: Map<string, DagbokPost>): DagbokPost | undefined {
  if (f.status !== 'vantar') return undefined;
  const p = besked.get(f.id);
  return p && p.data.besked !== 'angrat' ? p : undefined;
}

/** Tillägg och uppföljningar som hör till ett inlägg, äldst först. */
export async function dagbokTill(id: string): Promise<DagbokPost[]> {
  const { dagbok } = await data();
  return dagbok.filter((p) => p.data.avser === id).reverse();
}

/** Portföljernas namn (pa → "PA"), fylls i när innehållet läses. */
const PORTFOLJNAMN = new Map<string, string>();

export function briefTitel(e: Dag | CollectionEntry<'vecka'> | CollectionEntry<'manad'>): string {
  const d = e.data;
  // Ett brev som bara gäller en portfölj får portföljens namn sist i rubriken.
  const del = d.portfolj ? ` – ${PORTFOLJNAMN.get(d.portfolj) ?? d.portfolj}` : '';
  const titel = briefTitelUtanPortfolj(e);
  return titel.endsWith(del) ? titel : titel + del;
}

function briefTitelUtanPortfolj(e: Dag | CollectionEntry<'vecka'> | CollectionEntry<'manad'>): string {
  const d = e.data;
  if (d.rubrik) return d.rubrik;
  if (d.typ === 'dag' && d.datum) return `Morgonbrief ${d.upplaga === 'kväll' ? '(kväll) ' : ''}${lang(d.datum)}`;
  if (d.typ === 'vecka') return `Veckobrev ${(d.vecka ?? e.id).replace(/^(\d{4})-V(\d+)$/, 'vecka $2, $1')}`;
  if (d.typ === 'manad') return `Månadsbrev ${manadsnamn(d.manad ?? e.id).replace(/^./, (c) => c.toLowerCase())}`;
  return e.id;
}

// ---------- Text och omnämnanden ----------

/** Lägesraden i en punkt i kortform: utan "Läge:", första meningen eller högst ~max tecken. */
export function kortLage(text: string | null | undefined, max = 140): string {
  const t = (text ?? '').replace(/^Läge:\s*/i, '').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  // Första meningen – men inte en punkt inne i en parentes.
  let kort = t;
  let djup = 0;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c === '(') djup++;
    else if (c === ')') djup = Math.max(0, djup - 1);
    else if ((c === '.' || c === '!' || c === '?') && djup === 0 && i >= 20 && (i === t.length - 1 || t[i + 1] === ' ')) {
      kort = t.slice(0, i + 1);
      break;
    }
  }
  if (kort.length <= max) return kort;
  return kort.slice(0, max).replace(/\s+\S*$/, '') + ' …';
}

export function rentText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|tr|table)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/[ \t ]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}

function aliasRegex(alias: string[]): RegExp {
  const esc = alias.map((a) => a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(`(?<![\\p{L}\\p{N}])(${esc.join('|')})(?![\\p{L}\\p{N}])`, 'u');
}

export function utdrag(text: string, re: RegExp, max = 240): string | null {
  const m = re.exec(text);
  if (!m) return null;
  const i = m.index;
  const start = Math.max(0, text.lastIndexOf('\n', i) + 1, i - max / 2);
  let slut = text.indexOf('\n', i);
  if (slut === -1) slut = text.length;
  slut = Math.min(slut, i + max);
  let s = text.slice(start, slut).trim();
  if (start > 0 && text[start - 1] !== '\n') s = '… ' + s;
  if (slut < text.length && text[slut] !== '\n') s = s + ' …';
  return s;
}

export type Omnamnande = { brief: Dag; utdrag: string; flagga?: string };

let omnCache: Map<string, Omnamnande[]> | null = null;
/**
 * Vilka dagsbriefer som säger något om varje innehav, nyast först, med ett utdrag.
 * Rader som bara räknar upp många innehav ("innehav utan nyheter: …") räknas inte;
 * ett flaggkort om bolaget går först.
 */
export async function omnamnanden(): Promise<Map<string, Omnamnande[]>> {
  if (omnCache) return omnCache;
  const { dagar } = await data();
  // Ett bolag kan finnas i flera portföljer; namnen och aliasen slås ihop.
  const regex = [...(await bolagen()).values()].map((b) => ({
    id: b.id,
    re: aliasRegex([...new Set(b.innehav.flatMap((i) => [i.data.bolag, ...i.data.alias]))]),
  }));
  const karta = new Map<string, Omnamnande[]>(regex.map((x) => [x.id, []]));
  for (const d of dagar) {
    // Nya briefer i Markdown har "Fem saker att veta" i YAML-huvudet; de räknas med.
    const fem = (d.data.fem_saker ?? []).map((x) => x.replace(/\*\*|==|<\/?[gr]>/g, ''));
    const rader = [...fem, ...rentText(d.rendered?.html ?? '').split('\n')]
      .map((r) => r.trim())
      .filter(Boolean)
      .map((r) => ({ r, ids: new Set(regex.filter((x) => x.re.test(r)).map((x) => x.id)) }));
    for (const { id, re } of regex) {
      const flagga = d.data.flaggor?.find((f) => f.bolag?.includes(id));
      let text: string | null = null;
      if (flagga) text = flagga.text;
      else {
        const i = rader.findIndex((x) => x.ids.has(id) && x.ids.size < 4 && x.r.length > 30);
        if (i >= 0) {
          text = utdrag(rader[i].r, re, 260);
          // En kort rubrikrad ("Verisure 4,9 % · ingen åtgärd") säger lite – ta med stycket under.
          const nasta = rader[i + 1];
          if (text && rader[i].r.length < 90 && nasta && nasta.ids.size < 4) text = `${text} ${nasta.r}`;
        }
      }
      if (text) {
        if (text.length > 280) text = text.slice(0, 270).replace(/\s+\S*$/, '') + ' …';
        karta.get(id)!.push({ brief: d, utdrag: text, flagga: flagga?.typ });
      }
    }
  }
  omnCache = karta;
  return karta;
}

// ---------- Uppföljning ----------

export type Uppfoljning = Awaited<ReturnType<typeof uppfoljning>>;

export async function uppfoljning(nu: Date = idag()) {
  const { allaPunkter, oversikt, beslut, teser, innehav } = await data();
  const bankUppdaterad = oversikt.data.uppdaterad ? dagStart(oversikt.data.uppdaterad) : null;
  const horisont = plusDagar(nu, 14);

  // Punkter vars prövningsdatum passerat efter senaste uppdateringen av banken.
  const ejInforda = allaPunkter
    .filter((p) => p.status !== 'stangd')
    .flatMap((p) =>
      p.provas
        .map((d) => dagStart(d))
        .filter((d) => d < nu && (!bankUppdaterad || d > bankUppdaterad))
        .map((d) => ({ punkt: p, datum: d })),
    )
    .sort((a, b) => a.datum.getTime() - b.datum.getTime());

  const kommandePunkter = allaPunkter
    .filter((p) => p.status !== 'stangd')
    .flatMap((p) => p.provas.map((d) => dagStart(d)).filter((d) => d >= nu && d <= horisont).map((d) => ({ punkt: p, datum: d })))
    .sort((a, b) => a.datum.getTime() - b.datum.getTime());

  const lagen = allaPunkter.filter((p) => p.status === 'utlost' || p.status === 'nara');

  const facit = beslut
    .flatMap((b) =>
      (['1m', '3m', '12m'] as const).map((h) => {
        const man = h === '1m' ? 1 : h === '3m' ? 3 : 12;
        const forfaller = plusManader(dagStart(b.data.datum), man);
        const ifyllt = Boolean(b.data.facit?.[h]?.text);
        return { beslut: b, horisont: h, forfaller, ifyllt };
      }),
    )
    .filter((f) => !f.ifyllt && f.forfaller <= horisont)
    .sort((a, b) => a.forfaller.getTime() - b.forfaller.getTime());

  // Förslagen som väntar på mitt ok – brådskande först. Har jag gett ett besked på sajten väntar förslaget i stället
  // på att föras in av veckokörningen (forslagBesked).
  const besked = await senasteBesked();
  const vantande = (oversikt.data.forslag ?? []).filter((f) => f.status === 'vantar');
  const forslag = vantande.filter((f) => !beskedSomVantar(f, besked)).sort((a, b) => Number(Boolean(b.bradskande)) - Number(Boolean(a.bradskande)));
  const forslagBesked = vantande.flatMap((f) => {
    const post = beskedSomVantar(f, besked);
    return post ? [{ forslag: f, post }] : [];
  });

  const omprovning = teser.filter((t) => t.data.omprovas && dagStart(t.data.omprovas) <= horisont);

  const kalender = (oversikt.data.kalender ?? [])
    .map((k) => ({ ...k, sortDatum: k.datum ? dagStart(k.datum) : k.sortering ? dagStart(k.sortering) : null }))
    .filter((k) => k.datum && dagStart(k.datum) >= plusDagar(nu, -7) && dagStart(k.datum) <= plusDagar(nu, 30));

  const utanTes = innehav.filter((i) => !i.data.tes && !i.data.salt);

  return { nu, bankUppdaterad, ejInforda, kommandePunkter, lagen, facit, forslag, forslagBesked, omprovning, kalender, utanTes };
}

/** Hittar en punkt (t.ex. "LOGI-2") i Tes-banken. */
export async function hittaPunkt(id: string) {
  const { allaPunkter } = await data();
  return allaPunkter.find((p) => p.id === id);
}
