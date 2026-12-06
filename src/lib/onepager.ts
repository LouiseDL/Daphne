// One-pagern: caset för ett bolag på en A4-sida. Sedan 1 december 2026 är den text med versioner – förut en PDF som ett
// skript per bolag ritade. Varje version är låst när den sparats:
//   – Claudes versioner (när jag ber om en one-pager i chatten) är filer i onepager/<bolag>/ÅÅÅÅ-MM-DD[-HHMM].md
//   – mina (när jag skriver om den på /onepager/<bolag>/) är anteckningar i dagboken i fliken flik-onepager
// Den senaste gäller: PDF:en (/onepager/<bolag>.pdf, samma adress som förut) görs av bygget ur den och senaste kursen,
// så uppsidorna är alltid räknade mot senaste stängningen. Äldre versioner står kvar på egna adresser
// (/onepager/<bolag>/v1-0/ och .pdf) med kursen de publicerades på. Står bolaget i onepager/delat.yaml finns PDF:erna
// också på delningslänkar som går att läsa utan inloggning (src/pages/delat/). Detaljerna: docs/sajten.md, One-pagern.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { data, stockholmIso } from './data';
import { senasteKurs, kursserie } from './kurser';
import { komponera, lagg, type Resultat } from './onepagerlayout';
import { matt } from './onepagerpdf';
import { ONEPAGER_FLIK, metaUr, nummer, urInlagg, type Lage, type Meta } from './onepagertext';

export type Version = {
  bolag: string;
  /** 1.0, 1.1, 2.0 … och koden i adressen (v1-0). */
  nr: string;
  kod: string;
  skriven: Date;
  /** Dagen versionen skrevs (Stockholm), ÅÅÅÅ-MM-DD. */
  dag: string;
  av: 'eric' | 'claude';
  meta: Meta;
  text: string;
  /** Filen versionen står i (repot). */
  fil: string;
  senaste: boolean;
};

let cache: Map<string, Version[]> | null = null;

/** Alla one-pagers: bolaget → versionerna, äldst först. */
export async function onepagers(): Promise<Map<string, Version[]>> {
  if (cache) return cache;
  const ra: Omit<Version, 'nr' | 'kod' | 'senaste'>[] = [];
  const rot = join(process.cwd(), 'onepager');
  if (existsSync(rot))
    for (const mapp of readdirSync(rot, { withFileTypes: true })) {
      if (!mapp.isDirectory() || !/^[a-z0-9][a-z0-9-]*$/.test(mapp.name)) continue;
      for (const f of readdirSync(join(rot, mapp.name)).sort()) {
        const m = /^(\d{4}-\d{2}-\d{2})(?:-(\d{2})(\d{2}))?\.md$/.exec(f);
        const r = m && /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(readFileSync(join(rot, mapp.name, f), 'utf8').replace(/\r\n?/g, '\n'));
        if (!m || !r) continue;
        const huvud = (parse(r[1]) ?? {}) as Record<string, unknown>;
        const skriven = new Date(`${m[1]}T${m[2] ?? '12'}:${m[3] ?? '00'}:00+01:00`);
        ra.push({ bolag: mapp.name, skriven, dag: m[1], av: huvud.av === 'eric' ? 'eric' : 'claude', meta: metaUr(huvud), text: r[2].trim(), fil: `onepager/${mapp.name}/${f}` });
      }
    }
  for (const p of (await data()).dagbok) {
    if (p.data.typ !== 'anteckning' || p.data.borttagen || !p.data.bolag.includes(ONEPAGER_FLIK)) continue;
    const bolag = p.data.bolag.find((b) => b !== ONEPAGER_FLIK);
    const v = urInlagg(p.body ?? '');
    if (!bolag || !v) continue;
    ra.push({ bolag, skriven: p.data.skriven, dag: stockholmIso(p.data.skriven).slice(0, 10), av: 'eric', meta: v.meta, text: v.text, fil: p.filePath ?? `dagbok/${p.id}.md` });
  }
  const ut = new Map<string, Version[]>();
  for (const v of ra.sort((a, b) => a.skriven.getTime() - b.skriven.getTime() || a.fil.localeCompare(b.fil))) ut.set(v.bolag, [...(ut.get(v.bolag) ?? []), v as Version]);
  for (const l of ut.values()) {
    const nr = nummer(l.map((v) => v.meta.slag));
    l.forEach((v, i) => Object.assign(v, { nr: nr[i].namn, kod: nr[i].kod, senaste: i === l.length - 1 }));
  }
  cache = ut;
  return ut;
}

export const versioner = async (id: string): Promise<Version[]> => (await onepagers()).get(id) ?? [];
export const senaste = async (id: string): Promise<Version | null> => (await versioner(id)).at(-1) ?? null;

let bevCache: Record<string, { kurs?: number; kursdag?: string; valuta?: string; namn?: string }> | null = null;
function bevakad(id: string) {
  if (!bevCache) {
    bevCache = {};
    const fil = join(process.cwd(), 'bevakning', 'data', 'bevakningslista.yaml');
    const leta = (o: unknown): void => {
      if (!o || typeof o !== 'object' || Array.isArray(o)) return;
      for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
        if (v && typeof v === 'object' && !Array.isArray(v) && typeof (v as { kurs?: unknown }).kurs === 'number' && 'kursdag' in v) bevCache![k] = v as never;
        else leta(v);
      }
    };
    if (existsSync(fil)) leta(parse(readFileSync(fil, 'utf8')));
  }
  return bevCache[id] ?? null;
}

/** Senaste kursen för bolaget: kursfilerna (innehaven), annars bevakningslistans siffror. */
export async function kursNu(id: string): Promise<{ kurs: number; kursdag: string; valuta: string } | null> {
  const k = await senasteKurs(id);
  if (k) return { kurs: k.kurs.kurs, kursdag: k.fil.data.datum.toISOString().slice(0, 10), valuta: k.kurs.valuta };
  const b = bevakad(id);
  return b?.kurs && b.kursdag ? { kurs: b.kurs, kursdag: String(b.kursdag).slice(0, 10), valuta: b.valuta ?? '' } : null;
}

/** Kursen versionen visas med: den senaste versionen mot senaste stängningen, en äldre mot kursen den publicerades på. */
export async function lageFor(v: Version): Promise<Lage> {
  const nu = v.senaste ? await kursNu(v.bolag) : null;
  if (nu) return { kurs: nu.kurs, kursdag: nu.kursdag, meta: v.meta };
  return { kurs: v.meta.kurs ?? 0, kursdag: v.meta.kursdag ?? v.dag, meta: v.meta };
}

/** Sidan för en text med givna uppgifter och kurs – det PDF:en, sidorna och redigeraren ritar. */
export function sidan(meta: Meta, text: string, l: Lage, nr: string, dag: string, av: 'eric' | 'claude'): Resultat {
  return lagg(komponera(meta, text, l, nr, dag, av), matt());
}

export const sidaFor = async (v: Version): Promise<Resultat> => sidan(v.meta, v.text, await lageFor(v), v.nr, v.dag, v.av);

/** Riktkursen i en version (värdet som pekats ut), eller null. */
export const riktkurs = (m: Meta): number | null => (m.riktkurs && m.varden[m.riktkurs] !== undefined ? m.varden[m.riktkurs] : null);

/** Det märkena på Innehav och bolagssidan behöver: adresserna och versionen. null när bolaget inte har någon one-pager. */
export async function onepager(id: string): Promise<{ pdf: string; sida: string; nr: string; dag: string; antal: number; dela: string | null } | null> {
  const l = await versioner(id);
  const v = l.at(-1);
  return v ? { pdf: `/onepager/${id}.pdf`, sida: `/onepager/${id}/`, nr: v.nr, dag: v.dag, antal: l.length, dela: await delningslank(id) } : null;
}

/** Bolagen med delningslänk: id och den slumpade delen av adressen – bara de som också har en one-pager. */
export async function delade(): Promise<{ id: string; lank: string }[]> {
  const fil = join(process.cwd(), 'onepager', 'delat.yaml');
  if (!existsSync(fil)) return [];
  const y = (parse(readFileSync(fil, 'utf8')) ?? {}) as Record<string, { lank?: unknown }>;
  const alla = await onepagers();
  return Object.entries(y)
    .map(([id, v]) => ({ id, lank: typeof v?.lank === 'string' ? v.lank : '' }))
    .filter((d) => /^[A-Za-z0-9_-]{24,}$/.test(d.lank) && alla.has(d.id));
}

/** Delningslänken till bolagets one-pager – läsbar utan inloggning för den som har den – eller null. Utan version är
 *  det den senaste (länken står kvar när one-pagern uppdateras); med en versions kod just den versionen, för gott. */
export async function delningslank(id: string, kod?: string): Promise<string | null> {
  const d = (await delade()).find((x) => x.id === id);
  return d ? `/delat/${d.lank}/${id}-one-pager${kod ? `-${kod}` : ''}.pdf` : null;
}

/** Tidslinjens graf: kursen sedan strax före den första versionen och riktkursen som den stått i versionerna. */
export async function tidsserie(id: string): Promise<{ valuta: string; kurs: { dag: string; kurs: number }[]; rikt: { dag: string; varde: number; nr: string }[] } | null> {
  const l = await versioner(id);
  const rikt = l.map((v) => ({ dag: v.dag, varde: riktkurs(v.meta), nr: v.nr })).filter((r): r is { dag: string; varde: number; nr: string } => r.varde !== null);
  if (!l.length || !rikt.length) return null;
  const s = await kursserie(id);
  const fran = new Date(l[0].skriven.getTime() - 90 * 86400000);
  const kurs = s.punkter.filter((p) => p.datum >= fran).map((p) => ({ dag: p.datum.toISOString().slice(0, 10), kurs: p.kurs }));
  return kurs.length >= 2 ? { valuta: s.valuta, kurs, rikt } : null;
}
