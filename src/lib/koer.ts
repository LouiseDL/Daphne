// Kön: allt som väntar på mig, räknat på ett ställe. Startsidan (Väntar på mig), Att göra och /koer.json (som
// morgonbriefen läser) visar samma köer med samma tal. En ny funktion som ger mig något att göra lämnar det här –
// en kö med namn, antal, vart den leder och kvittensnycklarna (data-klar, Base.astro) – i stället för att räknas på
// varje sida för sig.
//
// Ordningen är brådskeordningen – i raderna på startsidan, i rutorna på Att göra och i läget och briefens rad
// Väntar på mig, som tar de första köerna: utlösta punkter, rapporterna att läsa, innehaven att se över nu, olästa svar
// i sparringen, förväntningar att följa upp, stora utfall, beslut att komplettera, förstudier som väntar på mitt
// beslut, punkter utan åtgärd och förslagen – sedan texterna (utkasten till mail och blogginlägg jag inte skickat,
// publicerat eller strukit; Logg → Texter) – och backloggen sist: första översynen, bedömningarna och målkurserna
// (innehaven utan målkurs – rutan Sätt målkurs på Att göra, #malkurser). De brådskande förslagen står som egna rader
// direkt efter de utlösta punkterna. Texterna och backloggen räknas inte i talet Väntar på mig.
//
// Sedan 9 november 2026 är varje kö också en lista med saker (Sak): var och en med en uppskattad tid och en poäng
// (viktigheten). Dagens fem är de fem sakerna med högst poäng; likartade saker slås ihop till en rad med antal och tid;
// och en sak som legat orörd längre än gränsen för sin kö flyttar till backloggen – den räknas inte i talet Väntar på
// mig men försvinner aldrig. Tiderna, vikterna och gränserna står i bevakning/regler.yaml (kon).
//
// Varje sak räknas en gång: en utlöst punkt jag inte svarat på står under Svara, inte också under Punkter utan
// åtgärd, och affärerna utan motivering räknas bland kompletteringarna.
import { data, uppfoljning, url, kort, kortAr, affarerUtanMotivering, affarerAttKomplettera, dagStart, dagarMellan, type Forslag } from './data';
import { oversynLagen, delaOversyn, utanMalkurs, regler, arBradskande, skrivOversyn, MARKE } from './oversyn';
import { beslutAttFoljaUpp, HORISONT_NAMN, type BeslutAttFoljaUpp } from './beslutsuppfoljning';
import { rapporterAttLasa } from './rapportlasning';
import { allaSvar, lasta, svarUrl, SLAG } from './sparring';
import { ko as forstudieKo, SLUTSATS } from './forstudie';
import { ko as djupKo, SLUTSATS as DJUP_SLUTSATS } from './djupdykning';
import { konstruktion } from './konstruktion';
import { veckoplan, dennaVecka } from './analyslista';
import { VECKOPLANERING } from './flikar';
import { bolagskandidater } from './markeringar';
import { FOKUS_TEMA, FOKUS_TYP, fokusTema, fokusNyckel, fokusAffarTema } from './fokus';
import { utkast } from './texter';
import { attSeOver, ROLL } from './bevakningslista';
import { underArbete, banken, arkivet, stillastaende, utkastVantarDcf, DJUP_DAGAR } from './analysdatabank';

/** En rad i Väntar på mig på startsidan (VantarPost.astro ritar den efter sitt slag). */
export type Post =
  | { slag: 'punkt'; tes: string; id: string; bolag: string; namn: string; status: string; citat?: string }
  | { slag: 'forslag'; f: Forslag }
  | { slag: 'oversyn'; lagen: { id: string; namn: string; typ: string; signal?: string }[] }
  | { slag: 'forsta'; kvar: { id: string; namn: string; typ: string; signal?: string }[]; oversedda: number; totalt: number }
  | { slag: 'uppfoljning'; beslut: BeslutAttFoljaUpp[] }
  | { slag: 'utfall'; beslut: BeslutAttFoljaUpp[] }
  | { slag: 'motivering'; affarer: { id: string; bolag: string; atgard: string; datum: Date }[] }
  | { slag: 'komplettera'; affarer: { id: string; bolag: string; atgard: string; datum: Date; saknas: string[] }[]; utanMotivering: number }
  | { slag: 'atgard'; punkter: { id: string; namn: string; bolag: string }[] }
  | { slag: 'ovriga'; ids: string[] }
  | { slag: 'rapporter'; rapporter: { id: string; namn: string; period: string; href: string }[]; lasta: number; totalt: number; portfoljer: string }
  | { slag: 'sparring'; svar: { id: string; rubrik: string; bolag: string; slag: string; href: string }[]; totalt: number }
  | { slag: 'forstudier'; studier: { id: string; namn: string; slutsats: string; href: string }[] }
  | { slag: 'djupdykningar'; studier: { id: string; namn: string; slutsats: string; svar: string | null; href: string }[] }
  | { slag: 'bedomning'; kvar: { id: string; namn: string; portfolj: string; portfoljNamn: string; href: string }[]; bedomda: number; totalt: number }
  | { slag: 'malkurser'; kvar: { id: string; namn: string }[]; med: number; totalt: number }
  | { slag: 'bevakning'; kvar: { id: string; namn: string; roll: string; aktiv: Date }[] };

export type KoId =
  | 'punkter'
  | 'rapporter'
  | 'oversyn'
  | 'sparring'
  | 'uppfoljning'
  | 'utfall'
  | 'motivera'
  | 'komplettera'
  | 'forstudier'
  | 'djupdykningar'
  | 'analyser'
  | 'djupanalys'
  | 'nejen'
  | 'atgard'
  | 'forsta'
  | 'bedomning'
  | 'malkurser'
  | 'bevakning'
  | 'forslag'
  | 'texter'
  | 'veckan';

export type Ko = {
  id: KoId;
  /** Rutans namn på Att göra. */
  namn: string;
  antal: number | null;
  /** Rutans rad under talet. */
  text: string;
  /** Kort form i läget på startsidan: "5 att se över". */
  kort: string;
  /** Vart rutan leder: nästa sak i kön, eller avsnittet där kön står. */
  href: string;
  /** Kvittensnycklarna (data-klar) – det jag sparat efter bygget räknas bort i webbläsaren. */
  klar: string[];
  /** Räknas i talet Väntar på mig (backloggen och veckoplanen gör det inte). */
  vantar: boolean;
  /** 0–1 för köer med framsteg (rapporterna, första översynen, bedömningarna, målkurserna). */
  framsteg?: number;
  /** Förslagen räknas om i webbläsaren av ForslagKort, inte med kvittenser. */
  forslag?: boolean;
  /** Sakerna i kön som ligger i backloggen (orörda längre än gränsen) – räknas inte i antal. */
  backlogg: number;
  /** Den uppskattade tiden för sakerna i kön (utan backloggen), i minuter. */
  minuter: number;
  /** Raden i den ihopslagna listan: "38 olästa sparringsvar". */
  etikett: (n: number) => string;
};

/** En sak i kön – det jag gör en i taget. */
export type Sak = {
  ko: KoId;
  /** Kvittensnyckeln (data-klar) – det jag sparat efter bygget döljs i webbläsaren. */
  nyckel: string;
  titel: string;
  href: string;
  /** Kort rad under titeln: bolaget, dagen, portföljvikten. */
  meta?: string;
  /** När saken kom in i kön – det den legat orörd sedan; null när kön inte har något datum (blir aldrig backlogg av ålder). */
  sedan: Date | null;
  /** Ett datum har passerat (förväntan, horisonten). */
  passerat?: boolean;
  bradskande?: boolean;
  /** Innehavets största vikt i någon portfölj, i procent. */
  vikt?: number;
  minuter: number;
  poang: number;
  /** Skälen till poängen, för ⓘ och title: "brådskande", "datumet passerat", "PA 6,1 %". */
  skal: string[];
  backlogg: boolean;
};

/** Ihopslagna rader: köernas saker i brådskeordning, med antal och tid. */
export type Grupp = { ko: Ko; saker: Sak[]; minuter: number };

export type Koerna = {
  koer: Ko[];
  /** Raderna i Väntar på mig, i brådskeordning. */
  poster: Post[];
  /** Talet i läget på startsidan: allt som väntar, utan backloggen. */
  antalVantar: number;
  /** De köer som har något i, i kort form, för läget på startsidan. */
  delar: string[];
  /** Råmaterialet för sidorna som visar köerna i detalj (Att göra). */
  ra: Awaited<ReturnType<typeof raMaterial>>;
  /** Alla saker i köerna som räknas (inte texterna och veckoplanen). */
  saker: Sak[];
  /** Dagens fem: de viktigaste sakerna som inte ligger i backloggen, och tiden för dem. */
  fem: Sak[];
  femMinuter: number;
  /** Det som väntar, ihopslaget per kö (utan backloggen), och tiden för allt. */
  grupper: Grupp[];
  minuter: number;
  /** Backloggen: sakerna som legat orörda länge och backloggköerna (första översynen, bedömningarna, målkurserna,
   *  bevakningslistan), ihopslagna per kö. */
  backlogg: Grupp[];
  antalBacklogg: number;
  /** Raderna i Väntar på mig för backloggen (VantarPost) – samma form som poster. */
  backloggPoster: Post[];
  /** Reglerna för kön (bevakning/regler.yaml, kon). */
  regel: Awaited<ReturnType<typeof regler>>['kon'];
};

/** Reflektionen över en avslutad fonds affärer (används inte i mallen – fokusAffarer() är tom): en tanke i dagboken per affär bland de fem bästa och fem
 *  sämsta (src/lib/fokus.ts). Kön visar nästa affär utan reflektion tills alla är skrivna. */
export const FOKUS_REFLEKTION = { href: '/historik/robur-fokus/#reflektion' };
export type FokusAffar = { id: string; namn: string; typ: string; start: string; kronor_msek: number; slag: 'basta' | 'samsta'; tema: string; nyckel: string; ankare: string };
export function fokusAffarer(): FokusAffar[] {
  return [];
}
/** Reflektionerna per affär, det som återstår och övriga Fokus-tankar (sammantaget). */
export function fokusReflektioner<T extends { data: { typ: string; tema?: string | null } }>(dagbok: T[]) {
  const affarer = fokusAffarer();
  const tankar = dagbok.filter((p) => p.data.typ === 'tanke' && String(p.data.tema ?? '').startsWith(FOKUS_TEMA));
  const per = new Map<string, T[]>(affarer.map((x) => [x.id, []]));
  const ovriga: T[] = [];
  for (const p of tankar) {
    const t = fokusAffarTema(String(p.data.tema));
    const x = t ? affarer.find((y) => y.tema === t) : undefined;
    if (x) per.get(x.id)!.push(p);
    else ovriga.push(p);
  }
  return { affarer, per, ovriga, kvar: affarer.filter((x) => !per.get(x.id)!.length) };
}

/** "cirka 40 minuter", "cirka 2 timmar" – tiden avrundad så att den inte låtsas vara exakt. */
export function cirka(min: number, kortForm = false): string {
  if (min <= 0) return '';
  const m = kortForm ? 'min' : 'minuter';
  if (min < 10) return `${min} ${m}`;
  if (min < 60) return `cirka ${Math.round(min / 5) * 5} ${m}`;
  const h = Math.round(min / 30) / 2;
  return `cirka ${h.toLocaleString('sv-SE')} ${h === 1 ? 'timme' : 'timmar'}`;
}

const flera = (n: number, en: string, flera: string) => `${n} ${n === 1 ? en : flera}`;

async function raMaterial() {
  const d = await data();
  const u = await uppfoljning();
  const lagen = await oversynLagen();
  const oversyn = delaOversyn(lagen);
  // Målkurserna: innehaven som följs upp men saknar målkurs, störst vikt först – rutan Sätt målkurs i listan på Att göra.
  const utanMal = utanMalkurs(lagen);
  const utanMotivering = await affarerUtanMotivering();
  const attKomplettera = await affarerAttKomplettera();
  const svaradePunkter = new Set(d.dagbok.filter((p) => p.data.typ === 'atgard').map((p) => p.data.punkt));
  const utlostaUtanSvar = d.allaPunkter.filter((p) => p.status === 'utlost' && !svaradePunkter.has(p.id));
  const bestamtIForvag = new Set(d.dagbok.filter((p) => p.data.typ === 'atgard' && p.data.val === 'i-forvag').map((p) => p.data.punkt));
  const vantarSvar = new Set(utlostaUtanSvar.map((p) => p.id));
  // Punkter med ett förslag till åtgärd i förväg (slag iforvag i tesbank/oversikt.md, sedan 13 november 2026) står inte
  // här: förslaget väntar i kön Förslag, där jag godkänner, ändrar eller avvisar det med ett klick – och ett avvisat
  // förslag ger ingen ny påminnelse (åtgärden går fortfarande att skriva på punkten).
  const oversikten = d.oversikt?.data.forslag ?? [];
  const harForslag = new Set(oversikten.filter((f) => f.slag === 'iforvag' && f.punkt).map((f) => f.punkt as string));
  const utanAtgard = d.allaPunkter.filter(
    (p) => p.status !== 'stangd' && p.atgard_angiven === false && !p.atgard && !bestamtIForvag.has(p.id) && !vantarSvar.has(p.id) && !harForslag.has(p.id),
  );
  // Besluten att följa upp (src/lib/beslutsuppfoljning.ts): förväntningar som passerat och standarduppföljningarna efter
  // 6 och 12 månader (Följ upp), och de stora utfallen – med utfallet uträknat.
  const { foljUpp: attFoljaUpp, stora } = await beslutAttFoljaUpp(u.nu);
  const rapporter = await rapporterAttLasa();
  // Sparringen: svaren jag inte bockat av som lästa (knappen Läst på /sparring/), senaste körningen först.
  const lastaSvar = await lasta();
  const svar = await allaSvar();
  const olasta = svar
    .filter((s) => !lastaSvar.get(s.id)?.last)
    .sort((a, b) => b.datum.getTime() - a.datum.getTime() || a.id.localeCompare(b.id));
  // Förstudierna som väntar på mitt beslut: bolag på analyslistan (steget lista) som har en förstudie.
  const fk = await forstudieKo();
  const vantandeStudier = fk.lista.filter((r) => r.senast);
  // Djupdykningarna som väntar på min dom: bolag i Djupanalys med en djupdykning från det här varvet och ingen dom.
  const dk = await djupKo();
  const vantandeDjup = dk.lista.filter((r) => r.senast && !r.post.dom);
  // Bedömningarna (Portföljkonstruktion): innehaven utan övertygelse och risk/reward – samma kö som skrivsidans.
  const K = await konstruktion();
  // Ett bolag som PA-Mini ärver bedömningen för (bedomsI = PA) räknas en gång – i PA, där bedömningen skrivs. Bara
  // portföljerna som följs upp (portfoljer i bevakning/regler.yaml) – en portfölj jag inte förvaltar än ger inget att göra.
  const foljs = new Set((await regler()).portfoljer);
  const bedRader = K.portfoljer.filter((p) => foljs.has(p.portfolj.id)).flatMap((p) =>
    p.rader.filter((r) => r.bedomsI === p.portfolj.id).map((r) => ({ r, portfolj: p.portfolj.id, portfoljNamn: p.portfolj.data.namn })),
  );
  const bedKvar = bedRader.filter((x) => x.r.poang == null);
  const vecka = dennaVecka(u.nu);
  const plan = await veckoplan(vecka);
  const planKvar = plan ? plan.mal.filter((m) => !m.klar).length + plan.gora.filter((g) => !g.klar).length : null;
  // Texterna: utkasten till mail och blogginlägg som väntar på Skickat, Publicerat eller Skickas inte, äldst först.
  const textUtkast = await utkast();
  // Analysdatabanken: analyserna under arbete (utkast, versioner, granskade – inte godkända eller strukna), de godkända
  // som ska omprövas, bolagen i Djupanalys som legat för länge utan dom och nejen som rört sig mycket.
  const analysArbete = await underArbete();
  const analysOmprova = (await banken()).filter((a) => a.omprova);
  // Bolagen där utkastet väntar på min DCF – spara den, så skriver körningen utkastet.
  const analysDcf = await utkastVantarDcf();
  const djupStilla = await stillastaende(u.nu);
  const nejAttFolja = (await arkivet(u.nu)).filter((n) => n.horisont);
  return {
    analysArbete,
    analysOmprova,
    analysDcf,
    djupStilla,
    nejAttFolja,
    d,
    u,
    oversyn,
    utanMotivering,
    attKomplettera,
    utlostaUtanSvar,
    utanAtgard,
    attFoljaUpp,
    stora,
    rapporter,
    olasta,
    antalSvar: svar.length,
    fk,
    vantandeStudier,
    vantandeDjup,
    bedRader,
    bedKvar,
    lagen,
    utanMal,
    vecka,
    plan,
    planKvar,
    textUtkast,
    // Bevakningslistan: bolag utan aktivitet på ett halvår – behåll eller ta bort (src/lib/bevakningslista.ts).
    bevStada: await attSeOver(u.nu),
  };
}

let cache: Koerna | null = null;

/** Raden i den ihopslagna listan per kö – "38 olästa sparringsvar", "12 beslut att komplettera". */
const ETIKETT: Record<KoId, [string, string]> = {
  punkter: ['utlöst punkt att svara på', 'utlösta punkter att svara på'],
  rapporter: ['rapport att läsa', 'rapporter att läsa'],
  oversyn: ['innehav att se över', 'innehav att se över'],
  sparring: ['oläst sparringsvar', 'olästa sparringsvar'],
  uppfoljning: ['beslut att följa upp', 'beslut att följa upp'],
  utfall: ['stort utfall att följa upp', 'stora utfall att följa upp'],
  motivera: ['affär utan motivering', 'affärer utan motivering'],
  komplettera: ['beslut att komplettera', 'beslut att komplettera'],
  forstudier: ['förstudie att besluta om', 'förstudier att besluta om'],
  djupdykningar: ['djupdykning att döma', 'djupdykningar att döma'],
  analyser: ['analys att skriva klart', 'analyser att skriva klart'],
  djupanalys: ['bolag i Djupanalys att avgöra', 'bolag i Djupanalys att avgöra'],
  nejen: ['nej att följa upp', 'nej att följa upp'],
  atgard: ['punkt utan åtgärd', 'punkter utan åtgärd'],
  forslag: ['förslag att godkänna, ändra eller avvisa', 'förslag att godkänna, ändra eller avvisa'],
  texter: ['utkast till en text', 'utkast till texter'],
  forsta: ['första översyn', 'första översyner'],
  bedomning: ['bedömning', 'bedömningar'],
  malkurser: ['innehav utan målkurs', 'innehav utan målkurs'],
  bevakning: ['bevakat bolag att se över', 'bevakade bolag att se över'],
  veckan: ['punkt kvar på veckoplanen', 'punkter kvar på veckoplanen'],
};
/** Köerna som alltid är backlogg – de räknades aldrig i talet Väntar på mig. */
const ALLTID_BACKLOGG = new Set<KoId>(['forsta', 'bedomning', 'malkurser', 'bevakning']);
/** Köerna som inte har egna saker i Dagens fem och backloggen: motiveringarna räknas bland kompletteringarna, och
 *  texterna och veckoplanen räknas inte i talet. */
const UTAN_SAKER = new Set<KoId>(['motivera', 'texter', 'veckan']);

export async function koerna(): Promise<Koerna> {
  if (cache) return cache;
  const ra = await raMaterial();
  const regel = (await regler()).kon;
  const { d, u, oversyn, utanMotivering, attKomplettera, utlostaUtanSvar, utanAtgard, attFoljaUpp, stora, rapporter: rk, olasta, fk, vantandeStudier, vantandeDjup, bedRader, bedKvar } = ra;
  const fokus = fokusReflektioner(d.dagbok);
  const fokusNasta = fokus.kvar[0];
  const kandidater = new Map((await bolagskandidater()).map((k) => [k.id, k.namn]));
  const bolagsnamn = (id: string) => d.innehav.find((i) => i.data.bolag_id === id)?.data.bolag ?? kandidater.get(id) ?? id;
  const pfNamn = rk.portfoljer.map((p) => p.namn);
  const pfText = pfNamn.length > 1 ? `${pfNamn.slice(0, -1).join(', ')} och ${pfNamn.at(-1)}` : pfNamn.join('');
  const bradskande = u.forslag.filter((f) => f.bradskande);
  const bedHref = (x: { r: { id: string }; portfolj: string }) => url.skriv({ typ: 'bedomning', bolag: x.r.id, portfolj: x.portfolj, ko: '1' });
  const uppfHref = (x: BeslutAttFoljaUpp) => `/folj-upp/#${x.ankare}`;

  const koerUtan: Omit<Ko, 'backlogg' | 'minuter' | 'etikett'>[] = [
    {
      id: 'punkter',
      namn: 'Svara',
      antal: utlostaUtanSvar.length,
      text: 'utlösta punkter',
      kort: `${utlostaUtanSvar.length} utlösta`,
      href: utlostaUtanSvar.length ? url.skriv({ typ: 'atgard', punkt: utlostaUtanSvar[0].id }) : '/folj-upp/#punkter',
      klar: utlostaUtanSvar.map((p) => `punkt:${p.id}`),
      vantar: true,
    },
    {
      id: 'rapporter',
      namn: 'Läs rapporterna',
      antal: rk.attLasa.length,
      text: `${rk.lasta} av ${rk.totalt} lästa · ${pfText}`,
      kort: flera(rk.attLasa.length, 'rapport att läsa', 'rapporter att läsa'),
      href: '/folj-upp/#rapporter',
      klar: rk.attLasa.map((x) => `rapport:${x.id}`),
      vantar: true,
      framsteg: rk.lasta / Math.max(1, rk.totalt),
    },
    {
      id: 'oversyn',
      namn: 'Se över nu',
      antal: oversyn.nu.length,
      text: 'nytt sedan översynen',
      kort: `${oversyn.nu.length} att se över`,
      href: oversyn.nu.length ? url.skriv({ typ: 'oversyn', ko: '1' }) : '/folj-upp/#oversyn',
      klar: oversyn.nu.map((x) => `oversyn:${x.id}`),
      vantar: true,
    },
    {
      id: 'sparring',
      namn: 'Sparring',
      antal: olasta.length,
      text: `olästa svar · ${ra.antalSvar} totalt`,
      kort: flera(olasta.length, 'oläst svar', 'olästa svar'),
      href: '/sparring/',
      klar: olasta.map((s) => `sparring:${s.id}`),
      vantar: true,
    },
    {
      id: 'uppfoljning',
      namn: 'Följ upp',
      antal: attFoljaUpp.length,
      text: 'förväntan passerad, eller 6 och 12 mån efter beslutet',
      kort: `${attFoljaUpp.length} att följa upp`,
      href: attFoljaUpp.length ? uppfHref(attFoljaUpp[0]) : '/folj-upp/#uppfoljning',
      klar: attFoljaUpp.map((x) => x.nyckel),
      vantar: true,
    },
    {
      id: 'utfall',
      namn: 'Stora utfall',
      antal: stora.length + (fokusNasta ? 1 : 0),
      text: 'mycket rätt eller fel efter 3, 6 eller 12 mån',
      kort: `${stora.length + (fokusNasta ? 1 : 0)} stora utfall`,
      href: stora.length ? uppfHref(stora[0]) : fokusNasta ? `/historik/robur-fokus/#${fokusNasta.ankare}` : '/folj-upp/#uppfoljning',
      klar: [...stora.map((x) => x.nyckel), ...(fokusNasta ? [fokusNasta.nyckel] : [])],
      vantar: true,
    },
    {
      id: 'komplettera',
      namn: 'Komplettera',
      antal: attKomplettera.length,
      text: utanMotivering.length ? `beslut som saknar uppgifter · ${utanMotivering.length} utan motivering` : 'beslut som saknar uppgifter',
      kort: `${attKomplettera.length} att komplettera`,
      href: attKomplettera.length ? url.skriv({ komplettera: attKomplettera[0].id, ko: '1' }) : '/beslut/',
      klar: attKomplettera.map((x) => `komplettera:${x.id}`),
      vantar: true,
    },
    {
      id: 'motivera',
      namn: 'Motivera',
      antal: utanMotivering.length,
      text: 'affärer utan motivering',
      // Affärerna utan motivering ingår i kompletteringarna – de räknas en gång, där.
      kort: `${utanMotivering.length} utan motivering`,
      href: utanMotivering.length ? url.skriv({ beslut: utanMotivering[0].id, ko: '1' }) : '/beslut/',
      klar: utanMotivering.map((x) => `motivering:${x.id}`),
      vantar: false,
    },
    {
      id: 'forstudier',
      namn: 'Förstudier',
      antal: vantandeStudier.length,
      text: 'väntar på mitt beslut',
      kort: flera(vantandeStudier.length, 'förstudie att besluta', 'förstudier att besluta'),
      href: '/analyslista/#listan',
      klar: vantandeStudier.map((r) => `pipeline:${r.post.id}`),
      vantar: true,
    },
    {
      id: 'djupdykningar',
      namn: 'Djupdykningar',
      antal: vantandeDjup.length,
      text: 'väntar på min dom',
      kort: flera(vantandeDjup.length, 'djupdykning att döma', 'djupdykningar att döma'),
      href: '/analyslista/',
      klar: vantandeDjup.map((r) => `pipeline:${r.post.id}`),
      vantar: true,
    },
    {
      id: 'analyser',
      namn: 'Analyser',
      antal: ra.analysArbete.length + ra.analysOmprova.length + ra.analysDcf.length,
      text:
        ra.analysDcf.length && !ra.analysArbete.length && !ra.analysOmprova.length
          ? 'väntar på min DCF'
          : ra.analysOmprova.length && !ra.analysArbete.length
            ? 'att ompröva'
            : 'att skriva om, granska och godkänna',
      kort: flera(ra.analysArbete.length + ra.analysOmprova.length + ra.analysDcf.length, 'analys att skriva klart', 'analyser att skriva klart'),
      href: ra.analysArbete[0]?.href ?? ra.analysOmprova[0]?.href ?? ra.analysDcf[0]?.dcf.href ?? '/analysdatabank/',
      klar: [...[...ra.analysArbete, ...ra.analysOmprova].map((a) => `analys:${a.bolag}`), ...ra.analysDcf.map((r) => `analysdcf:${r.post.id}`)],
      vantar: true,
    },
    {
      id: 'djupanalys',
      namn: 'Djupanalys',
      antal: ra.djupStilla.length,
      text: `legat mer än ${DJUP_DAGAR} dagar utan dom`,
      kort: flera(ra.djupStilla.length, 'djupanalys att avgöra', 'djupanalyser att avgöra'),
      href: '/analyslista/',
      klar: ra.djupStilla.map((r) => `pipeline:${r.x.id}`),
      vantar: true,
    },
    {
      id: 'nejen',
      namn: 'Nejen',
      antal: ra.nejAttFolja.length,
      text: 'avfärdade som rört sig mycket – följ upp',
      kort: flera(ra.nejAttFolja.length, 'nej att följa upp', 'nej att följa upp'),
      href: '/analysdatabank/#nejen',
      klar: ra.nejAttFolja.map((n) => `avfardad:${n.x.id}:${n.horisont}`),
      vantar: true,
    },
    {
      id: 'atgard',
      namn: 'Punkter',
      antal: utanAtgard.length,
      text: 'saknar en åtgärd bestämd i förväg',
      kort: `${utanAtgard.length} punkter`,
      href: utanAtgard.length ? url.skriv({ typ: 'atgard', punkt: utanAtgard[0].id }) : '/folj-upp/#punkter',
      klar: utanAtgard.map((p) => `punkt:${p.id}`),
      vantar: true,
    },
    {
      id: 'forslag',
      namn: 'Förslag',
      antal: u.forslag.length,
      text: 'väntar på mitt ok',
      kort: flera(u.forslag.length, 'förslag', 'förslag'),
      href: '/folj-upp/#forslag',
      klar: [],
      vantar: true,
      forslag: true,
    },
    {
      id: 'texter',
      namn: 'Texter',
      antal: ra.textUtkast.length,
      text: 'utkast att skicka, publicera eller stryka',
      kort: flera(ra.textUtkast.length, 'utkast till en text', 'utkast till texter'),
      href: ra.textUtkast.length ? ra.textUtkast[0].href : '/texter/',
      klar: ra.textUtkast.map((t) => `text:${t.id}`),
      vantar: false,
    },
    {
      id: 'forsta',
      namn: 'Första översynen',
      antal: oversyn.forsta.length,
      text: `${oversyn.oversedda} av ${oversyn.totalt} innehav översedda`,
      kort: `${oversyn.forsta.length} första översyner`,
      href: '/folj-upp/#forsta',
      klar: oversyn.forsta.map((x) => `oversyn:${x.id}`),
      vantar: false,
      framsteg: oversyn.oversedda / Math.max(1, oversyn.totalt),
    },
    {
      id: 'bedomning',
      namn: 'Bedömningar',
      antal: bedKvar.length,
      text: `${bedRader.length - bedKvar.length} av ${bedRader.length} innehav bedömda`,
      kort: `${bedKvar.length} bedömningar`,
      href: bedKvar.length ? bedHref(bedKvar[0]) : '/portfoljkonstruktion/',
      klar: bedKvar.map((x) => `bedomning:${x.r.id}:${x.portfolj}`),
      vantar: false,
      framsteg: (bedRader.length - bedKvar.length) / Math.max(1, bedRader.length),
    },
    {
      id: 'malkurser',
      namn: 'Målkurser',
      antal: ra.utanMal.length,
      text: `${ra.lagen.length - ra.utanMal.length} av ${ra.lagen.length} innehav har målkurs`,
      kort: flera(ra.utanMal.length, 'innehav utan målkurs', 'innehav utan målkurs'),
      href: '/folj-upp/#malkurser',
      klar: ra.utanMal.map((x) => `malkurs:${x.id}`),
      vantar: false,
      framsteg: (ra.lagen.length - ra.utanMal.length) / Math.max(1, ra.lagen.length),
    },
    {
      id: 'bevakning',
      namn: 'Bevakningslistan',
      antal: ra.bevStada.length,
      text: 'utan aktivitet på ett halvår – behåll eller ta bort',
      kort: flera(ra.bevStada.length, 'bevakat bolag att se över', 'bevakade bolag att se över'),
      href: '/bevakningslista/',
      klar: ra.bevStada.map((x) => `bevakning:${x.b.id}`),
      vantar: false,
    },
    {
      id: 'veckan',
      namn: 'Veckan',
      antal: ra.planKvar,
      text: ra.plan ? 'kvar på veckoplanen' : 'ingen veckoplan ännu',
      kort: ra.planKvar ? `${ra.planKvar} kvar på veckoplanen` : '',
      // Veckosidan i anteckningsboken, en ny vecka där när planen saknas – och veckosidan i
      // dagboken för en plan i den gamla formen.
      href: ra.plan ? (ra.plan.href ?? `/dagbok/vecka/${ra.vecka}/`) : `/anteckningar/?bolag=${VECKOPLANERING}&ny=1`,
      klar: [],
      vantar: false,
    },
  ];

  // ---------- Sakerna: en rad per sak, med tid, poäng och backlogg ----------
  // Innehavets största vikt i någon portfölj (procent) – ett tyngre innehav väger mer i Dagens fem.
  const vikter = new Map<string, number>();
  for (const i of d.innehav) if (!i.data.salt && i.data.vikt != null) vikter.set(i.data.bolag_id, Math.max(vikter.get(i.data.bolag_id) ?? 0, i.data.vikt));
  const viktAv = (bolag: (string | null | undefined)[]) => Math.max(0, ...bolag.map((b) => (b ? (vikter.get(b) ?? 0) : 0)));
  const nu = u.nu;
  const ra_ = (
    ko: KoId,
    nyckel: string,
    titel: string,
    href: string,
    x: { meta?: string; sedan?: Date | null; passerat?: boolean; bradskande?: boolean; bolag?: (string | null | undefined)[] } = {},
  ) => ({ ko, nyckel, titel, href, meta: x.meta, sedan: x.sedan ? dagStart(x.sedan) : null, passerat: x.passerat, bradskande: x.bradskande, vikt: viktAv(x.bolag ?? []) });
  const ratt = [
    ...utlostaUtanSvar.map((p) => ra_('punkter', `punkt:${p.id}`, `${p.tes.data.bolag} – ${p.namn}`, url.skriv({ typ: 'atgard', punkt: p.id }), { bolag: [p.tes.data.innehav_id], bradskande: true })),
    ...rk.attLasa.map((x) => ra_('rapporter', `rapport:${x.id}`, `${x.namn} – ${x.period}`, x.href, { meta: `${kort(x.datum)} · ${x.viktText}`, sedan: x.datum, bolag: [x.bolag] })),
    ...oversyn.nu.map((x) =>
      ra_('oversyn', `oversyn:${x.id}`, x.namn, `${skrivOversyn(x.id, x.paminnelser[0])}&ko=1`, {
        meta: MARKE[x.paminnelser[0].typ].text,
        sedan: x.paminnelser[0].datum,
        bradskande: arBradskande(x),
        bolag: [x.id],
      }),
    ),
    ...olasta.map((s) => ra_('sparring', `sparring:${s.id}`, s.rubrik, svarUrl(s), { meta: [(s.bolag ?? []).map(bolagsnamn).join(', '), kort(s.datum)].filter(Boolean).join(' · '), sedan: s.datum, bolag: s.bolag ?? [] })),
    ...attFoljaUpp.map((x) =>
      ra_('uppfoljning', x.nyckel, `${x.bolag} – ${x.atgard.toLowerCase() || (x.typ === 'kop' ? 'köp' : 'sälj')} ${kort(x.datum)}`, uppfHref(x), {
        meta: x.slag === 'forvantan' ? `förväntan ${kort(x.forvantanDatum!)}` : `${HORISONT_NAMN[x.horisont!]} efter beslutet`,
        sedan: x.forfaller,
        passerat: true,
        bolag: [x.bolagId],
      }),
    ),
    // utan reflektion står kvar tills alla skrivits, men blir aldrig backlogg av ålder (sedan: null).
    ...(fokusNasta
      ? [
          ra_('utfall', fokusNasta.nyckel, `Robur Fokus – reflektera över ${FOKUS_TYP[fokusNasta.typ].toLowerCase()} ${fokusNasta.namn}`, `/historik/robur-fokus/#${fokusNasta.ankare}`, {
            meta: `${fokus.kvar.length} av ${fokus.affarer.length} kvar · när det passar`,
            sedan: null,
          }),
        ]
      : []),
    ...stora.map((x) =>
      ra_('utfall', x.nyckel, `${x.bolag} – ${HORISONT_NAMN[x.horisont!]}: ${x.utfall! > 0 ? '+' : '−'}${Math.abs(x.utfall!).toLocaleString('sv-SE', { maximumFractionDigits: 0 })} pe`, uppfHref(x), {
        meta: `beslutet ${kort(x.datum)}`,
        sedan: x.forfaller,
        passerat: true,
        bolag: [x.bolagId],
      }),
    ),
    // Orörd sedan: affären, eller den senaste kompletteringen av den.
    ...attKomplettera.map((b) => {
      const senast = d.dagbok.find((p) => (p.data.typ === 'komplettering' || p.data.typ === 'beslut') && p.data.avser_beslut === b.id)?.data.datum;
      return ra_('komplettera', `komplettera:${b.id}`, `${b.bolag} ${b.atgard.toLowerCase()} ${kort(b.datum)}`, url.skriv({ komplettera: b.id, ko: '1' }), {
        meta: `saknar ${b.saknas.length === 1 ? 'en uppgift' : `${b.saknas.length} uppgifter`}`,
        sedan: senast && senast > b.datum ? senast : b.datum,
        bolag: [b.bolagId],
      });
    }),
    ...vantandeStudier.map((r) => ra_('forstudier', `pipeline:${r.post.id}`, r.post.namn, `/forstudie/${r.senast!.id}/`, { meta: SLUTSATS[r.senast!.data.slutsats] ?? r.senast!.data.slutsats, sedan: r.senast!.data.datum })),
    ...vantandeDjup.map((r) => ra_('djupdykningar', `pipeline:${r.post.id}`, r.post.namn, `/djupdykning/${r.senast!.id}/`, { meta: DJUP_SLUTSATS[r.senast!.data.slutsats] ?? r.senast!.data.slutsats, sedan: r.senast!.data.datum })),
    ...[...ra.analysArbete, ...ra.analysOmprova].map((a) => ra_('analyser', `analys:${a.bolag}`, a.namn, a.href, { meta: a.omprova ? 'att ompröva' : undefined, sedan: a.aktuell.datum, bolag: [a.bolag] })),
    ...ra.analysDcf.map((r) => ra_('analyser', `analysdcf:${r.post.id}`, `${r.post.namn} – spara DCF:n`, r.dcf.href, { meta: 'analysutkastet väntar på min DCF', sedan: r.dom.data.datum, bolag: [r.post.id] })),
    ...ra.djupStilla.map((r) => ra_('djupanalys', `pipeline:${r.x.id}`, r.x.namn, '/analyslista/', { meta: `${r.dagar} dagar utan dom` })),
    ...ra.nejAttFolja.map((n) => ra_('nejen', `avfardad:${n.x.id}:${n.horisont}`, n.x.namn, '/analysdatabank/#nejen', { passerat: true })),
    ...utanAtgard.map((p) => ra_('atgard', `punkt:${p.id}`, `${p.tes.data.bolag} – ${p.namn}`, url.skriv({ typ: 'atgard', punkt: p.id }), { sedan: p.tes.data.analysdatum ?? null, bolag: [p.tes.data.innehav_id] })),
    ...u.forslag.map((f) => ra_('forslag', `forslag:${f.id}`, `${f.id} – ${f.titel}`, `/folj-upp/#${f.id.toLowerCase()}`, { sedan: f.datum, bradskande: f.bradskande, bolag: [f.bolag, d.teser.find((t) => t.id === f.tes)?.data.innehav_id] })),
    ...oversyn.forsta.map((x) => ra_('forsta', `oversyn:${x.id}`, x.namn, `${skrivOversyn(x.id, x.paminnelser[0])}&ko=1`, { meta: MARKE[x.paminnelser[0].typ].text, bolag: [x.id] })),
    ...bedKvar.map((x) => ra_('bedomning', `bedomning:${x.r.id}:${x.portfolj}`, x.r.namn, bedHref(x), { meta: x.portfoljNamn, bolag: [x.r.id] })),
    ...ra.utanMal.map((x) => ra_('malkurser', `malkurs:${x.id}`, x.namn, '/folj-upp/#malkurser', { bolag: [x.id] })),
    ...ra.bevStada.map((x) => ra_('bevakning', `bevakning:${x.b.id}`, x.b.namn, '/bevakningslista/', { meta: `${ROLL[x.b.roll]} · senast aktiv ${kort(x.aktiv)}` })),
  ];
  // Poängen: kön, brådskande, passerat datum och innehavets vikt – enkel och förklarad under ⓘ på Att göra.
  const saker: Sak[] = ratt.map((x) => {
    const skal: string[] = [];
    let poang = regel.vikt[x.ko] ?? 0;
    if (x.bradskande) {
      poang += regel.bradskande;
      skal.push('brådskande');
    }
    if (x.passerat) {
      poang += regel.passerat;
      skal.push('datumet har passerat');
    }
    if (x.vikt > 0) {
      poang += regel.innehavsvikt * x.vikt;
      skal.push(`${x.vikt.toLocaleString('sv-SE', { maximumFractionDigits: 1 })} % av portföljen`);
    }
    const grans = regel.backlogg_dagar[x.ko];
    const gammal = Boolean(x.sedan && grans && dagarMellan(x.sedan, nu) > grans);
    // Det brådskande blir aldrig backlogg av ålder.
    const backlogg = ALLTID_BACKLOGG.has(x.ko) || (gammal && !x.bradskande);
    if (gammal && !ALLTID_BACKLOGG.has(x.ko) && !x.bradskande) skal.push(`orörd i ${dagarMellan(x.sedan!, nu)} dagar`);
    return { ...x, vikt: x.vikt || undefined, minuter: regel.minuter[x.ko] ?? 5, poang: Math.round(poang * 10) / 10, skal, backlogg };
  });
  const iBacklogg = new Set(saker.filter((x) => x.backlogg).map((x) => `${x.ko}|${x.nyckel}`));
  const aktiv = (ko: KoId) => (nyckel: string) => !iBacklogg.has(`${ko}|${nyckel}`);
  const iBack = (ko: KoId) => (nyckel: string) => iBacklogg.has(`${ko}|${nyckel}`);

  // Köerna med talen utan backloggen: antal är det som väntar, backlogg det som flyttat ned.
  const koer: Ko[] = koerUtan.map((k) => {
    const egna = saker.filter((x) => x.ko === k.id);
    const [en, fler] = ETIKETT[k.id];
    const etikett = (n: number) => `${n} ${n === 1 ? en : fler}`;
    if (UTAN_SAKER.has(k.id) || ALLTID_BACKLOGG.has(k.id)) {
      const minuter = UTAN_SAKER.has(k.id) ? (k.antal ?? 0) * (regel.minuter[k.id] ?? 0) : 0;
      return { ...k, etikett, backlogg: ALLTID_BACKLOGG.has(k.id) ? (k.antal ?? 0) : 0, minuter };
    }
    const kvar = egna.filter((x) => !x.backlogg);
    const borta = new Set(egna.filter((x) => x.backlogg).map((x) => x.nyckel));
    return {
      ...k,
      etikett,
      antal: kvar.length,
      backlogg: borta.size,
      minuter: kvar.reduce((s, x) => s + x.minuter, 0),
      klar: k.klar.filter((n) => !borta.has(n)),
      // Rutan leder till nästa sak som väntar – inte till den äldsta, som kan ha flyttat till backloggen.
      href: borta.size && kvar.length && ['punkter', 'komplettera', 'atgard', 'analyser'].includes(k.id) ? kvar[0].href : k.href,
      kort: borta.size ? etikett(kvar.length) : k.kort,
    };
  });

  // Dagens fem: högst poäng först, lika poäng – det äldsta först – och högst per_ko ur samma kö, så att fem punkter i
  // samma bolag inte tränger undan allt annat (de står ihopslagna under). Räcker inte köerna fylls det på ändå.
  const ordnade = saker
    .filter((x) => !x.backlogg && koer.find((k) => k.id === x.ko)?.vantar)
    .sort((a, b) => b.poang - a.poang || (a.sedan?.getTime() ?? Infinity) - (b.sedan?.getTime() ?? Infinity) || a.nyckel.localeCompare(b.nyckel));
  const fem: Sak[] = [];
  const perKo = new Map<KoId, number>();
  for (const x of ordnade) {
    if (fem.length >= regel.dagens) break;
    if ((perKo.get(x.ko) ?? 0) >= regel.per_ko) continue;
    fem.push(x);
    perKo.set(x.ko, (perKo.get(x.ko) ?? 0) + 1);
  }
  for (const x of ordnade) if (fem.length < regel.dagens && !fem.includes(x)) fem.push(x);
  fem.sort((a, b) => b.poang - a.poang);
  const grupp = (villkor: (x: Sak) => boolean) =>
    koer
      .map((k) => {
        const lista = saker.filter((x) => x.ko === k.id && villkor(x));
        return { ko: k, saker: lista, minuter: lista.reduce((s, x) => s + x.minuter, 0) };
      })
      .filter((g) => g.saker.length > 0);
  const grupper = grupp((x) => !x.backlogg);
  const backlogg = grupp((x) => x.backlogg);

  // Raderna i Väntar på mig – brådskeordningen ovan, med varje kö som en rad. Med villkoret byggs samma rader för det
  // som väntar och för backloggen.
  const byggPoster = (med: (ko: KoId) => (nyckel: string) => boolean, backloggKoer: boolean): Post[] => {
    const punkter = utlostaUtanSvar.filter((p) => med('punkter')(`punkt:${p.id}`));
    const forslag = bradskande.filter((f) => med('forslag')(`forslag:${f.id}`));
    const rapp = rk.attLasa.filter((x) => med('rapporter')(`rapport:${x.id}`));
    const ovs = oversyn.nu.filter((x) => med('oversyn')(`oversyn:${x.id}`));
    const spar = olasta.filter((s) => med('sparring')(`sparring:${s.id}`));
    const fu = attFoljaUpp.filter((x) => med('uppfoljning')(x.nyckel));
    const st = stora.filter((x) => med('utfall')(x.nyckel));
    const komp = attKomplettera.filter((x) => med('komplettera')(`komplettera:${x.id}`));
    const fs = vantandeStudier.filter((r) => med('forstudier')(`pipeline:${r.post.id}`));
    const dd = vantandeDjup.filter((r) => med('djupdykningar')(`pipeline:${r.post.id}`));
    const atg = utanAtgard.filter((p) => med('atgard')(`punkt:${p.id}`));
    const ovriga = u.forslag.filter((f) => !f.bradskande && med('forslag')(`forslag:${f.id}`));
    return [
      ...punkter.map((p): Post => ({ slag: 'punkt', tes: p.tes.id, id: p.id, bolag: p.tes.data.bolag, namn: p.namn, status: p.status, citat: p.citat })),
      ...forslag.map((f): Post => ({ slag: 'forslag', f })),
      ...(rapp.length
        ? [{ slag: 'rapporter', rapporter: rapp.map((x) => ({ id: x.id, namn: x.namn, period: x.period, href: x.href })), lasta: rk.lasta, totalt: rk.totalt, portfoljer: pfText } as Post]
        : []),
      ...(ovs.length ? [{ slag: 'oversyn', lagen: ovs.map((x) => ({ id: x.id, namn: x.namn, typ: x.paminnelser[0].typ, signal: x.paminnelser[0].signal })) } as Post] : []),
      ...(spar.length
        ? [
            {
              slag: 'sparring',
              svar: spar.map((s) => ({ id: s.id, rubrik: s.rubrik, bolag: (s.bolag ?? []).map(bolagsnamn).join(', '), slag: SLAG[s.slag] ?? s.slag, href: svarUrl(s) })),
              totalt: ra.antalSvar,
            } as Post,
          ]
        : []),
      ...(fu.length ? [{ slag: 'uppfoljning', beslut: fu } as Post] : []),
      ...(st.length ? [{ slag: 'utfall', beslut: st } as Post] : []),
      ...(komp.length
        ? [{ slag: 'komplettera', utanMotivering: utanMotivering.length, affarer: komp.map((b) => ({ id: b.id, bolag: b.bolag, atgard: b.atgard, datum: b.datum, saknas: b.saknas })) } as Post]
        : []),
      ...(fs.length
        ? [
            {
              slag: 'forstudier',
              studier: fs.map((r) => ({ id: r.post.id, namn: r.post.namn, slutsats: SLUTSATS[r.senast!.data.slutsats] ?? r.senast!.data.slutsats, href: `/forstudie/${r.senast!.id}/` })),
            } as Post,
          ]
        : []),
      ...(dd.length
        ? [
            {
              slag: 'djupdykningar',
              studier: dd.map((r) => ({ id: r.post.id, namn: r.post.namn, slutsats: DJUP_SLUTSATS[r.senast!.data.slutsats] ?? r.senast!.data.slutsats, svar: r.senast!.data.svar ?? null, href: `/djupdykning/${r.senast!.id}/` })),
            } as Post,
          ]
        : []),
      ...(atg.length ? [{ slag: 'atgard', punkter: atg.map((p) => ({ id: p.id, namn: p.namn, bolag: p.tes.data.bolag })) } as Post] : []),
      ...(backloggKoer && oversyn.forsta.length
        ? [{ slag: 'forsta', kvar: oversyn.forsta.map((x) => ({ id: x.id, namn: x.namn, typ: x.paminnelser[0].typ, signal: x.paminnelser[0].signal })), oversedda: oversyn.oversedda, totalt: oversyn.totalt } as Post]
        : []),
      ...(backloggKoer && bedKvar.length
        ? [
            {
              slag: 'bedomning',
              kvar: bedKvar.map((x) => ({ id: x.r.id, namn: x.r.namn, portfolj: x.portfolj, portfoljNamn: x.portfoljNamn, href: bedHref(x) })),
              bedomda: bedRader.length - bedKvar.length,
              totalt: bedRader.length,
            } as Post,
          ]
        : []),
      ...(backloggKoer && ra.utanMal.length
        ? [{ slag: 'malkurser', kvar: ra.utanMal.map((x) => ({ id: x.id, namn: x.namn })), med: ra.lagen.length - ra.utanMal.length, totalt: ra.lagen.length } as Post]
        : []),
      ...(backloggKoer && ra.bevStada.length
        ? [{ slag: 'bevakning', kvar: ra.bevStada.map((x) => ({ id: x.b.id, namn: x.b.namn, roll: ROLL[x.b.roll], aktiv: x.aktiv })) } as Post]
        : []),
      ...(ovriga.length ? [{ slag: 'ovriga', ids: ovriga.map((f) => f.id) } as Post] : []),
    ];
  };
  const poster = byggPoster(aktiv, false);
  const backloggPoster = byggPoster(iBack, true);

  // Talet i läget: det som väntar, utan backloggen (backloggköerna och det som legat orört för länge) och utan
  // veckoplanen och texterna. Motiveringarna ingår i kompletteringarna och räknas där.
  const antalVantar = koer.filter((k) => k.vantar).reduce((s, k) => s + (k.antal ?? 0), 0);
  const delar = koer.filter((k) => k.vantar && (k.antal ?? 0) > 0).map((k) => k.kort);
  cache = {
    koer,
    poster,
    antalVantar,
    delar,
    ra,
    saker,
    fem,
    femMinuter: fem.reduce((s, x) => s + x.minuter, 0),
    grupper,
    minuter: grupper.filter((g) => g.ko.vantar).reduce((s, g) => s + g.minuter, 0),
    backlogg,
    antalBacklogg: backlogg.reduce((s, g) => s + g.saker.length, 0),
    backloggPoster,
    regel,
  };
  return cache;
}

// ---------- Kön för ett bolag ----------
// Det i kön som gäller ett bolag – samma saker, samma kvittensnycklar och samma räkning som Att göra, filtrerat på
// bolaget, i brådskeordningen ovan. Bolagssidans Väntar på dig och Nästa steg (src/lib/linje.ts) läser härifrån. Köns
// totaler räknas inte om: det här läser bara råmaterialet. Affärerna utan motivering räknas bland kompletteringarna,
// som i talet Väntar på mig, och veckoplanen gäller inget bolag.

export type BolagsSak = {
  /** Kön saken står i och rutans namn på Att göra. */
  ko: KoId;
  koNamn: string;
  /** En mening: vad som väntar – det Nästa steg visar när saken står först. */
  text: string;
  href: string;
  /** Kvittensnyckeln (data-klar) – samma som köns; förslagen har ingen (de räknas om av ForslagKort). */
  klar: string | null;
  /** Räknas i talet Väntar på mig (backloggen och texterna gör det inte). */
  vantar: boolean;
};

const bolagsCache = new Map<string, BolagsSak[]>();
/** Det i kön som gäller bolaget, i brådskeordning. */
export async function koFor(bolagId: string): Promise<BolagsSak[]> {
  const c = bolagsCache.get(bolagId);
  if (c) return c;
  const k = await koerna();
  const ra = k.ra;
  const rutor = new Map(k.koer.map((x) => [x.id, x]));
  const sak = (ko: KoId, text: string, href: string, klar: string | null): BolagsSak => ({
    ko,
    koNamn: rutor.get(ko)?.namn ?? ko,
    text,
    href,
    klar,
    vantar: rutor.get(ko)?.vantar ?? false,
  });
  const tesBolag = (t: { id: string; data: { innehav_id?: string } }) => t.data.innehav_id ?? t.id;
  const ut: BolagsSak[] = [];
  for (const p of ra.utlostaUtanSvar.filter((p) => tesBolag(p.tes) === bolagId))
    ut.push(sak('punkter', `Svara på den utlösta punkten ${p.namn}`, url.skriv({ typ: 'atgard', punkt: p.id }), `punkt:${p.id}`));
  for (const x of ra.rapporter.attLasa.filter((x) => x.bolag === bolagId)) ut.push(sak('rapporter', `Läs rapporten ${x.period || kortAr(x.datum)}`, x.href, `rapport:${x.id}`));
  for (const x of ra.oversyn.nu.filter((x) => x.id === bolagId))
    ut.push(sak('oversyn', `Se över tesen och målkursen – ${x.paminnelser[0].rubrik}`, skrivOversyn(x.id, x.paminnelser[0]), `oversyn:${x.id}`));
  for (const s of ra.olasta.filter((s) => (s.bolag ?? []).includes(bolagId))) ut.push(sak('sparring', `Läs Sparringpartnerns svar: ${s.rubrik}`, svarUrl(s), `sparring:${s.id}`));
  for (const x of ra.attFoljaUpp.filter((x) => x.bolagId === bolagId))
    ut.push(
      sak(
        'uppfoljning',
        x.slag === 'forvantan'
          ? `Följ upp beslutet ${kortAr(x.datum)} – förväntan passerad ${kortAr(x.forvantanDatum!)}`
          : `Följ upp beslutet ${kortAr(x.datum)} – ${HORISONT_NAMN[x.horisont!]} efter beslutet`,
        `/folj-upp/#${x.ankare}`,
        x.nyckel,
      ),
    );
  for (const x of ra.stora.filter((x) => x.bolagId === bolagId))
    ut.push(sak('utfall', `Följ upp beslutet ${kortAr(x.datum)} – stort utfall efter ${HORISONT_NAMN[x.horisont!]}`, `/folj-upp/#${x.ankare}`, x.nyckel));
  for (const b of ra.attKomplettera.filter((b) => b.bolagId === bolagId))
    ut.push(sak('komplettera', `Komplettera affären ${kortAr(b.datum)} (${b.atgard.toLowerCase()})`, url.skriv({ komplettera: b.id, ko: '1' }), `komplettera:${b.id}`));
  for (const r of ra.vantandeStudier.filter((r) => r.post.id === bolagId))
    ut.push(
      sak('forstudier', `Ditt beslut om förstudien – Claudes förslag: ${SLUTSATS[r.senast!.data.slutsats] ?? r.senast!.data.slutsats}`, `/forstudie/${r.senast!.id}/`, `pipeline:${r.post.id}`),
    );
  for (const r of ra.vantandeDjup.filter((r) => r.post.id === bolagId))
    ut.push(
      sak(
        'djupdykningar',
        `Din dom på djupdykningen – Claudes förslag: ${DJUP_SLUTSATS[r.senast!.data.slutsats] ?? r.senast!.data.slutsats}`,
        `/djupdykning/${r.senast!.id}/`,
        `pipeline:${r.post.id}`,
      ),
    );
  for (const a of ra.analysArbete.filter((a) => a.bolag === bolagId)) ut.push(sak('analyser', 'Skriv om analysen, granska och godkänn den', a.href, `analys:${a.bolag}`));
  for (const a of ra.analysOmprova.filter((a) => a.bolag === bolagId)) ut.push(sak('analyser', `Ompröva analysen – ${a.omprova}`, a.href, `analys:${a.bolag}`));
  for (const r of ra.analysDcf.filter((r) => r.post.id === bolagId))
    ut.push(sak('analyser', r.inriktning === 'salj' ? 'Spara din DCF – säljanalysen väntar på den' : 'Spara din DCF – analysutkastet väntar på den', r.dcf.href, `analysdcf:${r.post.id}`));
  for (const r of ra.djupStilla.filter((r) => r.x.id === bolagId)) ut.push(sak('djupanalys', `Avgör djupanalysen – ${r.dagar} dagar utan dom`, '/analyslista/', `pipeline:${r.x.id}`));
  for (const n of ra.nejAttFolja.filter((n) => n.x.id === bolagId))
    ut.push(
      sak(
        'nejen',
        `Följ upp nejet ${kortAr(n.x.sedan)} – kursen ${n.utv != null ? `${n.utv > 0 ? '+' : '−'}${String(Math.abs(n.utv)).replace('.', ',')} %` : 'har rört sig mycket'} sedan dess`,
        '/analysdatabank/#nejen',
        `avfardad:${n.x.id}:${n.horisont}`,
      ),
    );
  for (const p of ra.utanAtgard.filter((p) => tesBolag(p.tes) === bolagId))
    ut.push(sak('atgard', `Bestäm åtgärden i förväg för ${p.namn}`, url.skriv({ typ: 'atgard', punkt: p.id }), `punkt:${p.id}`));
  const teser = new Map(ra.d.teser.map((t) => [t.id, tesBolag(t)]));
  for (const f of ra.u.forslag.filter((f) => (f.tes ? teser.get(f.tes) === bolagId : f.bolag === bolagId)))
    ut.push(sak('forslag', `Ta ställning till förslaget ${f.id}: ${f.titel}`, '/folj-upp/#forslag', null));
  for (const t of ra.textUtkast.filter((t) => t.bolag.includes(bolagId))) ut.push(sak('texter', `Skicka, publicera eller stryk texten ${t.titel}`, t.href, `text:${t.id}`));
  for (const x of ra.oversyn.forsta.filter((x) => x.id === bolagId)) ut.push(sak('forsta', 'Gör den första översynen av tesen och målkursen', skrivOversyn(x.id), `oversyn:${x.id}`));
  for (const x of ra.bedKvar.filter((x) => x.r.id === bolagId))
    ut.push(
      sak(
        'bedomning',
        `Skriv bedömningen för ${x.portfoljNamn} – övertygelse och risk/reward`,
        url.skriv({ typ: 'bedomning', bolag: x.r.id, portfolj: x.portfolj, ko: '1' }),
        `bedomning:${x.r.id}:${x.portfolj}`,
      ),
    );
  for (const x of ra.utanMal.filter((x) => x.id === bolagId)) ut.push(sak('malkurser', 'Sätt en målkurs', `/bolag/${x.id}/#oversyn`, `malkurs:${x.id}`));
  for (const x of ra.bevStada.filter((x) => x.b.id === bolagId))
    ut.push(sak('bevakning', 'Behåll eller ta bort bolaget från bevakningslistan – ingen aktivitet på ett halvår', '/bevakningslista/', `bevakning:${x.b.id}`));
  bolagsCache.set(bolagId, ut);
  return ut;
}
