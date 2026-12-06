// Min Word-fil tillbaka till analysen (knappen Ladda upp Word på /analysdatabank/<bolag>/): filen jag laddat ner med
// Ladda ner som Word (src/lib/wordexport.ts) och skrivit om i Word läses i webbläsaren med biblioteket mammoth och blir
// Markdown i rutan Skriv om – rubrikerna, styckena med fetstil och kursiv, listorna, tabellerna, fotnoterna och bilderna
// med bildtexterna. Sedan sparar jag den som en ny version som vanligt (Spara version), och kan granska och godkänna den.
// Bilderna som kom från sajten känns igen på sin alternativtext (sajtens adress, som Word-filen fick när den laddades ner)
// och behåller sin adress; en ny bild jag klistrat in i Word sparas som dagbokens bilder (POST /api/bild) och länkas.
import mammoth from 'mammoth';

/** Rubrikerna i Word-filen: Titel = # (analysens rubrik), Rubrik 1 = ## (avsnitten), Rubrik 2 = ###. */
const STILAR = [
  "p[style-name='Title'] => h1:fresh",
  "p[style-name='Rubrik'] => h1:fresh",
  "p[style-name='Heading 1'] => h2:fresh",
  "p[style-name='Rubrik 1'] => h2:fresh",
  "p[style-name='Heading 2'] => h3:fresh",
  "p[style-name='Rubrik 2'] => h3:fresh",
  "p[style-name='Heading 3'] => h4:fresh",
  "p[style-name='Rubrik 3'] => h4:fresh",
  // Färgkoden (src/lib/fargkod.ts): teckenformaten Positivt och Negativt som Ladda ner som Word lägger in.
  "r[style-name='Positivt'] => span.fk-pos",
  "r[style-name='Negativt'] => span.fk-neg",
];

export type Inlasning = { text: string; nyaBilder: number; kandaBilder: number; varningar: string[] };

const SAJTENS = /^\/bilder\/[A-Za-z0-9_./-]+\.(png|jpe?g|gif|webp)$/i;

/** Markdown ur mammoths HTML. */
function markdown(html: string, altFor: (src: string) => string): string {
  const dok = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  // Fotnoterna: mammoth ger <sup><a href="#footnote-N" id="footnote-ref-N">[N]</a></sup> och listan <ol><li id="footnote-N">.
  const notNr = new Map<string, number>();
  let n = 0;
  const notlista = [...dok.querySelectorAll<HTMLLIElement>('li[id^="footnote-"]')];
  for (const li of notlista) notNr.set(li.id, ++n);
  // Word delar en färgad mening i flera körningar (fetstil, en fotnot, stavningskontrollen): slå ihop intilliggande spann
  // med samma färg, också när bara mellanslag skiljer dem, så att det blir en markering.
  for (const span of [...dok.querySelectorAll<HTMLElement>('span.fk-pos, span.fk-neg')]) {
    if (!span.isConnected) continue;
    const klass = span.className;
    for (;;) {
      let nasta = span.nextSibling;
      const mellan: Node[] = [];
      while (nasta && nasta.nodeType === Node.TEXT_NODE && !(nasta.textContent ?? '').trim()) {
        mellan.push(nasta);
        nasta = nasta.nextSibling;
      }
      if (!(nasta instanceof HTMLElement && nasta.matches(`span.${klass}`))) break;
      for (const m of mellan) span.appendChild(m);
      while (nasta.firstChild) span.appendChild(nasta.firstChild);
      nasta.remove();
    }
  }
  const inline = (nod: Node): string => {
    if (nod.nodeType === Node.TEXT_NODE) return (nod.textContent ?? '').replace(/\s+/g, ' ');
    if (!(nod instanceof HTMLElement)) return '';
    if (nod.matches('sup') && nod.querySelector('a[href^="#footnote-"]')) {
      const id = nod.querySelector('a')!.getAttribute('href')!.slice(1);
      return notNr.has(id) ? `[^${notNr.get(id)}]` : '';
    }
    if (nod.matches('a[href^="#footnote-ref-"]')) return '';
    if (nod.matches('br')) return '  \n';
    if (nod.matches('img')) {
      const src = nod.getAttribute('src') ?? '';
      return src ? `![${altFor(src)}](${src})` : '';
    }
    const inne = [...nod.childNodes].map(inline).join('');
    if (!inne.trim()) return inne;
    const kant = (t: string, m: string) => {
      const a = t.match(/^\s*/)![0];
      const b = t.match(/\s*$/)![0];
      return `${a}${m}${t.trim()}${m}${b}`;
    };
    if (nod.matches('strong, b')) return kant(inne, '**');
    if (nod.matches('em, i')) return kant(inne, '*');
    if (nod.matches('span.fk-pos, span.fk-neg')) {
      const m = nod.matches('.fk-pos') ? '+' : '-';
      const a = inne.match(/^\s*/)![0];
      const b = inne.match(/\s*$/)![0];
      return `${a}{${m} ${inne.trim()} ${m}}${b}`;
    }
    return inne;
  };
  const ut: string[] = [];
  const tabell = (t: HTMLTableElement) => {
    const rader = [...t.querySelectorAll('tr')].map((tr) => [...tr.querySelectorAll('th, td')].map((c) => inline(c).replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim()));
    if (!rader.length) return;
    const bredd = Math.max(...rader.map((r) => r.length));
    const fyll = (r: string[]) => [...r, ...Array(bredd - r.length).fill('')];
    // Rubrikraden: Word-filens fetstil i rubrikcellerna behövs inte – sajten sätter den.
    const [huvudMedFet, ...resten] = rader;
    const huvud = huvudMedFet.map((c) => c.replace(/^\*\*(.*)\*\*$/, '$1'));
    ut.push(`| ${fyll(huvud).join(' | ')} |`, `| ${Array(bredd).fill('---').join(' | ')} |`, ...resten.map((r) => `| ${fyll(r).join(' | ')} |`));
    ut.push('');
  };
  const barn = [...dok.body.children];
  for (let i = 0; i < barn.length; i++) {
    const c = barn[i];
    if (c.matches('ol') && c.querySelector('li[id^="footnote-"]')) continue;
    const h = /^H([1-6])$/.exec(c.tagName);
    if (h) {
      const t = inline(c).trim().replace(/^\*\*(.*)\*\*$/, '$1');
      if (t) ut.push(`${'#'.repeat(Number(h[1]))} ${t}`, '');
      continue;
    }
    if (c.matches('table')) {
      tabell(c as HTMLTableElement);
      continue;
    }
    if (c.matches('ul, ol')) {
      let k = 0;
      for (const li of c.querySelectorAll(':scope > li')) ut.push(`${c.matches('ol') ? `${++k}.` : '-'} ${inline(li).trim()}`);
      ut.push('');
      continue;
    }
    if (c.matches('p')) {
      let t = inline(c).trim();
      if (!t) continue;
      // Raden överst som nedladdningen lade dit (bolaget · min analys · dagen) följer inte med tillbaka.
      if (ut.length === 0 && /·\s*min analys\s*·/i.test(c.textContent ?? '')) continue;
      // Numrerade stycken som Word gjort till "1. …" står kvar som lista.
      // En bild följd av sin bildtext (kursiv) blir ett stycke, som på sajten.
      if (/^!\[[^\]]*\]\([^)]+\)$/.test(t)) {
        const nasta = barn[i + 1];
        const nt = nasta && nasta.matches('p') ? inline(nasta).trim() : '';
        if (nt && /^\*[^*].*\*$/.test(nt)) {
          t = `${t}\n${nt}`;
          i++;
        }
      }
      ut.push(t, '');
    }
  }
  // Fotnoterna sist, med sina nummer.
  for (const li of notlista) {
    const kopia = li.cloneNode(true) as HTMLElement;
    kopia.querySelectorAll('a[href^="#footnote-ref-"]').forEach((a) => a.remove());
    const t = [...kopia.childNodes].map(inline).join('').replace(/\s+/g, ' ').replace(/↑/g, '').trim();
    ut.push(`[^${notNr.get(li.id)}]: ${t}`);
  }
  // Numrerade stycken i följd (Word-filen har dem som stycken med "1. ") blir en lista utan tomrader.
  return ut.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^(\d+\. .*)\n\n(?=\d+\. )/gm, '$1\n').replace(/^(\d+\. .*)\n\n(?=\d+\. )/gm, '$1\n').trim() + '\n';
}

/** Läser Word-filen. altFor ger bildtexten (alt) för en bild som kom från sajten; laddaUpp sparar en ny bild och ger
 *  dess adress, eller kastar ett fel. */
export async function wordTillMarkdown(fil: File, { altFor, laddaUpp }: { altFor: (src: string) => string; laddaUpp: (base64: string) => Promise<string> }): Promise<Inlasning> {
  const varningar: string[] = [];
  let nya = 0;
  let kanda = 0;
  const arrayBuffer = await fil.arrayBuffer();
  const r = await mammoth.convertToHtml(
    { arrayBuffer },
    {
      styleMap: STILAR,
      convertImage: mammoth.images.imgElement(async (bild: { altText?: string; contentType: string; read: (enc: string) => Promise<string> }) => {
        const alt = (bild.altText ?? '').trim();
        if (SAJTENS.test(alt)) {
          kanda++;
          return { src: alt };
        }
        if (!/^image\/(png|jpe?g|gif|webp)$/i.test(bild.contentType)) {
          varningar.push(`En bild i formatet ${bild.contentType} kunde inte tas med – spara den som PNG eller JPEG i Word.`);
          return { src: '' };
        }
        try {
          const src = await laddaUpp(await bild.read('base64'));
          nya++;
          return { src };
        } catch (e) {
          varningar.push(`En ny bild kunde inte sparas: ${(e as Error).message}`);
          return { src: '' };
        }
      }),
    },
  );
  for (const m of r.messages) if (m.type === 'warning' && !/Unrecognised paragraph style|Unrecognised run style/.test(m.message)) varningar.push(m.message);
  return { text: markdown(r.value, altFor), nyaBilder: nya, kandaBilder: kanda, varningar };
}
