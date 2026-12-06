// Bolagsbilden: den samlade bilden av ett bolag, på ett ställe. Bolagssidan, Alla bolag och kön läser härifrån i
// stället för att räkna var för sig. Varje del räknas fortfarande i sin egen fil – målkursen i oversyn.ts, bedömningen
// i konstruktion.ts, förväntad avkastning i mojligheter.ts, rapporterna i rapportlasning.ts – men det är här de förs
// ihop per bolag. En ny funktion som säger något om ett bolag lämnar det hit, så att det syns på bolagssidan.
import { getCollection } from 'astro:content';
import { data, dagStart, idag, url } from './data';
import { markeringar, bolagskandidater } from './markeringar';
import { analyslista, type ListPost } from './analyslista';
import { moten } from './moten';
import { fragorFor } from './fragor';
import { rapportsidorFor, lastaRapporter, type RapportSida } from './rapportlasning';
import { konstruktion, bedomsPlats } from './konstruktion';
import { tavla, type Mojlighet } from './mojligheter';
import { simuleringsdata, simuleras } from './simulering';
import { advMsek, agarandel as agarandelAv } from './simmotor';
import { gillarFor, type GillarLage } from './gillar';
import { checklistaForBolag, type BolagMotChecklistan } from './checklista';
import { bevakningslista, type Bevakad } from './bevakningslista';
import { arKapitalmarknadsdag } from './kalenderrad';
import { anteckningar, antecknadeNamn, flikNamn } from './anteckningar';
import { arFlik } from './flikar';
import { modellFor, type Modell } from './modeller';

let idCache: string[] | null = null;
/** Bolagen som har en egen sida (/bolag/<id>/): innehaven och bolagen i Beslutsloggen, bolag jag ställt frågor om
 *  (kommenterade markeringar och tankar), bolagen på analyslistan (inte de raderade – ett bolag inlagt två gånger
 *  ska inte bli två sidor), bolag jag mött och bolag som har ett läge eller ett block Gillar · Gillar inte – och bolagen
 *  på bevakningslistan (src/lib/bevakningslista.ts), så att mötena, markeringarna och frågorna om dem samlas på en sida
 *  – och bolagen i mina anteckningar (src/lib/anteckningar.ts, sedan 16 november 2026). */
export async function bolagsidor(): Promise<string[]> {
  if (idCache) return idCache;
  const { innehav, beslut, dagbok } = await data();
  const ids = new Set([...innehav.map((i) => i.data.bolag_id), ...beslut.map((b) => b.data.bolag_id)]);
  for (const m of (await markeringar()).values()) for (const x of m.markeringar) if (x.kommentar) for (const b of x.bolag) ids.add(b);
  for (const p of dagbok) if (p.data.typ === 'tanke') for (const b of p.data.bolag) ids.add(b);
  for (const x of await analyslista()) if (x.steg !== 'raderad') ids.add(x.id);
  for (const m of await moten()) for (const b of m.data.bolag) ids.add(b);
  for (const l of await getCollection('bolagslage')) ids.add(l.data.bolag);
  for (const g of await getCollection('gillar')) ids.add(g.data.bolag);
  for (const b of (await bevakningslista()).lista) ids.add(b.id);
  for (const a of await anteckningar()) for (const b of a.bolag) ids.add(b);
  // Flikarna i anteckningsboken (flik-…, src/lib/flikar.ts) är inga bolag och får ingen bolagssida.
  idCache = [...ids].filter((id) => /^[a-z0-9][a-z0-9-]*$/.test(id) && !arFlik(id)).sort();
  return idCache;
}

/** Bolagets namn: innehavet, Beslutsloggen, annars listan över bolagen sajten känner (analyslistan, teserna). */
export async function bolagsnamn(id: string): Promise<string> {
  // En flik i anteckningsboken: flikens namn.
  if (arFlik(id)) return flikNamn(id);
  const d = await data();
  return (
    d.innehav.find((x) => x.data.bolag_id === id)?.data.bolag ??
    d.beslut.find((b) => b.data.bolag_id === id)?.data.bolag ??
    (await bolagskandidater()).find((k) => k.id === id)?.namn ??
    (await bevakningslista()).alla.find((b) => b.id === id)?.namn ??
    (await antecknadeNamn()).get(id) ??
    id
  );
}

export type Innehavsrad = { portfolj: string; portfoljNamn: string; vikt: number | null; viktText: string; salt: Date | null };
export type Bolagsrad = {
  id: string;
  namn: string;
  href: string;
  /** Ett innehav per portfölj, också sålda. */
  innehav: Innehavsrad[];
  /** Ägs i någon portfölj just nu. */
  ags: boolean;
  /** Bara sålda innehav. */
  salt: boolean;
  /** Analyslistan, när bolaget står där. */
  lista: ListPost | null;
  /** Nästa rapport i rapportkalendern (i dag eller senare). */
  nastaRapport: { datum: Date; rapport: string } | null;
  /** Bolagets rapportsidor, senaste först, och vilka jag bockat av som lästa. */
  rapporter: RapportSida[];
  lasta: Set<string>;
  /** Mina frågor och teser: alla, och de öppna (väntar på svar eller har ett öppet svar). */
  fragor: number;
  oppnaFragor: number;
  /** Mina möten med bolaget. */
  moten: number;
  /** Mina anteckningar om bolaget (src/lib/anteckningar.ts). */
  anteckningar: number;
  /** Tesen i Tes-banken, när den finns. */
  tes: string | null;
  /** Bevakningslistan, när bolaget står där. */
  bevakad: Bevakad | null;
  /** Vilken grupp bolaget står i på Alla bolag. */
  grupp: 'innehav' | 'lista' | 'bevakning' | 'salt' | 'ovrigt';
};

let radCache: Bolagsrad[] | null = null;
/** En rad per bolagssida, för Alla bolag och kön. */
export async function bolagsrader(): Promise<Bolagsrad[]> {
  if (radCache) return radCache;
  const d = await data();
  const nu = idag();
  const pfNamn = new Map(d.portfoljer.map((p) => [p.id, p.data.namn]));
  const lista = new Map((await analyslista()).map((x) => [x.id, x]));
  const kalender = (await getCollection('rapporter'))
    .filter((r) => dagStart(r.data.datum) >= nu)
    .sort((a, b) => a.data.datum.getTime() - b.data.datum.getTime());
  const allaMoten = await moten();
  const allaAnt = await anteckningar();
  const lastaKarta = await lastaRapporter();
  const bevakade = new Map((await bevakningslista()).lista.map((b) => [b.id, b]));
  const rader: Bolagsrad[] = [];
  for (const id of await bolagsidor()) {
    const innehav: Innehavsrad[] = d.innehav
      .filter((i) => i.data.bolag_id === id)
      .map((i) => ({
        portfolj: i.data.portfolj,
        portfoljNamn: pfNamn.get(i.data.portfolj) ?? i.data.portfolj,
        vikt: i.data.vikt ?? null,
        viktText: i.data.vikt_text,
        salt: i.data.salt ?? null,
      }));
    const ags = innehav.some((x) => !x.salt);
    const salt = innehav.length > 0 && !ags;
    const l = lista.get(id) ?? null;
    const nasta = kalender.find((r) => r.data.bolag === id && !arKapitalmarknadsdag(r.data.rapport));
    const rapporter = await rapportsidorFor(id);
    const fragor = await fragorFor(id);
    const tes = d.teser.find((t) => t.data.innehav_id === id || t.id === id)?.id ?? null;
    rader.push({
      id,
      namn: await bolagsnamn(id),
      href: `/bolag/${id}/`,
      innehav,
      ags,
      salt,
      lista: l && (l.steg === 'lista' || l.steg === 'djup' || l.steg === 'analys') ? l : null,
      nastaRapport: nasta ? { datum: nasta.data.datum, rapport: nasta.data.rapport } : null,
      rapporter,
      lasta: new Set(rapporter.filter((s) => lastaKarta.get(s.id)?.last).map((s) => s.id)),
      fragor: fragor.length,
      oppnaFragor: fragor.filter((f) => f.oppen).length,
      moten: allaMoten.filter((m) => m.data.bolag.includes(id)).length,
      anteckningar: allaAnt.filter((a) => a.bolag.includes(id)).length,
      tes,
      bevakad: bevakade.get(id) ?? null,
      grupp: ags ? 'innehav' : l && (l.steg === 'lista' || l.steg === 'djup' || l.steg === 'analys') ? 'lista' : bevakade.has(id) ? 'bevakning' : salt ? 'salt' : 'ovrigt',
    });
  }
  radCache = rader.sort((a, b) => a.namn.localeCompare(b.namn, 'sv'));
  return radCache;
}

// ---------- Min bedömning och portföljrollen ----------
// Det jag tycker om bolaget och vad det betyder för portföljen, per portfölj det ägs i: övertygelse och risk/reward
// (Portföljkonstruktion), vikten mot målvikten, förväntad avkastning (Möjligheter) och likviditeten (Portföljsimulering).
// Talen räknas där de alltid räknats – här förs de bara ihop, så att bolagssidan visar samma tal som verktygen.

export type Portfoljroll = {
  portfolj: string;
  portfoljNamn: string;
  vikt: number | null;
  malvikt: number | null;
  overtygelse: number | null;
  riskReward: number | null;
  poang: number | null;
  /** Var övertygelsen kommer ifrån (bedömning eller affär), med länk. */
  bedomning: { text: string; href: string } | null;
  /** Portföljen där bedömningen skrivs (bedomsPlats) – talet Bedömning visar det jag sparat i anteckningarna direkt. */
  bedomsPlats: string;
  korg: string | null;
  vardedrivare: string[];
  faktorer: string[];
  /** Korg, värdedrivare och faktorer är Claudes utkast tills jag sparat en bedömning. */
  taggUtkast: boolean;
  /** Möjligheter: förväntad avkastning per år = avkastningskravet + omvärderingen. */
  forvantad: number | null;
  /** Avkastningskravet på eget kapital (procent per år) och om det är satt direkt i stället för ur WACC. */
  krav: number | null;
  kravDirekt: boolean;
  omvardering: number | null;
  /** Portföljsimulering: handelsdagar att sälja hela posten vid deltagandet, och ägarandelen (procent). */
  dagarHela: number | null;
  agarandel: number | null;
  langsam: number;
  agarandelFlagga: number;
  deltagande: number;
  hrefKonstruktion: string;
  hrefMojligheter: string;
  /** null när portföljen inte simuleras på sajten (Globalfond, i Excel). */
  hrefSimulering: string | null;
  hrefBedomning: string;
};

export type Bolagsbild = {
  roller: Portfoljroll[];
  /** Ett bolag utanför portföljerna med egna siffror på Möjlighetstavlan (analyslistan, sålda). */
  kandidat: { forvantad: number | null; krav: number; kravDirekt: boolean; omvardering: number | null; href: string } | null;
  namn: { korgar: Map<string, string>; vardedrivare: Map<string, string>; faktorer: Map<string, string> };
  /** Gillar · Gillar inte: mina röda och gröna markeringar per tema (src/lib/gillar.ts) och om blocket väntar. */
  gillar: GillarLage;
  /** Bolaget mot Min checklista: egenskaperna jag markerat grönt och rött för just det här bolaget (src/lib/checklista.ts). */
  checklista: BolagMotChecklistan;
  /** Min senaste uppladdade Excelmodell för bolaget (DCF-mallen med Bloomberg-data, src/lib/modeller.ts), eller null. */
  modell: Modell | null;
};

const bildCache = new Map<string, Bolagsbild>();
export async function bolagsbild(id: string): Promise<Bolagsbild> {
  const c = bildCache.get(id);
  if (c) return c;
  const K = await konstruktion();
  const T = await tavla();
  const S = await simuleringsdata();
  const simulerad = await simuleras();
  const R = S.regler;
  const mojFor = (pf: string) => T.portfoljer.find((p) => p.id === pf)?.rader.concat(T.portfoljer.find((p) => p.id === pf)?.utanKurs ?? []).find((m) => m.id === id) ?? null;
  const roller: Portfoljroll[] = [];
  for (const p of K.portfoljer) {
    const r = p.rader.find((x) => x.id === id);
    if (!r) continue;
    const m: Mojlighet | null = mojFor(p.portfolj.id);
    // Likviditeten: postens värde (vikten av portföljens faktiska värde, annars storleken i reglerna) mot dagsvolymen.
    const pd = S.portfoljer.find((x) => x.id === p.portfolj.id);
    const sr = pd?.rader.find((x) => x.id === id) ?? null;
    const varde = pd?.faktiskt?.varde ?? pd?.storlek ?? null;
    const post = varde != null && sr ? (sr.vikt / 100) * varde : null;
    const adv = sr ? advMsek(sr, R.adv_bas as '20' | '60' | 'lagsta') : null;
    const dagarHela = post != null && adv != null && adv > 0 ? post / ((R.deltagande / 100) * adv) : null;
    const andel = post != null && sr ? agarandelAv(sr, post) : null;
    const kalla = r.overtygelseKalla ?? r.riskRewardKalla;
    roller.push({
      portfolj: p.portfolj.id,
      portfoljNamn: p.portfolj.data.namn,
      vikt: r.vikt,
      malvikt: r.malvikt,
      overtygelse: r.overtygelse,
      riskReward: r.riskReward,
      poang: r.poang,
      bedomning: kalla ? { text: kalla.text, href: kalla.href } : null,
      bedomsPlats: bedomsPlats(r),
      korg: r.korg,
      vardedrivare: r.vardedrivare,
      faktorer: r.faktorer,
      taggUtkast: r.taggKalla === 'utkast',
      forvantad: m?.forvantad ?? null,
      krav: m?.krav ?? null,
      kravDirekt: m?.kravKalla.typ === 'direkt',
      omvardering: m?.omvardering ?? null,
      dagarHela,
      agarandel: andel,
      langsam: R.langsam,
      agarandelFlagga: R.agarandel_flagga,
      deltagande: R.deltagande,
      hrefKonstruktion: `/portfoljkonstruktion/#${p.portfolj.id}-${id}`,
      hrefMojligheter: `/mojligheter/#${p.portfolj.id}-${id}`,
      hrefSimulering: simulerad(p.portfolj.id) ? `/portfoljsimulering/?portfolj=${p.portfolj.id}` : null,
      hrefBedomning: url.skriv({ typ: 'bedomning', bolag: id, portfolj: p.portfolj.id }),
    });
  }
  // Bara kandidater med egna siffror (målkurs eller värdetillväxt) – de andra står inte på tavlan med en rad.
  const kand = roller.length ? null : (T.kandidater.find((x) => x.id === id) ?? null);
  const bild: Bolagsbild = {
    roller,
    kandidat: kand
      ? { forvantad: kand.forvantad, krav: kand.krav, kravDirekt: kand.kravKalla.typ === 'direkt', omvardering: kand.omvardering, href: `/mojligheter/#kandidat-${id}` }
      : null,
    namn: K.namn,
    gillar: await gillarFor(id),
    checklista: await checklistaForBolag(id),
    modell: await modellFor(id),
  };
  bildCache.set(id, bild);
  return bild;
}

// ---------- Bolagsnamnen i löptext ----------
// Briefer och brev gulmarkerar innehaven (==Verisure==) med det namn texten använder – "Alphabet" för Alphabet A,
// "Hoist Finances" i genitiv, "LSEG" för London Stock Exchange Group. Hittaren känner igen dem och ger bolagets id,
// så att namnet kan länka till bolagssidan. Den gissar aldrig mellan två bolag: hellre ingen länk än fel bolag.
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&amp;/g, '&')
    .replace(/[^a-z0-9&]+/g, ' ')
    .trim();
const UTAN_SLAG = (s: string) => s.replace(/\s+(ser\s+)?[ab]$/, '').trim();
const SUFFIX = /\s+(group|holding|holdings|ab|plc|inc|ag|asa|oyj|sa|se|nv|bank|systems|electric|scientific|global|fastigheter|forsakring|corporation|corp)$/;

let hittareCache: ((text: string) => string | null) | null = null;
export async function bolagHittare(): Promise<(text: string) => string | null> {
  if (hittareCache) return hittareCache;
  const former = new Map<string, Set<string>>();
  const lagg = (form: string, id: string) => {
    if (!form) return;
    if (!former.has(form)) former.set(form, new Set());
    former.get(form)!.add(id);
  };
  const forsta = new Map<string, Set<string>>();
  for (const id of await bolagsidor()) {
    const namn = norm(await bolagsnamn(id));
    for (const f of [namn, UTAN_SLAG(namn), UTAN_SLAG(namn).replace(SUFFIX, ''), norm(id.replace(/-/g, ' '))]) lagg(f.trim(), id);
    const f1 = namn.split(' ')[0];
    if (f1 && f1.length >= 3) {
      if (!forsta.has(f1)) forsta.set(f1, new Set());
      forsta.get(f1)!.add(id);
    }
  }
  const ett = (s: Set<string> | undefined) => (s && s.size === 1 ? [...s][0] : null);
  hittareCache = (text: string) => {
    const t = norm(text);
    if (!t) return null;
    const kandidater = [t, UTAN_SLAG(t), UTAN_SLAG(t).replace(SUFFIX, '')];
    // Genitiv: "Hoist Finances", "Verisures".
    if (t.endsWith('s')) kandidater.push(t.slice(0, -1), UTAN_SLAG(t.slice(0, -1)).replace(SUFFIX, ''));
    for (const k of kandidater) {
      const id = ett(former.get(k));
      if (id) return id;
    }
    // Ett ord som bara ett bolag börjar med ("Schneider", "Kingspan").
    if (!t.includes(' ')) return ett(forsta.get(t)) ?? (t.endsWith('s') ? ett(forsta.get(t.slice(0, -1))) : null);
    return null;
  };
  return hittareCache;
}
