// Anteckningarnas text som HTML – samma regel vid bygget (sidorna) och i webbläsaren (en anteckning som just sparats och
// redigeraren, src/lib/anteckna.ts och src/lib/redigerare.ts), så att en anteckning ser likadan ut före och efter
// bygget. Ingen DOM här.
//
// Markdown som jag skriver den i en anteckning – som i OneNote är en radbrytning en radbrytning, och en tom rad ett nytt
// stycke: # ## ### rubriker (under anteckningens egen rubrik), - och 1. listor (indrag ger en lista i listan), - [ ] och
// - [x] att göra, > citat, --- en linje, **fet**, *kursiv*, ~~genomstruken~~, `kod`, [länkar](https://…), adresser som
// blir länkar, bilder (![…](/bilder/dagbok/…), inklistrade – {480px} efter bilden är bredden) och tabeller – med | mellan cellerna, eller celler
// inklistrade ur Excel (tabbar). Formateringen från verktygsraden (sedan 17 november 2026) skrivs [texten]{röd
// gul-markering}: textfärg (röd, grön, blå), markering (gul-, grön- eller röd-markering), understruken, typsnitt
// (calibri, palatino, georgia, arial, courier) och fet, kursiv och genomstruken när de inte går att skriva med stjärnor.
// Ett tecken med \ framför står som det är (\* är en stjärna). Ingen HTML: allt annat visas som text.
//
// anteckningHtml(md, { redigera: true }) ger samma text för redigeraren: en rad per stycke, en tom rad som ett tomt
// stycke och listorna som redigeraren vill ha dem – så att texten blir densamma när den sparas igen.

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ESC[c]);

/** Orden i formateringen [text]{…}: ordet i texten → nyckeln i klassen (an-f-rod, an-m-gul, an-t-palatino). */
export const TEXTFARGER: Record<string, string> = { röd: 'rod', grön: 'gron', blå: 'bla' };
export const MARKERINGAR: Record<string, string> = { 'gul-markering': 'gul', 'grön-markering': 'gron', 'röd-markering': 'rod' };
export const TYPSNITT: Record<string, string> = { calibri: 'calibri', palatino: 'palatino', georgia: 'georgia', arial: 'arial', courier: 'courier' };
export const BETONINGAR: Record<string, string> = { fet: 'strong', kursiv: 'em', understruken: 'u', genomstruken: 'del' };
const KANDA = new Set([...Object.keys(TEXTFARGER), ...Object.keys(MARKERINGAR), ...Object.keys(TYPSNITT), ...Object.keys(BETONINGAR)]);
/** Tecknen som kan stå med \ framför. */
const ESCAPE = /\\([\\`*_{}[\]()#+\-.!~|>=])/g;
const SPANN = /\[([^[\]\n]*)\]\{([^{}\n]+)\}/g;

const spannOrd = (attr: string) => attr.trim().toLowerCase().split(/[\s,]+/).filter(Boolean);
/** Formateringen är giltig: bara ord sajten känner – annars står [texten]{…} som text. */
const giltig = (attr: string) => {
  const ord = spannOrd(attr);
  return ord.length > 0 && ord.every((o) => KANDA.has(o));
};
/** Formateringen runt texten. */
function spannHtml(attr: string, inre: string): string {
  const ord = spannOrd(attr);
  let h = inre;
  for (const o of ord) if (BETONINGAR[o]) h = `<${BETONINGAR[o]}>${h}</${BETONINGAR[o]}>`;
  const t = ord.find((o) => TYPSNITT[o]);
  if (t) h = `<span class="an-t-${TYPSNITT[t]}">${h}</span>`;
  const f = ord.find((o) => TEXTFARGER[o]);
  if (f) h = `<span class="an-f-${TEXTFARGER[f]}">${h}</span>`;
  const m = ord.find((o) => MARKERINGAR[o]);
  if (m) h = `<mark class="an-m-${MARKERINGAR[m]}">${h}</mark>`;
  return h;
}

/** Det som står på en rad: länkar, bilder, kod, formatering och betoning. Texten escapas först; taggarna sätts in
 *  efteråt. För redigeraren (redigera) blir en bild bara bilden, utan länken runt. */
export function radHtml(rad: string, redigera = false): string {
  const spar: string[] = [];
  const lagg = (html: string) => `\u0000${spar.push(html) - 1}\u0000`;
  let s = rad.replace(/[\u0000\u0001]/g, '');
  // Kod först – inget inuti tolkas.
  s = s.replace(/`([^`\n]+)`/g, (_, k) => lagg(`<code>${esc(k)}</code>`));
  // Ett tecken med \ framför står som det är.
  s = s.replace(ESCAPE, (_, c) => lagg(esc(c)));
  // Bilder: bara dagbokens egna (/bilder/…) och https-adresser – med bredden när jag ändrat storleken ({480px}).
  s = s.replace(/!\[([^\]\n]*)\]\((\/bilder\/[^)\s]+|https:\/\/[^)\s]+)\)(?:\{(\d{2,4})px\})?/g, (_, alt, src, w) => {
    const bredd = w && Number(w) >= 40 ? ` width="${Number(w)}"` : '';
    return lagg(
      redigera
        ? `<img src="${esc(src)}" alt="${esc(alt)}"${bredd} />`
        : `<a class="an-bild" href="${esc(src)}" target="_blank" rel="noopener"><img src="${esc(src)}" alt="${esc(alt)}"${bredd} loading="lazy" /></a>`,
    );
  });
  // Länkarna, de lösa adresserna och betoningen – också inuti en formatering.
  const inre = (t: string): string => {
    t = t.replace(/\[([^\]\n]+)\]\(((?:https?:\/\/|\/)[^)\s]*)\)/g, (_, txt, href) => {
      const extern = /^https?:/.test(href);
      return lagg(`<a href="${esc(href)}"${extern ? ' target="_blank" rel="noopener"' : ''}>${inre(txt)}</a>`);
    });
    // Lösa adresser blir länkar (utan skiljetecknet efter).
    t = t.replace(/(^|[\s(])(https?:\/\/[^\s<>"\u0000]+?)([.,;:!?)]*)(?=\s|$|\u0000)/g, (_, fore, url, efter) => `${fore}${lagg(`<a href="${esc(url)}" target="_blank" rel="noopener">${esc(url)}</a>`)}${efter}`);
    return esc(t)
      .replace(/\*\*(?=\S)([^*\n]*?\S)\*\*/g, '<strong>$1</strong>')
      .replace(/__(?=\S)([^_\n]*?\S)__/g, '<strong>$1</strong>')
      .replace(/(^|[^*\w])\*(?=\S)([^*\n]*?\S)\*(?!\*)/g, '$1<em>$2</em>')
      .replace(/(^|[^_\w])_(?=\S)([^_\n]*?\S)_(?![_\w])/g, '$1<em>$2</em>')
      .replace(/~~(?=\S)([^~\n]*?\S)~~/g, '<del>$1</del>');
  };
  // Formateringen [text]{röd …} – den innersta först, så att en formatering kan stå i en annan.
  for (let varv = 0; varv < 8; varv++) {
    let andrat = false;
    s = s.replace(SPANN, (hela, txt: string, attr: string) => {
      if (!giltig(attr)) return hela.replace('[', '\u0001');
      andrat = true;
      return lagg(spannHtml(attr, inre(txt)));
    });
    if (!andrat) break;
  }
  s = inre(s.replace(/\u0001/g, '['));
  for (let varv = 0; varv < 12 && s.includes('\u0000'); varv++) s = s.replace(/\u0000(\d+)\u0000/g, (_, n) => spar[Number(n)] ?? '');
  return s;
}

/** En rad som ren text – utan formatering, länkadresser och bilder (för rubriken och utdragen). */
export function renRad(rad: string): string {
  // Tecknen med \ framför ställs undan först, så att de står kvar som de är.
  const behall: string[] = [];
  let s = rad.replace(/[\u0002\u0003]/g, '').replace(/!\[[^\]]*\]\([^)]*\)(\{\d{2,4}px\})?/g, ' ').replace(ESCAPE, (_, c: string) => `\u0002${behall.push(c) - 1}\u0003`);
  for (let varv = 0; varv < 8; varv++) {
    const fore = s;
    s = s.replace(SPANN, (hela, txt: string, attr: string) => (giltig(attr) ? txt : hela));
    if (s === fore) break;
  }
  return s
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`]+|~~/g, '')
    .replace(/\u0002(\d+)\u0003/g, (_, n) => behall[Number(n)] ?? '');
}

/** Hela texten som ren text: formateringen, radernas listtecken och bilderna borta, tomma rader kvar. */
export function renText(md: string): string {
  return (md ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((r) => renRad(r.replace(/^\s*(#+|[-*+]|\d+[.)]|>)\s+/, '').replace(/^\s*\[( |x|X)\](?:\s+|$)/, '')))
    .join('\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Rubriken när jag inte skrivit någon: första raden med text, utan formatering – högst 120 tecken. Samma regel som
 *  Workern (worker/inlagg.js), som också tar bort formateringen när den sätter rubriken. */
export function rubrikUr(md: string): string {
  const forsta =
    (md ?? '')
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map((r) => renRad(r.replace(/!\[[^\]]*\]\([^)]*\)(\{\d{2,4}px\})?/g, '').replace(/^\s*(#+|[-*]|\d+\.)\s+/, '')).trim())
      .find(Boolean) || '';
  return forsta.length > 120 ? `${forsta.slice(0, 119).trimEnd()}…` : forsta;
}

type ListRad = { niva: number; ordnad: boolean; text: string };
const LISTA = /^(\s*)([-*+]|\d{1,3}[.)])\s+(.*)$/;
// En tom ruta står utan text efter klammern (mallen i veckoplaneringen, src/lib/veckoplanering.ts).
const BOX = /^\[( |x|X)\](?:\s+|$)(.*)$/s;
const indrag = (s: string) => s.replace(/\t/g, '    ').length;
const raderHtml = (t: string, redigera: boolean) =>
  t
    .split('\n')
    .map((x) => radHtml(x, redigera))
    .join('<br />');

function listaHtml(rader: ListRad[]): string {
  let html = '';
  const stack: { niva: number; ordnad: boolean }[] = [];
  const stang = () => {
    const t = stack.pop()!;
    html += `</li></${t.ordnad ? 'ol' : 'ul'}>`;
  };
  for (const r of rader) {
    while (stack.length && stack[stack.length - 1].niva > r.niva) stang();
    const topp = stack[stack.length - 1];
    if (topp && topp.niva === r.niva && topp.ordnad !== r.ordnad) stang();
    const t = stack[stack.length - 1];
    if (!t || t.niva < r.niva) {
      html += `<${r.ordnad ? 'ol' : 'ul'}><li>`;
      stack.push({ niva: r.niva, ordnad: r.ordnad });
    } else html += '</li><li>';
    // Att göra: - [ ] och - [x].
    const box = r.text.match(BOX);
    html += box ? `<span class="an-box" aria-hidden="true">${box[1] === ' ' ? '☐' : '☑'}</span> ${raderHtml(box[2], false)}` : raderHtml(r.text, false);
  }
  while (stack.length) stang();
  return html;
}

/** Listorna för redigeraren: punkterna som ett träd, och vanliga punkter, numrerade och att göra som var sin lista. */
function listaRedigeraHtml(rader: ListRad[]): string {
  type Punkt = { typ: 'ul' | 'ol' | 'task'; klar: boolean; text: string; barn: Punkt[] };
  const rot: Punkt[] = [];
  const stack: { niva: number; barn: Punkt[] }[] = [{ niva: -1, barn: rot }];
  for (const r of rader) {
    while (stack.length > 1 && stack[stack.length - 1].niva >= r.niva) stack.pop();
    const box = r.ordnad ? null : r.text.match(BOX);
    const p: Punkt = { typ: box ? 'task' : r.ordnad ? 'ol' : 'ul', klar: Boolean(box && box[1] !== ' '), text: box ? box[2] : r.text, barn: [] };
    stack[stack.length - 1].barn.push(p);
    stack.push({ niva: r.niva, barn: p.barn });
  }
  const lista = (punkter: Punkt[]): string => {
    let html = '';
    for (let i = 0; i < punkter.length; ) {
      const typ = punkter[i].typ;
      let j = i;
      while (j < punkter.length && punkter[j].typ === typ) j++;
      const li = (p: Punkt) =>
        `<li${typ === 'task' ? ` data-type="taskItem" data-checked="${p.klar}"` : ''}><p>${raderHtml(p.text, true)}</p>${lista(p.barn)}</li>`;
      const grupp = punkter.slice(i, j).map(li).join('');
      html += typ === 'task' ? `<ul data-type="taskList">${grupp}</ul>` : `<${typ}>${grupp}</${typ}>`;
      i = j;
    }
    return html;
  };
  return lista(rot);
}

function tabellHtml(rader: string[][], huvud: boolean, redigera: boolean): string {
  const bredd = Math.max(...rader.map((r) => r.length));
  const cell = (tag: string, c: string) => `<${tag}${/^[\s−+-]?[\d\s.,%]+[a-zA-Z%]{0,3}$/.test(c.trim()) && c.trim() ? ' class="tal"' : ''}>${radHtml(c.trim(), redigera)}</${tag}>`;
  const rad = (r: string[], tag: string) => `<tr>${Array.from({ length: bredd }, (_, i) => cell(tag, r[i] ?? '')).join('')}</tr>`;
  const [forsta, ...resten] = rader;
  const tabell = `<table>${huvud ? `<thead>${rad(forsta, 'th')}</thead><tbody>${resten.map((r) => rad(r, 'td')).join('')}</tbody>` : `<tbody>${rader.map((r) => rad(r, 'td')).join('')}</tbody>`}</table>`;
  return redigera ? tabell : `<div class="an-tabell">${tabell}</div>`;
}

/** Cellerna i en rad med |, där \| är ett streck i texten. */
function celler(r: string): string[] {
  return r
    .trim()
    .replace(/\\\|/g, '\u0003')
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => c.replace(/\u0003/g, '\\|'));
}

/** Hela texten som HTML – för redigeraren (redigera) en rad per stycke och en tom rad som ett tomt stycke. */
export function anteckningHtml(md: string, opt: { redigera?: boolean } = {}): string {
  const redigera = Boolean(opt.redigera);
  const rader = (md ?? '').replace(/\r\n?/g, '\n').split('\n');
  const ut: string[] = [];
  const tom = (r: string) => !r.trim();
  const pipeRad = (r: string) => /^\s*\|.*\|\s*$/.test(r);
  const pipeDelare = (r: string) => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(r);
  let tomma = 0;
  const block = (html: string) => {
    // De tomma raderna mellan två block blir tomma stycken i redigeraren.
    if (redigera && ut.length) for (let k = 0; k < tomma; k++) ut.push('<p></p>');
    tomma = 0;
    ut.push(html);
  };
  let i = 0;
  while (i < rader.length) {
    const r = rader[i];
    if (tom(r)) {
      tomma++;
      i++;
      continue;
    }
    // Rubriker: # blir h2 (anteckningens titel är sidans rubrik), ## h3 och ### och fler h4 – i redigeraren h1–h3.
    const h = r.match(/^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (h) {
      const n = redigera ? Math.min(3, h[1].length) : Math.min(4, h[1].length + 1);
      block(`<h${n}>${radHtml(h[2], redigera)}</h${n}>`);
      i++;
      continue;
    }
    if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(r)) {
      block('<hr />');
      i++;
      continue;
    }
    // Tabell med | och en rad med --- under huvudet.
    if (pipeRad(r) && i + 1 < rader.length && pipeDelare(rader[i + 1])) {
      const t = [celler(r)];
      i += 2;
      while (i < rader.length && pipeRad(rader[i])) t.push(celler(rader[i++]));
      block(tabellHtml(t, true, redigera));
      continue;
    }
    // Celler inklistrade ur Excel: två eller fler rader med tabbar.
    if (r.includes('\t') && i + 1 < rader.length && rader[i + 1].includes('\t')) {
      const t: string[][] = [];
      while (i < rader.length && rader[i].includes('\t')) t.push(rader[i++].split('\t'));
      block(tabellHtml(t, t.length > 2, redigera));
      continue;
    }
    if (LISTA.test(r)) {
      const l: ListRad[] = [];
      while (i < rader.length) {
        const m = rader[i].match(LISTA);
        if (m) {
          l.push({ niva: Math.floor(indrag(m[1]) / 2), ordnad: /\d/.test(m[2]), text: m[3] });
          i++;
        } else if (!tom(rader[i]) && /^\s{2,}\S/.test(rader[i]) && l.length) {
          // En indragen rad utan listtecken hör till punkten ovanför.
          l[l.length - 1].text += `\n${rader[i].trim()}`;
          i++;
        } else break;
      }
      block(redigera ? listaRedigeraHtml(l) : listaHtml(l));
      continue;
    }
    if (/^\s{0,3}>/.test(r)) {
      const c: string[] = [];
      while (i < rader.length && /^\s{0,3}>/.test(rader[i])) c.push(rader[i++].replace(/^\s{0,3}>\s?/, ''));
      block(`<blockquote>${anteckningHtml(c.join('\n'), opt)}</blockquote>`);
      continue;
    }
    // Ett stycke: raderna fram till nästa tomma rad eller nästa slags block, med radbrytningarna kvar – i redigeraren
    // en rad per stycke.
    const st: string[] = [];
    while (
      i < rader.length &&
      !tom(rader[i]) &&
      !(st.length && (/^\s{0,3}#{1,6}\s/.test(rader[i]) || LISTA.test(rader[i]) || /^\s{0,3}>/.test(rader[i]) || (pipeRad(rader[i]) && i + 1 < rader.length && pipeDelare(rader[i + 1]))))
    )
      st.push(rader[i++]);
    if (redigera) {
      block(`<p>${radHtml(st[0].trim(), true)}</p>`);
      for (const x of st.slice(1)) ut.push(`<p>${radHtml(x.trim(), true)}</p>`);
    } else block(`<p>${st.map((x) => radHtml(x.trim())).join('<br />')}</p>`);
  }
  return ut.join('\n');
}

/** Texten utan första raden när den raden blev anteckningens rubrik (titeln är första raden när jag inte skrivit någon)
 *  – så att rubriken inte står två gånger. Bara en rubrikrad (#) eller en vanlig textrad, aldrig en punkt i en lista,
 *  och inte när titeln kortats (då står hela meningen kvar). */
export function utanRubrikrad(md: string, titel: string): string {
  const rader = (md ?? '').replace(/\r\n?/g, '\n').split('\n');
  const i = rader.findIndex((r) => r.trim());
  if (i < 0 || !titel || titel.endsWith('…')) return md;
  const r = rader[i];
  if (LISTA.test(r) || /^\s{0,3}>/.test(r) || r.includes('\t') || /^\s*\|/.test(r) || /^\s*!\[/.test(r)) return md;
  const ren = renRad(r.replace(/^\s{0,3}#{1,6}\s+/, '').replace(/\s+#+\s*$/, '')).trim();
  return ren === titel.trim() ? rader.slice(i + 1).join('\n').replace(/^\n+/, '') : md;
}
