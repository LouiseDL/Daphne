// Formen (prompter/formen.md, formen/_om-formen.md): hur jag vill att materialet ser ut, lärd ur mina kommentarer av
// agenten Redaktören. Här läses Redaktörens logg (formen/logg.yaml) – vilka kommentarer som bara handlade om formen
// (bara_form: true) och vilka regler de blev – så att sajten kan visa Formen i stället för ett svar under markeringen
// (Markeringar.astro, markera.ts) och låta bli att räkna dem bland Mina frågor och teser (fragor.ts). Sparringpartnern
// svarar inte på dem.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import YAML from 'yaml';

type Post = {
  markering?: string;
  tanke?: string;
  andring?: string;
  sida?: string;
  datum?: string | Date;
  utfall?: string;
  bara_form?: boolean;
  regler?: string[];
  /** En notering: vad jag gillade, i några ord (noteringarna står bara i loggen, inte i Formen). */
  vad?: string;
};

/** Kortformen som markera.ts visar under markeringen – samma form som Sparringpartnerns svar, med `av`. */
export type FormSvar = { id: string; status: string; statusNamn: string; slag: string; rubrik: string; text: string; url: string; datum: string; av: string };

let poster: Post[] | null = null;
let regelnamn: Map<string, string> | null = null;
let forslagen: Map<string, { id: string; status: string; titel: string }> | null = null;

/** Redaktörens förslag i Tes-banken (slag form): regelns nummer → förslaget. En regel kommer in i Formen först när jag
 *  godkänt förslaget. */
function lasForslag(): Map<string, { id: string; status: string; titel: string }> {
  if (forslagen) return forslagen;
  forslagen = new Map();
  try {
    const t = readFileSync(join(process.cwd(), 'tesbank', 'oversikt.md'), 'utf-8');
    const m = t.match(/^---\n([\s\S]*?)\n---/);
    const y = m ? (YAML.parse(m[1]) as { forslag?: { id: string; slag?: string; form?: string; status: string; titel: string }[] }) : null;
    for (const f of y?.forslag ?? []) if (f.slag === 'form' && f.form) forslagen.set(f.form, { id: f.id, status: f.status, titel: f.titel.replace(/^Formen:\s*/, '') });
  } catch {
    /* Tes-banken går inte att läsa – inga förslag */
  }
  return forslagen;
}

function lasPoster(): Post[] {
  if (poster) return poster;
  try {
    const y = YAML.parse(readFileSync(join(process.cwd(), 'formen', 'logg.yaml'), 'utf-8')) as { poster?: Post[] } | null;
    poster = Array.isArray(y?.poster) ? y!.poster : [];
  } catch {
    poster = [];
  }
  return poster;
}

/** Regelns och noteringens namn ur Formen: numret i HTML-kommentaren sist på raden → den feta början (eller början av raden). */
function lasRegler(): Map<string, string> {
  if (regelnamn) return regelnamn;
  regelnamn = new Map();
  try {
    const t = readFileSync(join(process.cwd(), 'prompter', 'formen.md'), 'utf-8');
    for (const rad of t.split('\n')) {
      const nr = rad.match(/<!--\s*((?:form|not)-\d+)\s*-->\s*$/)?.[1];
      if (!nr) continue;
      const fet = rad.match(/^- \*\*(.+?)\*\*/)?.[1];
      const namn = (fet ?? rad.replace(/^- /, '').replace(/\*.*$/, '')).replace(/\.$/, '').trim();
      regelnamn.set(nr, namn);
    }
  } catch {
    /* Formen saknas – inga namn */
  }
  return regelnamn;
}

/** Den senaste loggposten per markering (id → post). */
function senastePerMarkering(): Map<string, Post> {
  const m = new Map<string, Post>();
  for (const p of lasPoster()) if (p.markering) m.set(p.markering, p);
  return m;
}

/** Är kommentaren – med just den här ändringen – bara om formen? Då svarar Sparringpartnern inte, och den är ingen fråga. */
export function baraForm(markering: string, andring?: string): boolean {
  const p = senastePerMarkering().get(markering);
  return Boolean(p?.bara_form && (!andring || !p.andring || p.andring === andring));
}

/** Formens svar på markeringarna på en sida: markeringens id → kortformen, för dem som bara handlade om formen. */
export function formenForSida(sida: string): Record<string, FormSvar & { andring?: string }> {
  const namn = lasRegler();
  const forslag = lasForslag();
  const ut: Record<string, FormSvar & { andring?: string }> = {};
  for (const [id, p] of senastePerMarkering()) {
    if (p.sida !== sida || !p.bara_form) continue;
    const nr = p.regler ?? [];
    const notering = p.utfall === 'notering';
    const inforda = notering ? [] : nr.map((r) => namn.get(r)).filter((x): x is string => Boolean(x));
    const vantar = nr.filter((r) => !namn.has(r)).map((r) => forslag.get(r)).filter((x) => x && x.status === 'vantar') as { id: string; titel: string }[];
    const datum = p.datum instanceof Date ? p.datum.toISOString().slice(0, 10) : String(p.datum ?? '').slice(0, 10);
    const delar: string[] = [];
    if (notering) delar.push(`Noterat av Redaktören${p.vad ? `: ${p.vad.replace(/\.$/, '')}` : ''}. Blir ett förslag till Formen om jag gillar samma sak igen.`);
    if (inforda.length) delar.push(`I Formen: ${inforda.join(' · ')}.`);
    if (vantar.length) delar.push(`Föreslaget för Formen, väntar på mitt besked: ${vantar.map((f) => `${f.titel} (${f.id})`).join(' · ')}.`);
    ut[id] = {
      id,
      andring: p.andring,
      status: 'form',
      statusNamn: notering ? 'notering' : inforda.length ? 'regel' : vantar.length ? 'förslag' : 'läst',
      slag: 'form',
      rubrik: inforda[0] ?? vantar[0]?.titel ?? (notering ? 'Notering' : 'Formen'),
      text: delar.length ? delar.join(' ') : 'Läst av Redaktören – handlar om formen, inte om bolaget.',
      url: !inforda.length && vantar.length ? `/folj-upp/#${vantar[0].id.toLowerCase()}` : '/prompter/formen/',
      datum,
      av: 'Formen',
    };
  }
  return ut;
}
