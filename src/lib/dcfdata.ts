// DCF:n vid bygget: bolagen som går att värdera, deras årsrapporter ur Börsdata (bevakning/data/arsrapporter.yaml),
// kursen i dag, förslaget ur historiken och de DCF:er jag sparat (dagboken, typ dcf – det senaste per bolag gäller).
// Räkningen står i src/lib/dcf.ts och är densamma i webbläsaren.
import { getCollection } from 'astro:content';
import { data, kortAr, url, type DagbokPost } from './data';
import { kursfiler, kronorPer, senasteKurs } from './kurser';
import { allaMalkurser, MALKURS_KALLA } from './oversyn';
import { basUr, dagFor, forslag, historik, normalisera, omvand, rakna, type Antaganden, type ArRad, type Bas, type HistAr, type Standard } from './dcf';
import { granskningUr, leasingUtdrag, type Granskning, type LeasingRapport } from './dcfgranskning';

export type Regler = {
  standard: Standard;
  chocker: Record<'tillvaxt' | 'marginal' | 'capex' | 'rorelsekapital' | 'skatt' | 'wacc' | 'g', number>;
  kanslighet: { krav: number[]; g: number[] };
};

/** Utgångsläget med valutorna och var det kommer ifrån. */
export type BasMedMera = Bas & { rapportvaluta: string; kursvaluta: string; kalla: 'borsdata' | 'egen'; period?: string };

export type SparadDcf = {
  id: string;
  datum: string;
  datumText: string;
  skriven: string;
  antaganden: Antaganden;
  bas: BasMedMera;
  resultat: { varde: number; uppsida?: number; wacc?: number; irr?: number; tv_andel?: number };
  malkurs: number | null;
  valuta: string | null;
  text: string;
  href: string;
};

export type DcfBolag = {
  id: string;
  namn: string;
  sektor: string | null;
  /** Varför en DCF på kassaflödet till företaget passar dåligt (bank, försäkring, fastigheter, investmentbolag), annars null. */
  varning: string | null;
  portfoljer: string[];
  /** Sålt i alla portföljer där det fanns. */
  salt: boolean;
  /** Utanför portföljerna (bolagen under dcf i kursjobbet, eller bara en sparad DCF). */
  utanfor: boolean;
  ticker: string | null;
  rapportvaluta: string | null;
  kurs: { kurs: number; valuta: string; datum: string } | null;
  /** Kursvaluta per enhet rapportvaluta i dag (null när en kurs saknas). */
  fx: number | null;
  rader: ArRad[];
  historik: HistAr[];
  /** Utgångsläget ur senaste helåret i Börsdata, med dagens kurs – och nettoskulden och aktierna ur senaste
   *  kvartalsrapporten, med dess balansdag som värderingsdag. */
  bas: BasMedMera | null;
  senaste: { period: string; slut?: string; nd?: number; aktier?: number } | null;
  /** Nettoskulden och aktierna vid senaste helåret – för att värdera per helåret, som Excel-modellen. */
  helar: { slut: string | null; nd: number | null; aktier: number | null } | null;
  forslag: Antaganden;
  sparade: SparadDcf[];
  /** Bolagets målkurs nu, var den än sattes. */
  malkurs: { kurs: number; valuta: string; datum: string; kalla: string; href: string } | null;
  /** Claudes senaste granskning av bolagets DCF (dcf/granskning/<bolag>/), null när ingen gjorts. */
  granskning: Granskning | null;
  /** Raderna om nettoskuld och leasing ur bolagets senaste kvartalsrapport i repot – till granskningen; null utan. */
  leasingRapport: LeasingRapport | null;
  href: string;
};

/** Granskningens prompt (prompter/dcf-granskning.md): versionen och hur många dagar bolagets sökta mål används igen. */
export type GranskningInfo = { version: string; mal_dagar: number };

const finns = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const iso = (d: Date) => d.toISOString().slice(0, 10);
/** Helårets och värderingsdagens datum som ÅÅÅÅ-MM-DD (YAML kan ge dem som datum); en sparad DCF utan dag har ingen. */
const isoDag = (x: unknown): string | null => (x instanceof Date ? iso(x) : typeof x === 'string' && /^\d{4}-\d{2}-\d{2}/.test(x) ? x.slice(0, 10) : null);
const dagar = (b: { slut?: unknown; dag?: unknown }) => ({
  ...(b.slut !== undefined ? { slut: isoDag(b.slut) } : {}),
  ...(b.dag !== undefined ? { dag: isoDag(b.dag) } : {}),
});

/** Varför en DCF på FCFF passar dåligt, ur sektorn i portföljfilen. */
export function dcfVarning(sektor: string | null | undefined): string | null {
  const s = (sektor ?? '').toLowerCase();
  if (/bank|kredit|försäkring|npl|bolån|lån/.test(s))
    return 'Banker, kreditbolag och försäkringsbolag värderas sällan på kassaflödet till hela företaget – rörelsekapital, nettoskuld och capex betyder något annat i deras balansräkningar. Pröva hellre P/B mot ROE eller utdelningsförmågan.';
  if (/^fastighet/.test(s)) return 'Fastighetsbolag värderas oftast mot substansvärdet (förvaltningsfastigheterna till marknadsvärde) – kassaflödet till hela företaget säger mindre när skulden bär affären.';
  if (/^investmentbolag/.test(s)) return 'Investmentbolag värderas mot substansvärdet – summan av innehaven – snarare än det egna kassaflödet.';
  return null;
}

let cache: { regler: Regler; bolag: DcfBolag[]; datadatum: string | null; granskning: GranskningInfo | null } | null = null;

export async function regler(): Promise<Regler> {
  const r = (await getCollection('dcfregler'))[0]?.data as unknown as Regler | undefined;
  return (
    r ?? {
      standard: { avkastningskrav: 9, laneranta: 5, g: 2, skatt: 22, terminal: 2, mitt_ar: true, ppa_avdrag: false },
      chocker: { tillvaxt: 1, marginal: 1, capex: 0.5, rorelsekapital: 2, skatt: 2, wacc: 0.5, g: 0.5 },
      kanslighet: { krav: [-2, -1, 0, 1, 2], g: [-1, -0.5, 0, 0.5, 1] },
    }
  );
}

function sparadUr(p: DagbokPost): SparadDcf | null {
  const d = p.data as DagbokPost['data'] & { antaganden?: unknown; bas?: BasMedMera; resultat?: SparadDcf['resultat'] };
  if (!d.antaganden || !d.bas || !d.resultat) return null;
  return {
    id: p.id,
    datum: iso(d.datum),
    datumText: kortAr(d.datum),
    skriven: d.skriven.toISOString(),
    // Den första formen (tillväxt och marginal år 1–3 och ett tal för år 4–10) blir drivarna per år.
    antaganden: normalisera(d.antaganden),
    bas: { ...d.bas, investerat: d.bas.investerat ?? null, ...dagar(d.bas) },
    resultat: d.resultat,
    malkurs: d.malkurs ?? null,
    valuta: d.valuta ? d.valuta.toUpperCase() : null,
    text: (p.body ?? '').trim(),
    href: url.dagbok(p.id),
  };
}

/** Alla bolag som går att värdera: med årsrapporter i Börsdata eller en sparad DCF. Namnordning. */
export async function dcfData(): Promise<{ regler: Regler; bolag: DcfBolag[]; datadatum: string | null; granskning: GranskningInfo | null }> {
  if (cache) return cache;
  const R = await regler();
  const d = await data();
  const ars = await getCollection('arsrapporter');
  // Claudes granskningar: den senaste per bolag.
  const granskningar = new Map<string, Granskning>();
  for (const e of await getCollection('dcfgranskning')) {
    const g = granskningUr(e.data);
    if (!g) continue;
    const fore = granskningar.get(g.bolag);
    if (!fore || g.skriven > fore.skriven) granskningar.set(g.bolag, g);
  }
  // Leasingen i bolagets senaste kvartalsrapport (rapportdokument/) – raderna om nettoskuld och leasingskulder, som
  // granskningen jämför Börsdatas nettoskuld med. Bara den senaste rapporten, så att balansdagen stämmer.
  const leasingRapporter = new Map<string, LeasingRapport>();
  const sedda = new Set<string>();
  const dok = (await getCollection('rapportdokument')).filter((r) => r.data.slag === 'rapport').sort((a, b) => b.data.rapport.localeCompare(a.data.rapport));
  for (const r of dok) {
    if (sedda.has(r.data.bolag)) continue;
    sedda.add(r.data.bolag);
    const utdrag = leasingUtdrag(r.body ?? '');
    if (utdrag.length) leasingRapporter.set(r.data.bolag, { rapport: r.data.rapport, period: r.data.period, publicerad: isoDag(r.data.publicerad), kalla: r.data.url, utdrag });
  }
  const gp = (await getCollection('prompter')).find((x) => x.id === 'dcf-granskning')?.data as { version?: unknown; mal_dagar?: unknown } | undefined;
  const granskningInfo: GranskningInfo | null = gp ? { version: String(gp.version), mal_dagar: typeof gp.mal_dagar === 'number' ? gp.mal_dagar : 60 } : null;
  const filer = await kursfiler();
  const sistaFil = filer.at(-1) ?? null;
  const malkurser = await allaMalkurser();
  // De sparade DCF:erna per bolag, senaste först.
  const poster = new Map<string, DagbokPost[]>();
  for (const p of d.dagbok.filter((x) => x.data.typ === 'dcf' && x.data.bolag[0])) {
    const lista = poster.get(p.data.bolag[0]) ?? [];
    lista.push(p);
    poster.set(p.data.bolag[0], lista);
  }
  for (const lista of poster.values()) lista.sort((a, b) => b.data.datum.getTime() - a.data.datum.getTime() || b.data.skriven.getTime() - a.data.skriven.getTime());
  const ids = new Set<string>([...ars.map((a) => a.id), ...poster.keys()]);
  const bolag: DcfBolag[] = [];
  for (const id of ids) {
    const a = ars.find((x) => x.id === id)?.data as
      | { namn?: string; rapportvaluta?: string; ar?: ArRad[]; senaste?: DcfBolag['senaste']; utanfor?: boolean; yahoo?: string; kurs?: { kurs: number; valuta: string; datum: string } }
      | undefined;
    const sen = a?.senaste ?? null;
    const innehav = d.innehav.filter((i) => i.data.bolag_id === id);
    const sparadePoster = poster.get(id) ?? [];
    const sparade = sparadePoster.map(sparadUr).filter((x): x is SparadDcf => x !== null);
    const namn = innehav[0]?.data.bolag ?? sparadePoster.find((p) => p.data.namn)?.data.namn ?? a?.namn ?? id;
    const sektor = innehav[0]?.data.sektor ?? null;
    const rader = [...(a?.ar ?? [])].sort((x, y) => x.ar - y.ar);
    const rv = a?.rapportvaluta?.toUpperCase() ?? sparade[0]?.bas.rapportvaluta ?? null;
    // Kursen i dag: innehavens ur kurser/, bolagen utanför portföljerna ur årsrapportfilen.
    const sk = await senasteKurs(id);
    const kurs = sk ? { kurs: sk.kurs.kurs, valuta: sk.kurs.valuta, datum: iso(sk.fil.data.datum) } : a?.kurs && finns(a.kurs.kurs) ? { ...a.kurs, valuta: String(a.kurs.valuta ?? rv ?? '').toUpperCase() } : null;
    let fx: number | null = null;
    if (kurs && rv) {
      if (kurs.valuta === rv) fx = 1;
      else if (sistaFil) {
        const k = kronorPer(sistaFil, kurs.valuta);
        const r = kronorPer(sistaFil, rv);
        fx = k && r ? r / k : null;
      }
    }
    const h = historik(rader, R.standard.skatt);
    const sista = rader.at(-1);
    const b0 = sista ? basUr(sista, h) : null;
    const hSista = h.at(-1);
    // Värderingsdagen: balansdagen i senaste kvartalsrapporten, med dess nettoskuld och aktier – annars helåret.
    const nyare = Boolean(b0 && sen && sen.slut && finns(sen.nd) && (!b0.slut || sen.slut > b0.slut));
    // Utan kurs i dag (eller valutakurs) skriver jag in kursen på sidan – i rapportvalutan när kursens valuta är okänd.
    const bas: BasMedMera | null =
      b0 && rv
        ? {
            ...b0,
            nettoskuld0: b0.nettoskuld,
            ...(nyare ? { nettoskuld: sen!.nd!, dag: sen!.slut!, ...(finns(sen!.aktier) && sen!.aktier! > 0 ? { aktier: sen!.aktier! } : {}) } : { dag: b0.slut ?? null }),
            kurs: kurs && fx ? kurs.kurs : NaN,
            fx: kurs && fx ? fx : 1,
            roic0: hSista?.roic != null ? hSista.roic / 100 : null,
            rapportvaluta: rv,
            kursvaluta: kurs && fx ? kurs.valuta : rv,
            kalla: 'borsdata',
            period: `FY ${b0.ar}`,
          }
        : null;
    const mk = malkurser.find((m) => m.bolag === id) ?? null;
    bolag.push({
      id,
      namn,
      sektor,
      varning: dcfVarning(sektor),
      portfoljer: [...new Set(innehav.filter((i) => !i.data.salt).map((i) => i.data.portfolj))],
      salt: innehav.length > 0 && innehav.every((i) => Boolean(i.data.salt)),
      utanfor: innehav.length === 0,
      ticker: a?.yahoo ?? sparadePoster.find((p) => p.data.ticker)?.data.ticker ?? null,
      rapportvaluta: rv,
      kurs,
      fx,
      rader,
      historik: h,
      bas,
      senaste: sen,
      helar: sista ? { slut: sista.slut ?? null, nd: finns(sista.nd) ? sista.nd : null, aktier: finns(sista.aktier) ? sista.aktier : null } : null,
      forslag: forslag(h, R.standard),
      sparade,
      malkurs: mk ? { kurs: mk.kurs, valuta: mk.valuta, datum: kortAr(mk.datum), kalla: MALKURS_KALLA[mk.kalla], href: mk.href } : null,
      granskning: granskningar.get(id) ?? null,
      leasingRapport: leasingRapporter.get(id) ?? null,
      href: `/dcf/${id}/`,
    });
  }
  bolag.sort((x, y) => x.namn.localeCompare(y.namn, 'sv'));
  const datadatum = (ars[0]?.data as { datum?: unknown } | undefined)?.datum;
  cache = { regler: R, bolag, datadatum: datadatum ? String(datadatum).slice(0, 10) : null, granskning: granskningInfo };
  return cache;
}

/** Utgångsläget en sparad DCF räknas med i dag: samma helår som i Börsdata ger Börsdatas siffror med mina justeringar av
 *  nettoskulden, antalet aktier, värderingsdagen, förvärvsavskrivningarna och bryggan; annars den sparade. Kursen och
 *  valutakvoten är alltid dagens när de finns. */
export function basFor(b: DcfBolag, s: SparadDcf): BasMedMera {
  const nu = b.kurs && b.fx ? { kurs: b.kurs.kurs, fx: b.fx, kursvaluta: b.kurs.valuta } : {};
  const dag = dagFor(s.bas, b.senaste, b.helar, b.bas?.ar ?? null);
  const mina = {
    nettoskuld: s.bas.nettoskuld,
    aktier: s.bas.aktier,
    dag,
    ppa0: s.bas.ppa0 ?? null,
    ...(s.bas.ppa_hist && Object.keys(s.bas.ppa_hist).length ? { ppa_hist: s.bas.ppa_hist } : {}),
    brygga: s.bas.brygga ?? null,
  };
  if (b.bas && s.bas.kalla === 'borsdata' && s.bas.ar === b.bas.ar) return { ...b.bas, ...mina, ...nu };
  return { ...s.bas, ...mina, slut: s.bas.slut ?? (b.helar?.slut && b.bas?.ar === s.bas.ar ? b.helar.slut : null), roic0: s.bas.roic0 ?? b.bas?.roic0 ?? null, ...nu };
}

/** Den sparade DCF:n räknad med dagens kurs: värdet per aktie, uppsidan och den implicita avkastningen. */
export function iDag(b: DcfBolag, s: SparadDcf) {
  const bas = basFor(b, s);
  const r = rakna(s.antaganden, bas);
  const o = r.giltig ? omvand(s.antaganden, bas) : null;
  return { bas, r, irr: o?.wacc?.ke ?? null, nyttAr: Boolean(b.bas && b.bas.ar > s.bas.ar) };
}
