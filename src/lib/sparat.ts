// Sparat: materialet jag vill gå tillbaka till, tänka vidare på och skriva om – ett svar i sparringen, en markerad text,
// en hel sida på sajten, en länk utanför sajten eller en egen anteckning, med varför (min kommentar), ett tema och märket
// Att skriva om. Varje sparad post är inlägg i dagboken (typ sparat, worker/inlaggsdelar.js, sparade med knappen Spara –
// src/lib/spara.ts); posten har ett id, det senaste inlägget per id gäller och borttagen tar bort den. Innehållet hämtas
// ur källan vid bygget – svaret ur sparring/, markeringen ur dagboken (src/lib/markeringar.ts) – med texten som
// sparades (utdrag) som reserv när källan inte längre finns.
//
// Materialet förbrukas inte (sedan 4 november 2026): ett månadsbrev (huvudets sparat) eller en text i texter/ (mail,
// blogginlägg – huvudets underlag) använder posten, och kortet visar var den använts. Det som väntar är det som är
// märkt Att skriva om och inte använt någonstans än. Tankarna i dagboken märkta Att skriva om (markning manadsbrev)
// står med som tankar. Temat är ryggraden: varje tema har en egen sida, en tråd med det sparade, tankarna och texterna
// i tidsordning (/sparat/tema/<slug>/). Sidan /sparat/, temasidorna, sparringsvaren, markeringarna och
// dist/sparat.json (för månadsbrevet och texterna) läser härifrån.
import { data, url, rentText, type DagbokPost } from './data';
import { allaSvar, svarUrl } from './sparring';
import { markeringar, type Farg } from './markeringar';
import { texter, SLAG_NAMN as TEXT_SLAG } from './texter';

export type Slag = 'sparring' | 'markering' | 'sida' | 'lank' | 'anteckning' | 'tanke';
export const SLAG_NAMN: Record<Slag, string> = {
  sparring: 'Sparringsvar',
  markering: 'Markerad text',
  sida: 'Sida',
  lank: 'Länk',
  anteckning: 'Anteckning',
  tanke: 'Tanke',
};

/** Fälten som sparades – det rutan behöver för att ändra posten (en ändring sparar alla fält igen). */
export type Falt = {
  id: string;
  slag: Exclude<Slag, 'tanke'>;
  sida?: string;
  ankare?: string;
  url?: string;
  titel: string;
  rubrik?: string;
  utdrag?: string;
  kommentar?: string;
  tema?: string;
  skriva: boolean;
  bolag: string[];
};

/** Var posten använts: ett månadsbrev, ett mail eller ett blogginlägg. */
export type Anvandning = { slag: 'manadsbrev' | 'mail' | 'blogg'; id: string; titel: string; href: string; datum: Date };

export type Sparad = {
  id: string;
  slag: Slag;
  titel: string;
  rubrik?: string;
  /** Adressen: platsen på sajten (sidan#ankaret) eller länken utanför. */
  href: string;
  extern: boolean;
  /** Mina ord: varför jag sparade det (för en anteckning: anteckningen). */
  kommentar?: string;
  tema?: string;
  /** Att skriva om – märket (för en tanke: märkningen manadsbrev). */
  skriva: boolean;
  bolag: string[];
  /** När posten sparades (senast den sparades efter att ha tagits bort) och ändrades; inlägget med den senaste. */
  sparad: Date;
  andrad: Date;
  inlagg: string;
  /** Innehållet ur källan: texten, html för ett sparringsvar och en tanke, och vems ord det är. */
  innehall: {
    text: string;
    html?: string;
    vems: 'claude' | 'egen' | 'annan';
    /** Var texten står i repot (sparringens fil, dagbokens inlägg) – för månadsbrevet och texterna. */
    fil?: string;
    /** Den markerade textens färg och min kommentar i markeringen (det sparade för en markerad text). */
    farg?: Farg;
    mkKommentar?: string;
    /** Källan finns inte längre – texten är den som sparades. */
    saknas?: boolean;
  };
  /** Breven och texterna som använt posten, äldst först. */
  anvant: Anvandning[];
  /** Fälten som sparades (inte för tankar, som ändras i dagboken). */
  falt?: Falt;
};

const MAN = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];
const kort = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** Temats adress: små bokstäver, å/ä/ö utan prickar och bindestreck – "AI-investeringarna" → ai-investeringarna. */
export function temaSlug(tema: string): string {
  return (
    tema
      .toLowerCase()
      .replace(/[åä]/g, 'a')
      .replace(/ö/g, 'o')
      .replace(/é/g, 'e')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'tema'
  );
}
export const temaUrl = (tema: string) => `/sparat/tema/${temaSlug(tema)}/`;

/** Läget per sparad post ur dagboken: det senaste inlägget per id, utan de borttagna. sparad är när posten senast
 *  sparades efter att ha tagits bort (eller första gången). Det gamla märket manadsbrev läses som skriva. */
export function sparatUr(dagbok: DagbokPost[]): Map<string, { falt: Falt; sparad: Date; andrad: Date; inlagg: string }> {
  const inlagg = dagbok
    .filter((p) => p.data.typ === 'sparat' && p.data.sparat)
    .sort((a, b) => a.data.skriven.getTime() - b.data.skriven.getTime() || a.id.localeCompare(b.id));
  const per = new Map<string, { falt: Falt; sparad: Date; andrad: Date; inlagg: string }>();
  for (const p of inlagg) {
    const d = p.data;
    const id = d.sparat!;
    if (d.borttagen) {
      per.delete(id);
      continue;
    }
    if (!d.slag || !d.titel) continue;
    const fore = per.get(id);
    per.set(id, {
      falt: {
        id,
        slag: d.slag,
        ...(d.sida ? { sida: d.sida } : {}),
        ...(d.ankare ? { ankare: d.ankare } : {}),
        ...(d.url ? { url: d.url } : {}),
        titel: d.titel,
        ...(d.rubrik ? { rubrik: d.rubrik } : {}),
        ...(d.utdrag ? { utdrag: d.utdrag } : {}),
        ...(d.kommentar ? { kommentar: d.kommentar } : {}),
        ...(d.tema ? { tema: d.tema } : {}),
        skriva: d.skriva === true || (d.skriva === undefined && d.manadsbrev === true),
        bolag: d.bolag,
      },
      sparad: fore?.sparad ?? d.skriven,
      andrad: d.skriven,
      inlagg: p.id,
    });
  }
  return per;
}

let cache: { sparade: Sparad[]; tankar: Sparad[] } | null = null;

/** Allt sparat och alla tankar med ett tema eller märkta Att skriva om – sparade: det sparade och de märkta tankarna,
 *  senast först; tankar: alla tankar med tema eller märkning (för temasidorna). */
async function ladda() {
  if (cache) return cache;
  const d = await data();
  const svar = new Map((await allaSvar()).map((s) => [s.id, s]));
  const sidor = await markeringar();
  // Användningen: månadsbreven (huvudets sparat) och texterna (underlag och dagbok) – id → breven och texterna.
  const anvant = new Map<string, Anvandning[]>();
  const lagg = (id: string, a: Anvandning) => {
    const l = anvant.get(id) ?? [];
    if (!l.some((x) => x.id === a.id)) l.push(a);
    anvant.set(id, l);
  };
  const brevenStigande = [...d.manader].sort((a, b) => (a.data.manad ?? a.id).localeCompare(b.data.manad ?? b.id));
  for (const m of brevenStigande) {
    const manad = m.data.manad ?? m.id.slice(0, 7);
    const a: Anvandning = { slag: 'manadsbrev', id: m.id, titel: m.data.rubrik ?? `Månadsbrev ${manad}`, href: url.manad(m.id), datum: new Date(`${manad}-01T00:00:00Z`) };
    for (const id of m.data.sparat ?? []) lagg(id, a);
  }
  for (const t of await texter()) {
    const a: Anvandning = { slag: t.slag, id: t.id, titel: `${TEXT_SLAG[t.slag]}: ${t.titel}`, href: t.href, datum: t.datum };
    for (const id of t.underlag) lagg(id, a);
    for (const id of t.dagbok) lagg(`tanke-${id}`, a);
  }
  const ut: Sparad[] = [];
  for (const { falt: f, sparad, andrad, inlagg } of sparatUr(d.dagbok).values()) {
    let href = f.url ?? (f.sida ? `${f.sida}${f.ankare ? `#${f.ankare}` : ''}` : '/sparat/');
    let bolag = f.bolag;
    let innehall: Sparad['innehall'] = { text: f.utdrag ?? '', vems: 'annan' };
    if (f.slag === 'sparring' && f.ankare) {
      const s = svar.get(f.ankare);
      if (s) {
        href = svarUrl(s);
        innehall = { text: s.text, html: s.html, vems: 'claude', fil: `sparring/${s.fil.slice(0, 4)}/${s.fil}.md` };
        if (!bolag.length) bolag = s.bolag;
      } else innehall = { text: f.utdrag ?? '', vems: 'claude', saknas: true };
    } else if (f.slag === 'markering' && f.sida && f.ankare) {
      const m = sidor.get(f.sida)?.markeringar.find((x) => x.id === f.ankare);
      innehall = m
        ? { text: m.citat, vems: f.sida.startsWith('/sparring/') ? 'claude' : 'annan', farg: m.farg, ...(m.kommentar ? { mkKommentar: m.kommentar } : {}), fil: `dagbok/${m.inlagg.slice(0, 4)}/${m.inlagg}.md` }
        : { text: f.utdrag ?? '', vems: 'annan', saknas: Boolean(f.utdrag) };
      if (!bolag.length && m) bolag = m.bolag;
    } else if (f.slag === 'anteckning') {
      innehall = { text: f.kommentar ?? '', vems: 'egen' };
    }
    ut.push({
      id: f.id,
      slag: f.slag,
      titel: f.titel,
      ...(f.rubrik ? { rubrik: f.rubrik } : {}),
      href,
      extern: Boolean(f.url),
      ...(f.kommentar && f.slag !== 'anteckning' ? { kommentar: f.kommentar } : {}),
      ...(f.tema ? { tema: f.tema } : {}),
      skriva: f.skriva,
      bolag,
      sparad,
      andrad,
      inlagg,
      innehall,
      anvant: (anvant.get(f.id) ?? []).sort((a, b) => a.datum.getTime() - b.datum.getTime()),
      falt: f,
    });
  }
  // Tankarna: de med tema eller märkta Att skriva om. En märkt tanke tas med av månadens brev (prompten, avsnitt 8).
  const brevForManad = new Map(brevenStigande.filter((m) => !m.data.portfolj).map((m) => [m.data.manad ?? m.id, m]));
  const tankar: Sparad[] = [];
  for (const p of d.dagbok) {
    if (p.data.typ !== 'tanke' || (!p.data.tema && !p.data.markning.includes('manadsbrev'))) continue;
    const html = p.rendered?.html ?? '';
    const text = rentText(html).replace(/\s+/g, ' ').trim();
    const skriva = p.data.markning.includes('manadsbrev');
    const manad = p.data.datum.toISOString().slice(0, 7);
    const m = skriva ? brevForManad.get(manad) : undefined;
    const anv = [...(anvant.get(`tanke-${p.id}`) ?? [])];
    if (m) anv.push({ slag: 'manadsbrev', id: m.id, titel: m.data.rubrik ?? `Månadsbrev ${manad}`, href: url.manad(m.id), datum: new Date(`${manad}-01T00:00:00Z`) });
    tankar.push({
      id: `tanke-${p.id}`,
      slag: 'tanke',
      titel: p.data.tema ? `Tanke: ${p.data.tema}` : kort(text, 90) || 'Tanke',
      href: url.dagbok(p.id),
      extern: false,
      ...(p.data.tema ? { tema: p.data.tema } : {}),
      skriva,
      bolag: p.data.bolag,
      sparad: p.data.skriven,
      andrad: p.data.skriven,
      inlagg: p.id,
      innehall: { text, html, vems: 'egen', fil: `dagbok/${p.id.slice(0, 4)}/${p.id}.md` },
      anvant: anv.sort((a, b) => a.datum.getTime() - b.datum.getTime()),
    });
  }
  const nyast = (a: Sparad, b: Sparad) => b.sparad.getTime() - a.sparad.getTime() || b.id.localeCompare(a.id);
  cache = { sparade: [...ut, ...tankar.filter((t) => t.skriva)].sort(nyast), tankar: tankar.sort(nyast) };
  return cache;
}

/** Allt sparat – och tankarna märkta Att skriva om – senast först. */
export async function sparade(): Promise<Sparad[]> {
  return (await ladda()).sparade;
}

/** Tankarna i dagboken med ett tema eller märkta Att skriva om, senast först – för temasidorna och texterna. */
export async function tankar(): Promise<Sparad[]> {
  return (await ladda()).tankar;
}

/** Det som väntar: märkt Att skriva om och inte använt i något brev eller någon text än, äldst först. */
export async function vantar(): Promise<Sparad[]> {
  return (await sparade()).filter((s) => s.skriva && !s.anvant.length).reverse();
}

/** Det sparade på en sida (sidans adress), för knapparna Spara: postens id → fälten. Med sidan själv (en hel sida). */
export async function forSida(sida: string): Promise<Record<string, Falt>> {
  const ut: Record<string, Falt> = {};
  for (const s of await sparade()) if (s.falt && s.falt.sida === sida) ut[s.id] = s.falt;
  return ut;
}

export type Tema = { namn: string; slug: string; href: string; antal: number; texter: number; senast: Date };

/** Temana – i det sparade, i tankarna och i texterna – med antalet poster och texter, senast använda först. Samma
 *  tema skrivet på olika sätt ("AI-åtagandena", "ai-åtagandena") blir ett (slugen); namnet är det senast använda. */
export async function temaLista(): Promise<Tema[]> {
  const { sparade: s, tankar } = await ladda();
  const per = new Map<string, Tema>();
  const lagg = (namn: string, nar: Date, text = false) => {
    const slug = temaSlug(namn);
    const t = per.get(slug) ?? { namn, slug, href: `/sparat/tema/${slug}/`, antal: 0, texter: 0, senast: nar };
    if (text) t.texter++;
    else t.antal++;
    if (nar >= t.senast) {
      t.senast = nar;
      t.namn = namn;
    }
    per.set(slug, t);
  };
  const sedda = new Set<string>();
  for (const x of [...s, ...tankar]) {
    if (!x.tema || sedda.has(x.id)) continue;
    sedda.add(x.id);
    lagg(x.tema, x.andrad);
  }
  for (const t of await texter()) if (t.tema) lagg(t.tema, t.datum, true);
  return [...per.values()].sort((a, b) => b.senast.getTime() - a.senast.getTime() || a.namn.localeCompare(b.namn, 'sv'));
}

/** Temanas namn – för förslagen i rutan Spara och i formuläret, senast använda först. */
export async function teman(): Promise<string[]> {
  return (await temaLista()).map((t) => t.namn);
}

/** Ett temas tråd: det sparade och tankarna på temat, äldst först, och texterna. */
export async function temaTrad(slug: string) {
  const { sparade: s, tankar } = await ladda();
  const sedda = new Set<string>();
  const poster = [...s, ...tankar]
    .filter((x) => x.tema && temaSlug(x.tema) === slug && !sedda.has(x.id) && sedda.add(x.id))
    .sort((a, b) => a.sparad.getTime() - b.sparad.getTime() || a.id.localeCompare(b.id));
  const txt = (await texter()).filter((t) => t.tema && temaSlug(t.tema) === slug).sort((a, b) => a.datum.getTime() - b.datum.getTime());
  return { poster, texter: txt };
}

/** "November 2026" – månaden posten sparades, för sidans rubriker. */
export const manadRubrik = (d: Date) => {
  const s = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit' }).format(d);
  const [ar, man] = s.split('-').map(Number);
  const n = MAN[man - 1];
  return `${n[0].toUpperCase()}${n.slice(1)} ${ar}`;
};
