// Idégenereringen (ideer/, ideer/_om-ideer.md): veckans idéer ur screenfilen – körningarna, senaste först, adressen och
// tickerns nyckel och Yahoo-form (samma regler som kod() och yahoo() i scripts/ideer.py).
import { getCollection, type CollectionEntry } from 'astro:content';

export type Ide = CollectionEntry<'ideer'>;
export const ideUrl = (id: string) => `/ideer/${id}/`;
export const PRIO: Record<number, string> = { 1: 'Prio 1 – nu', 2: 'Prio 2 – snart', 3: 'Prio 3 – sen' };

let cache: Ide[] | null = null;
/** Alla körningar, senaste först. */
export async function ideer(): Promise<Ide[]> {
  if (!cache) cache = (await getCollection('ideer')).sort((a, b) => b.data.datum.getTime() - a.data.datum.getTime() || b.id.localeCompare(a.id));
  return cache;
}

const USA = ['US', 'UW', 'UN', 'UQ', 'UA', 'UR', 'UV', 'UP', 'UF'];
const YAHOO: Record<string, string> = {
  LN: '.L', SW: '.SW', SE: '.SW', SS: '.ST', NO: '.OL', DC: '.CO', FH: '.HE', GR: '.DE', GY: '.DE', FP: '.PA', NA: '.AS', IM: '.MI', SM: '.MC', SQ: '.MC',
  BB: '.BR', PW: '.WA', AV: '.VI', ID: '.IR', GA: '.AT', PL: '.LS', CN: '.TO', CT: '.TO', JP: '.T', JT: '.T', HK: '.HK', AU: '.AX', AT: '.AX', SP: '.SI',
  KS: '.KS', TT: '.TW', IN: '.NS', IS: '.NS',
};
/** Bolagets nyckel ur Bloombergs ticker: «ADBE UW Equity» och «ADBE US» → «ADBE US». */
export function kod(ticker: string): string {
  const d = ticker.toUpperCase().replace(' EQUITY', '').split(/\s+/).filter(Boolean);
  return d.length < 2 ? d.join(' ') : `${d[0]} ${USA.includes(d[1]) ? 'US' : d[1]}`;
}
/** Bolagets id i facit (bevakning/data/ideer.yaml): nyckeln i gemener med bindestreck. */
export const facitId = (ticker: string) => kod(ticker).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
/** Yahoo-formen av tickern, till formuläret för analyslistan: ADBE US → ADBE, FOUR LN → FOUR.L. */
export function yahoo(ticker: string): string | null {
  const [t0, land] = kod(ticker).split(' ');
  if (!land) return null;
  let t = t0.replace('/', '-');
  if (land === 'US') return t;
  if (!YAHOO[land]) return null;
  if ((land === 'SS' || land === 'DC') && t.length >= 5 && 'ABCDR'.includes(t.at(-1)!) && !t.includes('-')) t = `${t.slice(0, -1)}-${t.at(-1)}`;
  return t + YAHOO[land];
}

/** Poängkortet (ideer/_om-ideer.md): de fem sakerna rangordningen vilar på, med vikterna – 1–5 på var och en. */
export const KORT: { id: 'kvalitet' | 'pris' | 'tillfalligt' | 'provbar' | 'drivare'; namn: string; vikt: number; fraga: string }[] = [
  { id: 'kvalitet', namn: 'Kvalitet', vikt: 0.3, fraga: 'Kvalitet och beständighet: hur hög och stabil avkastningen på kapitalet är och om den går att förklara, hur stor del av intäkterna som kommer tillbaka, och hur säkert affären finns om tio år' },
  { id: 'pris', namn: 'Värdering', vikt: 0.3, fraga: 'Värdering: hur billigt bolaget är efter aktieersättning, mot sektorn och mot sin egen historia' },
  { id: 'tillfalligt', namn: 'Övergående problem', vikt: 0.2, fraga: 'Övergående problem: hur troligt det är att det som tryckt kursen går över, utan att rörelsen försämras' },
  { id: 'provbar', namn: 'Svar inom ett år', vikt: 0.1, fraga: 'Svar inom ett år: om det finns en händelse eller siffra inom ett år som visar om idén håller' },
  { id: 'drivare', namn: 'Nytt i portföljen', vikt: 0.1, fraga: 'Nytt i portföljen: om bolaget tillför en värdedrivare som portföljerna inte redan har' },
];
/** Kortets samlade poäng 0–100: det viktade medlet av de fem betygen. */
export const kortPoang = (k: Record<string, number> | null | undefined) => (k ? Math.round((KORT.reduce((s, d) => s + d.vikt * (k[d.id] ?? 0), 0) / 5) * 100) : null);
