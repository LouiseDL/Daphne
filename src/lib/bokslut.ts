// Förvaltarbokslutet: varje kvartal per portfölj – var resultatet kom ifrån och vad besluten gav.
//
// Portföljen (när vikterna finns): vikterna vid kvartalets slut – sparade i bokslut/ÅÅÅÅ-Qn.yaml när kvartalet är slut,
// för det pågående kvartalet portföljfilen – räknade om till kvartalets start med kurserna (som sidan Innehav gör).
//   val av bolag  det likaviktade snittet av innehaven mot index – valde jag bolag som slog index?
//   storlek       det viktade minus det likaviktade – var de stora innehaven de bästa?
//   mot index     summan: portföljen viktad mot index (en uppskattning – affärer under kvartalet syns inte i vikterna).
// Affärerna: kvartalets affärer i Beslutsloggen (som sidan Skicklighet mäter dem), mot index från affärens dag till
// kvartalets slut och hittills – per sort, per övertygelse och risk/reward när affären gjordes och per Varför nu;
// försäljningarna mot de behållna innehaven. Inga sannolikheter. Allt räknas vid bygget.
import { getCollection, type CollectionEntry } from 'astro:content';
import { data, dagStart, idag, plusDagar } from './data';
import { kursfiler, iKronor, indexUtveckling, harIndexSerie, type Kursfil } from './kurser';
import { skicklighet, statistik, utfall, KATEGORI, type Affar, type Kategori, type Statistik } from './skicklighet';
import { konstruktion, konfig, type Korg } from './konstruktion';
import { lardomar, type Lardom } from './lardomar';

export type Kvartal = {
  id: string;
  ar: number;
  q: number;
  start: Date;
  slut: Date;
  pagaende: boolean;
  namn: string;
  href: string;
};

const MAN = ['jan', 'feb', 'mars', 'apr', 'maj', 'juni', 'juli', 'aug', 'sep', 'okt', 'nov', 'dec'];

export function kvartal(ar: number, q: number, nu: Date = idag()): Kvartal {
  const start = new Date(Date.UTC(ar, (q - 1) * 3, 1));
  const slut = new Date(Date.UTC(ar, q * 3, 0));
  return { id: `${ar}-Q${q}`, ar, q, start, slut, pagaende: nu <= slut, namn: `Q${q} ${ar}`, href: `/bokslut/${ar}-q${q}/` };
}
export function kvartalFor(d: Date): Kvartal {
  return kvartal(d.getUTCFullYear(), Math.floor(d.getUTCMonth() / 3) + 1);
}
const fore = (k: Kvartal) => (k.q === 1 ? kvartal(k.ar - 1, 4) : kvartal(k.ar, k.q - 1));

export type InnehavRad = { id: string; namn: string; andel: number; avk: number; mot: number | null; bidrag: number | null; korg: Korg | null };
export type KorgRad = { korg: Korg | null; namn: string; antal: number; andel: number; avk: number; mot: number | null; bidrag: number | null };

export type Niva = {
  /** Var vikterna kommer ifrån. */
  kalla: 'bokslut' | 'portfoljfil';
  per: Date | null;
  kallaText: string;
  fran: Date;
  till: Date;
  /** Procent: portföljen viktad och likaviktad, och index. Procentenheter: mot index, val och storlek. */
  avk: number;
  likaviktat: number;
  index: number | null;
  mot: number | null;
  val: number | null;
  storlek: number;
  antal: number;
  /** Andel av vikten som har kurs i båda ändarna. */
  tackning: number;
  korgar: KorgRad[];
  basta: InnehavRad[];
  samsta: InnehavRad[];
  /** När index saknas i den senaste kursfilen räknas kvartalet till den sista dagen med index. */
  indexSlut: boolean;
};

export type Grupp = { namn: string; n: number; slut: Statistik; nu: Statistik };

export type PortfoljBokslut = {
  id: string;
  namn: string;
  indexNamn: string;
  kvartal: Kvartal;
  /** Kvartalets första dag för portföljen: kvartalets start, eller dagen jag började (start i portföljfilen). */
  fran: Date;
  avslutad: boolean;
  niva: Niva | null;
  /** Varför portföljnivån saknas. */
  utanNiva: string | null;
  affarer: (Affar & { tillSlut: number | null })[];
  /** Mot index till kvartalets slut (plus = rätt) och hittills. */
  slut: Statistik;
  nu: Statistik;
  perKategori: Grupp[];
  perOvertygelse: Grupp[];
  perRiskReward: Grupp[];
  perVarfor: Grupp[];
  forsaljningar: { n: number; sald: number | null; behallna: number | null; nytta: number | null };
  /** Övertygelse 4–5 mot 1–3 hittills: skillnaden i snitt (procentenheter), och antalen. */
  overtygelseLonar: { hog: number; lag: number; skillnad: number | null };
  lardomar: Lardom[];
};

export type Bokslut = {
  kvartal: Kvartal[];
  per: Map<string, PortfoljBokslut[]>;
  portfoljer: { id: string; namn: string; indexNamn: string; avslutad: boolean }[];
};

let cache: Promise<Bokslut> | null = null;
export function bokslut(): Promise<Bokslut> {
  if (!cache) cache = bygg();
  return cache;
}

function filTill(filer: Kursfil[], dag: Date, krav: (f: Kursfil) => boolean): Kursfil | null {
  for (let i = filer.length - 1; i >= 0; i--) if (filer[i].data.datum <= dag && krav(filer[i])) return filer[i];
  return null;
}
const medel = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);

async function bygg(): Promise<Bokslut> {
  const d = await data();
  const filer = await kursfiler();
  const S = await skicklighet();
  const K = await konstruktion();
  const kf = await konfig();
  const alla = await lardomar();
  const snapshots = await getCollection('bokslut');
  const nu = idag();
  const korgNamn = (k: Korg | null) => (k ? (K.namn.korgar.get(k) ?? k) : 'Utan korg');
  const korgFor = (portfolj: string, id: string): Korg | null =>
    K.portfoljer.find((p) => p.portfolj.id === portfolj)?.rader.find((r) => r.id === id)?.korg ?? kf.utkast[id]?.korg ?? null;
  const namnFor = new Map(d.innehav.map((i) => [i.data.bolag_id, i.data.bolag]));

  const per = new Map<string, PortfoljBokslut[]>();
  const allaKvartal = new Map<string, Kvartal>();
  const portfoljer: Bokslut['portfoljer'] = [];

  for (const p of d.portfoljer) {
    const ix = p.data.index ?? '';
    const avslutad = p.data.avslutad ? dagStart(p.data.avslutad) : null;
    const start = p.data.start ? dagStart(p.data.start) : null;
    const affarer = S.affarer.filter((a) => a.portfolj === p.id);
    // Kvartalen: de med affärer, de med sparade vikter, och det pågående för en portfölj som inte är avslutad.
    const ids = new Set<string>();
    for (const a of affarer) ids.add(kvartalFor(a.datum).id);
    for (const s of snapshots) if (s.data.portfoljer[p.id]) ids.add(s.data.kvartal);
    if (!avslutad && d.innehav.some((i) => i.data.portfolj === p.id && !i.data.salt && (i.data.vikt ?? 0) > 0)) ids.add(kvartalFor(nu).id);
    const lista = [...ids]
      .map((id) => kvartal(Number(id.slice(0, 4)), Number(id.slice(-1)), nu))
      .filter((k) => (!start || k.slut >= start) && (!avslutad || k.start <= avslutad))
      .sort((a, b) => b.start.getTime() - a.start.getTime());
    if (!lista.length) continue;
    portfoljer.push({ id: p.id, namn: p.data.namn, indexNamn: ix, avslutad: Boolean(avslutad) });

    const ut: PortfoljBokslut[] = [];
    for (const k of lista) {
      allaKvartal.set(k.id, k);
      const fran = start && start > k.start ? start : k.start;
      const slutDag = avslutad && avslutad < k.slut ? avslutad : k.slut;
      const medIndex = (f: Kursfil) => !ix || harIndexSerie(f, ix);

      // ---------- Portföljen ----------
      let niva: Niva | null = null;
      let utanNiva: string | null = null;
      const snap = snapshots.find((s) => s.data.kvartal === k.id)?.data.portfoljer[p.id];
      let vikter: { id: string; vikt: number }[] = [];
      let vPer: Date | null = null;
      let kalla: Niva['kalla'] = 'portfoljfil';
      let kallaText = '';
      if (snap) {
        vikter = Object.entries(snap.vikter)
          .filter((e): e is [string, number] => typeof e[1] === 'number' && e[1] > 0)
          .map(([id, vikt]) => ({ id, vikt }));
        vPer = snap.per ? dagStart(snap.per) : null;
        kalla = 'bokslut';
        kallaText = snap.kalla ?? `Vikterna sparade när kvartalet var slut (bokslut/${k.id}.yaml).`;
      } else if (k.pagaende && !avslutad) {
        vikter = d.innehav
          .filter((i) => i.data.portfolj === p.id && !i.data.salt && (i.data.vikt ?? 0) > 0)
          .map((i) => ({ id: i.data.bolag_id, vikt: i.data.vikt! }));
        vPer = p.data.per ? dagStart(p.data.per) : null;
        kallaText = `Vikterna i portföljfilen${vPer ? ` per ${vPer.getUTCDate()} ${MAN[vPer.getUTCMonth()]}` : ''}, räknade bakåt med kurserna – kvartalet pågår.`;
      } else utanNiva = avslutad ? 'Portföljen är avslutad och har inga innehav inlagda – bara affärerna mäts.' : 'Vikterna vid kvartalets slut sparades inte – bara affärerna mäts.';

      if (vikter.length) {
        const forsta = filTill(filer, plusDagar(fran, -1), medIndex) ?? filTill(filer, plusDagar(fran, -1), () => true);
        const sistaMedIndex = filTill(filer, slutDag, medIndex);
        const sista = filTill(filer, slutDag, () => true);
        // Index saknas i den senaste filen (MSCI ACWI fylls i av morgonbriefen): räkna till sista dagen med index.
        const till = sistaMedIndex && forsta && sistaMedIndex.data.datum > forsta.data.datum ? sistaMedIndex : sista;
        const bas = vPer ? filTill(filer, vPer, () => true) : till;
        if (!forsta || !till || forsta === till) utanNiva = 'Kurser saknas för kvartalet.';
        else {
          type R = { id: string; w0: number; r: number };
          const rader: R[] = [];
          let tackt = 0;
          const total = vikter.reduce((s, v) => s + v.vikt, 0);
          for (const v of vikter) {
            const a = iKronor(forsta, v.id);
            const b = iKronor(till, v.id);
            if (!a || !b) continue;
            const r = b / a - 1;
            const kb = bas ? iKronor(bas, v.id) : null;
            const w0 = kb ? (v.vikt * a) / kb : v.vikt / (1 + r);
            rader.push({ id: v.id, w0, r });
            tackt += v.vikt;
          }
          const sum0 = rader.reduce((s, x) => s + x.w0, 0);
          if (rader.length < 3 || !sum0) utanNiva = 'För få innehav med kurser i kvartalet.';
          else {
            const avk = rader.reduce((s, x) => s + x.w0 * x.r, 0) / sum0;
            const lika = rader.reduce((s, x) => s + x.r, 0) / rader.length;
            const index = ix && harIndexSerie(forsta, ix) && harIndexSerie(till, ix) ? indexUtveckling(ix, forsta, till) : null;
            const grupper = new Map<string, R[]>();
            for (const x of rader) {
              const kg = korgFor(p.id, x.id) ?? '';
              grupper.set(kg, [...(grupper.get(kg) ?? []), x]);
            }
            const korgar: KorgRad[] = [...grupper.entries()]
              .map(([kg, xs]) => {
                const s0 = xs.reduce((s, x) => s + x.w0, 0);
                const a = xs.reduce((s, x) => s + x.w0 * x.r, 0) / s0;
                return {
                  korg: (kg || null) as Korg | null,
                  namn: korgNamn((kg || null) as Korg | null),
                  antal: xs.length,
                  andel: (s0 / sum0) * 100,
                  avk: a * 100,
                  mot: index === null ? null : (a - index) * 100,
                  bidrag: index === null ? null : (xs.reduce((s, x) => s + x.w0 * (x.r - index), 0) / sum0) * 100,
                };
              })
              .sort((a, b) => b.andel - a.andel);
            const innehav: InnehavRad[] = rader.map((x) => ({
              id: x.id,
              namn: namnFor.get(x.id) ?? x.id,
              andel: (x.w0 / sum0) * 100,
              avk: x.r * 100,
              mot: index === null ? null : (x.r - index) * 100,
              bidrag: ((x.w0 * (x.r - (index ?? lika))) / sum0) * 100,
              korg: korgFor(p.id, x.id),
            }));
            const ordnade = [...innehav].sort((a, b) => b.bidrag! - a.bidrag!);
            niva = {
              kalla,
              per: vPer,
              kallaText,
              fran: forsta.data.datum,
              till: till.data.datum,
              avk: avk * 100,
              likaviktat: lika * 100,
              index: index === null ? null : index * 100,
              mot: index === null ? null : (avk - index) * 100,
              val: index === null ? null : (lika - index) * 100,
              storlek: (avk - lika) * 100,
              antal: rader.length,
              tackning: total ? tackt / total : 0,
              korgar,
              basta: ordnade.slice(0, 3).filter((x) => x.bidrag! > 0),
              samsta: ordnade.slice(-3).reverse().filter((x) => x.bidrag! < 0),
              indexSlut: Boolean(sista && till !== sista && till === sistaMedIndex),
            };
          }
        }
      }

      // ---------- Affärerna ----------
      const iKvartalet = affarer.filter((a) => a.datum >= fran && a.datum <= slutDag);
      const kvartalsSlut = (a: Affar): number | null => {
        const startFil = filTill(filer, a.datum, (f) => iKronor(f, a.bolagId) != null);
        const slutFil = filTill(filer, slutDag, (f) => iKronor(f, a.bolagId) != null && medIndex(f));
        if (!startFil || !slutFil || slutFil.data.datum <= startFil.data.datum || !ix || !harIndexSerie(startFil, ix)) return null;
        const r = iKronor(slutFil, a.bolagId)! / iKronor(startFil, a.bolagId)! - 1;
        const i = indexUtveckling(ix, startFil, slutFil);
        if (i === null) return null;
        const rel = (r - i) * 100;
        return a.typ === 'kop' ? rel : -rel;
      };
      const medSlut = iKvartalet.map((a) => ({ ...a, tillSlut: kvartalsSlut(a) }));
      const grupp = (namn: string, xs: typeof medSlut): Grupp => ({
        namn,
        n: xs.length,
        slut: statistik(xs.map((a) => a.tillSlut)),
        nu: statistik(xs.map((a) => utfall(a, 'nu'))),
      });
      const perKategori = (Object.keys(KATEGORI) as Kategori[])
        .map((kat) => grupp(KATEGORI[kat], medSlut.filter((a) => a.kategori === kat)))
        .filter((g) => g.n);
      const perOvertygelse = [5, 4, 3, 2, 1, null]
        .map((n) => grupp(n === null ? 'Ingen angiven' : String(n), medSlut.filter((a) => a.overtygelse === n)))
        .filter((g) => g.n);
      const perRiskReward = [5, 4, 3, 2, 1]
        .map((n) => grupp(String(n), medSlut.filter((a) => a.riskReward === n)))
        .filter((g) => g.n);
      const VARFOR_NAMN: Record<string, string> = { bolaget: 'Bolaget', priset: 'Priset', analysen: 'Analysen eller planen', portfoljen: 'Portföljen', byte: 'Byte' };
      const perVarfor = Object.entries(VARFOR_NAMN)
        .map(([v, n]) => grupp(n, medSlut.filter((a) => a.varfor === v)))
        .filter((g) => g.n);
      const salj = medSlut.filter((a) => a.typ === 'salj' && a.efter.nu !== null && a.alternativ.nu !== null);
      const sald = medel(salj.map((a) => a.efter.nu!));
      const behallna = medel(salj.map((a) => a.alternativ.nu!));
      const hog = medSlut.filter((a) => (a.overtygelse ?? 0) >= 4).map((a) => utfall(a, 'nu')).filter((x): x is number => x !== null);
      const lag = medSlut.filter((a) => a.overtygelse !== null && a.overtygelse <= 3).map((a) => utfall(a, 'nu')).filter((x): x is number => x !== null);
      ut.push({
        id: p.id,
        namn: p.data.namn,
        indexNamn: ix,
        kvartal: k,
        fran,
        avslutad: Boolean(avslutad),
        niva,
        utanNiva: niva ? null : utanNiva,
        affarer: medSlut.sort((a, b) => a.datum.getTime() - b.datum.getTime()),
        slut: statistik(medSlut.map((a) => a.tillSlut)),
        nu: statistik(medSlut.map((a) => utfall(a, 'nu'))),
        perKategori,
        perOvertygelse,
        perRiskReward,
        perVarfor,
        forsaljningar: { n: salj.length, sald, behallna, nytta: sald !== null && behallna !== null ? behallna - sald : null },
        overtygelseLonar: { hog: hog.length, lag: lag.length, skillnad: hog.length && lag.length ? medel(hog)! - medel(lag)! : null },
        lardomar: alla.filter((l) => l.datum >= fran && l.datum <= k.slut && (!l.portfolj || l.portfolj === p.id)),
      });
    }
    per.set(p.id, ut);
  }
  return {
    kvartal: [...allaKvartal.values()].sort((a, b) => b.start.getTime() - a.start.getTime()),
    per,
    portfoljer,
  };
}

/** Kvartalet före (för jämförelsen), om portföljen har ett bokslut för det. */
export function foregaende(lista: PortfoljBokslut[], k: Kvartal): PortfoljBokslut | null {
  const f = fore(k);
  return lista.find((x) => x.kvartal.id === f.id) ?? null;
}
