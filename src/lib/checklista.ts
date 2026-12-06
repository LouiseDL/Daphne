// Min checklista: det jag konsekvent markerar grönt och rött i alla bolag, sorterat under en fast lista egenskaper
// (checklista/kategorier.yaml – kapitalbindning, kundkoncentration, cyklikalitet …) och ställt mot hur besluten sedan
// gick. En investeringschecklista byggd på mitt eget beteende och inte på en mall.
//
// Underlaget är mina röda och gröna markeringar som hör till ett bolag (src/lib/markeringar.ts) – gula räknas inte –
// och raderna i Gillar · Gillar inte som pekar på dem (gillar/<bolag>.md). Matchningen är deterministisk: sökorden i
// YAML-filen mot markeringens citat, min kommentar och raderna (och Porters krafter och temana där), från ordets början.
// Utfallet är Skicklighetens räkning (src/lib/skicklighet.ts): köpbesluten i totalen – tillköp i samma bolag inom 45
// dagar i vilken portfölj som helst är ett beslut – med det genomsnittliga utfallet mot index vid horisonten i
// YAML-filen. Ett beslut räknas för en kategori när bolaget hade markeringar i den gjorda före beslutet eller högst
// fonster_dagar efter; övervägande grönt gör beslutet grönt, övervägande rött rött, lika många räknas inte.
// Ingen bedömning av om mönstret är rätt – bara mönstret och utfallen. Sidan är /checklista/, raden på bolagssidan
// kommer via src/lib/bolagsbild.ts.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import YAML from 'yaml';
import { getCollection } from 'astro:content';
import { markeringar, bolagskandidater, type Markering } from './markeringar';
import { skicklighet, utfall, HORISONTER, type HK } from './skicklighet';

export type KategoriDef = {
  id: string;
  namn: string;
  om: string;
  gillarFraga: string;
  undvikerFraga: string;
  sokord: string[];
  krafter: string[];
  teman: string[];
};
export type Regler = {
  fonsterDagar: number;
  minBeslut: number;
  horisont: HK;
  minBolag: number;
  minMarkeringar: number;
  gillar: number;
  undviker: number;
  exempel: number;
  kategorier: KategoriDef[];
};

const FIL = join('checklista', 'kategorier.yaml');
const KRAFTER = ['rivalitet', 'nya', 'substitut', 'leverantorer', 'kunder', 'kapital', 'reglering'];
const TEMAN = ['bransch', 'affarsmodell', 'ledning', 'balans', 'vardering', 'ovrigt'];

let reglerCache: Regler | null = null;
/** Reglerna och kategorierna ur checklista/kategorier.yaml. Ett fel i filen stoppar bygget med ett begripligt besked. */
export function regler(): Regler {
  if (reglerCache) return reglerCache;
  const r = YAML.parse(readFileSync(join(process.cwd(), FIL), 'utf8')) ?? {};
  const fel = (s: string) => {
    throw new Error(`${FIL}: ${s}`);
  };
  const tal = (k: string, std: number) => {
    const v = r[k] ?? std;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) fel(`${k} ska vara ett tal`);
    return v as number;
  };
  const horisont = (r.horisont ?? 'nu') as HK;
  if (!HORISONTER.some((h) => h.k === horisont)) fel(`horisont ska vara en av ${HORISONTER.map((h) => h.k).join(', ')}`);
  if (!Array.isArray(r.kategorier) || !r.kategorier.length) fel('kategorier saknas');
  const sedda = new Set<string>();
  const kategorier: KategoriDef[] = r.kategorier.map((k: Record<string, unknown>, i: number) => {
    const id = String(k.id ?? '');
    if (!/^[a-z0-9-]+$/.test(id)) fel(`kategori ${i + 1}: id ska vara små bokstäver, siffror och bindestreck`);
    if (sedda.has(id)) fel(`kategorin ${id} står två gånger`);
    sedda.add(id);
    for (const f of ['namn', 'gillar_fraga', 'undviker_fraga']) if (typeof k[f] !== 'string' || !(k[f] as string).trim()) fel(`${id}: ${f} saknas`);
    const lista = (f: string, tillatna?: string[]) => {
      const v = k[f] ?? [];
      if (!Array.isArray(v) || v.some((x) => typeof x !== 'string' || !x.trim())) fel(`${id}: ${f} ska vara en lista med text`);
      if (tillatna) for (const x of v as string[]) if (!tillatna.includes(x)) fel(`${id}: ${f} – okänt värde ${x} (${tillatna.join(', ')})`);
      return (v as string[]).map((x) => x.trim());
    };
    const sokord = lista('sokord');
    if (!sokord.length) fel(`${id}: sokord saknas`);
    return {
      id,
      namn: String(k.namn),
      om: String(k.om ?? ''),
      gillarFraga: String(k.gillar_fraga),
      undvikerFraga: String(k.undviker_fraga),
      sokord,
      krafter: lista('krafter', KRAFTER),
      teman: lista('teman', TEMAN),
    };
  });
  const gillar = tal('gillar', 0.6);
  const undviker = tal('undviker', 0.35);
  if (gillar > 1 || undviker >= gillar) fel('gillar och undviker är andelar grönt: 0 ≤ undviker < gillar ≤ 1');
  reglerCache = {
    fonsterDagar: tal('fonster_dagar', 45),
    minBeslut: Math.max(1, Math.round(tal('min_beslut', 3))),
    horisont,
    minBolag: tal('min_bolag', 2),
    minMarkeringar: tal('min_markeringar', 4),
    gillar,
    undviker,
    exempel: Math.max(1, Math.round(tal('exempel', 3))),
    kategorier,
  };
  return reglerCache;
}

// ---------- Matchningen ----------
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Ett sökord som reguljärt uttryck: från ordets början; högst tre bokstäver = hela ordet; * först = var som helst. */
function monster(sokord: string): RegExp {
  let t = normera(sokord);
  const varSomHelst = t.startsWith('*');
  if (varSomHelst) t = t.slice(1);
  if (varSomHelst) return new RegExp(esc(t), 'u');
  const bokstaver = [...t].filter((c) => /\p{L}/u.test(c)).length;
  return new RegExp(`(?<![\\p{L}\\p{N}])${esc(t)}${bokstaver <= 3 ? '(?![\\p{L}\\p{N}])' : ''}`, 'u');
}
const normera = (s: string) =>
  s
    .toLowerCase()
    .replace(/[   ]/g, ' ')
    .replace(/[’‘]/g, "'")
    .replace(/[”“″]/g, '"')
    .replace(/\s+/g, ' ');

type GillarRad = { tema: string; kraft: string | null; text: string };
/** Raderna i Gillar · Gillar inte per markering (temat, kraften och Claudes korta rad). */
async function gillarRader(): Promise<Map<string, GillarRad[]>> {
  const per = new Map<string, GillarRad[]>();
  for (const g of await getCollection('gillar')) {
    const teman = (g.data.teman ?? {}) as Record<string, { gillar?: { text: string; kraft?: string | null; markeringar: string[] }[]; gillar_inte?: { text: string; kraft?: string | null; markeringar: string[] }[] }>;
    for (const [tema, del] of Object.entries(teman))
      for (const r of [...(del?.gillar ?? []), ...(del?.gillar_inte ?? [])])
        for (const id of r.markeringar) {
          if (!per.has(id)) per.set(id, []);
          per.get(id)!.push({ tema, kraft: r.kraft ?? null, text: r.text });
        }
  }
  return per;
}

export type CMarkering = Markering & { farg: 'gron' | 'rod'; kategorier: string[] };

// ---------- Utfallet ----------
export type Beslutsutfall = { enhet: string; bolagId: string; bolag: string; datum: Date; affarer: number; utfall: number | null };
export type Utfallssida = {
  /** Besluten med utfall vid horisonten. */
  beslut: Beslutsutfall[];
  n: number;
  snitt: number | null;
  /** För få beslut för ett tal (färre än min_beslut). */
  forFa: boolean;
  /** Beslut där kategorin hade färgen men horisonten inte nåtts än. */
  utanUtfall: number;
};

export type KategoriLage = 'gillar' | 'undviker' | 'blandat' | 'lite';
export type Kategori = {
  def: KategoriDef;
  gron: number;
  rod: number;
  /** Andel grönt av de röda och gröna (null utan markeringar). */
  andel: number | null;
  lage: KategoriLage;
  /** Bolagen med markeringar i kategorin, flest först. */
  bolag: { id: string; namn: string; gron: number; rod: number }[];
  exempel: { gron: CMarkering[]; rod: CMarkering[] };
  utfall: { gron: Utfallssida; rod: Utfallssida };
};
export type Checklista = {
  regler: Regler;
  horisontNamn: string;
  kategorier: Kategori[];
  /** Checklistan: det jag konsekvent gillar och undviker – flest markeringar i färgen först – och det jag markerar åt båda hållen. */
  gillar: Kategori[];
  undviker: Kategori[];
  blandat: Kategori[];
  markeringar: CMarkering[];
  utan: CMarkering[];
  /** Röda och gröna markeringar som inte hör till något bolag och därför inte räknas. */
  utanBolag: number;
  bolag: number;
  /** Köpbesluten (enheter) och hur många av dem som hade markeringar att jämföra med. */
  kopbeslut: number;
  kopbeslutMedMarkering: number;
  forsta: string | null;
};

let cache: Promise<Checklista> | null = null;
export function checklista(): Promise<Checklista> {
  if (!cache) cache = rakna();
  return cache;
}

async function rakna(): Promise<Checklista> {
  const R = regler();
  const namnFor = new Map((await bolagskandidater()).map((k) => [k.id, k.namn]));
  const namn = (id: string) => namnFor.get(id) ?? id;
  const rader = await gillarRader();
  const monsterFor = new Map(R.kategorier.map((k) => [k.id, k.sokord.map(monster)]));

  // Alla röda och gröna markeringar – en gång var, också när samma markering står på flera sidor.
  const sedda = new Set<string>();
  const alla: Markering[] = [];
  for (const s of (await markeringar()).values())
    for (const m of s.markeringar)
      if ((m.farg === 'gron' || m.farg === 'rod') && !sedda.has(m.id)) {
        sedda.add(m.id);
        alla.push(m);
      }
  const medBolag = alla.filter((m) => m.bolag.length > 0);
  const markeringarna: CMarkering[] = medBolag.map((m) => {
    const gr = rader.get(m.id) ?? [];
    const text = normera([m.citat, m.kommentar ?? '', ...gr.map((r) => r.text)].join(' \n '));
    const kategorier = R.kategorier
      .filter(
        (k) =>
          monsterFor.get(k.id)!.some((re) => re.test(text)) ||
          gr.some((r) => (r.kraft && k.krafter.includes(r.kraft)) || k.teman.includes(r.tema)),
      )
      .map((k) => k.id);
    return { ...m, farg: m.farg as 'gron' | 'rod', kategorier };
  });

  // Köpbesluten: Skicklighetens affärer i totalen, tillköpen inom 45 dagar i vilken portfölj som helst som ett beslut.
  const S = await skicklighet();
  const perEnhet = new Map<string, typeof S.affarer>();
  for (const a of S.affarer.filter((x) => x.typ === 'kop')) {
    if (!perEnhet.has(a.enhet)) perEnhet.set(a.enhet, []);
    perEnhet.get(a.enhet)!.push(a);
  }
  const besluten = [...perEnhet].map(([enhet, af]) => {
    const u = af.map((a) => utfall(a, R.horisont)).filter((x): x is number => x !== null);
    const datum = af.reduce((d, a) => (a.datum < d ? a.datum : d), af[0].datum);
    return {
      enhet,
      bolagId: af[0].bolagId,
      bolag: af[0].bolag,
      datum,
      affarer: af.length,
      utfall: u.length ? u.reduce((x, y) => x + y, 0) / u.length : null,
    } satisfies Beslutsutfall;
  });
  const perBolag = new Map<string, CMarkering[]>();
  for (const m of markeringarna)
    for (const b of m.bolag) {
      if (!perBolag.has(b)) perBolag.set(b, []);
      perBolag.get(b)!.push(m);
    }
  const DAG = 86400000;
  /** Markeringarna om bolaget som fanns vid beslutet – gjorda före det eller högst fonster_dagar efter. */
  const vidBeslut = (b: Beslutsutfall) => (perBolag.get(b.bolagId) ?? []).filter((m) => new Date(m.skapad).getTime() <= b.datum.getTime() + (R.fonsterDagar + 1) * DAG);
  const kopbeslutMedMarkering = besluten.filter((b) => vidBeslut(b).length > 0).length;

  const sida = (lista: Beslutsutfall[]): Utfallssida => {
    const med = lista.filter((b) => b.utfall !== null).sort((a, b) => b.datum.getTime() - a.datum.getTime());
    const snitt = med.length ? med.reduce((s, b) => s + b.utfall!, 0) / med.length : null;
    return { beslut: med, n: med.length, snitt, forFa: med.length < R.minBeslut, utanUtfall: lista.length - med.length };
  };

  const kategorier: Kategori[] = R.kategorier.map((def) => {
    const ms = markeringarna.filter((m) => m.kategorier.includes(def.id));
    const gron = ms.filter((m) => m.farg === 'gron').length;
    const rod = ms.length - gron;
    const andel = ms.length ? gron / ms.length : null;
    const bolagMap = new Map<string, { id: string; namn: string; gron: number; rod: number }>();
    for (const m of ms)
      for (const b of m.bolag) {
        if (!bolagMap.has(b)) bolagMap.set(b, { id: b, namn: namn(b), gron: 0, rod: 0 });
        bolagMap.get(b)![m.farg]++;
      }
    const bolag = [...bolagMap.values()].sort((a, b) => b.gron + b.rod - (a.gron + a.rod) || a.namn.localeCompare(b.namn, 'sv'));
    const lage: KategoriLage =
      andel === null || ms.length < R.minMarkeringar || bolag.length < R.minBolag
        ? 'lite'
        : andel >= R.gillar
          ? 'gillar'
          : andel <= R.undviker
            ? 'undviker'
            : 'blandat';
    // De tydligaste exemplen: med min kommentar först, sedan de som hör till färst kategorier, sedan de senaste.
    const tydligast = (f: 'gron' | 'rod') =>
      ms
        .filter((m) => m.farg === f)
        .sort(
          (a, b) =>
            Number(!a.kommentar) - Number(!b.kommentar) ||
            a.kategorier.length - b.kategorier.length ||
            b.andrad.localeCompare(a.andrad),
        )
        .slice(0, R.exempel);
    const gronaBeslut: Beslutsutfall[] = [];
    const rodaBeslut: Beslutsutfall[] = [];
    for (const b of besluten) {
      const v = vidBeslut(b).filter((m) => m.kategorier.includes(def.id));
      const g = v.filter((m) => m.farg === 'gron').length;
      const r = v.length - g;
      if (g > r) gronaBeslut.push(b);
      else if (r > g) rodaBeslut.push(b);
    }
    return { def, gron, rod, andel, lage, bolag, exempel: { gron: tydligast('gron'), rod: tydligast('rod') }, utfall: { gron: sida(gronaBeslut), rod: sida(rodaBeslut) } };
  });

  const forsta = markeringarna.reduce<string | null>((f, m) => (!f || m.skapad < f ? m.skapad : f), null);
  return {
    regler: R,
    horisontNamn: HORISONTER.find((h) => h.k === R.horisont)!.namn,
    kategorier,
    gillar: kategorier.filter((k) => k.lage === 'gillar').sort((a, b) => b.gron - a.gron || b.bolag.length - a.bolag.length),
    undviker: kategorier.filter((k) => k.lage === 'undviker').sort((a, b) => b.rod - a.rod || b.bolag.length - a.bolag.length),
    blandat: kategorier.filter((k) => k.lage === 'blandat').sort((a, b) => b.gron + b.rod - (a.gron + a.rod)),
    markeringar: markeringarna,
    utan: markeringarna.filter((m) => !m.kategorier.length),
    utanBolag: alla.length - medBolag.length,
    bolag: perBolag.size,
    kopbeslut: besluten.length,
    kopbeslutMedMarkering,
    forsta,
  };
}

export type BolagMotChecklistan = { id: string; namn: string; gron: number; rod: number; lage: KategoriLage }[];
/** Bolaget mot checklistan: kategorierna jag markerat grönt eller rött just för det bolaget, flest först. */
export async function checklistaForBolag(bolagId: string): Promise<BolagMotChecklistan> {
  const C = await checklista();
  return C.kategorier
    .map((k) => {
      const b = k.bolag.find((x) => x.id === bolagId);
      return b ? { id: k.def.id, namn: k.def.namn, gron: b.gron, rod: b.rod, lage: k.lage } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => b.gron + b.rod - (a.gron + a.rod) || a.namn.localeCompare(b.namn, 'sv'));
}
