// Bloombergs estimat och nyckeltal för mina bolag (bevakning/data/bloomberg/, läst ur screenfilen av morgonens körning –
// bevakning/data/bloomberg/_om-bloomberg.md). Sedan 25 november 2026 går de före Börsdatas bakåtblickande tal på
// Analyslistan, Bevakningslistan och bolagssidan: multiplarna på estimaten för de kommande tolv månaderna (Bloombergs
// 1BF), FCF-yield, ROIC i snitt och den väntade tillväxten. Finns inget tal från Bloomberg för ett bolag visar sidorna
// Börsdatas tal som förut, utmärkt som bakåtblickande. Bara läsning: filerna skrivs av scripts/bloomberg.py import.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import YAML from 'yaml';

export type BbgTal = {
  /** Dagen screenfilen sparades (talens dag). */
  dag: string | null;
  valuta: string | null;
  /** P/E, EV/EBIT och EV/EBITDA på estimaten för de kommande tolv månaderna. */
  pe: number | null;
  evebit: number | null;
  evebitda: number | null;
  /** Fritt kassaflöde / börsvärde i procent: på estimatet tolv månader fram när det finns (fcfFram), annars de senaste
   *  tolv månaderna – ur nuläget eller, när fältet saknas där, det senaste kvartalets värde i värderingshistoriken. */
  fcfYield: number | null;
  fcfFram: boolean;
  /** Aktiebaserad ersättning är dragen från kassaflödet som en kostnad (sedan 26 november 2026). false när Bloomberg
   *  saknar bolagets aktieersättning – då är talet ojusterat. sbcAndel är avdraget i procentenheter av börsvärdet. */
  fcfSbc: boolean;
  sbcAndel: number | null;
  /** Lägsta ROIC under de senaste räkenskapsåren (högst fem, minst tre), kassaflödet från rörelsen mot tillgångarna
   *  senaste året och försäljningstillväxten per år över fem år – delarna i poängen (poang()). */
  roicMin: number | null;
  cfoa: number | null;
  g5: number | null;
  /** Totalavkastning tre månader, procent. */
  tr3m: number | null;
  /** P/E på estimat tolv månader fram: medianen över tio år, ett värde per kvartal (minst 20 kvartal), och antalet. */
  peMedian: number | null;
  peKvartal: number;
  /** ROIC i snitt över de senaste räkenskapsåren (högst fem, minst tre) och antalet år. */
  roicSnitt: number | null;
  roicAr: number;
  /** Väntad tillväxt i procent: estimatet tolv månader fram mot de senaste tolv (bas '12m'), annars nästa räkenskapsår
   *  mot innevarande (bas 'ar'). */
  epsTillv: number | null;
  epsBas: '12m' | 'ar' | null;
  salesTillv: number | null;
  salesBas: '12m' | 'ar' | null;
  /** Revideringen av vinst per aktie nästa räkenskapsår på tre månader, procent. */
  rev3m: number | null;
  /** Analytikernas riktkurs i snitt, uppsidan mot kursen i procent och antalet analytiker. */
  riktkurs: number | null;
  uppsida: number | null;
  analytiker: number | null;
  /** Estimaten i belopp, för bolagssidan: tolv månader fram och de tre räkenskapsåren. */
  est: Record<string, number | null>;
};

type Fil = { fil_andrad?: unknown; last?: unknown; bolag?: Record<string, Record<string, unknown>> } | null;
const las = (namn: string): Fil => {
  try {
    return YAML.parse(readFileSync(join(process.cwd(), 'bevakning', 'data', 'bloomberg', namn), 'utf-8')) as Fil;
  } catch {
    return null;
  }
};
const nu = las('nulage.yaml');
const fu = las('fundamenta.yaml');
const va = las('vardering.yaml');
const tal = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const pos = (v: unknown): number | null => {
  const t = tal(v);
  return t != null && t > 0 ? t : null;
};
const dagUr = (v: unknown): string | null => (v instanceof Date ? v.toISOString().slice(0, 10) : typeof v === 'string' && v ? v.slice(0, 10) : null);
const tillvaxt = (fram: unknown, bas: unknown): number | null => {
  const f = tal(fram);
  const b = pos(bas);
  return f != null && b != null ? (f / b - 1) * 100 : null;
};

/** Dagen Bloomberg-talen gäller (screenfilen sparad); null när inget lästs in än. */
export const bbgDag: string | null = nu?.bolag ? dagUr(nu.fil_andrad) ?? dagUr(nu.last) : null;

const minne = new Map<string, BbgTal | null>();
/** Bloombergs tal för ett bolag; null när bolaget inte står i filen eller filen inte lästs in. */
export function bbg(id: string): BbgTal | null {
  if (minne.has(id)) return minne.get(id)!;
  const n = nu?.bolag?.[id];
  let ut: BbgTal | null = null;
  if (n && tal(n.px) != null) {
    const roic = ((fu?.bolag?.[id]?.roic as unknown[] | undefined) ?? []).map(tal).filter((v): v is number => v != null).slice(0, 5);
    const sammaValuta = !n.fccy || !n.ccy || String(n.fccy).toUpperCase() === String(n.ccy).toUpperCase();
    // Börsvärdet i miljoner: fältet kommer i kronor (inte miljoner) i filen – antalet aktier avgör vilket.
    const mcapRa = pos(n.mcap);
    const mcap = mcapRa != null ? (mcapRa / tal(n.px)! >= 1e5 ? mcapRa / 1e6 : mcapRa) : null;
    // FCF-yield efter aktiebaserad ersättning. Ersättningen är det
    // senaste räkenskapsårets; mot ett estimat skalas den med försäljningen (samma andel av försäljningen som i fjol).
    const f = fu?.bolag?.[id];
    const forsta = (k: string) => tal((f?.[k] as unknown[] | undefined)?.[0]);
    const sbc0 = forsta('sbc'), fcf0 = forsta('fcf'), s0 = pos(forsta('sales'));
    const sbcFram = sbc0 != null && s0 != null && pos(n.sales_bf) != null ? (sbc0 / s0) * pos(n.sales_bf)! : sbc0;
    const kanRaknas = sammaValuta && mcap != null;
    const fcfFram = kanRaknas && tal(n.fcf_bf) != null ? ((tal(n.fcf_bf)! - (sbcFram ?? 0)) / mcap!) * 100 : null;
    // Utan estimat: det senaste räkenskapsårets kassaflöde mot dagens börsvärde; med annan rapportvaluta än kursens
    // Bloombergs egen yield (nuläget, annars senaste kvartalet i värderingshistoriken), minskad med ersättningens andel.
    const fcfAr = kanRaknas && fcf0 != null ? ((fcf0 - (sbc0 ?? 0)) / mcap!) * 100 : null;
    const fcfHist = ((va?.bolag?.[id]?.fcf_yield as unknown[] | undefined) ?? []).map((r) => (Array.isArray(r) ? tal(r[1]) : null)).filter((v): v is number => v != null).at(-1) ?? null;
    const bbgYield = tal(n.fcf_yield) ?? fcfHist;
    const viaAndel = sbc0 != null && fcf0 != null && fcf0 > 0;
    const fcfBak = fcfAr ?? (bbgYield != null && viaAndel ? bbgYield * (1 - sbc0! / fcf0!) : bbgYield);
    const fcfSbc = sbc0 != null && (fcfFram != null || fcfAr != null || viaAndel);
    const sbcAndel = sbc0 == null ? null : kanRaknas ? (((fcfFram != null ? sbcFram : sbc0) ?? 0) / mcap!) * 100 : bbgYield != null && viaAndel ? (bbgYield * sbc0) / fcf0! : null;
    const eps12 = tillvaxt(n.eps_bf, n.eps_12m);
    const sales12 = tillvaxt(n.sales_bf, n.sales_12m);
    const epsAr = tillvaxt(n.eps_2fy, n.eps_1fy);
    const salesAr = tillvaxt(n.sales_2fy, n.sales_1fy);
    const rikt = pos(n.riktkurs);
    // Lämnar Bloomberg multipeln tom fast delarna finns (Arcadis 25 november 2026) räknas den ur dem: kursen genom
    // vinsten per aktie tolv månader fram, och EV genom rörelseresultatet (tolv månader fram, annars nästa räkenskapsår)
    // – bara när kursen och rapporterna har exakt samma valuta (inte pence mot pund), och EV/EBIT bara när Bloomberg
    // lämnat EV/EBITDA, så att banker inte får en multipel.
    const exakt = !!n.ccy && String(n.ccy) === String(n.fccy ?? '');
    const peEgen = exakt && pos(n.eps_bf) != null ? tal(n.px)! / pos(n.eps_bf)! : null;
    const ebitFram = pos(n.ebit_bf) ?? pos(n.ebit_2fy);
    const evebitEgen = exakt && pos(n.evebitda_bf) != null && pos(n.ev) != null && ebitFram != null ? pos(n.ev)! / ebitFram : null;
    const peHist = ((va?.bolag?.[id]?.pe_bf as unknown[] | undefined) ?? []).map((r) => (Array.isArray(r) ? pos(r[1]) : null)).filter((v): v is number => v != null).sort((a, b) => a - b);
    const peMedian = peHist.length >= 20 ? (peHist.length % 2 ? peHist[(peHist.length - 1) / 2] : (peHist[peHist.length / 2 - 1] + peHist[peHist.length / 2]) / 2) : null;
    ut = {
      dag: bbgDag,
      valuta: n.ccy ? String(n.ccy) : null,
      pe: pos(n.pe_bf) ?? (peEgen != null && peEgen < 100 ? peEgen : null),
      evebit: pos(n.evebit_bf) ?? (evebitEgen != null && evebitEgen < 100 ? evebitEgen : null),
      evebitda: pos(n.evebitda_bf),
      fcfYield: fcfFram ?? fcfBak,
      fcfFram: fcfFram != null,
      fcfSbc,
      sbcAndel,
      roicMin: roic.length >= 3 ? Math.min(...roic) : null,
      cfoa: forsta('cfo') != null && pos(forsta('ta')) != null ? (forsta('cfo')! / pos(forsta('ta'))!) * 100 : null,
      g5: (() => {
        const l = (f?.sales as unknown[] | undefined) ?? [];
        const nu0 = pos(l[0]), da = pos(l[5]);
        return nu0 != null && da != null ? ((nu0 / da) ** 0.2 - 1) * 100 : null;
      })(),
      tr3m: tal(n.tr3m),
      peMedian,
      peKvartal: peHist.length,
      roicSnitt: roic.length >= 3 ? roic.reduce((a, b) => a + b, 0) / roic.length : null,
      roicAr: roic.length,
      epsTillv: eps12 ?? epsAr,
      epsBas: eps12 != null ? '12m' : epsAr != null ? 'ar' : null,
      salesTillv: sales12 ?? salesAr,
      salesBas: sales12 != null ? '12m' : salesAr != null ? 'ar' : null,
      rev3m: tal(n.rev3m_eps_2fy),
      riktkurs: rikt,
      uppsida: rikt != null ? (rikt / tal(n.px)! - 1) * 100 : null,
      analytiker: tal(n.n_analytiker),
      est: Object.fromEntries(
        ['sales_bf', 'ebit_bf', 'eps_bf', 'fcf_bf', 'sales_1fy', 'sales_2fy', 'sales_3fy', 'ebit_1fy', 'ebit_2fy', 'ebit_3fy', 'eps_1fy', 'eps_2fy', 'eps_3fy', 'rev3m_sales_2fy', 'rev3m_ebit_2fy', 'rev4v_eps_1fy', 'rev3m_eps_1fy', 'betyg', 'n_kop', 'n_behall', 'n_salj'].map((k) => [k, tal(n[k])]),
      ),
    };
    // Ett bolag utan ett enda estimat eller nyckeltal räknas som utan Bloomberg-tal.
    if (ut.pe == null && ut.evebit == null && ut.fcfYield == null && ut.roicSnitt == null && ut.epsTillv == null && ut.salesTillv == null) ut = null;
  }
  minne.set(id, ut);
  return ut;
}

/** Banker, kreditbolag, försäkring, fastigheter och investmentbolag: FCF-yield och EV-multiplar säger inget om dem
 *, så graferna med de talen visar dem inte. Avgörs av innehavets sektor i portföljfilen och
 *  annars av bolagets namn; betalnätverk och börser räknas inte hit. */
const FINANS = /fastighet|\bbank|kredit|bolån|försäkring|nätmäklare|investmentbolag|real estate|\breit\b|insurance/i;
export const finansEllerFastighet = (namn: string, sektor?: string | null): boolean => FINANS.test(sektor ?? '') || FINANS.test(namn);

/** Procent med ett tecken: "+12 %", "−3 %"; "–" utan tal. */
export const procent = (v: number | null | undefined, dec = 0): string =>
  v == null || !Number.isFinite(v) ? '–' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('sv-SE', { minimumFractionDigits: dec, maximumFractionDigits: dec })} %`;
/** Procent utan plustecken (yield, ROIC): "6,2 %". */
export const andel = (v: number | null | undefined, dec = 1): string =>
  v == null || !Number.isFinite(v) ? '–' : `${v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('sv-SE', { minimumFractionDigits: dec, maximumFractionDigits: dec })} %`;

/** Poängen för en grupp bolag, som i screenfilen men räknad bland just de bolagen (0–100, 100 är bäst; platsen bland
 *  bolagen, inte i sektorn): Kvalitet = kassaflöde mot tillgångar, ROIC i snitt och lägsta ROIC; Värdering = rörelse-
 *  resultat/EV på estimat och FCF-yield efter aktieersättning; Tillväxt = försäljningen fem år bakåt och den väntade.
 *  Samlat väger dem 40/40/20 (vikterna i ideer/_om-ideer.md) och kräver alla tre. */
export type Poang = { kvalitet: number | null; vardering: number | null; tillvaxt: number | null; samlat: number | null };
export function poang(ids: string[]): Map<string, Poang> {
  const unika = [...new Set(ids)].filter((id) => bbg(id));
  const plats = (f: (b: BbgTal) => number | null): Map<string, number> => {
    const l = unika.map((id) => [id, f(bbg(id)!)] as const).filter((x): x is readonly [string, number] => x[1] != null).sort((a, b) => a[1] - b[1]);
    return new Map(l.map(([id], i) => [id, l.length > 1 ? (i / (l.length - 1)) * 100 : 50]));
  };
  const snitt = (id: string, delar: Map<string, number>[], minst: number): number | null => {
    const v = delar.map((d) => d.get(id)).filter((x): x is number => x != null);
    return v.length >= minst ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const q = [plats((b) => b.cfoa), plats((b) => b.roicSnitt), plats((b) => b.roicMin)];
  const v = [plats((b) => (b.evebit ? 100 / b.evebit : null)), plats((b) => b.fcfYield)];
  const g = [plats((b) => b.g5), plats((b) => b.salesTillv)];
  return new Map(
    unika.map((id) => {
      const kvalitet = snitt(id, q, 2), vardering = snitt(id, v, 1), tillvaxt = snitt(id, g, 1);
      const samlat = kvalitet != null && vardering != null && tillvaxt != null ? 0.4 * kvalitet + 0.4 * vardering + 0.2 * tillvaxt : null;
      return [id, { kvalitet, vardering, tillvaxt, samlat }];
    }),
  );
}
