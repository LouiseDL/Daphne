// Anteckningsboken i webbläsaren (sidan /anteckningar/, sedan 17 november 2026) – som en anteckningsbok i OneNote.
// Överst flikarna: Alla och bolagen jag har öppna, i var sin färg. Till vänster bolagslistan – sökbar och uppdelad på
// portföljerna, analyslistan, bevakningslistan, de sålda och övriga – i mitten bolagets sidor (anteckningarna, senaste
// först) i flikens färgton och till höger den öppna sidan. Bokens data byggs i src/lib/anteckningsbok.ts och bäddas in
// på sidan; texten hämtas när en sida öppnas (/anteckningar/<id>.json) och sökningens text när jag söker
// (/anteckningar/sok.json).
//
// Flikarna: ett bolag får en flik när jag öppnar det, högst åtta – är de fler stängs den jag använt minst nyligen och
// som inte är fäst. Färgen följer bolaget: den sparas när bolaget först får en flik och byts bara om två öppna flikar
// annars skulle få samma färg. Flikarna, färgerna, de öppna grupperna och den senaste sidan per flik sparas i
// webbläsaren (noterat-bok) – inte på sajten, så de kan skilja mellan datorn och mobilen.
//
// Flikarna för det som inte är bolag (sedan 18 november 2026, src/lib/flikar.ts) står överst i listan till vänster:
// Allmänt, Veckoplanering, Analytikermöten, Breda tankar och mina egna, och + Ny flik skapar en – den ligger i
// webbläsaren (noterat-bok.egna) tills en sida i den sparats. I Veckoplanering är + Ny sida + Ny vecka: en sida för
// veckan med mallen för mål och att göra (src/lib/veckoplanering.ts). Fliken Analyser har mina analyser i
// Analysdatabanken (sidorna analys-<bolag>, också först under bolaget): de skrivs om i analysrutan
// (src/lib/analysruta.ts), som står som sidan i stället för anteckningsrutan och sparar en ny version när jag går vidare.
//
// Adressen säger vad som visas – ?bolag=<id>&sida=<anteckningens id>, där bolag=alla är alla anteckningar, bolag=-
// Allmänt (de utan bolag och flik) och bolag=flik-… en flik – så att Bakåt fungerar och en länk öppnar boken på rätt
// flik och sida; ?ny=1 öppnar rutan för en ny anteckning. På datorn visas de tre delarna bredvid varandra, på mobilen en i taget: bolagen, sidorna, sidan.
//
// Sidan till höger är på datorn själva redigeraren, som i OneNote (sedan 17 november 2026): rutan (src/lib/anteckna.ts,
// AnteckningRuta i läget an-ram--sida) står öppen med verktygsraden överst, rubriken och texten – och sidan sparas när
// jag går till en annan sida eller flik, efter en minut utan att jag skrivit, när fliken i webbläsaren döljs och med
// Spara eller Ctrl+S. Varje sparning är en ny version, som förut. + Ny sida lägger till en Namnlös sida (ett utkast i
// webbläsaren, noterat-bok.nya) som blir en anteckning när den sparats; lämnas den tom försvinner den. På mobilen visas
// sidan att läsa, och Ändra och + Ny sida öppnar skrivläget (anteckning:ladda och oppnaRuta). Det jag sparar eller tar
// bort syns direkt – ur kvittensen i webbläsaren – tills sajten byggts om.
import { anteckningar as kopplaRutorna, kvitton, oppnaRuta, nyttId, SORT_NAMN, type Falt, type Sort, type Mall } from './anteckna';
import { anteckningHtml, utanRubrikrad, rubrikUr, renText as renMd } from './anteckningmd';
import { norm } from './bolagsmatch';
import { arFlik, flikIdFor, namnUrId, VECKOPLANERING, ANALYSER, analysSida } from './flikar';
import { ONEPAGER_FLIK as ONEPAGERS } from './onepagertext';
import { kopplaAnalysRuta, sparadNu, arEgen, sidaFor, type AnalysData, type Analysruta } from './analysruta';
import { egenSida, arEgenSida } from './egenanalys';
import { veckaAv, nastaVecka, veckoMall, veckoNr, veckoSpann, rutor as rutorI } from './veckoplanering';
import type { Bok, BokAnalys, BokBolag, BokEgen, BokOnepager, BokSida } from './anteckningsbok';

type Bolag = BokBolag & { ny?: boolean };
type Svar = { slag: string; status: string; klass: string; rubrik: string; href: string; datum: string; html: string };
type Sidan = BokSida & { namn: Record<string, string>; html: string; falt: Falt; skriven: string; borttagen?: string; svar: Svar[]; versioner: { meta: string; html: string }[] };
type Flik = { id: string; fast?: boolean; tid: number };
/** En ny sida som inte sparats än – med mallen när den har en (en ny vecka i Veckoplanering). */
type Ny = { id: string; sektion: string; bolag: { id: string; namn: string; ny?: boolean }[]; tid: number; mall?: Mall };
/** En flik jag skapat med + Ny flik i den här webbläsaren – den finns på sajten när en sida i den sparats. */
type Egen = { id: string; namn: string; tid: number };
type Lage = { flikar: Flik[]; farger: Record<string, number>; grupper: Record<string, boolean>; sida: Record<string, string>; senast?: string; baraMed?: boolean; nya?: Ny[]; egna?: Egen[] };
/** En sida i listan: en anteckning, en ny sida (utkast), en analys i Analysdatabanken (analys, id analys-<bolag>) eller
 *  en egen analys ur Drive (egen, id egen-<analysens id>, src/lib/egenanalys.ts). */
type Sida = BokSida & { utkast?: true; analys?: BokAnalys & { nu?: true }; egen?: BokEgen & { nu?: true } };
/** En flik i listan till vänster: antalet sidor nu, och om den är fast (alltid med) eller bara finns i webbläsaren än. */
type FlikRad = { id: string; namn: string; antal: number; fast: boolean; egen: boolean };

const ALLA = 'alla';
const UTAN = '-';
const MAX_FLIKAR = 8;
const FARGER = 9;
const LAGRING = 'noterat-bok';
const VISA_FORST = 300;
const SORTER: Sort[] = ['tanke', 'spontan', 'mote', 'kvartal', 'analys'];
const MAN = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
const MANAD = ['Januari', 'Februari', 'Mars', 'April', 'Maj', 'Juni', 'Juli', 'Augusti', 'September', 'Oktober', 'November', 'December'];
const BOLAG_ID = /^[a-z0-9][a-z0-9-]*$/;
const SIDA_ID = /^(an-[a-z0-9]{6,24}|analys-[a-z0-9][a-z0-9-]{0,59}|egen-[a-z0-9][a-z0-9-]{0,99})$/;
/** En analys – i Analysdatabanken (analys-<bolag>) eller en egen ur Drive (egen-<id>) – med analysrutan i stället för
 *  anteckningens. */
const arAnalys = (id: string | null): id is string => Boolean(id && (id.startsWith('analys-') || arEgenSida(id)));
// Nålen på en fäst flik.
const NAL =
  '<svg class="bok-nal" viewBox="0 0 16 16" aria-hidden="true"><path d="M9.8 1.2 14.8 6.2 13.4 7.6 12.3 7.2 9.6 9.9 10 13 8.6 14.4 5.6 11.4 2.2 14.8 1.2 13.8 4.6 10.4 1.6 7.4 3 6 6.1 6.4 8.8 3.7 8.4 2.6Z"/></svg>';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const kortAr = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${MAN[m - 1]} ${y}`;
};
const manad = (ym: string) => `${MANAD[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
const renText = (md: string) => renMd(md).replace(/\s+/g, ' ').trim();
const UTKAST = 'noterat-anteckning-utkast:id:';
const idagIso = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const utdrag = (s: string, n = 140) => (s.length > n ? `${s.slice(0, n - 1).replace(/\s+\S*$/, '')} …` : s);
const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

function las<T>(nyckel: string, reserv: T): T {
  try {
    const v = localStorage.getItem(nyckel);
    return v ? (JSON.parse(v) as T) : reserv;
  } catch {
    return reserv;
  }
}
function skriv(nyckel: string, v: unknown) {
  try {
    localStorage.setItem(nyckel, JSON.stringify(v));
  } catch {
    /* privat läge: inget sparas i webbläsaren */
  }
}

export function anteckningsbok(): void {
  const rot = document.querySelector<HTMLElement>('[data-bok]');
  if (!rot) return;
  let bok: Bok;
  try {
    bok = JSON.parse(rot.querySelector('script[data-bok-data]')?.textContent ?? '') as Bok;
  } catch {
    return;
  }
  const $ = <T extends Element>(s: string) => rot.querySelector<T>(s)!;
  const flikarEl = $<HTMLElement>('[data-bok-flikar]');
  const rutor = $<HTMLElement>('[data-bok-rutor]');
  const bolagSok = $<HTMLInputElement>('[data-bok-bolagsok]');
  const baraMed = $<HTMLInputElement>('[data-bok-bara]');
  const bolagLista = $<HTMLElement>('[data-bok-bolaglista]');
  const sektionEl = $<HTMLElement>('[data-bok-sektion]');
  const sektionLankar = $<HTMLElement>('[data-bok-sektionlankar]');
  const sidSokEl = $<HTMLInputElement>('[data-bok-sidsok]');
  const sortEl = $<HTMLSelectElement>('[data-bok-sort]');
  const sidordel = $<HTMLElement>('[data-bok-sidordel]');
  const sidLista = $<HTMLElement>('[data-bok-sidlista]');
  const borttagnaEl = $<HTMLElement>('[data-bok-borttagna]');
  const sidanFore = $<HTMLElement>('[data-bok-sidan-fore]');
  const sidanTillagg = $<HTMLElement>('[data-bok-tillagg]');
  const bak1 = $<HTMLAnchorElement>('[data-bok-bak1]');
  const ram = document.getElementById('anteckning-ny');
  const form = ram?.querySelector<HTMLFormElement>('form[data-an-ruta]') ?? null;
  const smal = matchMedia('(max-width: 899px)');

  // Rutan, och knapparna Ta bort och Återställ (src/lib/anteckna.ts).
  kopplaRutorna();
  // På datorn är rutan sidan till höger (an-ram--sida); på mobilen öppnas den som skrivläget.
  const satLage = () => {
    // Analysrutan (src/components/AnalysRuta.astro) står som sidan på datorn och öppnas som skrivläget på mobilen.
    const abR = document.getElementById('analys-ruta');
    if (abR) {
      abR.classList.toggle('an-ram--sida', !smal.matches);
      abR.dataset.anStangbar = smal.matches ? 'ja' : 'nej';
      if (smal.matches) abR.hidden = true;
    }
    if (!ram) return;
    const pa = !smal.matches;
    ram.classList.toggle('an-ram--sida', pa);
    ram.dataset.anStangbar = pa ? 'nej' : 'ja';
    if (pa) {
      ram.classList.remove('an-ram--stor', 'an-ram--kompakt');
      ram.style.top = '';
      ram.style.height = '';
      document.documentElement.classList.remove('an-skrivlage');
    } else ram.hidden = true;
  };
  satLage();

  // ------------------------------------------------------------ Läget i webbläsaren
  const lage: Lage = { flikar: [], farger: {}, grupper: {}, sida: {}, ...las<Partial<Lage>>(LAGRING, {}) };
  lage.flikar = (lage.flikar ?? []).filter((f) => f && (f.id === UTAN || BOLAG_ID.test(f.id)));
  lage.nya = (lage.nya ?? []).filter((n) => n && SIDA_ID.test(n.id));
  lage.egna = (lage.egna ?? []).filter((e) => e && arFlik(e.id) && e.namn);
  const sparaLage = () => skriv(LAGRING, lage);

  // ------------------------------------------------------------ Registret: bygget och det jag sparat efter det
  const namn: Record<string, string> = { ...bok.namn };
  const bolagen = new Map<string, Bolag>(bok.bolag.map((b) => [b.id, { ...b }]));
  const byggda = new Map(bok.sidor.map((s) => [s.id, s]));
  let sidor: Sida[] = [];
  // Titlarna på sidorna medan jag skriver (anteckning:utkast) – en ny sida heter Namnlös sida tills den har en.
  const utkastTitlar = new Map<string, string>();
  const utkastTitel = (id: string) => {
    const reserv = lage.nya?.find((n) => n.id === id)?.mall?.titel || 'Namnlös sida';
    if (utkastTitlar.has(id)) return utkastTitlar.get(id) || reserv;
    const u = las<{ titel?: string; text?: string } | null>(UTKAST + id, null);
    return (u && (u.titel?.trim() || rubrikUr(u.text ?? ''))) || reserv;
  };
  let kv: ReturnType<typeof kvitton> = {};
  let nuSparade = new Set<string>();
  const slaIhop = () => {
    kv = kvitton();
    const per = new Map(byggda);
    nuSparade = new Set();
    for (const [id, k] of Object.entries(kv)) {
      if (k.borttagen) {
        per.delete(id);
        continue;
      }
      const f = k.falt;
      if (!f) continue;
      const fanns = byggda.get(id);
      if (fanns && f.inlagg && fanns.inlagg === f.inlagg) continue;
      // En flik heter som den senast sparades.
      for (const b of f.bolag) if (arFlik(b)) namn[b] = f.bolagsnamn?.[b] ?? namn[b] ?? namnUrId(b);
      else if (!namn[b] && !bolagen.has(b)) namn[b] = f.bolagsnamn?.[b] ?? b;
      per.set(id, {
        id,
        titel: f.titel,
        sort: f.sort,
        datum: f.datum,
        bolag: f.bolag,
        andrad: f.andrad ?? k.tid,
        inlagg: f.inlagg ?? '',
        utdrag: utdrag(renText(utanRubrikrad(f.text, f.titel))),
        ...(f.prova ? { vantar: true as const } : {}),
        ...(fanns?.svar ? { svar: fanns.svar } : {}),
        ...(f.bolag.includes(VECKOPLANERING) ? { vecka: veckaAv(f.datum), rutor: ((r) => [r.klara, r.alla] as [number, number])(rutorI(f.text)) } : {}),
      });
      nuSparade.add(id);
    }
    // De nya sidorna som inte sparats än – en som sparats eller tagits bort är ingen ny sida längre.
    const fore = lage.nya?.length ?? 0;
    lage.nya = (lage.nya ?? []).filter((n) => !per.has(n.id) && !kv[n.id]);
    if (lage.nya.length !== fore) sparaLage();
    const nya: Sida[] = lage.nya.map((n) => {
      const u = las<{ sort?: Sort; datum?: string } | null>(UTKAST + n.id, null);
      const datum = u?.datum || n.mall?.datum || idagIso();
      return {
        id: n.id,
        titel: utkastTitel(n.id),
        sort: (u?.sort ?? n.mall?.sort ?? 'tanke') as Sort,
        datum,
        bolag: n.bolag.map((b) => b.id),
        andrad: new Date(n.tid).toISOString(),
        inlagg: '',
        utdrag: '',
        utkast: true,
        ...(n.bolag.some((b) => b.id === VECKOPLANERING) ? { vecka: veckaAv(datum) } : {}),
      };
    });
    for (const n of lage.nya) for (const b of n.bolag) if (!namn[b.id] && !bolagen.has(b.id)) namn[b.id] = b.namn;
    sidor = [...nya, ...per.values()].sort((a, b) => b.datum.localeCompare(a.datum) || b.andrad.localeCompare(a.andrad));
    // Antalet sidor per bolag – och ett bolag som bara finns i det jag sparat nu står under Övrigt tills bygget. Flikarna
    // räknas för sig (flikarNu).
    const antal = new Map<string, number>();
    for (const s of sidor) for (const b of s.bolag) antal.set(b, (antal.get(b) ?? 0) + 1);
    for (const b of bolagen.values()) b.antal = antal.get(b.id) ?? 0;
    for (const [id, n] of antal) if (!arFlik(id) && !bolagen.has(id)) bolagen.set(id, { id, namn: namn[id] ?? id, grupper: ['ovrigt'], antal: n, ny: true });
    // En egen flik som finns på sajten (en sida i den sparades och sajten byggdes om) behöver inte stå kvar i webbläsaren.
    const foreEgna = lage.egna?.length ?? 0;
    lage.egna = (lage.egna ?? []).filter((e) => !bok.flikar.some((f) => f.id === e.id));
    if (lage.egna.length !== foreEgna) sparaLage();
    flikCache = null;
    byggAnalyser();
  };
  /** Analyserna i fliken Analyser, senast ändrad först – med det jag sparat nu: en sida per bolag i Analysdatabanken och
   *  en per egen analys ur Drive (src/lib/egenanalys.ts). */
  let analysSidor: Sida[] = [];
  const byggAnalyser = () => {
    const banken = bok.analyser.map((a): Sida => {
      const nu = sparadNu(analysSida(a.bolag));
      return {
        id: analysSida(a.bolag),
        titel: `${a.namn}: min analys`,
        sort: 'analys',
        datum: nu ? idagIso() : a.datum,
        bolag: [a.bolag],
        andrad: nu ? nu.tid : a.andrad,
        inlagg: '',
        utdrag: '',
        analys: { ...a, ...(nu ? { nu: true as const } : {}) },
      };
    });
    const egna = (bok.egna ?? []).map((e): Sida => {
      const nu = sparadNu(egenSida(e.id));
      return {
        id: egenSida(e.id),
        titel: e.titel,
        sort: 'analys',
        datum: nu ? idagIso() : e.datum,
        bolag: [e.bolag],
        andrad: nu ? nu.tid : e.andrad,
        inlagg: '',
        utdrag: '',
        egen: { ...e, ...(nu ? { nu: true as const } : {}) },
      };
    });
    analysSidor = [...banken, ...egna].sort((x, y) => y.andrad.localeCompare(x.andrad));
  };
  /** Flikarna nu: de fasta, de jag skapat här och de som en sida jag sparat nu står i – med antalet sidor. */
  let flikCache: FlikRad[] | null = null;
  const flikarNu = (): FlikRad[] => {
    if (flikCache) return flikCache;
    const antal = new Map<string, number>();
    for (const x of sidor) for (const b of x.bolag) if (arFlik(b)) antal.set(b, (antal.get(b) ?? 0) + 1);
    const ut = new Map<string, FlikRad>();
    for (const f of bok.flikar) ut.set(f.id, { id: f.id, namn: namn[f.id] ?? f.namn, antal: antal.get(f.id) ?? 0, fast: Boolean(f.fast), egen: false });
    for (const e of lage.egna ?? []) if (!ut.has(e.id)) ut.set(e.id, { id: e.id, namn: e.namn, antal: antal.get(e.id) ?? 0, fast: false, egen: true });
    for (const [id, n] of antal) if (!ut.has(id)) ut.set(id, { id, namn: namn[id] ?? namnUrId(id), antal: n, fast: false, egen: false });
    const alla = [...ut.values()];
    flikCache = [...alla.filter((f) => f.fast), ...alla.filter((f) => !f.fast).sort((a, b) => a.namn.localeCompare(b.namn, 'sv'))];
    return flikCache;
  };
  // Sidorna utan bolag heter Allmänt (sedan 18 november 2026, förut Utan bolag) – anteckningarna om allt annat än bolagen.
  const namnPa = (id: string) =>
    id === ALLA
      ? 'Alla anteckningar'
      : id === UTAN
        ? 'Allmänt'
        : id === ANALYSER
          ? 'Analyser'
          : id === ONEPAGERS
            ? 'One-pagers'
          : arFlik(id)
            ? (flikarNu().find((f) => f.id === id)?.namn ?? namn[id] ?? namnUrId(id))
            : (bolagen.get(id)?.namn ?? namn[id] ?? id);
  const finnsFlik = (id: string) => id === ANALYSER || id === ONEPAGERS || flikarNu().some((f) => f.id === id);
  /** Knappen för en ny sida – i Veckoplanering en ny vecka. */
  const nyText = (s: string | null) => (s === VECKOPLANERING ? '+ Ny vecka' : '+ Ny sida');
  const tomText = (s: string) =>
    s === UTAN
      ? 'Inga allmänna sidor än.'
      : s === VECKOPLANERING
        ? 'Ingen veckoplan än.'
        : s === ONEPAGERS
          ? 'Ingen one-pager än. Jag ber om den i chatten – skriv en one-pager på ett bolag.'
        : s === ANALYSER
          ? 'Ingen analys under arbete. En analys börjar när jag dömt Gå vidare i Djupanalys – Claudes utkast kommer samma dag.'
          : arFlik(s)
            ? `Inga sidor i ${esc(namnPa(s))} än.`
            : `Inga sidor om ${esc(namnPa(s))} än.`;
  // Analyserna står i fliken Analyser och först under sitt bolag – inte bland alla anteckningar.
  const sidorFor = (s: string): Sida[] =>
    s === ALLA
      ? sidor
      : s === UTAN
        ? sidor.filter((x) => !x.bolag.length)
        : s === ANALYSER
          ? analysSidor
          : [...analysSidor.filter((x) => x.bolag[0] === s && x.egen?.status !== 'ersatt'), ...sidor.filter((x) => x.bolag.includes(s))];
  // One-pagerna (sedan 1 december 2026) står i fliken One-pagers och först under sitt bolag. De är inga sidor i boken:
  // raden är en vanlig länk till one-pagerns sida (/onepager/<bolag>/), där tidslinjen och Skriv om finns.
  const onepagerna = () => bok.onepagers ?? [];
  const onepagerRad = (o: BokOnepager, iFliken: boolean) =>
    `<a class="bok-sidrad bok-sidrad--analys" href="/onepager/${esc(o.bolag)}/" title="One-pagerns sida – läsa, tidslinjen och Skriv om">` +
    `<span class="bok-sidtitel">${esc(iFliken ? o.namn : 'One-pager')}</span>` +
    `<span class="bok-sidmeta">${o.typ === 'salj' ? 'Säljanalys' : 'Köpanalys'} · v${esc(o.nr)} · ${esc(kortAr(o.datum))} · ${o.av === 'eric' ? 'min text' : 'Claudes sammanfattning'}</span></a>`;
  const sidaMed = (id: string | null) => (id ? (sidor.find((x) => x.id === id) ?? analysSidor.find((x) => x.id === id)) : undefined);
  const arUtkast = (id: string | null) => Boolean(id && lage.nya?.some((n) => n.id === id));

  // ------------------------------------------------------------ Färgerna
  const hash = (id: string) => {
    let h = 2166136261;
    for (let i = 0; i < id.length; i++) {
      h ^= id.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) % FARGER;
  };
  const fargNr = (id: string) => lage.farger[id] ?? hash(id);
  const farg = (id: string) => (id === ALLA ? 'bf-alla' : id === UTAN ? 'bf-utan' : `bf-${fargNr(id)}`);

  // ------------------------------------------------------------ Flikarna
  const ordnade = () => [...lage.flikar.filter((f) => f.fast), ...lage.flikar.filter((f) => !f.fast)];
  const oppnaFlik = (id: string) => {
    if (id === ALLA) return;
    const fanns = lage.flikar.find((x) => x.id === id);
    if (fanns) {
      fanns.tid = Date.now();
      return;
    }
    if (id !== UTAN) {
      const upptagna = new Set(lage.flikar.filter((x) => x.id !== UTAN).map((x) => fargNr(x.id)));
      let n = fargNr(id);
      if (upptagna.has(n))
        for (let i = 1; i < FARGER; i++)
          if (!upptagna.has((n + i) % FARGER)) {
            n = (n + i) % FARGER;
            break;
          }
      lage.farger[id] = n;
    }
    lage.flikar.push({ id, tid: Date.now() });
    // För många: den jag använt minst nyligen och inte fäst stängs – aldrig den nya.
    while (lage.flikar.length > MAX_FLIKAR) {
      const bort = lage.flikar.filter((x) => !x.fast && x.id !== id).sort((a, b) => a.tid - b.tid)[0];
      if (!bort) break;
      lage.flikar = lage.flikar.filter((x) => x !== bort);
    }
  };

  // ------------------------------------------------------------ Var jag är
  let sektion: string | null = null;
  /** + Ny flik är tryckt: rutan för flikens namn står i listan. */
  let skaparFlik = false;
  let sidaId: string | null = null;
  let sidSort = '';
  let visaAlla = false;
  let listScroll = 0;
  /** Fliken som visas – på datorn alltid en (Alla när ingen är vald), på mobilen ingen när bolagslistan visas. */
  const visad = (): string | null => sektion ?? (smal.matches ? null : ALLA);
  const adress = (s: string | null, sida: string | null) => {
    const p = new URLSearchParams();
    if (s) p.set('bolag', s);
    if (s && sida) p.set('sida', sida);
    const q = p.toString();
    return `${location.pathname}${q ? `?${q}` : ''}`;
  };
  const fran = (p: URLSearchParams) => {
    const b = p.get('bolag');
    const s = p.get('sida');
    return {
      sektion: b === ALLA || b === UTAN ? b : b && BOLAG_ID.test(b) ? b : null,
      sida: s && SIDA_ID.test(s) ? s : null,
      ny: p.get('ny') === '1',
    };
  };

  // ------------------------------------------------------------ Ritningen
  const ritaFlikar = () => {
    const aktiv = visad();
    const flik = (id: string, fast?: boolean) => {
      const n = namnPa(id);
      return (
        `<span class="bok-flik ${farg(id)}${id === aktiv ? ' aktiv' : ''}${fast ? ' fast' : ''}">` +
        `<a href="${esc(adress(id, null))}" data-bok-ga${id === aktiv ? ' aria-current="page"' : ''} title="${esc(fast ? `${n} – fäst` : n)}">${fast ? NAL : ''}${esc(id === ALLA ? 'Alla' : n)}</a>` +
        (id !== ALLA && !fast ? `<button type="button" class="bok-flik-x" data-bok-stang="${esc(id)}" aria-label="Stäng fliken ${esc(n)}" title="Stäng fliken">×</button>` : '') +
        `</span>`
      );
    };
    flikarEl.innerHTML = flik(ALLA) + ordnade().map((f) => flik(f.id, f.fast)).join('');
    // Den aktiva fliken syns i raden (på mobilen rullar raden i sidled).
    const a = flikarEl.querySelector<HTMLElement>('.aktiv');
    if (a) {
      const v = a.offsetLeft;
      const h = v + a.offsetWidth;
      if (v < flikarEl.scrollLeft) flikarEl.scrollLeft = Math.max(0, v - 12);
      else if (h > flikarEl.scrollLeft + flikarEl.clientWidth) flikarEl.scrollLeft = h - flikarEl.clientWidth + 12;
    }
  };

  const ritaBolag = () => {
    const aktiv = visad();
    const q = norm(bolagSok.value);
    const bara = baraMed.checked;
    const oppna = new Set(lage.flikar.map((f) => f.id));
    const rad = (b: Bolag) =>
      `<a class="bok-bolagrad${b.id === aktiv ? ` aktiv ${farg(b.id)}` : ''}" href="${esc(adress(b.id, null))}" data-bok-ga${b.id === aktiv ? ' aria-current="page"' : ''}>` +
      `<span class="bok-prick ${b.antal || oppna.has(b.id) ? farg(b.id) : 'bok-prick--tom'}" aria-hidden="true"></span>` +
      `<span class="bok-bolagnamn">${esc(b.namn)}</span>` +
      (b.antal ? `<span class="bok-antal" title="${b.antal === 1 ? '1 sida' : `${b.antal} sidor`}">${b.antal}</span>` : '') +
      `</a>`;
    const special = (id: string, n: number) =>
      `<a class="bok-bolagrad bok-bolagrad--special${id === aktiv ? ` aktiv ${farg(id)}` : ''}" href="${esc(adress(id, null))}" data-bok-ga${id === aktiv ? ' aria-current="page"' : ''}>` +
      `<span class="bok-prick ${farg(id)}" aria-hidden="true"></span><span class="bok-bolagnamn">${esc(namnPa(id))}</span>${n ? `<span class="bok-antal">${n}</span>` : ''}</a>`;
    const alla = [...bolagen.values()];
    let html = '';
    if (q) {
      // Flikarna först, sedan bolagen.
      html =
        flikarNu()
          .filter((f) => norm(f.namn).includes(q))
          .map((f) => special(f.id, f.antal))
          .join('') +
        (norm('Analyser').includes(q) ? special(ANALYSER, analysSidor.length) : '') +
        (norm('One-pagers').includes(q) ? special(ONEPAGERS, onepagerna().length) : '');
      const traffar = alla
        .filter((b) => norm(b.namn).includes(q) || b.id.includes(q.replace(/ /g, '-')) || (b.alias ?? []).some((x) => norm(x).includes(q)))
        .sort((a, b) => Number(norm(b.namn).startsWith(q)) - Number(norm(a.namn).startsWith(q)) || b.antal - a.antal || a.namn.localeCompare(b.namn, 'sv'));
      html += traffar.length ? traffar.slice(0, 60).map(rad).join('') : html ? '' : '<p class="bok-tomt">Inget bolag eller ingen flik heter så.</p>';
      const text = bolagSok.value.trim();
      if (text && !traffar.some((b) => norm(b.namn) === q) && !flikarNu().some((f) => norm(f.namn) === q))
        html += `<button type="button" class="bok-nyttbolag" data-bok-nytt="${esc(text)}">+ Ny anteckning om ”${esc(text)}”</button>`;
    } else {
      // Flikarna överst, också innan jag skrivit något i dem: Allmänt (det som inte gäller ett bolag eller en flik), de
      // fasta flikarna och mina egna – och + Ny flik. Sedan bolagen.
      html =
        special(ALLA, sidor.length) +
        '<div class="bok-flikgrupp"><p class="bok-flikrubrik">Flikar</p>' +
        special(UTAN, sidorFor(UTAN).length) +
        // Analyserna efter Veckoplanering.
        flikarNu()
          // Analyserna och one-pagerna efter Veckoplanering.
          .map((f) => special(f.id, f.antal) + (f.id === VECKOPLANERING ? special(ANALYSER, analysSidor.length) + special(ONEPAGERS, onepagerna().length) : ''))
          .join('') +
        (skaparFlik
          ? '<form class="bok-nyflik" data-bok-nyflikform><input type="text" maxlength="80" placeholder="Flikens namn" aria-label="Den nya flikens namn" enterkeyhint="done" autocomplete="off" data-bok-nyflik-namn /><button type="submit" class="an-lanknapp">Skapa</button></form>'
          : '<button type="button" class="bok-nyflikknapp sans" data-bok-nyflik title="En egen flik – för analytikermöten, breda tankar eller annat som inte är ett bolag">+ Ny flik</button>') +
        '</div>';
      let nagon = false;
      for (const g of bok.grupper) {
        const med = alla.filter((b) => b.grupper.includes(g.id) && (!bara || b.antal > 0 || oppna.has(b.id))).sort((a, b) => a.namn.localeCompare(b.namn, 'sv'));
        if (!med.length) continue;
        nagon = true;
        const oppen = lage.grupper[g.id] ?? g.oppen;
        html +=
          `<div class="bok-grupp"><button type="button" class="bok-gruppknapp" aria-expanded="${oppen}" data-bok-grupp="${esc(g.id)}">` +
          `<span class="bok-pil" aria-hidden="true"></span><span class="bok-gruppnamn">${esc(g.namn)}</span><span class="bok-antal">${med.length}</span></button>` +
          (oppen ? `<div class="bok-grupplista">${med.map(rad).join('')}</div>` : '') +
          `</div>`;
      }
      if (!nagon && bara) html += '<p class="bok-tomt">Inget bolag har anteckningar än.</p>';
    }
    bolagLista.innerHTML = html;
  };

  const ritaSidhuvud = () => {
    const s = visad();
    if (!s) return;
    const n = namnPa(s);
    sektionEl.textContent = n;
    const flik = lage.flikar.find((f) => f.id === s);
    const lankar: string[] = [];
    if (s !== ALLA && s !== UTAN && !arFlik(s) && bolagen.has(s) && !bolagen.get(s)!.ny) lankar.push(`<a href="/bolag/${esc(s)}/#anteckningar">Bolagets sida</a>`);
    if (s === VECKOPLANERING) lankar.push(`<a href="/dagbok/vecka/${esc(veckaAv(idagIso()))}/" title="Veckan i dagboken – planen, affärerna och det jag skrivit">Veckosidan</a>`);
    if (s === ANALYSER)
      lankar.push(
        '<a href="/analysdatabank/" title="Banken, analyserna under arbete, nejen och tratten">Analysdatabanken</a>',
        '<a href="/analyser/" title="Mina egna analyser ur Drive – en omskriven analys står där i sin senaste version">Egna analyser</a>',
      );
    // En egen flik utan sidor finns bara i den här webbläsaren – den kan tas bort igen.
    const egen = flikarNu().find((f) => f.id === s && f.egen && !f.antal);
    if (egen) lankar.push(`<button type="button" class="an-lanknapp" data-bok-taflik="${esc(s)}" title="Fliken har inga sidor – den finns bara i den här webbläsaren">Ta bort fliken</button>`);
    if (flik)
      lankar.push(
        `<button type="button" class="an-lanknapp" data-bok-fast="${esc(s)}" title="${flik.fast ? 'Fliken kan stängas igen' : 'En fäst flik står först och stängs inte när flikarna blir för många'}">${flik.fast ? 'Lossa fliken' : 'Fäst fliken'}</button>`,
      );
    sektionLankar.innerHTML = lankar.join('<span aria-hidden="true"> · </span>');
    sidSokEl.placeholder = s === ALLA ? 'Sök i alla anteckningar' : `Sök i ${n}`;
    bak1.href = adress(null, null);
    for (const k of rot.querySelectorAll<HTMLButtonElement>('.bok-verktyg [data-bok-ny]')) k.textContent = nyText(s);
    // En analys börjar som Claudes utkast efter domen Gå vidare – här finns ingen ny sida att skriva.
    const verktyg = rot.querySelector<HTMLElement>('.bok-verktyg');
    if (verktyg) verktyg.hidden = s === ANALYSER || s === ONEPAGERS;
  };

  // Sökningen: rubriken, bolagen och utdraget direkt – och hela texten när sok.json hämtats.
  let sokData: Record<string, string> | null = null;
  let sokHamtas = false;
  const hamtaSok = () => {
    if (sokData || sokHamtas) return;
    sokHamtas = true;
    fetch('/anteckningar/sok.json', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((j: Record<string, string>) => {
        sokData = Object.fromEntries(Object.entries(j).map(([k, v]) => [k, norm(v)]));
        if (sidSokEl.value.trim()) ritaSidor();
      })
      .catch(() => {
        sokHamtas = false;
      });
  };
  const sokText = (x: BokSida) => {
    const f = nuSparade.has(x.id) ? kv[x.id]?.falt : null;
    if (f) return norm([f.titel, ...f.bolag.map(namnPa), f.text].join(' '));
    return sokData?.[x.id] ?? norm([x.titel, ...x.bolag.map(namnPa), x.utdrag].join(' '));
  };

  /** Raden under rubriken i listan: sorten och dagen – för en vecka i Veckoplanering veckans dagar och rutorna. */
  const metaFor = (x: Sida) => {
    if (!x.vecka) return `${esc(SORT_NAMN[x.sort])} · ${esc(kortAr(x.datum))}`;
    const nu = x.vecka === veckaAv(idagIso());
    return `${nu ? '<b>Den här veckan</b> · ' : ''}${esc(veckoSpann(x.vecka))}${x.rutor && x.rutor[1] ? ` · ${x.rutor[0]} av ${x.rutor[1]} klara` : ''}`;
  };
  const ritaSidor = () => {
    const s = visad();
    if (!s) return;
    const alla = sidorFor(s);
    const ord = norm(sidSokEl.value).split(' ').filter(Boolean);
    const lista = alla.filter((x) => (!sidSort || x.sort === sidSort) && (!ord.length || ord.every((o) => sokText(x).includes(o))));
    const rad = (x: Sida) => {
      if (x.egen) {
        // En egen analys ur Drive: min senaste version eller originalet, och om den är ersatt.
        const e = x.egen;
        const nar = e.datum ? esc(kortAr(e.datum)) : esc(e.datumText ?? '');
        const meta = `${e.nu ? '<b>sparad nu</b>' : e.versioner ? `min version · ${nar}` : `${esc(e.typ || 'Originalet')}${nar ? ` · ${nar}` : ''}`}${e.status === 'ersatt' ? ' · ersatt' : ''}`;
        return (
          `<a class="bok-sidrad bok-sidrad--analys${x.id === sidaId ? ' aktiv' : ''}" href="${esc(adress(s, x.id))}" data-bok-ga data-sida="${esc(x.id)}"${x.id === sidaId ? ' aria-current="page"' : ''}>` +
          `<span class="bok-sidtitel">${esc(e.titel)}</span><span class="bok-sidmeta">${meta}</span></a>`
        );
      }
      if (x.analys) {
        // En analys: läget, dagen, granskningen och om den ska omprövas.
        const a = x.analys;
        const meta = `${esc(a.nu ? 'Under arbete' : a.statusNamn)} · ${a.nu ? '<b>sparad nu</b>' : esc(kortAr(a.datum))}${a.dom && !a.nu ? ` · granskad: ${esc(a.dom.replace(/ –.*/, ''))}` : ''}${a.omprova ? ' · <span class="bok-vantar">ompröva</span>' : ''}`;
        return (
          `<a class="bok-sidrad bok-sidrad--analys${x.id === sidaId ? ' aktiv' : ''}" href="${esc(adress(s, x.id))}" data-bok-ga data-sida="${esc(x.id)}"${x.id === sidaId ? ' aria-current="page"' : ''}>` +
          `<span class="bok-sidtitel">${esc(s === ANALYSER ? a.namn : 'Min analys')}</span><span class="bok-sidmeta">${meta}</span></a>`
        );
      }
      const andra = s === ALLA ? x.bolag : x.bolag.filter((b) => b !== s);
      return (
        `<a class="bok-sidrad${x.id === sidaId ? ' aktiv' : ''}" href="${esc(adress(s, x.id))}" data-bok-ga data-sida="${esc(x.id)}"${x.id === sidaId ? ' aria-current="page"' : ''}>` +
        `<span class="bok-sidtitel">${esc(x.utkast ? utkastTitel(x.id) : x.titel)}</span>` +
        `<span class="bok-sidmeta">${x.utkast ? `<b class="bok-utkast">ny sida – inte sparad än</b>${x.vecka ? ` · ${esc(veckoSpann(x.vecka))}` : ''}` : `${metaFor(x)}${nuSparade.has(x.id) ? ' · <b>sparad nu</b>' : ''}${x.vantar ? ' · <span class="bok-vantar">väntar på Sparringpartnern</span>' : ''}`}</span>` +
        (s !== UTAN && andra.length
          ? `<span class="bok-sidbolag">${s === ALLA ? '' : 'Också '}${andra.map((b) => `<span class="bok-prick ${farg(b)}" aria-hidden="true"></span>${esc(namnPa(b))}`).join(' ')}</span>`
          : '') +
        (ord.length ? `<span class="bok-sidutdrag">${esc(x.utdrag)}</span>` : '') +
        `</a>`
      );
    };
    let html = '';
    if (!alla.length)
      html =
        s === ALLA
          ? '<p class="bok-tomt">Inga anteckningar än. + Ny sida skriver den första – eller välj ett bolag till vänster.</p>'
          : `<p class="bok-tomt">${tomText(s)} ${s === VECKOPLANERING ? '+ Ny vecka skriver planen för veckan, med mål och att göra.' : '+ Ny sida skriver den första.'}</p>`;
    else if (!lista.length) html = '<p class="bok-tomt">Inga sidor matchar.</p>';
    else {
      const visas = s === ALLA && !visaAlla ? lista.slice(0, VISA_FORST) : lista;
      if (s === ALLA) {
        let ym = '';
        for (const x of visas) {
          if (x.datum.slice(0, 7) !== ym) {
            ym = x.datum.slice(0, 7);
            html += `<h3 class="bok-manad">${esc(manad(ym))}</h3>`;
          }
          html += rad(x);
        }
      } else if (s === ANALYSER) {
        // Analysdatabanken – under arbete först, sedan de godkända i banken – och sedan mina egna ur Drive.
        const bank = visas.filter((x) => x.analys);
        const arbete = bank.filter((x) => x.analys?.nu || x.analys?.status !== 'godkand');
        const banken = bank.filter((x) => !arbete.includes(x));
        const egna = visas.filter((x) => x.egen && x.egen.status !== 'ersatt');
        const ersatta = visas.filter((x) => x.egen && x.egen.status === 'ersatt');
        if (arbete.length) html += `<h3 class="bok-manad">Under arbete</h3>${arbete.map(rad).join('')}`;
        if (banken.length) html += `<h3 class="bok-manad">I banken</h3>${banken.map(rad).join('')}`;
        if (egna.length) html += `<h3 class="bok-manad">Egna analyser</h3>${egna.map(rad).join('')}`;
        if (ersatta.length) html += `<h3 class="bok-manad">Ersatta</h3>${ersatta.map(rad).join('')}`;
      } else html = visas.map(rad).join('');
      if (visas.length < lista.length) html += `<button type="button" class="an-lanknapp bok-visaalla" data-bok-visaalla>Visa alla ${lista.length}</button>`;
    }
    // One-pagerna: hela listan i fliken One-pagers, och bolagets one-pager först under bolaget.
    if (s === ONEPAGERS) {
      const op = onepagerna().filter((o) => !ord.length || ord.every((w) => norm(`${o.namn} one-pager`).includes(w)));
      html = op.length ? op.map((o) => onepagerRad(o, true)).join('') : `<p class="bok-tomt">${onepagerna().length ? 'Ingen one-pager matchar.' : tomText(s)}</p>`;
    } else if (s !== ALLA && s !== UTAN && !arFlik(s) && !ord.length && !sidSort) {
      html = onepagerna().filter((o) => o.bolag === s).map((o) => onepagerRad(o, false)).join('') + html;
    }
    sidLista.innerHTML = html;
    // De borttagna – under Alla, med Återställ (src/lib/anteckna.ts).
    const borta = s === ALLA ? bok.borttagna.filter((b) => !sidor.some((x) => x.id === b.id) && !kv[b.id]) : [];
    borttagnaEl.innerHTML = borta.length
      ? `<details class="bok-borttagna sans"><summary>Borttagna (${borta.length})</summary>` +
        '<p class="meta">Inget raderas: en borttagen anteckning finns kvar i dagboken med alla sina versioner. Återställ sparar den senaste versionen igen.</p><ul>' +
        borta
          .map(
            (b) =>
              `<li><a href="${esc(adress(ALLA, b.id))}" data-bok-ga>${esc(b.titel)}</a> <span class="meta">${esc(SORT_NAMN[b.sort])}${b.bolag.length ? ` · ${esc(b.bolag.map(namnPa).join(', '))}` : ''} · borttagen ${esc(b.nar)}</span> ` +
              `<button type="button" class="an-lanknapp" data-an-aterstall="${esc(JSON.stringify(b.falt))}">Återställ</button></li>`,
          )
          .join('') +
        '</ul></details>'
      : '';
  };

  // ------------------------------------------------------------ Sidan
  const cache = new Map<string, Promise<Sidan | null>>();
  const hamta = (id: string): Promise<Sidan | null> => {
    let p = cache.get(id);
    if (!p) {
      p = fetch(`/anteckningar/${id}.json`, { credentials: 'same-origin' })
        .then((r) => (r.ok ? (r.json() as Promise<Sidan>) : null))
        .catch(() => null);
      cache.set(id, p);
      p.then((x) => {
        if (!x) cache.delete(id);
      });
    }
    return p;
  };
  let visadFalt: Falt | null = null;
  /** En veckosida med det jag bockat av på startsidan efter bygget (kvittenserna i noterat-klart, src/components/
   *  Veckoplan.astro) – så att nästa version inte tar bort det. Bygget gör samma sak med avbockningarna i dagboken. */
  const medKlart = (f: Falt, inlagg: string): Falt => {
    if (!f.bolag.includes(VECKOPLANERING) || !inlagg) return f;
    const byggdTid = Date.parse(document.body.dataset.byggd ?? '') || 0;
    const k = las<Record<string, string>>('noterat-klart', {});
    const text = f.text
      .split('\n')
      .map((r) => {
        const m = r.match(/^(\s*[-*+]\s+\[)( |x|X)(\]\s+)(.*)$/);
        if (!m) return r;
        const punkt = m[4].trim();
        const av = Date.parse(k[`avbock:${inlagg}:${punkt}`] ?? '') || 0;
        const ang = Date.parse(k[`angrad:${inlagg}:${punkt}`] ?? '') || 0;
        return Math.max(av, ang) > byggdTid ? `${m[1]}${av > ang ? 'x' : ' '}${m[3]}${m[4]}` : r;
      })
      .join('\n');
    return text === f.text ? f : { ...f, text };
  };
  let nr = 0;
  // Sidan som står i rutan på datorn, och sidan rutan senast fick (också på mobilen).
  let laddad: string | null = null;
  let formSida: string | null = null;
  const dator = () => !smal.matches && Boolean(form && ram);
  const fore = (html: string) => {
    sidanFore.innerHTML = html;
  };
  const tillagg = (html: string) => {
    sidanTillagg.innerHTML = html;
  };
  const visaRam = (pa: boolean) => {
    if (ram && dator()) ram.hidden = !pa;
  };
  const ladda = (detail: Record<string, unknown> & { nyckel: string }, id: string | null) => {
    if (!form) return;
    form.dispatchEvent(new CustomEvent('anteckning:ladda', { detail }));
    formSida = id;
  };
  /** Rutan töms utan att det som stod där sparas – när sidan tagits bort eller den nya sidan slängts. */
  const kasta = () => {
    ladda({ falt: null, kasta: true, bolag: [], nyckel: 'tom' }, null);
    laddad = null;
  };
  /** Sidan i rutan är en ny sida jag inte rört – tom, eller som mallen den började med (src/lib/anteckna.ts svarar). */
  const formOrord = () => {
    const d: { orord?: boolean } = {};
    form?.dispatchEvent(new CustomEvent('anteckning:fraga', { detail: d }));
    return Boolean(d.orord);
  };
  /** En ny sida som inte sparats tas bort ur listan (och utkastet i webbläsaren). */
  const slangUtkast = (id: string) => {
    lage.nya = (lage.nya ?? []).filter((n) => n.id !== id);
    sparaLage();
    try {
      localStorage.removeItem(UTKAST + id);
    } catch {
      /* privat läge */
    }
    utkastTitlar.delete(id);
    if (formSida === id) kasta();
    slaIhop();
  };
  const svarHtml = (svar: Svar[]) =>
    svar.length
      ? '<section class="an-svar" id="sparring"><h2>Sparringpartnern</h2>' +
        svar
          .map(
            (x) =>
              `<div class="an-svaret"><p class="an-svar-huvud sans"><span class="tagg">${esc(x.slag)}</span><span class="tagg ${esc(x.klass)}">${esc(x.status)}</span>` +
              `<a class="an-svar-rubrik" href="${esc(x.href)}">${esc(x.rubrik)}</a><span class="meta">${esc(kortAr(x.datum))}</span></p><div class="prosa an-svar-text">${x.html}</div></div>`,
          )
          .join('') +
        '<p class="meta sans">Claudes ord. Reagera genom att markera svaret på <a href="/sparring/">Sparring</a>, som på alla andra sidor.</p></section>'
      : '';
  const versionerHtml = (v: Sidan['versioner']) =>
    v.length
      ? `<details class="an-versioner sans"><summary>Tidigare versioner (${v.length})</summary>${v
          .map((x) => `<div class="an-version"><p class="meta">${esc(x.meta)}</p><div class="an-text prosa">${x.html}</div></div>`)
          .join('')}</details>`
      : '';
  /** Under sidan på datorn: när den skrevs, Ta bort, Egen sida, Sparringpartnerns svar och de tidigare versionerna. */
  const tillaggHtml = (id: string, titel: string, j: Sidan | null) =>
    `<p class="bok-sidknappar sans ej-utskrift">${j?.skriven ? `<span class="meta">${esc(j.skriven)}</span>` : ''}` +
    `<button type="button" class="an-lanknapp an-tabort" data-an-ta-bort="${esc(id)}" data-titel="${esc(titel)}">Ta bort sidan</button>` +
    `<a class="bok-egen" href="/anteckningar/${esc(id)}/" title="Anteckningen på en egen sida – att länka till">Egen sida</a></p>` +
    (j ? svarHtml(j.svar) + versionerHtml(j.versioner) : '');
  type Visning = { id: string; titel: string; sort: Sort; datum: string; bolag: string[]; skriven?: string; vantar?: boolean; borttagen?: string; html?: string };
  /** Sidan att läsa – på mobilen, och en borttagen sida. */
  const lasHtml = (d: Visning, s: string, ovanpa: string) => {
    const bolag = d.bolag.map((b) => `<a href="${esc(adress(b, d.id))}" data-bok-ga><span class="bok-prick ${farg(b)}" aria-hidden="true"></span>${esc(namnPa(b))}</a>`).join(' ');
    return (
      `<a class="bok-bak" href="${esc(adress(s, null))}" data-bok-ga>‹ ${esc(namnPa(s))}</a>` +
      `<h2 class="bok-titel" tabindex="-1">${esc(d.titel)}</h2>` +
      `<p class="an-sidmeta sans"><span class="tagg tagg--massing">${esc(SORT_NAMN[d.sort])}</span><span>${esc(kortAr(d.datum))}</span>` +
      (bolag ? `<span class="bok-sidan-bolag">${bolag}</span>` : '') +
      (d.skriven ? `<span class="meta">${esc(d.skriven)}</span>` : '') +
      (d.vantar ? '<span class="tagg tagg--tyst">Väntar på Sparringpartnern</span>' : '') +
      '</p>' +
      ovanpa +
      (d.borttagen === undefined
        ? '<p class="an-knappar sans ej-utskrift"><button type="button" class="an-oppna" data-bok-andra>Ändra</button>' +
          `<button type="button" class="an-lanknapp an-tabort" data-an-ta-bort="${esc(d.id)}" data-titel="${esc(d.titel)}">Ta bort</button>` +
          `<a class="bok-egen" href="/anteckningar/${esc(d.id)}/" title="Anteckningen på en egen sida – att länka till">Egen sida</a></p>`
        : '') +
      `<div class="an-text prosa an-hel" data-bok-text>${d.html ?? '<p class="meta">Hämtar texten …</p>'}</div>`
    );
  };
  const tomHtml = (s: string) => {
    if (s === ONEPAGERS)
      return `<div class="bok-tomsida"><p>${onepagerna().length ? 'Välj en one-pager i listan – den öppnas på sin egen sida, med tidslinjen och Skriv om.' : tomText(s)}</p></div>`;
    const har = sidorFor(s).length > 0;
    return (
      `<div class="bok-tomsida"><p>${har ? 'Välj en sida – eller skriv en ny.' : s === ALLA ? 'Inga anteckningar än.' : tomText(s)}</p>` +
      `<button type="button" class="an-oppna" data-bok-ny>${esc(nyText(s))}</button></div>`
    );
  };
  const borttagenHtml = (s: string, titel: string) =>
    `<a class="bok-bak" href="${esc(adress(s, null))}" data-bok-ga>‹ ${esc(namnPa(s))}</a>` +
    `<h2 class="bok-titel" tabindex="-1">${esc(titel)}</h2>` +
    '<p class="an-borttagen sans">Borttagen nu – sajten tar bort den ur listorna när den byggts om. Den finns kvar i dagboken och kan återställas under Borttagna.</p>';
  // ------------------------------------------------------------ Analyserna (fliken Analyser)
  const abRam = document.getElementById('analys-ruta');
  let ab: Analysruta | null = null;
  const analysRutan = () => (ab ??= abRam ? kopplaAnalysRuta(abRam) : null);
  /** Analysen som står i analysrutan på datorn (sidans id) – den laddas inte om när jag kommer tillbaka till den. */
  let abLaddad: string | null = null;
  /** Analysen som visas att läsa på mobilen – Skriv om öppnar den i skrivläget. */
  let visadAnalys: AnalysData | null = null;
  const visaAbRam = (pa: boolean) => {
    if (abRam && dator()) abRam.hidden = !pa;
  };
  const abCache = new Map<string, Promise<AnalysData | null>>();
  /** Analysen för en sida i fliken: analys-<bolag> ur Analysdatabanken, egen-<id> bland mina egna analyser. */
  const hamtaAnalys = (sida: string): Promise<AnalysData | null> => {
    let p = abCache.get(sida);
    if (!p) {
      const adr = arEgenSida(sida) ? `/anteckningar/egen/${sida.slice('egen-'.length)}.json` : `/anteckningar/analys/${sida.slice('analys-'.length)}.json`;
      p = fetch(adr, { credentials: 'same-origin' })
        .then((r) => (r.ok ? (r.json() as Promise<AnalysData>) : null))
        .catch(() => null);
      abCache.set(sida, p);
      p.then((x) => {
        if (!x) abCache.delete(sida);
      });
    }
    return p;
  };
  /** Analysens sida på sajten – för länkarna när något inte gick. */
  const analysensSida = (sida: string) => (arEgenSida(sida) ? `/analyser/${sida.slice('egen-'.length)}/` : `/analysdatabank/${sida.slice('analys-'.length)}/`);
  /** Sparringpartnerns senaste granskning under analysen – att ha bredvid när jag skriver om (en egen analys har ingen). */
  const granskningHtml = (j: AnalysData) =>
    !arEgen(j) && j.granskning
      ? `<details class="an-versioner sans ab-granskning"><summary>Sparringpartnerns granskning ${esc(j.granskning.nar)}${j.granskning.dom ? ` – ${esc(j.granskning.dom)}` : ''}</summary>` +
        `<div class="prosa an-text">${j.granskning.html}</div><p class="meta">Claudes ord. Granska igen på <a href="/analysdatabank/${esc(j.bolag)}/">analysens sida</a>.</p></details>`
      : '';
  /** Analysen att läsa – på mobilen, med Skriv om. html: texten som den står i rutan när jag sparat nu. */
  const lasAnalysHtml = (s: string, reg: Sida, j: AnalysData | null, html?: string) => {
    if (reg.egen) {
      const e = reg.egen;
      const ej = j && arEgen(j) ? j : null;
      return (
        `<a class="bok-bak" href="${esc(adress(s, null))}" data-bok-ga>‹ ${esc(namnPa(s))}</a>` +
        `<h2 class="bok-titel" tabindex="-1">${esc(reg.titel)}</h2>` +
        `<p class="an-sidmeta sans"><span class="tagg tagg--massing">${esc(e.nu ? 'Sparad nu' : 'Egen analys')}</span>` +
        (ej && !e.nu ? `<span class="meta">${esc(ej.aktuell.slag === 'version' ? `min version ${ej.aktuell.nar}` : `originalet${ej.aktuell.nar ? `, ${ej.aktuell.nar}` : ''}`)}</span>` : '') +
        (e.status === 'ersatt' ? '<span class="tagg tagg--tyst">ersatt</span>' : '') +
        '</p>' +
        '<p class="an-knappar sans ej-utskrift"><button type="button" class="an-oppna" data-bok-abskriv>Skriv om</button>' +
        `<a class="bok-egen" href="/analyser/${esc(e.id)}/" title="Analysen på sajten – att läsa, markera och ladda ner som PDF">Analysens sida</a></p>` +
        (html ? '<p class="an-sparad-nu sans">Den nya versionen visas här direkt; analysens sida har den när sajten byggts om.</p>' : '') +
        `<div class="an-text prosa an-hel ab-las" data-bok-text>${html ?? j?.html ?? '<p class="meta">Hämtar analysen …</p>'}</div>`
      );
    }
    const a = reg.analys!;
    return (
      `<a class="bok-bak" href="${esc(adress(s, null))}" data-bok-ga>‹ ${esc(namnPa(s))}</a>` +
      `<h2 class="bok-titel" tabindex="-1">${esc(reg.titel)}</h2>` +
      `<p class="an-sidmeta sans"><span class="tagg tagg--massing">${esc(a.nu ? 'Under arbete' : a.statusNamn)}</span>` +
      (j && !a.nu ? `<span class="meta">${esc(j.aktuell.slag === 'version' ? `min version ${j.aktuell.nar}` : `skrivet ${j.aktuell.nar} – ännu inte mina ord`)}</span>` : '') +
      '</p>' +
      '<p class="an-knappar sans ej-utskrift"><button type="button" class="an-oppna" data-bok-abskriv>Skriv om</button>' +
      `<a class="bok-egen" href="/analysdatabank/${esc(a.bolag)}/">Granska och godkänn</a></p>` +
      (html ? '<p class="an-sparad-nu sans">Den nya versionen visas här direkt; sajten har den på alla enheter när den byggts om.</p>' : '') +
      `<div class="an-text prosa an-hel ab-las" data-bok-text>${html ?? j?.html ?? '<p class="meta">Hämtar analysen …</p>'}</div>`
    );
  };
  const visaAnalys = async (s: string, id: string, mitt: number) => {
    const reg = analysSidor.find((x) => x.id === id);
    visaRam(false);
    // Anteckningen som stod i rutan sparas om den ändrats – boken lämnar den för analysen.
    if (laddad && form) form.dispatchEvent(new CustomEvent('anteckning:sparanu'));
    tillagg('');
    if (!reg) {
      visaAbRam(false);
      fore(
        `<a class="bok-bak" href="${esc(adress(s, null))}" data-bok-ga>‹ ${esc(namnPa(s))}</a>` +
          (arEgenSida(id)
            ? '<p class="an-borttagen sans">Analysen finns inte bland mina analyser att skriva om. <a href="/analyser/">Egna analyser</a></p>'
            : '<p class="an-borttagen sans">Analysen finns inte i Analysdatabanken – den kan ha strukits. <a href="/analysdatabank/">Analysdatabanken</a></p>'),
      );
      return;
    }
    const gickInte = `<p class="an-borttagen sans">Analysen gick inte att hämta – kontrollera nätet, eller <a href="${esc(analysensSida(id))}">öppna den på analysens sida</a>.</p>`;
    const r = analysRutan();
    if (dator() && r) {
      if (abLaddad === id) {
        fore('');
        visaAbRam(true);
        const j = await hamtaAnalys(id);
        if (mitt === nr && j) tillagg(granskningHtml(j));
        return;
      }
      visaAbRam(false);
      fore(`<p class="meta sans bok-hamtar">Hämtar ”${esc(reg.titel)}” …</p>`);
      const j = await hamtaAnalys(id);
      if (mitt !== nr) return;
      if (!j) {
        fore(gickInte);
        return;
      }
      fore('');
      visaAbRam(true);
      abLaddad = id;
      await r.ladda(j);
      if (mitt === nr) tillagg(granskningHtml(j));
      return;
    }
    // Mobilen: analysen att läsa, och Skriv om öppnar skrivläget.
    fore(lasAnalysHtml(s, reg, null));
    const j = await hamtaAnalys(id);
    if (mitt !== nr) return;
    if (!j) {
      fore(`<a class="bok-bak" href="${esc(adress(s, null))}" data-bok-ga>‹ ${esc(namnPa(s))}</a>${gickInte}`);
      return;
    }
    visadAnalys = j;
    fore(lasAnalysHtml(s, reg, j, sparadNu(id) && abLaddad === id ? (analysRutan()?.html() || undefined) : undefined));
    tillagg(granskningHtml(j));
  };

  const ritaSidan = async () => {
    const s = visad();
    const id = sidaId;
    const mitt = ++nr;
    visadFalt = null;
    visadAnalys = null;
    if (!dator()) laddad = null;
    // En analys har sin egen ruta (src/lib/analysruta.ts) – den står bara när en analys visas.
    if (!arAnalys(id)) visaAbRam(false);
    else if (s) return visaAnalys(s, id, mitt);
    if (!s) {
      fore('');
      tillagg('');
      visaRam(false);
      return;
    }
    if (!id) {
      fore(tomHtml(s));
      tillagg('');
      visaRam(false);
      return;
    }
    const k = kv[id];
    const reg = sidor.find((x) => x.id === id);
    const ny = reg?.utkast ? lage.nya?.find((n) => n.id === id) : undefined;
    if (k?.borttagen) {
      if (laddad === id) kasta();
      fore(borttagenHtml(s, reg?.titel ?? k.titel ?? 'Anteckningen'));
      tillagg('');
      visaRam(false);
      return;
    }
    // ---- Datorn: sidan står i rutan och skrivs direkt.
    if (dator()) {
      if (laddad === id) {
        visaRam(true);
        return;
      }
      if (ny) {
        ladda({ falt: null, id, bolag: ny.bolag, nyckel: `id:${id}`, ...(ny.mall ? { mall: ny.mall } : {}) }, id);
        laddad = id;
        fore('');
        tillagg(`<p class="bok-sidknappar sans ej-utskrift"><span class="meta">En ny sida – den sparas när du skrivit något och går vidare, eller med Spara.</span><button type="button" class="an-lanknapp an-tabort" data-bok-slang="${esc(id)}">Släng sidan</button></p>`);
        visaRam(true);
        return;
      }
      if (k?.falt && nuSparade.has(id)) {
        ladda({ falt: k.falt, nyckel: `id:${id}` }, id);
        laddad = id;
        fore('');
        tillagg(tillaggHtml(id, k.falt.titel, null));
        visaRam(true);
        const j = await hamta(id);
        if (mitt !== nr || !j) return;
        tillagg(tillaggHtml(id, k.falt.titel, j));
        return;
      }
      fore(`<p class="meta sans bok-hamtar">Hämtar ${reg ? `”${esc(reg.titel)}”` : 'sidan'} …</p>`);
      tillagg('');
      visaRam(false);
      const j = await hamta(id);
      if (mitt !== nr) return;
      if (!j) {
        fore(`<p class="an-borttagen sans">Sidan gick inte att hämta – kontrollera nätet, eller <a href="/anteckningar/${esc(id)}/">öppna den på en egen sida</a>.</p>`);
        return;
      }
      for (const [b, n] of Object.entries(j.namn)) if (!namn[b]) namn[b] = n;
      if (j.borttagen !== undefined) {
        fore(
          lasHtml(
            { ...j, vantar: j.vantar },
            s,
            `<p class="an-borttagen sans">Borttagen ${esc(j.borttagen)} – den står inte längre bland sidorna. <button type="button" class="an-lanknapp" data-an-aterstall="${esc(JSON.stringify(j.falt))}">Återställ</button></p>`,
          ),
        );
        tillagg(svarHtml(j.svar) + versionerHtml(j.versioner));
        return;
      }
      ladda({ falt: medKlart(j.falt, j.inlagg), nyckel: `id:${id}` }, id);
      laddad = id;
      fore('');
      tillagg(tillaggHtml(id, j.titel, j));
      visaRam(true);
      return;
    }
    // ---- Mobilen: sidan att läsa, med Ändra (skrivläget).
    if (ny) {
      fore(
        `<a class="bok-bak" href="${esc(adress(s, null))}" data-bok-ga>‹ ${esc(namnPa(s))}</a><h2 class="bok-titel" tabindex="-1">${esc(utkastTitel(id))}</h2>` +
          `<p class="an-sidmeta sans"><span class="tagg tagg--tyst">Ny sida – inte sparad än</span></p><p class="an-knappar sans"><button type="button" class="an-oppna" data-bok-skriv="${esc(id)}">Skriv</button><button type="button" class="an-lanknapp an-tabort" data-bok-slang="${esc(id)}">Släng sidan</button></p>`,
      );
      tillagg('');
      return;
    }
    // Det jag sparat efter bygget: ur kvittensen, med svaren och versionerna ur bygget under.
    if (k?.falt && nuSparade.has(id)) {
      const f = k.falt;
      visadFalt = f;
      fore(
        lasHtml(
          { id, titel: f.titel, sort: f.sort, datum: f.datum, bolag: f.bolag, vantar: f.prova, html: anteckningHtml(utanRubrikrad(f.text, f.titel)) },
          s,
          '<p class="an-sparad-nu sans">Den nya versionen visas här direkt; sajten har den på alla enheter när den byggts om.</p>',
        ),
      );
      tillagg('');
      const j = await hamta(id);
      if (mitt !== nr || !j) return;
      tillagg(svarHtml(j.svar) + versionerHtml(j.versioner));
      return;
    }
    // Rubriken direkt ur registret, texten när den hämtats.
    fore(reg ? lasHtml({ ...reg, vantar: reg.vantar }, s, '') : '<p class="meta sans bok-hamtar">Hämtar sidan …</p>');
    tillagg('');
    const j = await hamta(id);
    if (mitt !== nr) return;
    if (!j) {
      fore(
        `<a class="bok-bak" href="${esc(adress(s, null))}" data-bok-ga>‹ ${esc(namnPa(s))}</a>` +
          `<p class="an-borttagen sans">Sidan gick inte att hämta – kontrollera nätet, eller <a href="/anteckningar/${esc(id)}/">öppna den på en egen sida</a>.</p>`,
      );
      return;
    }
    for (const [b, n] of Object.entries(j.namn)) if (!namn[b]) namn[b] = n;
    visadFalt = j.borttagen === undefined ? medKlart(j.falt, j.inlagg) : null;
    fore(
      lasHtml(
        { ...j, vantar: j.vantar },
        s,
        j.borttagen !== undefined
          ? `<p class="an-borttagen sans">Borttagen ${esc(j.borttagen)} – den står inte längre bland sidorna. <button type="button" class="an-lanknapp" data-an-aterstall="${esc(JSON.stringify(j.falt))}">Återställ</button></p>`
          : '',
      ),
    );
    tillagg(svarHtml(j.svar) + versionerHtml(j.versioner));
  };

  const ritaAllt = () => {
    const s = visad();
    rot.dataset.niva = !s ? '1' : sidaId ? '3' : '2';
    for (const c of [...rot.classList]) if (c.startsWith('bf-')) rot.classList.remove(c);
    rot.classList.add(farg(s ?? ALLA));
    ritaFlikar();
    ritaBolag();
    ritaSidhuvud();
    ritaSidor();
    void ritaSidan();
    const titel = sidaId ? (arUtkast(sidaId) ? utkastTitel(sidaId) : sidaMed(sidaId)?.titel) : null;
    document.title = `${titel ? `${titel} – ` : ''}${s && s !== ALLA ? `${namnPa(s)} – ` : ''}Anteckningar – ${(document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]')?.content || 'Noterat')}`;
  };

  // ------------------------------------------------------------ Att gå någonstans
  const ga = (mal: { sektion: string | null; sida?: string | null }, satt: 'push' | 'replace' | 'ingen' = 'push', stangRutan = true) => {
    const fore = rot.dataset.niva;
    // En ny sida jag lämnar tom försvinner ur listan.
    const forra = sidaId;
    if (forra && forra !== (mal.sida ?? null) && arUtkast(forra) && formSida === forra && formOrord()) slangUtkast(forra);
    // En analys jag lämnar sparas som en ny version om den ändrats (src/lib/analysruta.ts).
    if (arAnalys(forra) && forra !== (mal.sida ?? null)) ab?.lamna();
    // På datorn visas alltid en flik – bolagslistan står ju bredvid.
    const till = mal.sektion ?? (smal.matches ? null : ALLA);
    const bytt = till !== sektion;
    sektion = till;
    let sida = mal.sida ?? null;
    // På datorn öppnar en flik sidan jag senast läste där – annars den senaste (under ett bolag den senaste anteckningen,
    // inte analysen).
    if (sektion && !sida && !smal.matches) {
      const l = sidorFor(sektion);
      const minns = lage.sida[sektion];
      sida = (minns && l.some((x) => x.id === minns) ? minns : (l.find((x) => !x.analys && !x.egen) ?? l[0])?.id) ?? null;
    }
    sidaId = sida;
    if (sektion) {
      oppnaFlik(sektion);
      lage.senast = sektion;
      if (sida) lage.sida[sektion] = sida;
    }
    sparaLage();
    if (bytt) {
      sidSokEl.value = '';
      sidSort = '';
      sortEl.value = '';
      visaAlla = false;
      sidordel.scrollTop = 0;
    }
    const u = adress(sektion, sidaId);
    if (satt === 'push' && u !== location.pathname + location.search) history.pushState(null, '', u);
    else if (satt === 'replace') history.replaceState(null, '', u);
    // Skrivläget på mobilen stängs när jag går till en annan sida – utkastet finns kvar. (Sidan på datorn sparas när
    // rutan får nästa sida, src/lib/anteckna.ts.)
    if (stangRutan) form?.dispatchEvent(new CustomEvent('anteckning:avbryt'));
    if (fore === '2' && smal.matches) listScroll = window.scrollY;
    ritaAllt();
    // Överst i det som nu visas: på mobilen delen, på datorn sidan om jag rullat ned i en lång anteckning – men
    // tillbaka i listan på mobilen dit jag var.
    const topp = rutor.getBoundingClientRect().top + window.scrollY - flikarEl.offsetHeight;
    if (smal.matches) {
      if (rot.dataset.niva === '2' && fore === '3') window.scrollTo(0, listScroll);
      else if (fore !== rot.dataset.niva || bytt) window.scrollTo(0, Math.min(window.scrollY, Math.max(0, rot.getBoundingClientRect().top + window.scrollY)));
    } else if (window.scrollY > topp) window.scrollTo(0, topp);
  };

  const stangFlik = (id: string) => {
    const o = ordnade();
    const i = o.findIndex((f) => f.id === id);
    lage.flikar = lage.flikar.filter((f) => f.id !== id);
    sparaLage();
    if (visad() === id) {
      const r = ordnade();
      const nasta = r[i] ?? r[i - 1];
      ga({ sektion: nasta?.id ?? (smal.matches ? null : ALLA) });
    } else {
      ritaFlikar();
      ritaBolag();
      ritaSidhuvud();
    }
  };

  /** Skrivläget för en sida (mobilen): Ändra på en sparad sida, Skriv på en ny. */
  const skriv_ = (id: string, falt: Falt | null) => {
    if (!form || !ram) return;
    const ny = lage.nya?.find((n) => n.id === id);
    if (falt) ladda({ falt, nyckel: `id:${id}`, rubrik: 'Ändra – sparas som en ny version' }, id);
    else
      ladda(
        {
          falt: null,
          id,
          bolag: ny?.bolag ?? [],
          nyckel: `id:${id}`,
          rubrik: ny?.mall?.titel ? ny.mall.titel : ny?.bolag.length ? `Ny sida ${arFlik(ny.bolag[0].id) ? 'i' : 'om'} ${ny.bolag[0].namn}` : 'Ny sida',
          ...(ny?.mall ? { mall: ny.mall } : {}),
        },
        id,
      );
    oppnaRuta(ram);
  };
  /** + Ny sida: en Namnlös sida i fliken jag står i (eller om bolaget jag skrev i sökrutan), med markören i rubriken. */
  const nySida = (b?: { id: string; namn: string; ny?: boolean }) => {
    if (!form || !ram) {
      location.href = '/anteckningar/?ny=1';
      return;
    }
    const s = visad();
    const sek = b ? b.id : (s ?? ALLA);
    if (b && b.ny && !namn[b.id]) namn[b.id] = b.namn;
    const bolag = b ? [b] : sek !== ALLA && sek !== UTAN ? [{ id: sek, namn: namnPa(sek), ...(bolagen.get(sek)?.ny ? { ny: true } : {}) }] : [];
    const id = nyttId();
    // En ny vecka i Veckoplanering börjar med mallen: rubriken, måndagen och rutorna för mål och att göra.
    const mall = sek === VECKOPLANERING ? nyVecka() : undefined;
    lage.nya = [...(lage.nya ?? []), { id, sektion: sek, bolag, tid: Date.now(), ...(mall ? { mall } : {}) }];
    sparaLage();
    slaIhop();
    ga({ sektion: sek, sida: id });
    if (dator()) form.dispatchEvent(new CustomEvent('anteckning:fokus', { detail: { var: mall ? 'ruta' : 'titel' } }));
    else skriv_(id, null);
  };
  /** Veckan för en ny veckoplan: den här veckan – på lördag och söndag nästa – eller den första efter som inte har en sida. */
  const nyVecka = (): Mall => {
    const dag = idagIso();
    const veckodag = new Date(`${dag}T00:00:00Z`).getUTCDay();
    let v = veckaAv(dag);
    if (veckodag === 6 || veckodag === 0) v = nastaVecka(v);
    const finns = new Set(sidorFor(VECKOPLANERING).map((x) => x.vecka ?? veckaAv(x.datum)));
    for (let i = 0; i < 60 && finns.has(v); i++) v = nastaVecka(v);
    const m = veckoMall(v);
    return { titel: m.titel, datum: m.datum, text: m.text, sort: 'tanke', prova: false };
  };
  /** + Ny flik: fliken får sitt namn och en första sida – den finns på sajten när sidan sparats. */
  const skapaFlik = (text: string) => {
    const namnet = text.trim().replace(/\s+/g, ' ').slice(0, 80);
    const id = flikIdFor(namnet);
    skaparFlik = false;
    if (!id) {
      ritaBolag();
      return;
    }
    if (!finnsFlik(id)) {
      lage.egna = [...(lage.egna ?? []), { id, namn: namnet, tid: Date.now() }];
      namn[id] = namnet;
      flikCache = null;
      sparaLage();
    }
    ga({ sektion: id });
    nySida();
  };
  const andra = () => {
    if (!visadFalt) return;
    skriv_(visadFalt.id, visadFalt);
  };

  // ------------------------------------------------------------ Knapparna och länkarna
  rot.addEventListener('click', (e) => {
    const m = e as MouseEvent;
    const t = e.target as HTMLElement;
    const a = t.closest<HTMLAnchorElement>('a[data-bok-ga]');
    if (a) {
      // Ctrl-, Cmd- och mittenklick öppnar i en ny flik i webbläsaren som vanligt.
      if (m.button !== 0 || m.metaKey || m.ctrlKey || m.shiftKey || m.altKey) return;
      e.preventDefault();
      const u = fran(new URL(a.href).searchParams);
      ga({ sektion: u.sektion, sida: u.sida });
      return;
    }
    const stang = t.closest<HTMLButtonElement>('[data-bok-stang]');
    if (stang) return stangFlik(stang.dataset.bokStang!);
    const grupp = t.closest<HTMLButtonElement>('[data-bok-grupp]');
    if (grupp) {
      const g = bok.grupper.find((x) => x.id === grupp.dataset.bokGrupp);
      if (!g) return;
      lage.grupper[g.id] = !(lage.grupper[g.id] ?? g.oppen);
      sparaLage();
      ritaBolag();
      rot.querySelector<HTMLElement>(`[data-bok-grupp="${CSS.escape(g.id)}"]`)?.focus();
      return;
    }
    if (t.closest('[data-bok-ny]')) return nySida();
    if (t.closest('[data-bok-nyflik]')) {
      skaparFlik = true;
      ritaBolag();
      bolagLista.querySelector<HTMLInputElement>('[data-bok-nyflik-namn]')?.focus();
      return;
    }
    const taFlik = t.closest<HTMLButtonElement>('[data-bok-taflik]');
    if (taFlik) {
      const id = taFlik.dataset.bokTaflik!;
      lage.egna = (lage.egna ?? []).filter((e) => e.id !== id);
      flikCache = null;
      sparaLage();
      return stangFlik(id);
    }
    if (t.closest('[data-bok-andra]')) return andra();
    if (t.closest('[data-bok-abskriv]')) {
      const r = analysRutan();
      const j = visadAnalys;
      if (!r || !j || !abRam) return;
      abLaddad = sidaFor(j);
      void r.ladda(j).then(() => oppnaRuta(abRam));
      return;
    }
    const skrivKnapp = t.closest<HTMLButtonElement>('[data-bok-skriv]');
    if (skrivKnapp) return skriv_(skrivKnapp.dataset.bokSkriv!, null);
    const slang = t.closest<HTMLButtonElement>('[data-bok-slang]');
    if (slang) {
      const id = slang.dataset.bokSlang!;
      slangUtkast(id);
      ga({ sektion: visad(), sida: null });
      return;
    }
    const fast = t.closest<HTMLButtonElement>('[data-bok-fast]');
    if (fast) {
      const f = lage.flikar.find((x) => x.id === fast.dataset.bokFast);
      if (!f) return;
      f.fast = !f.fast;
      sparaLage();
      ritaFlikar();
      ritaSidhuvud();
      return;
    }
    const nytt = t.closest<HTMLButtonElement>('[data-bok-nytt]');
    if (nytt) {
      const text = nytt.dataset.bokNytt ?? '';
      const k = [...bolagen.values()].find((b) => norm(b.namn) === norm(text));
      bolagSok.value = '';
      return nySida(k ? { id: k.id, namn: k.namn } : { id: slug(text), namn: text, ny: true });
    }
    if (t.closest('[data-bok-visaalla]')) {
      visaAlla = true;
      ritaSidor();
    }
  });
  // Sidan hämtas redan när jag pekar på den i listan.
  rot.addEventListener('pointerover', (e) => {
    const r = (e.target as HTMLElement).closest<HTMLElement>('[data-sida]');
    if (!r) return;
    if (arAnalys(r.dataset.sida!)) void hamtaAnalys(r.dataset.sida!);
    else if (!nuSparade.has(r.dataset.sida!) && !arUtkast(r.dataset.sida!)) void hamta(r.dataset.sida!);
  });
  bolagSok.addEventListener('input', ritaBolag);
  bolagSok.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const forsta = bolagLista.querySelector<HTMLElement>('a[data-bok-ga], [data-bok-nytt]');
      forsta?.click();
      if (forsta) {
        bolagSok.value = '';
        ritaBolag();
      }
    } else if (e.key === 'Escape' && bolagSok.value) {
      bolagSok.value = '';
      ritaBolag();
    }
  });
  // + Ny flik: namnet skrivs i listan – Enter skapar fliken, Esc (eller en tom ruta jag lämnar) ångrar.
  bolagLista.addEventListener('submit', (e) => {
    const f = (e.target as HTMLElement).closest<HTMLFormElement>('[data-bok-nyflikform]');
    if (!f) return;
    e.preventDefault();
    skapaFlik(f.querySelector<HTMLInputElement>('[data-bok-nyflik-namn]')?.value ?? '');
  });
  bolagLista.addEventListener('keydown', (e) => {
    const i = (e.target as HTMLElement).closest<HTMLInputElement>('[data-bok-nyflik-namn]');
    if (!i || e.key !== 'Escape') return;
    e.preventDefault();
    skaparFlik = false;
    ritaBolag();
    bolagLista.querySelector<HTMLElement>('[data-bok-nyflik]')?.focus();
  });
  bolagLista.addEventListener('focusout', (e) => {
    const i = (e.target as HTMLElement).closest<HTMLInputElement>('[data-bok-nyflik-namn]');
    if (!i || i.value.trim()) return;
    // Ett klick på Skapa med en tom ruta ska inte stänga den innan det hunnit fram.
    window.setTimeout(() => {
      if (!skaparFlik || bolagLista.contains(document.activeElement) && document.activeElement?.closest('[data-bok-nyflikform]')) return;
      skaparFlik = false;
      ritaBolag();
    }, 150);
  });
  baraMed.addEventListener('change', () => {
    lage.baraMed = baraMed.checked;
    sparaLage();
    ritaBolag();
  });
  sidSokEl.addEventListener('focus', hamtaSok);
  sidSokEl.addEventListener('input', () => {
    hamtaSok();
    ritaSidor();
  });
  sortEl.addEventListener('change', () => {
    sidSort = sortEl.value;
    ritaSidor();
  });
  // Anteckna i sidhuvudet och + Anteckning på mobilen pekar hit (?ny=1) – en ny sida, utan att sidan laddas om.
  document.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href]');
    if (!a || a.pathname !== location.pathname || a.closest('[data-bok]')) return;
    const p = new URL(a.href).searchParams;
    if (p.get('ny') !== '1') return;
    e.preventDefault();
    const u = fran(p);
    if (u.sektion && u.sektion !== visad()) ga({ sektion: u.sektion });
    nySida();
  });
  window.addEventListener('popstate', () => {
    const u = fran(new URLSearchParams(location.search));
    ga({ sektion: u.sektion, sida: u.sida }, 'ingen');
  });
  smal.addEventListener('change', () => {
    satLage();
    laddad = null;
    ritaAllt();
  });
  // Titeln medan jag skriver står direkt i listan.
  document.addEventListener('anteckning:utkast', (e) => {
    const d = (e as CustomEvent<{ id: string | null; titel: string }>).detail;
    if (!d?.id) return;
    utkastTitlar.set(d.id, d.titel);
    const rad = sidLista.querySelector<HTMLElement>(`[data-sida="${CSS.escape(d.id)}"] .bok-sidtitel`);
    if (rad) rad.textContent = d.titel || (arUtkast(d.id) ? 'Namnlös sida' : rad.textContent);
  });

  // Det jag sparar eller tar bort syns direkt. Sidan på datorn sparar sig själv (tyst) – då ritas bara listorna om. En
  // anteckning sparad i skrivläget öppnas i fliken jag skrev den i (eller i dess första bolag).
  document.addEventListener('anteckning:sparad', (e) => {
    const d = (e as CustomEvent<{ falt?: Falt; id?: string; borttagen?: boolean; tyst?: boolean }>).detail;
    slaIhop();
    cache.delete(d.falt?.id ?? d.id ?? '');
    if (d.falt && !d.tyst) {
      const f = d.falt;
      const s = visad();
      const har = s === ALLA || (s === UTAN ? f.bolag.length === 0 : s !== null && f.bolag.includes(s));
      ga({ sektion: har ? s : (f.bolag[0] ?? UTAN), sida: f.id }, 'push', false);
    } else if (d.falt) {
      ritaFlikar();
      ritaBolag();
      ritaSidhuvud();
      ritaSidor();
      if (d.falt.id === laddad) {
        const t = sidanTillagg.querySelector<HTMLButtonElement>('[data-an-ta-bort]');
        if (t) t.dataset.titel = d.falt.titel;
        // En ny sida som just sparats får knapparna för en sparad sida.
        if (sidanTillagg.querySelector('[data-bok-slang]')) tillagg(tillaggHtml(d.falt.id, d.falt.titel, null));
      }
    } else ritaAllt();
  });

  // ------------------------------------------------------------ Start
  history.scrollRestoration = 'manual';
  slaIhop();
  baraMed.checked = Boolean(lage.baraMed);
  const start = fran(new URLSearchParams(location.search));
  const kand = lage.senast && (lage.senast === ALLA || lage.senast === UTAN || bolagen.has(lage.senast) || finnsFlik(lage.senast)) ? lage.senast : ALLA;
  // En analys som sparats: listan visar den direkt, och på mobilen texten som den står i rutan.
  document.addEventListener('analys:sparad', (e) => {
    const sida = (e as CustomEvent<{ bolag: string; sida: string }>).detail?.sida;
    if (sida) abCache.delete(sida);
    byggAnalyser();
    ritaBolag();
    ritaSidor();
    if (!dator() && sida && sidaId === sida && visadAnalys) {
      const s = visad();
      const reg = analysSidor.find((x) => x.id === sidaId);
      if (s && reg) fore(lasAnalysHtml(s, reg, visadAnalys, analysRutan()?.html() || undefined));
    }
  });
  if (start.sektion) ga({ sektion: start.sektion, sida: start.sida }, 'replace');
  else if (start.ny || !smal.matches) ga({ sektion: start.ny ? ALLA : kand }, 'replace');
  else ga({ sektion: null }, 'replace');
  if (start.ny) nySida();
}
