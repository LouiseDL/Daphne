// Mina Excelmodeller (DCF-mallen med Bloomberg-data, dcf/modeller/_om-modeller.md): en post per uppladdning i
// dcf/modeller/<bolag>/ÅÅÅÅ-MM-DD-HHMM.yaml, sparad av Workern (POST /api/modell) när jag laddar upp modellen på
// analyslistan – när bolaget tas till Djupanalys eller senare på Djupanalys-kortet. Excelfilen själv ligger i grenen
// filer (fältet fil), inte i main. Den senaste per bolag syns på Djupanalys-kortet, på bolagssidan (src/lib/bolagsbild.ts)
// och i djupdykningens kö (src/pages/djupdykning/ko.json.ts). Uppladdningen är frivillig: djupdykningen görs också utan.
import { getCollection } from 'astro:content';

export type Modell = {
  /** Postens id: <bolag>-ÅÅÅÅ-MM-DD-HHMM. */
  id: string;
  bolag: string;
  namn: string;
  uppladdad: Date;
  /** Tiden som den står i posten (ISO med tidszon) – skriptet på analyslistan jämför den med sina egna uppladdningar. */
  uppladdadIso: string;
  /** Excelfilens sökväg i grenen (gren, normalt filer). */
  fil: string;
  gren: string;
  /** Vad filen hette när jag laddade upp den. */
  filnamn: string;
  storlek: number;
  /** Postens sökväg i repot. */
  post: string;
};

let cache: Map<string, Modell> | null = null;

/** Den senaste uppladdade modellen per bolag (analyslistans id). */
export async function senasteModeller(): Promise<Map<string, Modell>> {
  if (cache) return cache;
  const m = new Map<string, Modell>();
  for (const p of await getCollection('dcfmodeller')) {
    const tid = new Date(p.data.uppladdad);
    if (Number.isNaN(tid.getTime())) continue;
    const x: Modell = {
      id: p.id,
      bolag: p.data.bolag,
      namn: p.data.namn,
      uppladdad: tid,
      uppladdadIso: p.data.uppladdad,
      fil: p.data.fil,
      gren: p.data.gren,
      filnamn: p.data.filnamn,
      storlek: p.data.storlek,
      post: p.filePath ?? `dcf/modeller/${p.id}.yaml`,
    };
    const f = m.get(x.bolag);
    if (!f || f.uppladdad.getTime() < tid.getTime()) m.set(x.bolag, x);
  }
  cache = m;
  return m;
}

/** Bolagets senaste modell, eller null. */
export async function modellFor(bolag: string): Promise<Modell | null> {
  return (await senasteModeller()).get(bolag) ?? null;
}
