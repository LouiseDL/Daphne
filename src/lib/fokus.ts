// <ÅÅÅÅ-MM-DD>" (affärens första dag); helheten – vad jag gör annorlunda i fonden – är frivillig, med temat
export const FOKUS_TEMA = 'Robur Fokus';
export const FOKUS_TYP: Record<string, string> = { kop: 'Köp', salj: 'Försäljning' };
export const FOKUS_SAMMANTAGET = `${FOKUS_TEMA} – sammantaget`;
export const fokusTema = (b: { typ: string; namn: string; start: string }) => `${FOKUS_TEMA} – ${FOKUS_TYP[b.typ] ?? b.typ} ${b.namn} ${b.start}`;

/** Affärens del av temat (det jag lagt till efter datumet räknas inte), eller null för en annan Fokus-tanke. */
export const fokusAffarTema = (tema: string) => tema.trim().match(/^Robur Fokus – (Köp|Försäljning) .+? \d{4}-\d{2}-\d{2}/)?.[0] ?? null;

/** Kvittensens nyckel för en affärs reflektion – utan mellanslag (data-klar-ids delas på mellanslag). */
export const fokusNyckel = (tema: string) =>
  `reflektion:${(fokusAffarTema(tema) ?? tema)
    .toLowerCase()
    .replace(/[^a-z0-9åäöéü]+/g, '-')
    .replace(/^-|-$/g, '')}`;
