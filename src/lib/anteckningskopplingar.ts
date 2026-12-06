// Det i mina anteckningar som resten av sajten räknar med (sedan 17 november 2026). Allt räknas vid bygget ur den
// senaste versionen av varje anteckning (src/lib/anteckningar.ts); det som tillkommit får sin tid från den version där
// det först stod.
//
// - Färgerna: det jag färgat grönt eller rött – textfärgen eller överstrykningen, [text]{grön} eller
//   [text]{röd-markering} – är en markering, som en överstrykning på sajtens andra sidor: Gillar · Gillar inte, Min
//   checklista, Analysdatabanken, djupdykningen och sidan Markeringar räknar med den (src/lib/markeringar.ts, kalla
//   anteckning). Gult och blått räknas inte. Sparringpartnern svarar inte på dem – den läser markeringarna i dagboken –
//   utan bara på de anteckningar jag ber den pröva.
// - Frågorna: en rad som slutar med frågetecken är en fråga, öppen tills jag stryker den eller bockar av den. Den står
//   under Mina frågor och teser på bolagssidan och följer med till mötesförberedelsen, förstudien, djupdykningen och
//   analysutkastet (src/lib/fragor.ts). Inte i bolagsmötena, där frågorna oftast redan är ställda, och inte i en
//   anteckning jag bett Sparringpartnern pröva – där står hela anteckningen redan bland frågorna.
// - Lärdomarna: en rad som börjar med "Lärdom:" står i lärdomsbanken (src/lib/lardomar.ts).
// - Före ett beslut: anteckningarna om bolaget som jag skrev det sista halvåret före beslutet (Beslutsloggen och Facit).
import { radHtml, renRad } from './anteckningmd';
import { anteckningar, SORT_NAMN, type Anteckning } from './anteckningar';
import type { Markering } from './markeringar';

export type Farg = 'gron' | 'rod';

/** FNV-1a, kort – id:n ur texten, så att samma markering, fråga eller lärdom har samma id i varje bygge. */
export function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36).padStart(7, '0');
}

const AVESC: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };
const avEsc = (s: string) => s.replace(/&(?:amp|lt|gt|quot|#39);/g, (e) => AVESC[e] ?? e);
const luft = (s: string) => s.replace(/\s+/g, ' ');

/** En rad som ren text med elementen den står i – start och slut i texten, och hur djupt de ligger (0 ytterst). */
type Element = { tagg: string; klass: string; start: number; slut: number; djup: number };
function rad(rad: string): { ren: string; element: Element[] } {
  const html = radHtml(rad);
  const oppna: { tagg: string; klass: string; start: number }[] = [];
  const element: Element[] = [];
  let ren = '';
  for (const m of html.matchAll(/<(\/?)([a-z]+)([^>]*)>|([^<]+)/g)) {
    if (m[4] !== undefined) {
      ren += avEsc(m[4]);
      continue;
    }
    const [, stang, tagg, attr] = m;
    if (tagg === 'img' || tagg === 'br') continue;
    if (!stang) {
      oppna.push({ tagg, klass: /class="([^"]*)"/.exec(attr)?.[1] ?? '', start: ren.length });
      continue;
    }
    for (let i = oppna.length - 1; i >= 0; i--)
      if (oppna[i].tagg === tagg) {
        const o = oppna.splice(i)[0];
        element.push({ ...o, slut: ren.length, djup: i });
        break;
      }
  }
  return { ren, element };
}

/** Raden utan det som står först: rubrikens #, listans tecken, rutan att bocka av och citatets >. */
const INNEHALL = /^\s*(?:#{1,3}\s+|>\s?|(?:[-*+]|\d{1,3}[.)])\s+(?:\[( |x|X)\]\s+)?)?/;
const RUBRIK = /^\s*#{1,3}\s+/;

type Rad = { text: string; rubrik?: string; bockad: boolean };
/** Raderna i en anteckning med rubriken de står under (anteckningens egna rubriker – # ## ###). */
function rader(md: string): Rad[] {
  const ut: Rad[] = [];
  let rubrik: string | undefined;
  for (const r of (md ?? '').replace(/\r\n?/g, '\n').split('\n')) {
    if (!r.trim() || /^\s*-{3,}\s*$/.test(r)) continue;
    const m = INNEHALL.exec(r);
    const text = r.slice(m?.[0].length ?? 0);
    if (RUBRIK.test(r)) rubrik = renRad(text).trim() || rubrik;
    ut.push({ text, rubrik: RUBRIK.test(r) ? undefined : rubrik, bockad: m?.[1] === 'x' || m?.[1] === 'X' });
  }
  return ut;
}

export type FargDel = { farg: Farg; citat: string; fore: string; efter: string; rubrik?: string };
/** Det jag färgat grönt eller rött, i textens ordning. Röd text i en grön överstrykning är grön – överstrykningen
 *  ligger ytterst och gäller. */
export function fargadeDelar(md: string): FargDel[] {
  const ut: FargDel[] = [];
  for (const r of rader(md)) {
    const { ren, element } = rad(r.text);
    const farg = (e: Element): Farg | null => (/\ban-[fm]-gron\b/.test(e.klass) ? 'gron' : /\ban-[fm]-rod\b/.test(e.klass) ? 'rod' : null);
    const fargade = element.filter((e) => farg(e) && ren.slice(e.start, e.slut).trim());
    const valda = fargade.filter((a) => !fargade.some((b) => b !== a && b.start === a.start && b.slut === a.slut && b.djup < a.djup));
    for (const e of valda.sort((a, b) => a.start - b.start))
      ut.push({
        farg: farg(e)!,
        citat: luft(ren.slice(e.start, e.slut)).trim(),
        fore: luft(ren.slice(Math.max(0, e.start - 90), e.start)).trimStart(),
        efter: luft(ren.slice(e.slut, e.slut + 90)).trimEnd(),
        ...(r.rubrik ? { rubrik: r.rubrik } : {}),
      });
  }
  return ut;
}

export type Fragerad = { text: string; oppen: boolean; rubrik?: string };
/** Raderna som slutar med frågetecken. Öppen tills jag stryker hela raden eller bockar av den. */
export function fragerader(md: string): Fragerad[] {
  const ut: Fragerad[] = [];
  for (const r of rader(md)) {
    const { ren, element } = rad(r.text);
    const text = luft(ren).trim();
    if (!/\?["”'’)\]]*$/.test(text)) continue;
    const borjan = ren.length - ren.trimStart().length;
    const slut = ren.trimEnd().length;
    const struken = element.some((e) => e.tagg === 'del' && e.start <= borjan && e.slut >= slut);
    ut.push({ text, oppen: !(r.bockad || struken), ...(r.rubrik ? { rubrik: r.rubrik } : {}) });
  }
  return ut;
}

/** Raderna som börjar med "Lärdom:" – lärdomen är resten av raden, mina ord. */
export function lardomsrader(md: string): string[] {
  const ut: string[] = [];
  for (const r of rader(md)) {
    const text = luft(renRad(r.text)).trim();
    const m = /^lärdom\s*:\s*(.+)$/i.exec(text);
    if (m && m[1].trim()) ut.push(m[1].trim());
  }
  return ut;
}

/** När något först stod i anteckningen: versionen och tiden, per nyckel (samma nyckel = samma sak). */
function forstaGangen(a: Anteckning, nycklar: (md: string) => string[]): Map<string, { tid: Date; inlagg: string }> {
  const forst = new Map<string, { tid: Date; inlagg: string }>();
  for (const v of a.versioner) for (const k of nycklar(v.text)) if (!forst.has(k)) forst.set(k, { tid: v.skriven, inlagg: v.inlagg });
  return forst;
}
/** Nycklarna med ordningsnumret när samma sak står flera gånger. */
function numrerade<T>(lista: T[], nyckel: (x: T) => string): { x: T; k: string }[] {
  const n = new Map<string, number>();
  return lista.map((x) => {
    const k = nyckel(x);
    const i = (n.get(k) ?? 0) + 1;
    n.set(k, i);
    return { x, k: i > 1 ? `${k}|${i}` : k };
  });
}

const fargNyckel = (d: FargDel) => `${d.farg}|${d.citat}`;

/** Färgerna i alla anteckningar som markeringar, en sida per anteckning (src/lib/markeringar.ts tar in dem). */
export async function anteckningsmarkeringar(): Promise<{ sida: string; titel: string; markeringar: Markering[] }[]> {
  const ut: { sida: string; titel: string; markeringar: Markering[] }[] = [];
  for (const a of await anteckningar()) {
    const delar = numrerade(fargadeDelar(a.text), fargNyckel);
    if (!delar.length) continue;
    const forst = forstaGangen(a, (md) => numrerade(fargadeDelar(md), fargNyckel).map((x) => x.k));
    ut.push({
      sida: a.href,
      titel: a.titel,
      markeringar: delar.map(({ x, k }) => {
        const f = forst.get(k) ?? { tid: a.andrad, inlagg: a.inlagg };
        const nar = f.tid.toISOString();
        return {
          id: `${a.id}-m${hash(k)}`,
          andring: f.inlagg,
          farg: x.farg,
          citat: x.citat,
          ...(x.fore ? { fore: x.fore } : {}),
          ...(x.efter ? { efter: x.efter } : {}),
          ...(x.rubrik ? { rubrik: x.rubrik } : {}),
          skapad: nar,
          andrad: nar,
          inlagg: f.inlagg,
          sida: a.href,
          titel: a.titel,
          bolag: a.bolag,
          kalla: 'anteckning' as const,
        };
      }),
    });
  }
  return ut;
}

export type Anteckningsfraga = { id: string; text: string; oppen: boolean; datum: Date; href: string; anteckning: Anteckning };
/** Frågorna i bolagets anteckningar – inte i bolagsmötena och inte i det jag bett Sparringpartnern pröva. */
export async function anteckningsfragor(bolagId: string): Promise<Anteckningsfraga[]> {
  const ut: Anteckningsfraga[] = [];
  for (const a of await anteckningar()) {
    if (!a.bolag.includes(bolagId) || a.sort === 'mote' || a.provaInlagg || a.svar.length) continue;
    const fragor = numrerade(fragerader(a.text), (f) => f.text);
    if (!fragor.length) continue;
    const forst = forstaGangen(a, (md) => numrerade(fragerader(md), (f) => f.text).map((x) => x.k));
    for (const { x, k } of fragor)
      ut.push({ id: `${a.id}-f${hash(k)}`, text: x.text, oppen: x.oppen, datum: forst.get(k)?.tid ?? a.andrad, href: textfragment(a.href, x.text), anteckning: a });
  }
  return ut;
}

export type Anteckningslardom = { id: string; mening: string; skriven: Date; href: string; anteckning: Anteckning };
/** Lärdomarna i alla anteckningar ("Lärdom:" först på raden). */
export async function anteckningslardomar(): Promise<Anteckningslardom[]> {
  const ut: Anteckningslardom[] = [];
  for (const a of await anteckningar()) {
    const lardomar = numrerade(lardomsrader(a.text), (l) => l);
    if (!lardomar.length) continue;
    const forst = forstaGangen(a, (md) => numrerade(lardomsrader(md), (l) => l).map((x) => x.k));
    for (const { x, k } of lardomar) ut.push({ id: `${a.id}-l${hash(k)}`, mening: x, skriven: forst.get(k)?.tid ?? a.andrad, href: textfragment(a.href, `Lärdom: ${x}`), anteckning: a });
  }
  return ut;
}

/** Så långt tillbaka en anteckning räknas som skriven före ett beslut. */
export const FORE_BESLUT_DAGAR = 182;
export type ForeBeslut = { anteckning: Anteckning; skriven: Date; andradEfter: boolean };
/** Anteckningarna om bolaget som jag började skriva det sista halvåret före beslutet (till och med beslutsdagen) –
 *  med om de ändrats efteråt, så att Facit inte blandar ihop det jag tänkte då med det jag vet nu. */
export async function anteckningarForeBeslut(bolagId: string, datum: Date): Promise<ForeBeslut[]> {
  const slut = datum.getTime() + 864e5;
  const fran = datum.getTime() - FORE_BESLUT_DAGAR * 864e5;
  return (await anteckningar())
    .filter((a) => a.bolag.includes(bolagId) && a.skapad.getTime() < slut && a.skapad.getTime() >= fran)
    .map((a) => ({ anteckning: a, skriven: a.skapad, andradEfter: a.andrad.getTime() >= slut }))
    .sort((x, y) => y.skriven.getTime() - x.skriven.getTime());
}

/** Bolagets anteckningar som underlag till Claudes genomgångar (förstudien, djupdykningen, analysutkastet och
 *  mötesförberedelsen): senaste först, texten utan formatering (kortad till maxText – hela står i filen) och det jag
 *  färgat grönt och rött och mina öppna frågor för sig. Mina ord, ordagrant. */
export async function anteckningsunderlag(bolagId: string, { max = 40, maxText = 6000 }: { max?: number; maxText?: number } = {}) {
  const iso = (d: Date) => d.toISOString();
  return (await anteckningar())
    .filter((a) => a.bolag.includes(bolagId))
    .slice(0, max)
    .map((a) => {
      const delar = fargadeDelar(a.text);
      const fragor = a.sort === 'mote' ? [] : fragerader(a.text).filter((f) => f.oppen);
      const text = a.ren.length > maxText ? `${a.ren.slice(0, maxText - 1).trimEnd()}…` : a.ren;
      return {
        id: a.id,
        href: a.href,
        fil: `dagbok/${a.inlagg.slice(0, 4)}/${a.inlagg}.md`,
        sort: SORT_NAMN[a.sort],
        datum: iso(a.datum).slice(0, 10),
        skriven: iso(a.skapad),
        andrad: iso(a.andrad),
        titel: a.titel,
        text,
        ...(text !== a.ren ? { kortad: true } : {}),
        ...(delar.some((d) => d.farg === 'gron') ? { gillar: delar.filter((d) => d.farg === 'gron').map((d) => d.citat) } : {}),
        ...(delar.some((d) => d.farg === 'rod') ? { gillar_inte: delar.filter((d) => d.farg === 'rod').map((d) => d.citat) } : {}),
        ...(fragor.length ? { fragor: fragor.map((f) => f.text) } : {}),
        ...(a.prova ? { provad: true } : {}),
      };
    });
}

/** Kodningen i ett textfragment (#:~:text=…): bindestreck, kommatecken och & kodas också. */
const tf = (s: string) => encodeURIComponent(s).replace(/-/g, '%2D').replace(/,/g, '%2C').replace(/&/g, '%26');
/** En länk som går till texten på sidan – webbläsaren rullar dit och stryker under den (textfragment). En lång text
 *  anges med de första och sista orden. */
export function textfragment(href: string, text: string): string {
  const ord = luft(text).trim().split(' ').filter(Boolean);
  if (!ord.length) return href;
  const t = ord.length > 10 ? `${tf(ord.slice(0, 4).join(' '))},${tf(ord.slice(-4).join(' '))}` : tf(ord.join(' '));
  return `${href}#:~:text=${t}`;
}
