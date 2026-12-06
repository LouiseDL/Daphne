// Gissar vilket bolag en text på sajten handlar om: bolagens namn (innehaven, teserna, analyslistan) matchas mot
// rubriken markeringen står under och sammanhanget runt den. Används både i webbläsaren (förslaget i kommentarrutan,
// src/lib/markera.ts) och vid bygget (markeringar som sparats utan bolag, src/lib/markeringar.ts). Ingen DOM här –
// bara text – så att samma regel gäller på båda ställena.

export type Kandidat = {
  id: string;
  namn: string;
  /** Andra skrivningar av namnet: kortformen, delar av ett långt namn. */
  alias?: string[];
};

/** Texten utan skiljetecken och diakritiska tecken, gemener, ett blanksteg mellan orden. */
export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Namnen ett bolag kan gå under i texterna: namnet, id:t med mellanslag ("japan-exchange" → "japan exchange") och
 *  delarna av ett namn med tankstreck eller parentes ("B3 – Brasil Bolsa Balcão" → "B3", "Brasil Bolsa Balcão"). */
export function namnen(k: Kandidat): string[] {
  const ut = new Set<string>();
  const lagg = (s: string) => {
    const n = norm(s);
    // Ett enda kort ord ("b") matchar vad som helst – minst två tecken, och ett ensamt tal räknas inte.
    if (n.length >= 2 && !/^\d+$/.test(n)) ut.add(n);
  };
  lagg(k.namn);
  lagg(k.id.replace(/-/g, ' '));
  for (const del of k.namn.split(/\s+[–—-]\s+|\(|\)|,/)) lagg(del);
  for (const a of k.alias ?? []) lagg(a);
  return [...ut];
}

/**
 * Bolaget i texterna, det mest troliga först: texterna prövas i ordning (rubriken först, sedan sammanhanget) och i
 * varje text vinner det längsta namn som står som hela ord. Null när inget bolag känns igen.
 */
export function gissaBolag(texter: (string | null | undefined)[], kandidater: Kandidat[]): string | null {
  const namnPer = kandidater.map((k) => ({ id: k.id, namn: namnen(k) }));
  for (const t of texter) {
    if (!t) continue;
    const text = ` ${norm(t)} `;
    if (text.trim().length < 2) continue;
    let bast: { id: string; langd: number } | null = null;
    for (const k of namnPer) {
      for (const n of k.namn) {
        if (!text.includes(` ${n} `)) continue;
        if (!bast || n.length > bast.langd) bast = { id: k.id, langd: n.length };
      }
    }
    if (bast) return bast.id;
  }
  return null;
}
