// Analysen i anteckningsboken (sedan 18 november 2026, Eric: "när jag ska skriva om analyserna från analysutkastet så
// kan jag göra det på anteckningsfunktionen på hemsidan istället"): min analys i Analysdatabanken skrivs om i samma
// redigerare som anteckningarna (src/lib/redigerare.ts), men sparas som förut – som Markdown i dagboken (typ databank,
// besked version, analysdatabank/_om-analysdatabanken.md). Den här filen översätter fram och tillbaka:
//
// - analysRedigeraHtml(md): analysens Markdown som HTML för redigeraren – rubrikerna, styckena (en radbrytning i ett
//   stycke blir en radbrytning, som bild och bildtext), listorna, tabellerna, bilderna, länkarna, fet, kursiv,
//   genomstruken och färgkoden: {+ … +} blir grön text och {- … -} röd (src/lib/fargkod.ts). Noterna står som de är:
//   [^3] i texten och [^3]: … sist, så att de går att flytta och skriva om.
// - tillAnalys(doc): redigerarens innehåll som analysens Markdown – ett stycke per stycke med en tom rad emellan, grön
//   och röd text som färgkoden, och tecken som annars skulle läsas som Markdown med \ framför. Det redigeraren har men
//   analysen inte – blå text, markeringar, understrykning och typsnitt – följer inte med.
//
// Mina egna analyser ur Drive skrivs om i samma redigerare. De är
// Pandocs Markdown ur Word: grön och röd text som <span class="pos">…</span> och <span class="neg">…</span>, och en
// tabell med flera stycken i en cell som HTML (<table>…</table>). Båda läses, och tillAnalys(doc, { farg: 'span' })
// skriver färgerna som spann igen. En radbrytning i en tabellcell – och flera stycken i den – står som <br>, och
// tabellernas kolumner behåller sin justering (| ---: | högerställd).
//
// Samma text fram och tillbaka: tillAnalys efter analysRedigeraHtml ger en text som sajten visar likadant som den
// ursprungliga, och en andra vända ger samma text igen. Ingen DOM här – redigeraren tolkar HTML:en.
import type { JSONContent } from '@tiptap/core';

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ESC[c]);

// ------------------------------------------------------------------ Markdown → redigeraren

/** Betoningen i en text där länkar, bilder och kod redan är undanställda: fet, kursiv och genomstruken. */
function betoning(t: string): string {
  return esc(t)
    .replace(/\*\*\*(?=\S)(.+?)(?<=\S)\*\*\*/g, '<strong><em>$1</em></strong>')
    .replace(/\*\*(?=\S)(.+?)(?<=\S)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^\w])__(?=\S)(.+?)(?<=\S)__(?!\w)/g, '$1<strong>$2</strong>')
    .replace(/(^|[^*\w\\])\*(?=[^\s*])(.+?)(?<=[^\s*])\*(?!\*)/g, '$1<em>$2</em>')
    .replace(/(^|[^\w])_(?=\S)(.+?)(?<=\S)_(?!\w)/g, '$1<em>$2</em>')
    .replace(/~~(?=\S)(.+?)(?<=\S)~~/g, '<s>$1</s>');
}

/** En text på en rad eller i ett stycke (radbrytningarna blir <br>): kod, tecken med \, bilder, länkar, färgkoden och
 *  betoningen. Det som är klart ställs undan (\u0000n\u0000) så att inget tolkas två gånger. */
function inline(text: string): string {
  const spar: string[] = [];
  const lagg = (h: string) => `\u0000${spar.push(h) - 1}\u0000`;
  let s = text.replace(/\u0000/g, '');
  s = s.replace(/`([^`\n]+)`/g, (_, k: string) => lagg(`<code>${esc(k)}</code>`));
  s = s.replace(/\\([!-/:-@[-`{-~])/g, (_, c: string) => lagg(esc(c)));
  s = s.replace(/!\[([^\]\n]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"\n]*")?\s*\)/g, (_, alt: string, src: string) => lagg(`<img src="${esc(src)}" alt="${esc(alt)}">`));
  s = s.replace(/\[([^\]\n]+)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"\n]*")?\s*\)/g, (hela, t: string, href: string) =>
    t.startsWith('^') ? hela : lagg(`<a href="${esc(href)}">${inline(t)}</a>`),
  );
  s = s.replace(/<(https?:\/\/[^>\s]+)>/g, (_, u: string) => lagg(`<a href="${esc(u)}">${esc(u)}</a>`));
  // En radbrytning som HTML (i en tabellcell, där en riktig radbrytning inte går).
  s = s.replace(/<br\s*\/?>/gi, () => lagg('<br>'));
  // Färgkoden – den innersta först; en markering går aldrig över ett stycke. I mina egna analyser ur Drive står den som
  // <span class="pos">…</span> och <span class="neg">…</span>.
  for (let varv = 0; varv < 6; varv++) {
    const fore = s;
    s = s.replace(/<span class="(pos|neg)">((?:(?!<span\b|<\/span>)[\s\S])*?)<\/span>/g, (_, k: string, x: string) =>
      lagg(`<span class="${k === 'pos' ? 'an-f-gron' : 'an-f-rod'}">${betoning(x)}</span>`),
    );
    s = s.replace(/\{\+\s?((?:(?!\{[+-]|[+-]\})[\s\S])*?)\s?\+\}/g, (_, x: string) => lagg(`<span class="an-f-gron">${betoning(x)}</span>`));
    s = s.replace(/\{-\s?((?:(?!\{[+-]|[+-]\})[\s\S])*?)\s?-\}/g, (_, x: string) => lagg(`<span class="an-f-rod">${betoning(x)}</span>`));
    if (s === fore) break;
  }
  s = betoning(s);
  for (let varv = 0; varv < 12 && s.includes('\u0000'); varv++) s = s.replace(/\u0000(\d+)\u0000/g, (_, n) => spar[Number(n)] ?? '');
  return s.replace(/\n/g, '<br>');
}

/** En punkt i en lista – tom: en tom rad står före den (en gles lista, <li><p>, när punkterna har tomma rader emellan). */
type Rad = { indrag: number; ordnad: boolean; start: number; ruta: ' ' | 'x' | null; text: string; tom: boolean };
const LISTA = /^(\s*)([-*+]|(\d{1,9})[.)])(?:\s+(.*))?$/;
const RUTA = /^\[( |x|X)\](?:\s+|$)([\s\S]*)$/;
const indrag = (s: string) => s.replace(/\t/g, '    ').length;

function listaHtml(rader: Rad[]): string {
  type Punkt = { r: Rad; barn: Punkt[] };
  const rot: Punkt[] = [];
  const stack: { indrag: number; barn: Punkt[] }[] = [{ indrag: -1, barn: rot }];
  for (const r of rader) {
    while (stack.length > 1 && stack[stack.length - 1].indrag >= r.indrag) stack.pop();
    const p: Punkt = { r, barn: [] };
    stack[stack.length - 1].barn.push(p);
    stack.push({ indrag: r.indrag, barn: p.barn });
  }
  const lista = (punkter: Punkt[]): string => {
    let html = '';
    for (let i = 0; i < punkter.length; ) {
      const slag = punkter[i].r.ruta !== null ? 'task' : punkter[i].r.ordnad ? 'ol' : 'ul';
      let j = i;
      while (j < punkter.length && (punkter[j].r.ruta !== null ? 'task' : punkter[j].r.ordnad ? 'ol' : 'ul') === slag) j++;
      const li = (p: Punkt) =>
        `<li${slag === 'task' ? ` data-type="taskItem" data-checked="${p.r.ruta === 'x'}"` : ''}><p>${inline(p.r.text)}</p>${lista(p.barn)}</li>`;
      const grupp = punkter.slice(i, j);
      // Gles (som i CommonMark): en tom rad mellan punkterna, eller mellan en punkt och listan under den.
      const g = grupp.slice(1).some((p) => p.r.tom) || grupp.some((p) => p.barn[0]?.r.tom) ? ' data-glest="ja"' : '';
      const inre = grupp.map(li).join('');
      html +=
        slag === 'task'
          ? `<ul data-type="taskList"${g}>${inre}</ul>`
          : slag === 'ol'
            ? `<ol${punkter[i].r.start !== 1 ? ` start="${punkter[i].r.start}"` : ''}${g}>${inre}</ol>`
            : `<ul${g}>${inre}</ul>`;
      i = j;
    }
    return html;
  };
  return lista(rot);
}

/** Cellerna i en tabellrad, där \| är ett streck i texten. */
function celler(r: string): string[] {
  const t = r.trim().replace(/\\\|/g, '\u0001');
  return t
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.replace(/\u0001/g, '\\|').trim());
}
const DELARE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

/** Analysens Markdown som HTML för redigeraren. */
export function analysRedigeraHtml(md: string): string {
  const rader = (md ?? '').replace(/\r\n?/g, '\n').split('\n');
  const ut: string[] = [];
  const tom = (r: string) => !r.trim();
  const rubrik = (r: string) => r.match(/^ {0,3}(#{1,6})(?:\s+(.*?))?(?:\s+#+)?\s*$/);
  const linje = (r: string) => /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/.test(r);
  const not = (r: string) => /^ {0,3}\[\^[^\]\s]+\]:/.test(r);
  const citat = (r: string) => /^ {0,3}>/.test(r);
  const tabell = (k: number) => rader[k].includes('|') && k + 1 < rader.length && rader[k + 1].includes('|') && DELARE.test(rader[k + 1]) && rader[k + 1].includes('-');
  // En lista kan börja mitt i ett stycke bara med en punkt eller 1. (som i CommonMark).
  const avbryter = (k: number) => {
    const r = rader[k];
    const m = r.match(LISTA);
    return Boolean(rubrik(r) || linje(r) || not(r) || citat(r) || tabell(k) || /^\s*<table\b/i.test(r) || (m && m[4] !== undefined && (!m[3] || m[3] === '1')));
  };
  let i = 0;
  while (i < rader.length) {
    const r = rader[i];
    if (tom(r)) {
      i++;
      continue;
    }
    const h = rubrik(r);
    if (h) {
      const n = Math.min(3, h[1].length);
      ut.push(`<h${n}>${inline((h[2] ?? '').trim())}</h${n}>`);
      i++;
      continue;
    }
    if (linje(r)) {
      ut.push('<hr>');
      i++;
      continue;
    }
    if (tabell(i)) {
      const huvud = celler(r);
      // Kolumnernas justering ur raden med strecken: :--- vänster, ---: höger, :---: mitten.
      const just = celler(rader[i + 1]).map((c) => (c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : c.startsWith(':') ? 'left' : ''));
      i += 2;
      const kropp: string[][] = [];
      while (i < rader.length && !tom(rader[i]) && rader[i].includes('|')) kropp.push(celler(rader[i++]));
      const bredd = Math.max(huvud.length, ...kropp.map((x) => x.length));
      const rad = (c: string[], tag: string) =>
        `<tr>${Array.from({ length: bredd }, (_, k) => `<${tag}${just[k] ? ` style="text-align: ${just[k]}"` : ''}><p>${inline(c[k] ?? '')}</p></${tag}>`).join('')}</tr>`;
      ut.push(`<table><tbody>${rad(huvud, 'th')}${kropp.map((c) => rad(c, 'td')).join('')}</tbody></table>`);
      continue;
    }
    if (/^\s*<table\b/i.test(r)) {
      // En tabell som HTML (Pandoc skriver så en tabell med flera stycken i en cell): raderna till </table>, utan skript,
      // stilar och händelser, med färgerna som redigerarens.
      const t: string[] = [];
      while (i < rader.length) {
        t.push(rader[i]);
        if (/<\/table>/i.test(rader[i++])) break;
      }
      ut.push(
        t
          .join('\n')
          .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '')
          .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
          .replace(/<span class="pos">/g, '<span class="an-f-gron">')
          .replace(/<span class="neg">/g, '<span class="an-f-rod">'),
      );
      continue;
    }
    if (citat(r)) {
      const c: string[] = [];
      while (i < rader.length && !tom(rader[i]) && (citat(rader[i]) || c.length)) {
        if (!citat(rader[i]) && avbryter(i)) break;
        c.push(rader[i++].replace(/^ {0,3}>\s?/, ''));
      }
      ut.push(`<blockquote>${analysRedigeraHtml(c.join('\n'))}</blockquote>`);
      continue;
    }
    if (not(r)) {
      // En not: raden och de indragna raderna under den.
      const n: string[] = [r.trim()];
      i++;
      while (i < rader.length && !tom(rader[i]) && /^\s{2,}\S/.test(rader[i])) n.push(rader[i++].trim());
      ut.push(`<p>${inline(n.join('\n'))}</p>`);
      continue;
    }
    const lm = r.match(LISTA);
    if (lm && lm[4] !== undefined) {
      const l: Rad[] = [];
      let tomFore = false;
      while (i < rader.length) {
        const x = rader[i];
        const m = x.match(LISTA);
        if (m && m[4] !== undefined) {
          const box = m[3] ? null : (m[4] ?? '').match(RUTA);
          l.push({ indrag: indrag(m[1]), ordnad: Boolean(m[3]), start: m[3] ? Number(m[3]) : 1, ruta: box ? (box[1] === ' ' ? ' ' : 'x') : null, text: (box ? box[2] : (m[4] ?? '')).trim(), tom: tomFore });
          tomFore = false;
          i++;
        } else if (!tom(x) && l.length && (/^\s{2,}\S/.test(x) || !avbryter(i))) {
          // En rad under punkten – indragen, eller en fortsättning på samma stycke – hör till punkten.
          l[l.length - 1].text += `\n${x.trim()}`;
          i++;
        } else if (tom(x)) {
          // En tom rad i listan: listan fortsätter om nästa rad är en punkt.
          let k = i;
          while (k < rader.length && tom(rader[k])) k++;
          const nasta = k < rader.length ? rader[k].match(LISTA) : null;
          if (nasta && nasta[4] !== undefined) {
            i = k;
            tomFore = true;
          } else break;
        } else break;
      }
      ut.push(listaHtml(l));
      continue;
    }
    // Ett stycke: raderna fram till en tom rad eller ett annat slags block – radbrytningarna står kvar.
    const st: string[] = [r.trim()];
    i++;
    while (i < rader.length && !tom(rader[i]) && !avbryter(i)) st.push(rader[i++].trim());
    ut.push(`<p>${inline(st.join('\n'))}</p>`);
  }
  return ut.join('\n');
}

// ------------------------------------------------------------------ Redigeraren → Markdown

type Mark = { typ: 'farg' | 'lank' | 'fet' | 'kursiv' | 'genom' | 'kod'; varde?: string };
/** Hur grön och röd text skrivs: som färgkoden ({+ … +}, Analysdatabanken) eller som spann (<span class="pos">, mina
 *  egna analyser ur Drive). Sätts av tillAnalys för en vända. */
let FARG: 'kod' | 'span' = 'kod';
type Bit = { text: string; m: Mark[] } | { br: true } | { bild: string };
const ORDNING: Mark['typ'][] = ['farg', 'lank', 'fet', 'kursiv', 'genom', 'kod'];

/** Markeringarna analysen har, i den ordning de skrivs utifrån och in. */
function markerna(n: JSONContent): Mark[] {
  const ut: Mark[] = [];
  for (const x of n.marks ?? []) {
    if (x.type === 'textfarg' && (x.attrs?.farg === 'gron' || x.attrs?.farg === 'rod')) ut.push({ typ: 'farg', varde: x.attrs.farg });
    else if (x.type === 'link' && x.attrs?.href) ut.push({ typ: 'lank', varde: String(x.attrs.href) });
    else if (x.type === 'bold') ut.push({ typ: 'fet' });
    else if (x.type === 'italic') ut.push({ typ: 'kursiv' });
    else if (x.type === 'strike') ut.push({ typ: 'genom' });
    else if (x.type === 'code') ut.push({ typ: 'kod' });
  }
  return ut.sort((a, b) => ORDNING.indexOf(a.typ) - ORDNING.indexOf(b.typ));
}
const samma = (a: Mark, b: Mark) => a.typ === b.typ && a.varde === b.varde;
const inom = (m: Mark, l: Mark[]) => l.some((x) => samma(x, m));

/** Tecken som annars skulle läsas som Markdown får \ framför – noterna ([^3]) och färgkoden står som de är. */
function escText(t: string, cell: boolean): string {
  let s = t.replace(/ /g, ' ').replace(/\t/g, ' ');
  s = s.replace(/\\(?=[!-/:-@[-`{-~])/g, '\\\\');
  s = s.replace(/[*`]/g, (c) => `\\${c}`);
  s = s.replace(/(^|[^A-Za-z0-9À-ÿ])_|_(?![A-Za-z0-9À-ÿ])/g, (hela) => hela.replace('_', '\\_'));
  s = s.replace(/~~/g, '\\~\\~');
  s = s.replace(/\](?=[([])/g, '\\]');
  s = s.replace(/<(?=[A-Za-z/!?])/g, '\\<');
  s = s.replace(/&(?=#?[A-Za-z0-9]+;)/g, '\\&');
  if (cell) s = s.replace(/\|/g, '\\|');
  return s;
}

/** En adress i Markdown: mellanslag och parenteser kodade, så att länken och bilden inte bryts. */
const adress = (u: string) => u.replace(/[()\s<>]/g, (c) => ({ '(': '%28', ')': '%29', '<': '%3C', '>': '%3E' })[c] ?? encodeURIComponent(c));

const bildMd = (n: JSONContent) => {
  const src = String(n.attrs?.src ?? '');
  if (src.startsWith('blob:')) return `![Laddar upp bild …](#${String(n.attrs?.title ?? 'uppladdning')})`;
  if (!/^(\/|https?:\/\/)/.test(src)) return '';
  return `![${String(n.attrs?.alt ?? '').replace(/[[\]\n]/g, '')}](${adress(src)})`;
};

/** Ett stycke som rader: markeringarna öppnas och stängs i ordning, och mellanrum vid en kant hamnar utanför. */
function inlineMd(noder: JSONContent[] = [], cell = false, start = !cell): string[] {
  const bitar: Bit[] = [];
  for (const n of noder) {
    if (n.type === 'hardBreak') bitar.push({ br: true });
    else if (n.type === 'image') bitar.push({ bild: bildMd(n) });
    else if (n.type === 'text' && n.text) bitar.push({ text: n.text, m: markerna(n) });
  }
  // Mellanrum först och sist i en bit med markeringar flyttas ut ur de markeringar som börjar eller slutar där.
  const delade: Bit[] = [];
  bitar.forEach((b, i) => {
    if (!('text' in b) || !b.m.length) {
      delade.push(b);
      return;
    }
    const fore = bitar[i - 1];
    const efter = bitar[i + 1];
    const mFore = fore && 'text' in fore ? fore.m : [];
    const mEfter = efter && 'text' in efter ? efter.m : [];
    const m = b.text.match(/^(\s*)([\s\S]*?)(\s*)$/)!;
    if (m[1]) delade.push({ text: m[1], m: b.m.filter((x) => inom(x, mFore)) });
    if (m[2]) delade.push({ text: m[2], m: b.m });
    if (m[3]) delade.push({ text: m[3], m: b.m.filter((x) => inom(x, mEfter)) });
  });
  const oppnaFarg = (x: Mark) => (FARG === 'span' ? `<span class="${x.varde === 'gron' ? 'pos' : 'neg'}">` : x.varde === 'gron' ? '{+ ' : '{- ');
  const stangFarg = (x: Mark) => (FARG === 'span' ? '</span>' : x.varde === 'gron' ? ' +}' : ' -}');
  const oppna = (x: Mark) => (x.typ === 'farg' ? oppnaFarg(x) : x.typ === 'lank' ? '[' : x.typ === 'fet' ? '**' : x.typ === 'kursiv' ? '*' : x.typ === 'genom' ? '~~' : '`');
  const stang = (x: Mark) =>
    x.typ === 'farg' ? stangFarg(x) : x.typ === 'lank' ? `](${adress(String(x.varde))})` : x.typ === 'fet' ? '**' : x.typ === 'kursiv' ? '*' : x.typ === 'genom' ? '~~' : '`';
  let ut = '';
  let oppen: Mark[] = [];
  const stangTill = (k: number) => {
    for (let j = oppen.length - 1; j >= k; j--) ut += stang(oppen[j]);
    oppen = oppen.slice(0, k);
  };
  for (const b of delade) {
    if (!('text' in b)) {
      // En radbrytning eller en bild bryter inte färgkoden och länken, men betoningen stängs före en radbrytning.
      if ('br' in b) stangTill(oppen.findIndex((x) => x.typ !== 'farg' && x.typ !== 'lank') < 0 ? oppen.length : oppen.findIndex((x) => x.typ !== 'farg' && x.typ !== 'lank'));
      ut += 'br' in b ? '\n' : b.bild;
      continue;
    }
    let k = 0;
    while (k < oppen.length && k < b.m.length && samma(oppen[k], b.m[k])) k++;
    stangTill(k);
    for (const x of b.m.slice(k)) {
      ut += oppna(x);
      oppen.push(x);
    }
    ut += oppen.some((x) => x.typ === 'kod') ? b.text.replace(/`/g, "'") : escText(b.text, cell);
  }
  stangTill(0);
  // Radernas början: det som annars skulle läsas som en rubrik, en punkt, ett citat eller en linje får \ framför – inte i
  // en rubrik eller en tabellcell, där det inte kan läsas så.
  return ut.split('\n').map((r) => {
    const t = r.replace(/^[ \t]+/, '').replace(/[ \t]+$/, '');
    return start ? radStart(t) : t;
  });
}

function radStart(r: string): string {
  if (/^\[\^[^\]\s]+\]:/.test(r)) return r;
  if (/^#{1,6}(\s|$)/.test(r) || /^[-+](\s|$)/.test(r) || /^>/.test(r) || /^=+\s*$/.test(r) || /^-(\s*-){2,}\s*$/.test(r)) return `\\${r}`;
  if (/^\[[^\]]*\]:/.test(r)) return `\\${r}`;
  const m = r.match(/^(\d{1,9})([.)])(\s|$)/);
  return m ? `${m[1]}\\${r.slice(m[1].length)}` : r;
}

type Block = { rader: string[]; not?: boolean };

function listaMd(n: JSONContent, pad: string): string[] {
  const ut: string[] = [];
  let nr = Number(n.attrs?.start) || 1;
  // En gles lista har en tom rad mellan punkterna och före listan under en punkt.
  const glest = n.attrs?.glest === true;
  let forsta_ = true;
  for (const punkt of n.content ?? []) {
    const tecken = n.type === 'orderedList' ? `${nr++}. ` : n.type === 'taskList' ? `- [${punkt.attrs?.checked ? 'x' : ' '}] ` : '- ';
    const in2 = pad + ' '.repeat(n.type === 'taskList' ? 2 : tecken.length);
    const [forsta, ...resten] = punkt.content ?? [];
    const rader = forsta && forsta.type === 'paragraph' ? inlineMd(forsta.content) : [];
    const ovriga = forsta && forsta.type === 'paragraph' ? resten : (punkt.content ?? []);
    if (!rader.some((r) => r.trim()) && !ovriga.length) continue;
    if (glest && !forsta_) ut.push('');
    forsta_ = false;
    ut.push(`${pad}${tecken}${rader[0] ?? ''}`.replace(/\s+$/, ''));
    for (const r of rader.slice(1)) ut.push(`${in2}${r}`);
    for (const b of ovriga) {
      if (b.type === 'bulletList' || b.type === 'orderedList' || b.type === 'taskList') {
        if (glest) ut.push('');
        ut.push(...listaMd(b, in2));
      } else
        for (const blk of blockMd([b])) {
          ut.push('');
          ut.push(...blk.rader.map((r) => (r ? `${in2}${r}` : '')));
        }
    }
  }
  return ut;
}

function tabellMd(n: JSONContent): string[] {
  // En radbrytning i en cell står som <br>, och flera stycken i en cell med en tom rad emellan (<br><br>).
  const cell = (c: JSONContent) =>
    (c.content ?? [])
      .flatMap((b) =>
        b.type === 'paragraph' || b.type === 'heading'
          ? [
              inlineMd(b.content, true)
                .map((r) => r.trim())
                .join('<br>')
                .replace(/^(<br>)+|(<br>)+$/g, ''),
            ]
          : [],
      )
      .filter(Boolean)
      .join('<br><br>');
  const rader = (n.content ?? []).map((rad) => (rad.content ?? []).map(cell));
  if (!rader.length) return [];
  const bredd = Math.max(...rader.map((r) => r.length), 1);
  // Kolumnens justering: den första cellen i kolumnen som har en.
  const just = Array.from({ length: bredd }, (_, i) => {
    for (const rad of n.content ?? []) {
      const j = rad.content?.[i]?.attrs?.justering;
      if (j === 'left' || j === 'right' || j === 'center') return j;
    }
    return '';
  });
  const strecket = (j: string) => (j === 'center' ? ':---:' : j === 'right' ? '---:' : j === 'left' ? ':---' : '---');
  // En tom cell står som | | – som i utkasten.
  const rad = (r: string[]) => `|${Array.from({ length: bredd }, (_, i) => (r[i] ? ` ${r[i]} ` : ' ')).join('|')}|`;
  return [rad(rader[0]), `| ${just.map(strecket).join(' | ')} |`, ...rader.slice(1).map(rad)];
}

function blockMd(noder: JSONContent[]): Block[] {
  const ut: Block[] = [];
  for (const n of noder) {
    if (n.type === 'paragraph') {
      const rader = inlineMd(n.content);
      if (!rader.some((r) => r.trim())) continue;
      // En not: [^3]: … – raderna under den indragna.
      const not = /^\[\^[^\]\s]+\]:/.test(rader[0]);
      ut.push({ rader: not ? [rader[0], ...rader.slice(1).map((r) => `    ${r}`)] : rader, not });
    } else if (n.type === 'heading') {
      const t = inlineMd(n.content, false, false).join(' ').trim().replace(/#$/, '\\#');
      if (t) ut.push({ rader: [`${'#'.repeat(Math.min(6, Math.max(1, Number(n.attrs?.level) || 1)))} ${t}`] });
    } else if (n.type === 'bulletList' || n.type === 'orderedList' || n.type === 'taskList') {
      const l = listaMd(n, '');
      if (l.length) ut.push({ rader: l });
    } else if (n.type === 'blockquote') {
      const inre = blockMd(n.content ?? []);
      const rader: string[] = [];
      inre.forEach((b, i) => {
        if (i) rader.push('>');
        rader.push(...b.rader.map((r) => (r ? `> ${r}` : '>')));
      });
      if (rader.length) ut.push({ rader });
    } else if (n.type === 'horizontalRule') ut.push({ rader: ['---'] });
    else if (n.type === 'table') {
      const t = tabellMd(n);
      if (t.length) ut.push({ rader: t });
    } else if (n.type === 'image') {
      const b = bildMd(n);
      if (b) ut.push({ rader: [b] });
    } else if (n.content) ut.push(...blockMd(n.content));
  }
  return ut;
}

/** Redigerarens innehåll som analysens Markdown: blocken med en tom rad emellan – noterna sist på var sin rad. farg:
 *  'span' skriver grön och röd text som spann (mina egna analyser ur Drive), annars som färgkoden. */
export function tillAnalys(doc: JSONContent, { farg = 'kod' }: { farg?: 'kod' | 'span' } = {}): string {
  FARG = farg;
  try {
    const block = blockMd(doc.content ?? []);
    let ut = '';
    block.forEach((b, i) => {
      if (i) ut += b.not && block[i - 1].not ? '\n' : '\n\n';
      ut += b.rader.join('\n');
    });
    return ut.replace(/[ \t]+$/gm, '').trim();
  } finally {
    FARG = 'kod';
  }
}
/** Samma sak för mina egna analyser ur Drive – färgerna som spann. */
export const tillEgenAnalys = (doc: JSONContent): string => tillAnalys(doc, { farg: 'span' });
