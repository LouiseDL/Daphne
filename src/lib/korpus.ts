// Korpusen: allt sajten vet om bolagen, som en lista med poster i samma form – mina ord i dagboken, Beslutsloggen och
// markeringarna, mina egna analyser, mötena ur Granola, Claudes förstudier, teser, sparringsvar och brev, och agenternas
// signaler. Varje post har bolag, dag, typ, källa (vems ord det är), adress, ett kort utdrag och texten i delar.
//
// Två saker byggs ur den:
//  - fliken Allt på bolagssidan (src/pages/bolag/[id].astro): bolagets poster som en tidslinje, med filter, och
//    hur mycket som tillkommit sedan Läget i mitt huvud skrevs (bolagslage/<bolag>.md);
//  - sökindexet för den semantiska sökningen (src/pages/sok/index/*.json.ts → Workern, worker/sok.js): delarna
//    huggna i bitar på högst SOK_BIT tecken, var och en med bolag, typ, källa och adress.
// Inget här skriver något – korpusen räknas om vid varje bygge ur repots filer.
import { ROLL as BEV_ROLL } from './bevakningslista';
import { getCollection, type CollectionEntry } from 'astro:content';
import { createHash } from 'node:crypto';
import { data, url, rentText, omnamnanden, kortAr, ANLEDNING, TESEN, STEG, VARFOR, VAL, MALKURS_METOD, type DagbokPost } from './data';
import { markeringar, bolagskandidater } from './markeringar';
import { allaSvar, svarUrl, SLAG as SP_SLAG, STATUS as SP_STATUS } from './sparring';
import { synteser, sidUrl as rsUrl, textHtml as rsHtml, DOM as RS_DOM } from './rapportsasong';
import { gissaBolag, type Kandidat } from './bolagsmatch';
import { sidText } from './fragor';
import { sparade } from './sparat';
import { texter, SLAG_NAMN as TEXT_SLAG, STATUS_NAMN as TEXT_STATUS } from './texter';
import { aiAnalyser } from './aianalyser';
import { analyser as databanken } from './analysdatabank';
import { senasteVersion } from './analysversioner';
import { utanMarkorer } from './fargkod';
import { anteckningar, SORT_NAMN as AN_SORT } from './anteckningar';

/** Vems ord: mina (dagboken, Beslutsloggen, markeringarna, mina analyser, teserna citat), ett möte (anteckningarna och
 *  sammanfattningen ur Granola), Claudes (förstudier, AI-analyser, teser, sparring, brev, rapportsäsong, läget) eller en agents. */
export type Kalla = 'egen' | 'mote' | 'claude' | 'agent';
export const KALLA_NAMN: Record<Kalla, string> = { egen: 'Mina ord', mote: 'Möte', claude: 'Claude', agent: 'Agent' };

/** Grupperna i filtret på fliken Allt. */
export type Grupp = 'beslut' | 'tankar' | 'moten' | 'analyser' | 'claude' | 'signaler';
export const GRUPP_NAMN: Record<Grupp, string> = {
  beslut: 'Beslut och översyner',
  tankar: 'Tankar och markeringar',
  moten: 'Möten',
  analyser: 'Mina analyser',
  claude: 'Claude',
  signaler: 'Signaler',
};

export type Del = { rubrik: string; href: string; text: string; kalla?: Kalla; bolag?: string[] };

export type Post = {
  /** Unikt i korpusen: källan och dess id, t.ex. dagbok:2026-10-25-0815-beslut-hoist. */
  id: string;
  typ: string;
  typNamn: string;
  grupp: Grupp;
  kalla: Kalla;
  /** Dagen posten gäller. */
  datum: Date;
  /** När posten skrevs (för ordningen och för vad som är nytt sedan läget skrevs). */
  tid: Date;
  bolag: string[];
  titel: string;
  href: string;
  /** Högst ~300 tecken, för tidslinjen. */
  utdrag: string;
  /** En tagg till höger om typen, t.ex. slutsatsen eller statusen. */
  tagg?: string;
  /** Texten i delar, för sökindexet. Tom: posten syns i tidslinjen men indexeras inte. */
  delar: Del[];
  /** false: posten visas inte i tidslinjen (bara i sökindexet). */
  tidslinje?: boolean;
};

const kort = (s: string, n = 300) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1).replace(/\s+\S*$/, '')} …` : t;
};
const html2text = (html: string) => rentText(html ?? '');
/** Markdown utan bilder och länkadresser – texten som den läses. */
const mdText = (md: string) =>
  (md ?? '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`>#]+/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim();
const rad = (etikett: string, v?: string | null) => {
  const t = v ? String(v).trim() : '';
  if (!t) return '';
  return t.toLowerCase().startsWith(`${etikett.toLowerCase()}:`) ? t : `${etikett}: ${t}`;
};
const rader = (...r: string[]) => r.filter(Boolean).join('\n');

const RUBRIK_ID = /\s*\{#([a-z0-9][a-z0-9-]*)\}\s*$/;

/** Avsnitten i en renderad text: rubrikerna h2 och h3 delar den, texten före den första rubriken är ett eget avsnitt. */
export function avsnitt(html: string): { rubrik: string; id: string | null; text: string }[] {
  const ut: { rubrik: string; id: string | null; text: string }[] = [];
  // Notmarkörerna i texten (src/lib/loader.ts, noter) är bara siffror – noterna själva står sist, under Noter.
  html = html.replace(/<sup class="not"[^>]*>[\s\S]*?<\/sup>/g, '');
  const re = /<h([23])(?:\s+id="([^"]*)")?[^>]*>([\s\S]*?)<\/h\1>/g;
  let sist = 0;
  let rubrik = '';
  let id: string | null = null;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    const text = html2text(html.slice(sist, m.index));
    if (text) ut.push({ rubrik, id, text });
    const r = html2text(m[3]);
    const egen = r.match(RUBRIK_ID);
    rubrik = r.replace(RUBRIK_ID, '');
    id = egen ? egen[1] : (m[2] ?? null);
    sist = m.index + m[0].length;
  }
  const text = html2text(html.slice(sist));
  if (text) ut.push({ rubrik, id, text });
  return ut;
}

// ---------------------------------------------------------------- Dagboken

const DAGBOK_INDEX = new Set(['beslut', 'oversyn', 'malkurs', 'tanke', 'atgard', 'uppfoljning', 'tillagg', 'pipeline', 'komplettering', 'salt', 'bedomning', 'veckoplan', 'bevakningslista']);
const DAGBOK_GRUPP: Record<string, Grupp> = {
  beslut: 'beslut',
  komplettering: 'beslut',
  oversyn: 'beslut',
  malkurs: 'beslut',
  uppfoljning: 'beslut',
  salt: 'beslut',
  bedomning: 'beslut',
  atgard: 'beslut',
  dcf: 'beslut',
  tanke: 'tankar',
  tillagg: 'tankar',
  pipeline: 'tankar',
  veckoplan: 'tankar',
  bevakningslista: 'tankar',
};

function dagbokPost(p: DagbokPost): Post | null {
  const d = p.data;
  if (!(d.typ in DAGBOK_GRUPP)) return null;
  // Flyttarna och raderingarna på analyslistan är sajtens text, inte mina ord.
  if (d.typ === 'pipeline' && (d.flytt || d.snabb || d.steg === 'raderad')) return null;
  // Bevakningslistan: bara inläggen med mina ord om varför – inte sajtens text för en ändrad nivå eller en borttagning.
  if (d.typ === 'bevakningslista' && d.utan_ord) return null;
  const text = html2text(p.rendered?.html ?? '') || mdText(p.body ?? '');
  let titel = '';
  let falt = '';
  switch (d.typ) {
    case 'beslut':
      titel = d.atgard ? `Beslut: ${d.atgard}` : 'Beslut';
      falt = rader(
        rad('Varför nu', d.varfor ? VARFOR[d.varfor] : ''),
        rad('Förväntan', d.forvantan),
        rad('Jag har fel om', d.fel_om),
        rad('Då gör jag', d.da),
        rad('Pre-mortem', d.premortem),
        rad('Trots', d.trots),
      );
      break;
    case 'komplettering':
      titel = 'Komplettering av ett beslut';
      falt = rader(rad('Förväntan', d.forvantan), rad('Jag har fel om', d.fel_om), rad('Då gör jag', d.da), rad('Pre-mortem', d.premortem));
      break;
    case 'oversyn':
      titel = `Översyn${d.anledning ? ` – ${ANLEDNING[d.anledning].toLowerCase()}` : ''}${d.tesen ? `: ${TESEN[d.tesen].toLowerCase()}` : ''}`;
      break;
    case 'malkurs':
      // "Målkurs: 225 SEK – multipel" – typen före kolonet.
      titel = `Målkurs${d.malkurs && d.valuta ? `: ${String(d.malkurs).replace('.', ',')} ${d.valuta}` : ''}${d.metod ? ` – ${(MALKURS_METOD[d.metod] ?? d.metod).toLowerCase()}` : ''}`;
      break;
    case 'tanke':
      titel = d.tema ? `Tanke: ${d.tema}` : 'Tanke';
      break;
    case 'uppfoljning':
      titel = 'Uppföljning';
      falt = rad('Lärdom', d.lardom);
      break;
    case 'pipeline':
      titel = `Analyslistan${d.steg ? `: ${STEG[d.steg].toLowerCase()}` : ''}`;
      falt = rader(rad('Tes', d.tes), rad('Fråga', d.fraga), rad('Lutning', d.lutning), rad('Väcks om', d.vaknar));
      break;
    case 'atgard':
      titel = `Åtgärd${d.punkt ? ` på ${d.punkt}` : ''}${d.val ? ` – ${(VAL[d.val] ?? d.val).toLowerCase()}` : ''}`;
      break;
    case 'bevakningslista':
      titel = d.borttagen ? 'Bevakningslistan: borttagen' : `Bevakningslistan${d.roll ? `: ${(BEV_ROLL[d.roll as keyof typeof BEV_ROLL] ?? d.roll).toLowerCase()}` : ''}`;
      break;
    case 'salt':
      titel = 'Sålt – vad som väcker det igen';
      falt = rad('Väcks om', d.vaknar);
      break;
    case 'bedomning':
      titel = 'Bedömning för portföljkonstruktionen';
      break;
    case 'dcf':
      titel = 'DCF sparad';
      break;
    case 'tillagg':
      titel = 'Tillägg';
      break;
    case 'veckoplan':
      titel = `Veckoplan ${d.vecka ?? ''}`.trim();
      falt = rader(rad('Mål', (d.mal ?? []).join('; ')), rad('Att göra', (d.gora ?? []).join('; ')));
      break;
  }
  const hela = rader(falt, text);
  return {
    id: `dagbok:${p.id}`,
    typ: d.typ,
    typNamn: titel.split(/[:–]/)[0].trim(),
    grupp: DAGBOK_GRUPP[d.typ],
    kalla: 'egen',
    datum: d.datum,
    tid: d.skriven,
    bolag: d.bolag,
    titel,
    href: url.dagbok(p.id),
    utdrag: kort(text || falt),
    delar: DAGBOK_INDEX.has(d.typ) && hela ? [{ rubrik: titel, href: url.dagbok(p.id), text: hela }] : [],
    tidslinje: d.typ !== 'veckoplan',
  };
}

// ---------------------------------------------------------------- Bygget av korpusen

let cache: Post[] | null = null;

export async function korpus(): Promise<Post[]> {
  if (cache) return cache;
  const d = await data();
  // Gissningen ur rubrikerna: bolagen utan bevakningslistan, så att gamla rubriker inte byter bolag när listan växer.
  const kandidater = await bolagskandidater({ medBevakning: false });
  const ut: Post[] = [];
  const lagg = (p: Post | null) => {
    if (p) ut.push(p);
  };

  // Dagboken: mina ord.
  for (const p of d.dagbok) lagg(dagbokPost(p));

  // Beslutsloggen: bara affärer vars motivering inte redan står i dagboken (lämnade i chatten eller äldre).
  const iDagboken = new Set(d.dagbok.filter((p) => p.data.typ === 'beslut' && p.data.avser_beslut).map((p) => p.data.avser_beslut!));
  for (const b of d.beslut) {
    if (b.data.dagbok || iDagboken.has(b.id)) continue;
    const mot = b.data.motivering && !/^\s*[–-]\s*$/.test(b.data.motivering) ? b.data.motivering : '';
    const text = rader(mot, rad('Datapunkt', b.data.datapunkt), rad('Lärdom', b.data.lardom));
    lagg({
      id: `beslut:${b.id}`,
      typ: 'beslut',
      typNamn: 'Beslut',
      grupp: 'beslut',
      kalla: 'egen',
      datum: b.data.datum,
      tid: b.data.datum,
      bolag: [b.data.bolag_id],
      titel: `Beslut: ${b.data.atgard}`,
      href: url.beslut(b.id),
      utdrag: kort(mot || b.data.atgard),
      delar: mot ? [{ rubrik: `Beslut: ${b.data.atgard}`, href: url.beslut(b.id), text }] : [],
    });
  }

  // Markeringarna: varje markering för sig – citatet och min kommentar.
  for (const s of (await markeringar()).values()) {
    for (const m of s.markeringar) {
      // Färgerna i anteckningarna står redan i korpusen – med anteckningen (mina ord, nedan).
      if (m.kalla === 'anteckning') continue;
      const href = `${m.sida}#${m.id}`;
      const text = rader(`Markerat: ”${m.citat}”`, rad('Min kommentar', m.kommentar));
      lagg({
        id: `markering:${m.id}`,
        typ: 'markering',
        typNamn: m.kommentar ? 'Kommentar' : 'Markering',
        grupp: 'tankar',
        kalla: 'egen',
        datum: new Date(m.andrad.slice(0, 10)),
        tid: new Date(m.andrad),
        bolag: m.bolag,
        titel: m.kommentar ? kort(m.kommentar, 110) : `Markerat i ${sidText(m.sida, m.titel)}`,
        href,
        utdrag: m.kommentar ? `”${kort(m.citat, 160)}” – ${sidText(m.sida, m.titel)}` : `”${kort(m.citat, 220)}”`,
        delar: [{ rubrik: sidText(m.sida, m.titel), href, text }],
      });
    }
  }

  // Det jag sparat (sidan Sparat): titeln, min kommentar – varför – och för en länk den korta meningen ur texten. Det
  // sparade ur sajten (svaret, den markerade texten, sidan) finns redan i korpusen och upprepas inte; tankarna märkta
  // Att skriva om står som tankar ovan.
  for (const s of await sparade()) {
    if (s.slag === 'tanke') continue;
    const href = `/sparat/#${s.id}`;
    const egna = s.kommentar ?? (s.slag === 'anteckning' ? s.innehall.text : '');
    const text = rader(
      rad('Sparat', s.titel),
      egna,
      s.slag === 'lank' && s.innehall.text ? `Ur texten: ”${s.innehall.text}”` : '',
      s.slag === 'lank' ? rad('Länk', s.href) : '',
    );
    lagg({
      id: `sparat:${s.id}`,
      typ: 'sparat',
      typNamn: 'Sparat',
      grupp: 'tankar',
      kalla: 'egen',
      datum: new Date(s.sparad.toISOString().slice(0, 10)),
      tid: s.andrad,
      bolag: s.bolag,
      titel: `Sparat: ${s.titel}`,
      href,
      utdrag: kort(egna || s.innehall.text || s.titel),
      delar: egna || s.slag === 'lank' ? [{ rubrik: `Sparat: ${s.titel}`, href, text }] : [],
    });
  }

  // Mina anteckningar (menyn Anteckningar, src/lib/anteckningar.ts): den senaste versionen av varje anteckning, mina
  // ord. Versionerna står i dagboken men inte här var för sig (dagbokPost tar inte typen anteckning). Bolagsmötena hör
  // till Möten, de egna analyserna till Mina analyser och resten till Tankar och markeringar.
  for (const a of await anteckningar()) {
    const typNamn = AN_SORT[a.sort];
    lagg({
      id: `anteckning:${a.id}`,
      typ: 'anteckning',
      typNamn,
      grupp: a.sort === 'mote' ? 'moten' : a.sort === 'analys' ? 'analyser' : 'tankar',
      kalla: 'egen',
      datum: a.datum,
      tid: a.andrad,
      bolag: a.bolag,
      titel: a.titel,
      href: a.href,
      utdrag: kort(a.ren),
      delar: [{ rubrik: `${typNamn}: ${a.titel}`, href: a.href, text: rader(a.titel, a.ren) }],
    });
  }

  // Texterna (Logg → Texter): mail och blogginlägg – Claudes utkast, eller den slutliga versionen när jag skickat eller
  // publicerat den med mina ändringar (mina ord).
  for (const t of await texter()) {
    const egen = Boolean(t.slutlig);
    const text = egen ? t.slutlig!.text : t.text;
    const namn = `${TEXT_SLAG[t.slag]}: ${t.titel}`;
    lagg({
      id: `text:${t.id}`,
      typ: 'text',
      typNamn: TEXT_SLAG[t.slag],
      grupp: egen ? 'tankar' : 'claude',
      kalla: egen ? 'egen' : 'claude',
      datum: t.datum,
      tid: t.nar ?? t.datum,
      bolag: t.bolag,
      titel: namn,
      href: t.href,
      utdrag: kort(t.ingress ?? text),
      tagg: TEXT_STATUS[t.status],
      delar: [{ rubrik: namn, href: t.href, text: rader(rad('Ämne', t.amne), text) }],
    });
  }

  // Mötena: Claudes läsning, Granolas sammanfattning och mina anteckningar – källan per avsnitt. Underrubrikerna (###,
  // t.ex. Förstärks i läsningen eller sammanfattningens egna rubriker) ärver källan från avsnittet de står i.
  for (const m of await getCollection('moten')) {
    const href = `/moten/${m.id}/`;
    // Källan per rubrik-id: varje rubrik ärver källan från närmaste ## ovanför (ett avsnitt utan egen text före sin
    // första ### kommer inte med i avsnitt(), så källan läses ur rubrikerna i HTML:en).
    const html = m.rendered?.html ?? '';
    const kallaFor = new Map<string, Del['kalla']>();
    let kallaNu: Del['kalla'] = 'mote';
    for (const h of html.matchAll(/<h([23])(?:\s+id="([^"]*)")?[^>]*>([\s\S]*?)<\/h\1>/g)) {
      const r = html2text(h[3]).trim();
      if (h[1] === '2') kallaNu = /^claudes läsning/i.test(r) ? 'claude' : /^mina anteckningar/i.test(r) ? 'egen' : 'mote';
      if (h[2]) kallaFor.set(h[2], kallaNu);
    }
    const delar: Del[] = avsnitt(html).map((a) => {
      const kallaNu = (a.id && kallaFor.get(a.id)) || 'mote';
      return {
        rubrik: a.rubrik ? `${m.data.titel} – ${a.rubrik}` : m.data.titel,
        href: a.id ? `${href}#${a.id}` : href,
        text: a.text,
        kalla: kallaNu,
      };
    });
    if (m.data.fragor_kvar.length) delar.push({ rubrik: `${m.data.titel} – frågor kvar`, href, text: m.data.fragor_kvar.join('\n'), kalla: 'mote' });
    const egna = delar.find((x) => x.kalla === 'egen')?.text ?? delar[0]?.text ?? '';
    lagg({
      id: `mote:${m.id}`,
      typ: 'mote',
      typNamn: 'Möte',
      grupp: 'moten',
      kalla: 'mote',
      datum: m.data.datum,
      tid: m.data.importerad ?? m.data.datum,
      bolag: m.data.bolag,
      titel: m.data.titel,
      href,
      utdrag: kort(egna),
      delar,
    });
  }

  // Rapportläsningen: Claudes läsning av rapporterna jag följer (mina markeringar i PDF:en kommer med ovan, som markeringar).
  for (const r of await getCollection('rapportlasning')) {
    if (!r.body?.trim()) continue;
    const href = `/rapportlasning/${r.id}/`;
    const delar: Del[] = [
      ...(r.data.ingress ? [{ rubrik: `${r.data.titel} – ingress`, href, text: r.data.ingress }] : []),
      ...avsnitt(r.rendered?.html ?? '').map((x) => ({ rubrik: x.rubrik ? `${r.data.titel} – ${x.rubrik}` : r.data.titel, href: x.id ? `${href}#${x.id}` : href, text: x.text })),
    ];
    lagg({
      id: `rapport:${r.id}`,
      typ: 'rapport',
      typNamn: 'Rapportläsning',
      grupp: 'claude',
      kalla: 'claude',
      datum: r.data.datum,
      tid: r.data.importerad ?? r.data.datum,
      bolag: r.data.bolag,
      titel: r.data.titel,
      href,
      utdrag: kort(r.data.ingress ?? ''),
      delar,
    });
  }

  // Annat läsvärt: Claudes sammanfattning av det jag lagt i Drive-mappen Annat läsvärt (analyshusen, expertsamtal).
  for (const l of await getCollection('lasvart')) {
    const href = `/lasvart/${l.id}/`;
    const titel = l.data.utgivare ? `${l.data.titel} (${l.data.utgivare})` : l.data.titel;
    const delar: Del[] = [
      { rubrik: `${titel} – ingress`, href, text: [l.data.ingress, l.data.brief].filter(Boolean).join('\n') },
      ...avsnitt(l.rendered?.html ?? '').map((x) => ({ rubrik: x.rubrik ? `${titel} – ${x.rubrik}` : titel, href: x.id ? `${href}#${x.id}` : href, text: x.text })),
    ];
    lagg({
      id: `lasvart:${l.id}`,
      typ: 'lasvart',
      typNamn: 'Läsvärt',
      grupp: 'claude',
      kalla: 'claude',
      datum: l.data.datum,
      tid: l.data.importerad ?? l.data.datum,
      bolag: [...new Set([...l.data.bolag, ...l.data.innehav])],
      titel,
      href,
      utdrag: kort(l.data.ingress),
      delar,
    });
  }

  // Mina egna analyser (ur Drive eller bifogade på skrivsidan) – en analys jag skrivit om i anteckningsboken i sin
  // senaste version (src/lib/analysversioner.ts).
  for (const a of d.analyser) {
    const href = url.analys(a.id);
    const v = await senasteVersion(a.id);
    const delar = avsnitt(v?.html ?? a.rendered?.html ?? '').map((x) => ({ rubrik: x.rubrik ? `${a.data.titel} – ${x.rubrik}` : a.data.titel, href: x.id ? `${href}#${x.id}` : href, text: x.text }));
    lagg({
      id: `analys:${a.id}`,
      typ: 'analys',
      typNamn: 'Analys',
      grupp: 'analyser',
      kalla: 'egen',
      datum: v?.datum ?? a.data.datum ?? new Date(0),
      tid: v?.skriven ?? a.data.datum ?? new Date(0),
      bolag: [a.data.bolag_id],
      titel: a.data.titel,
      href,
      utdrag: kort(delar.find((x) => x.text.length > 80)?.text ?? ''),
      delar,
    });
  }

  // Teserna: ingressen, grundplanen och punkternas citat är mina ord; tesens text är Claudes sammanställning.
  for (const t of d.teser) {
    const bolag = t.data.innehav_id ?? t.id;
    const href = url.tes(t.id);
    const egna = rader(
      rad('Tesen', t.data.ingress),
      rad('Grundplan', t.data.grundplan),
      ...t.data.punkter.filter((p) => p.citat).map((p) => rad(p.namn, p.citat)),
    );
    const delar: Del[] = [];
    if (egna) delar.push({ rubrik: `Tesen: ${t.data.bolag}`, href, text: egna, kalla: 'egen' });
    for (const x of avsnitt(t.rendered?.html ?? '')) delar.push({ rubrik: x.rubrik ? `Tesen: ${t.data.bolag} – ${x.rubrik}` : `Tesen: ${t.data.bolag}`, href: x.id ? `${href}#${x.id}` : href, text: x.text, kalla: 'claude' });
    const punkter = t.data.punkter.map((p) => rader(`${p.namn} (${p.id})`, rad('Läge', p.lage), rad('Nivåer', p.nivaer))).join('\n');
    if (punkter) delar.push({ rubrik: `Tesen: ${t.data.bolag} – bevakningspunkterna`, href, text: punkter, kalla: 'claude' });
    lagg({
      id: `tes:${t.id}`,
      typ: 'tes',
      typNamn: 'Tesen',
      grupp: 'claude',
      kalla: 'claude',
      datum: t.data.analysdatum ?? new Date(0),
      tid: t.data.analysdatum ?? new Date(0),
      bolag: [bolag],
      titel: `Tesen: ${t.data.rubrikrad}`,
      href,
      utdrag: kort(t.data.ingress),
      delar,
    });
  }

  // Förstudierna.
  for (const f of await getCollection('forstudier')) {
    const href = `/forstudie/${f.id}/`;
    const delar: Del[] = [
      { rubrik: `Förstudie: ${f.data.namn} – sammanfattning`, href, text: rader(f.data.sammanfattning, rad('Uppsida', f.data.uppsida), rad('Nedsida', f.data.nedsida), rad('Väcks om', f.data.vaknar), rad('Frågor', f.data.fragor.join('; '))) },
      ...avsnitt(f.rendered?.html ?? '').map((x) => ({ rubrik: x.rubrik ? `Förstudie: ${f.data.namn} – ${x.rubrik}` : `Förstudie: ${f.data.namn}`, href: x.id ? `${href}#${x.id}` : href, text: x.text })),
    ];
    lagg({
      id: `forstudie:${f.id}`,
      typ: 'forstudie',
      typNamn: 'Förstudie',
      grupp: 'claude',
      kalla: 'claude',
      datum: f.data.datum,
      tid: f.data.datum,
      bolag: [f.data.bolag],
      titel: `Förstudie: ${f.data.namn}`,
      href,
      utdrag: kort(f.data.sammanfattning),
      tagg: { djupanalys: 'Djupanalys', bevaka: 'Bevaka', avfarda: 'Avfärda' }[f.data.slutsats],
      delar,
    });
  }

  // Djupdykningarna (djupdykningar/): Claudes fullständiga genomgång av bolagen i Djupanalys – förslaget till min dom.
  for (const f of await getCollection('djupdykningar')) {
    const href = `/djupdykning/${f.id}/`;
    const delar: Del[] = [
      { rubrik: `Djupdykning: ${f.data.namn} – sammanfattning`, href, text: rader(f.data.sammanfattning, rad('Svaret på min fråga', f.data.svar), rad('Uppsida', f.data.uppsida), rad('Nedsida', f.data.nedsida), rad('Avbrottsvillkor', f.data.avbrott.join('; '))) },
      ...avsnitt(f.rendered?.html ?? '').map((x) => ({ rubrik: x.rubrik ? `Djupdykning: ${f.data.namn} – ${x.rubrik}` : `Djupdykning: ${f.data.namn}`, href: x.id ? `${href}#${x.id}` : href, text: x.text })),
    ];
    lagg({
      id: `djupdykning:${f.id}`,
      typ: 'djupdykning',
      typNamn: 'Djupdykning',
      grupp: 'claude',
      kalla: 'claude',
      datum: f.data.datum,
      tid: f.data.datum,
      bolag: [f.data.bolag],
      titel: `Djupdykning: ${f.data.namn}`,
      href,
      utdrag: kort(f.data.sammanfattning),
      tagg: { investera: 'Gå vidare till analys', fortsatt: 'Fortsätt', avfarda: 'Avfärda' }[f.data.slutsats],
      delar,
    });
  }

  // Analysdatabanken: den godkända analysen och min senaste version är mina ord; ett utkast jag inte skrivit om är Claudes.
  for (const a of await databanken()) {
    const egen = a.aktuell.slag === 'version';
    // Färgkodens markörer ({+ … +}, {- … -}) hör inte till texten man söker i.
    const html = utanMarkorer(a.godkand ? (a.godkand.rendered?.html ?? '') : a.html);
    const titel = `Analys: ${a.namn}`;
    lagg({
      id: `analysdatabank:${a.bolag}`,
      typ: 'analysdatabank',
      typNamn: a.godkand ? 'Godkänd analys' : egen ? 'Min analys (version)' : 'Analysutkast',
      grupp: egen || a.godkand ? 'analyser' : 'claude',
      kalla: egen || a.godkand ? 'egen' : 'claude',
      datum: a.godkand ? a.godkand.data.datum : a.aktuell.datum,
      tid: a.godkand ? a.godkand.data.skriven : a.aktuell.skriven,
      bolag: [a.bolag],
      titel,
      href: a.href,
      utdrag: kort(a.utkast.data.tes),
      tagg: a.godkand ? 'Godkänd' : 'Under arbete',
      delar: avsnitt(html).map((x) => ({ rubrik: x.rubrik ? `${titel} – ${x.rubrik}` : titel, href: a.href, text: x.text })),
    });
  }

  // AI-analyserna: analyser som Claude gjort när jag bett om det i chatten – Claudes ord, aldrig mina analyser.
  for (const a of await aiAnalyser()) {
    const href = url.aiAnalys(a.id);
    const delar: Del[] = [
      {
        rubrik: `AI-analys: ${a.data.namn} – sammanfattning`,
        href,
        text: rader(a.data.sammanfattning, rad('Frågan', a.data.fraga), rad('Kurs', a.data.kurs), rad('Motiverat värde', a.data.varde), rad('Scenarier', a.data.scenarier)),
      },
      ...avsnitt(a.rendered?.html ?? '').map((x) => ({ rubrik: x.rubrik ? `AI-analys: ${a.data.namn} – ${x.rubrik}` : `AI-analys: ${a.data.namn}`, href: x.id ? `${href}#${x.id}` : href, text: x.text })),
    ];
    lagg({
      id: `ai-analys:${a.id}`,
      typ: 'ai-analys',
      typNamn: 'AI-analys',
      grupp: 'claude',
      kalla: 'claude',
      datum: a.data.datum,
      tid: a.data.datum,
      bolag: [a.data.bolag],
      titel: `AI-analys: ${a.data.titel}`,
      href,
      utdrag: kort(a.data.sammanfattning),
      tagg: a.data.av,
      delar,
    });
  }

  // Sparringen: Claudes svar på mina frågor, teser och åsikter.
  for (const s of await allaSvar()) {
    lagg({
      id: `sparring:${s.id}`,
      typ: 'sparring',
      typNamn: `Sparring – ${SP_SLAG[s.slag].toLowerCase()}`,
      grupp: 'claude',
      kalla: 'claude',
      datum: s.datum,
      tid: s.datum,
      bolag: s.bolag,
      titel: s.rubrik,
      href: svarUrl(s),
      utdrag: kort(s.text),
      tagg: SP_STATUS[s.status],
      delar: [{ rubrik: `Sparring: ${s.rubrik}`, href: svarUrl(s), text: s.text }],
    });
  }

  // Rapportsäsongen: avsnitten, och bilagans analys per innehav (rubrikens id är bolagets id).
  const kandidatIds = new Set(kandidater.map((k) => k.id));
  for (const s of await synteser()) {
    const href = rsUrl(s);
    const domar = new Map<string, string>();
    for (const [dom, ids] of Object.entries(s.data.innehav)) for (const id of ids as string[]) domar.set(id, dom);
    const delar = avsnitt(rsHtml(s)).map((x) => ({
      rubrik: x.rubrik ? `Rapportsäsongen ${s.data.period} – ${x.rubrik}` : `Rapportsäsongen ${s.data.period}`,
      href: x.id ? `${href}#${x.id}` : href,
      text: x.text,
      bolag: x.id && kandidatIds.has(x.id) ? [x.id] : undefined,
    }));
    lagg({
      id: `rapportsasong:${s.id}`,
      typ: 'rapportsasong',
      typNamn: 'Rapportsäsongen',
      grupp: 'claude',
      kalla: 'claude',
      datum: s.data.datum,
      tid: s.data.datum,
      bolag: [...domar.keys()],
      titel: s.data.rubrik,
      href,
      utdrag: kort(s.data.ingress ?? ''),
      delar,
    });
    // En rad i tidslinjen per innehav, med domen mot tesen och länken till bilagan.
    for (const [id, dom] of domar) {
      const egen = delar.find((x) => x.bolag?.[0] === id);
      ut.push({
        id: `rapportsasong:${s.id}:${id}`,
        typ: 'rapportsasong',
        typNamn: 'Rapportsäsongen',
        grupp: 'claude',
        kalla: 'claude',
        datum: s.data.datum,
        tid: s.data.datum,
        bolag: [id],
        titel: `Rapportsäsongen ${s.data.period}`,
        href: rsUrl(s, id),
        utdrag: kort(egen?.text ?? ''),
        tagg: RS_DOM[dom as keyof typeof RS_DOM],
        delar: [],
      });
    }
  }
  // Huvudposten för syntesen visas inte i tidslinjen – raderna per innehav gör det.
  for (const p of ut) if (p.typ === 'rapportsasong' && !p.id.split(':')[2]) p.tidslinje = false;

  // Agenternas signaler.
  for (const s of await getCollection('signaler')) {
    const href = `/bevakning/#${s.id}`;
    lagg({
      id: `signal:${s.id}`,
      typ: 'signal',
      typNamn: 'Signal',
      grupp: 'signaler',
      kalla: 'agent',
      datum: s.data.datum,
      tid: s.data.datum,
      bolag: [s.data.bolag],
      titel: s.data.rubrik,
      href,
      utdrag: kort(s.data.text ?? ''),
      tagg: s.data.niva === 'agera' ? 'Agera' : s.data.niva === 'bevaka' ? 'Bevaka' : undefined,
      delar: [{ rubrik: `Signal (${s.data.agent}): ${s.data.rubrik}`, href, text: rader(s.data.rubrik, s.data.text ?? '') }],
    });
  }

  // Breven: veckobrev och månadsbrev avsnitt för avsnitt; dagsbriefen bara ingressen, flaggorna och fem saker –
  // hela texten finns i ordsökningen. Bolaget gissas ur avsnittets rubrik.
  const brevDelar = (b: CollectionEntry<'vecka'> | CollectionEntry<'manad'>, href: string, namn: string): Del[] =>
    avsnitt(b.rendered?.html ?? '').map((x) => {
      const g = gissaBolag([x.rubrik], kandidater);
      return { rubrik: x.rubrik ? `${namn} – ${x.rubrik}` : namn, href: x.id ? `${href}#${x.id}` : href, text: x.text, bolag: g ? [g] : undefined };
    });
  for (const v of d.veckor) {
    const href = url.vecka(v.id);
    const namn = `Veckobrev ${v.data.vecka ?? v.id}`;
    lagg({ id: `vecka:${v.id}`, typ: 'brev', typNamn: 'Veckobrev', grupp: 'claude', kalla: 'claude', datum: v.data.datum ?? new Date(0), tid: v.data.datum ?? new Date(0), bolag: v.data.bolag ?? [], titel: namn, href, utdrag: kort(v.data.ingress ?? ''), delar: brevDelar(v, href, namn), tidslinje: false });
  }
  for (const m of d.manader) {
    const href = url.manad(m.id);
    const namn = `Månadsbrev ${m.data.manad ?? m.id}`;
    lagg({ id: `manad:${m.id}`, typ: 'brev', typNamn: 'Månadsbrev', grupp: 'claude', kalla: 'claude', datum: m.data.datum ?? new Date(0), tid: m.data.datum ?? new Date(0), bolag: m.data.bolag ?? [], titel: namn, href, utdrag: kort(m.data.ingress ?? ''), delar: brevDelar(m, href, namn), tidslinje: false });
  }
  for (const b of d.dagar) {
    if (!b.data.datum) continue;
    const href = url.dag(b.id);
    const namn = `Morgonbrief ${kortAr(b.data.datum)}${b.data.upplaga === 'kväll' ? ' kväll' : ''}`;
    const delar: Del[] = [];
    const topp = rader(b.data.ingress ?? '', ...(b.data.fem_saker ?? []).map((x) => `• ${x.replace(/\*\*|==|<\/?[gr]>/g, '')}`));
    if (topp) delar.push({ rubrik: namn, href, text: topp });
    for (const f of b.data.flaggor ?? []) delar.push({ rubrik: `${namn} – flagga`, href, text: f.text, bolag: f.bolag });
    lagg({ id: `dag:${b.id}`, typ: 'brief', typNamn: 'Morgonbrief', grupp: 'claude', kalla: 'claude', datum: b.data.datum, tid: b.data.datum, bolag: [], titel: namn, href, utdrag: kort(b.data.ingress ?? ''), delar, tidslinje: false });
  }
  // Omnämnandena i dagsbrieferna, per innehav (samma som fliken Briefer).
  for (const [id, lista] of await omnamnanden()) {
    for (const o of lista) {
      const datum = o.brief.data.datum!;
      ut.push({
        id: `omn:${o.brief.id}:${id}`,
        typ: 'brief',
        typNamn: 'Morgonbrief',
        grupp: 'claude',
        kalla: 'claude',
        datum,
        tid: datum,
        bolag: [id],
        titel: `Morgonbrief ${kortAr(datum)}${o.brief.data.upplaga === 'kväll' ? ' kväll' : ''}`,
        href: url.dag(o.brief.id),
        utdrag: o.utdrag,
        tagg: o.flagga === 'atgard' ? 'Åtgärd' : o.flagga === 'bevaka' ? 'Bevaka' : o.flagga === 'ljuspunkt' ? 'Ljuspunkt' : undefined,
        delar: [],
      });
    }
  }

  // Läget i mitt huvud: med i sökindexet, inte i tidslinjen (det står överst på bolagssidan).
  for (const l of await getCollection('bolagslage')) {
    const href = `${url.bolag(l.data.bolag)}#lage`;
    lagg({ id: `lage:${l.id}`, typ: 'lage', typNamn: 'Läget', grupp: 'claude', kalla: 'claude', datum: l.data.datum, tid: l.data.datum, bolag: [l.data.bolag], titel: 'Läget i mitt huvud', href, utdrag: '', delar: [{ rubrik: `Läget i mitt huvud: ${l.data.bolag}`, href, text: html2text(l.rendered?.html ?? '') }], tidslinje: false });
  }

  ut.sort((a, b) => b.datum.getTime() - a.datum.getTime() || b.tid.getTime() - a.tid.getTime() || a.id.localeCompare(b.id));
  cache = ut;
  return ut;
}

/** Bolagets poster i tidslinjen, nyast först. */
export async function tidslinjeFor(bolagId: string): Promise<Post[]> {
  return (await korpus()).filter((p) => p.tidslinje !== false && p.bolag.includes(bolagId));
}

/** Bolagets egna poster (inte läget) som skrivits efter en tidpunkt – det nya sedan läget skrevs. */
export async function nyttSedan(bolagId: string, tid: Date): Promise<Post[]> {
  return (await korpus()).filter((p) => p.typ !== 'lage' && p.bolag.includes(bolagId) && p.tid > tid && !p.id.startsWith('omn:'));
}

// ---------------------------------------------------------------- Sökindexet

/** Embedding-modellen och hur bitarna formas. Ändras något här indexeras allt om (bitarnas id byts). */
export const SOK_MODELL = '@cf/qwen/qwen3-embedding-0.6b';
export const SOK_VERSION = '1';
/** Högst så här många tecken text per bit (modellen tar ~4 000 token – en bit håller sig väl under). */
export const SOK_BIT = 1800;

export type Bit = {
  id: string;
  /** Texten som embeddas: rubrik, bolag och källa först, sedan texten. */
  in: string;
  m: { url: string; titel: string; rubrik: string; datum: string; bolag: string; bolag_alla: string; typ: string; kalla: Kalla; text: string };
};

/** Texten i bitar på högst max tecken, helst vid styckebrytningar, annars vid meningar. */
export function hugg(text: string, max = SOK_BIT): string[] {
  const stycken = text.split(/\n+/).map((s) => s.trim()).filter(Boolean);
  const ut: string[] = [];
  let nu = '';
  const tryck = () => {
    if (nu.trim()) ut.push(nu.trim());
    nu = '';
  };
  for (const s of stycken) {
    const delar = s.length > max ? s.match(new RegExp(`[^.!?]{1,${max}}(?:[.!?]+\\s*|$)`, 'g')) ?? [s.slice(0, max)] : [s];
    for (const d of delar) {
      if (nu.length + d.length + 1 > max) tryck();
      nu += (nu ? '\n' : '') + d;
    }
  }
  tryck();
  return ut;
}

let bitCache: Bit[] | null = null;

/** Alla bitar i sökindexet. Bitens id är en kontrollsumma av allt som embeddas och sparas – en ändrad text får ett nytt
 *  id, och Workern tar bort det gamla. */
export async function bitar(): Promise<Bit[]> {
  if (bitCache) return bitCache;
  const namn = new Map((await bolagskandidater()).map((k: Kandidat) => [k.id, k.namn]));
  const sedda = new Set<string>();
  const ut: Bit[] = [];
  for (const p of await korpus()) {
    for (const d of p.delar) {
      const kalla = d.kalla ?? p.kalla;
      const bolag = d.bolag ?? p.bolag;
      const bolagNamn = bolag.map((b) => namn.get(b) ?? b).join(', ');
      const datum = p.datum.getTime() > 0 ? p.datum.toISOString().slice(0, 10) : '';
      for (const text of hugg(d.text)) {
        if (text.length < 20) continue;
        const huvud = [d.rubrik, bolagNamn && `Bolag: ${bolagNamn}`, `${p.typNamn}${datum ? `, ${datum}` : ''} – ${KALLA_NAMN[kalla].toLowerCase()}`].filter(Boolean).join('\n');
        const inText = `${huvud}\n\n${text}`;
        const id = createHash('sha256').update(`${SOK_VERSION}|${SOK_MODELL}|${d.href}|${inText}|${p.titel}|${kalla}|${bolag.join(',')}`).digest('hex').slice(0, 32);
        if (sedda.has(id)) continue;
        sedda.add(id);
        ut.push({
          id,
          in: inText,
          m: { url: d.href, titel: p.titel, rubrik: d.rubrik, datum, bolag: bolag[0] ?? '', bolag_alla: bolag.join(','), typ: p.typ, kalla, text: text.slice(0, 2400) },
        });
      }
    }
  }
  bitCache = ut;
  return ut;
}
