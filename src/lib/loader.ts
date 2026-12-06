// Läser briefer och analyser som Markdown (.md) eller HTML (.html), båda med YAML-huvud.
// HTML-filer är morgonbriefens egen nyhetsbrevslayout och visas som de är. Briefens egna
// stilblad kapslas in så att de bara gäller briefen (html/body/:root blir briefens ram),
// och skript, sidhuvud och händelseattribut tas bort.
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, extname, basename } from 'node:path';
import YAML from 'yaml';
import postcss from 'postcss';
import prefixer from 'postcss-prefix-selector';
import type { Loader } from 'astro/loaders';

async function allaFiler(dir: string): Promise<string[]> {
  let ut: string[] = [];
  let poster;
  try {
    poster = await readdir(dir, { withFileTypes: true });
  } catch {
    return ut;
  }
  for (const p of poster) {
    if (p.name.startsWith('.') || p.name.startsWith('_')) continue;
    const full = join(dir, p.name);
    if (p.isDirectory()) ut = ut.concat(await allaFiler(full));
    else if (['.md', '.html'].includes(extname(p.name))) ut.push(full);
  }
  return ut;
}

export function delaFrontmatter(text: string): { data: Record<string, unknown>; body: string } {
  const m = text.match(/^﻿?---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { data: {}, body: text };
  return { data: (YAML.parse(m[1]) ?? {}) as Record<string, unknown>, body: text.slice(m[0].length) };
}

async function kapsla(css: string, id: string): Promise<string> {
  const ram = `[data-brief="${id}"]`;
  const res = await postcss()
    .use(
      prefixer({
        prefix: ram,
        transform(prefix: string, selector: string, prefixed: string) {
          const s = selector.trim();
          if (/^(html|body|:root)$/.test(s)) return prefix;
          const rest = s.replace(/^(html|body|:root)(\s*>\s*|\s+)/, '');
          if (rest !== s) return `${prefix} ${rest}`;
          return prefixed;
        },
      }),
    )
    .process(css.replace(/@import[^;]+;/g, ''), { from: undefined });
  return res.css;
}

export async function stadaHtml(html: string, id: string): Promise<string> {
  const stilar: string[] = [];
  let h = html.replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, (_m, css: string) => {
    stilar.push(css);
    return '';
  });
  const kropp = h.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  if (kropp) h = kropp[1];
  h = h
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<title[\s\S]*?<\/title>/gi, '')
    .replace(/<meta[^>]*>/gi, '')
    .replace(/<link[^>]*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, '')
    .replace(/\son[a-z]+\s*=\s*'[^']*'/gi, '')
    .replace(/javascript:/gi, '');
  const css = stilar.length ? await kapsla(stilar.join('\n'), id) : '';
  return `${css ? `<style>${css}</style>` : ''}<div class="brief-innehall" data-brief="${id}">${h.trim()}</div>`;
}

// ---------- Briefer och brev i Markdown ----------
// Utöver vanlig Markdown (rubriker, stycken, listor, tabeller, länkar, bilder):
//   ::: typ [+|-|0]   ett block (innehav, rakna, sedan, bevakas, graf, perspektiv, panel, not, blogg, citat, fakta, ide),
//   :::               som avslutas med ::: på egen rad. + - 0 är läsningen för ett innehavsblock.
//   ==Bolag==         innehav på gul bakgrund
//   <g>+1,2 %</g>     grönt (positivt för portföljen), <r>−1,2 %</r> rött
// Stycken som börjar med "Källa:" eller "Källor:" blir små och grå. Punkt-ID:n (HOFI-2) länkas när
// briefen visas (BriefVy). Skript, stilblock och händelseattribut tas bort.

const LASNING: Record<string, string> = { '+': 'pos', '-': 'neg', '–': 'neg', '−': 'neg', '0': 'neu' };

export function forberedBrief(text: string, fil: string): string {
  const ut: string[] = [];
  const oppna: string[] = [];
  let iKod = false;
  for (const rad of text.split(/\r?\n/)) {
    if (/^(```|~~~)/.test(rad)) iKod = !iKod;
    const m = !iKod && rad.match(/^:::\s*(.*?)\s*$/);
    if (m) {
      const [typ, mod] = m[1].split(/\s+/).filter(Boolean);
      if (typ) {
        if (!/^[a-zåäö-]+$/i.test(typ)) throw new Error(`${fil}: okänt block "::: ${m[1]}"`);
        const klass = ['block', `block--${typ.toLowerCase()}`];
        if (mod) klass.push(`block--${LASNING[mod] ?? mod.toLowerCase()}`);
        ut.push('', `<div class="${klass.join(' ')}">`, '');
        oppna.push(typ);
      } else {
        if (!oppna.length) throw new Error(`${fil}: ::: avslutar ett block som aldrig öppnats`);
        oppna.pop();
        ut.push('', '</div>', '');
      }
      continue;
    }
    ut.push(rad);
  }
  if (oppna.length) throw new Error(`${fil}: blocket "::: ${oppna.at(-1)}" avslutas aldrig med :::`);
  return ut
    .join('\n')
    .replace(/==([^=\n]+?)==/g, '<mark class="innehav">$1</mark>')
    .replace(/<g>/g, '<span class="pos">')
    .replace(/<r>/g, '<span class="neg">')
    .replace(/<\/[gr]>/g, '</span>');
}

export function efterbehandla(html: string): string {
  return html
    .replace(/<(script|style|iframe|object|embed)[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|style|iframe|object|embed)[^>]*\/?>/gi, '')
    // Händelseattribut och javascript:-länkar, bara inne i taggar.
    .replace(/<[a-z][^>]*>/gi, (tagg) =>
      tagg
        .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
        .replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1="#"'),
    )
    .replace(/<p>((?:<[^>]+>)*\s*Käll(?:a|or)[:\s])/g, '<p class="kalla">$1')
    .replace(/<table>([\s\S]*?)<\/table>/g, (_, inre: string) => tabell(inre));
}

// ---------- Tabellerna ----------
// Varje tabell läggs i en rullbar ram. En tabell med mycket text i cellerna (citat, hela meningar) får
// klassen tabell-text: på en bred skärm får den mer plats än textspalten, och på mobilen blir varje rad
// ett eget kort där kolumnrubriken står som etikett över värdet (data-label). Celler med bara ”–” döljs
// i korten. Tabeller med korta värden (siffror) är oförändrade och rullas i sidled på mobilen.

const TEXTCELL = 70; // tecken: en cell så lång gör tabellen till en texttabell
const TEXTSNITT = 28; // tecken i snitt per cell, i tabeller med minst fem kolumner
const KORTCELL = 22; // tecken: kortare celler i en vanlig tabell bryts inte

function rentext(html: string): string {
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, 'x')
    .replace(/\s+/g, ' ')
    .trim();
}

function attribut(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function tabell(inre: string): string {
  const rubriker = [...(inre.match(/<thead>[\s\S]*?<\/thead>/)?.[0] ?? '').matchAll(/<th(?=[\s>])[^>]*>([\s\S]*?)<\/th>/g)].map((m) =>
    rentext(m[1]),
  );
  const celler = [...inre.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => rentext(m[1]).length);
  const langst = celler.length ? Math.max(...celler) : 0;
  const snitt = celler.length ? celler.reduce((a, b) => a + b, 0) / celler.length : 0;
  const text = langst >= TEXTCELL || (rubriker.length >= 5 && snitt >= TEXTSNITT);
  if (!text) {
    // Korta celler (siffror, datum, några ord) bryts inte – tabellen rullas hellre i sidled på mobilen.
    const kort = inre.replace(/<(td|th)(?=[\s>])([^>]*)>([\s\S]*?)<\/\1>/g, (cell: string, tagg: string, attr: string, innehall: string) =>
      rentext(innehall).length <= KORTCELL ? `<${tagg}${attr} class="kort">${innehall}</${tagg}>` : cell,
    );
    return `<div class="tabell-rull"><table>${kort}</table></div>`;
  }
  const kropp = inre.replace(/<tr>([\s\S]*?)<\/tr>/g, (rad: string, radInre: string) => {
    if (!/<td[\s>]/.test(radInre)) return rad;
    let i = 0;
    const ny = radInre.replace(/<td([^>]*)>([\s\S]*?)<\/td>/g, (_c: string, attr: string, cell: string) => {
      const etikett = rubriker[i++] ?? '';
      const tom = /^[–—-]?$/.test(rentext(cell));
      return `<td${attr}${etikett ? ` data-label="${attribut(etikett)}"` : ''}${tom ? ' class="tom"' : ''}>${cell}</td>`;
    });
    return `<tr>${ny}</tr>`;
  });
  return `<div class="tabell-rull tabell-text"><table>${kropp}</table></div>`;
}

/** format i datan är filens (md eller html) – utom med egetFormat, där dokumentets eget fält står kvar (rapportdokumenten:
 *  originalets format, pdf eller html; texten i filen är alltid Markdown). */
// ---------- Bilderna ur källorna och noterna (förstudierna sedan prompt v1.4) ----------

/** En bild ur en källa – en sida ur bolagets presentation eller årsredovisning – sparas av
 *  scripts/presentationsbilder.py både som bild (.jpg) och som originalsidan (.pdf, samma namn). Texten länkar bilden;
 *  ligger originalsidan bredvid i public/ får <img> attributet data-original med dess adress, och sidan visar
 *  originalet med texten att markera (src/lib/kallbilder.ts). Graferna, analyshusens sidor (bara bild) och äldre bilder
 *  står som de är. */
export function originalsidor(html: string): string {
  if (!html.includes('<img')) return html;
  return html.replace(/<img\b[^>]*>/gi, (tagg) => {
    if (/\sdata-original=/i.test(tagg)) return tagg;
    const m = /\ssrc="(\/bilder\/[^"?#]+)\.(?:jpe?g|png)"/i.exec(tagg);
    if (!m) return tagg;
    const pdf = `${m[1]}.pdf`;
    let fil: string;
    try {
      fil = decodeURI(pdf);
    } catch {
      return tagg;
    }
    if (fil.includes('..') || !existsSync(join(process.cwd(), 'public', fil))) return tagg;
    return tagg.replace(/^<img\b/i, `<img data-original="${pdf}"`);
  });
}

/** Noterna: källhänvisningarna som fotnoter i Markdown ([^1] efter påståendet, [^1]: … efter stycket) i stället för i
 *  parentes i löptexten. Markören i texten får klassen not, [data-ej-markera] (markeringarna räknar inte med den) och
 *  [data-pagefind-ignore], och visas som en liten asterisk som visar noten under musen eller vid ett tryck
 *  (src/lib/noter.ts); listan sist får rubriken Noter och svenska etiketter. */
export function noter(html: string): string {
  if (!html.includes('data-footnote')) return html;
  return html
    .replace(/<sup>(<a href="#user-content-fn-[^"]*"[^>]*\sdata-footnote-ref[^>]*>)([^<]*)<\/a><\/sup>/g, '<sup class="not" data-ej-markera data-pagefind-ignore>$1<span class="not-nr">$2</span></a></sup>')
    .replace(/<h2 class="sr-only" id="footnote-label">Footnotes<\/h2>/, '<h2 id="footnote-label">Noter</h2>')
    .replace(/aria-label="Back to reference ([^"]*)"/g, 'aria-label="Tillbaka till texten (not $1)"');
}

/** Tabellerna i förstudierna och djupdykningarna får samma behandling som briefernas (tabell): en rullbar ram, korta
 *  celler som inte bryts, och en tabell med mycket text i cellerna klassen tabell-text med kolumnrubriken som etikett
 *  på varje cell – sidan visar den då som ett kort per rad i stället för som smala textkolumner. */
export function tabeller(html: string): string {
  if (!html.includes('<table>')) return html;
  return html.replace(/<table>([\s\S]*?)<\/table>/g, (_, inre: string) => tabell(inre));
}

type Renderad = { html: string; metadata?: { headings?: { depth: number; slug: string; text: string }[] } & Record<string, unknown> };

function kallorOchNoter<T extends Renderad>(r: T, medTabeller = false): T {
  const html = noter(originalsidor(medTabeller ? tabeller(r.html) : r.html));
  if (html === r.html) return r;
  const headings = r.metadata?.headings?.map((h) => (h.slug === 'footnote-label' && h.text === 'Footnotes' ? { ...h, text: 'Noter' } : h));
  return { ...r, html, ...(r.metadata ? { metadata: { ...r.metadata, ...(headings ? { headings } : {}) } } : {}) };
}

// Mötena (moten/): <g>…</g> och <r>…</r> färgar text som är direkt positiv eller negativ för ett av mina innehav
// (prompter/bolagslaget.md, del A) – bara färg, ingen fetstil, så att sammanfattningen går att läsa som förut.
export function fargMarkering(text: string): string {
  return text
    .replace(/<g>/g, '<span class="ton-pos">')
    .replace(/<r>/g, '<span class="ton-neg">')
    .replace(/<\/[gr]>/g, '</span>');
}

export function dokumentLoader(base: string, { briefer = false, egetFormat = false, tabeller: medTabeller = false, farger = false }: { briefer?: boolean; egetFormat?: boolean; tabeller?: boolean; farger?: boolean } = {}): Loader {
  return {
    name: 'dokument-loader',
    load: async ({ store, parseData, renderMarkdown, generateDigest, logger }) => {
      const rot = join(process.cwd(), base);
      const filer = await allaFiler(rot);
      store.clear();
      const sedda = new Set<string>();
      for (const fil of filer) {
        const id = basename(fil, extname(fil));
        if (sedda.has(id)) {
          throw new Error(`${base}: två filer har samma namn (${id}). Byt namn på den ena.`);
        }
        sedda.add(id);
        const text = await readFile(fil, 'utf-8');
        const { data, body } = delaFrontmatter(text);
        const filePath = relative(process.cwd(), fil);
        const parsed = await parseData({ id, data: { ...data }, filePath });
        const format = extname(fil) === '.html' ? 'html' : 'md';
        // Nya briefer och brev i Markdown (inte arkivet som flyttades från Drive) får blocken och färgerna.
        const nyBrief = briefer && format === 'md' && !data.migrerad;
        let rendered;
        if (format === 'html') rendered = { html: await stadaHtml(body, id), metadata: {} };
        else if (nyBrief) {
          const r = await renderMarkdown(forberedBrief(body, filePath));
          rendered = kallorOchNoter({ ...r, html: efterbehandla(r.html) });
        } else rendered = kallorOchNoter(await renderMarkdown(farger ? fargMarkering(body) : body), medTabeller);
        store.set({
          id,
          data: { ...parsed, format: egetFormat && typeof parsed.format === 'string' ? parsed.format : format, kallfil: filePath },
          body,
          rendered,
          filePath,
          digest: generateDigest(text),
        });
      }
      logger.info(`${base}: ${filer.length} filer`);
    },
  };
}

// ---------- Portföljerna ----------
// Varje fil i portfolj/ är en portfölj (pa.yaml = PA, pa-mini.yaml = PA-Mini, globalfond.yaml = Globalfond). Ett bolag har
// samma id i alla portföljer; innehavet får id "<portfölj>/<bolag>" och fälten portfolj och bolag_id.

async function portfoljFiler(): Promise<{ portfolj: string; fil: string; text: string }[]> {
  const mapp = join(process.cwd(), 'portfolj');
  let namn: string[] = [];
  try {
    namn = (await readdir(mapp)).filter((n) => /\.ya?ml$/.test(n) && !n.startsWith('.') && !n.startsWith('_')).sort();
  } catch {
    return [];
  }
  // PA först, sedan de andra privata (pa-…, t.ex. PA-Mini) och sist övriga i bokstavsordning.
  const rang = (n: string) => (n.startsWith('pa.') ? 0 : n.startsWith('pa-') ? 1 : 2);
  namn.sort((a, b) => rang(a) - rang(b) || a.localeCompare(b));
  return Promise.all(
    namn.map(async (n) => ({ portfolj: n.replace(/\.ya?ml$/, ''), fil: `portfolj/${n}`, text: await readFile(join(mapp, n), 'utf-8') })),
  );
}

/** Innehaven i alla portföljer. */
export function innehavLoader(): Loader {
  return {
    name: 'innehav',
    load: async ({ store, parseData, generateDigest }) => {
      store.clear();
      for (const { portfolj, fil, text } of await portfoljFiler()) {
        const lista = (YAML.parse(text)?.innehav ?? []) as Record<string, unknown>[];
        for (const rad of lista) {
          const id = `${portfolj}/${rad.id}`;
          const data = await parseData({ id, data: { ...rad, portfolj, bolag_id: String(rad.id) }, filePath: fil });
          store.set({ id, data, filePath: fil, digest: generateDigest(JSON.stringify(rad)) });
        }
      }
    },
  };
}

/** En post per portfölj: namn, beskrivning, när vikterna senast lämnades (och antalet aktier gäller) och en not. */
export function portfoljerLoader(): Loader {
  return {
    name: 'portfoljer',
    load: async ({ store, parseData, generateDigest }) => {
      store.clear();
      for (const [ordning, { portfolj, fil, text }] of (await portfoljFiler()).entries()) {
        const d = YAML.parse(text) ?? {};
        const data = await parseData({
          id: portfolj,
          data: {
            namn: d.namn ?? portfolj,
            beskrivning: d.beskrivning,
            index: d.index ?? null,
            per: d.per ?? null,
            antal_per: d.antal_per ?? null,
            avslutad: d.avslutad ?? null,
            start: d.start ?? null,
            bedomning_fran: d.bedomning_fran ?? null,
            facit_fran: d.facit_fran ?? null,
            fonder: d.fonder ?? null,
            kassa: d.kassa ?? null,
            not: d.not,
            ordning,
            fil,
          },
          filePath: fil,
        });
        store.set({ id: portfolj, data, filePath: fil, digest: generateDigest(text) });
      }
    },
  };
}
