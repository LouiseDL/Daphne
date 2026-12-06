// Markeringarna: mina överstrykningar i texterna på sajten – gult, grönt eller rött, med en frivillig kommentar.
// De sparas som inlägg i dagboken (typ markering, ett inlägg per sida och läsning; worker/inlaggsdelar.js). Varje markering
// har ett id och varje ändring ett eget; det senaste inlägget per markering gäller och borttagen tar bort den.
// Komponenten Markeringar.astro lägger dem på sidan (src/lib/markera.ts hittar platsen i texten igen) och sidan
// /markeringar/ samlar dem. Varje markering hör till ett bolag när det går: det bolag sidan handlar om (förstudien,
// analysen), det jag valt i kommentarrutan (markeringens eget bolag, sedan 2 november 2026) eller – för äldre
// markeringar i briefer och brev – det som gissas ur rubriken den står under (src/lib/bolagsmatch.ts). Bolagssidan
// samlar markeringarna med kommentar under Mina frågor och teser.
import { data, bolagen, type DagbokPost } from './data';
import { analyslista } from './analyslista';
import { gissaBolag, type Kandidat } from './bolagsmatch';
import { rapporter, rapportUrl, rapportTitel, aktiva, type Rapport } from './rapportlasning';
import { anteckningsmarkeringar, textfragment } from './anteckningskopplingar';

export type Farg = 'gul' | 'gron' | 'rod';
export const FARG_NAMN: Record<Farg, string> = { gul: 'Gul', gron: 'Grön', rod: 'Röd' };
/** Det jag markerar som avgörande eller rött är det analysen ska bemöta (Analysdatabanken, spåret). */
export const attBemota = (m: Pick<Markering, 'farg' | 'avgorande'>) => m.farg === 'rod' || Boolean(m.avgorande);

export type Markering = {
  id: string;
  andring: string;
  farg: Farg;
  citat: string;
  fore?: string;
  efter?: string;
  rubrik?: string;
  kommentar?: string;
  /** Avgörande för caset (◆, sedan 9 november 2026) – oberoende av färgen. */
  avgorande?: boolean;
  /** När markeringen gjordes och ändrades senast (ISO-tid), och inlägget med den senaste ändringen. */
  skapad: string;
  andrad: string;
  inlagg: string;
  sida: string;
  titel: string;
  /** Bolagen markeringen hör till: dess eget bolag, annars sidans, annars gissat ur rubriken. */
  bolag: string[];
  /** pdf: en markering jag gjort i en rapports PDF (rapportlasning/) – inläst, inte ändringsbar på sajten.
   *  anteckning: det jag färgat grönt eller rött i en anteckning (src/lib/anteckningskopplingar.ts) – sidan är
   *  anteckningen, och den ändras genom att jag ändrar anteckningen. */
  kalla?: 'pdf' | 'anteckning';
  /** Sidan i PDF:en (bara för kalla pdf). */
  pdfSida?: number;
};

export type Sida = { sida: string; titel: string; markeringar: Markering[]; andringar: string[] };

/** Bolagen en markering kan höra till – innehaven (också de sålda), teserna och bolagen på analyslistan (inte de
 *  raderade) – med namnen som matchas mot texten. Samma lista skickas till webbläsaren för förslaget i kommentarrutan.
 *  Med bolagen på bevakningslistan (medBevakning, förvalt) – för webbläsaren (nya markeringar och kommentarrutan), namnen
 *  och mötena i Granola (dist/bolag/lage.json). Gissningen vid bygget för äldre markeringar utan bolag och för rubrikerna
 *  i korpusen använder listan utan dem (medBevakning: false), så att de inte byter bolag när listan växer. */
export async function bolagskandidater({ medBevakning = true }: { medBevakning?: boolean } = {}): Promise<Kandidat[]> {
  const d = await data();
  const per = new Map<string, Kandidat>();
  const lagg = (id: string, namn: string) => {
    if (!id || !/^[a-z0-9][a-z0-9-]*$/.test(id)) return;
    const k = per.get(id);
    if (!k) per.set(id, { id, namn, alias: [] });
    else if (namn && namn !== k.namn && !k.alias!.includes(namn)) k.alias!.push(namn);
  };
  for (const b of (await bolagen()).values()) lagg(b.id, b.namn);
  for (const t of d.teser) lagg(t.data.innehav_id ?? t.id, t.data.bolag);
  for (const x of await analyslista()) if (x.steg !== 'raderad') lagg(x.id, x.namn);
  if (medBevakning) {
    const { bevakningslista } = await import('./bevakningslista');
    for (const b of (await bevakningslista()).lista) lagg(b.id, b.namn);
  }
  return [...per.values()].sort((a, b) => a.namn.localeCompare(b.namn, 'sv'));
}

/** Alla sidors markeringar som de ser ut nu: per sida, i textens ordning så långt den går att veta (annars i den
 *  ordning de gjordes). andringar är alla ändringar som bygget känner – sidan släpper då sina lokala kopior av dem.
 *  kandidater: bolagen som gissas ur rubriken för markeringar utan eget bolag på sidor utan bolag. */
export function markeringarUr(dagbok: DagbokPost[], kandidater: Kandidat[] = []): Map<string, Sida> {
  const inlagg = dagbok
    .filter((p) => p.data.typ === 'markering' && p.data.sida)
    .sort((a, b) => a.data.skriven.getTime() - b.data.skriven.getTime() || a.id.localeCompare(b.id));
  const sidor = new Map<string, { titel: string; per: Map<string, Markering>; andringar: string[] }>();
  for (const p of inlagg) {
    const sida = p.data.sida!;
    let s = sidor.get(sida);
    if (!s) sidor.set(sida, (s = { titel: p.data.titel ?? sida, per: new Map(), andringar: [] }));
    if (p.data.titel) s.titel = p.data.titel;
    const nar = p.data.skriven.toISOString();
    for (const m of p.data.markeringar) {
      s.andringar.push(m.andring);
      if (m.borttagen) {
        s.per.delete(m.id);
        continue;
      }
      if (!m.farg) continue;
      const fore = s.per.get(m.id);
      const eget = Array.isArray(m.bolag) ? m.bolag.filter((b): b is string => typeof b === 'string' && b.length > 0) : [];
      const gissat = !eget.length && !p.data.bolag.length && kandidater.length ? gissaBolag([m.rubrik, p.data.titel], kandidater) : null;
      s.per.set(m.id, {
        id: m.id,
        andring: m.andring,
        farg: m.farg,
        citat: m.citat,
        fore: m.fore,
        efter: m.efter,
        rubrik: m.rubrik,
        kommentar: m.kommentar,
        ...(m.avgorande ? { avgorande: true } : {}),
        skapad: fore?.skapad ?? nar,
        andrad: nar,
        inlagg: p.id,
        sida,
        titel: p.data.titel ?? sida,
        bolag: eget.length ? eget : p.data.bolag.length ? p.data.bolag : gissat ? [gissat] : [],
      });
    }
  }
  return new Map(
    [...sidor].map(([sida, s]) => [sida, { sida, titel: s.titel, markeringar: [...s.per.values()], andringar: s.andringar }]),
  );
}

/** Mina markeringar i en rapports PDF (rapportlasning/, scripts/pdf_markeringar.py) – samma form som markeringarna på
 *  sajten, med sidan /rapportlasning/<id>/ och kalla pdf. De ligger efter sajtens markeringar på samma sida (Claudes
 *  läsning går att markera som vilken text som helst). */
function laggTillPdf(sidor: Map<string, Sida>, r: Rapport) {
  const sida = rapportUrl(r.id);
  const titel = rapportTitel(r);
  let s = sidor.get(sida);
  if (!s) sidor.set(sida, (s = { sida, titel, markeringar: [], andringar: [] }));
  const utc = (t: string | undefined, reserv: string) => {
    const d = t ? new Date(t) : null;
    return d && !Number.isNaN(d.getTime()) ? d.toISOString() : reserv;
  };
  const last = (r.data.markeringar_lasta ?? r.data.datum).toISOString();
  for (const m of aktiva(r)) {
    const skapad = utc(m.skapad, last);
    s.markeringar.push({
      id: m.id,
      andring: m.andring,
      farg: m.farg,
      citat: m.citat,
      rubrik: `Sidan ${m.sida} i PDF:en`,
      kommentar: m.kommentar ?? undefined,
      skapad,
      andrad: utc(m.andrad, skapad),
      inlagg: r.id,
      sida,
      titel,
      bolag: m.bolag.length ? m.bolag : r.data.bolag,
      kalla: 'pdf',
      pdfSida: m.sida,
    });
  }
}

let cache: Map<string, Sida> | null = null;
export async function markeringar(): Promise<Map<string, Sida>> {
  if (!cache) {
    const sidor = markeringarUr((await data()).dagbok, await bolagskandidater({ medBevakning: false }));
    for (const r of await rapporter()) laggTillPdf(sidor, r);
    // Det jag färgat grönt och rött i anteckningarna (sedan 17 november 2026) – en sida per anteckning.
    for (const a of await anteckningsmarkeringar()) sidor.set(a.sida, { ...a, andringar: [] });
    cache = sidor;
  }
  return cache;
}

/** Länken till markeringen på sin sida. En markering i en anteckning har inget ankare – länken går till texten
 *  (textfragment), så att webbläsaren rullar dit och stryker under den. */
export const markeringHref = (m: Pick<Markering, 'sida' | 'id' | 'citat' | 'kalla'>) =>
  m.kalla === 'anteckning' ? textfragment(m.sida, m.citat) : `${m.sida}#${m.id}`;

/** En sidas markeringar (tomt när den inte har några). */
export async function forSida(sida: string): Promise<Sida> {
  return (await markeringar()).get(sida) ?? { sida, titel: '', markeringar: [], andringar: [] };
}

/** Ett bolags markeringar på alla sidor, senast ändrad först. */
export async function forBolag(bolagId: string): Promise<Markering[]> {
  return [...(await markeringar()).values()]
    .flatMap((s) => s.markeringar)
    .filter((m) => m.bolag.includes(bolagId))
    .sort((a, b) => b.andrad.localeCompare(a.andrad));
}
