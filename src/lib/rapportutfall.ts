// Sidan Rapporter (/rapportlasning/) och rapporterna på bolagssidan: en rad per rapport med siffrorna att prioritera
// läsningen efter – utfallet och guidningen mot konsensus och Claudes uppskattade revidering av estimaten för de
// kommande tolv månaderna (bevakning/data/rapportutfall.yaml, agenten Rapportkortet), kursreaktionen på rapporten
// (räknad här ur kurser/) och utslaget som sidan sorterar på. Rapporten står på sidan så fort den hämtats; siffrorna
// fylls i efter hand och raden visar ett streck tills de finns.
import { getCollection, type CollectionEntry } from 'astro:content';
import { rapportsidor, rapportUrl, periodkod, periodText, lastaRapporter, rapporterAttLasa, aktiva, arKapitalmarknadsdag, barHandelse, type RapportSida } from './rapportlasning';
import { kursfiler, andring, indexUtveckling, lokal, type Kursfil } from './kurser';
import { data, dagStart, idag, url } from './data';
import { forSida, bolagskandidater } from './markeringar';
import { svarForSida } from './sparring';
import { callAv, type Call } from './call';

export type Utfallspost = CollectionEntry<'rapportutfall'>;
type Signal = CollectionEntry<'signaler'>;

export type Matt = {
  matt: string;
  enhet: string;
  utfall: number | null;
  vantat: number | null;
  fjol: number | null;
  /** Mått i procent (marginal, tillväxt, avkastning): avvikelsen är i procentenheter. */
  pe: boolean;
  lagreBattre: boolean;
  /** Avvikelsen mot konsensus i procent (belopp) eller procentenheter (mått i procent); null utan konsensus. */
  avvikelse: number | null;
  /** Samma avvikelse åt det håll som är bättre (+) eller sämre (−) – för färgen. */
  battre: number | null;
};

export type Kursreaktion = {
  /** Handelsdagen som räknas: rapportdagen, eller dagen efter när rapporten kom efter stängning. */
  dag: Date;
  /** Kursen före rapporten (stängningen dagen före). */
  fran: Date;
  /** Bolagets kursrörelse den dagen, i procent i bolagets valuta. */
  bolag: number;
  index: number | null;
  indexNamn: string | null;
};

export type Siffror = {
  post: Utfallspost | null;
  matt: Matt[];
  huvud: Matt | null;
  guidning: NonNullable<Utfallspost['data']['guidning']> | null;
  revision: NonNullable<Utfallspost['data']['revision']> | null;
  konsensus: NonNullable<Utfallspost['data']['konsensus']> | null;
  kallor: string | null;
  kurs: Kursreaktion | null;
  /** Rapportkortet om rapporten (agenten Rapportkortet), när det finns. */
  signal: Signal | null;
  /** Rapportkortet säger att en punkt i Tes-banken passerat sin tröskel, guidningen sänkts eller att det är en vinstvarning. */
  viktig: boolean;
  /** Det största av talen i raden, utan tecken: avvikelsen i huvudtalet, revideringen och kursreaktionen. */
  utslag: number | null;
};

const runda = (x: number, d = 1) => Math.round(x * 10 ** d) / 10 ** d;

function matt(m: Utfallspost['data']['utfall'][number]): Matt {
  const pe = m.enhet.trim() === '%';
  const lagreBattre = m.battre === 'lagre';
  const u = m.utfall ?? null;
  const v = m.vantat ?? null;
  let avvikelse: number | null = null;
  if (u != null && v != null) avvikelse = pe ? runda(u - v, 2) : v !== 0 ? runda(((u - v) / Math.abs(v)) * 100, 2) : null;
  return { matt: m.matt, enhet: m.enhet, utfall: u, vantat: v, fjol: m.fjol ?? null, pe, lagreBattre, avvikelse, battre: avvikelse == null ? null : lagreBattre ? -avvikelse : avvikelse };
}

// ---------- Kursreaktionen ----------

/** När börsen stänger, i svensk tid (HH.MM): New York och Toronto 22.00, São Paulo 21.00, Tokyo 07.30, Europa 17.30. */
function stangning(bors: string): string {
  if (/NYSE|\(USA\)|Toronto|TSX/i.test(bors)) return '22.00';
  if (/B3|São Paulo/i.test(bors)) return '21.00';
  if (/Tokyo/i.test(bors)) return '07.30';
  return '17.30';
}

/**
 * Handelsdagen då kursen kunde reagera på rapporten: rapportdagen, eller nästa handelsdag när rapporten kom efter
 * stängningen. Klockslaget tas ur rapportkalendern; saknas det räknas rapporter i Tokyo som efter stängningen (de
 * kommer i regel på eftermiddagen) och övriga som före. Posten i rapportutfall.yaml kan ange dagen (kursdag).
 */
function efterStangning(bors: string, tid: string | null | undefined): boolean {
  const s = stangning(bors);
  if (tid && /^\d{1,2}[.:]\d{2}$/.test(tid)) return tid.replace(':', '.').padStart(5, '0') >= s;
  return /Tokyo/i.test(bors);
}

async function kursreaktion(bolag: string, dag: Date, efter: boolean, kursdag: Date | null, indexNamn: string | null): Promise<Kursreaktion | null> {
  const filer = await kursfiler();
  const harKurs = (f: Kursfil) => lokal(f, bolag) != null;
  const start = kursdag ? dagStart(kursdag) : dag;
  // Reaktionsdagen: den första handelsdagen med kurs på eller efter rapportdagen – efter den om rapporten kom efter stängningen.
  const till = filer.find((f) => harKurs(f) && (kursdag || !efter ? f.data.datum >= start : f.data.datum > start));
  if (!till) return null;
  // Inte mer än en vecka efter rapporten – annars saknas kurserna och reaktionen vore en annan rörelse.
  if (till.data.datum.getTime() - start.getTime() > 7 * 86400000) return null;
  const fore = filer.filter((f) => harKurs(f) && f.data.datum < till.data.datum).at(-1);
  if (!fore) return null;
  const a = andring(bolag, fore, till);
  const r = a.lokal ?? a.kr;
  if (r == null || !Number.isFinite(r)) return null;
  const idx = indexNamn ? indexUtveckling(indexNamn, fore, till) : null;
  return { dag: till.data.datum, fran: fore.data.datum, bolag: runda(r * 100, 2), index: idx == null ? null : runda(idx * 100, 2), indexNamn: idx == null ? null : indexNamn };
}

// ---------- Siffrorna per rapport ----------

let posterCache: Utfallspost[] | null = null;
async function poster(): Promise<Utfallspost[]> {
  if (!posterCache) posterCache = await getCollection('rapportutfall');
  return posterCache;
}
let kortCache: Signal[] | null = null;
async function rapportkort(): Promise<Signal[]> {
  if (!kortCache) kortCache = (await getCollection('signaler')).filter((s) => s.data.agent === 'rapportkortet');
  return kortCache;
}

/** Posten i rapportutfall.yaml för en rapport: på rapportsidans id, annars bolaget och perioden. */
/** Rapporten har kommit enligt siffrorna: posten i rapportutfall.yaml har ett utfall (Rapportkortet fyller i det ur
 *  rapporten – eller ur pressmeddelandet för bolag som rapporthämtningen inte kan hämta). */
async function harUtfall(id: string, bolag: string, period: string | undefined): Promise<boolean> {
  return ((await postFor(id, bolag, period))?.data.utfall ?? []).some((m) => m.utfall != null);
}

async function postFor(id: string, bolag: string, period: string | undefined): Promise<Utfallspost | null> {
  const p = await poster();
  const pk = period ? periodkod(period) : null;
  return p.find((x) => x.id === id || x.data.rapport === id) ?? (pk ? p.find((x) => x.data.bolag === bolag && periodkod(x.data.period) === pk) : undefined) ?? null;
}

/** Rapportkortet för rapporten: nyckeln rapport-<bolag>-<period>, annars bolagets rapportkort de närmaste dagarna efter rapporten. */
async function kortFor(bolag: string, period: string | undefined, dag: Date): Promise<Signal | null> {
  const k = (await rapportkort()).filter((s) => s.data.bolag === bolag);
  const pk = period ? periodkod(period) : null;
  const exakt = pk ? k.find((s) => s.data.nyckel === `rapport-${bolag}-${pk}`) : undefined;
  if (exakt) return exakt;
  const nara = k
    .filter((s) => {
      const n = (dagStart(s.data.datum).getTime() - dag.getTime()) / 86400000;
      return n >= 0 && n <= 5;
    })
    .sort((a, b) => a.data.datum.getTime() - b.data.datum.getTime());
  return nara[0] ?? null;
}

/** Siffrorna för en rapport. bors och indexNamn för kursreaktionen; tid = klockslaget i rapportkalendern. baraKurs: en
 *  kapitalmarknadsdag – bara kursreaktionen, inget utfall och inget rapportkort (dem har rapporten samma dag). */
export async function siffror(id: string, bolag: string, period: string | undefined, datum: Date, bors: string | null, indexNamn: string | null, tid?: string | null, baraKurs = false): Promise<Siffror> {
  const dag = dagStart(datum);
  const post = baraKurs ? null : await postFor(id, bolag, period);
  const signal = baraKurs ? null : await kortFor(bolag, period, dag);
  const m = (post?.data.utfall ?? []).map(matt);
  const kurs = bors ? await kursreaktion(bolag, dag, efterStangning(bors, tid), post?.data.kursdag ?? null, indexNamn) : null;
  const rev = post?.data.revision ?? null;
  const huvud = m[0] ?? null;
  const tal = [huvud?.avvikelse, rev?.eps, rev?.omsattning, kurs?.bolag].filter((x): x is number => x != null && Number.isFinite(x)).map(Math.abs);
  return {
    post,
    matt: m,
    huvud,
    guidning: post?.data.guidning ?? null,
    revision: rev,
    konsensus: post?.data.konsensus ?? null,
    kallor: post?.data.kallor ?? null,
    kurs,
    signal,
    viktig: Boolean(signal && (signal.data.viktig || signal.data.niva === 'agera')),
    utslag: tal.length ? runda(Math.max(...tal), 2) : null,
  };
}

// ---------- Raderna på sidan Rapporter ----------

export type Innehavsvikt = { portfolj: string; namn: string; vikt: number; viktText: string };

export type { Call } from './call';

export type RapportRad = {
  /** Rapportsidans id – för en rapport som inte hämtats det id kön ger den (dag-bolag-period). */
  id: string;
  href: string;
  /** "Alimak Group – Q3 2026". */
  titel: string;
  namn: string;
  /** Namnet kort i tabellen (kortnamn). */
  kortnamn: string;
  bolag: string;
  bolagHref: string;
  period: string;
  datum: Date;
  /** Publiceringskvartalet, t.ex. 2026-4 (oktober–december 2026), och som text. */
  sasong: string;
  sasongText: string;
  /** Innehaven i portföljerna i dag (sålda räknas inte), störst vikt först. */
  portfoljer: Innehavsvikt[];
  vikt: number;
  /** Rapportsidan; saknas när rapporten inte gått att hämta (den står i kön ur rapportkalendern). */
  sida: RapportSida | null;
  last: boolean;
  lastNar: Date | null;
  /** I kön Rapporter att läsa (bevakning/regler.yaml, rapportlasning). */
  iKon: boolean;
  lasning: boolean;
  rapport: boolean;
  presentation: boolean;
  pdf: number;
  markeringar: number;
  vantarSvar: number;
  siffror: Siffror;
  /** En kapitalmarknadsdag (också investerar- och analytikerdag) ur rapportkalendern: ingen rapport, inga tal mot
   *  konsensus – dagen, kursreaktionen och källan. */
  cmd: { etikett: string; kalla: string | null; tid: string | null } | null;
  /** Rapportcallet: klockslag och länkar (src/lib/call.ts). */
  call: Call | null;
};

/** Bolagets namn kort i tabellen: utan aktieslag ("Kinnevik B" → "Kinnevik"), före tankstrecket ("B3 – Brasil Bolsa
 *  Balcão" → "B3") och, för långa namn, det längsta aliaset i portföljfilen som ryms ("London Stock Exchange Group" →
 *  "LSEG", "Thermo Fisher Scientific" → "Thermo Fisher"). Hela namnet står i rutan vid musen. */
export function kortnamn(namn: string, alias: string[] = []): string {
  let n = namn.split(' – ')[0].replace(/ [AB]$/, '').trim();
  if (n.length > 16) {
    const kandidater = alias.map((a) => a.trim()).filter((a) => a.length >= 2 && a.length <= 16).sort((a, b) => b.length - a.length);
    if (kandidater[0]) n = kandidater[0];
  }
  return n;
}

/** Perioden kort i tabellen: "Q2 2026/27 (halvår till september)" → "Q2 26/27", "Q3 2026 och substansvärde" →
 *  "Q3 2026", "Q1 2027 (räkenskapsår)" → "Q1 2027", "Q3-uppdatering 2026" och "Trading update Q3 2026" → "Q3-uppd.",
 *  "Trading update (årsstämma) 2026" → "Uppd. 2026". */
export function periodKort(period: string): string {
  if (arKapitalmarknadsdag(period)) return 'CMD';
  const s = period.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/ och .*$/, '').trim();
  const q = s.match(/(?:^|[^A-Za-z0-9])(Q[1-4]|[1-9]M|H[12]|FY)(?![A-Za-z0-9])/i)?.[1]?.toUpperCase() ?? '';
  const ar = s.match(/(20\d\d)(?:\/(\d\d))?/);
  const uppdatering = /uppdatering|update|statement|pre-close/i.test(period);
  if (uppdatering) return q ? `${q}-uppd.` : `Uppd. ${ar ? ar[1] : ''}`.trim();
  if (!q && !ar) return s;
  return [q, ar ? (ar[2] ? `${ar[1].slice(2)}/${ar[2]}` : ar[1]) : ''].filter(Boolean).join(' ');
}

const MAN = ['jan', 'feb', 'mars', 'apr', 'maj', 'juni', 'juli', 'aug', 'sep', 'okt', 'nov', 'dec'];
export const sasongAv = (d: Date) => `${d.getUTCFullYear()}-${Math.floor(d.getUTCMonth() / 3) + 1}`;
export const sasongText = (s: string) => {
  const [ar, q] = s.split('-').map(Number);
  return `${MAN[(q - 1) * 3]}–${MAN[(q - 1) * 3 + 2]} ${ar}`;
};

/** Sorteringen Mest utslag: först rapporter som rapportkortet kallar viktiga, sedan störst utslag, störst vikt, nyast. */
export function efterUtslag(a: RapportRad, b: RapportRad): number {
  return (
    Number(b.siffror.viktig) - Number(a.siffror.viktig) ||
    (b.siffror.utslag ?? -1) - (a.siffror.utslag ?? -1) ||
    b.vikt - a.vikt ||
    b.datum.getTime() - a.datum.getTime() ||
    a.namn.localeCompare(b.namn, 'sv')
  );
}

let radCache: RapportRad[] | null = null;
/** Alla rapporter: rapportsidorna och de rapporter i kön som inte gått att hämta – sorterade efter utslag. */
export async function rapportrader(): Promise<RapportRad[]> {
  if (radCache) return radCache;
  const d = await data();
  const pfNamn = new Map(d.portfoljer.map((p) => [p.id, p.data.namn]));
  const pfIndex = new Map(d.portfoljer.map((p) => [p.id, p.data.index ?? null]));
  const vikter = new Map<string, Innehavsvikt[]>();
  const bors = new Map<string, string>();
  const namn = new Map<string, string>();
  const alias = new Map<string, string[]>();
  for (const i of d.innehav) {
    bors.set(i.data.bolag_id, i.data.bors);
    namn.set(i.data.bolag_id, i.data.bolag);
    alias.set(i.data.bolag_id, i.data.alias ?? []);
    if (i.data.salt) continue;
    const l = vikter.get(i.data.bolag_id) ?? [];
    l.push({ portfolj: i.data.portfolj, namn: pfNamn.get(i.data.portfolj) ?? i.data.portfolj, vikt: i.data.vikt ?? 0, viktText: i.data.vikt_text });
    vikter.set(i.data.bolag_id, l);
  }
  for (const k of await bolagskandidater()) if (!namn.has(k.id)) namn.set(k.id, k.namn);
  const kalender = await getCollection('rapporter');
  const tidFor = (bolag: string, period: string | undefined) => {
    const pk = period ? periodkod(period) : null;
    return kalender.find((k) => k.data.bolag === bolag && pk && periodkod(k.data.rapport) === pk)?.data.tid ?? null;
  };
  const callFor = (bolag: string, period: string | undefined, cmd: boolean) => {
    const pk = period ? periodkod(period) : null;
    return callAv(bolag, kalender.find((k) => k.data.bolag === bolag && pk && arKapitalmarknadsdag(k.data.rapport) === cmd && periodkod(k.data.rapport) === pk)?.data);
  };
  const lasta = await lastaRapporter();
  const ko = await rapporterAttLasa();
  const iKon = new Set(ko.attLasa.map((x) => x.id));

  const rad = async (o: { id: string; href: string; bolag: string; period: string; datum: Date; sida: RapportSida | null; titel?: string; cmd?: RapportRad['cmd'] }): Promise<RapportRad> => {
    const pf = (vikter.get(o.bolag) ?? []).sort((a, b) => b.vikt - a.vikt);
    const idx = pf.length ? (pfIndex.get(pf[0].portfolj) ?? null) : null;
    const mk = o.sida ? (await forSida(rapportUrl(o.sida.id))).markeringar : [];
    const svar = o.sida ? await svarForSida(rapportUrl(o.sida.id)) : new Map();
    const n = namn.get(o.bolag) ?? o.bolag;
    const dag = dagStart(o.datum);
    const s = o.sida;
    return {
      id: o.id,
      href: o.href,
      titel: o.titel ?? `${n} – ${o.period}`,
      namn: n,
      kortnamn: kortnamn(n, alias.get(o.bolag)),
      bolag: o.bolag,
      bolagHref: url.bolag(o.bolag),
      period: o.period,
      datum: dag,
      sasong: sasongAv(dag),
      sasongText: sasongText(sasongAv(dag)),
      portfoljer: pf,
      vikt: pf[0]?.vikt ?? 0,
      sida: s,
      last: lasta.get(o.id)?.last === true,
      lastNar: lasta.get(o.id)?.last ? lasta.get(o.id)!.nar : null,
      iKon: iKon.has(o.id),
      lasning: Boolean(s?.lasning?.body?.trim()),
      rapport: Boolean(s?.dokument.some((x) => x.data.slag === 'rapport')),
      presentation: Boolean(s?.dokument.some((x) => x.data.slag === 'presentation')),
      pdf: s?.lasning ? aktiva(s.lasning).length : 0,
      markeringar: mk.length,
      vantarSvar: mk.filter((m) => m.kommentar && !svar.has(m.id)).length,
      siffror: await siffror(o.id, o.bolag, o.period, dag, bors.get(o.bolag) ?? null, idx, o.cmd ? o.cmd.tid : tidFor(o.bolag, o.period), Boolean(o.cmd)),
      cmd: o.cmd ?? null,
      call: callFor(o.bolag, o.period, Boolean(o.cmd)),
    };
  };

  const rader: RapportRad[] = [];
  for (const s of await rapportsidor()) {
    // Konferenser och andra händelser med bara ett transkript är inga rader här (bolagssidan och Live visar dem).
    if (barHandelse(s)) continue;
    const b = s.bolag[0] ?? '';
    const period = s.period ? periodText(s.period) : '';
    // Kvartalsrapporterna heter "Bolag – period" som i kön; övriga (analyser, presentationer ur Drive) sin egen titel.
    const egenTitel = !s.period || (s.lasning && s.lasning.data.slag !== 'kvartalsrapport' && !s.dokument.length);
    rader.push(await rad({ id: s.id, href: rapportUrl(s.id), bolag: b, period, datum: s.datum, sida: s, titel: egenTitel ? s.titel : undefined }));
  }
  // En rapport som inte hämtats än står på rapportdagen som en kommande rad (klockslaget, sedan "ej hämtad" i rött –
  // kommande()), och här först dagarna efter – annars stod den två gånger.
  const nu = idag();
  // Undantaget: en rapport som fått sitt utfall men inte hämtats (bolag som stänger ute GitHub, rapporten ur
  // pressmeddelandet) står som en vanlig rad, märkt ej hämtad, redan på rapportdagen.
  for (const x of ko.attLasa.filter((y) => !y.sida && y.datum.getTime() <= nu.getTime())) {
    if (x.datum.getTime() === nu.getTime() && !(await harUtfall(x.id, x.bolag, x.period))) continue;
    rader.push(await rad({ id: x.id, href: x.href, bolag: x.bolag, period: x.period, datum: x.datum, sida: null }));
  }
  // Rapporter och trading updates i rapportkalendern för innehaven i båda portföljerna som kommit sedan kön började
  // räknas men inte gått att hämta (t.ex. bolag som stänger ute GitHub) – de står med, märkta ej hämtad, med länk till
  // bolaget, så att tabellen visar alla rapporter. Kapitalmarknadsdagarna (också investerar- och analytikerdagar) står
  // med sedan samma dag, med kursreaktionen och källan – utan tal mot konsensus och utanför kön.
  const finns = new Set(rader.map((r) => `${r.bolag}|${periodkod(r.period || r.id)}`));
  for (const k of kalender) {
    const dag = dagStart(k.data.datum);
    if (!vikter.has(k.data.bolag) || k.data.bekraftad === false || dag < ko.fran || dag > nu) continue;
    const kmd = arKapitalmarknadsdag(k.data.rapport);
    if (dag.getTime() === nu.getTime() && (kmd || !(await harUtfall(`${dag.toISOString().slice(0, 10)}-${k.data.bolag}-${periodkod(k.data.rapport)}`, k.data.bolag, k.data.rapport)))) continue;
    if (kmd) {
      const id = `${dag.toISOString().slice(0, 10)}-${k.data.bolag}-${periodkod(k.data.rapport)}`;
      if (finns.has(`${k.data.bolag}|${id}`)) continue;
      finns.add(`${k.data.bolag}|${id}`);
      rader.push(
        await rad({ id, href: url.bolag(k.data.bolag), bolag: k.data.bolag, period: k.data.rapport, datum: dag, sida: null, cmd: { etikett: k.data.rapport, kalla: k.data.kalla ?? null, tid: k.data.tid ?? null } }),
      );
      continue;
    }
    const pk = periodkod(k.data.rapport);
    if (finns.has(`${k.data.bolag}|${pk}`)) continue;
    finns.add(`${k.data.bolag}|${pk}`);
    rader.push(await rad({ id: `${dag.toISOString().slice(0, 10)}-${k.data.bolag}-${pk}`, href: url.bolag(k.data.bolag), bolag: k.data.bolag, period: k.data.rapport, datum: dag, sida: null }));
  }
  radCache = rader.sort(efterUtslag);
  return radCache;
}

// ---------- Kommande rapporter: konsensus inför rapporten (agenten Förväntan) ----------

export type Kommande = {
  id: string;
  bolag: string;
  namn: string;
  kortnamn: string;
  bolagHref: string;
  period: string;
  datum: Date;
  tid: string | null;
  bekraftad: boolean;
  portfoljer: Innehavsvikt[];
  vikt: number;
  matt: Matt[];
  konsensus: Siffror['konsensus'];
  kallor: string | null;
  /** En kapitalmarknadsdag (också investerar- och analytikerdag) – ingen konsensus. */
  cmd: boolean;
  /** Rapportcallet: klockslag och länkar (src/lib/call.ts). */
  call: Call | null;
};

/** Innehavens rapporter och kapitalmarknadsdagar de kommande dagarna (rapportkalendern) som inte finns på sajten än,
 *  med konsensus när den sammanställts – närmast först, samma dag störst vikt först. */
export async function kommande(dagar = 14): Promise<Kommande[]> {
  const d = await data();
  const pfNamn = new Map(d.portfoljer.map((p) => [p.id, p.data.namn]));
  const vikter = new Map<string, Innehavsvikt[]>();
  const namn = new Map<string, string>();
  const alias = new Map<string, string[]>();
  for (const i of d.innehav) {
    if (i.data.salt) continue;
    namn.set(i.data.bolag_id, i.data.bolag);
    alias.set(i.data.bolag_id, i.data.alias ?? []);
    const l = vikter.get(i.data.bolag_id) ?? [];
    l.push({ portfolj: i.data.portfolj, namn: pfNamn.get(i.data.portfolj) ?? i.data.portfolj, vikt: i.data.vikt ?? 0, viktText: i.data.vikt_text });
    vikter.set(i.data.bolag_id, l);
  }
  const nu = idag();
  const slut = nu.getTime() + dagar * 86400000;
  const finns = new Set((await rapportsidor()).map((s) => `${s.bolag[0]}|${s.period ? periodkod(s.period) : ''}`));
  const ut: Kommande[] = [];
  for (const k of await getCollection('rapporter')) {
    const dag = dagStart(k.data.datum);
    if (!vikter.has(k.data.bolag) || dag < nu || dag.getTime() > slut) continue;
    const cmd = arKapitalmarknadsdag(k.data.rapport);
    const pk = periodkod(k.data.rapport);
    if (!cmd && finns.has(`${k.data.bolag}|${pk}`)) continue;
    const id = `${dag.toISOString().slice(0, 10)}-${k.data.bolag}-${pk}`;
    // Har rapporten fått sitt utfall utan att ha hämtats står den bland rapporterna (rapportrader), inte som kommande.
    if (!cmd && (await harUtfall(id, k.data.bolag, k.data.rapport))) continue;
    const post = cmd ? null : await postFor(id, k.data.bolag, k.data.rapport);
    const pf = (vikter.get(k.data.bolag) ?? []).sort((a, b) => b.vikt - a.vikt);
    ut.push({
      id,
      bolag: k.data.bolag,
      namn: namn.get(k.data.bolag) ?? k.data.bolag,
      kortnamn: kortnamn(namn.get(k.data.bolag) ?? k.data.bolag, alias.get(k.data.bolag)),
      bolagHref: url.bolag(k.data.bolag),
      period: k.data.rapport,
      datum: dag,
      tid: k.data.tid ?? null,
      bekraftad: k.data.bekraftad !== false,
      portfoljer: pf,
      vikt: pf[0]?.vikt ?? 0,
      matt: (post?.data.utfall ?? []).map(matt),
      konsensus: post?.data.konsensus ?? null,
      kallor: post?.data.kallor ?? null,
      cmd,
      call: callAv(k.data.bolag, k.data),
    });
  }
  return ut.sort((a, b) => a.datum.getTime() - b.datum.getTime() || b.vikt - a.vikt || a.namn.localeCompare(b.namn, 'sv'));
}

/** Ett bolags rapporter med siffrorna, senaste först (bolagssidan). */
export async function rapportraderFor(bolag: string): Promise<RapportRad[]> {
  return (await rapportrader()).filter((r) => r.bolag === bolag || r.sida?.bolag.includes(bolag)).sort((a, b) => b.datum.getTime() - a.datum.getTime());
}

// ---------- Text ----------

const NBSP = ' ';
const svTal = (x: number, dec: number) => new Intl.NumberFormat('sv-SE', { minimumFractionDigits: dec, maximumFractionDigits: dec }).format(Math.abs(x));
/** +4,1 % / −7,0 % / ±0 %; heltal när dec = 0. */
export function tecken(x: number | null | undefined, dec = 1, enhet = '%'): string {
  if (x == null || !Number.isFinite(x)) return '–';
  const r = Math.round(x * 10 ** dec) / 10 ** dec;
  return `${r > 0 ? '+' : r < 0 ? '−' : '±'}${svTal(r, dec)}${NBSP}${enhet}`;
}
/** Ett belopp eller nyckeltal med sin enhet: 318 Mkr, 4,05 kr, 6,9 %. */
export function belopp(x: number | null | undefined, enhet: string): string {
  if (x == null || !Number.isFinite(x)) return '–';
  const dec = Math.abs(x) >= 100 ? 0 : Math.abs(x) >= 10 ? 1 : 2;
  const s = new Intl.NumberFormat('sv-SE', { minimumFractionDigits: 0, maximumFractionDigits: dec }).format(x).replace('-', '−');
  return enhet ? `${s}${NBSP}${enhet}` : s;
}
/** Avvikelsen som text: −7,0 % eller +1,2 pe. */
export const avvikelseText = (m: Matt) => tecken(m.avvikelse, 1, m.pe ? 'pe' : '%');
/** Klass för färgen: pos, neg eller ingen – inom ±1 räknas det som i linje. */
export const klass = (x: number | null | undefined, grans = 1) => (x == null || Math.abs(x) < grans ? undefined : x > 0 ? 'pos' : 'neg');

export const GUIDNING: Record<string, string> = { hojd: 'Höjd', sankt: 'Sänkt', oforandrad: 'Oförändrad', ny: 'Ny', ingen: 'Ingen' };
export const GUIDNING_KLASS: Record<string, string | undefined> = { hojd: 'pos', sankt: 'neg' };
export const MOT_KONSENSUS: Record<string, string> = { over: 'över konsensus', 'i-linje': 'i linje med konsensus', under: 'under konsensus' };
export const MOT_KLASS: Record<string, string | undefined> = { over: 'pos', under: 'neg' };

/** Måttet som en rad text: "Justerad EBITA 318 Mkr mot väntat 342 Mkr (−7,0 %), i fjol 318 Mkr" – före rapporten
 *  bara förväntan: "Justerad EBITA: väntat 617 Mkr, i fjol 540 Mkr". */
export function mattText(m: Matt): string {
  if (m.utfall == null) {
    let f = `${m.matt}: ${m.vantat != null ? `väntat ${belopp(m.vantat, m.enhet)}` : 'konsensus saknas'}`;
    if (m.fjol != null) f += `, i fjol ${belopp(m.fjol, m.enhet)}`;
    return f;
  }
  let t = `${m.matt} ${belopp(m.utfall, m.enhet)}`;
  t += m.vantat != null ? ` mot väntat ${belopp(m.vantat, m.enhet)} (${avvikelseText(m)})` : ', konsensus saknas';
  if (m.fjol != null) t += `, i fjol ${belopp(m.fjol, m.enhet)}`;
  return t;
}

/** Konsensuskällan som text: "Modular Finance, 7 analytiker". */
export function konsensusText(k: Siffror['konsensus']): string | null {
  if (!k?.kalla) return null;
  return k.analytiker ? `${k.kalla}, ${k.analytiker} analytiker` : k.kalla;
}
