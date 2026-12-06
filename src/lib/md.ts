// Liten och säker Markdown för korta fält i YAML: *kursiv*, **fet**, [länk](url), ==innehav==,
// <g>grönt</g> och <r>rött</r> – och punkterna i Tes-banken. Allt annat escapas.
//
// Punkterna skrivs ut, inte som ID: där texten säger "VSURE-1" visar sajten punktens namn ("Anskaffningskostnaden"),
// och ett tryck på namnet visar bolaget, läget och tröskeln (Base.astro). Det gäller också uppräkningar och spann som
// "VSURE-1, -2 och -3", "HOFI-1/-2" och "LOGI-1–7". En punkt som inte finns i banken än (en ny punkt i ett förslag)
// blir "ny punkt". Texterna i repot har kvar sina ID:n – det är bara visningen som skriver ut dem.
const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Det sajten vet om en punkt i Tes-banken, för att skriva ut den i stället för ID:t. */
export type PunktInfo = {
  /** Tesens id (filnamnet i tesbank/teser/). */
  tes: string;
  /** Bolaget som tesen gäller. */
  bolag: string;
  /** Punktens namn – det som visas i stället för ID:t. */
  namn: string;
  /** Status i ord: öppen, nära, utlöst … */
  status: string;
  /** Tröskeln: mitt citat, annars läget i korthet. */
  troskel: string;
  /** Tröskeln är mina egna ord (citatet). */
  egen: boolean;
};

/** prefix (t.ex. "LOGI") → tes-id (t.ex. "logistea"); `finns` är punkt-ID:n i banken och `info` det som visas för dem. */
export type PunktKarta = Map<string, string> & { finns?: Set<string>; info?: Map<string, PunktInfo> };

/** Fler punkter i ett spann än så här blir en rad om tesen i stället för en rad namn. */
const MAX_I_SPANN = 4;

function kapa(s: string, max: number): string {
  return s.length <= max ? s : s.slice(0, max).replace(/\s+\S*$/, '') + ' …';
}

/** En punkt som länk med namnet – tröskeln i title (hovring) och i data-fälten (trycket visar dem). */
export function punktChip(id: string, karta: PunktKarta): string {
  const info = karta.info?.get(id);
  if (!info) {
    // Finns inte i banken: en ny punkt som ett förslag föreslår (prefixet är känt), annars ID:t som det står.
    return karta.has(id.replace(/-\d+$/, '')) ? `<span class="punkt-ref punkt-ref--ny" title="Föreslagen punkt – den får sitt namn när förslaget förs in i tesen" data-ny="1">ny punkt</span>` : esc(id);
  }
  const title = `${info.bolag} – ${info.namn}${info.troskel ? `: ${info.troskel}` : ''}`;
  return (
    `<a class="punkt-ref" href="/tesbank/${info.tes}/#${id.toLowerCase()}" title="${esc(kapa(title, 300))}" data-bolag="${esc(info.bolag)}"` +
    ` data-namn="${esc(info.namn)}" data-status="${esc(info.status)}"${info.troskel ? ` data-troskel="${esc(info.troskel)}"` : ''}${info.egen ? ' data-egen="1"' : ''}>${esc(info.namn)}</a>`
  );
}

/** Många punkter i ett spann ("LOGI-1–14"): en länk till tesen med antalet, namnen i title och i listan. */
function punktGrupp(ids: string[], karta: PunktKarta): string {
  const info = ids.map((id) => karta.info!.get(id)!);
  const namn = info.map((i) => i.namn);
  return `<a class="punkt-ref" href="/tesbank/${info[0].tes}/" title="${esc(kapa(namn.join(', '), 300))}" data-bolag="${esc(info[0].bolag)}" data-lista="${esc(namn.join('\n'))}">${ids.length} punkter i tesen för ${esc(info[0].bolag)}</a>`;
}

type Del = { sep: string; ids: string[]; spann: boolean; text: string };

/** Uttrycken för en följd av punkter: "VSURE-1", "VSURE-1, -2 och -3", "HOFI-1/-2", "LOGI-1–7 och LOGI-12" …
 *  En fortsättning ("-2") är aldrig ett decimaltal ("-2,5"). Byggs en gång per karta. */
const uttryckCache = new WeakMap<PunktKarta, { foljd: RegExp; del: RegExp }>();
function uttryck(karta: PunktKarta) {
  const fanns = uttryckCache.get(karta);
  if (fanns) return fanns;
  const prefix = [...karta.keys()].map(escRe).join('|');
  const sep = `(?:,[ \\u00a0]*|[ \\u00a0]+(?:och|eller|samt)[ \\u00a0]+|[ \\u00a0]*/[ \\u00a0]*)`;
  const del = `(?:(?:${prefix})-\\d+|-\\d+(?![,.]\\d))(?:–(?:(?:${prefix})-)?\\d+)?`;
  const forsta = `(?:${prefix})-\\d+(?:–(?:(?:${prefix})-)?\\d+)?`;
  const ut = {
    foljd: new RegExp(`(?<![\\w/#-])${forsta}(?:${sep}${del})*(?![\\w])`, 'g'),
    del: new RegExp(`(${sep})?(?:(${prefix})-(\\d+)|-(\\d+))(?:–(?:(?:${prefix})-)?(\\d+))?`, 'y'),
  };
  uttryckCache.set(karta, ut);
  return ut;
}

/** Delar en följd i punkter: varje del med sitt skiljetecken, ID:na (ett spann blir alla ID:n i det) och texten. */
function delar(foljd: string, re: RegExp): Del[] {
  const ut: Del[] = [];
  let pos = 0;
  let prefix = '';
  while (pos < foljd.length) {
    re.lastIndex = pos;
    const m = re.exec(foljd);
    if (!m || !m[0]) break;
    const [hela, sep = '', p, nr, fortsatt, slut] = m;
    if (p) prefix = p;
    const fran = Number(p ? nr : fortsatt);
    const ids: string[] = [];
    if (slut !== undefined) for (let i = fran; i <= Number(slut) && i - fran < 60; i++) ids.push(`${prefix}-${i}`);
    else ids.push(`${prefix}-${fran}`);
    ut.push({ sep, ids, spann: slut !== undefined, text: hela.slice(sep.length) });
    pos += hela.length;
  }
  return ut;
}

const skiljetecken = (sep: string) => (!sep ? '' : sep.includes('/') ? ' / ' : sep.includes(',') ? ', ' : ` ${sep.trim()} `);

/** Skriver ut punkterna i en text (redan escapad HTML eller ren text). html=false ger namnen som ren text (kalendern). */
export function skrivUtPunkter(text: string, karta: PunktKarta, html = true): string {
  if (!karta.size) return text;
  const { foljd, del } = uttryck(karta);
  return text.replace(foljd, (hel) =>
    delar(hel, del)
      .map((d) => {
        // I ett spann räknas bara punkterna som finns; finns ingen står texten kvar.
        const ids = d.spann ? d.ids.filter((id) => karta.info?.has(id)) : d.ids;
        if (!ids.length) return skiljetecken(d.sep) + d.text;
        const namn = (id: string) => karta.info?.get(id)?.namn ?? (karta.has(id.replace(/-\d+$/, '')) ? 'ny punkt' : id);
        if (!html) return skiljetecken(d.sep) + (d.spann && ids.length > MAX_I_SPANN ? `${ids.length} punkter i tesen för ${karta.info!.get(ids[0])!.bolag}` : ids.map(namn).join(', '));
        return skiljetecken(d.sep) + (d.spann && ids.length > MAX_I_SPANN ? punktGrupp(ids, karta) : ids.map((id) => punktChip(id, karta)).join(', '));
      })
      .join(''),
  );
}

/** Punkterna som en text nämner – de som finns i banken, i ordning och utan dubbletter. */
export function punkterI(text: string, karta: PunktKarta): string[] {
  if (!karta.size) return [];
  const { foljd, del } = uttryck(karta);
  const ut: string[] = [];
  for (const m of text.matchAll(foljd)) for (const d of delar(m[0], del)) for (const id of d.ids) if (karta.info?.has(id) && !ut.includes(id)) ut.push(id);
  return ut;
}

export function inlineMd(text: string, karta?: PunktKarta): string {
  let h = esc(text);
  h = h.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (_, t, u) => `<a href="${u}">${t}</a>`);
  h = h.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  h = h.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, '$1<em>$2</em>');
  h = h.replace(/==([^=]+?)==/g, '<mark class="innehav">$1</mark>');
  h = h.replace(/&lt;g&gt;(.*?)&lt;\/g&gt;/g, '<span class="pos">$1</span>');
  h = h.replace(/&lt;r&gt;(.*?)&lt;\/r&gt;/g, '<span class="neg">$1</span>');
  if (karta && karta.size) {
    // Bara utanför befintliga <a>-taggar.
    h = h
      .split(/(<a [^>]*>.*?<\/a>)/g)
      .map((del) => (del.startsWith('<a ') ? del : skrivUtPunkter(del, karta)))
      .join('');
  }
  return h;
}

/** Skript, stilar, formulärfält och rubriken i fliken är rå text i HTML – de tas som hela block och rörs inte
 *  (där kan ingen länk stå, och koden i dem är inga taggar). */
const RA_BLOCK = /<(script|style|textarea|title)\b(?:[^>"']|"[^"]*"|'[^']*')*>[\s\S]*?<\/\1\s*>/gi;
/** Element vars text inte heller skrivs om: länkar (punkterna är redan länkar), kod, alternativ i listor och grafer. */
const ORORD = ['a', 'code', 'pre', 'option', 'svg'];
const ORORD_START = new RegExp(`^<(${ORORD.join('|')})[\\s>/]`, 'i');
const ORORD_SLUT = new RegExp(`^</(${ORORD.join('|')})\\s*>`, 'i');
// En tagg, också när ett attribut innehåller ">" inom citattecken; och kommentarer.
const TAGG = /(<!--[\s\S]*?-->|<(?:[^>"']|"[^"]*"|'[^']*')*>)/g;

/** Nyckelpeerna: briefer och brev sätter ◆ före namnet (prompterna). På sidan blir romben en liten markör i mässing i
 *  stället för en tung svart romb mitt i texten – samma ord, bara tecknet ritas om. Arkivets HTML-briefer
 *  (`data-arkiv` i BriefVy.astro) behåller sina egna stilar och rörs inte – där står romben redan i en egen span. */
const PEER = /◆︎?[  ]?/g;
const PEER_ORORD = ['code', 'pre', 'option', 'svg'];
const PEER_START = new RegExp(`^<(${PEER_ORORD.join('|')})[\\s>/]`, 'i');
const PEER_SLUT = new RegExp(`^</(${PEER_ORORD.join('|')})\\s*>`, 'i');
const ARKIV_START = /^<div\b(?:[^>"']|"[^"]*"|'[^']*')*\sdata-arkiv[\s=>]/i;
const DIV_START = /^<div[\s>]/i;
const DIV_SLUT = /^<\/div\s*>/i;
export function markeraPeers(html: string): string {
  if (!html.includes('◆')) return html;
  let orord = 0;
  // Djupet i arkivets div: 0 utanför, 1 i själva arkivdiven, mer i dess egna divar.
  let arkiv = 0;
  const taggar = (del: string) =>
    del
      .split(TAGG)
      .map((x) => {
        if (x.startsWith('<')) {
          if (x.startsWith('<!--')) return x;
          if (arkiv) {
            if (DIV_START.test(x) && !x.endsWith('/>')) arkiv++;
            else if (DIV_SLUT.test(x)) arkiv--;
          } else if (ARKIV_START.test(x)) arkiv = 1;
          if (PEER_START.test(x) && !x.endsWith('/>')) orord++;
          else if (PEER_SLUT.test(x)) orord = Math.max(0, orord - 1);
          return x;
        }
        return orord || arkiv || !x.includes('◆') ? x : x.replace(PEER, '<span class="peer-marke" title="Nyckelpeer">◆</span>');
      })
      .join('');
  let ut = '';
  let pos = 0;
  for (const m of html.matchAll(RA_BLOCK)) {
    ut += taggar(html.slice(pos, m.index)) + m[0];
    pos = m.index! + m[0].length;
  }
  return ut + taggar(html.slice(pos));
}

/** Skriver ut punkterna i färdig HTML (briefer, teser, Tes-bankens översikt, hela sidor) – bara i text, aldrig i
 *  taggar, attribut, råa block eller elementen ovan. */
export function lankaPunkterHtml(html: string, karta: PunktKarta): string {
  if (!karta.size) return html;
  let orord = 0;
  const taggar = (del: string) =>
    del
      .split(TAGG)
      .map((x) => {
        if (x.startsWith('<')) {
          if (x.startsWith('<!--')) return x;
          if (ORORD_START.test(x) && !x.endsWith('/>')) orord++;
          else if (ORORD_SLUT.test(x)) orord = Math.max(0, orord - 1);
          return x;
        }
        return orord ? x : skrivUtPunkter(x, karta);
      })
      .join('');
  let ut = '';
  let pos = 0;
  for (const m of html.matchAll(RA_BLOCK)) {
    ut += taggar(html.slice(pos, m.index)) + m[0];
    pos = m.index! + m[0].length;
  }
  return ut + taggar(html.slice(pos));
}

/** Gör innehavens gulmarkerade namn (<mark class="innehav">) i rubrikerna till länkar till bolagssidan – innehavens
 *  block i briefer och brev börjar med en rubrik med bolagets namn. Bara i rubrikerna: i löptexten och i listorna
 *  markerar jag text (src/lib/markera.ts), och ett namn som är en länk går inte att börja en markering på och öppnar
 *  bolagssidan i stället för kommentarrutan. Hittaren (src/lib/bolagsbild.ts, bolagHittare) ger bolagets id eller null;
 *  ett namn som inte går att knyta till ett bolag lämnas som det är. */
export function lankaBolagHtml(html: string, hitta: (text: string) => string | null): string {
  if (!html.includes('<mark class="innehav">')) return html;
  return html.replace(/<(h[1-6])\b([^>]*)>([\s\S]*?)<\/\1>/g, (hel, tagg: string, attr: string, inne: string) => {
    if (!inne.includes('<mark class="innehav">') || inne.includes('<a ')) return hel;
    const ny = inne.replace(/<mark class="innehav">([^<]+)<\/mark>/g, (m, namn: string) => {
      const id = hitta(namn);
      return id ? `<a class="bolag-lank" href="/bolag/${id}/">${m}</a>` : m;
    });
    return `<${tagg}${attr}>${ny}</${tagg}>`;
  });
}
