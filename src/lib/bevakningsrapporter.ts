// Bevakningslistans rapporter på sidan Rapporter (och den senaste på bolagssidan): bolagen på bevakningslistan
// (src/lib/bevakningslista.ts) med rapportdagen ur Börsdatas rapportkalender och kursreaktionen – ingen konsensus, det är
// nivån Följ (kursen, rapportdagen och kursreaktionen). Rapporten och presentationen hämtas sedan 7 november 2026 som för
// innehaven (scripts/rapporter_hamta.py, samma rapportdagar); en hämtad rapport står i tabellen som en vanlig rad med
// dokumenten och knappen Läst, och bevakningsraden ger den bara kursreaktionen (src/pages/rapportlasning/index.astro). Kursjobbet sparar dagarna och
// stängningarna kring dem i bevakning/data/bevakningsrapporter.yaml; nästa rapport står också i
// bevakning/data/bevakningslista.yaml och tas därifrån när den saknas i filen (innan jobbet sparat den).
//
// Kursreaktionen: klockslaget för rapporterna saknas, så fönstret väljs efter börsen – i Norden och London kommer
// rapporterna före stängning (rapportdagen mot stängningen före), i Tokyo, Hongkong och Seoul efter stängning (dagen
// efter mot rapportdagen) och annars två handelsdagar (stängningen före rapportdagen till stängningen dagen efter), så
// att reaktionen kommer med vilken tid rapporten än kom. Svenska bolag jämförs med OMXSPI ur kurser/.
import { getCollection } from 'astro:content';
import { bevakningslista, ROLL, ROLL_TILL, type Bevakad } from './bevakningslista';
import { kursfiler, indexUtveckling } from './kurser';
import { data, dagStart, idag, iso, kort, url } from './data';
import { kortnamn } from './rapportutfall';

export type Fonster = 'dag' | 'dagen-efter' | 'tva-dagar';

export type BevKurs = {
  /** Stängningen som rörelsen räknas från och den den räknas till. */
  fran: Date;
  till: Date;
  /** Rörelsen i procent i bolagets valuta. */
  bolag: number;
  index: number | null;
  indexNamn: string | null;
  fonster: Fonster;
};

export type BevRad = {
  /** bev-<dag>-<bolag> */
  id: string;
  bolag: string;
  namn: string;
  kortnamn: string;
  bolagHref: string;
  /** "Q3 2026" – Börsdatas rapporttyp med årtalet. */
  period: string;
  datum: Date;
  /** Rollen och vad den pekar på: "peer till Hoist och Intrum", "indextung i OMXSPI". */
  koppling: string;
  noga: boolean;
  /** Indextung (rollen index): indexen bolaget pekar på – "MSCI ACWI". De står i tabellen Rapporter som innehaven (de
   *  närmaste två veckorna och olästa tills de bockats av) och i Rapportkalendern; null för de andra rollerna. */
  indextung: string | null;
  /** Rapportdagen är i dag eller senare. */
  kommande: boolean;
  kurs: BevKurs | null;
  /** Varför kursreaktionen saknas för en rapport vars dag kommit. */
  kursSaknas: string | null;
};

const runda = (x: number, d = 2) => Math.round(x * 10 ** d) / 10 ** d;

/** Börserna där rapporterna kommer före stängning (rapportdagen) och efter stängning (dagen efter) – på tickerns ändelse. */
const FORE_STANGNING = /\.(ST|CO|HE|OL|IC|L)$/i;
const EFTER_STANGNING = /\.(T|HK|KS|KQ)$/i;

export function fonster(ticker: string | null): Fonster {
  if (ticker && FORE_STANGNING.test(ticker)) return 'dag';
  if (ticker && EFTER_STANGNING.test(ticker)) return 'dagen-efter';
  return 'tva-dagar';
}

/** Fönstret i ord: "rapportdagen 23 okt mot stängningen 22 okt". */
export function fonsterText(k: BevKurs): string {
  if (k.fonster === 'dag') return `rapportdagen ${kort(k.till)} mot stängningen ${kort(k.fran)}`;
  if (k.fonster === 'dagen-efter') return `${kort(k.till)} mot stängningen rapportdagen ${kort(k.fran)} – rapporterna kommer efter stängning där`;
  return `från stängningen ${kort(k.fran)} till stängningen ${kort(k.till)} – två handelsdagar, eftersom klockslaget för rapporten saknas`;
}

const lista = (x: string[]) => (x.length <= 1 ? (x[0] ?? '') : `${x.slice(0, -1).join(', ')} och ${x.at(-1)}`);

let cache: BevRad[] | null = null;

/** Rapporterna för bolagen på bevakningslistan nu – passerade, dagens och kommande – senaste först. */
export async function bevakningsrader(): Promise<BevRad[]> {
  if (cache) return cache;
  const d = await data();
  const bl = await bevakningslista();
  const paListan = new Map(bl.lista.map((b) => [b.id, b]));
  const fil = (await getCollection('bevakningsrapporter'))[0]?.data.rapporter ?? [];
  const filer = await kursfiler();
  const filPa = new Map(filer.map((f) => [iso(f.data.datum), f]));
  const nu = idag();
  const innehavNamn = (x: string) => {
    const i = d.innehav.find((y) => y.data.bolag_id === x);
    return i ? kortnamn(i.data.bolag, i.data.alias ?? []) : null;
  };
  const malNamn = (x: string) => innehavNamn(x) ?? bl.index.find((y) => y.id === x)?.namn ?? d.teser.find((y) => y.id === x)?.data.bolag ?? x;
  const koppling = (b: Bevakad) => (b.till.length ? `${ROLL_TILL[b.roll]} ${lista(b.till.map(malNamn))}` : ROLL[b.roll].toLowerCase());

  const reaktion = (b: Bevakad, r: (typeof fil)[number] | null): { kurs: BevKurs | null; saknas: string | null } => {
    const f = fonster(b.ticker);
    const [a, z] = f === 'dag' ? [r?.fore, r?.dag] : f === 'dagen-efter' ? [r?.dag, r?.efter] : [r?.fore, r?.efter];
    if (!a || !z || !(a[1] > 0)) {
      const vad = f === 'dag' ? 'rapportdagen' : 'handelsdagen efter rapporten';
      return { kurs: null, saknas: r ? `Kursen räknas när ${vad} stängt och kursjobbet hämtat stängningen.` : 'Kurserna kring rapporten saknas – kursjobbet sparar dem från och med 4 november 2026.' };
    }
    const fran = dagStart(new Date(`${a[0]}T12:00:00Z`));
    const till = dagStart(new Date(`${z[0]}T12:00:00Z`));
    // Svenska bolag mot OMXSPI, med samma stängningsdagar ur kurser/.
    const ff = b.ticker && /\.ST$/i.test(b.ticker) ? filPa.get(a[0]) : undefined;
    const ft = ff ? filPa.get(z[0]) : undefined;
    const idx = ff && ft ? indexUtveckling('OMXSPI', ff, ft) : null;
    return {
      kurs: { fran, till, bolag: runda((z[1] / a[1] - 1) * 100), index: idx == null ? null : runda(idx * 100), indexNamn: idx == null ? null : 'OMXSPI', fonster: f },
      saknas: null,
    };
  };

  const rader: BevRad[] = [];
  const sett = new Set<string>();
  const lagg = (b: Bevakad, datum: Date, period: string, r: (typeof fil)[number] | null) => {
    const dag = dagStart(datum);
    const nyckel = `${b.id}|${iso(dag)}`;
    if (sett.has(nyckel)) return;
    sett.add(nyckel);
    const kommande = dag.getTime() >= nu.getTime();
    const { kurs, saknas } = kommande && !r?.dag ? { kurs: null, saknas: null } : reaktion(b, r);
    rader.push({
      id: `bev-${iso(dag)}-${b.id}`,
      bolag: b.id,
      namn: b.namn,
      kortnamn: kortnamn(b.namn),
      bolagHref: url.bolag(b.id),
      period,
      datum: dag,
      koppling: koppling(b),
      noga: b.niva === 'noga',
      indextung: b.roll === 'index' ? lista(b.till.map(malNamn)) || 'index' : null,
      kommande,
      kurs,
      kursSaknas: kurs ? null : saknas,
    });
  };
  for (const r of fil) {
    const b = paListan.get(r.bolag);
    if (b) lagg(b, r.datum, r.rapport, r);
  }
  // Nästa rapport ur kursjobbets siffror – innan jobbet sparat den i filen.
  for (const b of bl.lista) {
    const t = b.tal?.rapport;
    if (!t) continue;
    const dag = dagStart(new Date(`${t}T12:00:00Z`));
    if (dag.getTime() >= nu.getTime()) lagg(b, dag, b.tal?.rapport_typ ?? 'Rapport', null);
  }
  cache = rader.sort((a, b) => b.datum.getTime() - a.datum.getTime() || a.namn.localeCompare(b.namn, 'sv'));
  return cache;
}

/** De indextunga bolagens rapporter (rollen index) – för tabellen Rapporter och Rapportkalendern. */
export async function indextungaRader(): Promise<BevRad[]> {
  return (await bevakningsrader()).filter((r) => r.indextung);
}

/** Den senaste rapporten vars dag kommit, för ett bolag på bevakningslistan (bolagssidan). */
export async function senasteBevRapport(bolag: string): Promise<BevRad | null> {
  return (await bevakningsrader()).find((r) => r.bolag === bolag && !r.kommande) ?? null;
}
