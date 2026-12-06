// Klustren på bevakningslistan (bevakningslista/kluster.yaml, sedan 5 december 2026): grupper av bolag med samma
// ekonomi – innehaven och bolagen på listan – som går att jämföra på värdering, tillväxt och ROIC. Sidan
// /bevakningslista/?visa=kluster visar dem, med exponeringen per portfölj, medianerna och en graf per kluster;
// bolagssidan visar vilka kluster bolaget står i. Ett bolag står i högst två kluster. Bara läsning: filen ändras i chatten.
// Fälten i bevakningslista/_om-bevakningslistan.md.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import YAML from 'yaml';
import { data } from './data';
import { bevakningslista } from './bevakningslista';
import type { Kursdata, Niva, Roll } from './bevakningslista';
import { bbg, finansEllerFastighet, type BbgTal } from './bloomberg';
import type { Punkt } from '../components/Spridning.astro';

export type Klustergrupp = { id: string; namn: string };
export type Kluster = {
  id: string;
  namn: string;
  grupp: string;
  /** Faktorn i Portföljkonstruktion klustret hänger på (konstruktion/regler.yaml), och dess namn. */
  faktor: string | null;
  faktorNamn: string | null;
  fraga: string | null;
  indikator: string | null;
  /** false för kluster där P/E och ROIC inte säger något (banker, kredit, fastigheter, investmentbolag). */
  graf: boolean;
  /** Bolagen som syns: de som ägs i någon portfölj eller står på listan nu, i filens ordning. */
  bolag: string[];
  /** Bolagen i filen som inte syns (borttagna, sålda eller okända). */
  dolda: string[];
};
export type Klusterfil = { datum: string | null; grupper: Klustergrupp[]; kluster: Kluster[] };

type Rå = { datum?: unknown; grupper?: { id: string; namn: string }[]; kluster?: Record<string, Record<string, unknown>> } | null;
const lasYaml = (...del: string[]): unknown => {
  try {
    return YAML.parse(readFileSync(join(process.cwd(), ...del), 'utf-8'));
  } catch {
    return null;
  }
};

let cache: Klusterfil | null = null;

/** Klustren med bolagen som syns på sajten nu. */
export async function klusterfil(): Promise<Klusterfil> {
  if (cache) return cache;
  const ra = lasYaml('bevakningslista', 'kluster.yaml') as Rå;
  const reg = lasYaml('konstruktion', 'regler.yaml') as { faktorer?: { id: string; namn: string }[] } | null;
  const faktorer = new Map((reg?.faktorer ?? []).map((f) => [f.id, f.namn]));
  const d = await data();
  const L = await bevakningslista();
  const synliga = new Set([...d.innehav.filter((i) => !i.data.salt).map((i) => i.data.bolag_id), ...L.lista.map((b) => b.id)]);
  const kluster: Kluster[] = Object.entries(ra?.kluster ?? {}).map(([id, k]) => {
    const alla = Array.isArray(k.bolag) ? (k.bolag as unknown[]).filter((x): x is string => typeof x === 'string') : [];
    const faktor = typeof k.faktor === 'string' ? k.faktor : null;
    return {
      id,
      namn: String(k.namn ?? id),
      grupp: String(k.grupp ?? ''),
      faktor,
      faktorNamn: faktor ? (faktorer.get(faktor) ?? null) : null,
      fraga: typeof k.fraga === 'string' ? k.fraga : null,
      indikator: typeof k.indikator === 'string' ? k.indikator : null,
      graf: k.graf !== false,
      bolag: alla.filter((b) => synliga.has(b)),
      dolda: alla.filter((b) => !synliga.has(b)),
    };
  });
  const dag = ra?.datum instanceof Date ? ra.datum.toISOString().slice(0, 10) : typeof ra?.datum === 'string' ? ra.datum : null;
  cache = { datum: dag, grupper: ra?.grupper ?? [], kluster };
  return cache;
}

/** Klustren ett bolag står i (högst två), i filens ordning. */
export async function klusterFor(id: string): Promise<Kluster[]> {
  return (await klusterfil()).kluster.filter((k) => k.bolag.includes(id));
}

/** Medianen av talen som finns; null när inget finns. */
export function median(tal: (number | null | undefined)[]): number | null {
  const l = tal.filter((x): x is number => x != null && Number.isFinite(x)).sort((a, b) => a - b);
  if (!l.length) return null;
  const m = Math.floor(l.length / 2);
  return l.length % 2 ? l[m] : (l[m - 1] + l[m]) / 2;
}

/** Adressen till ett kluster på bevakningslistan. */
export const klusterHref = (id: string) => `/bevakningslista/?visa=kluster#k-${id}`;

// ---------- Vyerna Kluster och Tabell (src/components/BevakningVyer.astro) ----------
// fonden och bolagen som delas – aldrig PA eller PA-Mini.

export type VyPortfolj = { id: string; namn: string };
export type VyRad = {
  id: string;
  namn: string;
  href: string | null;
  niva: Niva | null;
  roll: Roll | null;
  /** Portföljerna (bland de som räknas) där bolaget ägs, med vikten. */
  ager: (VyPortfolj & { vikt: number })[];
  bb: BbgTal | null;
  tal: Kursdata | null;
  /** Bank, kredit, försäkring, fastighet eller investmentbolag – FCF-yield säger inget (finansEllerFastighet). */
  finans: boolean;
};
export type KlusterVy = {
  k: Kluster;
  rader: VyRad[];
  exponering: (VyPortfolj & { vikt: number; antal: number })[];
  ager: boolean;
  antalInnehav: number;
  med: { pe: number | null; peMot: number | null; fcf: number | null; roic: number | null; tillv: number | null; utv12: number | null };
  punkter: Punkt[];
  /** FCF-yield mot vinsttillväxten två år framåt – bara i kluster med fler än åtta bolag. */
  punkterFcf: Punkt[];
  /** Bolag som inte ritas i FCF-grafen för att de är finansbolag. */
  finansUtanfor: number;
};
export type TabellRad = VyRad & { kluster: Kluster[]; koppling: string };
export type Vyer = { datum: string | null; kluster: KlusterVy[]; grupper: (Klustergrupp & { kluster: KlusterVy[] })[]; tabell: TabellRad[]; utanKluster: number };

/** P/E i dag mot bolagets egen tioårsmedian, i procent. */
export const peMot = (b: BbgTal | null) => (b?.pe != null && b.peMedian != null && b.peMedian > 0 ? (b.pe / b.peMedian - 1) * 100 : null);
/** Tillväxten de kommande två åren, i procent per år, bara på konsensus: estimatet för räkenskapsår 3 mot räkenskapsår 1
 *  (Bloombergs 3FY och 1FY). Louise 5 december 2026: konsensus framåt är ofta justerade siffror medan Bloombergs historik är
 *  rapporterade, så tillväxt mellan de två blir konstig – därför jämförs aldrig ett estimat med ett utfall här. */
const tvaAr = (fy1: number | null | undefined, fy3: number | null | undefined): number | null =>
  fy1 != null && fy3 != null && fy1 > 0 && fy3 > 0 ? ((fy3 / fy1) ** 0.5 - 1) * 100 : null;
/** Vinst per aktie, tillväxt per år de kommande två åren (konsensus FY1 → FY3). */
export const epsTvaAr = (b: BbgTal | null) => (b ? tvaAr(b.est.eps_1fy, b.est.eps_3fy) : null);
/** Försäljning, tillväxt per år de kommande två åren (konsensus FY1 → FY3). */
export const salesTvaAr = (b: BbgTal | null) => (b ? tvaAr(b.est.sales_1fy, b.est.sales_3fy) : null);
/** Kvalitet + tillväxt: ROIC i snitt plus försäljningstillväxten de kommande två åren (konsensus). */
export const kvTillv = (b: BbgTal | null) => {
  const g = salesTvaAr(b);
  return b?.roicSnitt != null && g != null ? Math.min(60, Math.max(0, b.roicSnitt)) + Math.min(40, Math.max(-10, g)) : null;
};
/** Fler bolag än så i ett kluster: grafen FCF-yield mot tillväxt. */
export const FCF_GRAF_FRAN = 9;

export async function byggVyer(o: {
  portfoljer: VyPortfolj[];
  /** Bolagen som får synas; utan: alla som ägs eller står på listan. */
  synlig?: (id: string) => boolean;
  koppling: (id: string, ager: VyPortfolj[]) => string;
  href: (id: string, ager: VyPortfolj[]) => string | null;
}): Promise<Vyer> {
  const KF = await klusterfil();
  const d = await data();
  const L = await bevakningslista();
  const synlig = o.synlig ?? (() => true);
  const agda = d.innehav.filter((i) => !i.data.salt);
  const bevakad = new Map(L.lista.map((b) => [b.id, b]));
  const innehavNamn = new Map(agda.map((i) => [i.data.bolag_id, i.data.bolag]));
  const vikt = (id: string, p: string): number | null => {
    const i = agda.find((x) => x.data.bolag_id === id && x.data.portfolj === p);
    return i ? (typeof i.data.vikt === 'number' ? i.data.vikt : 0) : null;
  };
  const rad = (id: string): VyRad => {
    const b = bevakad.get(id) ?? null;
    const ager = o.portfoljer.filter((p) => vikt(id, p.id) != null).map((p) => ({ ...p, vikt: vikt(id, p.id) ?? 0 }));
    const namn = innehavNamn.get(id) ?? b?.namn ?? id;
    const sektor = agda.find((x) => x.data.bolag_id === id)?.data.sektor ?? null;
    return { id, namn, href: o.href(id, ager), niva: b?.niva ?? null, roll: b?.roll ?? null, ager, bb: bbg(id), tal: L.innehavTal[id] ?? b?.tal ?? null, finans: finansEllerFastighet(namn, sektor) };
  };
  const kluster: KlusterVy[] = KF.kluster
    .map((k) => {
      const rader = k.bolag
        .filter(synlig)
        .map(rad)
        // Innehaven först (störst vikt först), sedan följ noga och namnen.
        .sort((a, b) => {
          if ((a.ager.length > 0) !== (b.ager.length > 0)) return a.ager.length ? -1 : 1;
          if (a.ager.length) return Math.max(...b.ager.map((x) => x.vikt)) - Math.max(...a.ager.map((x) => x.vikt)) || a.namn.localeCompare(b.namn, 'sv');
          return (a.niva === b.niva ? 0 : a.niva === 'noga' ? -1 : 1) || a.namn.localeCompare(b.namn, 'sv');
        });
      // Exponeringen: summan av innehavens vikter per portfölj – ett bolag i två kluster räknas i båda.
      const exponering = o.portfoljer.map((p) => ({ ...p, vikt: rader.reduce((s, r) => s + (r.ager.find((x) => x.id === p.id)?.vikt ?? 0), 0), antal: rader.filter((r) => r.ager.some((x) => x.id === p.id)).length }));
      const punkter: Punkt[] = k.graf
        ? rader.flatMap((r) => {
            const x = kvTillv(r.bb), y = r.bb?.pe ?? null;
            return x != null && y != null ? [{ id: r.id, namn: r.namn, x, y, grupp: r.ager.length ? 'stor' : 'ovrig', href: r.href ?? '' }] : [];
          })
        : [];
      const punkterFcf: Punkt[] =
        k.graf && rader.length >= FCF_GRAF_FRAN
          ? rader.flatMap((r) => {
              const x = epsTvaAr(r.bb), y = r.bb?.fcfYield ?? null;
              return !r.finans && x != null && y != null ? [{ id: r.id, namn: r.namn, x, y, grupp: r.ager.length ? 'stor' : 'ovrig', href: r.href ?? '' }] : [];
            })
          : [];
      return {
        k,
        rader,
        exponering,
        ager: rader.some((r) => r.ager.length > 0),
        antalInnehav: rader.filter((r) => r.ager.length).length,
        med: {
          pe: median(rader.map((r) => r.bb?.pe)),
          peMot: median(rader.map((r) => peMot(r.bb))),
          fcf: median(rader.map((r) => r.bb?.fcfYield)),
          roic: median(rader.map((r) => r.bb?.roicSnitt)),
          tillv: median(rader.map((r) => epsTvaAr(r.bb))),
          utv12: median(rader.map((r) => r.tal?.utv_12m)),
        },
        punkter,
        punkterFcf,
        finansUtanfor: punkterFcf.length ? rader.filter((r) => r.finans && r.bb).length : 0,
      };
    })
    .filter((x) => x.rader.length > 0);
  const grupper = KF.grupper.map((g) => ({ ...g, kluster: kluster.filter((x) => x.k.grupp === g.id) })).filter((g) => g.kluster.length > 0);
  const klusterAv = new Map<string, Kluster[]>();
  for (const x of kluster) for (const r of x.rader) klusterAv.set(r.id, [...(klusterAv.get(r.id) ?? []), x.k]);
  const ids = [...new Set([...agda.filter((i) => o.portfoljer.some((p) => p.id === i.data.portfolj)).map((i) => i.data.bolag_id), ...L.lista.map((b) => b.id)])].filter(synlig);
  const tabell: TabellRad[] = ids
    .map((id) => {
      const r = rad(id);
      return { ...r, kluster: klusterAv.get(id) ?? [], koppling: o.koppling(id, r.ager) };
    })
    .sort((a, b) => a.namn.localeCompare(b.namn, 'sv'));
  return { datum: KF.datum, kluster, grupper, tabell, utanKluster: tabell.filter((r) => !r.kluster.length).length };
}
