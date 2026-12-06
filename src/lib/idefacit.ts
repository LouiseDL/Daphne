// Idégenereringens facit och mina domar (ideer/_om-ideer.md).
//
// Facit: kursjobbets del ideer (bevakning/data/ideer.yaml) följer varje bolag som stått på en långlista – föreslagna,
// lästa men bortvalda och olästa – från körningen mot index. Här grupperas de per utfall, per väg in och per typ, så
// att jag ser vilka vägar som ger något och om läsningen lägger till något utöver det mekaniska urvalet.
//
// Domarna: vad jag gjort med en idé – lagt den på analyslistan (dagbokens pipeline-inlägg), på bevakningslistan eller
// sagt nej (dagboken, typ ide – det senaste per ticker gäller, och ett ångrat nej räknas inte). Nästa körning läser nejen.
import { getCollection, type CollectionEntry } from 'astro:content';
import { data } from './data';
import { analyslista, listId, type ListPost } from './analyslista';
import { bevakningslista, type Bevakad } from './bevakningslista';
import { facitId, ideer, kod, KORT, kortPoang, type Ide } from './ideer';

export type IdeTal = CollectionEntry<'ideTal'>['data'] & { id: string };
type Punkt = NonNullable<IdeTal['nu']>;

export const SKAL: Record<string, string> = {
  dyr: 'Värderingen lockar inte',
  kvalitet: 'Kvaliteten håller inte',
  kanner: 'Känner bolaget – inte intressant nu',
  utanfor: 'Utanför det jag vill äga',
  cyklisk: 'För cykliskt – vinsten är på toppen',
  liten: 'För litet eller illikvitt',
  annat: 'Annat',
};
export const SLAG: Record<string, string> = { ide: 'Föreslagna', bortvald: 'Lästa men bortvalda', olast: 'På långlistan, inte lästa' };
export const HORISONTER = ['1m', '3m', '6m', '12m'] as const;
/** Under så här många bolag med kurs står gruppens tal i grått – för få för att säga något. */
export const MIN_ANTAL = 8;

export type Dom =
  | { slag: 'nej'; skal: string | null; ord: string | null; dag: Date; post: string }
  | { slag: 'lista'; steg: string; id: string }
  | { slag: 'bevakad'; id: string }
  | null;

const STEG: Record<string, string> = { lista: 'På analyslistan', djup: 'I Djupanalys', analys: 'Min analys', avfardad: 'Avfärdad på analyslistan', investerad: 'Investerad' };
export const stegNamn = (s: string) => STEG[s] ?? 'På analyslistan';

let nejCache: Map<string, Extract<Dom, { slag: 'nej' }>> | null = null;
/** Mina nej till idéer, per tickerns nyckel – det senaste inlägget per ticker gäller. */
export async function nejen() {
  if (nejCache) return nejCache;
  const d = await data();
  const ut = new Map<string, Extract<Dom, { slag: 'nej' }>>();
  const poster = d.dagbok.filter((p) => p.data.typ === 'ide' && p.data.ide_ticker).sort((a, b) => a.data.skriven.getTime() - b.data.skriven.getTime() || a.id.localeCompare(b.id));
  for (const p of poster) {
    const k = kod(String(p.data.ide_ticker));
    if (p.data.ide_dom === 'nej') ut.set(k, { slag: 'nej', skal: (p.data.ide_skal as string | undefined) ?? null, ord: p.data.utan_ord ? null : (p.body ?? '').trim() || null, dag: p.data.datum, post: p.id });
    else ut.delete(k);
  }
  nejCache = ut;
  return ut;
}

let listor: { lista: ListPost[]; bev: Bevakad[] } | null = null;
/** Min dom över en idé: nejet först, sedan analyslistan (inte raderade), sedan bevakningslistan. */
export async function domFor(ticker: string, namn: string): Promise<Dom> {
  const nej = (await nejen()).get(kod(ticker));
  if (nej) return nej;
  listor ??= { lista: await analyslista(), bev: (await bevakningslista()).lista };
  const id = listId(namn);
  const l = listor.lista.find((x) => x.steg !== 'raderad' && (x.id === id || listId(x.namn) === id));
  if (l) return { slag: 'lista', steg: l.steg, id: l.id };
  // Startlistans rader (Claudes utkast: peers och indextunga bolag) är ingen dom – bara det jag själv lagt dit.
  const b = listor.bev.find((x) => !x.baraUtkast && (x.id === id || listId(x.namn) === id));
  if (b) return { slag: 'bevakad', id: b.id };
  return null;
}

/** Vägen in, utan detaljen: «Avvikare: billig kvalitet, svag trend» står kvar, «Förändring: samlad poäng 40 → 62» blir «Förändring». */
export const vagNamn = (v: string) => (v.startsWith('Förändring') ? 'Förändring' : v.startsWith('Insider') ? 'Insider' : v.startsWith('Topp ') ? `Toppen: ${v.slice(5)}` : v);

export type Grupp = {
  namn: string;
  /** Bolagen i gruppen, och hur många av dem som har kurs och index. */
  antal: number;
  medKurs: number;
  /** Mot index sedan körningen, procentenheter: snittet, medianen och andelen över index. */
  snitt: number | null;
  median: number | null;
  over: number | null;
  /** Snittet mot index vid varje horisont, när minst ett bolag passerat den – och hur många. */
  horisont: Record<string, { snitt: number; antal: number } | null>;
  bolag: IdeTal[];
};

const medel = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
function median(v: number[]): number | null {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
}
const mot = (p: Punkt | null | undefined) => (p && typeof p.mot_index === 'number' ? p.mot_index : null);

export function grupp(namn: string, bolag: IdeTal[]): Grupp {
  const nu = bolag.map((b) => mot(b.nu)).filter((x): x is number => x !== null);
  const horisont: Grupp['horisont'] = {};
  for (const h of HORISONTER) {
    const v = bolag.map((b) => mot(b[h])).filter((x): x is number => x !== null);
    horisont[h] = v.length ? { snitt: medel(v)!, antal: v.length } : null;
  }
  return { namn, antal: bolag.length, medKurs: nu.length, snitt: medel(nu), median: median(nu), over: nu.length ? nu.filter((x) => x > 0).length / nu.length : null, horisont, bolag };
}

export type Facit = {
  /** Kursjobbets dag (senaste stängningen), eller null innan delen körts första gången. */
  dag: string | null;
  forsta: string | null;
  alla: IdeTal[];
  utfall: Grupp[];
  prio: Grupp[];
  vagar: Grupp[];
  typer: Grupp[];
  /** Poängkortet: de föreslagna med högt betyg (4–5) mot lågt (1–3) på var och en av de fem sakerna. */
  kort: Grupp[];
  /** Mina domar över de föreslagna: nej, analyslistan, bevakningslistan och utan dom. */
  domar: Grupp[];
  /** Skälen i mina nej, vanligast först. */
  skal: { namn: string; antal: number }[];
  /** Bolag i körningarna som kursjobbet inte hittat någon kurs för. */
  utanKurs: { namn: string; ticker: string }[];
};

let cache: Facit | null = null;
export async function facit(): Promise<Facit> {
  if (cache) return cache;
  const alla = (await getCollection('ideTal')).map((t) => ({ ...t.data, id: t.id })).sort((a, b) => a.namn.localeCompare(b.namn, 'sv'));
  const per = (nyckel: (b: IdeTal) => string[], ordning?: string[]) => {
    const m = new Map<string, IdeTal[]>();
    for (const b of alla) for (const k of nyckel(b)) m.set(k, [...(m.get(k) ?? []), b]);
    const g = [...m.entries()].map(([k, v]) => grupp(k, v));
    return ordning ? g.sort((a, b) => ordning.indexOf(a.namn) - ordning.indexOf(b.namn)) : g.sort((a, b) => b.antal - a.antal || a.namn.localeCompare(b.namn, 'sv'));
  };
  const foreslagna = alla.filter((b) => b.slag === 'ide');
  // Domarna gäller de föreslagna: namnet och tickern som de står i körningarna.
  const korningar = await ideer();
  const iKorning = new Map<string, { namn: string; ticker: string }>();
  for (const k of korningar) for (const i of [...k.data.ideer, ...k.data.bortvalda.filter((b) => b.ticker)]) iKorning.set(facitId(String(i.ticker)), { namn: i.namn, ticker: String(i.ticker) });
  const domGrupper = new Map<string, IdeTal[]>();
  for (const b of foreslagna) {
    const i = iKorning.get(b.id);
    const d = i ? await domFor(i.ticker, i.namn) : null;
    const k = d?.slag === 'nej' ? 'Nej' : d?.slag === 'lista' ? 'Till analyslistan' : d?.slag === 'bevakad' ? 'Bevakar' : 'Utan dom';
    domGrupper.set(k, [...(domGrupper.get(k) ?? []), b]);
  }
  const skal = new Map<string, number>();
  for (const n of (await nejen()).values()) skal.set(n.skal ?? 'annat', (skal.get(n.skal ?? 'annat') ?? 0) + 1);
  const medTal = new Set(alla.map((b) => b.id));
  cache = {
    dag: alla.map((b) => b.nu?.dag).filter(Boolean).sort().at(-1) ?? null,
    forsta: alla.map((b) => b.foreslagen).sort()[0] ?? null,
    alla,
    utfall: per((b) => [SLAG[b.slag]], Object.values(SLAG)),
    prio: per((b) => (b.slag === 'ide' && b.prio ? [`Prio ${b.prio}`] : []), ['Prio 1', 'Prio 2', 'Prio 3']),
    vagar: per((b) => [...new Set(b.vagar.map(vagNamn))]),
    typer: per((b) => (b.slag === 'ide' && b.typ ? [b.typ] : [])),
    kort: KORT.flatMap((x) => {
      const med = foreslagna.filter((b) => typeof b.kort?.[x.id] === 'number');
      const hog = med.filter((b) => b.kort![x.id] >= 4);
      const lag = med.filter((b) => b.kort![x.id] <= 3);
      return [...(hog.length ? [grupp(`${x.namn}: högt (4–5)`, hog)] : []), ...(lag.length ? [grupp(`${x.namn}: lågt (1–3)`, lag)] : [])];
    }),
    domar: ['Till analyslistan', 'Bevakar', 'Nej', 'Utan dom'].filter((k) => domGrupper.has(k)).map((k) => grupp(k, domGrupper.get(k)!)),
    skal: [...skal.entries()].map(([k, antal]) => ({ namn: SKAL[k] ?? k, antal })).sort((a, b) => b.antal - a.antal),
    utanKurs: [...iKorning.entries()].filter(([id]) => !medTal.has(id)).map(([, v]) => v),
  };
  return cache;
}

// ---------- Listan (ideer/_om-ideer.md, Listan) ----------
// De öppna idéerna i prioritetsordning – samma urval som oppna() i scripts/ideer.py: varje idé i körningarna de
// senaste tre månaderna (den senaste körningen där bolaget står gäller) som jag inte tagit ställning till. Det jag
// avfärdat eller lagt på analyslistan står för sig, och gränsfallen på tioårsfrågan står inte på listan.

export type ListIde = {
  /** Bolagets id (facitId) – adressen /ideer/bolag/<id>/. */
  id: string;
  i: Ide['data']['ideer'][number];
  korning: Ide;
  /** Rangen i körningen (avsnittets nummer). */
  rang: number;
  poang: number | null;
  dom: Dom;
};
export const LISTAN = 20;
export const bolagUrl = (id: string) => `/ideer/bolag/${id}/`;

let listCache: { utgangna: { id: string; namn: string; skal: string; korning: Ide }[]; oppna: ListIde[]; reserv: ListIde[]; avfardade: ListIde[]; vidare: ListIde[]; tveksamma: ListIde[]; alla: ListIde[] } | null = null;
export async function lista() {
  if (listCache) return listCache;
  const nu = Date.now();
  const sedda = new Set<string>();
  const alla: ListIde[] = [];
  const utgangna: { id: string; namn: string; skal: string; korning: Ide }[] = [];
  for (const k of await ideer()) {
    if (nu - k.data.datum.getTime() > 92 * 86_400_000) continue;
    for (const [n, i] of k.data.ideer.entries()) {
      const id = facitId(i.ticker);
      if (sedda.has(id)) continue;
      sedda.add(id);
      const d = await domFor(i.ticker, i.namn);
      alla.push({ id, i, korning: k, rang: n + 1, poang: kortPoang(i.kort), dom: d });
    }
    // Det som föll vid en omprövning i den här körningen: äldre körningars version av bolaget gäller inte längre.
    for (const u of k.data.utgar) {
      const id = facitId(u.ticker);
      if (sedda.has(id)) continue;
      sedda.add(id);
      utgangna.push({ id, namn: u.namn, skal: u.skal, korning: k });
    }
  }
  const ordning = (a: ListIde, b: ListIde) => (b.poang ?? 0) - (a.poang ?? 0) || a.i.prio - b.i.prio || b.korning.id.localeCompare(a.korning.id) || a.rang - b.rang;
  alla.sort(ordning);
  listCache = {
    alla,
    utgangna,
    oppna: alla.filter((x) => !x.dom && x.i.bestandig !== false).slice(0, LISTAN),
    reserv: alla.filter((x) => !x.dom && x.i.bestandig !== false).slice(LISTAN),
    avfardade: alla.filter((x) => x.dom?.slag === 'nej'),
    vidare: alla.filter((x) => x.dom && x.dom.slag !== 'nej'),
    tveksamma: alla.filter((x) => !x.dom && x.i.bestandig === false),
  };
  return listCache;
}

/** Körningens avsnitt om idén som HTML – texten under rubriken "n. Namn" fram till nästa rubrik – med noterna länkade
 *  till körningens sida, där de står. */
export function avsnittHtml(k: Ide, rang: number): string {
  const html = (k as unknown as { rendered?: { html?: string } }).rendered?.html ?? '';
  for (const del of html.split(/<h3[^>]*>/).slice(1)) {
    const slut = del.indexOf('</h3>');
    if (slut < 0) continue;
    if (!del.slice(0, slut).replace(/<[^>]+>/g, '').trim().startsWith(`${rang}. `)) continue;
    let kropp = del.slice(slut + 5);
    for (const stopp of ['<h2', '<section data-footnotes', '<section class="footnotes']) {
      const j = kropp.indexOf(stopp);
      if (j >= 0) kropp = kropp.slice(0, j);
    }
    return kropp.replace(/href="#(user-content-fn[^"]*)"/g, `href="/ideer/${k.id}/#$1"`).replace(/ id="user-content-fnref[^"]*"/g, '');
  }
  return '';
}
