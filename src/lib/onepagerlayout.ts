// One-pagerns sida (sedan 1 december 2026): var varje rad hamnar på A4-sidan. Samma räkning när sajten bygger PDF:en
// (src/lib/onepagerpdf.ts) och när redigeraren visar sidan medan jag skriver (src/lib/onepagerredigera.ts) – måtten är
// typsnittens teckenbredder (/onepager/matt.json), så att raderna bryts på samma ställe och A4-mätaren stämmer med
// det som publiceras. Formen är den one-pagern haft sedan 30 november 2026 (förut scripts/onepager/mall.py): löpande
// text, och den största brödtext som ryms på sidan. Ingen DOM och inget ur bygget här.
import { dagLang, dokUr, fot, los, type Bit, type Dok, type Lage, type Meta } from './onepagertext';

export type Font = 'T' | 'TB' | 'TI' | 'S' | 'SB';
/** Teckenbredderna per typsnitt: kodpunkt → bredd i tusendelar av typsnittets storlek. */
export type Matt = Record<Font, Record<string, number>>;
export type Op = { slag: 'text'; x: number; y: number; font: Font; storlek: number; farg: string; text: string; bredd: number } | { slag: 'linje'; x1: number; x2: number; y: number; tjock: number; farg: string };

export const W = 595.28;
export const H = 841.89;
const mm = 72 / 25.4;
const MX = 22 * mm;
const TOPP = 17 * mm;
const BOTTEN = 15 * mm;
const BW = W - 2 * MX;
export const GRON = '#1f3d2f';
const INK = '#1c1c1c';
const GRA = '#6b6f6c';
const LINJE = '#c9cfca';
export const STORST = 11;
/** Den minsta brödtext som räknas som att texten ryms – under den är sidan för full. */
export const MINST = 8.5;

// Tecken typsnitten saknar (de har bara latinska tecken) skrivs med det närmaste som finns.
const BYT: Record<string, string> = { '≥': '>=', '≤': '<=', '≈': 'ca ', '→': '->', '←': '<-', '×': 'x', '≠': '<>', '‑': '-', ' ': ' ', ' ': ' ', '\t': ' ' };

export function skapaMatare(matt: Matt) {
  const finns = (f: Font, c: string) => matt[f][String(c.codePointAt(0))] !== undefined;
  /** Texten med bara tecken typsnittet har. */
  const ren = (f: Font, t: string): string => {
    let ut = '';
    for (const c of t) ut += finns(f, c) ? c : BYT[c] !== undefined ? BYT[c] : finns(f, c.normalize('NFD')[0] ?? '?') ? c.normalize('NFD')[0] : '?';
    return ut;
  };
  const bredd = (f: Font, t: string, storlek: number): number => {
    let s = 0;
    for (const c of t) s += matt[f][String(c.codePointAt(0))] ?? 500;
    return (s * storlek) / 1000;
  };
  return { ren, bredd };
}

type Matare = ReturnType<typeof skapaMatare>;
type Del = { text: string; font: Font };
type Rad = { delar: Del[]; bredd: number };

const fontFor = (b: Bit): Font => (b.fet ? 'TB' : b.kursiv ? 'TI' : 'T');

/** Bryter ett stycke i rader: bara vid mellanslag, och ett ord som byter stil mitt i hålls ihop. */
function bryt(bitar: Bit[], storlek: number, maxbredd: number, m: Matare): Rad[] {
  // Orden: följder av delar utan mellanslag.
  const ord: Del[][] = [[]];
  for (const b of bitar) {
    const f = fontFor(b);
    const delar = m.ren(f, b.text).split(' ');
    delar.forEach((d, i) => {
      if (i > 0) ord.push([]);
      if (d) ord[ord.length - 1].push({ text: d, font: f });
    });
  }
  const rader: Rad[] = [];
  let rad: Del[] = [];
  let radbredd = 0;
  const lagg = (d: Del) => {
    const sist = rad[rad.length - 1];
    if (sist && sist.font === d.font) sist.text += d.text;
    else rad.push({ ...d });
  };
  for (const o of ord) {
    if (!o.length) continue;
    const ob = o.reduce((s, d) => s + m.bredd(d.font, d.text, storlek), 0);
    const mellan = rad.length ? m.bredd(o[0].font === 'TB' && rad[rad.length - 1].font === 'TB' ? 'TB' : 'T', ' ', storlek) : 0;
    if (rad.length && radbredd + mellan + ob > maxbredd) {
      rader.push({ delar: rad, bredd: radbredd });
      rad = [];
      radbredd = 0;
      o.forEach(lagg);
      radbredd = ob;
    } else {
      if (rad.length) lagg({ text: ' ', font: o[0].font === 'TB' && rad[rad.length - 1].font === 'TB' ? 'TB' : 'T' });
      o.forEach(lagg);
      radbredd += mellan + ob;
    }
  }
  if (rad.length) rader.push({ delar: rad, bredd: radbredd });
  return rader;
}

export type Sida = {
  bolag: string;
  /** Uppe till höger: "One-pager · v1.1 · 30 november 2026" och raden under. */
  hoger: string;
  underrad: string;
  nyckelrad: string;
  dok: Dok;
  fot: string;
};

/** Sidan för en text med givna uppgifter och kurs – samma sammansättning i bygget och i redigeraren. okanda samlar de
 *  {…} som inte gick att räkna. */
export function komponera(meta: Meta, text: string, l: Lage, nr: string, dag: string, av: 'eric' | 'claude', okanda?: Set<string>): Sida {
  return {
    bolag: meta.namn,
    hoger: `One-pager · v${nr} · ${dagLang(dag)}`,
    underrad: meta.underrad,
    nyckelrad: los(meta.nyckelrad, l, okanda).replace(/ · /g, '   ·   '),
    dok: dokUr(text, l, okanda),
    fot: fot(meta, l.kursdag, av),
  };
}

function rita(s: Sida, storlek: number, m: Matare): { ops: Op[]; kvar: number } {
  const ops: Op[] = [];
  const text = (x: number, y: number, font: Font, st: number, farg: string, t: string, hoger = false) => {
    const r = m.ren(font, t);
    const b = m.bredd(font, r, st);
    ops.push({ slag: 'text', x: hoger ? x - b : x, y, font, storlek: st, farg, text: r, bredd: b });
  };
  const stycke = (bitar: Bit[], st: number, led: number, farg: string, topp: number): number => {
    const rader = bryt(bitar, st, BW, m);
    rader.forEach((rad, i) => {
      let x = MX;
      for (const d of rad.delar) {
        const b = m.bredd(d.font, d.text, st);
        ops.push({ slag: 'text', x, y: topp + st * 0.94 + i * led, font: d.font, storlek: st, farg, text: d.text, bredd: b });
        x += b;
      }
    });
    return rader.length * led;
  };
  // y räknas uppifrån.
  let y = TOPP;
  // Rubriken krymper om bolagsnamnet är långt, så att den inte går in i raderna till höger.
  let rub = 24;
  const hb = Math.max(m.bredd('S', m.ren('S', s.hoger), 8.2), m.bredd('S', m.ren('S', s.underrad), 8.2));
  while (rub > 14 && m.bredd('TB', m.ren('TB', s.bolag), rub) > BW - hb - 12) rub -= 0.5;
  text(MX, y + 18, 'TB', rub, GRON, s.bolag);
  text(W - MX, y + 9, 'S', 8.2, GRA, s.hoger, true);
  text(W - MX, y + 20, 'S', 8.2, GRA, s.underrad, true);
  y += 27;
  ops.push({ slag: 'linje', x1: MX, x2: W - MX, y, tjock: 1.1, farg: GRON });
  y += 13;
  let ns = 8.3;
  while (ns > 6.2 && m.bredd('S', m.ren('S', s.nyckelrad), ns) > BW) ns -= 0.1;
  text(MX, y, 'S', ns, INK, s.nyckelrad);
  y += 7;
  ops.push({ slag: 'linje', x1: MX, x2: W - MX, y, tjock: 0.5, farg: LINJE });
  y += 9;
  const is = storlek + 1.6;
  for (const st of s.dok.ingress) y += stycke(st, is, is * 1.34, GRON, y) + 3;
  const led = storlek * 1.36;
  for (const a of s.dok.avsnitt) {
    y += 11;
    text(MX, y, 'SB', 9.4, GRON, a.rubrik);
    y += 5;
    for (const st of a.stycken) y += stycke(st, storlek, led, INK, y) + storlek * 0.55;
  }
  const golv = H - BOTTEN;
  ops.push({ slag: 'linje', x1: MX, x2: W - MX, y: golv, tjock: 0.5, farg: LINJE });
  bryt([{ text: s.fot, kursiv: true }], 7.4, BW, m)
    .slice(0, 3)
    .forEach((rad, i) => text(MX, golv + 9 + 9 * i, 'TI', 7.4, GRA, rad.delar.map((d) => d.text).join('')));
  return { ops, kvar: golv - 6 - y };
}

export type Resultat = {
  ops: Op[];
  /** Brödtextens storlek i punkter och hur mycket plats som blir över (punkter; negativt = så mycket för långt). */
  storlek: number;
  kvar: number;
  /** Ryms texten på sidan med läsbar brödtext? */
  ryms: boolean;
  /** Hur full sidan är: 1 = precis full med minsta brödtext. Över 1 är för långt. */
  fyllnad: number;
};

/** Sidan med den största brödtext som ryms. Ryms den inte ens med den minsta visas den ändå – med mindre text – så att
 *  inget försvinner, och ryms säger att den är för lång. */
export function lagg(s: Sida, matt: Matt): Resultat {
  const m = skapaMatare(matt);
  const hojd = (st: number) => H - BOTTEN - 6 - TOPP - rita(s, st, m).kvar;
  const full = H - BOTTEN - 6 - TOPP;
  const fyllnad = hojd(MINST) / full;
  for (let st = STORST * 10; st >= MINST * 10 - 0.01; st--) {
    const r = rita(s, st / 10, m);
    if (r.kvar >= 0) return { ...r, storlek: st / 10, ryms: true, fyllnad };
  }
  for (let st = MINST * 10 - 1; st >= 50; st--) {
    const r = rita(s, st / 10, m);
    if (r.kvar >= 0 || st === 50) return { ...r, storlek: st / 10, ryms: false, fyllnad };
  }
  return { ...rita(s, 5, m), storlek: 5, ryms: false, fyllnad };
}

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const SVGFONT: Record<Font, string> = {
  T: "font-family=\"'One-pager Serif','Liberation Serif','Times New Roman',serif\"",
  TB: "font-family=\"'One-pager Serif','Liberation Serif','Times New Roman',serif\" font-weight=\"700\"",
  TI: "font-family=\"'One-pager Serif','Liberation Serif','Times New Roman',serif\" font-style=\"italic\"",
  S: "font-family=\"'One-pager Sans','Liberation Sans',Arial,Helvetica,sans-serif\"",
  SB: "font-family=\"'One-pager Sans','Liberation Sans',Arial,Helvetica,sans-serif\" font-weight=\"700\"",
};

/** Sidan som SVG – det redigeraren och one-pagerns sida visar. Varje bit text får sin räknade bredd, så att bilden
 *  följer PDF:en också när webbläsaren sätter typsnittet lite annorlunda. */
export function svg(r: Resultat, titel: string): string {
  const delar = r.ops.map((o) =>
    o.slag === 'linje'
      ? `<line x1="${o.x1.toFixed(2)}" x2="${o.x2.toFixed(2)}" y1="${o.y.toFixed(2)}" y2="${o.y.toFixed(2)}" stroke="${o.farg}" stroke-width="${o.tjock}"/>`
      : `<text x="${o.x.toFixed(2)}" y="${o.y.toFixed(2)}" font-size="${o.storlek}" fill="${o.farg}" ${SVGFONT[o.font]}${o.text.trim() && o.bredd > 0 ? ` textLength="${o.bredd.toFixed(2)}" lengthAdjust="spacingAndGlyphs"` : ''} xml:space="preserve">${esc(o.text)}</text>`,
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(titel)}"><rect width="${W}" height="${H}" fill="#fff"/>${delar.join('')}</svg>`;
}
