// Kurser, portföljernas utveckling mot jämförelseindex och avståndet till kursnivåerna i analyserna.
// Allt räknas vid bygget ur kurser/ (en fil per handelsdag, från kursjobbet och morgonbriefen) och
// tesbank/kursnivaer.yaml. Utvecklingen är en uppskattning: vikterna i portföljfilen räknas om till
// periodens start med kurserna, så affärer under perioden och sålda innehav kommer inte med.
import { getCollection, type CollectionEntry } from 'astro:content';
import { data, kort, type Innehav } from './data';

export type Kursfil = CollectionEntry<'kurser'>;
export type Niva = CollectionEntry<'kursnivaer'>;
export type Kurs = { kurs: number; valuta: string };

const MANAD = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];

let filCache: Kursfil[] | null = null;

/** Kursfilerna, äldst först. */
export async function kursfiler(): Promise<Kursfil[]> {
  if (!filCache) filCache = (await getCollection('kurser')).sort((a, b) => a.data.datum.getTime() - b.data.datum.getTime());
  return filCache;
}

/** Kursen i bolagets egen valuta (kronor om filen bara har ett tal). */
export function lokal(fil: Kursfil, id: string): Kurs | null {
  const k = fil.data.kurser[id];
  if (k == null) return null;
  if (typeof k === 'number') return { kurs: k, valuta: 'SEK' };
  return { kurs: k.kurs, valuta: k.valuta.toUpperCase() };
}

/** Kronor per enhet av valutan enligt filen (GBX = pence). */
export function kronorPer(fil: Kursfil, valuta: string): number | null {
  const v = valuta.toUpperCase();
  if (v === 'SEK') return 1;
  if (v === 'GBX') return fil.data.valutor.GBP ? fil.data.valutor.GBP / 100 : null;
  return fil.data.valutor[v] ?? null;
}

export function iKronor(fil: Kursfil, id: string): number | null {
  const k = lokal(fil, id);
  if (!k) return null;
  const fx = kronorPer(fil, k.valuta);
  return fx == null ? null : k.kurs * fx;
}

/** Den senaste kursfilen som har en kurs för bolaget. */
export async function senasteKurs(id: string): Promise<{ fil: Kursfil; kurs: Kurs } | null> {
  const filer = await kursfiler();
  for (let i = filer.length - 1; i >= 0; i--) {
    const k = lokal(filer[i], id);
    if (k) return { fil: filer[i], kurs: k };
  }
  return null;
}

/**
 * Kursserien för ett bolag ur kursfilerna, äldst först, i den senaste kursens valuta: pund och pence räknas
 * om (kursjobbet sparar Londonbolagen i pund, äldre filer kan ha pence). Punkter i annan valuta hoppas över.
 */
export async function kursserie(id: string): Promise<{ valuta: string; punkter: { datum: Date; kurs: number; fil: Kursfil }[] }> {
  const filer = await kursfiler();
  const s = await senasteKurs(id);
  if (!s) return { valuta: 'SEK', punkter: [] };
  const mal = s.kurs.valuta;
  const punkter: { datum: Date; kurs: number; fil: Kursfil }[] = [];
  for (const f of filer) {
    const k = lokal(f, id);
    if (!k) continue;
    let kurs = k.kurs;
    if (k.valuta !== mal) {
      if (k.valuta === 'GBX' && mal === 'GBP') kurs = k.kurs / 100;
      else if (k.valuta === 'GBP' && mal === 'GBX') kurs = k.kurs * 100;
      else continue;
    }
    punkter.push({ datum: f.data.datum, kurs, fil: f });
  }
  return { valuta: mal, punkter };
}

/** Den sista kursfilen på eller före dagen som har en kurs för bolaget. */
export async function kursfilFore(id: string, dag: Date): Promise<Kursfil | null> {
  const filer = await kursfiler();
  for (let i = filer.length - 1; i >= 0; i--) {
    if (filer[i].data.datum <= dag && lokal(filer[i], id)) return filer[i];
  }
  return null;
}

/** Bolagets utveckling mellan två kursfiler: i kronor och – när valutan är densamma – i bolagets valuta. */
export function andring(id: string, fran: Kursfil, till: Kursfil): { kr: number | null; lokal: number | null; valuta: string | null } {
  const a = iKronor(fran, id);
  const b = iKronor(till, id);
  const kf = lokal(fran, id);
  const kt = lokal(till, id);
  const pund = (k: Kurs) => (k.valuta === 'GBX' ? { kurs: k.kurs / 100, valuta: 'GBP' } : k);
  const lf = kf ? pund(kf) : null;
  const lt = kt ? pund(kt) : null;
  return {
    kr: a && b ? b / a - 1 : null,
    lokal: lf && lt && lf.valuta === lt.valuta && lt.valuta !== 'SEK' ? lt.kurs / lf.kurs - 1 : null,
    valuta: lt?.valuta ?? null,
  };
}

// ---------- Perioder ----------

export type Period = { id: 'senaste' | 'manad' | 'ar' | 'vald'; namn: string; fran: Kursfil; till: Kursfil };

/**
 * Perioderna som går att räkna med de kursfiler som finns: månaden (från sista filen före den 1:a),
 * året och den senaste perioden (från näst senaste filen). Samma startfil räknas bara en gång.
 */
export async function perioder(): Promise<Period[]> {
  const filer = await kursfiler();
  if (filer.length < 2) return [];
  const till = filer[filer.length - 1];
  const t = till.data.datum;
  const fore = (grans: Date) => [...filer].reverse().find((f) => f !== till && f.data.datum < grans);
  const ut: Period[] = [];
  const lagg = (id: Period['id'], namn: string, fran?: Kursfil) => {
    if (fran && !ut.some((p) => p.fran.id === fran.id)) ut.push({ id, namn, fran, till });
  };
  lagg('manad', `i ${MANAD[t.getUTCMonth()]}`, fore(new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 1))));
  lagg('ar', `i år`, fore(new Date(Date.UTC(t.getUTCFullYear(), 0, 1))));
  const nast = filer[filer.length - 2];
  const dagar = Math.round((t.getTime() - nast.data.datum.getTime()) / 86400000);
  lagg('senaste', dagar <= 4 ? 'senaste dagen' : `sedan ${kort(nast.data.datum)}`, nast);
  const ordning = { senaste: 0, manad: 1, ar: 2, vald: 3 };
  return ut.sort((a, b) => ordning[a.id] - ordning[b.id]);
}

/** Perioden mellan två datum: sista kursfilen på eller före vart och ett. */
export async function periodMellan(fran: Date, till: Date): Promise<Period | null> {
  const filer = await kursfiler();
  const pa = (d: Date) => [...filer].reverse().find((f) => f.data.datum <= d);
  const a = pa(fran);
  const b = pa(till);
  if (!a || !b || a === b) return null;
  return { id: 'vald', namn: `${kort(a.data.datum)}–${kort(b.data.datum)}`, fran: a, till: b };
}

// ---------- Utveckling ----------

export type Rad = {
  innehav: Innehav;
  vikt: number;
  /** Utvecklingen i kronor. */
  r: number | null;
  /** Utvecklingen i bolagets egen valuta. */
  rLokal: number | null;
  kursTill: Kurs | null;
  /** Bidraget till portföljens utveckling, i andel (0,012 = 1,2 procentenheter). */
  bidrag: number | null;
  /** Kursen är härledd, inte insamlad som stängning. */
  harledd: boolean;
  /** Affärer i Beslutsloggen under perioden. */
  affarer: number;
};

export type Utveckling = Awaited<ReturnType<typeof utveckling>>;

/**
 * Portföljens utveckling under perioden i kronor, uppskattad ur dagens vikter: varje innehavs vikt räknas
 * om till periodens start med kurserna (vikt × startkurs / kurs när vikterna lämnades), och portföljen
 * får det viktade snittet. Innehav utan kurs i båda filerna räknas inte, och täckningen anges.
 */
export async function utveckling(portfolj: string, period: Period) {
  const { innehav, portfoljer, beslut } = await data();
  const filer = await kursfiler();
  const p = portfoljer.find((x) => x.id === portfolj);
  const { fran, till } = period;
  // Kursfilen när vikterna lämnades (sista filen på eller före per), om den finns.
  const per = p?.data.per ?? null;
  const bas = per ? [...filer].reverse().find((f) => f.data.datum <= per) : undefined;
  const rader: (Rad & { w0: number | null })[] = innehav
    .filter((i) => i.data.portfolj === portfolj && !i.data.salt && (i.data.vikt ?? 0) > 0)
    .map((i) => {
      const id = i.data.bolag_id;
      const a = iKronor(fran, id);
      const b = iKronor(till, id);
      const kf = lokal(fran, id);
      const kt = lokal(till, id);
      const r = a && b ? b / a - 1 : null;
      const v = i.data.vikt!;
      const kBas = bas ? iKronor(bas, id) : null;
      const w0 = r === null ? null : a && kBas ? (v * a) / kBas : v / (1 + r);
      return {
        innehav: i,
        vikt: v,
        r,
        rLokal: kf && kt && kf.valuta === kt.valuta ? kt.kurs / kf.kurs - 1 : null,
        kursTill: kt,
        bidrag: null,
        harledd: fran.data.harledda.includes(id) || till.data.harledda.includes(id),
        affarer: beslut.filter(
          (x) => x.data.portfolj === portfolj && x.data.bolag_id === id && x.data.datum > fran.data.datum && x.data.datum <= till.data.datum,
        ).length,
        w0,
      };
    });
  const tackta = rader.filter((x) => x.w0 !== null);
  const summa0 = tackta.reduce((s, x) => s + x.w0!, 0);
  for (const x of tackta) x.bidrag = summa0 ? (x.w0! / summa0) * x.r! : null;
  const avk = tackta.length && summa0 ? tackta.reduce((s, x) => s + (x.bidrag ?? 0), 0) : null;
  const totalVikt = rader.reduce((s, x) => s + x.vikt, 0);
  const indexNamn = p?.data.index ?? null;
  const indexAvk = indexNamn ? indexUtveckling(indexNamn, fran, till) : null;
  const salda = beslut.filter(
    (x) => x.data.portfolj === portfolj && x.data.typ === 'salj' && x.data.datum > fran.data.datum && x.data.datum <= till.data.datum,
  );
  return {
    portfolj: p,
    period,
    rader: rader.map(({ w0: _w0, ...x }) => x as Rad),
    avk,
    tackning: totalVikt ? tackta.reduce((s, x) => s + x.vikt, 0) / totalVikt : 0,
    indexNamn,
    indexAvk,
    mot: avk !== null && indexAvk !== null ? avk - indexAvk : null,
    harledda: tackta.filter((x) => x.harledd).length,
    affarer: beslut.filter((x) => x.data.portfolj === portfolj && x.data.datum > fran.data.datum && x.data.datum <= till.data.datum).length,
    salda: salda.length,
    basDatum: bas?.data.datum ?? null,
  };
}

/**
 * Indexets utveckling i kronor mellan två kursfiler. I första hand serien med indexets namn (t.ex. MSCI:s
 * kronserie "MSCI ACWI"); saknas den i någon av filerna räknas den ur en serie i annan valuta – "<namn> USD"
 * ("MSCI ACWI USD") eller "<namn> EUR" ("Euro Stoxx 50 EUR") – och filens valutakurs, så att utvecklingen
 * blir i kronor.
 */
export function indexUtveckling(namn: string, fran: Kursfil, till: Kursfil): number | null {
  const a = fran.data.index[namn];
  const b = till.data.index[namn];
  if (a && b) return b / a - 1;
  for (const v of INDEXVALUTOR) {
    const ua = fran.data.index[`${namn} ${v}`];
    const ub = till.data.index[`${namn} ${v}`];
    const fa = fran.data.valutor[v];
    const fb = till.data.valutor[v];
    if (ua && ub && fa && fb) return (ub * fb) / (ua * fa) - 1;
  }
  return null;
}

const INDEXVALUTOR = ['USD', 'EUR', 'GBP', 'CHF'];

/** Finns indexet i filen – i kronor eller i en annan valuta med valutakursen? */
export function harIndexSerie(f: Kursfil, namn: string): boolean {
  if (f.data.index[namn] != null) return true;
  return INDEXVALUTOR.some((v) => f.data.index[`${namn} ${v}`] != null && f.data.valutor[v] != null);
}

/**
 * Perioden för en jämförelse mot index: saknas indexet sista dagen (MSCI ACWI fylls i av morgonbriefen, ibland inte
 * alls) slutar perioden den sista dagen där indexet finns, så att portföljen och indexet räknas över samma dagar i
 * stället för att jämförelsen blir ett streck. Oförändrad när indexet finns, saknas i början eller inte finns alls.
 */
export async function periodMedIndex(period: Period, indexNamn: string | null | undefined): Promise<Period> {
  // Samma serie i båda ändarna (namnet, eller samma valuta) – det indexUtveckling kan räkna på.
  const gar = (till: Kursfil) => indexUtveckling(indexNamn!, period.fran, till) !== null;
  if (!indexNamn || gar(period.till) || !harIndexSerie(period.fran, indexNamn)) return period;
  const filer = await kursfiler();
  const till = [...filer]
    .reverse()
    .find((f) => f.data.datum < period.till.data.datum && f.data.datum > period.fran.data.datum && gar(f));
  return till ? { ...period, id: 'vald', namn: `${kort(period.fran.data.datum)}–${kort(till.data.datum)}`, till } : period;
}

// ---------- Kursnivåer ----------

export type NivaLage = {
  niva: Niva;
  kurs: Kurs;
  fil: Kursfil;
  /** Nivån i kursens valuta. */
  nivaKurs: number;
  /** Hur mycket kursen ska röra sig för att nå nivån (0,05 = +5 %). */
  kvar: number;
  passerad: boolean;
};

let nivaCache: NivaLage[] | null = null;

/** Varje öppen kursnivå med senaste kurs och avstånd, närmast först. */
export async function nivaLagen(): Promise<NivaLage[]> {
  if (nivaCache) return nivaCache;
  const nivaer = (await getCollection('kursnivaer')).filter((n) => !n.data.stangd);
  const ut: NivaLage[] = [];
  for (const n of nivaer) {
    const s = await senasteKurs(n.data.bolag);
    if (!s) continue;
    const nv = n.data.valuta.toUpperCase();
    let nivaKurs = n.data.niva;
    if (nv !== s.kurs.valuta) {
      const a = kronorPer(s.fil, nv);
      const b = kronorPer(s.fil, s.kurs.valuta);
      if (a == null || b == null) continue;
      nivaKurs = (n.data.niva * a) / b;
    }
    const kvar = nivaKurs / s.kurs.kurs - 1;
    const passerad = n.data.riktning === 'over' ? s.kurs.kurs >= nivaKurs : s.kurs.kurs <= nivaKurs;
    ut.push({ niva: n, kurs: s.kurs, fil: s.fil, nivaKurs, kvar, passerad });
  }
  nivaCache = ut.sort((a, b) => Number(b.passerad) - Number(a.passerad) || Math.abs(a.kvar) - Math.abs(b.kvar));
  return nivaCache;
}

/** Märket när kursen nått nivån: "Passerad" för en nivå där planen säger vad jag gör, annars över/under. */
export function nivaMarke(n: NivaLage): { text: string; klass: string } | null {
  if (!n.passerad) return null;
  if (n.niva.data.typ === 'handling') return { text: 'Passerad', klass: 'tagg--varning' };
  return { text: n.niva.data.riktning === 'over' ? 'Kursen över' : 'Kursen under', klass: 'tagg--bevaka' };
}

// ---------- Format ----------

const VALUTA: Record<string, string> = {
  SEK: 'kr',
  EUR: 'euro',
  USD: 'dollar',
  GBP: 'pund',
  GBX: 'pence',
  JPY: 'yen',
  CHF: 'CHF',
  CAD: 'CAD',
  BRL: 'real',
  DKK: 'DKK',
  NOK: 'NOK',
};

/** Ett tal på svenska: heltal utan decimaler, annars två eller tre (10,215), tusental utan decimaler. */
export function tal(x: number, decimaler?: number): string {
  const heltal = Number.isInteger(x);
  const stort = Math.abs(x) >= 1000;
  const min = decimaler ?? (stort || heltal ? 0 : 2);
  const max = decimaler ?? (stort || heltal ? 0 : 3);
  return new Intl.NumberFormat('sv-SE', { minimumFractionDigits: min, maximumFractionDigits: max }).format(x).replace('-', '−');
}

export function kursText(k: Kurs): string {
  return `${tal(k.kurs)}\u00a0${VALUTA[k.valuta] ?? k.valuta}`;
}

export function nivaText(n: Niva): string {
  return `${tal(n.data.niva)}\u00a0${VALUTA[n.data.valuta.toUpperCase()] ?? n.data.valuta}`;
}

/** 0,0123 → "+1,2 %", med riktigt minustecken; noll utan tecken. */
export function procent(x: number | null | undefined, decimaler = 1, tecken = true): string {
  if (x === null || x === undefined || !Number.isFinite(x)) return '–';
  const v = Math.round(x * 100 * 10 ** decimaler) / 10 ** decimaler;
  const s = new Intl.NumberFormat('sv-SE', { minimumFractionDigits: decimaler, maximumFractionDigits: decimaler }).format(Math.abs(v));
  return `${v > 0 ? (tecken ? '+' : '') : v < 0 ? '−' : ''}${s}\u00a0%`;
}

/** 0,0123 → "+1,2 pe" (procentenheter). */
export function pe(x: number | null | undefined, decimaler = 1): string {
  return procent(x, decimaler).replace('\u00a0%', '\u00a0pe');
}

/** CSS-klass för ett tal: pos, neg eller ingen. */
export function teckenKlass(x: number | null | undefined): string | undefined {
  if (x === null || x === undefined || Math.abs(x) < 0.0005) return undefined;
  return x > 0 ? 'pos' : 'neg';
}
