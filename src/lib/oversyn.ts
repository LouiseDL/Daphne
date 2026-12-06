// Översyn av tes och målkurs per innehav – och påminnelserna om att göra den.
//
// En översyn är ett inlägg i dagboken (typ oversyn): bolaget, varför, tesens läge, målkursen och en kommentar.
// Målkursen sätts i en översyn, i ett beslut eller i en komplettering av en affär (frivilligt), i en bedömning eller en
// DCF – eller direkt med rutan Sätt målkurs (typ malkurs, src/components/MalkursKnapp.astro) på bolagssidan, Innehav,
// Att göra och Möjligheter – eller på en affär i Beslutsloggen som lämnats i chatten ("affär: …"). En målkurs satt
// direkt är ingen översyn: den rör inte tesens läge och tar inte bort påminnelserna, utom den om nådd målkurs, som
// räknas från den nya målkursen.
// Den gäller tills en senare (efter dagen den gäller, sedan när den skrevs) sätter en ny. Påminnelserna räknas
// vid bygget för varje innehav som inte är sålt, i portföljerna i bevakning/regler.yaml:
//   rapport      en rapportdag har passerat (bevakning/rapporter.yaml eller rapporter i en morgonbrief)
//   handelse     morgonbriefen har satt en flagga av slaget i reglerna (som standard 🔴) på bolaget
//   kurs         kursen har rört sig mer än gränsen sedan översynen, eller mycket på en dag
//   malkurs      kursen har nått målkursen – uppåt när den låg under, nedåt när den låg över – sedan den
//                sattes eller sedan senaste översynen
//   regelbunden  det har gått för lång tid sedan översynen
//   signal       en agent har lagt en signal om bolaget (bevakning/signaler/)
//                – en påminnelse per agent: flera signaler från samma agent om bolaget visas som en, med antalet
// En påminnelse försvinner när en översyn av bolaget skrivits samma dag eller senare. Utan någon översyn
// räknas bara det som hänt den senaste tiden (dagar_bakat i reglerna).
import { getCollection, type CollectionEntry } from 'astro:content';
import { data, idag, dagStart, plusDagar, dagarMellan, kort, kortAr, url, MALKURS_METOD, type DagbokPost, type Innehav, type Tes } from './data';
import { kursfiler, lokal, kronorPer, procent, kursText, senasteKurs, type Kurs, type Kursfil } from './kurser';
import { arKapitalmarknadsdag } from './kalenderrad';

export type Anledning = 'rapport' | 'handelse' | 'kurs' | 'malkurs' | 'regelbunden' | 'signal';

/** Ordningen påminnelserna visas i: det mest brådskande först. */
const ORDNING: Anledning[] = ['malkurs', 'signal', 'handelse', 'rapport', 'kurs', 'regelbunden'];

export type Paminnelse = {
  typ: Anledning;
  /** Dagen det hände. */
  datum: Date;
  rubrik: string;
  /** Mer text (flaggans eller signalens), i Markdown. */
  text?: string;
  href?: string;
  /** Signalens id, för att förifylla översynen. */
  signal?: string;
  viktig?: boolean;
};

/** En målkurs och varifrån den kommer. */
export type Malkurs = {
  kurs: number;
  valuta: string;
  /** Bolagets id. */
  bolag: string;
  /** Dagen den gäller från: översynens dag eller affärens. */
  datum: Date;
  /** När den skrevs – avgör ordningen samma dag. */
  skriven: Date;
  /** En översyn, ett beslut, en komplettering, en bedömning, en DCF eller en målkurs satt direkt i dagboken, eller en
   *  affär i Beslutsloggen (lämnad i chatten). */
  kalla: 'oversyn' | 'beslut' | 'komplettering' | 'bedomning' | 'dcf' | 'malkurs' | 'logg';
  /** Dagboksinläggets id, eller postens i Beslutsloggen. */
  id: string;
  href: string;
  /** Dagboksinlägget, när målkursen står där. */
  post: DagbokPost | null;
  /** En målkurs satt direkt: hur den satts (multipel, konsensus, delar, omdome) och spannet – det låga och det höga
   *  fallet i målkursens valuta. Null annars. */
  metod: string | null;
  lag: number | null;
  hog: number | null;
};
/** Ordet för var målkursen sattes: "översyn" eller "affär". */
export const MALKURS_KALLA: Record<Malkurs['kalla'], string> = { oversyn: 'översyn', beslut: 'affär', komplettering: 'affär', bedomning: 'bedömning', dcf: 'DCF', malkurs: 'satt direkt', logg: 'affär' };
/** Var och hur målkursen sattes, i en parentes: "översyn", "affär" – för en målkurs satt direkt hur den satts
 *  ("multipel") eller "satt direkt". */
export function malkursKalla(m: Pick<Malkurs, 'kalla' | 'metod'>): string {
  return m.kalla === 'malkurs' && m.metod ? (MALKURS_METOD[m.metod] ?? m.metod).toLowerCase() : MALKURS_KALLA[m.kalla];
}

export type Lage = {
  id: string;
  namn: string;
  /** Innehaven i portföljerna (ett per portfölj). */
  innehav: Innehav[];
  /** Största vikten i någon portfölj, för ordningen. */
  vikt: number;
  tes?: Tes;
  /** Bolagets översyner, senaste först. */
  oversyner: DagbokPost[];
  senaste: DagbokPost | null;
  /** Dagen för senaste översynen. */
  sist: Date | null;
  dagarSedan: number | null;
  malkurs: Malkurs | null;
  /** Den senaste målkursen före den som gäller som var en annan (samma målkurs i flera affärer räknas en gång). */
  forraMalkurs: Malkurs | null;
  /** Tesens läge enligt den senaste översynen som angav det. */
  tesen: string | null;
  kurs: { kurs: Kurs; fil: Kursfil } | null;
  /** Målkursen i kursens valuta. */
  malIKursvaluta: number | null;
  /** Uppsidan till målkursen från senaste kursen (0,12 = +12 %); negativ när målkursen ligger under kursen (nedsida). */
  kvar: number | null;
  /** Var målkursen låg när den sattes (eller vid senaste översynen): över kursen (upp) eller under (ned). */
  riktning: 'upp' | 'ned' | null;
  /** Inom gränsen i reglerna från målkursen, utan att ha nått den. */
  nara: boolean;
  /** Kursen står på eller förbi målkursen i målkursens riktning. */
  nadd: boolean;
  /** Nästa rapport i rapportkalendern – inte en kapitalmarknadsdag, den står i nastaCmd. */
  nastaRapport: CollectionEntry<'rapporter'> | null;
  /** Nästa kapitalmarknadsdag (också investerar- och analytikerdag). */
  nastaCmd: CollectionEntry<'rapporter'> | null;
  paminnelser: Paminnelse[];
};

// ---------- Reglerna ----------

export type Regler = {
  portfoljer: string[];
  rapport: { dagar_bakat: number };
  handelse: { flaggor: string[]; dagar_bakat: number };
  kurs: { sedan_oversyn: number; jamfor_dagar: number; en_dag: number };
  malkurs: { nara: number };
  oversyn: { senast_dagar: number };
  /** Uppföljningen av stora utfall: gränsen mot index per horisont (procentenheter) och hur länge kön håller ett beslut. */
  stora_utfall: { grans: { '3m': number; '6m': number; '12m': number }; fonster_dagar: number };
  /** Rapporterna att läsa (Att göra): innehaven i de här portföljerna, rapporter publicerade från och med fran. */
  rapportlasning: { portfoljer: string[]; fran: Date; fran_portfolj: Record<string, Date> };
  /** Kön (src/lib/koer.ts): Dagens fem, minuterna per sak och kö, viktigheten, backloggen och standarduppföljningen. */
  kon: {
    dagens: number;
    per_ko: number;
    ihop_fran: number;
    minuter: Record<string, number>;
    vikt: Record<string, number>;
    bradskande: number;
    passerat: number;
    innehavsvikt: number;
    backlogg_dagar: Record<string, number>;
    uppfoljning_manader: number[];
  };
};

let reglerCache: Regler | null = null;

/** Gränserna i bevakning/regler.yaml, med standardvärden för det som saknas. */
export async function regler(): Promise<Regler> {
  if (reglerCache) return reglerCache;
  const r = (await getCollection('regler'))[0]?.data;
  const n = (v: unknown, standard: number) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : standard);
  reglerCache = {
    portfoljer: r?.portfoljer?.length ? r.portfoljer : ['fond1', 'fond2', 'fond3'],
    rapport: { dagar_bakat: n(r?.rapport?.dagar_bakat, 45) },
    handelse: { flaggor: r?.handelse?.flaggor?.length ? r.handelse.flaggor : ['atgard'], dagar_bakat: n(r?.handelse?.dagar_bakat, 30) },
    kurs: { sedan_oversyn: n(r?.kurs?.sedan_oversyn, 10), jamfor_dagar: n(r?.kurs?.jamfor_dagar, 30), en_dag: n(r?.kurs?.en_dag, 7) },
    malkurs: { nara: n(r?.malkurs?.nara, 5) },
    oversyn: { senast_dagar: n(r?.oversyn?.senast_dagar, 100) },
    stora_utfall: {
      grans: { '3m': n(r?.stora_utfall?.grans?.['3m'], 20), '6m': n(r?.stora_utfall?.grans?.['6m'], 30), '12m': n(r?.stora_utfall?.grans?.['12m'], 40) },
      fonster_dagar: n(r?.stora_utfall?.fonster_dagar, 60),
    },
    rapportlasning: {
      portfoljer: r?.rapportlasning?.portfoljer?.length ? r.rapportlasning.portfoljer : ['fond1', 'fond2', 'fond3'],
      fran: r?.rapportlasning?.fran ?? new Date('2026-10-01T00:00:00Z'),
      // En portfölj som lagts till senare räknar från sin egen dag (fran_portfolj: { globalfond: 2026-11-09 }).
      fran_portfolj: Object.fromEntries(
        Object.entries(r?.rapportlasning?.fran_portfolj ?? {}).map(([k, v]) => [k, v instanceof Date ? v : new Date(`${String(v)}T00:00:00Z`)]),
      ),
    },
    kon: {
      dagens: n(r?.kon?.dagens, 5),
      per_ko: n(r?.kon?.per_ko, 2),
      ihop_fran: n(r?.kon?.ihop_fran, 3),
      minuter: { ...(r?.kon?.minuter ?? {}) },
      vikt: { ...(r?.kon?.vikt ?? {}) },
      bradskande: typeof r?.kon?.bradskande === 'number' ? r.kon.bradskande : 60,
      passerat: typeof r?.kon?.passerat === 'number' ? r.kon.passerat : 20,
      innehavsvikt: typeof r?.kon?.innehavsvikt === 'number' ? r.kon.innehavsvikt : 1,
      backlogg_dagar: { ...(r?.kon?.backlogg_dagar ?? {}) },
      uppfoljning_manader: (r?.kon?.uppfoljning_manader ?? [6, 12]).filter((m: number) => m === 3 || m === 6 || m === 12),
    },
  };
  return reglerCache;
}

// ---------- Översynerna ----------

/** Senaste först: dagen översynen gäller, sedan när den skrevs. */
const nyastForst = (a: DagbokPost, b: DagbokPost) => b.data.datum.getTime() - a.data.datum.getTime() || b.data.skriven.getTime() - a.data.skriven.getTime();

/** Bolagets översyner, senaste först. */
export async function oversynerFor(bolagId: string): Promise<DagbokPost[]> {
  const { dagbok } = await data();
  return dagbok.filter((p) => p.data.typ === 'oversyn' && p.data.bolag.includes(bolagId)).sort(nyastForst);
}

/** Inläggen som kan sätta målkursen: översyner, beslut, kompletteringar av en affär, bedömningar (Möjlighetstavlan),
 *  DCF:er och målkurser satta direkt (rutan Sätt målkurs). */
const MALKURS_TYPER = new Set(['oversyn', 'beslut', 'komplettering', 'bedomning', 'dcf', 'malkurs']);
const harMalkurs = (p: DagbokPost) => MALKURS_TYPER.has(p.data.typ) && Boolean(p.data.malkurs && p.data.valuta) && p.data.bolag.length > 0;
const sammaMal = (a: Malkurs | null | undefined, b: Malkurs | null | undefined) => Boolean(a && b && a.kurs === b.kurs && a.valuta === b.valuta);
/** Senaste först: dagen målkursen gäller, sedan när den skrevs. */
const malkursOrdning = (a: Malkurs, b: Malkurs) => b.datum.getTime() - a.datum.getTime() || b.skriven.getTime() - a.skriven.getTime();

let malkursCache: Malkurs[] | null = null;

/** Alla målkurser – för ett bolag eller alla – senaste först. En affär i Beslutsloggen räknas bara när dess
 *  målkurs inte redan står i dagboken (beslutet eller en komplettering av samma affär). */
export async function allaMalkurser(bolagId?: string): Promise<Malkurs[]> {
  if (!malkursCache) {
    const { dagbok, beslut } = await data();
    const iDagboken = dagbok.filter(harMalkurs);
    const tackta = new Set(iDagboken.flatMap((p) => [p.id, p.data.avser_beslut ?? '']));
    malkursCache = [
      ...iDagboken.map((p) => ({
        kurs: p.data.malkurs!,
        valuta: p.data.valuta!.toUpperCase(),
        bolag: p.data.bolag[0],
        datum: p.data.datum,
        skriven: p.data.skriven,
        kalla: p.data.typ as Malkurs['kalla'],
        id: p.id,
        href: url.dagbok(p.id),
        post: p,
        metod: p.data.typ === 'malkurs' ? (p.data.metod ?? null) : null,
        lag: p.data.typ === 'malkurs' ? (p.data.malkurs_lag ?? null) : null,
        hog: p.data.typ === 'malkurs' ? (p.data.malkurs_hog ?? null) : null,
      })),
      ...beslut
        .filter((b) => b.data.malkurs && b.data.valuta && !tackta.has(b.id) && !(b.data.dagbok && tackta.has(b.data.dagbok)))
        .map((b) => ({
          kurs: b.data.malkurs!,
          valuta: b.data.valuta!.toUpperCase(),
          bolag: b.data.bolag_id,
          datum: b.data.datum,
          skriven: b.data.datum,
          kalla: 'logg' as const,
          id: b.id,
          href: url.beslut(b.id),
          post: null,
          metod: null,
          lag: null,
          hog: null,
        })),
    ].sort(malkursOrdning);
  }
  return bolagId ? malkursCache.filter((m) => m.bolag === bolagId) : malkursCache;
}

/** Målkursen som gällde före inlägget: den senaste tidigare för bolaget (dagen, sedan när den skrevs). */
export async function malkursFore(post: DagbokPost): Promise<Malkurs | null> {
  const bolag = post.data.bolag[0];
  if (!bolag) return null;
  const fore = (m: Malkurs) => m.datum < post.data.datum || (m.datum.getTime() === post.data.datum.getTime() && m.skriven < post.data.skriven);
  return (await allaMalkurser(bolag)).find((m) => m.id !== post.id && fore(m)) ?? null;
}

/** Målkursen i en annan valuta, med växelkurserna i kursfilen (GBX = pence). */
function iValuta(m: { kurs: number; valuta: string }, valuta: string, fil: Kursfil): number | null {
  const mv = m.valuta.toUpperCase();
  if (mv === valuta) return m.kurs;
  const a = kronorPer(fil, mv);
  const b = kronorPer(fil, valuta);
  return a == null || b == null ? null : (m.kurs * a) / b;
}

type Kurspunkt = { fil: Kursfil; dag: Date; k: Kurs };

function serie(filer: Kursfil[], id: string): Kurspunkt[] {
  return filer.flatMap((f) => {
    const k = lokal(f, id);
    return k ? [{ fil: f, dag: dagStart(f.data.datum), k }] : [];
  });
}

const FLAGGA: Record<string, string> = { atgard: '🔴 Överväg åtgärd', bevaka: '🟡 Bevaka', ljuspunkt: 'Ljuspunkt' };

// ---------- Läget per innehav ----------

let lagenCache: Lage[] | null = null;

/** Varje innehav som följs upp: målkurs, kurs, senaste översyn och påminnelser. Ordning: portföljfilernas. */
export async function oversynLagen(nu: Date = idag()): Promise<Lage[]> {
  if (lagenCache) return lagenCache;
  const d = await data();
  const r = await regler();
  const filer = await kursfiler();
  const rapporter = (await getCollection('rapporter')).sort((a, b) => a.data.datum.getTime() - b.data.datum.getTime());
  const signaler = (await getCollection('signaler')).sort((a, b) => b.data.datum.getTime() - a.data.datum.getTime());
  const agentNamn = new Map((await getCollection('agenter')).map((a) => [a.data.namn, a.data.titel.split(' – ')[0]]));
  const allaOversyner = d.dagbok.filter((p) => p.data.typ === 'oversyn').sort(nyastForst);
  const malkurser = await allaMalkurser();

  const perBolag = new Map<string, Innehav[]>();
  for (const i of d.innehav) {
    if (i.data.salt || !r.portfoljer.includes(i.data.portfolj)) continue;
    perBolag.set(i.data.bolag_id, [...(perBolag.get(i.data.bolag_id) ?? []), i]);
  }

  const ut: Lage[] = [];
  for (const [id, innehav] of perBolag) {
    const oversyner = allaOversyner.filter((p) => p.data.bolag.includes(id));
    const senaste = oversyner[0] ?? null;
    const sist = senaste ? dagStart(senaste.data.datum) : null;
    const medMalkurs = malkurser.filter((m) => m.bolag === id);
    const malkurs = medMalkurs[0] ?? null;
    const forraMalkurs = malkurs ? (medMalkurs.find((m) => !sammaMal(m, malkurs)) ?? null) : null;
    const s = serie(filer, id);
    const senastKurs = s.at(-1) ?? null;
    const malIKursvaluta = malkurs && senastKurs ? iValuta(malkurs, senastKurs.k.valuta, senastKurs.fil) : null;
    const kvar = malIKursvaluta != null && senastKurs ? malIKursvaluta / senastKurs.k.kurs - 1 : null;

    // Målkursen räknas från dagen den sattes – eller från senaste översynen när den är senare. Riktningen är var
    // målkursen låg mot kursen då; nådd är när kursen gått från den sidan till den andra (upp till eller över en
    // målkurs som låg över, ned till eller under en som låg under). Senaste gången räknas.
    let riktning: 'upp' | 'ned' | null = null;
    let korsning: Kurspunkt | null = null;
    if (malkurs && s.length) {
      const satt = dagStart(malkurs.datum);
      const fran = sist && sist > satt ? sist : satt;
      let i0 = -1;
      s.forEach((x, i) => {
        if (x.dag <= fran) i0 = i;
      });
      const start = s[Math.max(i0, 0)];
      const m0 = iValuta(malkurs, start.k.valuta, start.fil);
      riktning = m0 == null || start.k.kurs < m0 ? 'upp' : 'ned';
      let paStartsidan = true;
      for (const x of s.slice(Math.max(i0, 0) + 1)) {
        const m = iValuta(malkurs, x.k.valuta, x.fil);
        if (m == null) continue;
        const andraSidan = riktning === 'upp' ? x.k.kurs >= m : x.k.kurs <= m;
        if (andraSidan) {
          if (paStartsidan) korsning = x;
          paStartsidan = false;
        } else paStartsidan = true;
      }
    }
    const nadd = kvar !== null && (riktning === 'ned' ? kvar >= 0 : kvar <= 0);

    // Det som räknas: det som hänt efter senaste översynen – eller, utan översyn, den senaste tiden.
    const efter = (dag: Date, dagarBakat: number) => dag <= nu && (sist ? dag > sist : dag >= plusDagar(nu, -dagarBakat));
    const p: Paminnelse[] = [];

    // Rapporter: rapportkalendern och morgonbriefernas rapporter. Samma rapport kan stå med en dags
    // mellanrum (kalendern säger rapportdagen, briefen dagen efter en rapport efter börsens stängning).
    const dagar = [
      ...rapporter.filter((x) => x.data.bolag === id).map((x) => ({ dag: dagStart(x.data.datum), rapport: x.data.rapport, bekraftad: x.data.bekraftad, href: undefined as string | undefined })),
      ...d.dagar
        .filter((b) => b.data.datum && b.data.rapporter?.includes(id))
        .map((b) => ({ dag: dagStart(b.data.datum!), rapport: undefined as string | undefined, bekraftad: true, href: url.dag(b.id) })),
    ].sort((a, b) => a.dag.getTime() - b.dag.getTime());
    const kluster: (typeof dagar)[] = [];
    for (const x of dagar) {
      const k = kluster.at(-1);
      if (k && dagarMellan(k[0].dag, x.dag) <= 3) k.push(x);
      else kluster.push([x]);
    }
    const passerade = kluster.filter((k) => efter(k[0].dag, r.rapport.dagar_bakat));
    const rapport = passerade.at(-1);
    if (rapport) {
      const rad = rapport.find((x) => x.rapport);
      const brief = rapport.find((x) => x.href);
      const fler = passerade.length - 1;
      p.push({
        typ: 'rapport',
        datum: rapport[0].dag,
        rubrik:
          (rad?.rapport ? `${rad.rapport}, ${kort(rapport[0].dag)}` : `Enligt morgonbriefen ${kort(rapport[0].dag)}`) +
          (rad && !rad.bekraftad && !brief ? ' (datumet obekräftat)' : '') +
          (fler > 0 ? ` – och ${fler} ${fler === 1 ? 'rapport' : 'rapporter'} till sedan översynen` : ''),
        href: brief?.href,
      });
    }

    // Händelser: morgonbriefens flaggor på bolaget (d.dagar är nyast först).
    const flaggor = d.dagar.flatMap((b) =>
      b.data.datum && efter(dagStart(b.data.datum), r.handelse.dagar_bakat)
        ? (b.data.flaggor ?? []).filter((f) => r.handelse.flaggor.includes(f.typ) && f.bolag?.includes(id)).map((f) => ({ b, f }))
        : [],
    );
    if (flaggor.length) {
      const { b, f } = flaggor[0];
      p.push({
        typ: 'handelse',
        datum: dagStart(b.data.datum!),
        rubrik: `${FLAGGA[f.typ] ?? f.typ} – morgonbriefen ${kort(b.data.datum!)}${flaggor.length > 1 ? ` (och ${flaggor.length - 1} ${flaggor.length === 2 ? 'flagga' : 'flaggor'} till)` : ''}`,
        text: f.text,
        href: url.dag(b.id),
      });
    }

    // Kursen: rörelsen sedan översynen (utan översyn: den senaste månaden) och den största på en dag.
    if (senastKurs && s.length >= 2 && efter(senastKurs.dag, r.kurs.jamfor_dagar)) {
      const delar: string[] = [];
      let dag: Date | null = null;
      const grans = sist ?? plusDagar(senastKurs.dag, -r.kurs.jamfor_dagar);
      let ref: Kurspunkt | undefined;
      for (const x of s) if (x.dag <= grans) ref = x;
      ref ??= s[0];
      if (ref !== senastKurs && ref.k.valuta === senastKurs.k.valuta) {
        const rr = senastKurs.k.kurs / ref.k.kurs - 1;
        if (Math.abs(rr) * 100 >= r.kurs.sedan_oversyn) {
          delar.push(`Kursen ${procent(rr)} sedan ${sist && ref.dag <= sist ? `översynen ${kort(sist)}` : kort(ref.dag)}`);
          dag = senastKurs.dag;
        }
      }
      // Två kursfiler i rad räknas som en dag när högst fyra dagar skiljer (helger och helgdagar).
      let storst: { rr: number; dag: Date } | null = null;
      for (let i = 1; i < s.length; i++) {
        const [a, b] = [s[i - 1], s[i]];
        if (dagarMellan(a.dag, b.dag) > 4 || a.k.valuta !== b.k.valuta || !efter(b.dag, r.kurs.jamfor_dagar)) continue;
        const rr = b.k.kurs / a.k.kurs - 1;
        if (Math.abs(rr) * 100 >= r.kurs.en_dag && (!storst || Math.abs(rr) > Math.abs(storst.rr))) storst = { rr, dag: b.dag };
      }
      if (storst) {
        delar.push(`${delar.length ? '' : 'Kursen '}${procent(storst.rr)} på en dag (${kort(storst.dag)})`);
        dag ??= storst.dag;
      }
      if (delar.length && dag) p.push({ typ: 'kurs', datum: dag, rubrik: delar.join(' · ') });
    }

    // Målkursen nådd (räknat ovan): en påminnelse om att se över bolaget igen.
    if (malkurs && korsning && korsning.dag <= nu)
      p.push({
        typ: 'malkurs',
        datum: korsning.dag,
        rubrik: `Kursen ${kursText(korsning.k)} ${kort(korsning.dag)} mot målkursen ${kursText(malkurs)}${!nadd && senastKurs ? ` – nu ${kursText(senastKurs.k)}` : ''}`,
      });

    // Regelbundet: för lång tid sedan översynen.
    if (sist) {
      const n = dagarMellan(sist, nu);
      if (n >= r.oversyn.senast_dagar) p.push({ typ: 'regelbunden', datum: plusDagar(sist, r.oversyn.senast_dagar), rubrik: `${n} dagar sedan översynen ${kortAr(sist)}` });
    }

    // Agenternas signaler – en påminnelse per agent och bolag: samma agent om samma bolag är samma anledning (t.ex.
    // Djävulens advokats motargument till varje delförsäljning i en serie), så den viktiga eller annars senaste visas
    // och resten räknas. Signalerna själva ändras aldrig; de står kvar på /bevakning/ och under besluten.
    const perAgent = new Map<string, typeof signaler>();
    for (const x of signaler)
      if (x.data.bolag === id && efter(dagStart(x.data.datum), r.handelse.dagar_bakat)) perAgent.set(x.data.agent, [...(perAgent.get(x.data.agent) ?? []), x]);
    for (const [agent, grupp] of perAgent) {
      // signaler är nyast först; den viktiga går före.
      const x = grupp.find((y) => y.data.viktig) ?? grupp[0];
      const fler = grupp.length - 1;
      p.push({
        typ: 'signal',
        datum: dagStart(x.data.datum),
        rubrik: x.data.rubrik + (fler > 0 ? ` (och ${fler} till från ${agentNamn.get(agent) ?? agent})` : ''),
        text: x.data.text,
        href: `/bevakning/#${x.id}`,
        signal: x.id,
        viktig: grupp.some((y) => y.data.viktig),
      });
    }

    p.sort((a, b) => Number(Boolean(b.viktig)) - Number(Boolean(a.viktig)) || ORDNING.indexOf(a.typ) - ORDNING.indexOf(b.typ) || b.datum.getTime() - a.datum.getTime());

    ut.push({
      id,
      namn: innehav[0].data.bolag,
      innehav,
      vikt: Math.max(0, ...innehav.map((i) => i.data.vikt ?? 0)),
      tes: d.teser.find((t) => t.data.innehav_id === id),
      oversyner,
      senaste,
      sist,
      dagarSedan: sist ? dagarMellan(sist, nu) : null,
      malkurs,
      forraMalkurs,
      tesen: oversyner.find((x) => x.data.tesen)?.data.tesen ?? null,
      kurs: senastKurs ? { kurs: senastKurs.k, fil: senastKurs.fil } : null,
      malIKursvaluta,
      kvar,
      riktning,
      nara: kvar !== null && !nadd && Math.abs(kvar) * 100 <= r.malkurs.nara,
      nadd,
      nastaRapport: rapporter.find((x) => x.data.bolag === id && dagStart(x.data.datum) > nu && !arKapitalmarknadsdag(x.data.rapport)) ?? null,
      nastaCmd: rapporter.find((x) => x.data.bolag === id && dagStart(x.data.datum) > nu && arKapitalmarknadsdag(x.data.rapport)) ?? null,
      paminnelser: p,
    });
  }
  lagenCache = ut;
  return ut;
}

/** Läget för ett bolag (undefined när det inte är ett innehav som följs upp). */
export async function oversynLage(id: string): Promise<Lage | undefined> {
  return (await oversynLagen()).find((x) => x.id === id);
}

/** Målkursen för vilket bolag som helst – ett innehav som följs upp eller ett bolag utanför portföljerna (analyslistan,
 *  sålda) – med senaste kursen och uppsidan dit. För ett innehav samma tal som läget ovan. */
export async function malkursLaget(
  id: string,
): Promise<{ malkurs: Malkurs | null; kurs: { kurs: Kurs; fil: Kursfil } | null; malIKursvaluta: number | null; kvar: number | null }> {
  const l = await oversynLage(id);
  if (l) return { malkurs: l.malkurs, kurs: l.kurs, malIKursvaluta: l.malIKursvaluta, kvar: l.kvar };
  const malkurs = (await allaMalkurser(id))[0] ?? null;
  const sk = await senasteKurs(id);
  const mal = malkurs && sk ? iValuta(malkurs, sk.kurs.valuta, sk.fil) : null;
  return { malkurs, kurs: sk ? { kurs: sk.kurs, fil: sk.fil } : null, malIKursvaluta: mal, kvar: mal != null && sk ? mal / sk.kurs.kurs - 1 : null };
}

/** Spannet kring en målkurs satt direkt i text: "spann 180–260 kr", "lågt fall 180 kr" – tomt utan spann. */
export function spannText(m: Pick<Malkurs, 'lag' | 'hog' | 'valuta'> | null | undefined): string {
  if (!m || (m.lag == null && m.hog == null)) return '';
  if (m.lag != null && m.hog != null) return `spann ${kursText({ kurs: m.lag, valuta: m.valuta }).replace(/\u00a0\S+$/, '')}–${kursText({ kurs: m.hog, valuta: m.valuta })}`;
  return m.lag != null ? `lågt fall ${kursText({ kurs: m.lag, valuta: m.valuta })}` : `högt fall ${kursText({ kurs: m.hog!, valuta: m.valuta })}`;
}

/** Brådskande oavsett om innehavet setts över förut: en viktig signal, nådd målkurs eller en flagga av slaget i reglerna. */
export function arBradskande(x: Lage): boolean {
  // Alla påminnelser, inte bara den första: en vanlig signal sorteras före en flagga och får inte dölja den.
  return x.paminnelser.some((p) => p.viktig || p.typ === 'malkurs' || p.typ === 'handelse');
}

/** Hör innehavet till kön "Att se över nu" – setts över förut och något har hänt sedan dess, eller brådskande? Annars
 *  är det en första översyn: ett innehav som aldrig setts över och där bara det vanliga flödet hänt. */
export function seOverNu(x: Lage): boolean {
  return Boolean(x.senaste) || arBradskande(x);
}

/**
 * Innehaven med påminnelser: först de att se över nu (setts över förut, eller brådskande), sedan de som väntar på
 * sin första översyn. Inom varje grupp i ordning efter den mest brådskande påminnelsen (viktiga signaler, nådd
 * målkurs, signaler, händelser, rapporter, kursrörelser, regelbundet), sedan det som hänt senast och sist störst vikt.
 */
export function attFoljaUpp(lagen: Lage[]): Lage[] {
  const rang = (x: Lage) => (x.paminnelser[0].viktig ? -1 : ORDNING.indexOf(x.paminnelser[0].typ));
  const grupp = (x: Lage) => (seOverNu(x) ? 0 : 1);
  return lagen
    .filter((x) => x.paminnelser.length > 0)
    .sort((a, b) => grupp(a) - grupp(b) || rang(a) - rang(b) || b.paminnelser[0].datum.getTime() - a.paminnelser[0].datum.getTime() || b.vikt - a.vikt);
}

/**
 * Kön delad i två: det som ska ses över nu (nytt sedan översynen, eller brådskande) och backloggen av första översyner
 * – med hur många av innehaven som setts över minst en gång.
 */
export function delaOversyn(lagen: Lage[]): { nu: Lage[]; forsta: Lage[]; oversedda: number; totalt: number } {
  const ko = attFoljaUpp(lagen);
  return {
    nu: ko.filter(seOverNu),
    forsta: ko.filter((x) => !seOverNu(x)),
    oversedda: lagen.filter((x) => x.senaste).length,
    totalt: lagen.length,
  };
}

/** Portföljens viktade uppsida till målkurserna (negativ = nedsida): innehaven med både vikt och målkurs, hur
 *  många som saknar målkurs och hur stor del av portföljens vikt uppsidan täcker. */
export function viktadUppsida(lagen: Lage[], portfolj: string): { uppsida: number | null; antal: number; utan: number; tackning: number | null } {
  let vikt = 0;
  let summa = 0;
  let alla = 0;
  let antal = 0;
  let utan = 0;
  for (const l of lagen) {
    const v = l.innehav.find((i) => i.data.portfolj === portfolj)?.data.vikt;
    if (v == null || v <= 0) continue;
    alla += v;
    if (l.kvar === null) {
      utan++;
      continue;
    }
    antal++;
    vikt += v;
    summa += v * l.kvar;
  }
  return { uppsida: vikt > 0 ? summa / vikt : null, antal, utan, tackning: alla > 0 ? vikt / alla : null };
}

/** Uppsidan som text: "+12,3 % uppsida", "−4,1 % nedsida". */
export function uppsidaText(kvar: number | null): string {
  if (kvar === null) return '–';
  return `${procent(kvar)} ${kvar < 0 ? 'nedsida' : 'uppsida'}`;
}

/** Innehaven utan målkurs, störst vikt först. */
export function utanMalkurs(lagen: Lage[]): Lage[] {
  return lagen.filter((x) => !x.malkurs).sort((a, b) => b.vikt - a.vikt || a.namn.localeCompare(b.namn, 'sv'));
}

/** Påminnelsernas typer utan dubbletter, i visningsordning – för märkena i listorna. */
export function typerna(p: Paminnelse[]): Anledning[] {
  return [...new Set(p.map((x) => x.typ))];
}

/** Adressen till skrivsidan med översynen förifylld för påminnelsen. */
export function skrivOversyn(id: string, p?: Paminnelse): string {
  const param: Record<string, string> = { typ: 'oversyn', bolag: id };
  if (p) param.anledning = p.typ;
  if (p?.signal) param.signal = p.signal;
  return url.skriv(param);
}

/** Rapportens namn utan parentes, för att stå inom en parentes: "Q1 2027 (räkenskapsår)" → "Q1 2027, räkenskapsår". */
export function rapportNamn(s: string): string {
  return s.replace(/\s*\(([^)]*)\)/g, ', $1');
}

/** Påminnelsernas märken: kort text och klass. */
export const MARKE: Record<Anledning, { text: string; klass: string }> = {
  malkurs: { text: 'Målkursen nådd', klass: 'tagg--ljus' },
  signal: { text: 'Signal', klass: 'tagg--massing' },
  handelse: { text: 'Händelse', klass: 'tagg--varning' },
  rapport: { text: 'Rapport', klass: 'tagg--bevaka' },
  kurs: { text: 'Kursrörelse', klass: 'tagg--bevaka' },
  regelbunden: { text: 'Dags för översyn', klass: '' },
};
