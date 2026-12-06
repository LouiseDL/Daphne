// Anteckningarna: mina anteckningar om bolagen – det som förut stod i OneNote (sedan 16 november 2026). Tankar, egna
// analyser, bolagsmöten, kvartalsuppföljningar och spontana tankar, skrivna på sajten (sidan /anteckningar/ och fliken
// Anteckningar på bolagssidan, src/components/AnteckningRuta.astro och src/lib/anteckna.ts).
//
// Varje anteckning är inlägg i dagboken (typ anteckning, worker/inlagg.js): anteckningen har ett id (an-…) och det
// senaste inlägget per id gäller. Ändra sparar ett nytt inlägg med samma id – en ny version; de gamla står kvar, låsta
// som allt i dagboken, och syns under Tidigare versioner – och Ta bort ett inlägg med borttagen: true (Återställ sparar
// den senaste versionen igen). prova: true på en version = Sparringpartnern prövar just den versionen (svaret har
// avser_typ anteckning, avser = anteckningens id och andring = versionens inlägg).
//
// Flikarna (sedan 18 november 2026, src/lib/flikar.ts): id:n som börjar med flik- i listan över bolag är avsnitt i
// anteckningsboken – Veckoplanering, Analytikermöten, Breda tankar och mina egna – inte bolag. Fliken Analyser
// (flik-analyser) har inga anteckningar: ett inlägg där är en version av en egen analys (src/lib/egenanalys.ts) och
// hoppas över här. bolag är bara bolagen
// (bolagssidorna, korpusen, markeringarna, frågorna och bedömningen läser den), flikar flikarna och bolagOchFlikar båda
// i den ordning jag satte dem (rutan och anteckningsboken).
//
// Sidan /anteckningar/, anteckningens sida, bolagssidan (fliken Anteckningar), bolagsbilden, korpusen (fliken Allt och
// sökningen på betydelse) och Mina frågor och teser läser härifrån.
import { data, type DagbokPost } from './data';
import { allaSvar, besvarar, type Svar } from './sparring';
import { anteckningHtml, utanRubrikrad, renText as renMd } from './anteckningmd';
import { arFlik, fastNamn, namnUrId, FASTA_FLIKAR, ANALYSER } from './flikar';
import { ONEPAGER_FLIK } from './onepagertext';

export type Sort = 'tanke' | 'analys' | 'mote' | 'kvartal' | 'spontan';
export const SORT_NAMN: Record<Sort, string> = {
  tanke: 'Tanke',
  spontan: 'Spontan tanke',
  mote: 'Bolagsmöte',
  kvartal: 'Kvartalsuppföljning',
  analys: 'Egen analys',
};
/** Ordningen i rutan och i filtren. */
export const SORTER: Sort[] = ['tanke', 'spontan', 'mote', 'kvartal', 'analys'];
/** Sorterna där Pröva med Sparringpartnern är förvalt i en ny anteckning – det som är tankar, inte referat. */
export const PROVA_FORVALT: Sort[] = ['tanke', 'spontan'];

export type Version = {
  /** Versionens inlägg i dagboken (filnamnet utan .md). */
  inlagg: string;
  skriven: Date;
  datum: Date;
  sort: Sort;
  titel: string;
  /** Bolagen – utan flikarna. */
  bolag: string[];
  /** Flikarna i anteckningsboken (flik-…). */
  flikar: string[];
  prova: boolean;
  /** Mina ord: texten som Markdown, och som HTML så som sajten visar den (src/lib/anteckningmd.ts – en radbrytning är
   *  en radbrytning, som i OneNote; utan första raden när den blev rubriken). */
  text: string;
  html: string;
};

export type Anteckning = {
  id: string;
  href: string;
  sort: Sort;
  titel: string;
  /** Bolagen – utan flikarna (bolagssidorna, korpusen, markeringarna, frågorna). */
  bolag: string[];
  /** Flikarna i anteckningsboken (flik-…, src/lib/flikar.ts). */
  flikar: string[];
  /** Bolagen och flikarna i den ordning jag satte dem – rutan och anteckningsboken. */
  bolagOchFlikar: string[];
  /** Namnen på bolag som sajten inte kände när jag skrev, och flikarnas namn: id → namnet. */
  bolagsnamn: Record<string, string>;
  /** Dagen anteckningen gäller (mötets eller rapportens dag) – den senaste versionens. */
  datum: Date;
  /** När den först skrevs och senast ändrades. */
  skapad: Date;
  andrad: Date;
  /** Den senaste versionens inlägg. */
  inlagg: string;
  text: string;
  html: string;
  /** Texten utan formatering (och utan rubrikraden), för utdrag och sökning i listan. */
  ren: string;
  /** Den senaste versionen ber Sparringpartnern pröva den. */
  prova: boolean;
  /** Den senaste versionen som bad om att prövas (dess inlägg) – Sparringpartnerns svar gäller den. */
  provaInlagg: string | null;
  /** Alla versioner, äldst först. */
  versioner: Version[];
  /** Sparringpartnerns svar, äldst först. */
  svar: Svar[];
  /** Den senaste versionen som bad om att prövas har inget svar än. */
  vantarPaSvar: boolean;
  /** Togs bort (står under Borttagna på /anteckningar/ och kan återställas). */
  borttagen: boolean;
  borttagenNar?: Date;
};

export const anteckningUrl = (id: string) => `/anteckningar/${id}/`;

/** Texten utan bilder, länkadresser och formatering – som den läses (src/lib/anteckningmd.ts). */
export function renText(md: string): string {
  return renMd(md);
}
export const utdrag = (s: string, n = 280) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1).replace(/\s+\S*$/, '')} …` : t;
};

/** Läget per anteckning ur dagboken: alla versioner, den senaste gäller; en borttagen anteckning har borttagen. En
 *  anteckning i fliken Analyser är ingen anteckning utan en version av en av mina egna analyser (src/lib/egenanalys.ts)
 *  – den står på analysens sida, inte här. Detsamma gäller en version av en one-pager (fliken flik-onepager,
 *  src/lib/onepager.ts), som står på one-pagerns sida. */
export function anteckningarUr(dagbok: DagbokPost[], svar: Svar[] = []): Anteckning[] {
  const inlagg = dagbok
    .filter((p) => p.data.typ === 'anteckning' && p.data.anteckning && !p.data.bolag.includes(ANALYSER) && !p.data.bolag.includes(ONEPAGER_FLIK))
    .sort((a, b) => a.data.skriven.getTime() - b.data.skriven.getTime() || a.id.localeCompare(b.id));
  const per = new Map<string, { versioner: Version[]; bolagsnamn: Record<string, string>; rader: Map<string, string[]>; borttagen?: Date }>();
  for (const p of inlagg) {
    const d = p.data;
    const id = d.anteckning!;
    let a = per.get(id);
    if (!a) per.set(id, (a = { versioner: [], bolagsnamn: {}, rader: new Map() }));
    if (d.borttagen) {
      a.borttagen = d.skriven;
      continue;
    }
    if (!d.sort || !d.titel) continue;
    // En ny version efter en borttagning (Återställ) tar tillbaka anteckningen.
    a.borttagen = undefined;
    if (d.bolagsnamn) Object.assign(a.bolagsnamn, d.bolagsnamn);
    const text = (p.body ?? '').trim();
    a.rader.set(p.id, d.bolag);
    a.versioner.push({
      inlagg: p.id,
      skriven: d.skriven,
      datum: d.datum,
      sort: d.sort,
      titel: d.titel,
      bolag: d.bolag.filter((b) => !arFlik(b)),
      flikar: d.bolag.filter(arFlik),
      prova: d.prova === true,
      text,
      html: anteckningHtml(utanRubrikrad(text, d.titel)),
    });
  }
  // Sparringpartnerns svar per anteckning (också i ett samlat svar), äldst först.
  const svarPer = new Map<string, Svar[]>();
  for (const s of svar)
    for (const k of besvarar(s))
      if (k.avser_typ === 'anteckning') {
        const l = svarPer.get(k.avser) ?? [];
        if (!l.includes(s)) l.push(s);
        svarPer.set(k.avser, l);
      }
  const ut: Anteckning[] = [];
  for (const [id, a] of per) {
    const v = a.versioner;
    if (!v.length) continue;
    const s = v[v.length - 1];
    const prov = [...v].reverse().find((x) => x.prova) ?? null;
    const svaren = (svarPer.get(id) ?? []).sort((x, y) => x.datum.getTime() - y.datum.getTime());
    // Svaret gäller versionen det skrevs för (andring); ett svar utan andring räknas för den senaste.
    const besvarad =
      prov &&
      svaren.some((x) => besvarar(x).some((k) => k.avser_typ === 'anteckning' && k.avser === id && (!k.andring || k.andring === prov.inlagg)));
    ut.push({
      id,
      href: anteckningUrl(id),
      sort: s.sort,
      titel: s.titel,
      bolag: s.bolag,
      flikar: s.flikar,
      bolagOchFlikar: a.rader.get(s.inlagg) ?? [...s.flikar, ...s.bolag],
      bolagsnamn: Object.fromEntries(Object.entries(a.bolagsnamn).filter(([b]) => s.bolag.includes(b) || s.flikar.includes(b))),
      datum: s.datum,
      skapad: v[0].skriven,
      andrad: s.skriven,
      inlagg: s.inlagg,
      text: s.text,
      html: s.html,
      ren: renText(utanRubrikrad(s.text, s.titel)),
      prova: s.prova,
      provaInlagg: prov?.inlagg ?? null,
      versioner: v,
      svar: svaren,
      vantarPaSvar: Boolean(prov && !besvarad && s.prova),
      borttagen: Boolean(a.borttagen),
      ...(a.borttagen ? { borttagenNar: a.borttagen } : {}),
    });
  }
  // Senaste först: dagen anteckningen gäller, och samma dag den senast skrivna.
  return ut.sort((x, y) => y.datum.getTime() - x.datum.getTime() || y.andrad.getTime() - x.andrad.getTime());
}

let cache: Anteckning[] | null = null;
async function alla(): Promise<Anteckning[]> {
  if (cache) return cache;
  const { dagbok } = await data();
  cache = anteckningarUr(dagbok, await allaSvar());
  return cache;
}

/** Anteckningarna som gäller nu (inte de borttagna), senaste först. */
export async function anteckningar(): Promise<Anteckning[]> {
  return (await alla()).filter((a) => !a.borttagen);
}
/** De borttagna – står under Borttagna på /anteckningar/ och kan återställas. */
export async function borttagnaAnteckningar(): Promise<Anteckning[]> {
  return (await alla()).filter((a) => a.borttagen).sort((x, y) => (y.borttagenNar?.getTime() ?? 0) - (x.borttagenNar?.getTime() ?? 0));
}
/** En anteckning, också en borttagen (dess sida finns kvar). */
export async function anteckning(id: string): Promise<Anteckning | undefined> {
  return (await alla()).find((a) => a.id === id);
}
/** Bolagets anteckningar, senaste först. */
export async function anteckningarFor(bolagId: string): Promise<Anteckning[]> {
  return (await anteckningar()).filter((a) => a.bolag.includes(bolagId));
}
/** Alla anteckningar och versioner, för sidorna som behöver en sida per anteckning. */
export async function allaAnteckningar(): Promise<Anteckning[]> {
  return alla();
}

/** Namnen på bolag som bara anteckningarna känner (skrivna för hand i rutan) och flikarnas namn: id → namnet. Det
 *  senast sparade namnet gäller. */
export async function antecknadeNamn(): Promise<Map<string, string>> {
  const ut = new Map<string, string>();
  for (const a of [...(await alla())].sort((x, y) => x.andrad.getTime() - y.andrad.getTime()))
    for (const [id, n] of Object.entries(a.bolagsnamn)) ut.set(id, n);
  return ut;
}

/** En fliks namn: det senast sparade, annars de fasta flikarnas, annars ur id:t. */
export async function flikNamn(id: string): Promise<string> {
  return (await antecknadeNamn()).get(id) ?? fastNamn(id) ?? namnUrId(id);
}

export type Flik = { id: string; namn: string; antal: number; senast: Date | null; fast: boolean };
/** Flikarna i anteckningsboken: de fasta i sin ordning och sedan mina egna efter namnet. En egen flik finns så länge
 *  den har en sida – tas den sista bort försvinner fliken, och kommer tillbaka om sidan återställs. */
export async function flikarna(): Promise<Flik[]> {
  const nu = await anteckningar();
  const per = new Map<string, Anteckning[]>();
  for (const a of nu) for (const f of a.flikar) per.set(f, [...(per.get(f) ?? []), a]);
  const rad = async (id: string, fast: boolean): Promise<Flik> => {
    const l = per.get(id) ?? [];
    return { id, namn: await flikNamn(id), antal: l.length, senast: l[0]?.datum ?? null, fast };
  };
  const fasta = await Promise.all(FASTA_FLIKAR.map((f) => rad(f.id, true)));
  const egna = await Promise.all([...per.keys()].filter((id) => !fastNamn(id)).map((id) => rad(id, false)));
  return [...fasta, ...egna.sort((a, b) => a.namn.localeCompare(b.namn, 'sv'))];
}

/** Det rutan behöver för att ändra en anteckning – och kvittensen i webbläsaren efter att den sparats. */
/** bolag i fälten är bolagen och flikarna – så som rutan sparar dem. */
export type Falt = { id: string; sort: Sort; titel: string; bolag: string[]; bolagsnamn?: Record<string, string>; datum: string; text: string; prova: boolean; inlagg: string; andrad: string };
export function falt(a: Anteckning): Falt {
  return {
    id: a.id,
    sort: a.sort,
    titel: a.titel,
    bolag: a.bolagOchFlikar,
    ...(Object.keys(a.bolagsnamn).length ? { bolagsnamn: a.bolagsnamn } : {}),
    datum: a.datum.toISOString().slice(0, 10),
    text: a.text,
    prova: a.prova,
    inlagg: a.inlagg,
    andrad: a.andrad.toISOString(),
  };
}

/** Texten som ren text, för sökning i listan: titeln, bolagen och orden. */
export const sokText = (a: Anteckning, namn: (id: string) => string) =>
  [a.titel, ...a.bolag.map(namn), a.ren].join(' ').toLowerCase();
