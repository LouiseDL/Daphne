// Analysen som Word-fil (knappen Ladda ner som Word på /analysdatabank/<bolag>/): texten som sidan visar den – rubrikerna,
// styckena med fetstil och kursiv, listorna, tabellerna, bilderna med bildtexten och noterna som riktiga fotnoter – byggs
// i webbläsaren med biblioteket docx och laddas ner som .docx, så att jag kan skriva om den och skicka den till kollegorna.
// Inget sparas och inget lämnar webbläsaren utom filen. Bilderna hämtas från sajten (samma inloggning) och bäddas in;
// de jag kryssat ur följer inte med – analyshusens sidor är urkryssade från början (CLAUDE.md, regel 6: det som lämnar
// sajten refererar tredjepartsmaterial med egna ord). Varje bild får sajtens adress som alternativtext, så att en fil jag
// skrivit om i Word och laddar upp igen (src/lib/wordimport.ts) behåller bilderna som de var.
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  ImageRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  FootnoteReferenceRun,
  AlignmentType,
  type ParagraphChild,
} from 'docx';

/** Analyshusen och expertnätverken – en sida (.jpg) vars bildtext nämner dem kryssas ur från början; en egen graf (.png)
 *  med deras siffror som källa följer med. */
export const TREDJE_PART =
  /William Blair|Wolfe|UBS|Morgan Stanley|Goldman|J\.?P\.? ?Morgan|Jefferies|Barclays|BofA|Bank of America|Citi|Deutsche Bank|Bernstein|Evercore|Carnegie|SEB|Handelsbanken|DNB|ABG|Pareto|Danske|Nordea|Redeye|Kepler|Berenberg|Jefferies|CLSA|SMBC Nikko|Daiwa|Mizuho|Macquarie|HSBC|Pelham Smithers|Nomura(?! Research)|Third Bridge|Tegus|AlphaSense|expertsamtal/i;

export type Bild = { img: HTMLImageElement; src: string; text: string; tredjePart: boolean };

/** Bilderna i texten med sin bildtext (kursiven i samma stycke) – för listan att kryssa i. */
export function bilderI(rot: HTMLElement): Bild[] {
  return [...rot.querySelectorAll<HTMLImageElement>('img')].map((img) => {
    const p = img.closest('p');
    const text = (p?.querySelector('em')?.textContent ?? img.alt ?? '').trim();
    const src = img.getAttribute('src') ?? '';
    // En sida ur en analysrapport är en .jpg (graferna är .png, ritade ur siffrorna) vars bildtext nämner analyshuset.
    return { img, src, text: text || img.alt || src.split('/').pop() || 'Bild', tredjePart: /\.jpe?g$/i.test(src) && TREDJE_PART.test(text) };
  });
}

type Stil = { bold?: boolean; italics?: boolean; style?: string };

/** Färgkoden (src/lib/fargkod.ts) som teckenformat i Word – samma namn tillbaka i wordimport.ts. */
export const FARGSTIL = { pos: 'Positivt', neg: 'Negativt' } as const;

const SIDBREDD_PX = 620; // A4 med normala marginaler

async function bildRun(img: HTMLImageElement): Promise<ImageRun | null> {
  const src = img.getAttribute('src');
  if (!src) return null;
  try {
    const r = await fetch(src, { credentials: 'same-origin' });
    if (!r.ok) return null;
    const data = new Uint8Array(await r.arrayBuffer());
    const typ = /\.png$/i.test(src) ? 'png' : /\.gif$/i.test(src) ? 'gif' : 'jpg';
    let w = img.naturalWidth;
    let h = img.naturalHeight;
    if (!w || !h) {
      const b = await createImageBitmap(new Blob([data]));
      w = b.width;
      h = b.height;
    }
    // Bredden ryms på sidan, och en hel sida ur en presentation ryms på höjden (cirka 22 cm).
    const skala = Math.min(1, SIDBREDD_PX / w, 820 / h);
    return new ImageRun({ type: typ, data, transformation: { width: Math.round(w * skala), height: Math.round(h * skala) }, altText: { name: img.alt || 'Bild', description: src, title: img.alt || '' } });
  } catch {
    return null;
  }
}

export async function analysTillWord(rot: HTMLElement, { titel, rad, utan, farg = true }: { titel: string; rad: string; utan: Set<string>; farg?: boolean }): Promise<Blob> {
  // Fotnoterna: listan sist i texten (section.footnotes) blir Words fotnoter, och markörerna i texten referenser till dem.
  const fotnoter: Record<number, { children: Paragraph[] }> = {};
  const notNr = new Map<string, number>();
  const noter = rot.querySelector('section.footnotes, section[data-footnotes]');
  let n = 0;
  for (const li of noter ? [...noter.querySelectorAll<HTMLLIElement>('li[id]')] : []) {
    n++;
    notNr.set(li.id, n);
    const kopia = li.cloneNode(true) as HTMLElement;
    kopia.querySelectorAll('a[data-footnote-backref], .data-footnote-backref').forEach((a) => a.remove());
    fotnoter[n] = { children: [new Paragraph({ children: [new TextRun({ text: kopia.textContent?.replace(/↩/g, '').replace(/\s+/g, ' ').trim() ?? '', size: 18 })] })] };
  }

  const inline = (nod: Node, stil: Stil = {}): ParagraphChild[] => {
    if (nod.nodeType === Node.TEXT_NODE) {
      const t = (nod.textContent ?? '').replace(/\s+/g, ' ');
      return t ? [new TextRun({ text: t, ...stil })] : [];
    }
    if (!(nod instanceof HTMLElement)) return [];
    if (nod.matches('sup')) {
      const a = nod.querySelector<HTMLAnchorElement>('a[href^="#"]');
      const id = a?.getAttribute('href')?.slice(1) ?? '';
      const nr = notNr.get(id);
      return nr ? [new FootnoteReferenceRun(nr)] : [];
    }
    if (nod.matches('br')) return [new TextRun({ break: 1 })];
    if (nod.matches('img, .kallbild, canvas, button, .ej-utskrift')) return [];
    const ny: Stil = {
      ...stil,
      ...(nod.matches('strong, b') ? { bold: true } : {}),
      ...(nod.matches('em, i') ? { italics: true } : {}),
      ...(farg && nod.matches('.fk-pos') ? { style: FARGSTIL.pos } : {}),
      ...(farg && nod.matches('.fk-neg') ? { style: FARGSTIL.neg } : {}),
    };
    return [...nod.childNodes].flatMap((c) => inline(c, ny));
  };

  const block: (Paragraph | Table)[] = [
    new Paragraph({ children: [new TextRun({ text: rad, italics: true, color: '6B6B6B', size: 18 })], spacing: { after: 240 } }),
  ];
  const tabell = (t: HTMLTableElement): Table => {
    const kant = { style: BorderStyle.SINGLE, size: 4, color: 'BFBFBF' };
    const rader = [...t.querySelectorAll('tr')].map(
      (tr, i) =>
        new TableRow({
          tableHeader: i === 0 && Boolean(tr.closest('thead')),
          children: [...tr.querySelectorAll('th, td')].map(
            (c) =>
              new TableCell({
                borders: { top: kant, bottom: kant, left: kant, right: kant },
                children: [new Paragraph({ children: inline(c, c.matches('th') ? { bold: true } : {}).map((r) => r) })],
              }),
          ),
        }),
    );
    return new Table({ rows: rader, width: { size: 100, type: WidthType.PERCENTAGE } });
  };
  const RUBRIK: Record<string, (typeof HeadingLevel)[keyof typeof HeadingLevel]> = { H1: HeadingLevel.TITLE, H2: HeadingLevel.HEADING_1, H3: HeadingLevel.HEADING_2, H4: HeadingLevel.HEADING_3 };

  const gaIgenom = async (el: Element) => {
    for (const c of [...el.children]) {
      if (c.matches('section.footnotes, section[data-footnotes], h2#footnote-label')) continue;
      if (RUBRIK[c.tagName]) {
        block.push(new Paragraph({ heading: RUBRIK[c.tagName], children: inline(c) }));
        continue;
      }
      if (c.matches('table')) {
        block.push(tabell(c as HTMLTableElement));
        continue;
      }
      if (c.matches('div') && c.querySelector('table') && !c.querySelector('p, h2, h3')) {
        for (const t of c.querySelectorAll('table')) block.push(tabell(t), new Paragraph({ children: [] }));
        continue;
      }
      if (c.matches('ul, ol')) {
        let i = 0;
        for (const li of c.querySelectorAll(':scope > li')) {
          i++;
          block.push(
            c.matches('ol')
              ? new Paragraph({ children: [new TextRun(`${i}. `), ...inline(li)], indent: { left: 360, hanging: 360 }, spacing: { after: 80 } })
              : new Paragraph({ children: inline(li), bullet: { level: 0 }, spacing: { after: 80 } }),
          );
        }
        continue;
      }
      if (c.matches('p')) {
        const bilder = [...c.querySelectorAll<HTMLImageElement>('img')];
        if (bilder.length) {
          if (bilder.every((b) => utan.has(b.getAttribute('src') ?? ''))) continue;
          for (const b of bilder) {
            if (utan.has(b.getAttribute('src') ?? '')) continue;
            const run = await bildRun(b);
            if (run) block.push(new Paragraph({ children: [run], alignment: AlignmentType.CENTER, spacing: { before: 200 } }));
          }
          const em = c.querySelector('em');
          if (em) block.push(new Paragraph({ children: [new TextRun({ text: (em.textContent ?? '').trim(), italics: true, size: 18, color: '555555' })], spacing: { after: 240 } }));
          continue;
        }
        const barn = inline(c);
        if (barn.length) block.push(new Paragraph({ children: barn, spacing: { after: 160 } }));
        continue;
      }
      if (c.matches('div, section, blockquote')) await gaIgenom(c);
    }
  };
  await gaIgenom(rot);

  const doc = new Document({
    creator: typeof document !== 'undefined' ? (document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]')?.content || 'Noterat') : 'Noterat',
    title: titel,
    styles: {
      default: { document: { run: { font: 'Calibri', size: 22 } } },
      // Färgkoden som teckenformat: markera text i Word och välj Positivt (grönt) eller Negativt (rött).
      characterStyles: [
        { id: FARGSTIL.pos, name: FARGSTIL.pos, basedOn: 'DefaultParagraphFont', quickFormat: true, run: { color: '22673F' } },
        { id: FARGSTIL.neg, name: FARGSTIL.neg, basedOn: 'DefaultParagraphFont', quickFormat: true, run: { color: 'A8321F' } },
      ],
    },
    footnotes: fotnoter,
    sections: [{ children: block }],
  });
  return Packer.toBlob(doc);
}
