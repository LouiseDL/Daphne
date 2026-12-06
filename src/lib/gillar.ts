// Gillar · Gillar inte: mina röda och gröna markeringar om ett bolag samlade i de breda penseldragen – det jag gillar
// (grönt) och det jag inte gillar (rött) per tema: bransch och konkurrens (Porters fem krafter, kapitalintensitet,
// reglering), affärsmodell och avkastning, ledning och kapitalallokering, balansräkning och skuldsättning, värdering och
// asymmetri – med kontentan i mina egna ord, den största uppsidan och den största risken. Claude sorterar och kortar
// markeringarna i körningen Bolagsläget (prompter/bolagslaget.md, del C) och skriver gillar/<bolag>.md (fälten i
// gillar/_om-gillar.md); sajten lägger till länkarna till markeringarna, mina kommentarer ordagrant, talen per tema och
// det som tillkommit sedan blocket skrevs. Gula markeringar räknas inte. Kön är dist/bolag/gillar.json
// (src/pages/bolag/gillar.json.ts); bolagssidan visar blocket under Läget i mitt huvud (GillarBlock.astro).
import { getCollection } from 'astro:content';
import { markeringar, markeringHref, type Markering } from './markeringar';
import { sidText } from './fragor';

/** Så många röda och gröna markeringar behövs innan ett bolag får blocket. */
export const MIN_MARKERINGAR = 3;
/** Högst så många bolag per körning (kön). */
export const MAX_PER_KORNING = 12;

export type TemaId = 'bransch' | 'affarsmodell' | 'ledning' | 'balans' | 'vardering' | 'ovrigt';
export const TEMAN: { id: TemaId; namn: string; om: string }[] = [
  { id: 'bransch', namn: 'Bransch och konkurrens', om: 'Porters fem krafter, kapitalintensitet och reglering' },
  { id: 'affarsmodell', namn: 'Affärsmodell och avkastning', om: 'tillväxtens kvalitet, marginaler, ROIC, kassaflöde och redovisning' },
  { id: 'ledning', namn: 'Ledning och kapitalallokering', om: 'track record, ärlighet, incitament, förvärv, utdelning och återköp' },
  { id: 'balans', namn: 'Balansräkning och skuldsättning', om: 'nettoskuld, leasing, åtaganden och finansiering' },
  { id: 'vardering', namn: 'Värdering och asymmetri', om: 'multiplar, målen, scenarierna och uppsidan mot nedsidan' },
  { id: 'ovrigt', namn: 'Övrigt', om: 'det som inte hör till något av de andra temana' },
];
export const TEMA_IDS = TEMAN.map((t) => t.id);

export type KraftId = 'rivalitet' | 'nya' | 'substitut' | 'leverantorer' | 'kunder' | 'kapital' | 'reglering';
export const KRAFTER: Record<KraftId, string> = {
  rivalitet: 'Rivalitet',
  nya: 'Nya aktörer',
  substitut: 'Substitut',
  leverantorer: 'Leverantörer',
  kunder: 'Kunder',
  kapital: 'Kapitalintensitet',
  reglering: 'Reglering',
};
/** Porters fem krafter, i den ordning raden under Bransch och konkurrens visar dem. */
export const PORTER: KraftId[] = ['rivalitet', 'nya', 'substitut', 'leverantorer', 'kunder'];

const arRodGron = (m: Markering) => m.farg === 'gron' || m.farg === 'rod';

/** Signaturen för ett bolags röda och gröna markeringar som de ser ut nu. Den ändras när en markering tillkommer, tas
 *  bort, byter färg, får en ny kommentar eller flyttas till ett annat bolag (varje ändring har ett eget id) – och då
 *  skrivs blocket om. FNV-1a över id, ändring och färg i bokstavsordning. */
export function signatur(ms: Markering[]): string {
  const s = ms
    .map((m) => `${m.id}:${m.andring}:${m.farg}`)
    .sort()
    .join('|');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36).padStart(7, '0');
}

/** De röda och gröna markeringarna per bolag – sida för sida (den senast ändrade sidan först), och i textens ordning
 *  på varje sida. En markering som hör till två bolag står under båda. */
export async function rodaGronaPerBolag(): Promise<Map<string, Markering[]>> {
  const sidor = [...(await markeringar()).values()]
    .map((s) => ({ s, senast: s.markeringar.filter(arRodGron).reduce((m, x) => (x.andrad > m ? x.andrad : m), '') }))
    .filter((x) => x.senast)
    .sort((a, b) => b.senast.localeCompare(a.senast));
  const per = new Map<string, Markering[]>();
  for (const { s } of sidor)
    for (const m of s.markeringar.filter(arRodGron))
      for (const b of m.bolag) {
        if (!per.has(b)) per.set(b, []);
        per.get(b)!.push(m);
      }
  return per;
}

export type GillarRef = {
  id: string;
  /** Markeringens färg nu (gul om den bytt till gult) – null när den inte längre finns. */
  farg: 'gron' | 'rod' | 'gul' | null;
  href: string | null;
  kalla: string;
  kommentar: string | null;
};
export type GillarRad = { text: string; kraft: KraftId | null; kraftNamn: string | null; refs: GillarRef[] };
export type GillarTema = {
  id: TemaId;
  namn: string;
  om: string;
  gillar: GillarRad[];
  gillarInte: GillarRad[];
  /** Antalet gröna markeringar under Gillar och röda under Gillar inte – var och en en gång. */
  gron: number;
  rod: number;
};
export type PorterKraft = { id: KraftId; namn: string; gron: number; rod: number };
export type Gillar = {
  bolag: string;
  datum: Date;
  version: string | null;
  /** Antalet röda och gröna markeringar när blocket skrevs. */
  underlag: number;
  kontentan: { text: string; ref: GillarRef | null } | null;
  uppsida: { text: string; refs: GillarRef[] } | null;
  risk: { text: string; refs: GillarRef[] } | null;
  /** Alla teman utom Övrigt i fast ordning – också de utan markeringar (luckorna) – och Övrigt när det har något. */
  teman: GillarTema[];
  porter: PorterKraft[];
  iakttagelse: string | null;
  utanfor: { ref: GillarRef; skal: string }[];
  gron: number;
  rod: number;
  /** Röda och gröna markeringar som inte står i blocket: nya sedan det skrevs (eller missade). */
  nya: Markering[];
  /** Signaturen stämmer – inget har ändrats sedan blocket skrevs. */
  aktuell: boolean;
};
export type GillarLage = {
  block: Gillar | null;
  /** Bolagets röda och gröna markeringar nu. */
  antal: number;
  /** Blocket skrivs (om) vid nästa körning: det saknas och markeringarna räcker, eller något har ändrats. */
  vantar: boolean;
};

type Rad = { text: string; kraft?: string | null; markeringar: string[] };
type Del = { gillar?: Rad[]; gillar_inte?: Rad[] };

const cache = new Map<string, Promise<GillarLage>>();
/** Bolagets block Gillar · Gillar inte med länkarna och talen, och om det väntar på att skrivas (om). */
export function gillarFor(bolagId: string): Promise<GillarLage> {
  let c = cache.get(bolagId);
  if (!c) cache.set(bolagId, (c = rakna(bolagId)));
  return c;
}

let allaCache: Map<string, Markering> | null = null;
async function allaMarkeringar(): Promise<Map<string, Markering>> {
  if (!allaCache) {
    allaCache = new Map();
    for (const s of (await markeringar()).values()) for (const m of s.markeringar) allaCache.set(m.id, m);
  }
  return allaCache;
}

async function rakna(bolagId: string): Promise<GillarLage> {
  const nu = (await rodaGronaPerBolag()).get(bolagId) ?? [];
  const dok = (await getCollection('gillar')).find((g) => g.data.bolag === bolagId) ?? null;
  if (!dok) return { block: null, antal: nu.length, vantar: nu.length >= MIN_MARKERINGAR };
  const alla = await allaMarkeringar();
  const ref = (id: string): GillarRef => {
    const m = alla.get(id);
    if (!m) return { id, farg: null, href: null, kalla: 'Markeringen finns inte längre', kommentar: null };
    return { id, farg: m.farg, href: markeringHref(m), kalla: sidText(m.sida, m.titel), kommentar: m.kommentar?.trim() || null };
  };
  const g = dok.data;
  const anvanda = new Set<string>();
  const rad = (r: Rad): GillarRad => {
    for (const id of r.markeringar) anvanda.add(id);
    const kraft = r.kraft && r.kraft in KRAFTER ? (r.kraft as KraftId) : null;
    return { text: r.text, kraft, kraftNamn: kraft ? KRAFTER[kraft] : null, refs: r.markeringar.map(ref) };
  };
  const rakneUnika = (rader: GillarRad[], farg: 'gron' | 'rod') => new Set(rader.flatMap((r) => r.refs.filter((x) => x.farg === farg).map((x) => x.id)));
  const allaGrona = new Set<string>();
  const allaRoda = new Set<string>();
  const teman: GillarTema[] = [];
  for (const t of TEMAN) {
    const del: Del = (g.teman as Record<string, Del> | undefined)?.[t.id] ?? {};
    const gillar = (del.gillar ?? []).map(rad);
    const gillarInte = (del.gillar_inte ?? []).map(rad);
    if (t.id === 'ovrigt' && !gillar.length && !gillarInte.length) continue;
    const gr = rakneUnika(gillar, 'gron');
    const ro = rakneUnika(gillarInte, 'rod');
    gr.forEach((x) => allaGrona.add(x));
    ro.forEach((x) => allaRoda.add(x));
    teman.push({ ...t, gillar, gillarInte, gron: gr.size, rod: ro.size });
  }
  const bransch = teman.find((t) => t.id === 'bransch');
  const porter = PORTER.map((k) => ({
    id: k,
    namn: KRAFTER[k],
    gron: new Set((bransch?.gillar ?? []).filter((r) => r.kraft === k).flatMap((r) => r.refs.filter((x) => x.farg === 'gron').map((x) => x.id))).size,
    rod: new Set((bransch?.gillarInte ?? []).filter((r) => r.kraft === k).flatMap((r) => r.refs.filter((x) => x.farg === 'rod').map((x) => x.id))).size,
  }));
  const kort = (k: { text: string; markeringar?: string[] } | null | undefined) => {
    if (!k?.text) return null;
    for (const id of k.markeringar ?? []) anvanda.add(id);
    return { text: k.text, refs: (k.markeringar ?? []).map(ref) };
  };
  const kontentan = g.kontentan?.text ? { text: g.kontentan.text, ref: g.kontentan.markering ? ref(g.kontentan.markering) : null } : null;
  if (g.kontentan?.markering) anvanda.add(g.kontentan.markering);
  const utanfor = (g.utanfor ?? []).map((u: { markering: string; skal: string }) => {
    anvanda.add(u.markering);
    return { ref: ref(u.markering), skal: u.skal };
  });
  const block: Gillar = {
    bolag: bolagId,
    datum: g.datum,
    version: g.version ?? null,
    underlag: g.markeringar ?? 0,
    kontentan,
    uppsida: kort(g.uppsida),
    risk: kort(g.risk),
    teman,
    porter,
    iakttagelse: g.iakttagelse ?? null,
    utanfor,
    gron: allaGrona.size,
    rod: allaRoda.size,
    nya: nu.filter((m) => !anvanda.has(m.id)),
    aktuell: g.signatur === signatur(nu),
  };
  // Skrivs om när markeringarna ändrats – eller när en röd eller grön markering inte kommit med (den missades).
  return { block, antal: nu.length, vantar: nu.length > 0 && (!block.aktuell || block.nya.length > 0) };
}
