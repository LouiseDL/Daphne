// Färgkoden i analyserna i Analysdatabanken: det som talar
// starkt för caset skrivs {+ så här +} och visas i grönt, det som talar starkt emot {- så här -} och visas i rött – så
// att en analys går att snabbläsa när jag kommer tillbaka till den. Markörerna står i Markdown-texten (utkastet och mina
// versioner) och blir <span class="fk-pos"> och <span class="fk-neg"> i den färdiga HTML:en; en markering går aldrig över
// ett stycke, en listpunkt, en rubrik eller en tabellcell. Inga beroenden – filen läses också i webbläsaren.
const INOM = '((?:(?!</?(?:p|li|h[1-6]|td|th|ul|ol|table|tr|blockquote)\\b)[\\s\\S])*?)';
const POS = new RegExp(`\\{\\+\\s?${INOM}\\s?\\+\\}`, 'g');
const NEG = new RegExp(`\\{-\\s?${INOM}\\s?-\\}`, 'g');

/** HTML med markörerna som färgade spann. */
export function fargkoda(html: string): string {
  if (!html.includes('{+') && !html.includes('{-')) return html;
  return html.replace(POS, '<span class="fk-pos">$1</span>').replace(NEG, '<span class="fk-neg">$1</span>');
}

/** Markörerna i Markdown: antalet gröna och röda, och om något inte är stängt. */
export function rakna(md: string): { pos: number; neg: number; trasig: boolean } {
  const pos = (md.match(/\{\+/g) ?? []).length;
  const neg = (md.match(/\{-/g) ?? []).length;
  const trasig = pos !== (md.match(/\+\}/g) ?? []).length || neg !== (md.match(/-\}/g) ?? []).length;
  return { pos, neg, trasig };
}

/** Texten utan markörerna – till korpusen och granskningens underlag. */
export const utanMarkorer = (s: string) => s.replace(/\{\+\s?|\s?\+\}|\{-\s?|\s?-\}/g, '');
