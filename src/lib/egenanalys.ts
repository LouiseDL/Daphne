// Mina egna analyser skrivna om i anteckningsboken (sedan 18 november 2026, Eric: "jag vill kunna ändra i anteckningar
// under analyser och att det publiceras på hemsidan under analyser där man kan läsa det och ladda ner i PDF format").
//
// En analys ur Drive (analyser/<bolag>/<id>.md, Word eller Google Docs) står i fliken Analyser i anteckningsboken och
// skrivs om i samma redigerare som analyserna i Analysdatabanken (src/lib/analysruta.ts, src/lib/analysmd.ts). Varje
// sparning är en ny version i dagboken – som en anteckning (typ anteckning, worker/inlagg.js), så att Workern inte
// behöver något nytt: sorten analys, analysens rubrik som titel, bolaget och fliken Analyser (flik-analyser) i listan
// över bolag och analysens Markdown som text. Anteckningens id är analysens eget (versionsId nedan) – samma i
// webbläsaren och i bygget – så att alla versioner av en analys hör ihop och sajten vet vilken analys de gäller.
//
// En anteckning i fliken Analyser är alltså ingen anteckning utan en version av en analys: anteckningarna
// (src/lib/anteckningar.ts) hoppar över dem, och analysens sida (/analyser/<id>/) visar den senaste versionen – att
// läsa, markera och ladda ner som PDF – med originalet kvar under (src/lib/analysversioner.ts). Originalet i repot och i
// Drive ändras aldrig. Ingen DOM och inget ur bygget här – filen läses också i webbläsaren.
import { ANALYSER } from './flikar';

/** Analyserna som går att skriva om i boken: de skrivna. Presentationerna (sidbilder), kalkylbladen och PDF:erna är
 *  filen själv och skrivs om i Drive. */
export const SKRIVBARA_TYPER = ['Word', 'Google Docs'];

/** Analysens sida i anteckningsboken (sidans id i adressen, ?sida=egen-<id>). */
export const egenSida = (id: string): string => `egen-${id}`;
export const EGEN_SIDA = /^egen-[a-z0-9][a-z0-9-]{0,99}$/;
export const arEgenSida = (id: string | null | undefined): id is string => Boolean(id && EGEN_SIDA.test(id));

/** Den senaste versionen som sparats i den här webbläsaren efter bygget (localStorage) – nyckeln. Utkastet medan jag
 *  skriver har noterat-egenanalys-<id>. */
export const sparadNyckel = (id: string): string => `noterat-egenanalys-sparad-${id}`;
export const utkastNyckel = (id: string): string => `noterat-egenanalys-${id}`;

/** Högst så många tecken i en version (ANTECKNING_LANG i worker/gemensamt.js). */
export const VERSION_LANG = 60000;

// cyrb53 – en snabb kontrollsumma på 53 bitar, likadan i webbläsaren och i Node.
function summa(s: string): number {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/** Versionernas id i dagboken: an-, början av analysens id och sex tecken kontrollsumma – högst 20 tecken efter an-,
 *  som Workerns ANTECKNING_ID tillåter. hoist-finance-forenklad-analys → an-hoistfinancefo…. */
export function versionsId(analys: string): string {
  const bas = analys.replace(/[^a-z0-9]/g, '').slice(0, 14);
  const k = (summa(analys) % 2176782336).toString(36).padStart(6, '0');
  return `an-${bas}${k}`;
}

/** Inlägget som sparar en ny version (POST /api/dagbok). */
export function versionsInlagg(a: { id: string; bolag: string; titel: string }, text: string, datum: string) {
  return { typ: 'anteckning', datum, anteckning: versionsId(a.id), sort: 'analys', titel: a.titel, bolag: [a.bolag, ANALYSER], text };
}

/** Grön och röd text i en egen analys (<span class="pos|neg">) – hur många, för raden under rutan. */
export function raknaFarger(md: string): { pos: number; neg: number } {
  return { pos: (md.match(/<span class="pos">/g) ?? []).length, neg: (md.match(/<span class="neg">/g) ?? []).length };
}

/** Texten utan Markdown och HTML – för att räkna orden. */
export const renOrd = (md: string): number =>
  md
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/[#*_`|>~-]+/g, ' ')
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
