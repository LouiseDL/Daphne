// Redigeraren i anteckningsrutan: texten skrivs som i OneNote – det jag ser är det som sparas.
// Verktygsraden har typsnittet (Calibri som standard), fet, kursiv, understruken och genomstruken, textfärgerna röd,
// grön och blå, markering i gult, grönt och rött, listorna, att göra, rubriken, tabellen och ångra. Byggd på TipTap
// (ProseMirror) och laddad först när en ruta finns på sidan (src/lib/anteckna.ts) – utan den står textrutan kvar.
//
// Texten sparas som förut, som text i dagboken (src/lib/anteckningmd.ts): en rad per stycke och en tom rad som ett
// tomt stycke, **fet**, *kursiv* och ~~genomstruken~~ när de kan skrivas så, och annars formateringen [texten]{röd
// gul-markering understruken palatino}. anteckningHtml(md, { redigera: true }) läser in texten och tillText() skriver
// den – samma text fram och tillbaka. Inklistrad text från OneNote, Word och webben behåller fet, kursiv, listor och
// tabeller, och färgerna blir den närmaste av röd, grön och blå (markeringar gul, grön och röd).
import { Editor, Extension, Mark, markInputRule, type JSONContent } from '@tiptap/core';
import { EditorState, NodeSelection, Selection, TextSelection } from '@tiptap/pm/state';
import type { Node as PmNode } from '@tiptap/pm/model';
import StarterKit from '@tiptap/starter-kit';
import HardBreak from '@tiptap/extension-hard-break';
import { TaskList, TaskItem } from '@tiptap/extension-list';
import { Table, TableRow, TableHeader, TableCell } from '@tiptap/extension-table';
import Image from '@tiptap/extension-image';
import { Placeholder } from '@tiptap/extensions';
import { anteckningHtml, TEXTFARGER, MARKERINGAR, TYPSNITT } from './anteckningmd';
import { forhandsBild, minnsBild, nyBild, BILD_VANTA, BILD_FORSOK } from './bildforhands';

// ------------------------------------------------------------------ Färgerna i inklistrad text

type Rgb = [number, number, number];
const NAMNGIVNA: Record<string, Rgb> = {
  red: [255, 0, 0],
  darkred: [139, 0, 0],
  green: [0, 128, 0],
  lime: [0, 255, 0],
  darkgreen: [0, 100, 0],
  blue: [0, 0, 255],
  navy: [0, 0, 128],
  darkblue: [0, 0, 139],
  yellow: [255, 255, 0],
  black: [0, 0, 0],
  white: [255, 255, 255],
};
function rgb(v: string): Rgb | null {
  const s = (v ?? '').trim().toLowerCase();
  if (NAMNGIVNA[s]) return NAMNGIVNA[s];
  let m = s.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/);
  if (m) return [parseInt(m[1] + m[1], 16), parseInt(m[2] + m[2], 16), parseInt(m[3] + m[3], 16)];
  m = s.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/);
  if (m) return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
  m = s.match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}
/** Textfärgen närmast: röd, grön, blå – svart och grått är ingen färg. */
function textfargAv(v: string): string | null {
  const c = rgb(v);
  if (!c) return null;
  const [r, g, b] = c;
  if (Math.max(r, g, b) - Math.min(r, g, b) < 50) return null;
  if (r >= g && r >= b && r - Math.max(g, b) > 60) return 'rod';
  if (g >= r && g >= b && g - Math.max(r, b) > 35) return 'gron';
  if (b >= r && b >= g && b - Math.max(r, g) > 35) return 'bla';
  return null;
}
/** Markeringen närmast: gul, grön, röd – mörka bakgrunder (som ett tabellhuvud) och grått är ingen markering. */
function markeringAv(v: string): string | null {
  const c = rgb(v);
  if (!c) return null;
  const [r, g, b] = c;
  if ((r + g + b) / 3 < 140 || Math.max(r, g, b) - Math.min(r, g, b) < 40) return null;
  if (r > 190 && g > 190 && b < 170) return 'gul';
  if (g >= r && g >= b && g - Math.max(r, b) > 25) return 'gron';
  if (r >= g && r >= b && r - Math.max(g, b) > 25) return 'rod';
  return null;
}
function typsnittAv(v: string): string | null {
  const s = (v ?? '').toLowerCase();
  if (/palatino|book antiqua/.test(s)) return 'palatino';
  if (/georgia/.test(s)) return 'georgia';
  if (/arial|helvetica/.test(s)) return 'arial';
  if (/courier|consolas|monospace/.test(s)) return 'courier';
  return null;
}

// ------------------------------------------------------------------ Formateringen som markeringar i redigeraren

const attribut = (namn: string) => ({ [namn]: { default: null, parseHTML: () => null, renderHTML: () => ({}) } });

const TextFarg = Mark.create({
  name: 'textfarg',
  addAttributes: () => attribut('farg'),
  parseHTML: () => [
    ...Object.values(TEXTFARGER).map((k) => ({ tag: `span.an-f-${k}`, attrs: { farg: k }, consuming: false })),
    { tag: 'font[color]', consuming: false, getAttrs: (el: HTMLElement) => (textfargAv(el.getAttribute('color') ?? '') ? { farg: textfargAv(el.getAttribute('color') ?? '') } : false) },
    { style: 'color', getAttrs: (v: string) => (textfargAv(v) ? { farg: textfargAv(v) } : false) },
  ],
  renderHTML: ({ mark }) => ['span', { class: `an-f-${mark.attrs.farg}` }, 0],
});

const Markering = Mark.create({
  name: 'markering',
  addAttributes: () => attribut('farg'),
  parseHTML: () => [
    ...Object.values(MARKERINGAR).map((k) => ({ tag: `mark.an-m-${k}`, attrs: { farg: k }, consuming: false })),
    // En markering utan färg (från webben) är gul.
    { tag: 'mark:not([class*="an-m-"])', attrs: { farg: 'gul' }, consuming: false },
    { style: 'background-color', getAttrs: (v: string) => (markeringAv(v) ? { farg: markeringAv(v) } : false) },
    { style: 'background', getAttrs: (v: string) => (markeringAv(v) ? { farg: markeringAv(v) } : false) },
  ],
  renderHTML: ({ mark }) => ['mark', { class: `an-m-${mark.attrs.farg}` }, 0],
  addInputRules() {
    return [markInputRule({ find: /(?:^|\s)(==(?!\s+==)((?:[^=]+))==(?!\s+==))$/, type: this.type, getAttributes: { farg: 'gul' } })];
  },
  addKeyboardShortcuts() {
    return { 'Mod-Shift-h': () => this.editor.commands.toggleMark(this.name, { farg: 'gul' }) };
  },
});

const Typsnitt = Mark.create({
  name: 'typsnitt',
  addAttributes: () => attribut('namn'),
  parseHTML: () => [
    ...Object.values(TYPSNITT)
      .filter((k) => k !== 'calibri')
      .map((k) => ({ tag: `span.an-t-${k}`, attrs: { namn: k }, consuming: false })),
    { tag: 'font[face]', consuming: false, getAttrs: (el: HTMLElement) => (typsnittAv(el.getAttribute('face') ?? '') ? { namn: typsnittAv(el.getAttribute('face') ?? '') } : false) },
    { style: 'font-family', getAttrs: (v: string) => (typsnittAv(v) ? { namn: typsnittAv(v) } : false) },
  ],
  renderHTML: ({ mark }) => ['span', { class: `an-t-${mark.attrs.namn}` }, 0],
});

// ------------------------------------------------------------------ Bilderna: synliga direkt, och storleken

/** En bild i texten: bilden (ur webbläsaren tills sajten har filen), och ett handtag nere till höger att dra i för att
 *  ändra storleken – bredden sparas i texten (![…](…){480px}), höjden följer bilden. */
class BildVy {
  dom: HTMLElement;
  private img: HTMLImageElement;
  private handtag: HTMLElement;
  private visad = '';
  private forsok = 0;
  private timer = 0;
  constructor(
    private node: PmNode,
    private getPos: () => number | undefined,
    private editor: Editor,
  ) {
    this.dom = document.createElement('span');
    this.dom.className = 'an-bildram';
    this.img = document.createElement('img');
    this.img.draggable = false;
    this.handtag = document.createElement('span');
    this.handtag.className = 'an-bildhandtag';
    this.handtag.title = 'Dra för att ändra storleken';
    this.dom.append(this.img, this.handtag);
    this.img.addEventListener('error', () => this.fel());
    this.img.addEventListener('load', () => {
      this.dom.classList.remove('an-bildram--vantar');
      this.forsok = 0;
    });
    this.handtag.addEventListener('pointerdown', (e) => this.dra(e));
    // Bilderna jag klistrat in förut kommer ur webbläsarens databas när sidan laddats (src/lib/bildforhands.ts).
    document.addEventListener('bilder:lokala', this.lokala);
    this.visa();
  }
  private lokala = () => this.visa();
  private visa() {
    const src = String(this.node.attrs.src ?? '');
    const visas = forhandsBild(src) ?? src;
    if (visas !== this.visad) {
      this.visad = visas;
      this.forsok = 0;
      window.clearTimeout(this.timer);
      this.dom.classList.remove('an-bildram--vantar');
      this.img.src = visas;
    }
    this.img.alt = String(this.node.attrs.alt ?? '');
    const w = Number(this.node.attrs.width) || 0;
    if (w) this.img.style.width = `${w}px`;
    else this.img.style.removeProperty('width');
  }
  // En bild jag nyss klistrat in finns på sajten först när den byggts om – försök igen om en stund.
  private fel() {
    const src = String(this.node.attrs.src ?? '');
    if (!nyBild(src) || this.forsok >= BILD_FORSOK) return;
    this.dom.classList.add('an-bildram--vantar');
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      this.forsok++;
      // Har bilden kommit in ur webbläsarens databas under tiden visas den därifrån.
      if (forhandsBild(src)) this.visa();
      else this.img.src = `${src}?v=${Date.now()}`;
    }, BILD_VANTA);
  }
  update(node: PmNode) {
    if (node.type !== this.node.type) return false;
    this.node = node;
    this.visa();
    return true;
  }
  selectNode() {
    this.dom.classList.add('ProseMirror-selectednode');
  }
  deselectNode() {
    this.dom.classList.remove('ProseMirror-selectednode');
  }
  stopEvent(e: Event) {
    return e.target instanceof Element && e.target.closest('.an-bildhandtag') !== null;
  }
  ignoreMutation() {
    return true;
  }
  destroy() {
    window.clearTimeout(this.timer);
    document.removeEventListener('bilder:lokala', this.lokala);
  }
  private dra(e: PointerEvent) {
    e.preventDefault();
    e.stopPropagation();
    const start = e.clientX;
    const fran = this.img.getBoundingClientRect().width;
    const yta = this.dom.closest<HTMLElement>('.an-redigera');
    const max = Math.max(60, (yta?.clientWidth ?? 2000) - 4);
    const h = this.handtag;
    h.setPointerCapture(e.pointerId);
    this.dom.classList.add('an-bildram--drar');
    const flytta = (ev: PointerEvent) => {
      this.img.style.width = `${Math.round(Math.min(max, Math.max(40, fran + ev.clientX - start)))}px`;
    };
    const slapp = () => {
      h.removeEventListener('pointermove', flytta);
      h.removeEventListener('pointerup', slapp);
      h.removeEventListener('pointercancel', slapp);
      this.dom.classList.remove('an-bildram--drar');
      const pos = this.getPos();
      if (typeof pos !== 'number') return;
      const b = Math.round(this.img.getBoundingClientRect().width);
      // Hela bredden (och bilden är minst så bred): ingen fast bredd – den följer sidan.
      const bredd = b >= max - 2 && this.img.naturalWidth >= max ? null : b;
      this.editor.view.dispatch(this.editor.state.tr.setNodeMarkup(pos, undefined, { ...this.node.attrs, width: bredd }));
    };
    h.addEventListener('pointermove', flytta);
    h.addEventListener('pointerup', slapp);
    h.addEventListener('pointercancel', slapp);
  }
}

const Bild = Image.extend({
  addAttributes() {
    return {
      src: { default: null },
      alt: { default: null },
      title: { default: null },
      // Bredden i bildpunkter när jag ändrat storleken – annars bildens egen, högst sidans bredd.
      width: {
        default: null,
        parseHTML: (el: HTMLElement) => {
          const w = Number(el.getAttribute('width'));
          return w >= 40 && w <= 4000 ? Math.round(w) : null;
        },
        renderHTML: (a: Record<string, unknown>) => (a.width ? { width: a.width } : {}),
      },
    };
  },
  addNodeView() {
    return ({ node, getPos, editor }) => new BildVy(node, getPos as () => number | undefined, editor);
  },
  // En markerad bild (ett klick på den) ersätts inte när jag fortsätter skriva: Enter ger en ny rad under bilden, och
  // det jag skriver hamnar efter den (handleTextInput i skapaRedigerare). Backspace och Delete tar bort den som förut.
  addKeyboardShortcuts() {
    return {
      Enter: () => {
        const sel = this.editor.state.selection;
        if (!(sel instanceof NodeSelection) || sel.node.type.name !== this.name) return false;
        return this.editor.chain().setTextSelection(sel.to).splitBlock().scrollIntoView().run();
      },
    };
  },
});

// Shift+Enter är en radbrytning i stycket; Ctrl+Enter sparar (rutan), så den lämnas åt rutan.
const Radbrytning = HardBreak.extend({
  addKeyboardShortcuts() {
    return { 'Shift-Enter': () => this.editor.commands.setHardBreak() };
  },
});

// ------------------------------------------------------------------ Från redigeraren till texten

type M = { fet: boolean; kursiv: boolean; genom: boolean; under: boolean; kod: boolean; lank: string | null; farg: string | null; mark: string | null; typ: string | null };
type Bit = { text: string; m: M } | { bild: string };
const ORD_FARG = Object.fromEntries(Object.entries(TEXTFARGER).map(([o, k]) => [k, o]));
const ORD_MARK = Object.fromEntries(Object.entries(MARKERINGAR).map(([o, k]) => [k, o]));

function marker(n: JSONContent): M {
  const m: M = { fet: false, kursiv: false, genom: false, under: false, kod: false, lank: null, farg: null, mark: null, typ: null };
  for (const x of n.marks ?? []) {
    if (x.type === 'bold') m.fet = true;
    else if (x.type === 'italic') m.kursiv = true;
    else if (x.type === 'strike') m.genom = true;
    else if (x.type === 'underline') m.under = true;
    else if (x.type === 'code') m.kod = true;
    else if (x.type === 'link') m.lank = String(x.attrs?.href ?? '') || null;
    else if (x.type === 'textfarg') m.farg = x.attrs?.farg ?? null;
    else if (x.type === 'markering') m.mark = x.attrs?.farg ?? null;
    else if (x.type === 'typsnitt') m.typ = x.attrs?.namn ?? null;
  }
  return m;
}
const escText = (s: string) => s.replace(/\t/g, '    ').replace(/ /g, ' ').replace(/[\\`*_~[\]|]/g, (c) => `\\${c}`);
const fri = (c: string) => c === '' || /[\s.,;:!?()"'”“’‘«»/–—[-]/.test(c);

/** En bit text med formateringen som inte skrivs med stjärnor: [texten]{…}. */
function spannMd(b: { text: string; m: M }, extra: string[]): string {
  if (!b.text) return '';
  const ord = [...extra, b.m.under ? 'understruken' : '', b.m.farg ? ORD_FARG[b.m.farg] : '', b.m.mark ? ORD_MARK[b.m.mark] : '', b.m.typ && TYPSNITT[b.m.typ] ? b.m.typ : ''].filter(Boolean);
  return ord.length ? `[${escText(b.text)}]{${ord.join(' ')}}` : escText(b.text);
}

/** Text utan länk: **fet**, *kursiv* och ~~genomstruken~~ när en sådan del står för sig själv, annars i formateringen. */
function betoningMd(bitar: { text: string; m: M }[], fore: string, efter: string): string {
  const nyckel = (m: M) => `${+m.fet}${+m.kursiv}${+m.genom}${+m.kod}`;
  const grupper: { text: string; m: M }[][] = [];
  for (const b of bitar) {
    const g = grupper[grupper.length - 1];
    if (g && nyckel(g[0].m) === nyckel(b.m)) g.push(b);
    else grupper.push([b]);
  }
  const antal = (m: M) => +m.fet + +m.kursiv + +m.genom;
  let ut = '';
  grupper.forEach((g, i) => {
    const m = g[0].m;
    const text = g.map((b) => b.text).join('');
    if (!text) return;
    if (m.kod && !text.includes('`')) {
      ut += `\`${text}\``;
      return;
    }
    const foreTecken = i === 0 ? fore : ut.slice(-1);
    const nasta = grupper[i + 1];
    const efterTecken = nasta ? (nasta.map((b) => b.text).join('')[0] ?? '') : efter;
    const grannar = (i === 0 || antal(grupper[i - 1][0].m) === 0) && (!nasta || antal(nasta[0].m) === 0);
    if (antal(m) === 1 && grannar && /^\S/.test(text) && /\S$/.test(text) && fri(foreTecken) && fri(efterTecken)) {
      const d = m.fet ? '**' : m.kursiv ? '*' : '~~';
      ut += d + g.map((b) => spannMd(b, [])).join('') + d;
    } else {
      const extra = [m.fet ? 'fet' : '', m.kursiv ? 'kursiv' : '', m.genom ? 'genomstruken' : ''].filter(Boolean);
      ut += g.map((b) => spannMd(b, extra)).join('');
    }
  });
  return ut;
}

const bildMd = (n: JSONContent) => {
  const src = String(n.attrs?.src ?? '');
  if (src.startsWith('blob:')) return `![Laddar upp bild …](#${String(n.attrs?.title ?? 'uppladdning')})`;
  const w = Number(n.attrs?.width) || 0;
  return /^(\/bilder\/|https:\/\/)/.test(src) ? `![${String(n.attrs?.alt ?? '').replace(/[[\]\n]/g, '')}](${src.replace(/[()\s]/g, encodeURIComponent)})${w >= 40 ? `{${Math.round(w)}px}` : ''}` : '';
};

/** En rad i ett stycke (utan radbrytningar). */
function radMd(noder: JSONContent[]): string {
  const bitar: Bit[] = noder.map((n) => (n.type === 'image' ? { bild: bildMd(n) } : { text: n.text ?? '', m: marker(n) }));
  let ut = '';
  for (let i = 0; i < bitar.length; ) {
    const b = bitar[i];
    if ('bild' in b) {
      ut += b.bild;
      i++;
      continue;
    }
    const lank = b.m.lank;
    let j = i;
    while (j < bitar.length && !('bild' in bitar[j]) && (bitar[j] as { m: M }).m.lank === lank) j++;
    const grupp = bitar.slice(i, j) as { text: string; m: M }[];
    const nasta = bitar[j];
    const efter = !nasta ? '' : 'bild' in nasta ? '!' : '[';
    if (lank && /^(https?:\/\/|\/)/.test(lank)) {
      const text = grupp.map((x) => x.text).join('');
      const ren = grupp.every((x) => !x.m.fet && !x.m.kursiv && !x.m.genom && !x.m.under && !x.m.kod && !x.m.farg && !x.m.mark && !x.m.typ);
      if (ren && text === lank && fri(ut.slice(-1)) && /^https?:\/\//.test(lank)) ut += lank;
      else ut += `[${betoningMd(grupp, '', '')}](${lank.replace(/[()\s]/g, encodeURIComponent)})`;
    } else ut += betoningMd(grupp, ut.slice(-1), efter);
    i = j;
  }
  return ut;
}

/** Radens början får inte läsas som en rubrik, punkt, ett citat eller en linje. */
function radStart(r: string): string {
  const t = r.replace(/^\s+/, '');
  if (/^#{1,6}(\s|$)/.test(t) || /^[-+](\s|$)/.test(t) || /^>/.test(t) || /^-(\s*-){2,}\s*$/.test(t)) return `\\${t}`;
  const m = t.match(/^(\d{1,3})([.)])(\s|$)/);
  return m ? `${m[1]}\\${t.slice(m[1].length)}` : t;
}

/** Ett stycke: raderna (radbrytningarna delar) – med radens början skyddad (start), utom i en rubrik och en cell. */
function styckeRader(noder: JSONContent[] = [], start = true): string[] {
  const rader: JSONContent[][] = [[]];
  for (const n of noder) {
    if (n.type === 'hardBreak') rader.push([]);
    else rader[rader.length - 1].push(n);
  }
  return rader.map((r) => (start ? radStart(radMd(r)) : radMd(r).trim()));
}

function cellMd(cell: JSONContent): string {
  const delar: string[] = [];
  const samla = (n: JSONContent) => {
    if (n.type === 'paragraph' || n.type === 'heading') delar.push(styckeRader(n.content, false).join(' '));
    else for (const x of n.content ?? []) samla(x);
  };
  for (const n of cell.content ?? []) samla(n);
  return delar.filter(Boolean).join(' ');
}

function listaMd(n: JSONContent): string[] {
  const ut: string[] = [];
  // En lista med rutor där alla är tomma står kvar som en tom ruta – mallen i veckoplaneringen (src/lib/veckoplanering.ts)
  // har en tom ruta under Att göra, och den ska finnas kvar tills jag skrivit i den.
  const tomRuta = (p: JSONContent) => !(p.content ?? []).some((x) => blockMd([x]).some((r) => r.trim()));
  if (n.type === 'taskList' && (n.content ?? []).length && (n.content ?? []).every(tomRuta)) return ['- [ ]'];
  (n.content ?? []).forEach((punkt, i) => {
    const tecken = n.type === 'orderedList' ? `${i + 1}. ` : n.type === 'taskList' ? `- [${punkt.attrs?.checked ? 'x' : ' '}] ` : '- ';
    const [forsta, ...resten] = punkt.content ?? [];
    const rader = forsta && forsta.type === 'paragraph' ? styckeRader(forsta.content) : [];
    const ovrigt = blockMd(forsta && forsta.type !== 'paragraph' ? [forsta, ...resten] : resten).filter((r) => r.trim());
    // En tom punkt (Enter i listan och sedan vidare) skrivs inte.
    if (!rader.some(Boolean) && !ovrigt.length) return;
    ut.push(`${tecken}${rader[0] ?? ''}`);
    for (const r of rader.slice(1)) if (r) ut.push(`  ${r}`);
    for (const r of ovrigt) ut.push(`  ${r}`);
  });
  return ut;
}

function tabellMd(n: JSONContent): string[] {
  const rader = (n.content ?? []).map((rad) => (rad.content ?? []).map(cellMd));
  if (!rader.length) return [];
  const bredd = Math.max(...rader.map((r) => r.length), 1);
  const rad = (r: string[]) => `| ${Array.from({ length: bredd }, (_, i) => r[i] || ' ').join(' | ')} |`;
  return [rad(rader[0]), `| ${Array.from({ length: bredd }, () => '---').join(' | ')} |`, ...rader.slice(1).map(rad)];
}

function blockMd(noder: JSONContent[]): string[] {
  const ut: string[] = [];
  for (const n of noder) {
    if (n.type === 'paragraph') ut.push(...styckeRader(n.content));
    else if (n.type === 'heading') {
      // Ett # först eller sist i rubriken skulle läsas som rubriktecknet.
      const t = styckeRader(n.content, false).join(' ').replace(/^#/, '\\#').replace(/#$/, '\\#');
      ut.push(t ? `${'#'.repeat(Math.min(3, Math.max(1, Number(n.attrs?.level) || 1)))} ${t}` : '');
    } else if (n.type === 'bulletList' || n.type === 'orderedList' || n.type === 'taskList') ut.push(...listaMd(n));
    else if (n.type === 'blockquote') {
      const inre = blockMd(n.content ?? []);
      while (inre.length && !inre[inre.length - 1].trim()) inre.pop();
      ut.push(...inre.map((r) => (r ? `> ${r}` : '>')));
    } else if (n.type === 'horizontalRule') ut.push('---');
    else if (n.type === 'table') ut.push(...tabellMd(n));
    else if (n.type === 'image') ut.push(bildMd(n));
    else if (n.content) ut.push(...blockMd(n.content));
  }
  return ut;
}

/** Redigerarens innehåll som anteckningens text. */
export function tillText(doc: JSONContent): string {
  const rader = blockMd(doc.content ?? []).map((r) => r.replace(/\s+$/, ''));
  while (rader.length && !rader[rader.length - 1]) rader.pop();
  while (rader.length && !rader[0]) rader.shift();
  return rader.join('\n');
}

// ------------------------------------------------------------------ Redigeraren

export type Redigerare = {
  /** Byter texten (en annan anteckning, ett utkast) – utan att det räknas som en ändring, och utan ångra bakåt. */
  satt(md: string): void;
  /** Texten som den skulle sparas nu (anteckningens text, eller analysens Markdown). */
  text(): string;
  /** Markören först, sist eller i den första tomma rutan (en ny vecka i Veckoplanering – annars sist). */
  fokus(var_?: 'start' | 'end' | 'ruta'): void;
  bilder(filer: File[], pos?: number): void;
  forstor(): void;
};

// Kolumnens justering i en tabell – en högerställd sifferkolumn (| ---: | i analysernas Markdown, src/lib/analysmd.ts).
// Anteckningarnas Markdown har ingen justering; där står den bara kvar medan sidan är öppen.
const JUSTERING = {
  justering: {
    default: null,
    parseHTML: (el: HTMLElement) => {
      const j = el.style.textAlign || el.getAttribute('align') || '';
      return j === 'left' || j === 'right' || j === 'center' ? j : null;
    },
    renderHTML: (a: Record<string, unknown>) => (a.justering ? { style: `text-align: ${String(a.justering)}` } : {}),
  },
};
// En gles lista – punkterna som stycken (<li><p>), med en tom rad emellan i analysernas Markdown (src/lib/analysmd.ts).
// En ny lista är tät; anteckningarnas Markdown har ingen skillnad.
const Glest = Extension.create({
  name: 'glest',
  addGlobalAttributes() {
    return [
      {
        types: ['bulletList', 'orderedList', 'taskList'],
        attributes: {
          glest: {
            default: false,
            parseHTML: (el: HTMLElement) => el.getAttribute('data-glest') === 'ja',
            renderHTML: (a: Record<string, unknown>) => (a.glest ? { 'data-glest': 'ja' } : {}),
          },
        },
      },
    ];
  },
});
const Rubrikcell = TableHeader.extend({
  addAttributes() {
    return { ...this.parent?.(), ...JUSTERING };
  },
});
const Tabellcell = TableCell.extend({
  addAttributes() {
    return { ...this.parent?.(), ...JUSTERING };
  },
});

export function skapaRedigerare(o: {
  yta: HTMLElement;
  verktyg: HTMLElement | null;
  md: string;
  platshallare: string;
  andrad: (md: string) => void;
  fokuserad: () => void;
  laddaUpp: (fil: File) => Promise<{ sokvag: string; alt: string }>;
  fel: (text: string) => void;
  /** Texten in och ut – förvalt anteckningarnas (src/lib/anteckningmd.ts); analysen i anteckningsboken har sin egen
   *  Markdown (src/lib/analysmd.ts). */
  format?: { tillHtml: (md: string) => string; tillMd: (doc: JSONContent) => string };
  /** Etiketten för textytan, för skärmläsaren. */
  etikett?: string;
}): Redigerare {
  const tillMd = o.format?.tillMd ?? tillText;
  const html = (md: string) => (o.format ? o.format.tillHtml(md) : anteckningHtml(md, { redigera: true })) || '<p></p>';
  let tyst = false;
  const bildfiler = (dt: DataTransfer | null | undefined): File[] => {
    if (!dt) return [];
    const f = Array.from(dt.files ?? []).filter((x) => x.type.startsWith('image/'));
    if (f.length) return f;
    return Array.from(dt.items ?? [])
      .filter((it) => it.kind === 'file' && it.type.startsWith('image/'))
      .map((it) => it.getAsFile())
      .filter((x): x is File => Boolean(x));
  };
  const editor: Editor = new Editor({
    element: o.yta,
    extensions: [
      StarterKit.configure({ codeBlock: false, hardBreak: false, heading: { levels: [1, 2, 3] }, link: { openOnClick: false, autolink: true, linkOnPaste: true, defaultProtocol: 'https' } }),
      Radbrytning,
      TaskList,
      TaskItem.configure({ nested: true }),
      Table.configure({ resizable: false }),
      TableRow,
      Rubrikcell,
      Tabellcell,
      Glest,
      Bild.configure({ inline: true, allowBase64: false }),
      Placeholder.configure({ placeholder: o.platshallare }),
      TextFarg,
      Markering,
      Typsnitt,
    ],
    content: html(o.md),
    editorProps: {
      attributes: { class: 'an-text an-redigera', spellcheck: 'true', 'aria-label': o.etikett ?? 'Anteckningen', 'aria-multiline': 'true', role: 'textbox' },
      // Skriver jag när en bild är markerad (jag klickade på den) hamnar texten efter bilden – den ersätts inte.
      handleTextInput: (view, _from, _to, text) => {
        const sel = view.state.selection;
        if (!(sel instanceof NodeSelection) || sel.node.type.name !== 'image') return false;
        const tr = view.state.tr.setSelection(TextSelection.create(view.state.doc, sel.to)).insertText(text);
        view.dispatch(tr.scrollIntoView());
        return true;
      },
      // Skärmdumpar klistras in och dras in som bilder – celler ur Excel har ofta en bild med sig, och då klistras
      // texten in som vanligt (en tabell).
      handlePaste: (_view, e) => {
        const f = bildfiler(e.clipboardData);
        if (!f.length || e.clipboardData?.getData('text/plain').trim()) return false;
        e.preventDefault();
        bilder(f);
        return true;
      },
      handleDrop: (view, e, _slice, moved) => {
        if (moved) return false;
        const f = bildfiler(e.dataTransfer);
        if (!f.length) return false;
        e.preventDefault();
        bilder(f, view.posAtCoords({ left: e.clientX, top: e.clientY })?.pos);
        return true;
      },
    },
    onUpdate: () => {
      if (!tyst) o.andrad(tillMd(editor.getJSON()));
    },
    onFocus: () => o.fokuserad(),
  });

  // Bilderna: en platshållare direkt (bilden i webbläsaren), och dagbokens bild när den sparats.
  const hitta = (nyckel: string): number => {
    let pos = -1;
    editor.state.doc.descendants((n, p) => {
      if (pos < 0 && n.type.name === 'image' && n.attrs.title === nyckel) pos = p;
      return pos < 0;
    });
    return pos;
  };
  const bilder = (filer: File[], pos?: number) => {
    let p = pos ?? editor.state.selection.to;
    for (const fil of filer) {
      const nyckel = `uppladdning-${Math.random().toString(36).slice(2, 8)}`;
      const url = URL.createObjectURL(fil);
      editor.chain().focus().insertContentAt(p, { type: 'image', attrs: { src: url, alt: '', title: nyckel } }).run();
      p = editor.state.selection.to;
      o.laddaUpp(fil)
        .then(({ sokvag, alt }) => {
          // Bilden ur webbläsaren står kvar tills sajten har filen (src/lib/bildforhands.ts).
          minnsBild(sokvag, url);
          const i = hitta(nyckel);
          if (i >= 0) editor.view.dispatch(editor.state.tr.setNodeMarkup(i, undefined, { ...editor.state.doc.nodeAt(i)!.attrs, src: sokvag, alt, title: null }));
        })
        .catch((err: unknown) => {
          URL.revokeObjectURL(url);
          const i = hitta(nyckel);
          if (i >= 0) editor.view.dispatch(editor.state.tr.delete(i, i + 1));
          o.fel(err instanceof Error ? err.message : 'Bilden gick inte att spara.');
        });
    }
  };

  // ---------------------------------------------------------------- Klick under texten
  // Som i OneNote: ett klick på den tomma ytan under det sista jag skrivit sätter markören där
  // jag kan fortsätta – sist i texten när den slutar med text, och annars (efter en bild, en tabell, en lista, en
  // rubrik eller en linje) på en ny rad under. Ett klick i texten sköter redigeraren som vanligt.
  const tillSlutet = () => {
    const { state } = editor;
    const sista = state.doc.lastChild;
    const slutarMedText = Boolean(sista && sista.type.name === 'paragraph' && (sista.childCount === 0 || sista.lastChild?.isText));
    let tr = state.tr;
    if (!slutarMedText) tr = tr.insert(tr.doc.content.size, state.schema.nodes.paragraph.create());
    editor.view.dispatch(tr.setSelection(Selection.atEnd(tr.doc)).scrollIntoView());
    editor.view.focus();
  };
  o.yta.addEventListener(
    'mousedown',
    (e) => {
      if (e.button !== 0 || e.shiftKey || e.metaKey || e.ctrlKey) return;
      const dom = editor.view.dom as HTMLElement;
      const mal = e.target as Node | null;
      // I texten (ett stycke, en bild, en tabell): redigeraren sköter det.
      if (mal && mal !== dom && dom.contains(mal)) return;
      const sista = dom.lastElementChild as HTMLElement | null;
      if (sista && e.clientY <= sista.getBoundingClientRect().bottom) return;
      e.preventDefault();
      e.stopPropagation();
      tillSlutet();
    },
    true,
  );

  // ---------------------------------------------------------------- Verktygsraden
  const v = o.verktyg;
  let rita = 0;
  const uppdatera = () => {
    rita = 0;
    if (!v) return;
    for (const k of v.querySelectorAll<HTMLButtonElement>('button[data-v]')) {
      const gor = k.dataset.v!;
      const varde = k.dataset.varde ?? '';
      let pa: boolean | null = null;
      if (gor === 'fet') pa = editor.isActive('bold');
      else if (gor === 'kursiv') pa = editor.isActive('italic');
      else if (gor === 'understruken') pa = editor.isActive('underline');
      else if (gor === 'genomstruken') pa = editor.isActive('strike');
      else if (gor === 'farg') pa = varde ? editor.isActive('textfarg', { farg: varde }) : false;
      else if (gor === 'markering') pa = varde ? editor.isActive('markering', { farg: varde }) : false;
      else if (gor === 'punkter') pa = editor.isActive('bulletList');
      else if (gor === 'numrerad') pa = editor.isActive('orderedList');
      else if (gor === 'attgora') pa = editor.isActive('taskList');
      else if (gor === 'rubrik') pa = editor.isActive('heading');
      if (pa !== null) k.setAttribute('aria-pressed', String(pa));
      if (gor === 'angra') k.disabled = !editor.can().undo();
      if (gor === 'gorom') k.disabled = !editor.can().redo();
    }
    const val = v.querySelector<HTMLSelectElement>('select[data-v="typsnitt"]');
    if (val && document.activeElement !== val) val.value = (editor.getAttributes('typsnitt').namn as string) ?? '';
    const tabell = v.querySelector<HTMLElement>('[data-v-tabell]');
    if (tabell) tabell.hidden = !editor.isActive('table');
    const bild = v.querySelector<HTMLElement>('[data-v-bild]');
    const bildVald = editor.isActive('image');
    if (bild) bild.hidden = !bildVald;
    if (bildVald) {
      const w = String(editor.getAttributes('image').width ?? '');
      for (const k of v.querySelectorAll<HTMLButtonElement>('button[data-v="bildstorlek"]')) k.setAttribute('aria-pressed', String((k.dataset.varde ?? '') === w));
    }
  };
  const kor = (gor: string, varde: string) => {
    // Bild: samma filväljare som Lägg till bild under rutan.
    if (gor === 'bild') {
      o.yta.closest('form')?.querySelector<HTMLInputElement>('input[type="file"]')?.click();
      return;
    }
    const c = editor.chain().focus();
    if (gor === 'fet') c.toggleBold();
    else if (gor === 'kursiv') c.toggleItalic();
    else if (gor === 'understruken') c.toggleUnderline();
    else if (gor === 'genomstruken') c.toggleStrike();
    else if (gor === 'farg') {
      if (!varde || editor.isActive('textfarg', { farg: varde })) c.unsetMark('textfarg');
      else c.setMark('textfarg', { farg: varde });
    } else if (gor === 'markering') {
      if (!varde || editor.isActive('markering', { farg: varde })) c.unsetMark('markering');
      else c.setMark('markering', { farg: varde });
    } else if (gor === 'punkter') c.toggleBulletList();
    else if (gor === 'numrerad') c.toggleOrderedList();
    else if (gor === 'attgora') c.toggleTaskList();
    else if (gor === 'rubrik') c.toggleHeading({ level: 2 });
    else if (gor === 'rensa') c.unsetAllMarks();
    else if (gor === 'angra') c.undo();
    else if (gor === 'gorom') c.redo();
    else if (gor === 'tabell') c.insertTable({ rows: 3, cols: 3, withHeaderRow: true });
    else if (gor === 'rad') c.addRowAfter();
    else if (gor === 'kolumn') c.addColumnAfter();
    else if (gor === 'tarad') c.deleteRow();
    else if (gor === 'takolumn') c.deleteColumn();
    else if (gor === 'tatabell') c.deleteTable();
    else if (gor === 'bildstorlek') c.updateAttributes('image', { width: varde ? Number(varde) : null });
    c.run();
  };
  if (v) {
    v.hidden = false;
    // Markeringen i texten står kvar när jag trycker på en knapp.
    v.addEventListener('mousedown', (e) => {
      if ((e.target as HTMLElement).closest('button')) e.preventDefault();
    });
    v.addEventListener('click', (e) => {
      const k = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-v]');
      if (k) kor(k.dataset.v!, k.dataset.varde ?? '');
    });
    v.querySelector<HTMLSelectElement>('select[data-v="typsnitt"]')?.addEventListener('change', (e) => {
      const namn = (e.target as HTMLSelectElement).value;
      const c = editor.chain().focus();
      (namn ? c.setMark('typsnitt', { namn }) : c.unsetMark('typsnitt')).run();
    });
  }
  editor.on('transaction', () => {
    if (!rita) rita = requestAnimationFrame(uppdatera);
  });
  uppdatera();

  return {
    satt(md: string) {
      tyst = true;
      editor.commands.setContent(html(md), { emitUpdate: false });
      // Ångra går inte tillbaka till en annan anteckning.
      const s = editor.state;
      editor.view.updateState(EditorState.create({ doc: s.doc, plugins: s.plugins, selection: s.selection }));
      tyst = false;
      uppdatera();
    },
    text() {
      return tillMd(editor.getJSON());
    },
    // Direkt, inte i nästa bildruta (som TipTaps focus) – så att det jag skriver efter Enter i rubriken hamnar i texten.
    fokus(var_ = 'end') {
      const { state } = editor;
      let sel = var_ === 'start' ? Selection.atStart(state.doc) : Selection.atEnd(state.doc);
      if (var_ === 'ruta') {
        let pos = -1;
        state.doc.descendants((n, p) => {
          if (pos < 0 && n.type.name === 'taskItem' && !n.textContent.trim()) pos = p;
          return pos < 0;
        });
        if (pos >= 0) sel = Selection.near(state.doc.resolve(pos + 2));
      }
      editor.view.dispatch(state.tr.setSelection(sel).scrollIntoView());
      editor.view.focus();
    },
    bilder,
    forstor() {
      editor.destroy();
    },
  };
}
