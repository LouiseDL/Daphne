// Rapportläsningen (rapportlasning/, prompter/rapportlasning.md) och rapportdokumenten (rapportdokument/,
// scripts/rapporter_hamta.py): en sida per bolag och rapport, /rapportlasning/<id>/, med Claudes läsning, bolagets egen
// rapport och presentation att läsa och markera – som originalet (PDF:en, src/lib/originalet.ts) eller som text – och
// mina markeringar ur PDF:en i Drive-mappen Rapporter.
// PDF-markeringarna förs in i samma lista som markeringarna på sajten (src/lib/markeringar.ts), så att de hamnar under
// Mina frågor och teser på bolagssidan, på /markeringar/, i korpusen och hos Sparringpartnern; de ändras bara i PDF:en.
import { createHash } from 'node:crypto';
import { getCollection, type CollectionEntry } from 'astro:content';
import { bolagen, data, idag, dagStart, iso, url } from './data';
import { regler } from './oversyn';
import { arKapitalmarknadsdag } from './kalenderrad';
import { bevakningslista } from './bevakningslista';

export { arKapitalmarknadsdag };

export type Rapport = CollectionEntry<'rapportlasning'>;
export type PdfMarkering = Rapport['data']['markeringar'][number];
export type Dokument = CollectionEntry<'rapportdokument'>;
/** Rapportcallets transkript (transkript/, scripts/transkript.py) – ett per rapportsida, samma id. */
export type Transkript = CollectionEntry<'transkript'>;
/** Händelsens slag i klartext – rubriken över transkriptet och raden under sidans titel. */
export const HANDELSE: Record<Transkript['data']['slag'], string> = {
  rapportcall: 'Rapportcallet',
  kapitalmarknadsdag: 'Kapitalmarknadsdagen',
  konferens: 'Konferensen',
  forvarv: 'Förvärvscallet',
  uppdatering: 'Uppdateringen',
  ovrigt: 'Presentationen',
};
/** En sida som bara är ett transkript av något annat än ett rapportcall – en konferens, ett förvärvscall: den står på
 *  bolagssidan och under Live, men är ingen rad i tabellen Rapporter. */
export const barHandelse = (s: RapportSida) => !s.lasning && !s.dokument.length && Boolean(s.transkript) && !['rapportcall', 'kapitalmarknadsdag'].includes(s.transkript!.data.slag);

export const SLAG: Record<Rapport['data']['slag'], string> = {
  kvartalsrapport: 'Kvartalsrapport',
  arsredovisning: 'Årsredovisning',
  presentation: 'Presentation',
  analys: 'Analys',
  ovrigt: 'Rapport',
};
export const DOKUMENT: Record<Dokument['data']['slag'], string> = { rapport: 'Rapporten', presentation: 'Presentationen' };

export const rapportUrl = (id: string) => `/rapportlasning/${id}/`;
/** Sidans namn på /markeringar/, under Mina frågor och teser och i sparringen: "Rapport: Verisure – delårsrapport Q3 2026". */
export const rapportTitel = (r: Rapport) => `Rapport: ${r.data.titel}`;

let cache: Rapport[] | null = null;
/** Claudes läsningar och PDF-markeringarna (rapportlasning/), senaste först. */
export async function rapporter(): Promise<Rapport[]> {
  if (!cache) cache = (await getCollection('rapportlasning')).sort((a, b) => b.data.datum.getTime() - a.data.datum.getTime() || b.id.localeCompare(a.id));
  return cache;
}

/** Markeringarna som står kvar i PDF:en (de borttagna finns i filen för svarens skull men visas inte). */
export const aktiva = (r: Rapport) => r.data.markeringar.filter((m) => !m.borttagen);

export type RapportSida = {
  id: string;
  titel: string;
  datum: Date;
  bolag: string[];
  period?: string;
  /** Claudes läsning och PDF-markeringarna, när de finns. */
  lasning?: Rapport;
  /** Bolagets egen rapport och presentation, när de hämtats. */
  dokument: Dokument[];
  /** Rapportcallets transkript ur Quartr, när det hämtats. */
  transkript?: Transkript;
};

let sidCache: RapportSida[] | null = null;
/** Alla rapportsidor – en per id i rapportlasning/ eller rapportdokument/ – senaste först. */
export async function rapportsidor(): Promise<RapportSida[]> {
  if (sidCache) return sidCache;
  // Innehavens namn – och bevakningslistans, vars rapporter också hämtas (scripts/rapporter_hamta.py).
  const namn = new Map([...(await bevakningslista()).alla.map((b) => [b.id, b.namn] as const), ...[...(await bolagen()).values()].map((b) => [b.id, b.namn] as const)]);
  const per = new Map<string, RapportSida>();
  for (const r of await rapporter()) per.set(r.id, { id: r.id, titel: r.data.titel, datum: r.data.datum, bolag: r.data.bolag, period: r.data.period, lasning: r, dokument: [] });
  for (const d of await getCollection('rapportdokument')) {
    let s = per.get(d.data.rapport);
    if (!s) {
      const n = namn.get(d.data.bolag) ?? d.data.bolag;
      s = { id: d.data.rapport, titel: `${n} – ${d.data.period}`, datum: d.data.publicerad, bolag: [d.data.bolag], period: d.data.period, dokument: [] };
      per.set(d.data.rapport, s);
    }
    s.dokument.push(d);
  }
  // Callets transkript hör till rapportens sida; ett call utan hämtad rapport får sin egen sida med samma id.
  for (const t of await getCollection('transkript')) {
    let s = per.get(t.data.rapport);
    if (!s) {
      const n = namn.get(t.data.bolag) ?? t.data.bolag;
      s = { id: t.data.rapport, titel: `${n} – ${t.data.period}`, datum: t.data.datum, bolag: [t.data.bolag], period: t.data.period, dokument: [] };
      per.set(t.data.rapport, s);
    }
    s.transkript = t;
  }
  for (const s of per.values()) s.dokument.sort((a, b) => a.data.slag.localeCompare(b.data.slag) * -1);
  sidCache = [...per.values()].sort((a, b) => b.datum.getTime() - a.datum.getTime() || a.titel.localeCompare(b.titel, 'sv'));
  return sidCache;
}

/** Ett bolags rapportsidor, senaste först. */
export async function rapportsidorFor(bolagId: string): Promise<RapportSida[]> {
  return (await rapportsidor()).filter((s) => s.bolag.includes(bolagId));
}

/** Dokumentets id för originalet (Workern, GET /api/originalet?dok=…): rapportens id och slaget,
 *  t.ex. 2026-11-03-verisure-q3-2026-rapport – som filens namn i rapportdokument/. */
export const originalId = (d: Dokument) => `${d.data.rapport}-${d.data.slag}`;
/** En kontrollsumma av originalets adress: sidan lägger den i frågan till Workern, så att webbläsaren får hämta
 *  originalet på nytt om dokumentet hämtats om med en ny adress (annars sparar den filen för gott). */
export const originalVersion = (d: Dokument) => createHash('sha256').update(d.data.url).digest('hex').slice(0, 12);

/** HTML med rubrikerna en eller två nivåer ned (läsningen står under sin egen rubrik på sidan). */
export const rubrikerNed = (html: string, steg = 1) =>
  html.replace(/<(\/?)h([1-6])(\s[^>]*)?>/g, (_h, slut: string, n: string, rest = '') => `<${slut}h${Math.min(6, Number(n) + steg)}${slut ? '' : rest}>`);

// ---------- Rapporterna att läsa (Att göra, startsidan) ----------

const SV: Record<string, string> = { å: 'a', ä: 'a', ö: 'o', é: 'e', ü: 'u' };
/** Som slug i scripts/kallor.py – arbetsflödet Rapporter bygger rapportens id med den. */
const slugPy = (s: string) =>
  s
    .toLowerCase()
    .replace(/[åäöéü]/g, (c) => SV[c])
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** Perioden som kod, som arbetsflödet Rapporter gör den (scripts/rapporter_hamta.py, periodkod): 'Q3 2026' och
 *  '2026-Q3' → q3-2026, 'Q2 2026/27 (halvår till september)' → q2-2026-27, 'Q3 2026 och substansvärde' → q3-2026. */
export function periodkod(rapport: string): string {
  const s = String(rapport ?? '').split(/\(| och | and /)[0].trim();
  const m = s.toLowerCase().match(/^(20\d\d)[- ]?q([1-4])$/);
  if (m) return `q${m[2]}-${m[1]}`;
  return slugPy(s.replace(/\//g, '-')) || 'rapport';
}
/** Perioden att visa: '2026-Q3' (rapportläsningen) som 'Q3 2026' (rapportkalendern); annat som det står. */
export const periodText = (p: string) => p.replace(/^(20\d\d)-?Q([1-4])$/i, 'Q$2 $1');

/** Min avbockning av en rapport (dagboken, typ rapport – knappen Läst på rapportens sida och i kön på Att göra):
 *  rapportens id → det senaste beskedet; last = läst, olast = oläst igen. Rapporter utan besked finns inte i kartan. */
export type RapportLasning = { last: boolean; inlagg: string; nar: Date };
let lastCache: Map<string, RapportLasning> | null = null;
export async function lastaRapporter(): Promise<Map<string, RapportLasning>> {
  if (lastCache) return lastCache;
  const ut = new Map<string, RapportLasning>();
  const poster = (await getCollection('dagbok'))
    .filter((p) => p.data.typ === 'rapport' && p.data.rapport && (p.data.besked === 'last' || p.data.besked === 'olast'))
    .sort((a, b) => b.data.skriven.getTime() - a.data.skriven.getTime() || b.id.localeCompare(a.id));
  for (const p of poster) if (!ut.has(p.data.rapport!)) ut.set(p.data.rapport!, { last: p.data.besked === 'last', inlagg: p.id, nar: p.data.skriven });
  lastCache = ut;
  return ut;
}

export type AttLasa = {
  /** Rapportsidans id – för en rapport som inte finns på sajten det id arbetsflödet Rapporter ger den (dag-bolag-period). */
  id: string;
  bolag: string;
  namn: string;
  /** Perioden som i rapportkalendern, t.ex. "Q3 2026". */
  period: string;
  datum: Date;
  /** Rapportsidan – saknas när rapporten inte gått att hämta. */
  sida?: RapportSida;
  /** Rapportsidan, eller bolagssidan när rapporten inte finns på sajten. */
  href: string;
  /** Den största vikten i portföljerna (procent) och den som text med portföljen ("PA 5,9 %"). */
  vikt: number;
  viktText: string;
  /** Claudes läsning finns, och bolagets presentation. */
  lasning: boolean;
  presentation: boolean;
};
export type RapportKo = {
  /** Rapporterna jag inte bockat av, äldst först. */
  attLasa: AttLasa[];
  /** Alla rapporter som räknas sedan fran, lästa och olästa. */
  totalt: number;
  lasta: number;
  /** fran är portföljens egen startdag när den räknas från en senare dag än kön (fran_portfolj). */
  portfoljer: { id: string; namn: string; fran?: Date }[];
  fran: Date;
};

let koCache: RapportKo | null = null;
/** Rapporterna jag ska läsa (bevakning/regler.yaml, rapportlasning): varje kvartalsrapport sedan fran för innehaven i
 *  portföljerna – de jag äger själv –, ur rapportsidorna och, för en rapport som kommit men inte hämtats, ur
 *  rapportkalendern. En rapport räknas tills jag bockat av den som läst; ett innehav som sålts faller ur kön.
 *  Äldst först, samma dag störst vikt först. */
export async function rapporterAttLasa(): Promise<RapportKo> {
  if (koCache) return koCache;
  const r = (await regler()).rapportlasning;
  const d = await data();
  const nu = idag();
  const fran = dagStart(r.fran);
  const pfNamn = new Map(d.portfoljer.map((p) => [p.id, p.data.namn]));
  // Portföljens startdag: kön, eller en senare dag för en portfölj som lagts till senare (fran_portfolj).
  const pfFran = (pf: string) => {
    const x = r.fran_portfolj[pf];
    return x && dagStart(x) > fran ? dagStart(x) : fran;
  };
  // Innehaven i portföljerna (ej sålda): den största vikten per bolag, och den tidigaste startdagen bland portföljerna
  // bolaget finns i – ett bolag i både PA och Globalfond räknas från PA:s dag.
  const per = new Map<string, { namn: string; vikt: number; viktText: string; fran: Date }>();
  for (const i of d.innehav) {
    if (!r.portfoljer.includes(i.data.portfolj) || i.data.salt) continue;
    const v = i.data.vikt ?? 0;
    const f = pfFran(i.data.portfolj);
    const x = per.get(i.data.bolag_id);
    if (!x || v > x.vikt) per.set(i.data.bolag_id, { namn: i.data.bolag, vikt: v, viktText: `${pfNamn.get(i.data.portfolj) ?? i.data.portfolj} ${i.data.vikt_text}`, fran: x && x.fran < f ? x.fran : f });
    else if (f < x.fran) x.fran = f;
  }
  const nyckel = (bolag: string, period: string) => `${bolag}|${periodkod(period)}`;
  const poster = new Map<string, AttLasa>();
  // Rapportsidorna: hämtade rapporter och kvartalsrapporter jag läst in ur Drive.
  for (const s of await rapportsidor()) {
    const b = s.bolag.find((x) => per.has(x));
    const dag = dagStart(s.datum);
    if (!b || dag < per.get(b)!.fran || dag > nu) continue;
    if (!s.dokument.some((x) => x.data.slag === 'rapport') && s.lasning?.data.slag !== 'kvartalsrapport') continue;
    const n = nyckel(b, s.period ?? s.id);
    if (poster.has(n)) continue;
    const x = per.get(b)!;
    poster.set(n, {
      id: s.id,
      bolag: b,
      namn: x.namn,
      period: periodText(s.period ?? ''),
      datum: s.datum,
      sida: s,
      href: rapportUrl(s.id),
      vikt: x.vikt,
      viktText: x.viktText,
      lasning: Boolean(s.lasning?.body?.trim()),
      presentation: s.dokument.some((y) => y.data.slag === 'presentation'),
    });
  }
  // Rapportkalendern: en rapport som kommit (bekräftat datum) men inte finns på sajten – den läser jag hos bolaget.
  for (const k of await getCollection('rapporter')) {
    const b = k.data.bolag;
    const dag = dagStart(k.data.datum);
    // En kapitalmarknadsdag är ingen rapport att läsa – den står i tabellen Rapporter men inte i kön.
    if (!per.has(b) || !k.data.bekraftad || dag < per.get(b)!.fran || dag > nu || arKapitalmarknadsdag(k.data.rapport)) continue;
    const n = nyckel(b, k.data.rapport);
    if (poster.has(n)) continue;
    const x = per.get(b)!;
    poster.set(n, {
      id: `${iso(dag)}-${b}-${periodkod(k.data.rapport)}`,
      bolag: b,
      namn: x.namn,
      period: k.data.rapport,
      datum: dag,
      href: url.bolag(b),
      vikt: x.vikt,
      viktText: x.viktText,
      lasning: false,
      presentation: false,
    });
  }
  const lasta = await lastaRapporter();
  const alla = [...poster.values()];
  const attLasa = alla
    .filter((x) => lasta.get(x.id)?.last !== true)
    .sort((a, b) => a.datum.getTime() - b.datum.getTime() || b.vikt - a.vikt || a.namn.localeCompare(b.namn, 'sv'));
  koCache = {
    attLasa,
    totalt: alla.length,
    lasta: alla.length - attLasa.length,
    portfoljer: r.portfoljer.map((id) => ({ id, namn: pfNamn.get(id) ?? id, ...(pfFran(id) > fran ? { fran: pfFran(id) } : {}) })),
    fran,
  };
  return koCache;
}
