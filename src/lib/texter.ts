// Texterna: Claudes utkast till mail och blogginlägg (texter/ÅÅÅÅ/…, prompter/text.md) – till vem, temat, bolagen och
// underlaget (det sparade, besluten och dagboksinläggen texten bygger på) – och mina besked om dem i dagboken (typ
// text): skickad eller publicerad, med den slutliga versionen när jag ändrat något (mina ord), skickas inte (struken,
// med mitt skäl) eller tillbaka till utkast. Det senaste beskedet per text gäller. Sidorna /texter/ och /texter/<id>/,
// temasidorna, Sparat (Använt i), kön Texter (src/lib/koer.ts) och korpusen läser härifrån.
import { getCollection, type CollectionEntry } from 'astro:content';
import { data, rentText } from './data';

export type TextPost = CollectionEntry<'texter'>;
export type Status = 'utkast' | 'skickad' | 'publicerad' | 'struken';
export const STATUS_NAMN: Record<Status, string> = { utkast: 'Utkast', skickad: 'Skickat', publicerad: 'Publicerat', struken: 'Skickas inte' };
export const SLAG_NAMN: Record<'mail' | 'blogg', string> = { mail: 'Mail', blogg: 'Blogginlägg' };

export type Text = {
  id: string;
  titel: string;
  datum: Date;
  slag: 'mail' | 'blogg';
  till?: string;
  amne?: string;
  ingress?: string;
  portfoljer: string[];
  tema?: string;
  bolag: string[];
  underlag: string[];
  beslut: string[];
  dagbok: string[];
  /** Utkastet (Claudes ord) som HTML och text. */
  html: string;
  text: string;
  /** Mitt senaste besked – utkast när inget givits – och när det gavs. */
  status: Status;
  nar?: Date;
  /** Den slutliga versionen jag skickade eller publicerade (mina ord), när jag lämnat den. */
  slutlig?: { html: string; text: string; inlagg: string; nar: Date };
  /** Mitt skäl när texten inte ska skickas (mina ord). */
  skal?: string;
  href: string;
  fil: string;
};

export const textUrl = (id: string) => `/texter/${id}/`;

let cache: Text[] | null = null;

/** Alla texter, senast först, med mitt senaste besked. */
export async function texter(): Promise<Text[]> {
  if (cache) return cache;
  const poster = await getCollection('texter').catch(() => [] as TextPost[]);
  const besked = (await data()).dagbok
    .filter((p) => p.data.typ === 'text' && p.data.avser)
    .sort((a, b) => a.data.skriven.getTime() - b.data.skriven.getTime() || a.id.localeCompare(b.id));
  // Per text: det senaste beskedet; den senaste slutliga versionen står kvar så länge texten är skickad eller publicerad.
  const lage = new Map<string, { status: Status; nar: Date; slutlig?: Text['slutlig']; skal?: string }>();
  for (const p of besked) {
    const id = p.data.avser!;
    const fore = lage.get(id);
    const b = p.data.besked;
    const status: Status = b === 'skickad' || b === 'publicerad' || b === 'struken' ? b : 'utkast';
    const html = p.rendered?.html ?? '';
    const ren = rentText(html).replace(/\s+/g, ' ').trim();
    const slutlig =
      status === 'skickad' || status === 'publicerad' ? (p.data.slutlig ? { html, text: ren, inlagg: p.id, nar: p.data.skriven } : fore?.slutlig) : undefined;
    const skal = status === 'struken' && !(p.body ?? '').trim().startsWith('Skickas inte:') ? ren : undefined;
    lage.set(id, { status, nar: p.data.skriven, ...(slutlig ? { slutlig } : {}), ...(skal ? { skal } : {}) });
  }
  cache = poster
    .map((t) => {
      const l = lage.get(t.id);
      const html = t.rendered?.html ?? '';
      return {
        id: t.id,
        titel: t.data.titel,
        datum: t.data.datum,
        slag: t.data.slag,
        ...(t.data.till ? { till: t.data.till } : {}),
        ...(t.data.amne ? { amne: t.data.amne } : {}),
        ...(t.data.ingress ? { ingress: t.data.ingress } : {}),
        portfoljer: t.data.portfoljer,
        ...(t.data.tema ? { tema: t.data.tema } : {}),
        bolag: t.data.bolag,
        underlag: t.data.underlag,
        beslut: t.data.beslut,
        dagbok: t.data.dagbok,
        html,
        text: rentText(html).replace(/\s+/g, ' ').trim(),
        status: l?.status ?? 'utkast',
        ...(l ? { nar: l.nar } : {}),
        ...(l?.slutlig ? { slutlig: l.slutlig } : {}),
        ...(l?.skal ? { skal: l.skal } : {}),
        href: textUrl(t.id),
        fil: `texter/${t.id.slice(0, 4)}/${t.id}.md`,
      } satisfies Text;
    })
    .sort((a, b) => b.datum.getTime() - a.datum.getTime() || b.id.localeCompare(a.id));
  return cache;
}

/** Utkasten – de jag inte skickat, publicerat eller strukit än – äldst först (kön Texter). */
export async function utkast(): Promise<Text[]> {
  return (await texter()).filter((t) => t.status === 'utkast').reverse();
}
