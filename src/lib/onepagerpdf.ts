// One-pagerns PDF (sedan 1 december 2026): sajten gör filen själv när den byggs, ur versionens text och senaste
// kursen – förut ritade ett skript per bolag den (scripts/onepager/). Raderna läggs av src/lib/onepagerlayout.ts, samma
// räkning som redigeraren visar; här mäts bara typsnitten och sidan skrivs med pdfkit. Typsnitten är de one-pagern
// alltid haft – Liberation Serif och Liberation Sans (public/fonter/liberation-*.ttf, de latinska tecknen; samma
// filer som woff2 för förhandsvisningen på sajten). Körs bara i bygget.
import { readFileSync } from 'node:fs';
import { SAJTEN } from './sajt';
import { join } from 'node:path';
import * as fontkit from 'fontkit';
import PDFDocument from 'pdfkit';
import { H, W, type Font, type Matt, type Resultat } from './onepagerlayout';

const FILER: Record<Font, string> = {
  T: 'liberation-serif-400-normal.ttf',
  TB: 'liberation-serif-700-normal.ttf',
  TI: 'liberation-serif-400-italic.ttf',
  S: 'liberation-sans-400-normal.ttf',
  SB: 'liberation-sans-700-normal.ttf',
};
const fil = (f: Font) => readFileSync(join(process.cwd(), 'public', 'fonter', FILER[f]));

let mattCache: Matt | null = null;

/** Teckenbredderna per typsnitt – också det redigeraren hämtar (/onepager/matt.json). */
export function matt(): Matt {
  if (mattCache) return mattCache;
  const ut = {} as Matt;
  for (const f of Object.keys(FILER) as Font[]) {
    const font = fontkit.create(fil(f));
    const t: Record<string, number> = {};
    for (const cp of font.characterSet) {
      const g = font.glyphForCodePoint(cp);
      if (g && g.id !== 0) t[String(cp)] = Math.round((g.advanceWidth * 10000) / font.unitsPerEm) / 10;
    }
    ut[f] = t;
  }
  mattCache = ut;
  return ut;
}

/** Sidan som PDF. Texten sätts bit för bit där layouten lagt den, utan kerning och ligaturer, så att bredderna är
 *  de layouten räknade med. */
export function pdf(r: Resultat, titel: string): Promise<Uint8Array> {
  return new Promise((klar, fel) => {
    const doc = new PDFDocument({ size: [W, H], margin: 0, info: { Title: titel, Author: SAJTEN.agare } });
    const delar: Buffer[] = [];
    doc.on('data', (d: Buffer) => delar.push(d));
    doc.on('end', () => klar(new Uint8Array(Buffer.concat(delar))));
    doc.on('error', fel);
    for (const f of Object.keys(FILER) as Font[]) doc.registerFont(f, fil(f));
    for (const o of r.ops) {
      if (o.slag === 'linje') doc.moveTo(o.x1, o.y).lineTo(o.x2, o.y).lineWidth(o.tjock).strokeColor(o.farg).stroke();
      else
        doc
          .font(o.font)
          .fontSize(o.storlek)
          .fillColor(o.farg)
          .text(o.text, o.x, o.y, { lineBreak: false, baseline: 'alphabetic', features: { kern: false, liga: false, clig: false, calt: false, dlig: false } as never });
    }
    doc.end();
  });
}
