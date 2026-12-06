// Mina egna analyser skrivna om i anteckningsboken (sedan 18 november 2026) – det sajten bygger ur versionerna. Hur en
// version sparas står i src/lib/egenanalys.ts: en anteckning i dagboken med fliken Analyser och analysens eget id.
//
// Analysens sida (/analyser/<id>/) visar den senaste versionen – att läsa, markera och ladda ner som PDF – och
// originalet under den; listorna (Analyser, Alla analyser, bolagssidan) visar att den skrivits om, korpusen söker i den
// senaste versionen och köerna till förstudien, djupdykningen och analysutkastet pekar på den (analysFil). Originalet
// i repot (analyser/<bolag>/<id>.md) och i Drive ändras aldrig – en ny version är ett nytt inlägg, låst som allt i
// dagboken.
import { data, kortArStockholm, klockslag, stockholmIso, type DagbokPost } from './data';
import { ANALYSER } from './flikar';
import { versionsId, SKRIVBARA_TYPER } from './egenanalys';
import { noter, originalsidor } from './loader';

type AnalysPost = Awaited<ReturnType<typeof data>>['analyser'][number];

export type AnalysVersion = {
  /** Versionens inlägg i dagboken (filnamnet utan .md) och filen. */
  inlagg: string;
  fil: string;
  skriven: Date;
  datum: Date;
  titel: string;
  /** Analysens Markdown och HTML:en sidan visar. */
  text: string;
  html: string;
};

/** Analyserna som går att skriva om i anteckningsboken: de skrivna (Word, Google Docs) med inläst text. */
export const arSkrivbar = (a: AnalysPost): boolean =>
  SKRIVBARA_TYPER.includes(String(a.data.typ ?? '')) && a.data.status !== 'uppladdad' && (a.data as { format?: string }).format !== 'html';

/** Är inlägget en version av en egen analys (en anteckning i fliken Analyser)? */
export const arAnalysversion = (p: DagbokPost): boolean => p.data.typ === 'anteckning' && Boolean(p.data.anteckning) && p.data.bolag.includes(ANALYSER);

let cache: Map<string, AnalysVersion[]> | null = null;
let perAnteckning: Map<string, string> | null = null;

/** Versionerna per analys (analysens id), äldst först. */
export async function analysversioner(): Promise<Map<string, AnalysVersion[]>> {
  if (cache) return cache;
  const d = await data();
  perAnteckning = new Map(d.analyser.map((a) => [versionsId(a.id), a.id]));
  const ut = new Map<string, AnalysVersion[]>();
  const poster = d.dagbok.filter((p) => arAnalysversion(p) && !p.data.borttagen).sort((a, b) => a.data.skriven.getTime() - b.data.skriven.getTime() || a.id.localeCompare(b.id));
  for (const p of poster) {
    const id = perAnteckning.get(p.data.anteckning!);
    const text = (p.body ?? '').trim();
    if (!id || !text) continue;
    const l = ut.get(id) ?? [];
    l.push({
      inlagg: p.id,
      fil: p.filePath ?? `dagbok/${p.data.datum.toISOString().slice(0, 4)}/${p.id}.md`,
      skriven: p.data.skriven,
      datum: p.data.datum,
      titel: p.data.titel ?? '',
      text,
      html: noter(originalsidor(p.rendered?.html ?? '')),
    });
    ut.set(id, l);
  }
  cache = ut;
  return ut;
}

/** Den senaste versionen av en analys – den som sidan visar. null när analysen inte skrivits om, eller när den lästs in
 *  ur Drive igen en senare dag än den senaste versionen ("läs in analysen" skriver konverterad): då är originalet nyast
 *  och gäller, och versionerna står kvar i dagboken. */
export async function senasteVersion(id: string): Promise<AnalysVersion | null> {
  const sist = (await analysversioner()).get(id)?.at(-1) ?? null;
  if (!sist) return null;
  const a = (await data()).analyser.find((x) => x.id === id);
  const konverterad = String((a?.data as { konverterad?: unknown } | undefined)?.konverterad ?? '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(konverterad) && konverterad > stockholmIso(sist.skriven).slice(0, 10)) return null;
  return sist;
}

/** Analysen en version (anteckningens id) gäller – för dagboken, som länkar versionen till analysens sida. */
export async function analysForVersion(anteckning: string): Promise<string | null> {
  await analysversioner();
  return perAnteckning?.get(anteckning) ?? null;
}

/** Filen med analysens text som den står nu: den senaste versionen i dagboken, annars originalet i analyser/. */
export async function analysFil(a: AnalysPost): Promise<string> {
  return (await senasteVersion(a.id))?.fil ?? a.filePath ?? a.id;
}


/** Versionens tid som den står i boken och på sidan: "18 nov 2026 14.05". */
export const versionNar = (v: AnalysVersion): string => `${kortArStockholm(v.skriven)} ${klockslag(v.skriven) ?? ''}`.trim();
