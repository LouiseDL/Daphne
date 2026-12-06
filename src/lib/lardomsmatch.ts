// Lärdomar från liknande lägen: vilka lärdomar beslutsformuläret visar när jag skriver ett beslut.
//
// En ren funktion utan sajtens data, så att samma regler gäller i webbläsaren (skrivsidan) och vid bygget.
// Poängen: samma bolag väger tyngst; därefter samma skäl till tidpunkten (Varför nu) i samma riktning, samma sorts
// affär, samma korg, gemensamma värdedrivare och samma bransch. Ett läge måste nå tröskeln för att visas – högst tre
// lärdomar, de med flest likheter först, och vid lika de som kom ur ett misstag (fel av fel skäl, tur) före de andra.

export type LardomKort = {
  id: string;
  /** Uppföljning (mina ord), tanke märkt till lärdomsbanken (mina ord), en Lärdom:-rad i en anteckning (mina ord)
   *  eller Claudes lärdom vid 3-månadersfacit. */
  kalla: 'uppfoljning' | 'tanke' | 'facit' | 'anteckning';
  /** Raden som visas: min lärdom i en mening, annars första meningen ur texten. */
  mening: string;
  /** Mina ord (false för Claudes lärdomar ur facit). */
  egen: boolean;
  datum: string;
  datumText: string;
  bolag: string[];
  bolagNamn: string;
  portfolj: string | null;
  /** Beslutet lärdomen gäller: riktningen, sorten (nyköp, tillköp …) och vad som avgjorde tidpunkten. */
  typ: 'kop' | 'salj' | null;
  kategori: string | null;
  varfor: string | null;
  korg: string | null;
  vardedrivare: string[];
  sektor: string | null;
  bedomning: string | null;
  /** Utfallet mot index i procentenheter, plus = rätt (stora utfall och facit). */
  utfall: number | null;
  horisont: string | null;
  href: string;
};

/** Läget i formuläret: bolaget och det som är valt. */
export type Lage = {
  bolagId: string;
  typ: 'kop' | 'salj' | null;
  kategori: string | null;
  varfor: string | null;
  korg: string | null;
  vardedrivare: string[];
  sektor: string | null;
};

export type Traff = { lardom: LardomKort; poang: number; skal: string[] };

export type Namn = {
  varfor: Record<string, string>;
  kategori: Record<string, string>;
  korg: Record<string, string>;
  vardedrivare: Record<string, string>;
};

/** Ordningen vid lika poäng: lärdomar ur misstag och tur först – där finns mest att hämta. */
const VIKT_BEDOMNING: Record<string, number> = { 'fel-fel': 3, 'ratt-fel': 2, 'fel-ratt': 1, 'ratt-ratt': 0 };
export const TROSKEL = 3;

/** "a, b och c". */
const lista = (x: string[]) => (x.length > 1 ? `${x.slice(0, -1).join(', ')} och ${x.at(-1)}` : (x[0] ?? ''));

export function liknande(lardomar: LardomKort[], lage: Lage, namn: Namn, max = 3, troskel = TROSKEL): Traff[] {
  const ut: Traff[] = [];
  for (const l of lardomar) {
    let p = 0;
    const skal: string[] = [];
    const sammaBolag = Boolean(lage.bolagId && l.bolag.includes(lage.bolagId));
    if (sammaBolag) {
      p += 4;
      skal.push('samma bolag');
    }
    if (lage.typ && l.typ === lage.typ) {
      p += 1;
      if (lage.varfor && l.varfor === lage.varfor) {
        p += 2;
        skal.push(`${lage.typ === 'kop' ? 'köp' : 'försäljning'} där ${(namn.varfor[lage.varfor] ?? lage.varfor).toLowerCase()} avgjorde`);
      }
      if (lage.kategori && l.kategori === lage.kategori) {
        p += 1;
        skal.push((namn.kategori[lage.kategori] ?? lage.kategori).toLowerCase());
      }
    }
    // Korg, värdedrivare och bransch räknas alltid, men står bara som skäl när lärdomen gäller ett annat bolag – för
    // samma bolag är de självklara.
    if (lage.korg && l.korg === lage.korg) {
      p += 1;
      if (!sammaBolag) skal.push(`korgen ${namn.korg[lage.korg] ?? lage.korg}`);
    }
    const gemensamma = lage.vardedrivare.filter((v) => l.vardedrivare.includes(v));
    if (gemensamma.length) {
      p += Math.min(2, gemensamma.length);
      if (!sammaBolag) skal.push(`${gemensamma.length > 1 ? 'värdedrivarna' : 'värdedrivaren'} ${lista(gemensamma.slice(0, 3).map((v) => (namn.vardedrivare[v] ?? v).toLowerCase()))}`);
    }
    if (lage.sektor && l.sektor === lage.sektor) {
      p += 1;
      if (!sammaBolag) skal.push(`branschen ${lage.sektor.toLowerCase()}`);
    }
    if (p >= troskel) ut.push({ lardom: l, poang: p, skal });
  }
  return ut
    .sort(
      (a, b) =>
        b.poang - a.poang ||
        (VIKT_BEDOMNING[b.lardom.bedomning ?? ''] ?? 0) - (VIKT_BEDOMNING[a.lardom.bedomning ?? ''] ?? 0) ||
        Number(b.lardom.egen) - Number(a.lardom.egen) ||
        b.lardom.datum.localeCompare(a.lardom.datum),
    )
    .slice(0, max);
}

/** Branschen ur portföljfilens sektor: delen före tankstrecket ("Fastigheter – hyresbostäder Sverige" → "Fastigheter"). */
export function bransch(sektor: string | null | undefined): string | null {
  const s = (sektor ?? '').split(/\s[–-]\s/)[0].trim();
  return s || null;
}
