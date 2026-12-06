// Möjlighetstavlan: innehaven – och bolag på analyslistan och sålda innehav som har en kurs och en målkurs –
// rangordnade efter omvärderingen: förväntad avkastning per år = avkastningskravet + omvärderingen. Inga sannolikheter:
// siffrorna är mina basfall. Samma uppdelning som risk/reward-grafen i förstudierna och djupdykningarna.
//
//   avkastningskravet  kravet på eget kapital ur WACC (mojligheter/regler.yaml, i dag 8 %) och bolagets skuldsättning:
//                      (WACC − D/V × låneräntan × (1 − skatten)) / (1 − D/V), D/V = nettoskulden / (börsvärdet +
//                      nettoskulden) ur nyckeltalen – det värdet växer med när kursen redan står på värdet. Satt
//                      direkt (krav_bolag i reglerna, annars krav_direkt) när D/V är okänt eller utanför gränserna
//                      (banker, fastighets- och investmentbolag);
//   omvärdering        att kursen går mot värdet per aktie i dag – målkursen – utslaget på horisonten: förväntad
//                      avkastning per år minus kravet. Utan målkurs: inga siffror;
//   förväntad          (1 + kravet) × (värdet / kursen)^(1 / horisont) − 1, per år.
//
// Ribban för en ny idé: en positiv omvärdering, och minst det sämsta innehavets. Allt räknas vid bygget.
import { getCollection, type CollectionEntry } from 'astro:content';
import { data, url } from './data';
import { kursfiler, senasteKurs, kronorPer, type Kurs, type Kursfil } from './kurser';
import { allaMalkurser, MALKURS_KALLA, type Malkurs } from './oversyn';
import { konstruktion, spearman, type Korg } from './konstruktion';
import { analyslista, paListan, iDjupanalys } from './analyslista';
import { salda } from './salda';

export type Regler = CollectionEntry<'mojligheter'>['data'];

export type Mojlighet = {
  id: string;
  namn: string;
  /** Portföljen för ett innehav; null för en kandidat. */
  portfolj: string | null;
  slag: 'innehav' | 'kandidat';
  /** Varför en kandidat står här: analyslistan (med steget) eller ett sålt innehav. */
  kandidat: string | null;
  /** Portföljerna där bolaget ägs i dag (för kandidaterna). */
  ags: string[];
  kurs: Kurs | null;
  kursDag: Date | null;
  /** Målkursen – värdet per aktie – i sin valuta, och omräknad till kursens valuta. */
  malkurs: Malkurs | null;
  varde: number | null;
  uppsida: number | null;
  /** Avkastningskravet på eget kapital, procent per år. */
  krav: number;
  /** Var kravet kommer ifrån: ur WACC och D/V, eller satt direkt (med skälet). */
  kravKalla: { typ: 'wacc'; dv: number } | { typ: 'direkt'; skal: string };
  /** Procent per år: förväntad avkastning minus kravet. */
  omvardering: number | null;
  forvantad: number | null;
  korg: Korg | null;
  vikt: number | null;
  malvikt: number | null;
  overtygelse: number | null;
  riskReward: number | null;
  /** Under avkastningskravet (negativ omvärdering) eller hög omvärdering under målvikten. */
  flagga: 'under' | 'oka' | null;
  /** Rapporterade nyckeltal (R12) som stöd när målkursen ska sättas. */
  nyckeltal: { omsattning: number | null; eps: number | null; direkt: number | null; roe: number | null; pe: number | null; period: string | null } | null;
  /** Bedömningen förifylld – där målkursen sätts. */
  skriv: string;
};

export type PortfoljTavla = {
  id: string;
  namn: string;
  rader: Mojlighet[];
  /** Rader utan kurs (kan inte räknas). */
  utanKurs: Mojlighet[];
  /** Viktade snitt över innehaven med målkurs: förväntad avkastning, kravet och omvärderingen; hur stor del av vikten de är. */
  viktad: number | null;
  viktadKrav: number | null;
  viktadOmv: number | null;
  egnaVikt: number | null;
  egnaMalkurs: number;
  /** Det sämsta innehavet med målkurs – lägst omvärdering. */
  samsta: Mojlighet | null;
  /** Rangkorrelationen mellan vikt och omvärdering (innehav med målkurs, minst sex). */
  rho: number | null;
};

export type Tavla = {
  regler: Regler;
  portfoljer: PortfoljTavla[];
  /** Kandidater med målkurs och kurs – de räknas och rangordnas. */
  kandidater: Mojlighet[];
  /** Kandidater utan egna siffror eller utan kurs – bara uppräknade. */
  kandidaterUtan: Mojlighet[];
  senasteKurs: Date | null;
  /** Skalan för staplarna, gemensam för hela sidan: lägsta och högsta procent per år. */
  skala: { min: number; max: number };
};

export async function regler(): Promise<Regler> {
  const r = (await getCollection('mojligheter')).find((x) => x.id === 'mojligheter');
  if (!r) throw new Error('mojligheter/regler.yaml saknas');
  return r.data;
}

/** Ett belopp i en annan valuta med växelkurserna i kursfilen (GBX = pence). */
function iValuta(belopp: number, fran: string, till: string, fil: Kursfil): number | null {
  const f = fran.toUpperCase();
  const t = till.toUpperCase();
  if (f === t) return belopp;
  const a = kronorPer(fil, f);
  const b = kronorPer(fil, t);
  return a == null || b == null ? null : (belopp * a) / b;
}

/** Avkastningskravet på eget kapital (procent) ur WACC och D/V – samma formel som DCF:n (src/lib/dcf.ts). */
export function kravUrWacc(dv: number, r: Pick<Regler, 'wacc' | 'laneranta' | 'skatt'>): number {
  return (r.wacc - dv * r.laneranta * (1 - r.skatt / 100)) / (1 - dv);
}

/** Förväntad avkastning per år och omvärderingen (procent) ur kravet, värdet och kursen. Utan värde: inga siffror. */
export function rakna(krav: number, varde: number | null, kurs: number | null, r: Pick<Regler, 'horisont' | 'malkursen'>) {
  const k = krav / 100;
  if (kurs == null || kurs <= 0 || varde == null || varde <= 0) return { omvardering: null, forvantad: null };
  const idag = r.malkursen === 'om-ett-ar' ? varde / (1 + k) : varde;
  const forvantad = ((1 + k) * Math.pow(idag / kurs, 1 / r.horisont) - 1) * 100;
  return { omvardering: forvantad - krav, forvantad };
}

let cache: Promise<Tavla> | null = null;
export function tavla(): Promise<Tavla> {
  if (!cache) cache = bygg();
  return cache;
}

async function bygg(): Promise<Tavla> {
  const R = await regler();
  const d = await data();
  const K = await konstruktion();
  const filer = await kursfiler();
  const senaste = filer.at(-1) ?? null;
  const malkurser = await allaMalkurser();
  const nyckeltal = new Map((await getCollection('nyckeltal')).map((x) => [x.id, x.data as Record<string, any>]));
  const namnFor = new Map(d.innehav.map((i) => [i.data.bolag_id, i.data.bolag]));
  const agsI = (id: string) => d.portfoljer.filter((p) => d.innehav.some((i) => i.data.portfolj === p.id && i.data.bolag_id === id && !i.data.salt)).map((p) => p.id);

  // Avkastningskravet per bolag: satt direkt i reglerna, annars ur WACC och D/V (nyckeltalen), annars satt direkt.
  const [dvLag, dvHog] = R.dv_granser;
  function kravFor(id: string): { krav: number; kalla: Mojlighet['kravKalla'] } {
    const satt = R.krav_bolag[id];
    if (typeof satt === 'number') return { krav: satt, kalla: { typ: 'direkt', skal: 'satt för bolaget i reglerna' } };
    const nt = nyckeltal.get(id);
    const bv = nt?.varderingen?.borsvarde;
    const nd = nt?.r12?.nettoskuld;
    // Börsdata anger nettoskulden 0 för banker och försäkringsbolag – det är en lucka, inte en skuldfri balansräkning.
    if (typeof bv !== 'number' || typeof nd !== 'number' || !(bv > 0) || nd === 0)
      return { krav: R.krav_direkt, kalla: { typ: 'direkt', skal: 'nettoskulden saknas (bank, försäkring eller okänd)' } };
    if (bv + nd <= 0) return { krav: R.krav_direkt, kalla: { typ: 'direkt', skal: 'nettokassan större än börsvärdet' } };
    const dv = nd / (bv + nd);
    if (dv < dvLag || dv > dvHog)
      return { krav: R.krav_direkt, kalla: { typ: 'direkt', skal: `D/V ${Math.round(dv * 100)} % – skulden är rörelsen eller ovanlig` } };
    return { krav: kravUrWacc(dv, R), kalla: { typ: 'wacc', dv } };
  }

  async function rad(
    id: string,
    namn: string,
    portfolj: string | null,
    slag: Mojlighet['slag'],
    extra: { korg: Korg | null; vikt?: number | null; malvikt?: number | null; overtygelse?: number | null; riskReward?: number | null; kandidat?: string | null },
  ): Promise<Mojlighet> {
    const sk = await senasteKurs(id);
    const mk = malkurser.find((m) => m.bolag === id) ?? null;
    const kr = kravFor(id);
    const varde = mk && sk ? iValuta(mk.kurs, mk.valuta, sk.kurs.valuta, sk.fil) : null;
    const r = rakna(kr.krav, varde, sk?.kurs.kurs ?? null, R);
    const nt = nyckeltal.get(id);
    const tal = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
    return {
      id,
      namn,
      portfolj,
      slag,
      kandidat: extra.kandidat ?? null,
      ags: agsI(id),
      kurs: sk?.kurs ?? null,
      kursDag: sk?.fil.data.datum ?? null,
      malkurs: mk,
      varde,
      uppsida: varde != null && sk ? (varde / sk.kurs.kurs - 1) * 100 : null,
      krav: kr.krav,
      kravKalla: kr.kalla,
      omvardering: r.omvardering,
      forvantad: r.forvantad,
      korg: extra.korg,
      vikt: extra.vikt ?? null,
      malvikt: extra.malvikt ?? null,
      overtygelse: extra.overtygelse ?? null,
      riskReward: extra.riskReward ?? null,
      flagga: null,
      nyckeltal: nt
        ? {
            omsattning: tal(nt.r12?.omsattning_tillvaxt),
            eps: tal(nt.r12?.eps_tillvaxt),
            direkt: tal(nt.varderingen?.direktavkastning),
            roe: tal(nt.varderingen?.roe),
            pe: tal(nt.varderingen?.p_e),
            period: typeof nt.period === 'string' ? nt.period : null,
          }
        : null,
      skriv: portfolj ? url.skriv({ typ: 'bedomning', bolag: id, portfolj }) : url.skriv({ typ: 'pipeline', bolag: id }),
    };
  }

  // Rangordningen: omvärderingen – avkastningen utöver bolagets eget krav – så att skulden inte lyfter ett bolag.
  const ordning = (a: Mojlighet, b: Mojlighet) =>
    (b.omvardering ?? -Infinity) - (a.omvardering ?? -Infinity) || (b.forvantad ?? -Infinity) - (a.forvantad ?? -Infinity) || a.namn.localeCompare(b.namn, 'sv');

  const portfoljer: PortfoljTavla[] = [];
  for (const vy of K.portfoljer) {
    if (vy.portfolj.data.avslutad) continue;
    const alla: Mojlighet[] = [];
    for (const r of vy.rader)
      alla.push(
        await rad(r.id, r.namn, vy.portfolj.id, 'innehav', {
          korg: r.korg,
          vikt: r.vikt,
          malvikt: r.malvikt,
          overtygelse: r.overtygelse,
          riskReward: r.riskReward,
        }),
      );
    for (const m of alla) {
      if (m.omvardering == null) continue;
      if (m.omvardering < 0) m.flagga = 'under';
      else if (m.omvardering >= 4 && m.malvikt != null && m.vikt != null && m.vikt < m.malvikt - 1) m.flagga = 'oka';
    }
    const rader = alla.filter((m) => m.forvantad != null).sort(ordning);
    const utanKurs = alla.filter((m) => m.forvantad == null);
    const medVikt = rader.filter((m) => m.vikt != null && m.vikt > 0);
    const summa = medVikt.reduce((s, m) => s + m.vikt!, 0);
    const snitt = (f: (m: Mojlighet) => number) => (summa ? medVikt.reduce((s, m) => s + m.vikt! * f(m), 0) / summa : null);
    const viktad = snitt((m) => m.forvantad!);
    const viktadKrav = snitt((m) => m.krav);
    const viktadOmv = snitt((m) => m.omvardering!);
    const allaVikt = alla.filter((m) => m.vikt != null && m.vikt > 0).reduce((s, m) => s + m.vikt!, 0);
    const medMalkurs = rader;
    const samsta = medMalkurs.length ? medMalkurs.reduce((a, b) => (b.omvardering! < a.omvardering! ? b : a)) : null;
    const forRho = medMalkurs.filter((m) => m.vikt != null);
    portfoljer.push({
      id: vy.portfolj.id,
      namn: vy.portfolj.data.namn,
      rader,
      utanKurs,
      viktad,
      viktadKrav,
      viktadOmv,
      egnaVikt: allaVikt ? summa / allaVikt : null,
      egnaMalkurs: rader.length,
      samsta,
      rho: forRho.length >= 6 ? spearman(forRho.map((m) => m.vikt!), forRho.map((m) => m.omvardering!)) : null,
    });
  }

  // Kandidaterna: bolag på analyslistan (på listan eller i djupanalys) och sålda innehav som fortfarande följs.
  const kandidater = new Map<string, Mojlighet>();
  const lista = await analyslista();
  for (const x of [...iDjupanalys(lista), ...paListan(lista)]) {
    if (kandidater.has(x.id)) continue;
    const korg = K.konfig.utkast[x.id]?.korg ?? null;
    kandidater.set(x.id, await rad(x.id, namnFor.get(x.id) ?? x.namn, null, 'kandidat', { korg, kandidat: x.steg === 'djup' ? 'Djupanalys' : 'Analyslistan' }));
  }
  for (const s of await salda()) {
    if (s.lage === 'slappt' || kandidater.has(s.id) || agsI(s.id).length === d.portfoljer.filter((p) => !p.data.avslutad).length) continue;
    const pf = d.portfoljer.find((p) => p.id === s.portfolj)?.data.namn ?? s.portfolj;
    const korg = K.konfig.utkast[s.id]?.korg ?? null;
    kandidater.set(s.id, await rad(s.id, s.namn, null, 'kandidat', { korg, kandidat: `Såld ur ${pf}` }));
  }
  const kand = [...kandidater.values()];
  const medSiffror = (m: Mojlighet) => m.forvantad != null;

  // En gemensam skala för staplarna: från det lägsta (negativ omvärdering) till det högsta.
  const allaRader = [...portfoljer.flatMap((p) => p.rader), ...kand.filter(medSiffror)];
  const lag = Math.min(0, ...allaRader.map((m) => Math.min(m.omvardering ?? 0, m.forvantad ?? 0)));
  const hog = Math.max(R.wacc, ...allaRader.map((m) => Math.max(m.forvantad ?? 0, m.krav + Math.max(0, m.omvardering ?? 0))));
  return {
    regler: R,
    portfoljer,
    kandidater: kand.filter(medSiffror).sort(ordning),
    kandidaterUtan: kand.filter((k) => !medSiffror(k)),
    senasteKurs: senaste?.data.datum ?? null,
    skala: { min: Math.floor(lag / 5) * 5, max: Math.ceil(hog / 5) * 5 },
  };
}

export { MALKURS_KALLA };
