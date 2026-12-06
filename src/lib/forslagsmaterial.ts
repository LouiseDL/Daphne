// Förslagets bilagor (Portföljsimulering, delen Förslaget – src/lib/forslag.ts): vad som finns att bifoga per bolag.
// Samma källor som Alla analyser (src/pages/alla-analyser.astro) – förstudierna, djupdykningarna, mina analyser i
// Analysdatabanken, mina egna analyser ur Drive och AI-analyserna – och därtill mina tankar på bolagssidan (Läget i
// mitt huvud och Gillar · Gillar inte). Här står bara vad som finns och var; texten hämtas i webbläsaren från sidan
// själv när förslaget görs, så att bilagan alltid är den senaste versionen och inget skrivs två gånger.
import { getCollection } from 'astro:content';
import { data, url, kortAr } from './data';
import { forstudier } from './forstudie';
import { djupdykningar } from './djupdykning';
import { analyser as databanken, STATUS } from './analysdatabank';
import { aiAnalyser } from './aianalyser';
import { senasteVersion } from './analysversioner';
import { bolagsidor } from './bolagsbild';

export type MaterialTyp = 'tankar' | 'databank' | 'egen' | 'djupdykning' | 'forstudie' | 'ai';
export type Material = {
  /** Nyckeln som sparas i utkastet: typen och sidans adress. */
  nyckel: string;
  typ: MaterialTyp;
  /** Vad det är, i klartext – "Min analys", "Förstudie (Claude)". */
  slag: string;
  titel: string;
  datum: string;
  href: string;
  /** Vems ord det är – står under bilagans rubrik, så att Claudes text aldrig läses som min. */
  vems: 'jag' | 'Claude' | 'båda';
};

/** Ordningen i listan: mina egna ord först. */
const ORDNING: MaterialTyp[] = ['tankar', 'databank', 'egen', 'djupdykning', 'forstudie', 'ai'];

export async function forslagsmaterial(): Promise<Record<string, Material[]>> {
  const d = await data();
  const ut: Record<string, (Material & { tid: number })[]> = {};
  const lagg = (bolag: string | null | undefined, m: Omit<Material, 'nyckel'>, tid: number) => {
    if (!bolag) return;
    (ut[bolag] ??= []).push({ ...m, nyckel: `${m.typ}:${m.href}`, tid });
  };
  for (const n of await forstudier())
    lagg(n.data.bolag, { typ: 'forstudie', slag: 'Förstudie (Claude)', titel: n.data.namn, datum: kortAr(n.data.datum), href: `/forstudie/${n.id}/`, vems: 'Claude' }, n.data.datum.getTime());
  for (const n of await djupdykningar())
    lagg(n.data.bolag, { typ: 'djupdykning', slag: 'Djupdykning (Claude)', titel: n.data.namn, datum: kortAr(n.data.datum), href: `/djupdykning/${n.id}/`, vems: 'Claude' }, n.data.datum.getTime());
  for (const a of await databanken())
    // Ett utkast jag inte rört är Claudes ord; från första egna versionen är analysen min.
    lagg(
      a.bolag,
      {
        typ: 'databank',
        slag: a.status === 'utkast' ? 'Analysutkast (Claude)' : `Min analys – ${STATUS[a.status].toLowerCase()}`,
        titel: a.namn,
        datum: kortAr(a.aktuell.datum),
        href: a.href,
        vems: a.status === 'utkast' ? 'Claude' : 'jag',
      },
      a.aktuell.datum.getTime(),
    );
  for (const a of d.analyser) {
    const senast = await senasteVersion(a.id);
    const datum = senast?.datum ?? a.data.datum ?? null;
    lagg(
      a.data.bolag_id,
      { typ: 'egen', slag: 'Egen analys', titel: a.data.titel, datum: datum ? kortAr(datum) : (a.data.datum_text ?? ''), href: url.analys(a.id), vems: 'jag' },
      datum?.getTime() ?? 0,
    );
  }
  for (const a of await aiAnalyser())
    lagg(a.data.bolag, { typ: 'ai', slag: 'AI-analys (Claude)', titel: a.data.titel, datum: kortAr(a.data.datum), href: url.aiAnalys(a.id), vems: 'Claude' }, a.data.datum.getTime());

  // Mina tankar: Läget i mitt huvud och Gillar · Gillar inte på bolagssidan – när minst ett av dem finns.
  const sidor = new Set(await bolagsidor());
  const lagen = new Map((await getCollection('bolagslage')).map((l) => [l.data.bolag, l.data.datum] as const));
  const gillar = new Set((await getCollection('gillar')).map((g) => g.data.bolag));
  for (const id of new Set([...lagen.keys(), ...gillar])) {
    if (!sidor.has(id)) continue;
    const dag = lagen.get(id) ?? null;
    lagg(
      id,
      {
        typ: 'tankar',
        slag: 'Mina tankar',
        titel: gillar.has(id) && lagen.has(id) ? 'Läget i mitt huvud och Gillar · Gillar inte' : lagen.has(id) ? 'Läget i mitt huvud' : 'Gillar · Gillar inte',
        datum: dag ? kortAr(dag) : '',
        href: `/bolag/${id}/`,
        vems: 'båda',
      },
      dag?.getTime() ?? 0,
    );
  }
  return Object.fromEntries(
    Object.entries(ut).map(([id, l]) => [
      id,
      l.sort((a, b) => ORDNING.indexOf(a.typ) - ORDNING.indexOf(b.typ) || b.tid - a.tid).map(({ tid: _t, ...m }) => m),
    ]),
  );
}
