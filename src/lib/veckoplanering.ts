// Veckoplaneringen i anteckningsboken (sedan 18 november 2026, Eric: "skriva min veckoplanering där så att jag byter
// från dagens struktur"): en sida per vecka i fliken Veckoplanering (src/lib/flikar.ts) – en anteckning som gäller
// veckan dagen står i (måndagen, när sidan skapas). Mål och att göra är rutor i texten (- [ ] och - [x], knappen Att
// göra i verktygsraden): rutorna under en rubrik med ordet mål är veckans mål, alla andra rutor att göra. Startsidan,
// kön Veckan och veckosidan läser planen härifrån (veckoplan() i src/lib/analyslista.ts); inlägg med typ veckoplan från
// förut gäller för sina veckor. Ingen DOM här – filen läses också i webbläsaren (src/lib/bok.ts).

export type Punkt = { text: string; klar: boolean };

const RUBRIK = /^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/;
const RUTA = /^\s*[-*+]\s+\[( |x|X)\]\s+(.*)$/;
const MAL = /(^|[^a-zåäö])mål/i;
const MAN = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];

/** Rutorna i en veckosida: målen (under en rubrik med ordet mål) och att göra (alla andra), i textens ordning. Texten
 *  på rutan är den som står i anteckningen (med formateringen) – samma text som en avbockning på startsidan pekar på. */
export function planUr(md: string): { mal: Punkt[]; gora: Punkt[] } {
  const mal: Punkt[] = [];
  const gora: Punkt[] = [];
  let iMal = false;
  for (const r of (md ?? '').replace(/\r\n?/g, '\n').split('\n')) {
    const h = r.match(RUBRIK);
    if (h) {
      iMal = MAL.test(h[1]);
      continue;
    }
    const u = r.match(RUTA);
    if (!u) continue;
    const text = u[2].trim();
    if (text) (iMal ? mal : gora).push({ text, klar: u[1] !== ' ' });
  }
  return { mal, gora };
}

/** Rutornas läge i en veckosida: klara och alla. */
export function rutor(md: string): { klara: number; alla: number } {
  const { mal, gora } = planUr(md);
  const alla = [...mal, ...gora];
  return { klara: alla.filter((p) => p.klar).length, alla: alla.length };
}

const utc = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`);
const isoDag = (d: Date) => d.toISOString().slice(0, 10);

/** ISO-veckan för en dag, "2026-V47". */
export function veckaAv(datum: string): string {
  const t = utc(datum);
  const dag = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dag);
  const ar = t.getUTCFullYear();
  const v = Math.ceil(((t.getTime() - Date.UTC(ar, 0, 1)) / 86400000 + 1) / 7);
  return `${ar}-V${String(v).padStart(2, '0')}`;
}

/** Måndagen i en ISO-vecka, ÅÅÅÅ-MM-DD. */
export function mandagAv(vecka: string): string {
  const m = vecka.match(/^(\d{4})-V(\d{1,2})$/);
  if (!m) return '';
  const ar = Number(m[1]);
  const jan4 = new Date(Date.UTC(ar, 0, 4));
  const forsta = new Date(jan4.getTime() - ((jan4.getUTCDay() || 7) - 1) * 86400000);
  return isoDag(new Date(forsta.getTime() + (Number(m[2]) - 1) * 7 * 86400000));
}

export const veckoNr = (vecka: string): number => Number(vecka.split('-V')[1]) || 0;

/** Veckans dagar i kort form: "23–29 nov", "30 nov–6 dec". */
export function veckoSpann(vecka: string): string {
  const man = mandagAv(vecka);
  if (!man) return '';
  const a = utc(man);
  const b = new Date(a.getTime() + 6 * 86400000);
  return a.getUTCMonth() === b.getUTCMonth()
    ? `${a.getUTCDate()}–${b.getUTCDate()} ${MAN[b.getUTCMonth()]}`
    : `${a.getUTCDate()} ${MAN[a.getUTCMonth()]}–${b.getUTCDate()} ${MAN[b.getUTCMonth()]}`;
}

/** Veckan efter. */
export function nastaVecka(vecka: string): string {
  const man = mandagAv(vecka);
  return man ? veckaAv(isoDag(new Date(utc(man).getTime() + 7 * 86400000))) : vecka;
}

/** En ny veckosida: rubriken, måndagen och mallen med mål och att göra. */
export function veckoMall(vecka: string): { titel: string; datum: string; text: string } {
  return {
    titel: `Vecka ${veckoNr(vecka)}`,
    datum: mandagAv(vecka),
    // Så som redigeraren skriver den (src/lib/redigerare.ts): en tom ruta i varje lista.
    text: '## Veckans mål\n- [ ]\n## Att göra\n- [ ]',
  };
}
