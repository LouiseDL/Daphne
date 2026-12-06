// Fingeravtrycket av en analys i Analysdatabanken (FNV-1a, 32 bitar, åtta hexsiffror) – samma i bygget
// (src/lib/analysdatabank.ts), i webbläsaren (sidan /analysdatabank/<bolag>/) och i Workern, som sparar det i
// granskningens huvud. Så ser sidan om analysen ändrats sedan den granskades. Radslut och blanktecken sist på raderna
// och i slutet räknas inte. Inga beroenden – filen läses också av skriptet på sidan.
export function textnyckel(text: string): string {
  const t = text.replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').trim();
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) {
    h ^= t.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}
