// Uppföljningen av besluten (kön Följ upp på Att göra): förväntan och datumet finns redan i besluten – när datumet
// passerat räknar sajten utfallet och frågar bara "rätt eller fel, och av rätt skäl?", ett klick och en mening
// (src/components/UppfoljningKort.astro sparar en uppfoljning i dagboken via Workern).
//
// Tre slag, ett kort:
//  - förväntan: ett beslut vars förväntansdatum passerat (ur beslutet eller en komplettering) – utfallet från beslutets
//    dag till förväntansdatumet (eller den senaste kursen om datumet är i dag);
//  - standard: ett beslut utan förväntansdatum följs upp efter 6 och 12 månader (kon.uppfoljning_manader i
//    bevakning/regler.yaml) – utfallet vid horisonten, som på Skicklighet;
//  - stort utfall: storaUtfall i src/lib/skicklighet.ts, som förut (kön Stora utfall).
// Ett köp och dess tillköp inom 45 dagar är ett beslut (enheten i skicklighet.ts) och följs upp en gång. Räkningen är
// Facits och Skicklighetens: bolaget i kronor mot portföljens jämförelseindex, i beslutets riktning (plus = rätt).
import { data, idag, dagStart, beslutsUppgifter, riktning } from './data';
import { skicklighet, storaUtfall, utfall, utfallMellan, UPPF_HORISONTER, type Affar, type UppfHorisont, type StortUtfall } from './skicklighet';
import { regler } from './oversyn';

export type Uppfoljningsslag = 'forvantan' | 'standard' | 'stort';

export type BeslutAttFoljaUpp = {
  /** Kvittensnyckeln (data-klar): uppfoljning:<inlägg> för en förväntan, utfall:<beslut>:<horisont> annars. */
  nyckel: string;
  /** Ankaret på Att göra (#u-…). */
  ankare: string;
  slag: Uppfoljningsslag;
  /** Inlägget som har förväntan (beslutet eller kompletteringen) – uppföljningens avser. */
  avser: string | null;
  /** Beslutsloggens första affär i beslutet – uppföljningens avser_beslut. */
  avserBeslut: string | null;
  horisont: UppfHorisont | null;
  bolag: string;
  bolagId: string;
  portfolj: string;
  typ: 'kop' | 'salj';
  atgard: string;
  /** Beslutets dag (den första affären). */
  datum: Date;
  /** Affärerna i beslutet (tillköpen inom 45 dagar). */
  affarer: number;
  /** Mina ord ur beslutet, ordagrant. */
  forvantan: string | null;
  forvantanDatum: Date | null;
  felOm: string | null;
  /** Dagen uppföljningen förföll: förväntansdatumet eller horisonten. */
  forfaller: Date;
  /** Utfallet mot index i procentenheter, plus = rätt; null när kurserna saknas. */
  utfall: number | null;
  abs: number | null;
  index: number | null;
  indexNamn: string;
  /** Till vilken dag utfallet räknats (sista kursen på eller före förväntansdatumet eller horisonten). */
  till: Date | null;
};

const snitt = (v: (number | null)[]): number | null => {
  const x = v.filter((y): y is number => y !== null);
  return x.length ? x.reduce((a, b) => a + b, 0) / x.length : null;
};
const H_DAGAR: Record<UppfHorisont, number> = Object.fromEntries(UPPF_HORISONTER.map((h) => [h.k, h.dagar])) as Record<UppfHorisont, number>;

let cache: { foljUpp: BeslutAttFoljaUpp[]; stora: BeslutAttFoljaUpp[] } | null = null;

/** Besluten att följa upp, äldst förfallna först: förväntningarna och standarduppföljningarna (kön Följ upp) och de
 *  stora utfallen (kön Stora utfall). */
export async function beslutAttFoljaUpp(nu: Date = idag()): Promise<{ foljUpp: BeslutAttFoljaUpp[]; stora: BeslutAttFoljaUpp[] }> {
  if (cache) return cache;
  const d = await data();
  const s = await skicklighet();
  const r = (await regler()).kon;
  const avslutade = new Set(d.portfoljer.filter((p) => p.data.avslutad).map((p) => p.id));
  const indexNamn = (pf: string) => d.portfoljer.find((p) => p.id === pf)?.data.index ?? 'index';
  const uppf = d.dagbok.filter((p) => p.data.typ === 'uppfoljning');
  // Uppföljt: en förväntan när ett inlägg pekar på förväntans inlägg (avser) – eller på beslutet utan horisont; en
  // horisont när ett inlägg pekar på beslutet med den horisonten.
  const avserGjorda = new Set(uppf.map((p) => p.data.avser).filter(Boolean) as string[]);
  const beslutGjorda = new Set(uppf.filter((p) => p.data.avser_beslut && !p.data.horisont).map((p) => p.data.avser_beslut!));
  const horisontGjord = new Set(uppf.filter((p) => p.data.avser_beslut && p.data.horisont).map((p) => `${p.data.avser_beslut}:${p.data.horisont}`));

  // Enheterna: affärerna i samma bolag och riktning inom 45 dagar, över portföljerna (Skicklighet), utan avslutade.
  const enheter = new Map<string, Affar[]>();
  for (const a of s.affarer) {
    if (avslutade.has(a.portfolj)) continue;
    enheter.set(a.enhet, [...(enheter.get(a.enhet) ?? []), a]);
  }
  const loggPost = new Map(d.beslut.map((b) => [b.id, b]));
  const foljUpp: BeslutAttFoljaUpp[] = [];
  const iEnhet = new Set<string>();

  for (const lista of enheter.values()) {
    lista.sort((a, b) => a.datum.getTime() - b.datum.getTime() || a.id.localeCompare(b.id));
    const forsta = lista[0];
    for (const a of lista) iEnhet.add(a.id);
    const uppgifter = lista.map((a) => ({ a, u: beslutsUppgifter(a.id, d.dagbok, loggPost.get(a.id)?.data) }));
    // Förväntan: den första affären i beslutet som har en förväntan med datum.
    const medForvantan = uppgifter.find((x) => x.u.forvantanDatum);
    if (medForvantan) {
      const { a, u } = medForvantan;
      const fd = dagStart(u.forvantanDatum!);
      if (fd > nu) continue;
      const inlagg = u.inlagg.find((p) => p.data.typ === 'beslut' && p.data.forvantan_datum) ?? u.inlagg.find((p) => p.data.forvantan_datum) ?? u.inlagg.find((p) => p.data.typ === 'beslut') ?? null;
      const gjord = lista.some((x) => beslutGjorda.has(x.id)) || uppgifter.some((x) => x.u.inlagg.some((p) => avserGjorda.has(p.id)));
      if (gjord || !inlagg) continue;
      const utf = await Promise.all(lista.map((x) => utfallMellan(x.bolagId, x.portfolj, x.typ, x.datum, fd < nu ? fd : nu)));
      foljUpp.push({
        nyckel: `uppfoljning:${inlagg.id}`,
        ankare: `u-${inlagg.id}`,
        slag: 'forvantan',
        avser: inlagg.id,
        avserBeslut: forsta.id,
        horisont: null,
        bolag: forsta.bolag,
        bolagId: forsta.bolagId,
        portfolj: forsta.portfolj,
        typ: forsta.typ,
        atgard: loggPost.get(a.id)?.data.atgard ?? inlagg.data.atgard ?? '',
        datum: forsta.datum,
        affarer: lista.length,
        forvantan: u.forvantan,
        forvantanDatum: fd,
        felOm: u.felOm,
        forfaller: fd,
        utfall: snitt(utf.map((x) => x?.utfall ?? null)),
        abs: snitt(utf.map((x) => x?.abs ?? null)),
        index: snitt(utf.map((x) => x?.index ?? null)),
        indexNamn: indexNamn(forsta.portfolj),
        till: utf.find((x) => x)?.tillDag ?? null,
      });
      continue;
    }
    // Standard: utan förväntansdatum – den senaste horisonten som nåtts och inte följts upp (följs 12 månader upp
    // behövs inte 6 månader längre).
    const nadda = r.uppfoljning_manader
      .map((m) => `${m}m` as UppfHorisont)
      .filter((h) => forsta.efter[h] !== null)
      .sort((x, y) => H_DAGAR[y] - H_DAGAR[x]);
    const senast = nadda[0];
    if (!senast) continue;
    const gjordH = (h: UppfHorisont) => lista.some((x) => horisontGjord.has(`${x.id}:${h}`));
    if (nadda.some((h) => gjordH(h))) continue;
    const u0 = uppgifter[0].u;
    foljUpp.push({
      nyckel: `utfall:${forsta.id}:${senast}`,
      ankare: `u-${forsta.id}-${senast}`,
      slag: 'standard',
      avser: null,
      avserBeslut: forsta.id,
      horisont: senast,
      bolag: forsta.bolag,
      bolagId: forsta.bolagId,
      portfolj: forsta.portfolj,
      typ: forsta.typ,
      atgard: loggPost.get(forsta.id)?.data.atgard ?? '',
      datum: forsta.datum,
      affarer: lista.length,
      forvantan: u0.forvantan,
      forvantanDatum: null,
      felOm: u0.felOm,
      forfaller: new Date(forsta.datum.getTime() + H_DAGAR[senast] * 86400000),
      utfall: snitt(lista.map((a) => utfall(a, senast))),
      abs: snitt(lista.map((a) => a.abs[senast])),
      index: snitt(lista.map((a) => a.index[senast])),
      indexNamn: indexNamn(forsta.portfolj),
      till: null,
    });
  }

  // Beslut i dagboken med en förväntan som passerat men som inte (än) står i Beslutsloggen eller i Skicklighet.
  for (const p of d.dagbok) {
    if (p.data.typ !== 'beslut' || !p.data.forvantan_datum || avserGjorda.has(p.id)) continue;
    const fd = dagStart(p.data.forvantan_datum);
    if (fd > nu) continue;
    const logg = d.beslut.find((b) => b.data.dagbok === p.id || b.id === p.data.avser_beslut);
    if (logg && (iEnhet.has(logg.id) || avslutade.has(logg.data.portfolj))) continue;
    if (foljUpp.some((x) => x.avser === p.id)) continue;
    const bolagId = p.data.bolag[0] ?? '';
    const portfolj = p.data.portfolj ?? logg?.data.portfolj ?? '';
    if (!bolagId || avslutade.has(portfolj)) continue;
    const typ = logg?.data.typ ?? riktning(p.data.atgard ?? '');
    const u = await utfallMellan(bolagId, portfolj, typ, dagStart(logg?.data.datum ?? p.data.datum), fd < nu ? fd : nu);
    foljUpp.push({
      nyckel: `uppfoljning:${p.id}`,
      ankare: `u-${p.id}`,
      slag: 'forvantan',
      avser: p.id,
      avserBeslut: logg?.id ?? null,
      horisont: null,
      bolag: logg?.data.bolag ?? d.innehav.find((i) => i.data.bolag_id === bolagId)?.data.bolag ?? bolagId,
      bolagId,
      portfolj,
      typ,
      atgard: logg?.data.atgard ?? p.data.atgard ?? '',
      datum: dagStart(logg?.data.datum ?? p.data.datum),
      affarer: 1,
      forvantan: p.data.forvantan ?? null,
      forvantanDatum: fd,
      felOm: p.data.fel_om ?? null,
      forfaller: fd,
      utfall: u?.utfall ?? null,
      abs: u?.abs ?? null,
      index: u?.index ?? null,
      indexNamn: indexNamn(portfolj),
      till: u?.tillDag ?? null,
    });
  }

  // Stora utfall: som förut (storaUtfall), med beslutets förväntan och "jag har fel om" på kortet. En standarduppföljning
  // vid samma horisont står bara en gång – som stort utfall.
  const st = await storaUtfall(nu);
  const storaNycklar = new Set(st.map((x) => `utfall:${x.nyckel}`));
  const stora = st.map((x: StortUtfall): BeslutAttFoljaUpp => {
    const u = beslutsUppgifter(x.id, d.dagbok, loggPost.get(x.id)?.data);
    return {
      nyckel: `utfall:${x.nyckel}`,
      ankare: `u-${x.id}-${x.horisont}`,
      slag: 'stort',
      avser: null,
      avserBeslut: x.id,
      horisont: x.horisont,
      bolag: x.bolag,
      bolagId: x.bolagId,
      portfolj: x.portfolj,
      typ: x.typ,
      atgard: loggPost.get(x.id)?.data.atgard ?? '',
      datum: x.datum,
      affarer: x.affarer.length,
      forvantan: u.forvantan,
      forvantanDatum: u.forvantanDatum,
      felOm: u.felOm,
      forfaller: x.forfaller,
      utfall: x.utfall,
      abs: x.abs,
      index: x.index,
      indexNamn: indexNamn(x.portfolj),
      till: null,
    };
  });
  const sortera = (a: BeslutAttFoljaUpp, b: BeslutAttFoljaUpp) => a.forfaller.getTime() - b.forfaller.getTime() || a.nyckel.localeCompare(b.nyckel);
  cache = { foljUpp: foljUpp.filter((x) => !storaNycklar.has(x.nyckel)).sort(sortera), stora: stora.sort(sortera) };
  return cache;
}

export const HORISONT_NAMN: Record<UppfHorisont, string> = { '3m': '3 mån', '6m': '6 mån', '12m': '12 mån' };
