// Sålda innehav: databasen över det jag sålt helt, per portfölj, och vad som skulle göra bolaget aktuellt igen.
//
// Ett innehav är sålt när portföljfilen har `salt`. Försäljningarna kommer ur Beslutsloggen (typ salj), kursen
// sedan dess ur kurser/ (kursjobbet följer sålda innehav ett år, och så länge de bevakas här), och villkoret ur
// dagboken: inlägg av typen `salt` – senaste per bolag och portfölj gäller. Kursnivån räknas här vid varje bygge;
// händelsen bevakas av agenten Sålda, vars signaler visas under bolaget.
import { getCollection, type CollectionEntry } from 'astro:content';
import { data, type DagbokPost, type Innehav } from './data';
import { kursfiler, lokal, kronorPer, senasteKurs, indexUtveckling, harIndexSerie, type Kurs, type Kursfil } from './kurser';

export type Villkor = {
  post: DagbokPost;
  /** Händelsen, mina ord. */
  vaknar: string | null;
  /** Kursnivån i sin valuta, med riktningen. */
  niva: { kurs: number; valuta: string; riktning: 'under' | 'over' } | null;
  slapp: boolean;
};

export type Salt = {
  innehav: Innehav;
  id: string;
  namn: string;
  portfolj: string;
  salt: Date;
  /** Försäljningarna i Beslutsloggen, äldst först. */
  saljer: CollectionEntry<'beslut'>[];
  /** Kursen vid försäljningen: sista affärens kurs ur Beslutsloggen, annars stängningen dagen då. */
  saljkurs: Kurs | null;
  senast: { fil: Kursfil; kurs: Kurs } | null;
  /** Kursutvecklingen sedan försäljningen i bolagets valuta, och portföljens jämförelseindex samma period. */
  sedan: number | null;
  index: { namn: string; r: number | null } | null;
  villkor: Villkor | null;
  /** Kursnivån i den senaste kursens valuta och hur långt kvar (0,05 = kursen ska upp 5 %). */
  nivaKurs: number | null;
  kvar: number | null;
  /** Kursnivån är nådd vid senaste stängning. */
  nadd: boolean;
  /** Agentens signaler sedan villkoret skrevs. */
  signaler: CollectionEntry<'signaler'>[];
  lage: 'vaknat' | 'bevakas' | 'saknar' | 'slappt';
};

const VALUTOR: Record<string, string> = { kr: 'SEK', sek: 'SEK', eur: 'EUR', euro: 'EUR', usd: 'USD', dollar: 'USD', gbp: 'GBP', pund: 'GBP', gbx: 'GBX', pence: 'GBX', chf: 'CHF', dkk: 'DKK', nok: 'NOK', jpy: 'JPY', cad: 'CAD', brl: 'BRL' };

/** "277,50 kr" → 277,5 SEK; "8,786 EUR" → 8,786 EUR. Texten i Beslutsloggen kan ha mer efter kursen. */
export function kursUrText(s: string, standard = 'SEK'): Kurs | null {
  const m = s.replace(/ /g, ' ').match(/(\d[\d ]*(?:[,.]\d+)?)\s*([A-Za-z]{2,5})?/);
  if (!m) return null;
  const kurs = Number(m[1].replace(/ /g, '').replace(',', '.'));
  if (!Number.isFinite(kurs) || kurs <= 0) return null;
  return { kurs, valuta: VALUTOR[(m[2] ?? '').toLowerCase()] ?? standard };
}

/** Samma valuta som jämförelsen: pund och pence räknas om, annat via kronor i kursfilen. */
function iValuta(k: Kurs, mal: string, fil: Kursfil): number | null {
  if (k.valuta === mal) return k.kurs;
  if (k.valuta === 'GBX' && mal === 'GBP') return k.kurs / 100;
  if (k.valuta === 'GBP' && mal === 'GBX') return k.kurs * 100;
  const a = kronorPer(fil, k.valuta);
  const b = kronorPer(fil, mal);
  return a == null || b == null ? null : (k.kurs * a) / b;
}

/** Senaste villkoret per bolag och portfölj ur dagboken. */
export async function villkoren(): Promise<Map<string, Villkor>> {
  const { dagbok } = await data();
  const m = new Map<string, Villkor>();
  // Dagboken är nyast först: det första inlägget per nyckel gäller.
  for (const p of dagbok) {
    if (p.data.typ !== 'salt' || !p.data.bolag[0] || !p.data.portfolj) continue;
    const k = `${p.data.bolag[0]}:${p.data.portfolj}`;
    if (m.has(k)) continue;
    m.set(k, {
      post: p,
      vaknar: p.data.vaknar ?? null,
      niva: p.data.vaknar_kurs && p.data.valuta && p.data.riktning ? { kurs: p.data.vaknar_kurs, valuta: p.data.valuta.toUpperCase(), riktning: p.data.riktning } : null,
      slapp: Boolean(p.data.slapp),
    });
  }
  return m;
}

let cache: Salt[] | null = null;

/** De sålda innehaven i alla portföljer, senast sålt först. */
export async function salda(): Promise<Salt[]> {
  if (cache) return cache;
  const { innehav, beslut, portfoljer } = await data();
  const filer = await kursfiler();
  const villkor = await villkoren();
  const signaler = (await getCollection('signaler')).sort((a, b) => b.data.datum.getTime() - a.data.datum.getTime());
  const ut: Salt[] = [];
  for (const i of innehav) {
    if (!i.data.salt) continue;
    const id = i.data.bolag_id;
    const portfolj = i.data.portfolj;
    const saljer = beslut.filter((b) => b.data.bolag_id === id && b.data.portfolj === portfolj && b.data.typ === 'salj').sort((a, b) => a.data.datum.getTime() - b.data.datum.getTime());
    const senast = await senasteKurs(id);
    const salt = i.data.salt;
    // Kursen vid försäljningen: affärskursen i Beslutsloggen, annars stängningen på eller före dagen.
    const sista = saljer.at(-1);
    const filVid = [...filer].reverse().find((f) => f.data.datum <= salt && lokal(f, id));
    let saljkurs: Kurs | null = sista ? kursUrText(sista.data.kurs, senast?.kurs.valuta ?? 'SEK') : null;
    if (!saljkurs && filVid) saljkurs = lokal(filVid, id);
    let sedan: number | null = null;
    if (saljkurs && senast) {
      const bas = iValuta(saljkurs, senast.kurs.valuta, senast.fil);
      sedan = bas ? senast.kurs.kurs / bas - 1 : null;
    }
    // Jämförelseindex: portföljens, från sista kursfilen på eller före försäljningen till den senaste.
    const indexNamn = portfoljer.find((p) => p.id === portfolj)?.data.index ?? null;
    let index: Salt['index'] = null;
    if (indexNamn && senast) {
      const harIndex = (f: Kursfil) => harIndexSerie(f, indexNamn);
      const fran = [...filer].reverse().find((f) => f.data.datum <= salt && harIndex(f));
      const till = [...filer].reverse().find((f) => f.data.datum <= senast.fil.data.datum && harIndex(f));
      index = { namn: indexNamn, r: fran && till && fran !== till ? indexUtveckling(indexNamn, fran, till) : null };
    }
    const v = villkor.get(`${id}:${portfolj}`) ?? null;
    let nivaKurs: number | null = null;
    let kvar: number | null = null;
    let nadd = false;
    if (v?.niva && senast) {
      nivaKurs = iValuta({ kurs: v.niva.kurs, valuta: v.niva.valuta }, senast.kurs.valuta, senast.fil);
      if (nivaKurs) {
        kvar = nivaKurs / senast.kurs.kurs - 1;
        nadd = v.niva.riktning === 'under' ? senast.kurs.kurs <= nivaKurs : senast.kurs.kurs >= nivaKurs;
      }
    }
    const sig = v ? signaler.filter((s) => s.data.bolag === id && s.data.agent === 'salda' && s.data.datum >= v.post.data.datum) : [];
    const lage: Salt['lage'] = !v ? 'saknar' : v.slapp ? 'slappt' : nadd || sig.length ? 'vaknat' : 'bevakas';
    ut.push({ innehav: i, id, namn: i.data.bolag, portfolj, salt, saljer, saljkurs, senast, sedan, index, villkor: v, nivaKurs, kvar, nadd, signaler: sig, lage });
  }
  cache = ut.sort((a, b) => b.salt.getTime() - a.salt.getTime() || a.namn.localeCompare(b.namn, 'sv'));
  return cache;
}

export const LAGE: Record<Salt['lage'], { text: string; klass: string }> = {
  vaknat: { text: 'Väckt', klass: 'tagg--varning' },
  bevakas: { text: 'Bevakas', klass: 'tagg--bevaka' },
  saknar: { text: 'Villkor saknas', klass: '' },
  slappt: { text: 'Släppt', klass: '' },
};
