// Analyslistan och veckoplanen ur dagboken.
//
// Analyslistan: varje inlägg av typen pipeline gäller ett bolag och sätter dess steg (lista, djup, avfardad,
// investerad), prioriteten och det som hör till djupanalysen (tes, fråga, lutning, dom). Läget för ett bolag
// är det senaste inlägget per fält – så historiken står kvar i dagboken och listan visar det som gäller nu.
// Ordningen på listan: prioriteten (1 Nu, 2 Snart, 3 Sen) och inom den platsen, som räknas fram genom att
// inläggen spelas upp i tidsordning – ett nytt bolag (eller ett som kommer tillbaka, eller får ny prioritet i
// formuläret) hamnar sist i sin grupp, och en flytt (flytt: true, när jag drar ett kort på sidan) lägger kortet
// ovanför bolaget i fore, eller sist i gruppen. Flyttarnas text är sajtens: senaste raden är mitt senaste inlägg.
// Djupanalys har en egen ordning: ett bolag som tas till djupanalysen hamnar sist bland
// korten, och en flytt i djupanalysen (flytt: true med steg: djup, när jag drar ett Djupanalys-kort eller byter plats)
// lägger kortet ovanför bolaget i fore, eller sist. Ordningen är också djupdykningens kö – det första kortet först.
// Med ett klick (snabb: true, sedan 6 november 2026): knappen Djupanalys tar bolaget till Djupanalys utan formulär –
// det hamnar sist bland korten, och djupdykningen utgår från mina markeringar och frågor i förstudien i stället för
// tes och fråga. Inlägget sätter steget men är sajtens, inte mina ord (skälet på kortet står kvar); Ångra är ett
// sådant inlägg tillbaka till listan, ovanför bolaget i fore med prioriteten.
// Raderat (steg raderad, knappen radera på kortet): bolaget tas bort från listan utan att avfärdas – ett bolag som
// lagts in två gånger, eller av misstag. Raderingen är som en flytt sajtens inlägg, inte mina ord; en flytt efter
// den (Ångra, eller tillbaka under Raderade) lägger tillbaka kortet, och ett nytt inlägg med mina ord likaså.
// Veckoplanen: sedan 18 november 2026 en sida per vecka i anteckningsboken (fliken Veckoplanering,
// src/lib/veckoplanering.ts) – rutorna under en rubrik med ordet mål är målen, de andra att göra. Före det ett inlägg per
// vecka (veckoplan) med mål och att-göra. Avbockningarna (avbock) pekar på planen: på veckosidans inlägg, eller på
// veckosidans version i dagboken.
// Bilderna: skärmdumpar jag klistrat in i inläggen om ett bolag (oftast ur HOLT) – kortet visar den senaste, och ett
// skäl som bara är en bild, eller texten Holt-screen, visas som etiketten Holt-screen (skalet()).
import { getCollection } from 'astro:content';
import { data, dagStart, idag, isoVecka, kort, rentText, veckoId, type DagbokPost } from './data';
import { anteckningar, type Anteckning } from './anteckningar';
import { radHtml } from './anteckningmd';
import { VECKOPLANERING } from './flikar';
import { planUr, veckaAv } from './veckoplanering';

export type Steg = 'lista' | 'djup' | 'analys' | 'avfardad' | 'investerad' | 'raderad';

/** Flödet sedan 9 november 2026 (Eric): domen Gå vidare (dom investera) tar bolaget till Min analys (steget analys), och
 *  först köpet gör det investerat. Ett bolag i Min analys som finns i en portfölj räknas som investerat; ett bolag jag
 *  märkt Investerat från och med 7 november 2026 (domen som tidigare gjorde det direkt) men inte äger står i Min analys. */
export const ANALYS_FRAN = new Date('2026-11-07T00:00:00');

/** Sajtens inlägg om ett bolag – flyttarna, raderingarna och stegen med ett klick: de sätter platsen eller steget
 *  eller tar bort kortet, inte mina ord. */
export const arSajtens = (p: DagbokPost): boolean => Boolean(p.data.flytt) || Boolean(p.data.snabb) || p.data.steg === 'raderad';
/** Ett inlägg som sätter steget: mina inlägg och stegen med ett klick – inte flyttarna och raderingarna. */
const satterSteg = (p: DagbokPost): boolean => Boolean(p.data.steg) && !p.data.flytt && p.data.steg !== 'raderad';

/** En bild i ett av mina inlägg om bolaget – inklistrad på skrivsidan, ![…](/bilder/dagbok/…). */
export type ListBild = { src: string; alt: string; post: DagbokPost };

const BILD = /!\[([^\]\n]*)\]\((\/bilder\/dagbok\/[^)\s]+)\)/g;
/** Bilderna i ett inlägg, i textens ordning. */
export const bilderI = (p: DagbokPost): ListBild[] => [...(p.body ?? '').matchAll(BILD)].map((m) => ({ src: m[2], alt: m[1], post: p }));

/**
 * Etiketten för ett skäl som är en skärmdump ur HOLT – idén kommer från en HOLT-screen. Skrivsidan fyller i samma
 * text när en bild läggs in på analyslistan utan egna ord (src/pages/dagbok/skriv.astro, ordForBild).
 */
export const HOLT_SCREEN = 'Holt-screen';

/**
 * Ett inlägg vars skäl är en HOLT-screen: texten är just Holt-screen (hur den än skrivs) – eller bara bilder när
 * bolaget lades på listan (steget lista); en bild utan ord i djupanalysen eller vid ett avfärdande är något annat.
 */
export function arHoltScreen(p: DagbokPost): boolean {
  const ord = rentText(p.rendered?.html ?? '');
  if (!ord) return (!p.data.steg || p.data.steg === 'lista') && bilderI(p).length > 0;
  return ord.toLowerCase().replace(/[^a-zåäö]/g, '') === 'holtscreen';
}

/**
 * Skälet på kortet: mina ord ur det senaste inlägget, kortade till max tecken – eller etiketten Holt-screen när
 * skälet är en skärmdump ur HOLT (arHoltScreen). Etiketten är sajtens och visas inte som ett citat.
 */
export function skalet(x: ListPost, max = 180): { text: string; holt: boolean } {
  if (arHoltScreen(x.senaste)) return { text: HOLT_SCREEN, holt: true };
  const t = rentText(x.senaste.rendered?.html ?? '').replace(/\s+/g, ' ');
  return { text: t.length > max ? t.slice(0, max - 10).replace(/\s+\S*$/, '') + ' …' : t, holt: false };
}

/** Raden under bilden när den visas stor: bolaget, Holt-screen när det är en, och dagen för inlägget. */
export function bildRubrik(x: ListPost, bild: ListBild | undefined = x.bilder[0]): string {
  if (!bild) return '';
  return [x.namn, arHoltScreen(bild.post) ? HOLT_SCREEN : null, kort(bild.post.data.datum)].filter(Boolean).join(' · ');
}

export type ListPost = {
  id: string;
  namn: string;
  /** Bolaget som det står i inläggen (innehavets id, annars namnet) – det sidan skickar när kortet flyttas. */
  bolag: string;
  /** Innehav i någon portfölj just nu. */
  innehav: boolean;
  steg: Steg;
  prioritet: number | null;
  /** Platsen på listan inom prioriteten – lägre först (bara meningsfull för bolag på listan). */
  plats: number;
  /** Platsen bland Djupanalys-korten – lägre först (bara meningsfull för bolag i djupanalysen). */
  djupPlats: number;
  tes: string | null;
  fraga: string | null;
  lutning: string | null;
  dom: string | null;
  vaknar: string | null;
  /** Senaste inlägget med mina ord – flyttarna, raderingarna och stegen med ett klick räknas inte. */
  senaste: DagbokPost;
  /** Bolaget kom till Djupanalys med ett klick, utan tes och fråga i samma steg: djupdykningen utgår från mina
   *  markeringar och frågor i förstudien (bara för bolag i djupanalysen). */
  medEttKlick: boolean;
  /** Raderingen, när bolaget är raderat från listan (steget raderad). */
  radering: DagbokPost | null;
  /** När bolaget kom in på listan första gången. */
  forst: Date;
  /** När steget sattes (för ett raderat bolag: när det raderades). */
  sedan: Date;
  /** Mina inlägg om bolaget på listan, äldst först – utan flyttarna och raderingarna. */
  inlagg: DagbokPost[];
  /** Bilderna i mina inlägg om bolaget, senaste inlägget först – kortet visar den första. */
  bilder: ListBild[];
};

/** Äldst först: dagen inlägget gäller, sedan när det skrevs, sedan filnamnet (två inlägg samma minut får -2, -3). */
const aldstForst = (a: DagbokPost, b: DagbokPost) =>
  a.data.datum.getTime() - b.data.datum.getTime() || a.data.skriven.getTime() - b.data.skriven.getTime() || a.id.localeCompare(b.id);

const SVENSKA: Record<string, string> = { å: 'a', ä: 'a', ö: 'o', é: 'e', ü: 'u' };
/** Bolagets id på listan: innehavets id när det är ett, annars namnet i gemener med bindestreck (som agenterna skriver det). */
export function listId(namn: string): string {
  return namn
    .toLowerCase()
    .replace(/[åäöéü]/g, (c) => SVENSKA[c])
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

/**
 * Namnet som det visas: ett namn skrivet helt i versaler ("AMAZON", "BOOKING HOLDINGS") skrivs som de andra
 * ("Amazon", "Booking Holdings"). Korta namn i versaler som är bolagets egen form (AECOM, CBIZ) och ord med siffror
 * eller tecken (SS&C, 3M) står kvar, liksom korta ord först och sist i namnet – oftast förkortningar och bolagsformer
 * (NCC, AB, ASA) – medan korta ord mitt i namnet är vanliga ord ("VOLVO CAR AB" → "Volvo Car AB"). Inläggen i
 * dagboken ändras inte – det är bara visningen.
 */
const BOLAGSFORMER = new Map([
  ['INC', 'Inc'],
  ['LTD', 'Ltd'],
  ['CO', 'Co'],
]);
export function visatNamn(namn: string): string {
  if (/\p{Ll}/u.test(namn) || !/\p{Lu}/u.test(namn)) return namn;
  const ord = namn.trim().split(/\s+/);
  if (ord.length === 1 && namn.length < 6) return namn;
  return ord
    .map((o, i) => {
      if (/[^\p{L}]/u.test(o)) return o;
      if (BOLAGSFORMER.has(o)) return BOLAGSFORMER.get(o)!;
      if (o.length <= 3 && (i === 0 || i === ord.length - 1 || !/[AEIOUYÅÄÖ]/u.test(o))) return o;
      return o.charAt(0) + o.slice(1).toLocaleLowerCase('sv');
    })
    .join(' ');
}

let cache: ListPost[] | null = null;

/** Läget per bolag på analyslistan. */
export async function analyslista(): Promise<ListPost[]> {
  if (cache) return cache;
  const d = await data();
  const innehavIds = new Set(d.innehav.filter((i) => !i.data.salt).map((i) => i.data.bolag_id));
  const namnFor = (id: string) => d.innehav.find((i) => i.data.bolag_id === id)?.data.bolag ?? d.teser.find((t) => t.id === id || t.data.innehav_id === id)?.data.bolag ?? id;
  const per = new Map<string, DagbokPost[]>();
  const namnet = new Map<string, string>();
  // Platserna på listan: inläggen spelas upp i tidsordning (se överst). ordning håller bolagen på listan, alla
  // prioriteter i en följd – sidan grupperar efter prioritet och behåller följden inom gruppen.
  const ordning: string[] = [];
  // Djupanalysens ordning: bolagen i djupanalysen, i kortens ordning.
  const djupOrdning: string[] = [];
  const prioNu = new Map<string, number>();
  for (const p of d.dagbok.filter((p) => p.data.typ === 'pipeline' && p.data.bolag[0]).sort(aldstForst)) {
    const id = innehavIds.has(p.data.bolag[0]) || d.innehav.some((i) => i.data.bolag_id === p.data.bolag[0]) ? p.data.bolag[0] : listId(p.data.bolag[0]);
    per.set(id, [...(per.get(id) ?? []), p]);
    if (!namnet.has(id) || (p.data.bolag[0] !== id && !arSajtens(p))) namnet.set(id, p.data.bolag[0]);

    const forra = prioNu.get(id);
    if (p.data.prioritet != null) prioNu.set(id, p.data.prioritet);
    if (!p.data.steg) continue;
    const k = djupOrdning.indexOf(id);
    if (p.data.steg !== 'djup') {
      if (k >= 0) djupOrdning.splice(k, 1);
    } else if (p.data.flytt) {
      if (k >= 0) djupOrdning.splice(k, 1);
      const j = p.data.fore ? djupOrdning.indexOf(p.data.fore) : -1;
      if (j >= 0) djupOrdning.splice(j, 0, id);
      else djupOrdning.push(id);
    } else if (k < 0) {
      djupOrdning.push(id);
    }
    const i = ordning.indexOf(id);
    if (p.data.steg !== 'lista') {
      if (i >= 0) ordning.splice(i, 1);
    } else if (p.data.flytt || (p.data.snabb && p.data.fore)) {
      if (i >= 0) ordning.splice(i, 1);
      const j = p.data.fore ? ordning.indexOf(p.data.fore) : -1;
      if (j >= 0) ordning.splice(j, 0, id);
      else ordning.push(id);
    } else if (i < 0) {
      ordning.push(id);
    } else if (p.data.prioritet != null && p.data.prioritet !== forra) {
      ordning.splice(i, 1);
      ordning.push(id);
    }
  }
  const ut: ListPost[] = [];
  for (const [id, alla] of per) {
    // Mina inlägg – flyttarna sätter bara prioriteten och platsen, raderingarna tar bort kortet.
    const egna = alla.filter((p) => !arSajtens(p));
    const inlagg = egna.length ? egna : alla;
    const senaste = inlagg.at(-1)!;
    const sist = <K extends 'tes' | 'fraga' | 'lutning' | 'dom' | 'vaknar'>(k: K) => [...inlagg].reverse().find((p) => p.data[k] != null)?.data[k] ?? null;
    const prioritet = [...alla].reverse().find((p) => p.data.prioritet != null)?.data.prioritet ?? null;
    // Steget: mitt senaste inlägg med ett steg – eller ett steg med ett klick, när det kom senare.
    const egetSteg = [...alla].reverse().find(satterSteg) ?? senaste;
    // Raderat: en radering efter mitt senaste steg, som ingen flytt tillbaka till listan (Ångra, tillbaka) kommit efter.
    const sistaRadering = [...alla].reverse().find((p) => p.data.steg === 'raderad');
    const radering =
      sistaRadering && aldstForst(sistaRadering, egetSteg) > 0 && !alla.some((p) => p.data.flytt && p.data.steg === 'lista' && aldstForst(p, sistaRadering) > 0)
        ? sistaRadering
        : null;
    const stegPost = radering ?? egetSteg;
    const satt = (radering ? 'raderad' : (egetSteg.data.steg ?? 'lista')) as Steg;
    const ags = innehavIds.has(id);
    const steg: Steg =
      satt === 'analys' && ags ? 'investerad' : satt === 'investerad' && !ags && dagStart(stegPost.data.datum) >= ANALYS_FRAN ? 'analys' : satt;
    // Ett nytt steg nollställer domen och lutningen från det förra varvet i djupanalysen.
    const efterSteg = inlagg.filter((p) => aldstForst(p, stegPost) >= 0);
    // Med ett klick: steget sattes av knappen, och inget inlägg med mina ord om tes eller fråga har kommit efter.
    const medEttKlick = steg === 'djup' && Boolean(stegPost.data.snabb) && !efterSteg.some((p) => p.data.tes != null || p.data.fraga != null);
    const sistEfter = <K extends 'lutning' | 'dom'>(k: K) => [...efterSteg].reverse().find((p) => p.data[k] != null)?.data[k] ?? null;
    const plats = ordning.indexOf(id);
    const djupPlats = djupOrdning.indexOf(id);
    ut.push({
      id,
      namn: visatNamn(namnFor(id) === id ? (namnet.get(id) ?? id) : namnFor(id)),
      bolag: senaste.data.bolag[0],
      innehav: innehavIds.has(id),
      steg,
      prioritet,
      plats: plats >= 0 ? plats : Number.MAX_SAFE_INTEGER,
      djupPlats: djupPlats >= 0 ? djupPlats : Number.MAX_SAFE_INTEGER,
      tes: (sist('tes') as string | null) ?? null,
      fraga: (sist('fraga') as string | null) ?? null,
      lutning: steg === 'djup' ? ((sistEfter('lutning') as string | null) ?? null) : ((sist('lutning') as string | null) ?? null),
      dom: steg === 'djup' ? ((sistEfter('dom') as string | null) ?? null) : ((sist('dom') as string | null) ?? null),
      vaknar: (sist('vaknar') as string | null) ?? null,
      senaste,
      medEttKlick,
      radering,
      forst: dagStart(inlagg[0].data.datum),
      sedan: dagStart(stegPost.data.datum),
      inlagg,
      bilder: [...inlagg].reverse().flatMap(bilderI),
    });
  }
  cache = ut;
  return ut;
}

/** Listan i visningsordning: prioritet 1 först, inom samma prioritet platsen (se analyslista()). */
export function paListan(alla: ListPost[]): ListPost[] {
  return alla.filter((x) => x.steg === 'lista').sort((a, b) => (a.prioritet ?? 9) - (b.prioritet ?? 9) || a.plats - b.plats);
}
/** Djupanalysen i kortens ordning (se analyslista()) – den jag satt, annars det som kom dit först först. */
export function iDjupanalys(alla: ListPost[]): ListPost[] {
  return alla.filter((x) => x.steg === 'djup').sort((a, b) => a.djupPlats - b.djupPlats || a.sedan.getTime() - b.sedan.getTime());
}
/** Avfärdade bolag – databasen: senast avfärdat först. */
export function avfardade(alla: ListPost[]): ListPost[] {
  return alla.filter((x) => x.steg === 'avfardad').sort((a, b) => b.sedan.getTime() - a.sedan.getTime());
}
/** Min analys: bolagen jag dömt Gå vidare och skriver eller har godkänt analysen för, men inte köpt – äldst först. */
export function iAnalys(alla: ListPost[]): ListPost[] {
  return alla.filter((x) => x.steg === 'analys').sort((a, b) => a.sedan.getTime() - b.sedan.getTime());
}

export function investerade(alla: ListPost[]): ListPost[] {
  return alla.filter((x) => x.steg === 'investerad').sort((a, b) => b.sedan.getTime() - a.sedan.getTime());
}
/** Raderade bolag – borttagna från listan utan att avfärdas: senast raderat först. */
export function raderade(alla: ListPost[]): ListPost[] {
  return alla.filter((x) => x.steg === 'raderad').sort((a, b) => b.sedan.getTime() - a.sedan.getTime());
}

// ---------- Veckoplanen ----------

/** En punkt i veckoplanen: texten (den en avbockning pekar på), texten som HTML och om den är klar. */
export type PlanPunkt = { text: string; html: string; klar: boolean };
export type Plan = {
  /** Inlägget avbockningarna pekar på: veckoplanens inlägg, eller den senaste versionen av veckosidan i anteckningsboken. */
  post: DagbokPost;
  vecka: string;
  /** Var planen står: i anteckningsboken (sedan 18 november 2026) eller i ett inlägg av typen veckoplan. */
  kalla: 'anteckning' | 'veckoplan';
  /** Veckosidan i anteckningsboken – för en plan där. */
  href: string | null;
  mal: PlanPunkt[];
  gora: PlanPunkt[];
};

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escText = (t: string) => t.replace(/[&<>"']/g, (c) => ESC[c]);

/** Veckoplanen för en vecka ("2026-V44"), med avbockningarna: veckosidan i anteckningsboken (den senast ändrade sidan i
 *  fliken Veckoplanering vars dag ligger i veckan), annars det senaste inlägget av typen veckoplan för veckan. Finns båda
 *  gäller den senast skrivna. */
export async function veckoplan(vecka: string): Promise<Plan | null> {
  const d = await data();
  const post = d.dagbok.filter((p) => p.data.typ === 'veckoplan' && p.data.vecka === vecka).sort(aldstForst).at(-1) ?? null;
  const sida =
    (await anteckningar())
      .filter((a) => a.flikar.includes(VECKOPLANERING) && veckaAv(a.datum.toISOString().slice(0, 10)) === vecka)
      .sort((x, y) => y.andrad.getTime() - x.andrad.getTime())[0] ?? null;
  const sidPost = sida ? (d.dagbok.find((p) => p.id === sida.inlagg) ?? null) : null;
  if (sida && sidPost && (!post || sida.andrad.getTime() >= post.data.skriven.getTime())) {
    // Rutorna i den senaste versionen – och en avbockning på startsidan eller veckosidan efter den versionen går före.
    const versioner = new Set(sida.versioner.map((v) => v.inlagg));
    const avbock = d.dagbok.filter((p) => p.data.typ === 'avbock' && versioner.has(String(p.data.avser ?? ''))).sort(aldstForst);
    const efter = sida.andrad.getTime();
    const med = (x: { text: string; klar: boolean }): PlanPunkt => {
      const senaste = avbock.filter((p) => p.data.klart === x.text.slice(0, 300) && p.data.skriven.getTime() > efter).at(-1);
      return { text: x.text, html: radHtml(x.text), klar: senaste ? !senaste.data.angrad : x.klar };
    };
    const { mal, gora } = planUr(sida.text);
    return { post: sidPost, vecka, kalla: 'anteckning', href: `/anteckningar/?bolag=${VECKOPLANERING}&sida=${sida.id}`, mal: mal.map(med), gora: gora.map(med) };
  }
  if (!post) return null;
  // Det senaste inlägget per punkt gäller: en avbockning, eller en ångrad avbockning (angrad) som tar tillbaka den.
  const avbock = d.dagbok.filter((p) => p.data.typ === 'avbock' && p.data.avser === post.id).sort(aldstForst);
  const med = (text: string): PlanPunkt => {
    const senaste = avbock.filter((p) => p.data.klart === text).at(-1);
    return { text, html: escText(text), klar: Boolean(senaste && !senaste.data.angrad) };
  };
  return { post, vecka, kalla: 'veckoplan', href: null, mal: post.data.mal.map(med), gora: post.data.gora.map(med) };
}

/** Veckosidans text med avbockningarna efter den senaste versionen – det jag bockat av på startsidan eller veckosidan
 *  står som bockat när sidan öppnas i anteckningsboken, så att nästa version inte tar bort det. Bara rutorna ändras;
 *  orden står som jag skrev dem. Andra anteckningar: texten som den är. */
export async function medAvbockningar(a: Anteckning): Promise<string> {
  if (!a.flikar.includes(VECKOPLANERING)) return a.text;
  const d = await data();
  const versioner = new Set(a.versioner.map((v) => v.inlagg));
  const efter = a.andrad.getTime();
  const avbock = d.dagbok
    .filter((p) => p.data.typ === 'avbock' && versioner.has(String(p.data.avser ?? '')) && p.data.skriven.getTime() > efter)
    .sort(aldstForst);
  if (!avbock.length) return a.text;
  return a.text
    .split('\n')
    .map((r) => {
      const m = r.match(/^(\s*[-*+]\s+\[)( |x|X)(\]\s+)(.*)$/);
      if (!m) return r;
      const senaste = avbock.filter((p) => p.data.klart === m[4].trim().slice(0, 300)).at(-1);
      return senaste ? `${m[1]}${senaste.data.angrad ? ' ' : 'x'}${m[3]}${m[4]}` : r;
    })
    .join('\n');
}

/** Veckan i dag (ISO), "2026-V44". */
export function dennaVecka(nu: Date = idag()): string {
  const { ar, vecka } = isoVecka(nu);
  return veckoId(ar, vecka);
}

/** Dagboksinläggen som gäller en vecka, äldst först. */
export async function veckansInlagg(vecka: string): Promise<DagbokPost[]> {
  const d = await data();
  return d.dagbok.filter((p) => dennaVecka(dagStart(p.data.datum)) === vecka).sort(aldstForst);
}
