// Linjen: ett bolags väg genom processen på ett ställe – Idé → Förstudie → Djupdykning → Analys → Tes → Beslut →
// Uppföljning – med var bolaget står, nästa steg, det i kön som gäller bolaget och den gällande synen (tes, målkurs,
// största risk och avgörande datapunkt) bredvid de siffror de andra källorna gett. Överst på bolagssidan
// (src/components/BolagsLinje.astro) och kort i raden på Alla bolag.
//
// Ingenting räknas om här: stegen läses ur analyslistan, förstudierna, djupdykningarna, Analysdatabanken, Tes-banken,
// Beslutsloggen och dagboken; målkursen ur malkursLaget (src/lib/oversyn.ts) – samma funktion som Innehav, Alla bolag,
// faktaspalten och Möjligheter läser, så att talet är detsamma; kön ur koFor (src/lib/koer.ts) – samma saker och
// kvittenser som Att göra. Siffrorna under Andra siffror läses bara ur fält i YAML-huvudena: förstudiens och
// djupdykningens fall bara när fältet uttryckligen säger värdet i dag ("71 USD i dag", "3 620 NTD (+70 %) i dag") –
// ett fall som bara anger värdet om fem år eller ett visst år visas inte – och basfallets avkastning per år när fältet
// börjar med talet. Ingen siffra gissas ur löptext.
import { getCollection } from 'astro:content';
import { data, dagStart, idag, kortAr, url, DOM, type DagbokPost } from './data';
import { analyslista, type ListPost } from './analyslista';
import { forstudier, ko as forstudieKo, SLUTSATS, type Forstudie } from './forstudie';
import { djupdykningar, ko as djupKo, SLUTSATS as DJUP_SLUTSATS, type Djupdykning } from './djupdykning';
import { analysFor, utkastKo, utkastFor, type Analys } from './analysdatabank';
import { malkursLaget, malkursKalla, regler, type Malkurs } from './oversyn';
import { dcfData, iDag } from './dcfdata';
import { koFor, type BolagsSak } from './koer';
import { bolagsbild } from './bolagsbild';
import { gillarFor } from './gillar';
import { arKapitalmarknadsdag } from './kalenderrad';
import { procent } from './kurser';

export type StegId = 'ide' | 'forstudie' | 'djupdykning' | 'analys' | 'tes' | 'beslut' | 'uppfoljning';
/** gjort: steget finns. pagar: påbörjat, väntar på något. overhoppat: ett senare steg är gjort utan det här.
 *  inte: inte gjort (ännu, eller inte aktuellt efter ett nej). */
export type StegStatus = 'gjort' | 'pagar' | 'overhoppat' | 'inte';

export const STEG_NAMN: Record<StegId, string> = {
  ide: 'Idé',
  forstudie: 'Förstudie',
  djupdykning: 'Djupdykning',
  analys: 'Analys',
  tes: 'Tes',
  beslut: 'Beslut',
  uppfoljning: 'Uppföljning',
};
export const STATUS_TEXT: Record<StegStatus, string> = { gjort: 'gjort', pagar: 'pågår', overhoppat: 'hoppades över', inte: 'inte gjort' };

export type Steg = {
  id: StegId;
  namn: string;
  status: StegStatus;
  /** Dagen steget gjordes (eller började). */
  dag: Date | null;
  /** Kort om läget: "Bevaka", "godkänd", "köp 2 okt", "nej". */
  text: string;
  href: string | null;
  /** Steget bolaget står i. */
  aktuellt: boolean;
};

/** Ett värde i den gällande synen, med var det kommer ifrån och dagen. */
export type Kalla = { text: string; href: string | null; dag: Date | null; vems: 'mina' | 'claudes' | 'sajtens' };

export type Syn = {
  tes: { text: string; kalla: Kalla } | null;
  malkurs: { malkurs: Malkurs; kvar: number | null; kalla: Kalla } | null;
  risk: { text: string; kalla: Kalla } | null;
  datapunkt: { text: string; dag: Date; kalla: Kalla } | null;
};

/** En siffra ur en annan källa, mot den gällande målkursen. */
export type AnnanSiffra = {
  kalla: string;
  vad: string;
  /** Källans basfall (DCF:n, riktkursen, basfallets avkastning) – inte uppsidans eller nedsidans fall. */
  basfall: boolean;
  /** Ett värde per aktie (kurs och valuta) – eller en avkastning per år (procent). */
  kurs: { kurs: number; valuta: string } | null;
  procentPerAr: number | null;
  /** Avvikelsen mot den gällande målkursen (0,12 = +12 %), eller procentenheter mot Möjligheters förväntade avkastning. */
  avvikelse: number | null;
  avvikelseText: string;
  dag: Date;
  href: string;
  /** Fältet som det står, för den som vill se varifrån talet kom. */
  ur: string | null;
};

export type Linje = {
  id: string;
  steg: Steg[];
  aktuellt: StegId | null;
  /** Ett ord för var bolaget står: på listan, i djupanalys, ägs, avfärdat, sålt … */
  lage: string;
  nasta: { text: string; href: string | null; ur: 'kon' | 'linjen' } | null;
  vantar: BolagsSak[];
  /** Bolaget står utanför processen (bevakat, mött, frågor): inget steg gjort, inget i kön. */
  tom: boolean;
  /** Antalet i Väntar på dig som räknas i talet Väntar på mig – och resten (backloggen, texterna). */
  antalVantar: number;
  antalOvrigt: number;
  syn: Syn;
  andra: AnnanSiffra[];
  /** Möjligheters förväntade avkastning per år ur den gällande målkursen – det basfallen jämförs med. */
  forvantad: { procent: number; href: string } | null;
};

const ORDNING: StegId[] = ['ide', 'forstudie', 'djupdykning', 'analys', 'tes', 'beslut', 'uppfoljning'];
const tal = (s: string) => Number(s.replace(/[\s  ]/g, '').replace(',', '.').replace(/[−–]/, '-'));
const VALUTA_ORD: Record<string, string> = { pence: 'GBX', kr: 'SEK', kronor: 'SEK' };

/** Värdet i dag ur ett fall i förstudien eller djupdykningen – bara när fältet uttryckligen säger "i dag". */
export function vardeIDag(s: string | undefined | null): { kurs: number; valuta: string } | null {
  if (!s) return null;
  const m = /(\d[\d\s  ]*(?:,\d+)?)\s*([A-Z]{3}|pence|kr|kronor)\s*(?:\([^)]*\)\s*)?i dag\b/.exec(s);
  if (!m) return null;
  const kurs = tal(m[1]);
  if (!Number.isFinite(kurs) || kurs <= 0) return null;
  return { kurs, valuta: VALUTA_ORD[m[2]] ?? m[2] };
}
/** Basfallets avkastning per år – bara när fältet börjar med talet ("9 % per år i basfallet"). */
export function procentPerAr(s: string | undefined | null): number | null {
  const m = s ? /^\s*([−–-]?\d+(?:,\d+)?)\s*%\s*per år/.exec(s) : null;
  if (!m) return null;
  const v = tal(m[1]);
  return Number.isFinite(v) ? v : null;
}

/** Första meningen i en text, ordagrant – resten ersätts med "…". */
export function forstaMeningen(s: string): string {
  const t = s.replace(/\s+/g, ' ').trim();
  const m = /^(.{25,}?[.!?])\s+(?=[A-ZÅÄÖ0-9”"])/.exec(t);
  return m && m[1].length < t.length ? `${m[1]} …` : t;
}

/** Tesen i en mening ur min godkända analys: första stycket under rubriken "Tesen i en mening". */
function tesUrAnalys(text: string): string | null {
  const m = /^##\s+Tesen i en mening\s*\n+([\s\S]*?)(?:\n\s*\n|\n##|$)/m.exec(text);
  const s = m?.[1]?.replace(/\[\^[^\]]+\]/g, '').replace(/\s+/g, ' ').trim();
  return s ? s : null;
}

const pe = (x: number) => `${x > 0 ? '+' : x < 0 ? '−' : '±'}${Math.abs(x).toLocaleString('sv-SE', { maximumFractionDigits: 1 })} procentenheter`;

const cache = new Map<string, Linje>();

export async function linjeFor(id: string): Promise<Linje> {
  const c = cache.get(id);
  if (c) return c;
  const d = await data();
  const nu = idag();
  const innehav = d.innehav.filter((i) => i.data.bolag_id === id);
  const ags = innehav.some((i) => !i.data.salt);
  const salt = innehav.length > 0 && !ags;
  const lista: ListPost | null = (await analyslista()).find((x) => x.id === id) ?? null;
  const studie: Forstudie | null = (await forstudier()).find((n) => n.data.bolag === id) ?? null;
  const djup: Djupdykning | null = (await djupdykningar()).find((n) => n.data.bolag === id) ?? null;
  const analys: Analys | null = await analysFor(id);
  const tes = d.teser.find((t) => t.data.innehav_id === id || t.id === id) ?? null;
  const beslut = d.beslut.filter((b) => b.data.bolag_id === id); // senaste först
  const dagbokBeslut = d.dagbok.filter((p) => p.data.typ === 'beslut' && p.data.bolag.includes(id)); // senaste först
  const besluten = new Set(dagbokBeslut.map((p) => p.id));
  const uppfoljningar = d.dagbok.filter((p) => p.data.typ === 'uppfoljning' && (p.data.bolag.includes(id) || (p.data.avser && besluten.has(p.data.avser))));
  const facit = beslut.flatMap((b) =>
    (['12m', '3m', '1m'] as const).flatMap((h) => (b.data.facit?.[h]?.text && b.data.facit[h]!.datum ? [{ b, h, datum: b.data.facit[h]!.datum! }] : [])),
  );
  const avfardad = lista?.steg === 'avfardad';
  const raderad = lista?.steg === 'raderad';
  const avfPost: DagbokPost | null = avfardad ? (lista!.inlagg.filter((p) => p.data.steg === 'avfardad').at(-1) ?? lista!.senaste) : null;

  // ---------- Stegen ----------
  const steg: Record<StegId, Omit<Steg, 'id' | 'namn' | 'aktuellt'>> = {
    ide: lista
      ? {
          status: 'gjort',
          dag: lista.forst,
          text: raderad ? 'raderad från listan' : 'analyslistan',
          href: '/analyslista/#listan',
        }
      : { status: 'inte', dag: null, text: '', href: null },
    forstudie: studie
      ? { status: 'gjort', dag: studie.data.datum, text: SLUTSATS[studie.data.slutsats] ?? studie.data.slutsats, href: `/forstudie/${studie.id}/` }
      : { status: 'inte', dag: null, text: '', href: null },
    djupdykning: djup
      ? { status: 'gjort', dag: djup.data.datum, text: DJUP_SLUTSATS[djup.data.slutsats] ?? djup.data.slutsats, href: `/djupdykning/${djup.id}/` }
      : { status: 'inte', dag: null, text: '', href: null },
    analys: analys
      ? analys.godkand && analys.status !== 'struken'
        ? { status: 'gjort', dag: analys.godkand.data.datum, text: 'godkänd', href: analys.href }
        : analys.status === 'struken'
          ? { status: 'gjort', dag: analys.struken?.data.datum ?? analys.aktuell.datum, text: 'struken', href: analys.href }
          : { status: 'pagar', dag: analys.utkast.data.datum, text: analys.status === 'utkast' ? 'Claudes utkast' : analys.status === 'granskad' ? 'granskad' : 'under arbete', href: analys.href }
      : { status: 'inte', dag: null, text: '', href: null },
    tes: tes
      ? { status: 'gjort', dag: tes.data.analysdatum ?? null, text: 'Tes-banken', href: url.tes(tes.id) }
      : { status: 'inte', dag: null, text: '', href: null },
    beslut: avfPost
      ? { status: 'gjort', dag: avfPost.data.datum, text: 'nej – avfärdat', href: url.dagbok(avfPost.id) }
      : beslut[0]
        ? { status: 'gjort', dag: beslut[0].data.datum, text: `${beslut[0].data.typ === 'kop' ? 'köp' : 'sälj'}${beslut.length > 1 ? ` · ${beslut.length} affärer` : ''}`, href: url.beslut(beslut[0].id) }
        : dagbokBeslut[0]
          ? { status: 'gjort', dag: dagbokBeslut[0].data.datum, text: 'i dagboken', href: url.dagbok(dagbokBeslut[0].id) }
          : innehav.length
            ? { status: 'gjort', dag: null, text: 'ägs – inget beslut i loggen', href: '/beslut/' }
            : { status: 'inte', dag: null, text: '', href: null },
    uppfoljning: { status: 'inte', dag: null, text: '', href: null },
  };
  // Uppföljningen: mina uppföljningar i dagboken och facit i Beslutsloggen – den senaste; annars förväntan som väntar.
  const senUpp = uppfoljningar[0] ?? null;
  const senFacit = facit.sort((a, b) => b.datum.getTime() - a.datum.getTime())[0] ?? null;
  const forvantningar = dagbokBeslut.filter((p) => p.data.forvantan_datum).sort((a, b) => a.data.forvantan_datum!.getTime() - b.data.forvantan_datum!.getTime());
  const uppfoljda = new Set(uppfoljningar.map((p) => p.data.avser));
  const forfallen = forvantningar.find((p) => dagStart(p.data.forvantan_datum!) <= nu && !uppfoljda.has(p.id)) ?? null;
  const kommande = forvantningar.find((p) => dagStart(p.data.forvantan_datum!) > nu && !uppfoljda.has(p.id)) ?? null;
  if (forfallen) steg.uppfoljning = { status: 'pagar', dag: forfallen.data.forvantan_datum!, text: 'förväntan passerad', href: url.skriv({ typ: 'uppfoljning', avser: forfallen.id }) };
  else if (senUpp && (!senFacit || senUpp.data.datum >= senFacit.datum))
    steg.uppfoljning = { status: 'gjort', dag: senUpp.data.datum, text: kommande ? `nästa ${kortAr(kommande.data.forvantan_datum!)}` : 'följt upp', href: url.dagbok(senUpp.id) };
  else if (senFacit) steg.uppfoljning = { status: 'gjort', dag: senFacit.datum, text: `facit ${senFacit.h}`, href: url.beslut(senFacit.b.id) };
  else if (kommande) steg.uppfoljning = { status: 'inte', dag: kommande.data.forvantan_datum!, text: `förväntan ${kortAr(kommande.data.forvantan_datum!)}`, href: url.dagbok(kommande.id) };

  // Ett steg som inte gjorts när ett senare är gjort hoppades över – utom efter ett nej, där resten inte är aktuellt.
  const sistaGjort = Math.max(...ORDNING.map((s, i) => (steg[s].status === 'gjort' || steg[s].status === 'pagar' ? i : -1)));
  ORDNING.forEach((s, i) => {
    if (steg[s].status === 'inte' && i < sistaGjort && !(avfPost && i > ORDNING.indexOf('beslut'))) steg[s].status = 'overhoppat';
  });

  // Var bolaget står.
  let aktuellt: StegId | null = null;
  let lage = '';
  if (raderad) {
    aktuellt = 'ide';
    lage = 'raderat från analyslistan';
  } else if (avfardad) {
    aktuellt = 'beslut';
    lage = 'avfärdat';
  } else if (ags) {
    aktuellt = steg.uppfoljning.status !== 'inte' || forvantningar.length ? 'uppfoljning' : 'beslut';
    lage = 'ägs';
  } else if (salt) {
    aktuellt = 'beslut';
    lage = 'sålt';
  } else if (lista?.steg === 'lista') {
    aktuellt = 'forstudie';
    lage = 'på analyslistan';
  } else if (lista?.steg === 'djup') {
    aktuellt = lista.dom === 'investera' ? 'analys' : 'djupdykning';
    lage = lista.dom === 'investera' ? 'domen Investera' : 'i Djupanalys';
  } else if (lista?.steg === 'investerad') {
    aktuellt = analys?.godkand ? 'beslut' : 'analys';
    lage = 'investera';
  } else if (analys) {
    aktuellt = 'analys';
    lage = 'i Analysdatabanken';
  }
  if (aktuellt && steg[aktuellt].status === 'overhoppat') steg[aktuellt].status = 'inte';

  // ---------- Väntar på dig ----------
  const vantar = await koFor(id);

  // ---------- Nästa steg: det första i kön som räknas i Väntar på mig, annars ur linjen ----------
  let nasta: Linje['nasta'] = null;
  const forst = vantar.find((s) => s.vantar);
  if (forst) nasta = { text: forst.text, href: forst.href, ur: 'kon' };
  else {
    const ur = (text: string, href: string | null = null) => ({ text, href, ur: 'linjen' as const });
    if (raderad) nasta = ur('Inget – bolaget är raderat från analyslistan');
    else if (avfardad && (await utkastKo()).some((r) => r.post.id === id)) {
      const r = (await utkastKo()).find((y) => y.post.id === id)!;
      nasta = r.dcf.klar ? ur('Väntar på säljanalysen – körningen Analysutkastet skriver den', '/analysdatabank/') : ur('Spara din DCF – säljanalysen väntar på den', r.dcf.href);
    }
    else if (avfardad && analys?.nej && (analys.status === 'utkast' || analys.status === 'arbete' || analys.status === 'granskad')) nasta = ur('Läs säljanalysen – utkastet väntar på dig', analys.href);
    else if (avfardad) nasta = ur(`Inget – avfärdat ${kortAr(lista!.sedan)}${lista!.vaknar ? '; vaknar om det du skrev' : ''}`, avfPost ? url.dagbok(avfPost.id) : null);
    else if (lista?.steg === 'lista' && !studie) {
      const k = await forstudieKo();
      const plats = k.lista.filter((r) => !r.senast).findIndex((r) => r.post.id === id);
      nasta = ur(
        plats >= 0 ? `Väntar på förstudien – nummer ${plats + 1} i kön, ${k.inst.perDag} om dagen` : 'Väntar på förstudien',
        '/forstudie/',
      );
    } else if (lista?.steg === 'djup' && lista.dom !== 'investera') {
      const k = await djupKo();
      const rad = k.lista.find((r) => r.post.id === id);
      if (rad && !rad.senast) {
        const plats = k.lista.filter((r) => !r.senast).findIndex((r) => r.post.id === id);
        nasta = ur(`Väntar på djupdykningen – nummer ${plats + 1} i kön, ${k.inst.perDag} om dagen`, '/djupdykning/');
      } else if (lista.dom) nasta = ur(`Din dom är ${DOM[lista.dom] ?? lista.dom} – frågan står på Djupanalys-kortet`, '/analyslista/');
    } else if (!ags && (lista?.dom === 'investera' || lista?.steg === 'investerad') && !analys) {
      const r = (await utkastKo()).find((y) => y.post.id === id);
      nasta = r
        ? r.dcf.klar
          ? ur('Väntar på analysutkastet – körningen Analysutkastet skriver det', '/analysdatabank/')
          : ur('Spara din DCF – analysutkastet väntar på den', r.dcf.href)
        : ur('Skriv analysen', '/analysdatabank/');
    } else if (!ags && analys?.godkand && analys.status !== 'struken') {
      nasta = ur(
        analys.lage === 'kopläge' ? 'Kursen är i köpintervallet – köp eller vänta' : 'Väntar på pris – köp när kursen når köpintervallet',
        analys.href,
      );
    } else if (ags && !tes) {
      // Tesen frågas bara efter i portföljerna som följs upp (portfoljer i bevakning/regler.yaml), som köerna.
      const foljs = new Set((await regler()).portfoljer);
      const pf = innehav.filter((i) => !i.data.salt).map((i) => i.data.portfolj);
      nasta = pf.some((p) => foljs.has(p))
        ? ur('Skriv tesen – bolaget ägs utan tes i Tes-banken', url.skriv({ typ: 'tanke', bolag: id }))
        : ur(`Inget i kön – ${[...new Set(pf)].map((p) => d.portfoljer.find((x) => x.id === p)?.data.namn ?? p).join(' och ')} följs inte upp än`);
    } else if (salt) nasta = ur(`Inget – sålt ${kortAr(innehav.map((i) => i.data.salt!).sort((a, b) => b.getTime() - a.getTime())[0])}`);
  }

  // ---------- Gällande syn ----------
  const mk = await malkursLaget(id);
  const syn: Syn = { tes: null, malkurs: null, risk: null, datapunkt: null };
  const godkandText = analys?.godkand && analys.status !== 'struken' ? tesUrAnalys(analys.godkand.body ?? '') : null;
  if (godkandText && analys?.godkand)
    syn.tes = { text: forstaMeningen(godkandText), kalla: { text: 'min godkända analys', href: analys.href, dag: analys.godkand.data.datum, vems: 'mina' } };
  else if (tes) syn.tes = { text: forstaMeningen(tes.data.ingress), kalla: { text: 'Tes-banken', href: url.tes(tes.id), dag: tes.data.analysdatum ?? null, vems: 'mina' } };
  else if (lista?.tes) {
    const p = [...lista.inlagg].reverse().find((x) => x.data.tes != null)!;
    syn.tes = { text: forstaMeningen(lista.tes), kalla: { text: 'min tes på Djupanalys-kortet', href: '/analyslista/', dag: p.data.datum, vems: 'mina' } };
  }
  if (mk.malkurs)
    syn.malkurs = {
      malkurs: mk.malkurs,
      kvar: mk.kvar,
      kalla: { text: malkursKalla(mk.malkurs), href: mk.malkurs.href, dag: mk.malkurs.datum, vems: 'mina' },
    };
  // Största risken: punkten som står först i tesen (inte stängd) – annars "Det här skulle visa att jag har fel" i
  // analysen, Gillar · Gillar inte och djupdykningens första avbrottsvillkor.
  const forstaPunkt = tes?.data.punkter.find((p) => p.status !== 'stangd') ?? null;
  const gillar = (await gillarFor(id)).block;
  if (forstaPunkt && tes)
    syn.risk = {
      text: forstaPunkt.citat ? `${forstaPunkt.namn} – ”${forstaPunkt.citat}”` : forstaPunkt.namn,
      kalla: { text: `Tes-banken, första punkten (${forstaPunkt.id})`, href: url.punkt(tes.id, forstaPunkt.id), dag: tes.data.analysdatum ?? null, vems: forstaPunkt.kalla === 'egen' ? 'mina' : 'claudes' },
    };
  else if (analys && analys.utkast.data.fel_om[0])
    syn.risk = { text: analys.utkast.data.fel_om[0], kalla: { text: 'analysutkastet – det som skulle visa att jag har fel', href: analys.href, dag: analys.utkast.data.datum, vems: 'claudes' } };
  else if (gillar?.risk) syn.risk = { text: gillar.risk.text, kalla: { text: 'Gillar · Gillar inte – den största risken', href: '#gillar', dag: gillar.datum, vems: 'claudes' } };
  else if (djup && djup.data.avbrott[0])
    syn.risk = { text: djup.data.avbrott[0], kalla: { text: 'djupdykningen – första avbrottsvillkoret', href: `/djupdykning/${djup.id}/`, dag: djup.data.datum, vems: 'claudes' } };
  // Avgörande datapunkt: nästa punkt i tesen med ett prövningsdatum, annars nästa rapport.
  const punktDag = (tes?.data.punkter ?? [])
    .filter((p) => p.status !== 'stangd')
    .flatMap((p) => p.provas.map((dag) => ({ p, dag: dagStart(dag) })))
    .filter((x) => x.dag >= nu)
    .sort((a, b) => a.dag.getTime() - b.dag.getTime())[0];
  const rapport = (await getCollection('rapporter'))
    .filter((r) => r.data.bolag === id && dagStart(r.data.datum) >= nu && !arKapitalmarknadsdag(r.data.rapport))
    .sort((a, b) => a.data.datum.getTime() - b.data.datum.getTime())[0];
  if (punktDag && tes)
    syn.datapunkt = { text: punktDag.p.namn, dag: punktDag.dag, kalla: { text: `Tes-banken (${punktDag.p.id}) prövas`, href: url.punkt(tes.id, punktDag.p.id), dag: punktDag.dag, vems: 'mina' } };
  else if (rapport)
    syn.datapunkt = {
      text: `${rapport.data.rapport}${rapport.data.bekraftad ? '' : ' (obekräftat)'}`,
      dag: rapport.data.datum,
      kalla: { text: 'rapportkalendern', href: '/rapporter/', dag: rapport.data.datum, vems: 'sajtens' },
    };

  // Ett innehav med tes och ingenting i kön: nästa steg är den avgörande datapunkten.
  if (!nasta && ags && syn.datapunkt)
    nasta = { text: `Vänta in ${kortAr(syn.datapunkt.dag)}: ${syn.datapunkt.text}`, href: syn.datapunkt.kalla.href, ur: 'linjen' };

  // ---------- Andra siffror ----------
  const andra: AnnanSiffra[] = [];
  const mal = mk.malkurs;
  const mot = (k: { kurs: number; valuta: string } | null) => {
    if (!k || !mal) return { avvikelse: null, avvikelseText: mal ? '' : 'ingen målkurs' };
    if (k.valuta.toUpperCase() !== mal.valuta.toUpperCase()) return { avvikelse: null, avvikelseText: `annan valuta än målkursen (${mal.valuta})` };
    const a = k.kurs / mal.kurs - 1;
    return { avvikelse: a, avvikelseText: Math.abs(a) < 0.005 ? 'samma som målkursen' : `${procent(a, 0)} mot målkursen` };
  };
  const bild = await bolagsbild(id);
  const forvantad =
    bild.roller.find((r) => r.forvantad != null)?.forvantad != null
      ? { procent: bild.roller.find((r) => r.forvantad != null)!.forvantad!, href: bild.roller.find((r) => r.forvantad != null)!.hrefMojligheter }
      : bild.kandidat?.forvantad != null
        ? { procent: bild.kandidat.forvantad, href: bild.kandidat.href }
        : null;
  const studieRader = (namn: string, n: Forstudie | Djupdykning, href: string) => {
    const bas = procentPerAr(n.data.forvantad);
    if (bas != null)
      andra.push({
        kalla: namn,
        vad: 'basfallet, avkastning per år',
        basfall: true,
        kurs: null,
        procentPerAr: bas,
        avvikelse: forvantad ? bas - forvantad.procent : null,
        avvikelseText: forvantad ? `${pe(bas - forvantad.procent)} mot Möjligheter` : '',
        dag: n.data.datum,
        href,
        ur: n.data.forvantad ?? null,
      });
    for (const [vad, falt] of [
      ['uppsidans fall i dag', n.data.uppsida],
      ['nedsidans fall i dag', n.data.nedsida],
    ] as const) {
      const k = vardeIDag(falt);
      if (k) andra.push({ kalla: namn, vad, basfall: false, kurs: k, procentPerAr: null, ...mot(k), dag: n.data.datum, href, ur: falt ?? null });
    }
  };
  if (djup) studieRader('Djupdykningen', djup, `/djupdykning/${djup.id}/`);
  if (studie) studieRader('Förstudien', studie, `/forstudie/${studie.id}/`);
  // DCF:n: den senast sparade räknad med dagens kurs – samma tal som faktaspalten.
  const dcfBolag = (await dcfData()).bolag.find((x) => x.id === id) ?? null;
  const sparad = dcfBolag?.sparade[0] ?? null;
  if (dcfBolag && sparad) {
    const r = iDag(dcfBolag, sparad);
    if (r.r.giltig) {
      const k = { kurs: Math.round(r.r.vardeKurs * 100) / 100, valuta: r.bas.kursvaluta };
      andra.push({ kalla: 'DCF:n', vad: 'värdet per aktie, med dagens kurs', basfall: true, kurs: k, procentPerAr: null, ...mot(k), dag: new Date(`${sparad.datum}T00:00:00Z`), href: sparad.href, ur: null });
    }
  }
  // Analysutkastet (Claudes förslag) – och min godkända riktkurs när den finns.
  for (const u of (await utkastFor(id)).slice(0, 1)) {
    const v = u.data.valuta ?? null;
    if (u.data.riktkurs && v) andra.push({ kalla: 'Analysutkastet', vad: 'riktkursen (basfallet i dag)', basfall: true, kurs: { kurs: u.data.riktkurs, valuta: v }, procentPerAr: null, ...mot({ kurs: u.data.riktkurs, valuta: v }), dag: u.data.datum, href: `/analysdatabank/${id}/`, ur: null });
    if (u.data.bear && v) andra.push({ kalla: 'Analysutkastet', vad: 'bear', basfall: false, kurs: { kurs: u.data.bear, valuta: v }, procentPerAr: null, ...mot({ kurs: u.data.bear, valuta: v }), dag: u.data.datum, href: `/analysdatabank/${id}/`, ur: null });
    if (u.data.bull && v) andra.push({ kalla: 'Analysutkastet', vad: 'bull', basfall: false, kurs: { kurs: u.data.bull, valuta: v }, procentPerAr: null, ...mot({ kurs: u.data.bull, valuta: v }), dag: u.data.datum, href: `/analysdatabank/${id}/`, ur: null });
  }
  if (analys?.godkand && analys.status !== 'struken' && analys.riktkurs && analys.valuta) {
    const k = { kurs: analys.riktkurs, valuta: analys.valuta.toUpperCase() };
    andra.push({ kalla: 'Min analys', vad: 'riktkursen när jag godkände', basfall: true, kurs: k, procentPerAr: null, ...mot(k), dag: analys.godkand.data.datum, href: analys.href, ur: null });
  }

  const linje: Linje = {
    id,
    steg: ORDNING.map((s) => ({ id: s, namn: STEG_NAMN[s], ...steg[s], aktuellt: s === aktuellt })),
    aktuellt,
    lage,
    nasta,
    vantar,
    tom: ORDNING.every((s) => steg[s].status === 'inte' && !steg[s].dag) && !aktuellt && vantar.length === 0,
    antalVantar: vantar.filter((s) => s.vantar).length,
    antalOvrigt: vantar.filter((s) => !s.vantar).length,
    syn,
    andra,
    forvantad,
  };
  cache.set(id, linje);
  return linje;
}
