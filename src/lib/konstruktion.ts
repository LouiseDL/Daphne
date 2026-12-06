// Portföljkonstruktion: positionsstorleken som en funktion av övertygelse, risk/reward och balans.
//
// Per innehav och portfölj hämtas den senaste bedömningen – min bedömning på sajten (dagbokens typ `bedomning`)
// eller den senaste affären (Beslutsloggen och dagbokens beslut och kompletteringar); den senaste gäller, var
// den än gjordes. Poängen är övertygelse × risk/reward, målvikten poängens andel av summan över de bedömda
// innehaven (med tak och golv ur konstruktion/regler.yaml), och balansen mäts per värdedrivare, faktor,
// korg och sektor. Värdedrivare, faktorer och korg kommer ur min bedömning, annars ur Claudes utkast i
// konstruktion/regler.yaml (märkt utkast). Allt räknas vid bygget.
import { getCollection, type CollectionEntry } from 'astro:content';
import { data, beslutsUppgifter, type DagbokPost, type Innehav } from './data';
import { kursfiler, iKronor, type Kursfil } from './kurser';

export type Korg = 'karna' | 'tillvaxt' | 'special';
export type Konfig = CollectionEntry<'konstruktion'>['data'];

export type Kalla = {
  /** Var värdet kommer ifrån: min bedömning på sajten, en affär, eller (för taggarna) Claudes utkast. */
  typ: 'bedomning' | 'beslut' | 'utkast';
  /** Inläggets eller beslutets id. */
  id: string;
  datum: Date;
  /** Länk till källan på sajten. */
  href: string;
  text: string;
};

export type Band = { fran: number; namn: string; text?: string; index: number };

export type Rad = {
  innehav: Innehav;
  id: string;
  namn: string;
  portfolj: string;
  /** Vikten i portföljfilen (procent) och den uppskattade vikten i dag (framräknad med kurserna). */
  viktFil: number | null;
  vikt: number | null;
  overtygelse: number | null;
  overtygelseKalla: Kalla | null;
  riskReward: number | null;
  riskRewardKalla: Kalla | null;
  /** Övertygelse × risk/reward, 1–25. */
  poang: number | null;
  band: Band | null;
  /** Modellens målvikt i procent; 0 = bör inte ägas; null = kan inte räknas (bedömning saknas). */
  malvikt: number | null;
  avvikelse: number | null;
  korg: Korg | null;
  vardedrivare: string[];
  faktorer: string[];
  /** Var taggarna kommer ifrån. */
  taggKalla: 'bedomning' | 'utkast' | null;
  /** Min senaste bedömning av innehavet på sajten, om någon. */
  bedomning: DagbokPost | null;
  /** Dagar sedan senaste bedömningen av övertygelse eller risk/reward. */
  alder: number | null;
  /** Portföljen där bedömningen skrivs: den egna, eller den den ärvs från (bedomning_fran – PA för ett bolag som PA-Mini
   *  och PA båda äger). Köerna räknar varje bolag en gång per sådan portfölj. */
  bedomsI: string;
};

export type Exponering = {
  id: string;
  namn: string;
  /** Summan av vikterna (procent av portföljen). */
  vikt: number;
  antal: number;
  bolag: { id: string; namn: string; vikt: number }[];
  niva: 'ok' | 'varning' | 'over';
};

export type Flagga = {
  typ: 'saknas' | 'over' | 'under' | 'ager-inte' | 'faktor' | 'topp5' | 'n-eff' | 'storsta' | 'drivare' | 'utkast';
  klass: 'varning' | 'bevaka' | 'info';
  text: string;
  href?: string;
  bolag?: string;
};

export type PortfoljVy = {
  portfolj: CollectionEntry<'portfoljer'>;
  rader: Rad[];
  /** Innehav med vikt, störst först. */
  medVikt: Rad[];
  bedomda: Rad[];
  saknar: Rad[];
  summaVikt: number;
  nEff: number | null;
  topp5: number | null;
  storsta: Rad | null;
  /** Rangkorrelationen (Spearman) mellan vikt och poäng över de bedömda innehaven. */
  spearman: number | null;
  /** Största vikten delad med medianvikten. */
  toppMedian: number | null;
  faktorer: Exponering[];
  vardedrivare: Exponering[];
  korgar: Exponering[];
  sektorer: Exponering[];
  flaggor: Flagga[];
  utkastTaggar: number;
  /** Affärer i Beslutsloggen efter dagen vikterna lämnades – de syns inte i vikterna. */
  affarerEfterPer: number;
  /** Rutnätet: celler[övertygelse][risk/reward] = innehaven i cellen. */
  celler: Rad[][][];
};

export type Konstruktion = {
  konfig: Konfig;
  band: Band[];
  portfoljer: PortfoljVy[];
  senasteKurs: Date | null;
  namn: { vardedrivare: Map<string, string>; faktorer: Map<string, string>; korgar: Map<string, string> };
  /** Korta etiketter (för tabeller och chips); saknas en kort etikett används namnet. */
  kort: { vardedrivare: Map<string, string>; faktorer: Map<string, string>; korgar: Map<string, string> };
};

const MAN_KORT = ['jan', 'feb', 'mars', 'apr', 'maj', 'juni', 'juli', 'aug', 'sep', 'okt', 'nov', 'dec'];
const kort = (d: Date) => `${d.getUTCDate()} ${MAN_KORT[d.getUTCMonth()]}`;

/** Reglerna ur konstruktion/regler.yaml. */
export async function konfig(): Promise<Konfig> {
  const k = (await getCollection('konstruktion')).find((x) => x.id === 'konstruktion');
  if (!k) throw new Error('konstruktion/regler.yaml saknas');
  return k.data;
}

export function bandFor(poang: number | null, band: Band[]): Band | null {
  if (poang == null) return null;
  return band.find((b) => poang >= b.fran) ?? band[band.length - 1] ?? null;
}

/** Senaste övertygelse och risk/reward per bolag och portfölj ur affärerna: Beslutsloggen med dagbokens beslut och
 *  kompletteringar, och dagbokens beslut som inte står i loggen än. */
function urAffarerna(d: Awaited<ReturnType<typeof data>>): Map<string, { overtygelse: Kalla & { varde: number } | null; riskReward: (Kalla & { varde: number }) | null }> {
  type Dom = { bolag: string; portfolj: string; datum: Date; overtygelse: number | null; riskReward: number | null; kalla: Kalla };
  const domar: Dom[] = [];
  const iLoggen = new Map(d.beslut.map((b) => [b.id, b]));
  const refererade = new Set(d.beslut.map((b) => b.data.dagbok).filter(Boolean));
  // Affärer med id: Beslutsloggens poster och de uppladdade affärer som dagboken pekar på.
  const ids = new Set<string>([...iLoggen.keys(), ...d.dagbok.filter((p) => p.data.avser_beslut).map((p) => p.data.avser_beslut!)]);
  for (const id of ids) {
    const post = iLoggen.get(id);
    if (post?.data.hedge) continue;
    const u = beslutsUppgifter(id, d.dagbok, post?.data);
    const forsta = u.inlagg[0];
    const bolag = post?.data.bolag_id ?? forsta?.data.bolag[0];
    const portfolj = post?.data.portfolj ?? forsta?.data.portfolj;
    if (!bolag || !portfolj) continue;
    const datum = post?.data.datum ?? forsta!.data.datum;
    domar.push({
      bolag,
      portfolj,
      datum,
      overtygelse: u.overtygelse,
      riskReward: u.riskReward,
      kalla: { typ: 'beslut', id, datum, href: post ? `/beslut/#${id}` : `/dagbok/#${forsta!.id}`, text: `${post?.data.atgard ?? forsta!.data.atgard ?? 'affär'} ${kort(datum)}` },
    });
  }
  // Dagbokens beslut utan koppling till loggen.
  for (const p of d.dagbok) {
    if (p.data.typ !== 'beslut' || p.data.avser_beslut || refererade.has(p.id) || !p.data.bolag[0] || !p.data.portfolj) continue;
    domar.push({
      bolag: p.data.bolag[0],
      portfolj: p.data.portfolj,
      datum: p.data.datum,
      overtygelse: p.data.overtygelse ?? null,
      riskReward: p.data.risk_reward ?? null,
      kalla: { typ: 'beslut', id: p.id, datum: p.data.datum, href: `/dagbok/#${p.id}`, text: `${p.data.atgard ?? 'affär'} ${kort(p.data.datum)}` },
    });
  }
  domar.sort((a, b) => b.datum.getTime() - a.datum.getTime());
  const ut = new Map<string, { overtygelse: (Kalla & { varde: number }) | null; riskReward: (Kalla & { varde: number }) | null }>();
  for (const x of domar) {
    const n = `${x.bolag}:${x.portfolj}`;
    const post = ut.get(n) ?? { overtygelse: null, riskReward: null };
    if (!post.overtygelse && x.overtygelse != null) post.overtygelse = { ...x.kalla, varde: x.overtygelse };
    if (!post.riskReward && x.riskReward != null) post.riskReward = { ...x.kalla, varde: x.riskReward };
    ut.set(n, post);
  }
  return ut;
}

/** Målvikterna: poängens andel av summan över de bedömda innehaven, skalad till deras sammanlagda vikt, med tak och golv.
 *  Innehav under gränsen "bör inte ägas" får 0. */
export function malvikter(rader: { poang: number | null; vikt: number | null }[], m: Konfig['modell']): (number | null)[] {
  const med = rader.map((r, i) => ({ i, poang: r.poang, vikt: r.vikt })).filter((r) => r.poang != null && r.vikt != null);
  const ut: (number | null)[] = rader.map(() => null);
  if (!med.length) return ut;
  const summa = med.reduce((s, r) => s + r.vikt!, 0);
  const ager = med.filter((r) => r.poang! >= m.ager_inte_under);
  for (const r of med) if (r.poang! < m.ager_inte_under) ut[r.i] = 0;
  if (!ager.length || summa <= 0) return ut;
  const ra = ager.map((r) => Math.pow(r.poang!, m.exponent));
  const fast = new Map<number, number>();
  let w: number[] = [];
  for (let varv = 0; varv < 20; varv++) {
    const kvar = summa - [...fast.values()].reduce((s, x) => s + x, 0);
    const fri = ager.map((_, k) => k).filter((k) => !fast.has(k));
    const friSumma = fri.reduce((s, k) => s + ra[k], 0);
    w = ager.map((_, k) => fast.get(k) ?? (friSumma > 0 ? (ra[k] / friSumma) * Math.max(kvar, 0) : 0));
    let andrat = false;
    for (const k of fri) {
      if (w[k] > m.tak + 1e-9) {
        fast.set(k, m.tak);
        andrat = true;
      } else if (w[k] < m.golv - 1e-9 && m.golv * ager.length <= summa) {
        fast.set(k, m.golv);
        andrat = true;
      }
    }
    if (!andrat) break;
  }
  ager.forEach((r, k) => (ut[r.i] = Math.round(w[k] * 10) / 10));
  return ut;
}

/** Spearmans rangkorrelation mellan två serier (lika rang vid lika värden). */
export function spearman(x: number[], y: number[]): number | null {
  const n = x.length;
  if (n < 4) return null;
  const rang = (v: number[]) => {
    const ordn = v.map((val, i) => ({ val, i })).sort((a, b) => a.val - b.val);
    const r = new Array<number>(n);
    for (let i = 0; i < n; ) {
      let j = i;
      while (j + 1 < n && ordn[j + 1].val === ordn[i].val) j++;
      const medel = (i + j) / 2 + 1;
      for (let k = i; k <= j; k++) r[ordn[k].i] = medel;
      i = j + 1;
    }
    return r;
  };
  const rx = rang(x);
  const ry = rang(y);
  const mx = rx.reduce((s, v) => s + v, 0) / n;
  const my = ry.reduce((s, v) => s + v, 0) / n;
  let t = 0;
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < n; i++) {
    t += (rx[i] - mx) * (ry[i] - my);
    sx += (rx[i] - mx) ** 2;
    sy += (ry[i] - my) ** 2;
  }
  return sx && sy ? t / Math.sqrt(sx * sy) : null;
}

/** Vikten i dag, uppskattad: filens vikt framräknad med kursen från dagen vikterna lämnades till senaste kurs, och
 *  skalad så att summan är densamma som i filen. Saknas kurser gäller filens vikt. */
function viktIdag(innehav: Innehav[], per: Date | null, filer: Kursfil[]): Map<string, number | null> {
  const till = filer[filer.length - 1];
  const bas = per ? [...filer].reverse().find((f) => f.data.datum <= per) : undefined;
  const ut = new Map<string, number | null>();
  const ra = innehav.map((i) => {
    const v = i.data.vikt;
    if (v == null || v <= 0) return { i, v: v ?? null, w: v ?? null };
    const a = bas ? iKronor(bas, i.data.bolag_id) : null;
    const b = till ? iKronor(till, i.data.bolag_id) : null;
    return { i, v, w: a && b ? v * (b / a) : v };
  });
  const summaV = ra.reduce((s, x) => s + (x.v ?? 0), 0);
  const summaW = ra.reduce((s, x) => s + (x.w ?? 0), 0);
  const k = summaW > 0 ? summaV / summaW : 1;
  for (const x of ra) ut.set(x.i.data.bolag_id, x.w == null ? null : Math.round(x.w * k * 100) / 100);
  return ut;
}

/** Portföljen där min nästa bedömning av innehavet skrivs: den egna när portföljen har en egen bedömning av bolaget,
 *  annars den den ärver från (bedomsI – PA för ett bolag som PA och PA-Mini båda äger). Raden Övertygelse och
 *  risk/reward i anteckningarna (src/lib/anteckningsbedomning.ts) och talet Bedömning på bolagssidan använder den. */
export const bedomsPlats = (r: Rad): string => (r.bedomning && r.bedomning.data.portfolj === r.portfolj ? r.portfolj : r.bedomsI);

let cache: Promise<Konstruktion> | null = null;

export function konstruktion(): Promise<Konstruktion> {
  if (!cache) cache = rakna();
  return cache;
}

async function rakna(): Promise<Konstruktion> {
  const d = await data();
  const k = await konfig();
  const filer = await kursfiler();
  const band: Band[] = [...k.band].sort((a, b) => b.fran - a.fran).map((b, index) => ({ ...b, index }));
  const namn = {
    vardedrivare: new Map(k.vardedrivare.map((x) => [x.id, x.namn])),
    faktorer: new Map(k.faktorer.map((x) => [x.id, x.namn])),
    korgar: new Map(k.korgar.map((x) => [x.id, x.namn])),
  };
  const korta = {
    vardedrivare: new Map(k.vardedrivare.map((x) => [x.id, x.kort ?? x.namn])),
    faktorer: new Map(k.faktorer.map((x) => [x.id, x.kort ?? x.namn])),
    korgar: new Map(k.korgar.map((x) => [x.id, x.kort ?? x.namn])),
  };
  const affarer = urAffarerna(d);
  const nu = new Date();
  const bedomningar = d.dagbok
    .filter((p) => p.data.typ === 'bedomning' && p.data.bolag[0] && p.data.portfolj)
    .sort((a, b) => b.data.datum.getTime() - a.data.datum.getTime() || b.data.skriven.getTime() - a.data.skriven.getTime());
  // Värdedrivarna i en nyinvestering (beslutet eller en komplettering) är också min bedömning – den senaste gäller.
  const vdBeslut = d.dagbok
    .filter((p) => (p.data.typ === 'beslut' || p.data.typ === 'komplettering') && p.data.vardedrivare.length && p.data.bolag[0] && p.data.portfolj)
    .sort((a, b) => b.data.datum.getTime() - a.data.datum.getTime() || b.data.skriven.getTime() - a.data.skriven.getTime());

  const portfoljer: PortfoljVy[] = [];
  for (const p of d.portfoljer) {
    if (p.data.avslutad) continue;
    const innehav = d.innehav.filter((i) => i.data.portfolj === p.id && !i.data.salt);
    const vikter = viktIdag(innehav, p.data.per ?? null, filer);
    // En portfölj kan ha sina bedömningar från en annan (bedomning_fran – PA-Mini från PA): för ett innehav utan egen
    // bedömning eller egna affärer med övertygelse gäller den portföljens. En egen går alltid före.
    const fran = p.data.bedomning_fran && p.data.bedomning_fran !== p.id ? p.data.bedomning_fran : null;
    const franNamn = fran ? (d.portfoljer.find((x) => x.id === fran)?.data.namn ?? fran) : null;
    const iFran = new Set(fran ? d.innehav.filter((i) => i.data.portfolj === fran && !i.data.salt).map((i) => i.data.bolag_id) : []);
    const rader: Rad[] = innehav.map((i) => {
      const id = i.data.bolag_id;
      const bed =
        bedomningar.find((b) => b.data.bolag[0] === id && b.data.portfolj === p.id) ??
        (fran ? bedomningar.find((b) => b.data.bolag[0] === id && b.data.portfolj === fran) : null) ??
        null;
      const egenAff = affarer.get(`${id}:${p.id}`);
      const arvAff = fran ? affarer.get(`${id}:${fran}`) : undefined;
      const aff = egenAff || arvAff ? { overtygelse: egenAff?.overtygelse ?? arvAff?.overtygelse ?? null, riskReward: egenAff?.riskReward ?? arvAff?.riskReward ?? null } : undefined;
      const iPf = (b: DagbokPost) => (b.data.portfolj !== p.id && franNamn ? ` i ${franNamn}` : '');
      const bedKalla = (b: DagbokPost): Kalla => ({ typ: 'bedomning', id: b.id, datum: b.data.datum, href: `/dagbok/#${b.id}`, text: `bedömning ${kort(b.data.datum)}${iPf(b)}` });
      // Den senaste bedömningen gäller – på sajten eller i en affär. Samma dag: bedömningen.
      const valj = (b: number | null | undefined, a: (Kalla & { varde: number }) | null | undefined): { varde: number | null; kalla: Kalla | null } => {
        if (bed && b != null && (!a || bed.data.datum.getTime() >= a.datum.getTime())) return { varde: b, kalla: bedKalla(bed) };
        if (a) return { varde: a.varde, kalla: a };
        return { varde: null, kalla: null };
      };
      const o = valj(bed?.data.overtygelse, aff?.overtygelse);
      const r = valj(bed?.data.risk_reward, aff?.riskReward);
      const utkast = k.utkast[id];
      const harTaggar = Boolean(bed && (bed.data.korg || bed.data.vardedrivare.length || bed.data.faktorer.length));
      // Värdedrivarna: den senaste av bedömningen och nyinvesteringen (beslutet eller kompletteringen).
      const vdAffar =
        vdBeslut.find((b) => b.data.bolag[0] === id && b.data.portfolj === p.id) ??
        (fran ? vdBeslut.find((b) => b.data.bolag[0] === id && b.data.portfolj === fran) : null) ??
        null;
      const vdBed = bed && bed.data.vardedrivare.length ? bed : null;
      const vdKalla = vdAffar && (!vdBed || vdAffar.data.datum.getTime() >= vdBed.data.datum.getTime()) ? vdAffar : vdBed;
      // Finns Claudes utkast för korg och faktorer står raden kvar som utkast tills jag sparat en bedömning – också när
      // värdedrivarna är mina ur nyinvesteringen.
      const taggKalla: Rad['taggKalla'] = harTaggar ? 'bedomning' : utkast ? 'utkast' : vdKalla ? 'bedomning' : null;
      const poang = o.varde != null && r.varde != null ? o.varde * r.varde : null;
      const senast = [o.kalla?.datum, r.kalla?.datum].filter((x): x is Date => Boolean(x)).sort((a, b) => a.getTime() - b.getTime())[0] ?? null;
      return {
        innehav: i,
        id,
        namn: i.data.bolag,
        portfolj: p.id,
        viktFil: i.data.vikt,
        vikt: vikter.get(id) ?? null,
        overtygelse: o.varde,
        overtygelseKalla: o.kalla,
        riskReward: r.varde,
        riskRewardKalla: r.kalla,
        poang,
        band: bandFor(poang, band),
        malvikt: null,
        avvikelse: null,
        korg: (harTaggar ? bed!.data.korg : utkast?.korg) ?? null,
        vardedrivare: vdKalla ? vdKalla.data.vardedrivare : harTaggar ? bed!.data.vardedrivare : (utkast?.vardedrivare ?? []),
        faktorer: harTaggar ? bed!.data.faktorer : (utkast?.faktorer ?? []),
        taggKalla,
        bedomning: bed,
        alder: senast ? Math.round((nu.getTime() - senast.getTime()) / 86400000) : null,
        bedomsI: fran && iFran.has(id) ? fran : p.id,
      };
    });
    const mal = malvikter(rader, k.modell);
    rader.forEach((r, i) => {
      r.malvikt = mal[i];
      r.avvikelse = r.malvikt != null && r.vikt != null ? Math.round((r.vikt - r.malvikt) * 10) / 10 : null;
    });
    const medVikt = rader.filter((r) => r.vikt != null && r.vikt > 0).sort((a, b) => b.vikt! - a.vikt!);
    const bedomda = rader.filter((r) => r.poang != null);
    const saknar = rader.filter((r) => r.poang == null).sort((a, b) => (b.vikt ?? 0) - (a.vikt ?? 0));
    const summaVikt = medVikt.reduce((s, r) => s + r.vikt!, 0);
    const andelar = medVikt.map((r) => r.vikt! / (summaVikt || 1));
    const nEff = andelar.length ? 1 / andelar.reduce((s, a) => s + a * a, 0) : null;
    const topp5 = medVikt.length ? medVikt.slice(0, 5).reduce((s, r) => s + r.vikt!, 0) : null;
    const sorterade = [...medVikt].map((r) => r.vikt!).sort((a, b) => a - b);
    const median = sorterade.length ? (sorterade.length % 2 ? sorterade[(sorterade.length - 1) / 2] : (sorterade[sorterade.length / 2 - 1] + sorterade[sorterade.length / 2]) / 2) : null;
    const viktade = bedomda.filter((r) => r.vikt != null && r.vikt > 0);
    const sp = spearman(
      viktade.map((r) => r.vikt!),
      viktade.map((r) => r.poang!),
    );

    // Exponeringar: summan av vikten för innehaven som bär varje faktor, värdedrivare, korg och sektor.
    const exponering = (lista: { id: string; namn: string }[], av: (r: Rad) => string[], tak?: number, varning?: number): Exponering[] =>
      lista
        .map((x) => {
          const bolag = medVikt.filter((r) => av(r).includes(x.id)).map((r) => ({ id: r.id, namn: r.namn, vikt: r.vikt! }));
          const vikt = bolag.reduce((s, b) => s + b.vikt, 0);
          const niva: Exponering['niva'] = tak != null && vikt > tak ? 'over' : varning != null && vikt > varning ? 'varning' : 'ok';
          return { id: x.id, namn: x.namn, vikt: Math.round(vikt * 10) / 10, antal: bolag.length, bolag, niva };
        })
        .filter((x) => x.antal > 0)
        .sort((a, b) => b.vikt - a.vikt);
    const faktorer = exponering(k.faktorer, (r) => r.faktorer, k.balans.faktor_tak, k.balans.faktor_varning);
    const vardedrivare = exponering(k.vardedrivare, (r) => r.vardedrivare);
    const korgar = exponering(k.korgar, (r) => (r.korg ? [r.korg] : []));
    const sektorNamn = (s: string) => s.split(/\s[–-]\s/)[0].trim();
    const sektorLista = [...new Set(medVikt.map((r) => sektorNamn(r.innehav.data.sektor)))].map((s) => ({ id: s, namn: s }));
    const sektorer = exponering(sektorLista, (r) => [sektorNamn(r.innehav.data.sektor)]);
    const utanTagg = medVikt.filter((r) => !r.faktorer.length);
    if (utanTagg.length) {
      const vikt = utanTagg.reduce((s, r) => s + r.vikt!, 0);
      faktorer.push({ id: 'ingen', namn: 'Ingen faktor angiven', vikt: Math.round(vikt * 10) / 10, antal: utanTagg.length, bolag: utanTagg.map((r) => ({ id: r.id, namn: r.namn, vikt: r.vikt! })), niva: 'ok' });
    }

    // Flaggor: det som avviker från reglerna.
    const flaggor: Flagga[] = [];
    const pNamn = p.data.namn;
    const skriv = (r: Rad) => `/dagbok/skriv/?typ=bedomning&bolag=${encodeURIComponent(r.id)}&portfolj=${encodeURIComponent(p.id)}`;
    if (saknar.length)
      flaggor.push({
        typ: 'saknas',
        klass: 'bevaka',
        text: `${saknar.length} innehav i ${pNamn} saknar övertygelse eller risk/reward – ${saknar
          .slice(0, 6)
          .map((r) => r.namn)
          .join(', ')}${saknar.length > 6 ? ' …' : ''}.`,
        href: `/dagbok/skriv/?typ=bedomning&portfolj=${encodeURIComponent(p.id)}&ko=1`,
      });
    for (const r of bedomda) {
      if (r.vikt == null) continue;
      if (r.malvikt === 0 && r.vikt > 0)
        flaggor.push({ typ: 'ager-inte', klass: 'varning', text: `${r.namn}: poäng ${r.poang} (övertygelse ${r.overtygelse} × risk/reward ${r.riskReward}) är under gränsen för att ägas – vikten är ${pe(r.vikt)}.`, href: skriv(r), bolag: r.id });
      else if (r.avvikelse != null && r.avvikelse > k.modell.avvikelse_flagga)
        flaggor.push({ typ: 'over', klass: 'bevaka', text: `${r.namn}: ${pe(r.vikt)} mot målvikten ${pe(r.malvikt)} – ${pe(r.avvikelse, true)} för mycket.`, href: `/bolag/${r.id}/`, bolag: r.id });
      else if (r.avvikelse != null && r.avvikelse < -k.modell.avvikelse_flagga)
        flaggor.push({ typ: 'under', klass: 'bevaka', text: `${r.namn}: ${pe(r.vikt)} mot målvikten ${pe(r.malvikt)} – ${pe(-r.avvikelse, true)} för lite.`, href: `/bolag/${r.id}/`, bolag: r.id });
    }
    for (const r of medVikt)
      if (r.vikt! > k.balans.storsta_tak) flaggor.push({ typ: 'storsta', klass: 'bevaka', text: `${r.namn} väger ${pe(r.vikt)} – över ${grans(k.balans.storsta_tak)}: se över bull- och bear-värdena; trimma bara om risk/reward fallit.`, href: `/bolag/${r.id}/`, bolag: r.id });
    for (const f of faktorer)
      if (f.niva === 'over') flaggor.push({ typ: 'faktor', klass: 'varning', text: `${pe(f.vikt)} av ${pNamn} beror på ${iMening(f.namn)} (${f.antal} innehav) – taket är ${grans(k.balans.faktor_tak)}.` });
      else if (f.niva === 'varning') flaggor.push({ typ: 'faktor', klass: 'bevaka', text: `${pe(f.vikt)} av ${pNamn} beror på ${iMening(f.namn)} (${f.antal} innehav) – nära taket ${grans(k.balans.faktor_tak)}.` });
    if (topp5 != null && topp5 > k.balans.topp5_tak) flaggor.push({ typ: 'topp5', klass: 'bevaka', text: `De fem största i ${pNamn} väger ${pe(topp5)} – över ${grans(k.balans.topp5_tak)}.` });
    if (nEff != null && nEff < k.balans.n_eff_min) flaggor.push({ typ: 'n-eff', klass: 'bevaka', text: `Effektivt antal innehav i ${pNamn} är ${nEff.toFixed(1).replace('.', ',')} – under ${k.balans.n_eff_min}: vikten sitter i få bolag.` });
    const breda = vardedrivare.filter((v) => v.vikt >= 5).length;
    if (medVikt.length && breda < k.balans.drivare_min) flaggor.push({ typ: 'drivare', klass: 'bevaka', text: `Bara ${breda} värdedrivare bär minst 5 % av ${pNamn} – målet är ${k.balans.drivare_min} olika.` });
    const utkastTaggar = medVikt.filter((r) => r.taggKalla === 'utkast').length;
    if (utkastTaggar) flaggor.push({ typ: 'utkast', klass: 'info', text: `Värdedrivare och faktorer för ${utkastTaggar} innehav i ${pNamn} är Claudes utkast – bekräfta eller ändra dem i en bedömning.`, href: `/dagbok/skriv/?typ=bedomning&portfolj=${encodeURIComponent(p.id)}&ko=1&alla=1` });

    const celler: Rad[][][] = Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => []));
    for (const r of bedomda) celler[r.overtygelse!][r.riskReward!].push(r);
    for (const rad of celler) for (const c of rad) c.sort((a, b) => (b.vikt ?? 0) - (a.vikt ?? 0));
    const per = p.data.per ?? null;
    portfoljer.push({
      portfolj: p,
      rader: rader.sort((a, b) => (b.vikt ?? -1) - (a.vikt ?? -1) || a.namn.localeCompare(b.namn, 'sv')),
      medVikt,
      bedomda,
      saknar,
      summaVikt,
      nEff,
      topp5,
      storsta: medVikt[0] ?? null,
      spearman: sp,
      toppMedian: median && medVikt.length ? medVikt[0].vikt! / median : null,
      faktorer,
      vardedrivare,
      korgar,
      sektorer,
      flaggor,
      utkastTaggar,
      affarerEfterPer: per ? d.beslut.filter((b) => b.data.portfolj === p.id && b.data.datum > per).length : 0,
      celler,
    });
  }
  return { konfig: k, band, portfoljer, senasteKurs: filer[filer.length - 1]?.data.datum ?? null, namn, kort: korta };
}

/** Ett namn mitt i en mening: liten begynnelsebokstav, utom för förkortningar ("AI- och datacenter…"). */
export function iMening(s: string): string {
  return s.length > 1 && s[1] === s[1].toLowerCase() && s[1] !== s[1].toUpperCase() ? s[0].toLowerCase() + s.slice(1) : s;
}

/** En gräns i procent utan onödiga decimaler: "25 %", "1,5 %". */
export function grans(x: number): string {
  return `${x.toLocaleString('sv-SE', { maximumFractionDigits: 1 })} %`;
}

/** "6,9 %" (tecken = true ger "+2,0 %" / "−1,5 %"). */
export function pe(x: number | null | undefined, tecken = false): string {
  if (x == null) return '–';
  const s = Math.abs(x).toLocaleString('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return `${tecken ? (x > 0 ? '+' : x < 0 ? '−' : '') : x < 0 ? '−' : ''}${s} %`;
}
