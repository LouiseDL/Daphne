// Flikarna i anteckningsboken (sedan 18 november 2026): avsnitt för det jag skriver om annat än ett bolag –
// Veckoplanering, Analytikermöten, Breda tankar och de flikar jag skapar själv med + Ny flik. En flik är ett id som
// börjar med flik- i anteckningens lista över bolag, med flikens namn i bolagsnamn – så sparas en sida i en flik som en
// vanlig anteckning (typ anteckning, worker/inlagg.js) utan något nytt i Workern. En sida kan stå i en flik och gälla
// bolag samtidigt (ett analytikermöte om Hoist står under Analytikermöten och under Hoist).
//
// Sajten skiljer flikarna från bolagen: bolagssidorna, korpusen, markeringarna, frågorna och bedömningen tar bara
// bolagen (Anteckning.bolag i src/lib/anteckningar.ts), och anteckningsboken flikarna (Anteckning.flikar). Ingen DOM här
// – filen läses också i webbläsaren (src/lib/bok.ts, src/lib/anteckna.ts).

export const FLIK = /^flik-[a-z0-9][a-z0-9-]*$/;
export const arFlik = (id: string): boolean => FLIK.test(id);

/** Veckoplaneringen: en sida per vecka, med mål och att göra som rutor att bocka av (src/lib/veckoplanering.ts). */
export const VECKOPLANERING = 'flik-veckoplanering';
/** Analyserna: min analys av varje bolag i Analysdatabanken (sidor med id:t analys-<bolag>) och mina egna analyser ur
 *  Drive (egen-<analysens id>, sedan 18 november 2026, src/lib/egenanalys.ts), att skriva om i redigeraren
 *  (src/lib/analysmd.ts). Inga anteckningar: ett inlägg i dagboken med den här fliken är en version av en egen analys. */
export const ANALYSER = 'flik-analyser';
export const analysSida = (bolag: string): string => `analys-${bolag}`;


export type FastFlik = { id: string; namn: string };
/** Flikarna som alltid finns, i den här ordningen efter Allmänt – också innan jag skrivit något i dem. */
export const FASTA_FLIKAR: FastFlik[] = [
  { id: VECKOPLANERING, namn: 'Veckoplanering' },
  { id: 'flik-analytikermoten', namn: 'Analytikermöten' },
  { id: 'flik-breda-tankar', namn: 'Breda tankar' },
];
export const fastNamn = (id: string): string | undefined => FASTA_FLIKAR.find((f) => f.id === id)?.namn;

const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** Flikens id ur namnet jag skriver (högst 60 tecken, som bolagens id i Workern) – tomt när namnet saknar bokstäver. */
export function flikIdFor(namn: string): string {
  const s = slug(namn).slice(0, 55).replace(/-+$/, '');
  return s ? `flik-${s}` : '';
}

/** Ett namn ur id:t när inget annat finns (flik-breda-tankar → Breda tankar). */
export function namnUrId(id: string): string {
  const t = id.replace(/^flik-/, '').replace(/-/g, ' ').trim();
  return t ? t[0].toUpperCase() + t.slice(1) : id;
}
