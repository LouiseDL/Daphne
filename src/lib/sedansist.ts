// Sedan sist – en sida som kort sammanfattar det jag gjort, bolag för bolag, de senaste 7, 14 eller 30 dagarna (sedan
// 6 december 2026, från Erics sajt, där han ville ha "en sida som kortfattat sammanfattar allting, inklusive mina
// kommentarer"). Allt räknas vid bygget ur det som redan finns på sajten – ingen ny inmatning.
//
// Det som räknas: analyslistan (mina steg med mina ord, tesen och frågan), analyserna (förstudier, djupdykningar,
// Analysdatabanken, egna analyser, AI-analyser och one-pagers), rapporterna jag bockat av som lästa, markeringarna och
// kommentarerna till dem, målkurserna och bedömningarna, affärerna i alla fonderna, bolagsmötena och mina nej till
// idéer. Per bolag därtill läget (bolagslage/) och det jag gillar och inte gillar.
//
// Eric har samma sida också i en delad vy för sin medförvaltare; det som bara behövs för den är tomt i mallen
// (src/lib/sedansist-lens.ts), och koden för den står kvar men används inte (vy är alltid 'eric', min egen sida).
import { getCollection } from 'astro:content';
import { delas, delning, arPrivat, rensaText, rensaHtml, lasrumUrl, fondensBolag, lasrumAnalyser, LR_TYP, lasrumRapporter, lasrumMoten, LENS_SIMULERING, lensBolagUrl, lensPunkter, medforvaltarensInlagg, avMedforvaltaren, type LrRad, type LrTyp } from './sedansist-lens';
import { data, idag, dagStart, plusDagar, iso, kort, kortAr, manadsnamn, rentText, stockholmIso, saknarMotivering, url, PRIORITET, type DagbokPost } from './data';
import { analyslista, arSajtens, arHoltScreen, listId, HOLT_SCREEN, visatNamn, type ListPost } from './analyslista';
import { markeringar, markeringHref, type Farg, type Markering } from './markeringar';
import { allaMalkurser } from './oversyn';
import { bevakningslista } from './bevakningslista';
import { lista as idelista, SKAL as IDE_SKAL, bolagUrl as ideUrl } from './idefacit';
import { facitId, kod } from './ideer';
import { anteckningar } from './anteckningar';
import { anteckningHtml, utanRubrikrad } from './anteckningmd';
import { gillarFor } from './gillar';
import { rapportsidor, rapportUrl, type RapportSida } from './rapportlasning';
import { moten, moteUrl } from './moten';
import { bolagsidor } from './bolagsbild';
import { forstudier, SLUTSATS as FS_SLUTSATS, SLUTSATS_TAGG as FS_TAGG } from './forstudie';
import { djupdykningar, SLUTSATS as DJ_SLUTSATS, SLUTSATS_TAGG as DJ_TAGG } from './djupdykning';
import { analyser as databanken, STATUS as DB_STATUS, STATUS_TAGG as DB_TAGG } from './analysdatabank';
import { aiAnalyser } from './aianalyser';
import { senasteVersion } from './analysversioner';
import { onepagers } from './onepager';

/** Perioderna sidan går att visa – den första är förvald (veckan sedan förra veckomötet). */
export const PERIODER = [7, 14, 30] as const;
const DAGAR = PERIODER[PERIODER.length - 1];
/** Vyn: medförvaltarens i LENS eller min egen. */
export type SsVy = 'eric' | 'dgglobal';
/** Hos mig: markeringar och möten utan bolag (briefer, månadsbrev, analytikermöten) samlas här, sist. */
export const UTAN_BOLAG = '-';

export type SsSlag = 'lista' | 'analys' | 'rapport' | 'markering' | 'riktkurs' | 'bedomning' | 'affar' | 'mote' | 'ide';
export const SLAG_NAMN: Record<SsSlag, string> = {
  lista: 'Analyslistan',
  analys: 'Analyser',
  rapport: 'Lästa rapporter',
  markering: 'Markeringar',
  riktkurs: 'Riktkurser',
  bedomning: 'Bedömningar',
  affar: 'Affärer',
  mote: 'Möten',
  ide: 'Idéer – nej',
};
export type SsMarkering = {
  farg: Farg;
  citat: string;
  kommentar: string | null;
  avgorande: boolean;
  /** Markeringen på sin sida – bara hos mig (ankarna finns inte i LENS). */
  href: string | null;
};
export type SsHandelse = {
  slag: SsSlag;
  /** Tidpunkten – för ordningen – och dagen i Stockholm (ÅÅÅÅ-MM-DD), som perioden räknas på. */
  nar: Date;
  dag: string;
  bolag: string;
  /** Vad för slags steg, analys eller portfölj – för raderna I korthet (ny, djup, vidare, avfardad, investerad;
   *  förstudie, djupdykning …; portföljens namn för en affär). */
  del: string | null;
  /** Sajtens ord för vad som hände. */
  rubrik: string;
  href: string | null;
  tagg: string | null;
  /** Mina ord, ordagrant – null när jag inte skrev något eller när de inte delas. */
  ord: string | null;
  /** Tesen, frågan, lutningen och väcks om – mina ord. */
  falt: { namn: string; text: string }[];
  /** Sajtens eller Claudes text (förstudiens sammanfattning) – i LENS rensad. */
  text: string | null;
  markeringar: SsMarkering[];
  antal: { gron: number; rod: number; gul: number } | null;
};
/** Ett innehav: portföljen, namnet som visas ("Fonden", "PA", "PA-Mini") och vikten. */
export type SsInnehav = { portfolj: string; namn: string; vikt: number | null };
type BolagHuvud = {
  id: string;
  namn: string;
  fond: boolean;
  /** Innehaven nu – i LENS bara fonden, hos mig alla portföljer. */
  innehav: SsInnehav[];
  /** Delas med medförvaltaren (märkt DGGLOBAL) – i LENS alltid. */
  delas: boolean;
  /** Var bolaget står på analyslistan nu ("Djupanalys", "På listan · 1 Nu") – null utanför listan. */
  steg: string | null;
  href: string | null;
};
export type SsBolag = BolagHuvud & { handelser: SsHandelse[] };
export type SsLage = BolagHuvud & {
  datum: Date;
  punkter: { namn: string; html: string }[];
  uppsida: string | null;
  risk: string | null;
  gron: number;
  rod: number;
  /** Fondens senaste affär i bolaget, ur Loggen (i LENS, där raden Senaste beslut inte står med). */
  beslut: string | null;
};
export type SsSimulering = { id: string; titel: string; andrad: Date; html: string };
/** Det som hålls undan från sidan i LENS – bara förhandsvisningen på min egen sajt visar listan. */
export type SsUndan = { vad: string; bolag: string; skal: string; text: string };
export type SedanSist = {
  vy: SsVy;
  idag: Date;
  /** Första dagen (ÅÅÅÅ-MM-DD) som räknas för varje period. */
  fran: Record<number, string>;
  bolag: SsBolag[];
  lage: SsLage[];
  simulering: SsSimulering[];
  undan: SsUndan[];
};

const aldstForst = (a: DagbokPost, b: DagbokPost) =>
  a.data.datum.getTime() - b.data.datum.getTime() || a.data.skriven.getTime() - b.data.skriven.getTime() || a.id.localeCompare(b.id);
const kortText = (t: string, max: number) => {
  const s = t.replace(/\s+/g, ' ').trim();
  return s.length > max ? `${s.slice(0, max - 2).replace(/\s+\S*$/, '')} …` : s;
};
const tal = (x: number) => x.toLocaleString('sv-SE', { maximumFractionDigits: x < 100 ? 2 : x < 1000 ? 1 : 0 });

/** Analysens slag i löpande text – sidan i LENS talar om Eric i tredje person, så Min analys heter Erics analys där. */
const ANALYS_ORD: Record<LrTyp, string> = { forstudie: 'förstudie', djupdykning: 'djupdykning', databank: 'analys', egen: 'egen analys', ai: 'AI-analys', onepager: 'one-pager' };

const PRIVAT_TAGG = /#privat/i;
/** Ord om att äga och handla. I ett bolag jag också äger eller ägt privat (i dag bara ett av fondens innehav) går det
 *  inte att veta om orden gäller fonden eller mitt eget konto – "Äger redan detta idag" – så i LENS står mina ord inte
 *  med när de nämner det, och lägets meningar om det rensas. Hellre en rad för mycket bort. */
const AGA: RegExp[] = [
  /(?<![\p{L}\p{N}])(?:äga|äger|ägde|ägt|köpa|köpte|köper|köpt|sälja|sålde|säljer|sålt|innehav\p{L}*|position\p{L}*|posten)(?![\p{L}\p{N}])/iu,
  /(?<![\p{L}\p{N}])(?:öka|ökar|ökade|ökat|minska|minskar|minskade|minskat)\s+(?:i|posten|innehavet|vikten)(?![\p{L}\p{N}])/iu,
];

/** Alla analyser hos mig, med länkarna till mina sidor och texten som den står (Analyser → Alla, och one-pagerna). */
async function minaAnalyser(): Promise<LrRad[]> {
  const d = await data();
  const rader: LrRad[] = [];
  for (const n of await forstudier())
    rader.push({ typ: 'forstudie', datum: n.data.datum, datumText: kortAr(n.data.datum), bolag: n.data.bolag, namn: n.data.namn, titel: n.data.namn, href: `/forstudie/${n.id}/`, tagg: FS_SLUTSATS[n.data.slutsats] ?? null, taggKlass: FS_TAGG[n.data.slutsats] ?? '', text: n.data.sammanfattning ?? '' });
  for (const n of await djupdykningar())
    rader.push({ typ: 'djupdykning', datum: n.data.datum, datumText: kortAr(n.data.datum), bolag: n.data.bolag, namn: n.data.namn, titel: n.data.namn, href: `/djupdykning/${n.id}/`, tagg: DJ_SLUTSATS[n.data.slutsats] ?? null, taggKlass: DJ_TAGG[n.data.slutsats] ?? '', text: n.data.sammanfattning ?? '' });
  // Analysdatabanken: den senaste omgången per bolag, med läget (Claudes utkast, under arbete, granskad, godkänd …).
  for (const a of await databanken())
    rader.push({ typ: 'databank', datum: a.aktuell.datum, datumText: kortAr(a.aktuell.datum), bolag: a.bolag, namn: a.namn, titel: a.namn, href: a.href, tagg: DB_STATUS[a.status] ?? null, taggKlass: DB_TAGG[a.status] ?? '', text: '' });
  for (const a of d.analyser) {
    const v = await senasteVersion(a.id);
    const datum = v?.datum ?? (a.data.datum ? new Date(a.data.datum) : null);
    if (!datum) continue;
    rader.push({ typ: 'egen', datum, datumText: kortAr(datum), bolag: a.data.bolag_id ?? null, namn: a.data.bolag, titel: a.data.titel, href: url.analys(a.id), tagg: v ? 'omskriven' : null, taggKlass: '', text: '' });
  }
  for (const a of await aiAnalyser())
    rader.push({ typ: 'ai', datum: a.data.datum, datumText: kortAr(a.data.datum), bolag: a.data.bolag ?? null, namn: (a.data as { namn?: string }).namn ?? a.data.titel, titel: a.data.titel, href: url.aiAnalys(a.id), tagg: null, taggKlass: '', text: (a.data as { sammanfattning?: string }).sammanfattning ?? '' });
  for (const [id, versioner] of await onepagers()) {
    const v = versioner.at(-1);
    if (!v) continue;
    const datum = new Date(`${v.dag}T12:00:00Z`);
    rader.push({ typ: 'onepager', datum, datumText: kortAr(datum), bolag: id, namn: v.meta.namn || id, titel: `${v.meta.namn || id} – one-pager v${v.nr}`, href: `/onepager/${id}/`, tagg: null, taggKlass: '', text: '' });
  }
  return rader;
}

/** Sidan en markering står på, som den heter i en rad ("Markerade i förstudien") – hos mig, för alla sidor. */
function sidNamn(sida: string, titel: string, rapporter: Map<string, RapportSida>): string {
  const t = titel.replace(/^[^:]{1,20}:\s*/, '');
  const m = /^\/([a-z-]+)\/(?:bolag\/)?([^/]*)\/?$/.exec(sida);
  const slag = m?.[1] ?? '';
  const id = m?.[2] ?? '';
  if (slag === 'forstudie') return 'förstudien';
  if (slag === 'djupdykning') return 'djupdykningen';
  if (slag === 'ai-analyser') return 'AI-analysen';
  if (slag === 'analysdatabank') return 'min analys i Analysdatabanken';
  if (slag === 'sparring') return 'sparringen';
  if (slag === 'ideer') return 'idén';
  if (slag === 'analyser') return `analysen ${t}`;
  if (slag === 'moten') return `mötet ${t}`;
  if (slag === 'lasvart') return `Läsvärt: ${t}`;
  if (slag === 'anteckningar') return `anteckningen ”${titel}”`;
  if (slag === 'rapportlasning') return `rapporten ${rapporter.get(id)?.titel ?? t}`;
  if (slag === 'dag') {
    const dag = /^(\d{4}-\d{2}-\d{2})/.exec(id)?.[1];
    return dag ? `briefen ${kort(new Date(`${dag}T00:00:00Z`))}${/dgglobal/.test(id) ? ' (DGGLOBAL)' : ''}` : titel;
  }
  if (slag === 'manad') {
    const ym = /^(\d{4}-\d{2})/.exec(id)?.[1];
    return ym ? `månadsbrevet ${manadsnamn(ym).toLowerCase()}` : titel;
  }
  return titel;
}

const cache = new Map<SsVy, SedanSist>();
export async function sedanSist(vy: SsVy = 'eric'): Promise<SedanSist> {
  const sparad = cache.get(vy);
  if (sparad) return sparad;
  const dg = vy === 'dgglobal';
  const d = await data();
  const nu = idag();
  const dag0 = dagStart(nu);
  const fran = Object.fromEntries(PERIODER.map((n) => [n, iso(plusDagar(dag0, -(n - 1)))])) as Record<number, string>;
  const forst = fran[DAGAR];
  const inom = (dag: string) => dag >= forst && dag <= iso(dag0);

  // Namnen: analyslistan, bevakningslistan och innehaven (innehavets namn gäller när bolaget finns på flera ställen).
  const lista = await analyslista();
  const namn = new Map<string, string>();
  for (const x of lista) namn.set(x.id, visatNamn(x.namn));
  for (const b of (await bevakningslista()).alla) namn.set(b.id, b.namn);
  for (const i of d.innehav) namn.set(i.data.bolag_id, i.data.bolag);
  namn.set(UTAN_BOLAG, 'Utan bolag');

  // Det privata: bolagen märkta PA (namnen – en rad som nämner ett av dem står inte med i LENS) och mina privata innehav.
  const privata = new Set(d.innehav.filter((i) => i.data.portfolj === 'pa' || i.data.portfolj === 'pa-mini').map((i) => i.data.bolag_id));
  const paNamn: RegExp[] = [];
  if (dg)
    for (const [id, n] of namn) {
      if ((await delning(id)).delas !== 'pa') continue;
      const k = n.replace(/\s+(?:[AB]|Group|Holding|Holdings|AB|plc|PLC|Inc\.?|SA|NV|AG|ASA|Oyj)$/g, '').trim();
      if (k.length < 4) continue;
      // Ett namn på ett ord kan också vara ett vanligt ord (Resurs, Investor): det räknas bara med stor bokstav.
      paNamn.push(new RegExp(`(^|[^\\p{L}\\p{N}])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, /\s/.test(k) ? 'iu' : 'u'));
    }
  // Fler namn (efter mönstren ovan, som de har varit): teserna och idéerna, och ett riktigt namn i stället för ett
  // namn som bara är id:t (ett bolag inlagt på analyslistan som "hill-smith-plc").
  const satt = (id: string, n: string | null | undefined) => {
    if (n && (!namn.has(id) || namn.get(id) === id)) namn.set(id, n);
  };
  for (const t of d.teser) satt(t.data.innehav_id ?? t.id, t.data.bolag);
  for (const x of (await idelista()).alla) satt(x.id, x.i.namn);
  // Punkterna i teser som inte delas i LENS: en text som nämner en sådan (HOFI-1) tas inte med där – sajten skriver
  // annars ut punktens namn och tröskel där ID:t står (src/middleware.ts).
  const ejDelade = dg ? (await lensPunkter()).ejDelade : [];
  /** Sajtens och Claudes texter: i LENS rensade som i resten av LENS och utan meningar om en punkt som inte delas. */
  const ren = (t: string | null | undefined) => (dg ? rensaText(t ?? '', ejDelade) : (t ?? '').trim());
  const undan: SsUndan[] = [];
  const namnAv = (id: string) => namn.get(id) ?? id;
  /** Varför mina ord inte kan stå med i LENS – null när de kan (och alltid hos mig). */
  const hinder = (t: string, bolag: string | null, forstaPerson = true): string | null =>
    !dg
      ? null
      : PRIVAT_TAGG.test(t)
        ? 'märkt #privat'
        : arPrivat(t)
          ? 'nämner något privat (PA, dagboken …)'
          : paNamn.some((r) => r.test(t))
            ? 'nämner ett bolag märkt PA'
            : ejDelade.some((r) => r.test(t))
              ? 'nämner en punkt i en tes som inte delas'
              : forstaPerson && bolag && privata.has(bolag) && AGA.some((r) => r.test(t))
                ? 'om att äga eller handla i ett bolag jag också äger privat'
                : null;
  /** Mina ord som jag skrev dem – eller inte alls. */
  const mittOrd = (text: string | null | undefined, vad: string, bolag: string): string | null => {
    const t = (text ?? '').trim();
    if (!t) return null;
    const h = hinder(t, bolag);
    if (h) {
      undan.push({ vad, bolag: namnAv(bolag), skal: h, text: kortText(t, 300) });
      return null;
    }
    return t;
  };
  /** Delas bolaget med medförvaltaren? Hos mig visas alla bolag, men frågan avgör märket Inte i LENS. */
  const delat = async (id: string) => id !== UTAN_BOLAG && (await delas(id));

  const handelser: SsHandelse[] = [];
  /** Lägger händelsen på sidan – i LENS efter en sista prövning av allt som ska visas. */
  const lagg = (h: Omit<SsHandelse, 'del' | 'tagg' | 'ord' | 'falt' | 'text' | 'markeringar' | 'antal'> & Partial<SsHandelse>) => {
    const full: SsHandelse = { del: null, tagg: null, ord: null, falt: [], text: null, markeringar: [], antal: null, ...h };
    if (dg) {
      const allt = [full.rubrik, full.tagg, full.ord, full.text, ...full.falt.flatMap((f) => [f.namn, f.text]), ...full.markeringar.flatMap((m) => [m.citat, m.kommentar])]
        .filter(Boolean)
        .join(' \n ');
      if (arPrivat(allt) || ejDelade.some((r) => r.test(allt))) {
        undan.push({ vad: SLAG_NAMN[full.slag], bolag: namnAv(full.bolag), skal: 'raden nämner något privat', text: kortText(allt, 300) });
        return;
      }
    }
    handelser.push(full);
  };

  // ---------- Analyslistan: mina steg, med mina ord ----------
  const listUrl = (id: string) => `${dg ? lasrumUrl.analyslista : '/analyslista/'}#rad-${id}`;
  const innehavIds = new Set(d.innehav.map((i) => i.data.bolag_id));
  const idFor = (b: string) => (innehavIds.has(b) ? b : listId(b));
  const forraSteg = new Map<string, string>();
  const forraPrio = new Map<string, number>();
  for (const p of [...d.dagbok, ...(await medforvaltarensInlagg())].filter((p) => p.data.typ === 'pipeline' && p.data.bolag[0]).sort(aldstForst)) {
    const id = idFor(p.data.bolag[0]);
    const forra = forraSteg.get(id);
    const prioFore = forraPrio.get(id);
    if (p.data.prioritet != null) forraPrio.set(id, p.data.prioritet);
    if (p.data.flytt) {
      if (forra === 'raderad' && p.data.steg === 'lista') forraSteg.set(id, 'lista');
      continue;
    }
    if (p.data.steg) forraSteg.set(id, p.data.steg);
    // Bara mina steg – inte medförvaltarens, inte raderingarna och inte Ångra. Investerat bara hos mig (köpet kan vara
    // privat).
    if (avMedforvaltaren(p) || p.data.steg === 'raderad' || (dg && p.data.steg === 'investerad') || (p.data.snabb && p.data.steg === 'lista')) continue;
    const dag = stockholmIso(p.data.skriven);
    if (!inom(dag) || (dg && !(await delas(id)))) continue;
    const s = p.data.steg;
    const prio = p.data.prioritet != null ? ` · ${p.data.prioritet} ${PRIORITET[p.data.prioritet]}` : '';
    const rubrik =
      s === 'lista'
        ? !forra || forra === 'raderad'
          ? `Ny på analyslistan${prio}`
          : forra === 'lista'
            ? p.data.prioritet != null && p.data.prioritet !== prioFore
              ? `Ny prioritet på listan${prio}`
              : 'Skrev om bolaget på listan'
            : `Tillbaka på analyslistan${prio}`
        : s === 'djup'
          ? forra === 'djup'
            ? p.data.dom === 'fortsatt'
              ? 'Fortsätter djupanalysen – ny fråga'
              : 'Skrev i djupanalysen'
            : 'Tog bolaget till Djupanalys'
          : s === 'analys'
            ? 'Går vidare – skriver analysen'
            : s === 'avfardad'
              ? 'Avfärdade bolaget'
              : s === 'investerad'
                ? 'Märkte bolaget Investerat'
                : 'Skrev om bolaget';
    const holt = !arSajtens(p) && arHoltScreen(p);
    const falt = (
      [
        ['Tes', p.data.tes],
        ['Frågan', p.data.fraga],
        ['Lutar åt', p.data.lutning],
        ['Väcks om', p.data.vaknar],
      ] as [string, string | undefined][]
    )
      .map(([k, v]) => ({ namn: k, text: mittOrd(v, `Analyslistan – ${k.toLowerCase()}`, id) ?? '' }))
      .filter((f) => f.text);
    lagg({
      slag: 'lista',
      nar: p.data.skriven,
      dag,
      bolag: id,
      del:
        s === 'lista'
          ? !forra || forra === 'raderad'
            ? 'ny'
            : 'ovrigt'
          : s === 'djup'
            ? forra === 'djup'
              ? 'ovrigt'
              : 'djup'
            : s === 'analys'
              ? 'vidare'
              : s === 'avfardad'
                ? 'avfardad'
                : s === 'investerad'
                  ? 'investerad'
                  : 'ovrigt',
      rubrik,
      href: listUrl(id),
      tagg: holt ? HOLT_SCREEN : null,
      ord: arSajtens(p) || holt ? null : mittOrd(rentText(p.rendered?.html ?? ''), 'Analyslistan – mina ord', id),
      falt,
    });
  }

  // ---------- Analyserna ----------
  const analyser = dg ? await lasrumAnalyser() : await minaAnalyser();
  for (const r of analyser) {
    const dag = iso(r.datum);
    if (!r.bolag || !inom(dag)) continue;
    satt(r.bolag, r.namn);
    const text = ren(r.text);
    lagg({
      slag: 'analys',
      nar: r.datum,
      dag,
      bolag: r.bolag,
      del: ANALYS_ORD[r.typ],
      rubrik:
        r.typ === 'databank'
          ? dg
            ? 'Erics analys – godkänd'
            : 'Min analys i Analysdatabanken'
          : r.typ === 'onepager'
            ? r.titel.replace(/^.*–\s*/, '').replace(/^o/, 'O')
            : r.typ === 'egen' || r.typ === 'ai'
              ? `${LR_TYP[r.typ].namn}: ${ren(r.titel)}`
              : `Claudes ${ANALYS_ORD[r.typ]}`,
      href: r.href,
      tagg: r.tagg,
      text: text ? kortText(text, 280) : null,
    });
  }

  // ---------- Rapporterna jag läst ----------
  const rapportSidor = new Map((dg ? await lasrumRapporter() : await rapportsidor()).map((s) => [s.id, s]));
  const rapportHref = (id: string) => (dg ? lasrumUrl.rapport(id) : rapportUrl(id));
  const lastBesked = new Map<string, DagbokPost>();
  for (const p of d.dagbok.filter((p) => p.data.typ === 'rapport' && p.data.rapport).sort(aldstForst)) lastBesked.set(p.data.rapport!, p);
  for (const [rid, p] of lastBesked) {
    const s = rapportSidor.get(rid);
    const dag = stockholmIso(p.data.skriven);
    if (p.data.besked !== 'last' || !s || !inom(dag)) continue;
    lagg({ slag: 'rapport', nar: p.data.skriven, dag, bolag: s.bolag[0] ?? UTAN_BOLAG, rubrik: `Läste ${ren(s.titel)}`, href: rapportHref(rid) });
  }

  // ---------- Markeringarna och kommentarerna – i LENS bara på sidor som finns där ----------
  const analysSida = new Map<string, LrRad>(analyser.map((r) => [r.href, r]));
  /** Sidan i LENS för en sida hos mig – null när den inte finns där. */
  const lensSida = (sida: string): { href: string; namn: string; bolag: string | null } | null => {
    const m = /^\/(forstudie|djupdykning|ai-analyser|analyser|rapportlasning)\/([^/]+)\/$/.exec(sida);
    if (!m) return null;
    if (m[1] === 'rapportlasning') {
      const s = rapportSidor.get(m[2]);
      return s ? { href: lasrumUrl.rapport(s.id), namn: `rapporten ${ren(s.titel)}`, bolag: s.bolag[0] ?? null } : null;
    }
    const href = m[1] === 'forstudie' ? lasrumUrl.forstudie(m[2]) : m[1] === 'djupdykning' ? lasrumUrl.djupdykning(m[2]) : m[1] === 'ai-analyser' ? lasrumUrl.ai(m[2]) : lasrumUrl.egen(m[2]);
    const r = analysSida.get(href);
    if (!r) return null;
    const vad = r.typ === 'forstudie' ? 'förstudien' : r.typ === 'djupdykning' ? 'djupdykningen' : r.typ === 'ai' ? `AI-analysen ${ren(r.titel)}` : `analysen ${ren(r.titel)}`;
    return { href, namn: vad, bolag: r.bolag };
  };
  /** Sidan hos mig: alla sidor; bolaget ur rapportsidan eller idéns adress när markeringen inte har något. */
  const minSida = (sida: string, titel: string): { href: string; namn: string; bolag: string | null } => {
    const rapport = /^\/rapportlasning\/([^/]+)\/$/.exec(sida)?.[1];
    const ide = /^\/ideer\/bolag\/([^/]+)\/$/.exec(sida)?.[1];
    return { href: sida, namn: sidNamn(sida, titel, rapportSidor), bolag: rapport ? (rapportSidor.get(rapport)?.bolag[0] ?? null) : (ide ?? null) };
  };
  type Grupp = { bolag: string; mal: { href: string; namn: string }; dag: string; nar: Date; antal: { gron: number; rod: number; gul: number }; visas: SsMarkering[] };
  const grupper = new Map<string, Grupp>();
  for (const s of (await markeringar()).values()) {
    const mal = dg ? lensSida(s.sida) : minSida(s.sida, s.titel);
    if (!mal) continue;
    for (const m of s.markeringar as Markering[]) {
      // Det jag färgat i anteckningarna finns bara hos mig.
      if (dg && m.kalla === 'anteckning') continue;
      const dag = stockholmIso(m.skapad);
      if (!inom(dag)) continue;
      const bolagen = m.bolag.length ? m.bolag : mal.bolag ? [mal.bolag] : dg ? [] : [UTAN_BOLAG];
      if (!bolagen.length || (dg && !(await Promise.all(bolagen.map((b) => delas(b)))).every(Boolean))) continue;
      // Den markerade texten är sidans – finns den inte i LENS (rensad bort) följer markeringen inte med dit.
      if (dg && arPrivat(m.citat)) {
        undan.push({ vad: 'Markering', bolag: namnAv(bolagen[0]), skal: 'den markerade texten nämner något privat', text: kortText(m.citat, 200) });
        continue;
      }
      const kommentar = (m.kommentar ?? '').trim();
      if (kommentar && hinder(kommentar, bolagen.find((b) => privata.has(b)) ?? bolagen[0])) {
        mittOrd(kommentar, 'Kommentar till en markering', bolagen.find((b) => privata.has(b)) ?? bolagen[0]);
        continue;
      }
      for (const b of bolagen) {
        const k = `${b}|${s.sida}|${dag}`;
        let g = grupper.get(k);
        if (!g) grupper.set(k, (g = { bolag: b, mal, dag, nar: new Date(m.skapad), antal: { gron: 0, rod: 0, gul: 0 }, visas: [] }));
        g.antal[m.farg]++;
        if (new Date(m.skapad) > g.nar) g.nar = new Date(m.skapad);
        if (kommentar || m.avgorande)
          g.visas.push({ farg: m.farg, citat: kortText(m.citat, 220), kommentar: kommentar || null, avgorande: Boolean(m.avgorande), href: dg ? null : markeringHref(m) });
      }
    }
  }
  for (const g of grupper.values()) lagg({ slag: 'markering', nar: g.nar, dag: g.dag, bolag: g.bolag, rubrik: `Markerade i ${g.mal.namn}`, href: g.mal.href, antal: g.antal, markeringar: g.visas });

  // ---------- Portföljerna: riktkurser, bedömningar och affärer (i LENS bara fonden) ----------
  const fonden = await fondensBolag();
  const pfNamn = new Map(d.portfoljer.map((p) => [p.id, p.data.namn]));
  const pf = (id: string | undefined) => (id === 'globalfond' && dg ? 'fonden' : (pfNamn.get(id ?? '') ?? id ?? ''));
  const sidor = new Set(dg ? [] : await bolagsidor());
  const bolagHref = (id: string, ankare = ''): string | null => (dg ? (fonden.has(id) ? lensBolagUrl(id) : null) : sidor.has(id) ? `/bolag/${id}/${ankare}` : null);
  const malkurser = await allaMalkurser();
  for (const [i, m] of malkurser.entries()) {
    const dag = iso(m.datum);
    if ((dg && !fonden.has(m.bolag)) || !inom(dag)) continue;
    const forra = malkurser.slice(i + 1).find((x) => x.bolag === m.bolag);
    if (forra && forra.kurs === m.kurs && forra.valuta === m.valuta) continue;
    lagg({
      slag: 'riktkurs',
      nar: m.skriven,
      dag,
      bolag: m.bolag,
      rubrik: `Ny ${dg ? 'riktkurs' : 'målkurs'}: ${tal(m.kurs)} ${m.valuta}${forra ? ` (förut ${tal(forra.kurs)} ${forra.valuta})` : ''}`,
      href: bolagHref(m.bolag, '#oversyn'),
    });
  }
  const bedomningar = d.dagbok.filter((p) => p.data.typ === 'bedomning' && p.data.bolag[0] && (!dg || p.data.portfolj === 'globalfond'));
  for (const [i, p] of bedomningar.entries()) {
    const id = p.data.bolag[0];
    const dag = stockholmIso(p.data.skriven);
    if ((dg && !fonden.has(id)) || !inom(dag)) continue;
    const forra = bedomningar.slice(i + 1).find((x) => x.data.bolag[0] === id && x.data.portfolj === p.data.portfolj);
    const visa = (x: DagbokPost) => `övertygelse ${x.data.overtygelse ?? '–'} · risk/reward ${x.data.risk_reward ?? '–'}`;
    if (forra && visa(forra) === visa(p)) continue;
    lagg({
      slag: 'bedomning',
      nar: p.data.skriven,
      dag,
      bolag: id,
      del: pf(p.data.portfolj),
      rubrik: `Bedömning${dg ? '' : ` i ${pf(p.data.portfolj)}`}: ${visa(p)}${forra ? ` (förut ${forra.data.overtygelse ?? '–'} · ${forra.data.risk_reward ?? '–'})` : ''}`,
      href: bolagHref(id),
    });
  }
  // Affärerna står som i Loggen (i LENS) och Beslutsloggen (hos mig) – också när en post sålts helt.
  for (const b of d.beslut.filter((b) => !dg || b.data.portfolj === 'globalfond')) {
    const dag = iso(b.data.datum);
    if (!inom(dag)) continue;
    satt(b.data.bolag_id, b.data.bolag);
    const motivering = saknarMotivering(b.data.motivering) ? null : b.data.motivering;
    lagg({
      slag: 'affar',
      nar: b.data.datum,
      dag,
      bolag: b.data.bolag_id,
      del: pf(b.data.portfolj),
      rubrik: `${b.data.typ === 'kop' ? 'Köp' : 'Sälj'} i ${pf(b.data.portfolj)}: ${ren(b.data.atgard)}${b.data.storlek ? ` – ${ren(b.data.storlek)}` : ''}`,
      href: dg ? `${lasrumUrl.loggen}#${b.id}` : url.beslut(b.id),
      ord: mittOrd(motivering, 'Affären – motiveringen', b.data.bolag_id),
    });
  }

  // ---------- Bolagsmötena ----------
  for (const m of dg ? await lasrumMoten() : await moten()) {
    const dag = iso(m.data.datum);
    const id = m.data.bolag[0] ?? (dg ? null : UTAN_BOLAG);
    if (!id || !inom(dag) || (dg && !(await delas(id)))) continue;
    lagg({ slag: 'mote', nar: m.data.datum, dag, bolag: id, rubrik: `Möte: ${ren(m.data.titel)}`, href: dg ? `${lasrumUrl.moten}${m.id}/` : moteUrl(m.id) });
  }

  // ---------- Mina nej till idéer ----------
  const ideSidor = new Set((await idelista()).alla.filter((x) => !dg || !x.i.portfolj).map((x) => x.id));
  const ideDom = new Map<string, DagbokPost>();
  for (const p of d.dagbok.filter((p) => p.data.typ === 'ide' && p.data.ide_ticker).sort((a, b) => a.data.skriven.getTime() - b.data.skriven.getTime() || a.id.localeCompare(b.id)))
    ideDom.set(kod(String(p.data.ide_ticker)), p);
  for (const p of ideDom.values()) {
    const id = facitId(String(p.data.ide_ticker));
    const dag = stockholmIso(p.data.skriven);
    if (p.data.ide_dom !== 'nej' || !inom(dag) || (dg && !(await delas(id)))) continue;
    satt(id, p.data.ide_namn ? String(p.data.ide_namn) : null);
    lagg({
      slag: 'ide',
      nar: p.data.skriven,
      dag,
      bolag: id,
      rubrik: `Nej till idén${p.data.ide_skal ? ` – ${IDE_SKAL[p.data.ide_skal].toLowerCase()}` : ''}`,
      href: ideSidor.has(id) ? (dg ? `${lasrumUrl.ideer}${id}/` : ideUrl(id)) : null,
      ord: p.data.utan_ord ? null : mittOrd(p.body, 'Idé – mina ord', id),
    });
  }

  // ---------- Bolagen, det senaste först (Utan bolag sist) ----------
  const listan = new Map<string, ListPost>();
  for (const x of lista) if (!dg || (await delas(x.id))) listan.set(x.id, x);
  const stegAv = (id: string): string | null => {
    const x = listan.get(id);
    if (!x) return null;
    return x.steg === 'djup' ? 'Djupanalys' : x.steg === 'lista' ? `På listan${x.prioritet ? ` · ${x.prioritet} ${PRIORITET[x.prioritet]}` : ''}` : x.steg === 'analys' ? 'Min analys' : x.steg === 'avfardad' ? 'Avfärdat' : null;
  };
  const innehavAv = (id: string): SsInnehav[] =>
    d.innehav
      .filter((i) => i.data.bolag_id === id && !i.data.salt && (!dg || i.data.portfolj === 'globalfond'))
      .map((i) => ({ portfolj: i.data.portfolj, namn: i.data.portfolj === 'globalfond' ? 'Fonden' : pf(i.data.portfolj), vikt: i.data.vikt ?? null }));
  const huvud = async (id: string): Promise<BolagHuvud> => ({
    id,
    namn: namnAv(id),
    fond: fonden.has(id),
    innehav: innehavAv(id),
    delas: dg || (await delat(id)),
    steg: stegAv(id),
    href: id === UTAN_BOLAG ? null : bolagHref(id),
  });
  const per = new Map<string, SsHandelse[]>();
  for (const h of handelser) per.set(h.bolag, [...(per.get(h.bolag) ?? []), h]);
  const bolag: SsBolag[] = [];
  for (const [id, hs] of per) bolag.push({ ...(await huvud(id)), handelser: hs.sort((a, b) => b.dag.localeCompare(a.dag) || b.nar.getTime() - a.nar.getTime()) });
  const synliga = bolag
    .filter((b) => !dg || !arPrivat(b.namn))
    .sort(
      (a, b) =>
        Number(a.id === UTAN_BOLAG) - Number(b.id === UTAN_BOLAG) ||
        b.handelser[0].dag.localeCompare(a.handelser[0].dag) ||
        b.handelser[0].nar.getTime() - a.handelser[0].nar.getTime() ||
        a.namn.localeCompare(b.namn, 'sv'),
    );

  // ---------- Läget, bolag för bolag: innehaven (i LENS fondens) och bolagen på analyslistan ----------
  const LAGE_PUNKTER = ['Vad jag tror', 'Öppna frågor', 'Det som skulle ändra bilden', 'Nästa händelse'];
  /** Länkarna i texten i LENS: till en sida som finns i LENS leder de dit; andra blir vanlig text. */
  const lensLankar = (html: string) =>
    html.replace(/<a\b[^>]*\shref="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g, (_, href: string, t: string) => {
      const [sida, ankare] = href.split('#');
      const mal = lensSida(sida.endsWith('/') ? sida : `${sida}/`);
      // Ankaret till en markering (#mk-…) finns inte i LENS – länken går till sidan.
      return mal ? `<a href="${mal.href}${ankare && !/^(mk|pdf)-/.test(ankare) ? `#${ankare}` : ''}">${t}</a>` : t;
    });
  const agda = new Set(d.innehav.filter((i) => !i.data.salt && (!dg || i.data.portfolj === 'globalfond')).map((i) => i.data.bolag_id));
  const lage: SsLage[] = [];
  for (const l of await getCollection('bolagslage')) {
    const id = l.data.bolag;
    const x = listan.get(id);
    if ((dg && !(await delas(id))) || !(agda.has(id) || (x && ['lista', 'djup', 'analys'].includes(x.steg)))) continue;
    const punkter: { namn: string; html: string }[] = [];
    for (const m of (l.rendered?.html ?? '').matchAll(/<li>\s*(?:<p>)?\s*<strong>([^<]+?):?<\/strong>:?\s*([\s\S]*?)(?:<\/p>)?\s*<\/li>/g)) {
      const rubrik = m[1].trim();
      if (dg && !LAGE_PUNKTER.includes(rubrik)) continue;
      const html = dg ? lensLankar(rensaHtml(`<p>${m[2]}</p>`, [...paNamn, ...ejDelade, ...(privata.has(id) ? AGA : [])])).replace(/^<p>|<\/p>$/g, '').trim() : m[2].trim();
      if (!html || (dg && arPrivat(rentText(html)))) continue;
      punkter.push({ namn: rubrik, html });
    }
    const g = (await gillarFor(id)).block;
    const kort = (t: string | null | undefined) => {
      if (!dg) return (t ?? '').trim() || null;
      const r = rensaText(t ?? '', [...paNamn, ...ejDelade]);
      return r && !arPrivat(r) ? r : null;
    };
    const uppsida = kort(g?.uppsida?.text);
    const risk = kort(g?.risk?.text);
    if (!punkter.length && !uppsida && !risk) continue;
    const b = dg ? d.beslut.find((b) => b.data.portfolj === 'globalfond' && b.data.bolag_id === id) : undefined;
    lage.push({
      ...(await huvud(id)),
      datum: l.data.datum,
      punkter,
      uppsida,
      risk,
      gron: g?.gron ?? 0,
      rod: g?.rod ?? 0,
      beslut: b ? kort(`${kortAr(b.data.datum)}: ${b.data.atgard}${b.data.storlek ? ` – ${b.data.storlek}` : ''}`) : null,
    });
  }
  const storst = (s: SsLage) => Math.max(-1, ...s.innehav.map((i) => i.vikt ?? 0));
  const stegOrdning = (s: SsLage) => (s.innehav.length ? 0 : s.steg === 'Min analys' ? 1 : s.steg === 'Djupanalys' ? 2 : 3);
  lage.sort((a, b) => stegOrdning(a) - stegOrdning(b) || storst(b) - storst(a) || a.namn.localeCompare(b.namn, 'sv'));

  // ---------- Portföljsimuleringen: sidorna i fliken, den senast ändrade först ----------
  const simulering: SsSimulering[] = [];
  for (const a of (await anteckningar()).filter((a) => a.flikar.includes(LENS_SIMULERING)).sort((x, y) => y.andrad.getTime() - x.andrad.getTime())) {
    if (hinder(a.titel, null, false)) {
      undan.push({ vad: 'Portföljsimuleringen – hela sidan', bolag: '', skal: `rubriken: ${hinder(a.titel, null, false)}`, text: a.titel });
      continue;
    }
    // Rad för rad: i LENS står en rad som nämner något privat inte med; de andra står som jag skrev dem.
    const rader = utanRubrikrad(a.text, a.titel)
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .filter((r) => {
        // Adressen till en inklistrad bild (/bilder/dagbok/…) är ingen text – bara orden på raden prövas.
        const h = r.trim() ? hinder(r.replace(/\]\([^)]*\)/g, ']'), null, false) : null;
        if (h) undan.push({ vad: 'Portföljsimuleringen – en rad', bolag: '', skal: h, text: kortText(r, 300) });
        return !h;
      });
    const html = anteckningHtml(rader.join('\n').trim());
    if (html.trim()) simulering.push({ id: a.id, titel: a.titel, andrad: a.andrad, html });
  }

  const ut: SedanSist = { vy, idag: dag0, fran, bolag: synliga, lage, simulering, undan };
  cache.set(vy, ut);
  return ut;
}
