// Sparringen (agenten sparringpartnern, körningen Sparringpartnern): Claudes svar på kommentarerna till mina markeringar
// och på mina tankar i dagboken – en fråga besvaras, en tes prövas, en åsikt utmanas. En fil per körning i sparring/
// (sparring/_om-sparring.md); varje svar är en del i texten, "## Rubrik {#svarets id}", och raden med samma id i
// huvudets lista svar. Sidan /sparring/ visar alla; Markeringar.astro lägger svaret under markeringen på dess sida och
// DagbokPost.astro under tanken – och anteckningens sida under en anteckning jag bett den pröva (src/lib/anteckningar.ts).
// Claudes ord, aldrig mina.
import { getCollection, type CollectionEntry } from 'astro:content';
import { efterbehandla } from './loader';

export type Korning = CollectionEntry<'sparring'>;
export type SvarRad = Korning['data']['svar'][number];
export type Svar = SvarRad & {
  /** Körningens dag. */
  datum: Date;
  /** Filen (id utan .md), för länken till sidan. */
  fil: string;
  /** Svarets text som HTML (delen under rubriken), eller tom text när delen saknas. */
  html: string;
  /** Texten utan taggar, för kortformen under markeringen. */
  text: string;
};

export const KORNING = 'Sparringpartnern';

export const SLAG = { fraga: 'Fråga', tes: 'Tes', asikt: 'Åsikt', syntes: 'Syntes' } as const;
export const STATUS = {
  besvarad: 'Besvarad',
  haller: 'Håller',
  'haller-inte': 'Håller inte',
  oavgjort: 'Oavgjort',
  utmanad: 'Utmanad',
  oppen: 'Öppen',
} as const;
export type Status = keyof typeof STATUS;
/** Taggens färg per status (global.css). */
export const STATUS_TAGG: Record<Status, string> = {
  besvarad: '',
  haller: 'tagg--ljus',
  'haller-inte': 'tagg--varning',
  oavgjort: 'tagg--bevaka',
  utmanad: 'tagg--bevaka',
  oppen: '',
};

const RUBRIK_ID = /\s*\{#([a-z0-9][a-z0-9-]*)\}\s*$/;

/** Körningens text som HTML: "{#id}" sist i en rubrik blir rubrikens id. */
export function textHtml(k: Korning): string {
  const html = (k.rendered?.html ?? '').replace(/<h([1-6])(\s+id="[^"]*")?>([\s\S]*?)<\/h\1>/g, (hela, niva: string, _id: string, text: string) => {
    const m = text.match(RUBRIK_ID);
    return m ? `<h${niva} id="${m[1]}">${text.replace(RUBRIK_ID, '')}</h${niva}>` : hela;
  });
  return efterbehandla(html);
}

/** Delarna i texten per svar-id: allt från "<h2 id=…>" till nästa h2 (utan rubriken). */
function delar(k: Korning): Map<string, string> {
  const html = textHtml(k);
  const ut = new Map<string, string>();
  const re = /<h2 id="([^"]+)">[\s\S]*?<\/h2>/g;
  const traffar: { id: string; slut: number; start: number }[] = [];
  for (let m = re.exec(html); m; m = re.exec(html)) traffar.push({ id: m[1], start: m.index, slut: m.index + m[0].length });
  traffar.forEach((t, i) => ut.set(t.id, html.slice(t.slut, traffar[i + 1]?.start ?? html.length).trim()));
  return ut;
}

const avtagg = (html: string) =>
  html
    .replace(/<blockquote>[\s\S]*?<\/blockquote>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

let cache: { korningar: Korning[]; svar: Svar[] } | null = null;

async function ladda() {
  if (cache) return cache;
  const korningar = (await getCollection('sparring')).sort((a, b) => b.data.datum.getTime() - a.data.datum.getTime() || b.id.localeCompare(a.id));
  const svar: Svar[] = [];
  for (const k of korningar) {
    const d = delar(k);
    for (const s of k.data.svar) {
      const html = d.get(s.id) ?? '';
      svar.push({ ...s, datum: k.data.datum, fil: k.id, html, text: avtagg(html) });
    }
  }
  cache = { korningar, svar };
  return cache;
}

/** Körningarna, senaste först. */
export async function korningar(): Promise<Korning[]> {
  return (await ladda()).korningar;
}
/** Alla svar, senaste körningen först och i filens ordning inom den. */
export async function allaSvar(): Promise<Svar[]> {
  return (await ladda()).svar;
}
/** Adressen till ett svar på sidan Sparring. */
export const svarUrl = (s: { id: string }) => `/sparring/#${s.id}`;

export type Kopplad = { avser: string; avser_typ: 'markering' | 'tanke' | 'sida' | 'anteckning'; andring?: string; sida?: string; titel?: string };
/** Allt ett svar besvarar: markeringen eller tanken i avser och, för ett samlat svar, de i ocksa. */
export function besvarar(s: SvarRad): Kopplad[] {
  return [{ avser: s.avser, avser_typ: s.avser_typ, andring: s.andring, sida: s.sida, titel: s.titel }, ...(s.ocksa ?? [])];
}

/** Det senaste svaret per markering eller tanke (avser, också i ett samlat svar), senaste körningen vinner. */
export async function senastePerAvser(): Promise<Map<string, Svar>> {
  const ut = new Map<string, Svar>();
  for (const s of await allaSvar()) for (const k of besvarar(s)) if (!ut.has(k.avser)) ut.set(k.avser, s);
  return ut;
}

/** Svaren på markeringarna på en sida: markeringens id → senaste svaret. */
export async function svarForSida(sida: string): Promise<Map<string, Svar>> {
  const ut = new Map<string, Svar>();
  for (const s of await allaSvar())
    for (const k of besvarar(s)) if (k.avser_typ === 'markering' && k.sida === sida && !ut.has(k.avser)) ut.set(k.avser, s);
  return ut;
}

/** Mina avbockningar: svarets id → det senaste beskedet i dagboken (typ sparring, knappen Läst på /sparring/) –
 *  last = läst, hanterat; olast = oläst igen. Svar utan besked finns inte i kartan. */
export type Lasning = { last: boolean; inlagg: string; nar: Date };
export async function lasta(): Promise<Map<string, Lasning>> {
  const ut = new Map<string, Lasning>();
  const poster = (await getCollection('dagbok'))
    .filter((p) => p.data.typ === 'sparring' && p.data.svar && (p.data.besked === 'last' || p.data.besked === 'olast'))
    .sort((a, b) => b.data.skriven.getTime() - a.data.skriven.getTime() || b.id.localeCompare(a.id));
  for (const p of poster) if (!ut.has(p.data.svar!)) ut.set(p.data.svar!, { last: p.data.besked === 'last', inlagg: p.id, nar: p.data.skriven });
  return ut;
}

/** Svaren på ett dagboksinlägg (en tanke), äldsta först. */
export async function svarForInlagg(id: string): Promise<Svar[]> {
  return (await allaSvar())
    .filter((s) => besvarar(s).some((k) => k.avser_typ === 'tanke' && k.avser === id))
    .sort((a, b) => a.datum.getTime() - b.datum.getTime());
}

/** Körningen: schemat och om den är aktiv (bevakning/korningar.yaml). */
export async function korningen(): Promise<{ aktiv: boolean; schema: string }> {
  const k = (await getCollection('korningar')).find((x) => x.data.namn === KORNING);
  return { aktiv: Boolean(k && k.data.aktiv && !k.data.borttagen), schema: k?.data.schema ?? '' };
}

/** Kortformen för webbläsaren: det som Markeringar.astro skickar med till markera.ts. */
export function kortform(s: Svar, max = 420): { id: string; status: Status; statusNamn: string; slag: string; rubrik: string; text: string; url: string; datum: string } {
  const text = s.text.length > max ? `${s.text.slice(0, max - 1).trimEnd()}…` : s.text;
  return { id: s.id, status: s.status, statusNamn: STATUS[s.status], slag: SLAG[s.slag], rubrik: s.rubrik, text, url: svarUrl(s), datum: s.datum.toISOString().slice(0, 10) };
}
