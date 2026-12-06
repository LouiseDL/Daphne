// Handboken: kapitlen i handbok/ (en fil per kapitel, sedan 13 november 2026) i ordning, med adressen
// /handbok/<kapitel>/ – filnamnet utan ordningstalet (01-menyn.md → menyn).
import { getCollection, type CollectionEntry } from 'astro:content';

export type Kapitel = CollectionEntry<'handbok'>;

export const kapitelSlug = (k: Kapitel) => k.id.replace(/^\d+-/, '');
export const kapitelHref = (k: Kapitel) => `/handbok/${kapitelSlug(k)}/`;

/** Inledningen (ordning 0) och kapitlen i ordning. */
export async function handboken(): Promise<{ inledning: Kapitel | null; kapitel: Kapitel[] }> {
  const alla = (await getCollection('handbok')).sort((a, b) => a.data.ordning - b.data.ordning || a.id.localeCompare(b.id));
  return { inledning: alla.find((k) => k.data.ordning === 0) ?? null, kapitel: alla.filter((k) => k.data.ordning > 0) };
}

/** Kapitlets första mening, utan Markdown – raden under rubriken i innehållsförteckningen. */
export function ingress(k: Kapitel, max = 190): string {
  const stycke =
    (k.body ?? '')
      .split(/\n\s*\n/)
      .map((s) => s.trim())
      .find((s) => s && !/^(#|\||[-*] |\d+\. |<)/.test(s)) ?? '';
  const ren = stycke
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`]/g, '')
    .replace(/\s+/g, ' ');
  const mening = ren.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? ren;
  return mening.length > max ? mening.slice(0, max).replace(/\s+\S*$/, '') + ' …' : mening;
}
