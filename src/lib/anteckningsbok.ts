// Anteckningsboken (sidan /anteckningar/, sedan 17 november 2026): mina anteckningar ordnade som en anteckningsbok i
// OneNote – flikarna och bolagen jag har öppna överst, i var sin färg, till vänster flikarna (sedan 18 november 2026:
// Allmänt, Veckoplanering, Analytikermöten, Breda tankar och mina egna, src/lib/flikar.ts) och bolagslistan (sökbar och
// uppdelad på portföljerna, analyslistan, bevakningslistan, de sålda och övriga), flikens eller bolagets sidor
// (anteckningar) i mitten och den öppna sidan till höger. Det här är bokens data när sajten byggs; skriptet i
// webbläsaren är src/lib/bok.ts.
//
// Fliken Analyser har analyserna i Analysdatabanken och mina egna analyser ur Drive (sedan 18 november 2026,
// src/lib/egenanalys.ts) – texten hämtas när analysen öppnas (/anteckningar/analys/<bolag>.json och
// /anteckningar/egen/<id>.json).
//
// Sidan bäddar in bolagen och anteckningarnas register (rubrik, sort, dag, bolag och ett kort utdrag) – texten hämtas
// när sidan öppnas: /anteckningar/<id>.json (src/pages/anteckningar/[id].json.ts), och sökningen i texten läser
// /anteckningar/sok.json först när jag söker. Anteckningarna själva är inlägg i dagboken (src/lib/anteckningar.ts).
import { bolagsrader, bolagsnamn } from './bolagsbild';
import { anteckningar, borttagnaAnteckningar, allaAnteckningar, falt, flikarna, utdrag, SORT_NAMN, type Anteckning, type Falt, type Sort } from './anteckningar';
import { VECKOPLANERING } from './flikar';
import { analyser, STATUS as ANALYS_STATUS, DOM_NAMN } from './analysdatabank';
import { analysversioner, senasteVersion, arSkrivbar } from './analysversioner';
import { rutor, veckaAv } from './veckoplanering';
import { medAvbockningar } from './analyslista';
import { onepagers } from './onepager';
import { anteckningHtml, utanRubrikrad } from './anteckningmd';
import { anteckningsbolag } from './anteckningsbolag';
import { data, kortArStockholm, klockslag } from './data';
import { SLAG, STATUS, STATUS_TAGG, svarUrl } from './sparring';

/** En grupp i bolagslistan: en portfölj (pf:<id>), analyslistan, bevakningslistan, de sålda eller övriga. */
export type BokGrupp = { id: string; namn: string; oppen: boolean };
/** Ett bolag i listan: grupperna det står i (ett bolag som ägs i två portföljer står under båda) och mina anteckningar. */
export type BokBolag = { id: string; namn: string; alias?: string[]; grupper: string[]; antal: number; senast?: string };
/** En flik (src/lib/flikar.ts): de fasta och mina egna, med antalet sidor. */
export type BokFlik = { id: string; namn: string; antal: number; fast?: true };
/** En sida i registret – en anteckning utan texten. */
export type BokSida = {
  id: string;
  titel: string;
  sort: Sort;
  /** Dagen anteckningen gäller, ÅÅÅÅ-MM-DD. */
  datum: string;
  /** Bolagen och flikarna (flik-…). */
  bolag: string[];
  andrad: string;
  inlagg: string;
  utdrag: string;
  vantar?: true;
  svar?: number;
  /** En sida i Veckoplanering: veckan och rutorna – klara och alla (src/lib/veckoplanering.ts). */
  vecka?: string;
  rutor?: [number, number];
};
export type BokBorttagen = { id: string; titel: string; sort: Sort; bolag: string[]; nar: string; falt: Falt };
/** En analys i Analysdatabanken (fliken Analyser, sedan 18 november 2026): min analys av bolaget, att skriva om i boken. */
export type BokAnalys = {
  bolag: string;
  namn: string;
  /** utkast, arbete, granskad eller godkand – och namnet. */
  status: string;
  statusNamn: string;
  /** När analysen senast ändrades: min senaste version, annars utkastet – ÅÅÅÅ-MM-DD och tiden. */
  datum: string;
  andrad: string;
  /** Den senaste granskningens dom, när den gäller texten som står nu. */
  dom?: string;
  /** Varför analysen ska omprövas. */
  omprova?: string;
  utkast: string;
};
/** En egen analys ur Drive (sedan 18 november 2026, src/lib/egenanalys.ts): Word eller Google Docs, att skriva om i
 *  boken – analysens sida visar den senaste versionen. */
export type BokEgen = {
  id: string;
  bolag: string;
  /** Bolagets namn och analysens rubrik. */
  namn: string;
  titel: string;
  typ: string;
  /** gällande eller ersatt. */
  status: string;
  /** Dagen för den senaste versionen, annars originalets – ÅÅÅÅ-MM-DD, tomt när originalet bara har en text. */
  datum: string;
  datumText?: string;
  /** När den senast ändrades (ISO), för ordningen. */
  andrad: string;
  /** Hur många versioner jag sparat (0 = originalet). */
  versioner: number;
};
/** En one-pager (fliken One-pagers, sedan 1 december 2026): den senaste versionen – raden leder till one-pagerns sida. */
export type BokOnepager = {
  bolag: string;
  namn: string;
  /** 1.0, 1.1, 2.0 … */
  nr: string;
  typ: 'kop' | 'salj';
  av: 'eric' | 'claude';
  datum: string;
  andrad: string;
  /** Antalet versioner. */
  antal: number;
};
export type Bok = {
  grupper: BokGrupp[];
  bolag: BokBolag[];
  flikar: BokFlik[];
  analyser: BokAnalys[];
  egna: BokEgen[];
  onepagers: BokOnepager[];
  sidor: BokSida[];
  borttagna: BokBorttagen[];
  /** Namnen på bolagen i anteckningarna: id → namnet. */
  namn: Record<string, string>;
};

const dag = (d: Date) => d.toISOString().slice(0, 10);

/** text: veckosidans text med avbockningarna (medAvbockningar), så att rutorna räknas som de står nu. */
export function bokSida(a: Anteckning, text = a.text): BokSida {
  const vecka = a.flikar.includes(VECKOPLANERING);
  const r = vecka ? rutor(text) : null;
  return {
    id: a.id,
    titel: a.titel,
    sort: a.sort,
    datum: dag(a.datum),
    bolag: a.bolagOchFlikar,
    andrad: a.andrad.toISOString(),
    inlagg: a.inlagg,
    utdrag: utdrag(a.ren, 140),
    ...(a.vantarPaSvar ? { vantar: true as const } : {}),
    ...(a.svar.length ? { svar: a.svar.length } : {}),
    ...(vecka ? { vecka: veckaAv(dag(a.datum)), rutor: [r!.klara, r!.alla] as [number, number] } : {}),
  };
}

let cache: Bok | null = null;
export async function bok(): Promise<Bok> {
  if (cache) return cache;
  const d = await data();
  const alla = await anteckningar();
  const borttagna = await borttagnaAnteckningar();
  const rader = await bolagsrader();
  const alias = new Map((await anteckningsbolag()).filter((k) => k.alias?.length).map((k) => [k.id, k.alias!]));

  // Portföljerna med innehav i dag, i portföljernas ordning – sedan listorna.
  const agda = new Set(rader.flatMap((r) => r.innehav.filter((i) => !i.salt).map((i) => i.portfolj)));
  const grupper: BokGrupp[] = [
    ...d.portfoljer.filter((p) => agda.has(p.id)).map((p) => ({ id: `pf:${p.id}`, namn: p.data.namn, oppen: true })),
    { id: 'lista', namn: 'Analyslistan', oppen: true },
    { id: 'bevakning', namn: 'Bevakningslistan', oppen: false },
    { id: 'salt', namn: 'Sålda', oppen: false },
    { id: 'ovrigt', namn: 'Övrigt', oppen: false },
  ];

  const per = new Map<string, Anteckning[]>();
  for (const a of alla) for (const b of a.bolag) per.set(b, [...(per.get(b) ?? []), a]);
  const bolag: BokBolag[] = [];
  const sedda = new Set<string>();
  for (const r of rader) {
    sedda.add(r.id);
    const mina = per.get(r.id) ?? [];
    const pf = [...new Set(r.innehav.filter((i) => !i.salt).map((i) => `pf:${i.portfolj}`))];
    bolag.push({
      id: r.id,
      namn: r.namn,
      ...(alias.has(r.id) ? { alias: alias.get(r.id) } : {}),
      grupper: pf.length ? pf : [r.grupp === 'innehav' ? 'ovrigt' : r.grupp],
      antal: mina.length,
      ...(mina.length ? { senast: dag(mina[0].datum) } : {}),
    });
  }
  // Ett bolag som bara en borttagen anteckning känner har ingen sida – det står under Övrigt så länge.
  for (const [id, mina] of per)
    if (!sedda.has(id)) bolag.push({ id, namn: await bolagsnamn(id), grupper: ['ovrigt'], antal: mina.length, senast: dag(mina[0].datum) });
  bolag.sort((a, b) => a.namn.localeCompare(b.namn, 'sv'));

  const namn: Record<string, string> = {};
  for (const id of new Set([...alla, ...borttagna].flatMap((a) => a.bolagOchFlikar))) namn[id] = await bolagsnamn(id);
  const flikar: BokFlik[] = (await flikarna()).map((f) => ({ id: f.id, namn: f.namn, antal: f.antal, ...(f.fast ? { fast: true as const } : {}) }));
  for (const f of flikar) namn[f.id] = f.namn;

  // Analyserna i Analysdatabanken – under arbete och i banken, inte de strukna – senast ändrad först.
  const bokAnalyser: BokAnalys[] = (await analyser())
    .filter((a) => a.status !== 'struken')
    .map((a) => {
      const g0 = a.granskningar[0];
      const nar = a.aktuell.skriven;
      return {
        bolag: a.bolag,
        namn: a.namn,
        status: a.status,
        statusNamn: ANALYS_STATUS[a.status],
        datum: dag(a.aktuell.datum),
        andrad: nar.toISOString(),
        ...(g0?.data.dom && a.granskadNu ? { dom: DOM_NAMN[g0.data.dom] ?? g0.data.dom } : {}),
        ...(a.omprova ? { omprova: a.omprova } : {}),
        utkast: a.utkast.id,
      };
    })
    .sort((x, y) => y.andrad.localeCompare(x.andrad));
  for (const a of bokAnalyser) if (!namn[a.bolag]) namn[a.bolag] = a.namn;

  // Mina egna analyser ur Drive som går att skriva om (Word, Google Docs) – senast ändrad först.
  const versioner = await analysversioner();
  const egna: BokEgen[] = (
    await Promise.all(
      d.analyser.filter(arSkrivbar).map(async (a): Promise<BokEgen> => {
        const v = versioner.get(a.id) ?? [];
        const sist = await senasteVersion(a.id);
        const nar = sist?.datum ?? a.data.datum ?? null;
        return {
          id: a.id,
          bolag: a.data.bolag_id,
          namn: a.data.bolag,
          titel: a.data.titel,
          typ: a.data.typ ?? '',
          status: a.data.status ?? '',
          datum: nar ? dag(nar) : '',
          ...(!nar && a.data.datum_text ? { datumText: a.data.datum_text } : {}),
          andrad: (sist?.skriven ?? a.data.datum ?? new Date(0)).toISOString(),
          versioner: sist ? v.length : 0,
        };
      }),
    )
  ).sort((x, y) => y.andrad.localeCompare(x.andrad) || x.titel.localeCompare(y.titel, 'sv'));
  for (const e of egna) if (!namn[e.bolag]) namn[e.bolag] = e.namn;

  // One-pagerna – den senaste versionen per bolag, senast ändrad först (src/lib/onepager.ts).
  const bokOnepagers: BokOnepager[] = [...(await onepagers()).entries()]
    .filter(([, v]) => v.length)
    .map(([id, v]) => {
      const s = v.at(-1)!;
      return { bolag: id, namn: s.meta.namn || namn[id] || id, nr: s.nr, typ: s.meta.typ, av: s.av, datum: s.dag, andrad: s.skriven.toISOString(), antal: v.length };
    })
    .sort((x, y) => y.andrad.localeCompare(x.andrad));
  for (const o of bokOnepagers) if (!namn[o.bolag]) namn[o.bolag] = o.namn;

  cache = {
    grupper,
    bolag,
    flikar,
    analyser: bokAnalyser,
    egna,
    onepagers: bokOnepagers,
    sidor: await Promise.all(alla.map(async (a) => bokSida(a, await medAvbockningar(a)))),
    borttagna: borttagna.map((a) => ({ id: a.id, titel: a.titel, sort: a.sort, bolag: a.bolagOchFlikar, nar: kortArStockholm(a.borttagenNar ?? a.andrad), falt: falt(a) })),
    namn,
  };
  return cache;
}

/** Sidan när den öppnas i boken: texten som HTML, fälten för Ändra, Sparringpartnerns svar och de tidigare versionerna. */
export async function bokSidan(a: Anteckning) {
  const namn: Record<string, string> = {};
  for (const b of a.bolagOchFlikar) namn[b] = await bolagsnamn(b);
  const tidigare = a.versioner.slice(0, -1).reverse();
  // En veckosida med det jag bockat av på startsidan efter den senaste versionen (src/lib/analyslista.ts).
  const text = await medAvbockningar(a);
  return {
    ...bokSida(a, text),
    namn,
    html: text === a.text ? a.html : anteckningHtml(utanRubrikrad(text, a.titel)),
    falt: { ...falt(a), text },
    skriven: `skriven ${kortArStockholm(a.skapad)}${a.versioner.length > 1 ? ` · ändrad ${kortArStockholm(a.andrad)} ${klockslag(a.andrad)} · ${a.versioner.length} versioner` : ''}`,
    ...(a.borttagen ? { borttagen: a.borttagenNar ? kortArStockholm(a.borttagenNar) : '' } : {}),
    svar: a.svar.map((s) => ({ slag: SLAG[s.slag], status: STATUS[s.status], klass: STATUS_TAGG[s.status], rubrik: s.rubrik, href: svarUrl(s), datum: dag(s.datum), html: s.html })),
    versioner: tidigare.map((v) => ({
      meta: `Sparad ${kortArStockholm(v.skriven)} ${klockslag(v.skriven)} · ${SORT_NAMN[v.sort]}${v.titel !== a.titel ? ` · ”${v.titel}”` : ''}${v.prova ? ' · prövad av Sparringpartnern' : ''}`,
      html: v.html,
    })),
  };
}

/** Texten att söka i, per anteckning: rubriken, bolagen och orden – för sökningen i boken. */
export async function bokSok(): Promise<Record<string, string>> {
  const ut: Record<string, string> = {};
  for (const a of await allaAnteckningar()) {
    if (a.borttagen) continue;
    const namn = await Promise.all(a.bolagOchFlikar.map((b) => bolagsnamn(b)));
    ut[a.id] = [a.titel, ...namn, a.ren].join(' ').replace(/\s+/g, ' ').toLowerCase();
  }
  return ut;
}
