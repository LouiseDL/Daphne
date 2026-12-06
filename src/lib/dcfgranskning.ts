// Claudes granskning av en DCF (prompter/dcf-granskning.md, knappen Granska med Claude på /dcf/<bolag>/): punkterna
// Claude kommenterar och var på sidan de står, svarets form – JSON-schemat som Workern skickar med till Claude – och hur
// en sparad granskning (dcf/granskning/<bolag>/ÅÅÅÅ-MM-DD-HHMM.yaml) läses. Delas av bygget (src/pages/dcf/granskning.json.ts,
// src/lib/dcfdata.ts) och sidans skript (src/lib/dcfvy.ts); Workern (worker/dcfgranskning.js) håller samma punkter och gränser.
import type { Antaganden, Bas, Drivare } from './dcf';

export type Bedomning = 'rimligt' | 'overvag' | 'andra';
export const BEDOMNINGAR: Record<Bedomning, { namn: string; tecken: string }> = {
  rimligt: { namn: 'Rimligt', tecken: '✓' },
  overvag: { namn: 'Överväg', tecken: '?' },
  andra: { namn: 'Ändra', tecken: '!' },
};

/** Var en punkts infoknapp står: en drivare i tabellen (förslaget går att använda), en härledd rad, ett fält under
 *  Avkastningskrav och terminalvärde, terminalmetoden, eller raden med knappen Granska med Claude (historiken). */
export type Plats = 'drivare' | 'harledd' | 'falt' | 'metod' | 'rad';
export const PUNKTER = [
  { id: 'data', namn: 'Historiken', plats: 'rad' },
  { id: 'tillvaxt', namn: 'Omsättningstillväxt', plats: 'drivare' },
  { id: 'ebitda', namn: 'EBITDA-marginal', plats: 'drivare' },
  { id: 'marginal', namn: 'EBIT-marginal', plats: 'drivare' },
  { id: 'ppa', namn: 'Förvärvsavskrivningar', plats: 'drivare' },
  { id: 'capex', namn: 'Capex', plats: 'drivare' },
  { id: 'leasing', namn: 'Nya leasingavtal', plats: 'drivare' },
  { id: 'forvarv', namn: 'Förvärv', plats: 'drivare' },
  { id: 'rorelsekapital', namn: 'Rörelsekapital', plats: 'drivare' },
  { id: 'skatt', namn: 'Skattesats', plats: 'drivare' },
  { id: 'avskrivningar', namn: 'Avskrivningar', plats: 'harledd' },
  { id: 'roic', namn: 'ROIC', plats: 'harledd' },
  { id: 'aterinvestering', namn: 'Återinvestering', plats: 'harledd' },
  { id: 'avkastningskrav', namn: 'Avkastningskrav', plats: 'falt' },
  { id: 'g', namn: 'Evig tillväxt g', plats: 'falt' },
  { id: 'terminal', namn: 'Terminalmetoden', plats: 'metod' },
  { id: 'terminal_roic', namn: 'ROIC i terminalen', plats: 'falt' },
] as const satisfies readonly { id: string; namn: string; plats: Plats }[];
export type PunktId = (typeof PUNKTER)[number]['id'];
export const PUNKT_IDS = PUNKTER.map((p) => p.id) as PunktId[];
/** Fälten under Avkastningskrav och terminalvärde: punkten och fältets id i formuläret. */
export const FALT_ID: Partial<Record<PunktId, string>> = { avkastningskrav: 'f-krav', g: 'f-g', terminal_roic: 'f-roic' };

export type Punkt = {
  id: PunktId;
  bedomning: Bedomning;
  kommentar: string;
  forslag: string;
  /** Talen Claude föreslår, i procent: år 1, 2, 3 … för en drivare (resten följer året före), ett tal för ett fält,
   *  1 eller 2 för terminalmetoden. Tom när inget tal föreslås. */
  nya_varden: number[];
  historik: string;
};
export type Kalla = { url: string; titel: string };
export type Granskning = {
  bolag: string;
  namn: string;
  /** När granskningen sparades (ISO med tidszon). */
  skriven: string;
  prompt: string;
  modell: string;
  /** Antagandenas fingeravtryck när granskningen gjordes (nyckelFor) – visar om de ändrats sedan. */
  nyckel: string;
  varde: number | null;
  kurs: number | null;
  valuta: string | null;
  sammanfattning: string;
  maste_tro: string[];
  /** Bolagets mål: Claudes sammanfattning (text, kalla, datum), sökningens dag, källor och hela svar (sokning) – det
   *  som skickas med igen när målen återanvänds. */
  mal: { text: string; kalla: string; datum: string; sokt: string | null; kallor: Kalla[]; sokning: string };
  punkter: Punkt[];
  kostnad: { usd: number | null; sokningar: number } | null;
  /** Marginalradens mått när granskningen gjordes (EBIT eller EBITA) – förslaget på marginalen gäller det måttet. */
  marginalrad: 'EBIT' | 'EBITA' | null;
};

// ---------------------------------------------------------------- svarets form

/** JSON-schemat för granskningens svar (structured outputs: alla fält krävs, inga andra fält). */
export const SCHEMA = {
  type: 'object',
  properties: {
    sammanfattning: { type: 'string', description: 'Huvudbudskapet i högst två meningar.' },
    maste_tro: { type: 'array', items: { type: 'string' }, description: 'Det man måste tro på för att köpa vid dagens kurs – tre punkter, en mening var.' },
    mal: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'Bolagets senast kommunicerade finansiella mål i en eller två meningar, eller "Inga kommunicerade mål hittades."' },
        kalla: { type: 'string', description: 'Källans adress eller namn – tom när inga mål hittades.' },
        datum: { type: 'string', description: 'När målen kommunicerades (ÅÅÅÅ-MM-DD eller ÅÅÅÅ-MM) – tomt när det inte framgår.' },
      },
      required: ['text', 'kalla', 'datum'],
      additionalProperties: false,
    },
    punkter: {
      type: 'array',
      description: 'En punkt per antagande som kommenteras.',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', enum: PUNKT_IDS },
          bedomning: { type: 'string', enum: Object.keys(BEDOMNINGAR) },
          kommentar: { type: 'string', description: 'Högst två meningar – för leasing högst tre.' },
          forslag: { type: 'string', description: 'Vad du föreslår, en mening – tom när antagandet är rimligt.' },
          nya_varden: { type: 'array', items: { type: 'number' }, description: 'Föreslagna tal i procent (se reglerna) – tom lista när inget tal föreslås.' },
          historik: { type: 'string', description: 'Anmärkning på de historiska siffrorna för raden, en mening – tom när inget är fel.' },
        },
        required: ['id', 'bedomning', 'kommentar', 'forslag', 'nya_varden', 'historik'],
        additionalProperties: false,
      },
    },
  },
  required: ['sammanfattning', 'maste_tro', 'mal', 'punkter'],
  additionalProperties: false,
} as const;

// ---------------------------------------------------------------- en sparad granskning

const text = (v: unknown, max = 1200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const tal = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const isoText = (v: unknown) => (v instanceof Date ? v.toISOString() : typeof v === 'string' ? v : '');

/** En granskning ur en fil eller ur Workerns svar – rensad, med okända punkter och fält bortskalade. Null när den inte går
 *  att använda (saknar bolag eller punkter). */
export function granskningUr(x: unknown): Granskning | null {
  if (!x || typeof x !== 'object') return null;
  const g = x as Record<string, unknown>;
  const bolag = text(g.bolag, 60);
  if (!bolag || !Array.isArray(g.punkter)) return null;
  const sedda = new Set<string>();
  const punkter: Punkt[] = [];
  for (const p of g.punkter as Record<string, unknown>[]) {
    const id = p && typeof p === 'object' ? (p.id as PunktId) : null;
    if (!id || !PUNKT_IDS.includes(id) || sedda.has(id)) continue;
    const bedomning = (Object.keys(BEDOMNINGAR) as Bedomning[]).includes(p.bedomning as Bedomning) ? (p.bedomning as Bedomning) : 'overvag';
    sedda.add(id);
    punkter.push({
      id,
      bedomning,
      kommentar: text(p.kommentar, 600),
      forslag: text(p.forslag, 400),
      nya_varden: Array.isArray(p.nya_varden) ? (p.nya_varden as unknown[]).map(tal).filter((v): v is number => v !== null).slice(0, 10) : [],
      historik: text(p.historik, 400),
    });
  }
  const mal = (g.mal && typeof g.mal === 'object' ? g.mal : {}) as Record<string, unknown>;
  const kostnad = g.kostnad && typeof g.kostnad === 'object' ? (g.kostnad as Record<string, unknown>) : null;
  return {
    bolag,
    namn: text(g.namn, 120) || bolag,
    skriven: isoText(g.skriven),
    prompt: text(String(g.prompt ?? ''), 20),
    modell: text(g.modell, 60),
    nyckel: text(g.nyckel, 40),
    varde: tal(g.varde),
    kurs: tal(g.kurs),
    valuta: text(g.valuta, 3) || null,
    sammanfattning: text(g.sammanfattning, 600),
    maste_tro: Array.isArray(g.maste_tro) ? (g.maste_tro as unknown[]).map((m) => text(m, 300)).filter(Boolean).slice(0, 3) : [],
    mal: {
      text: text(mal.text, 800),
      kalla: text(mal.kalla, 400),
      datum: text(isoText(mal.datum).slice(0, 10), 10),
      sokt: text(isoText(mal.sokt).slice(0, 10), 10) || null,
      sokning: text(mal.sokning, 4000),
      kallor: Array.isArray(mal.kallor)
        ? (mal.kallor as Record<string, unknown>[])
            .map((k) => ({ url: text(k?.url, 500), titel: text(k?.titel, 200) }))
            .filter((k) => /^https?:\/\//.test(k.url))
            .slice(0, 8)
        : [],
    },
    punkter,
    kostnad: kostnad ? { usd: tal(kostnad.usd), sokningar: tal(kostnad.sokningar) ?? 0 } : null,
    marginalrad: (() => {
      const m = g.antaganden && typeof g.antaganden === 'object' ? (g.antaganden as Record<string, unknown>).marginalrad : g.marginalrad;
      return m === 'EBIT' || m === 'EBITA' ? m : null;
    })(),
  };
}

// ---------------------------------------------------------------- antagandenas fingeravtryck

/** Ett kort fingeravtryck av antagandena och utgångsläget (inte kursen, som ändras varje dag) – samma antaganden ger
 *  samma nyckel, så att sidan ser om de ändrats sedan granskningen. FNV-1a över JSON-texten. */
export function nyckelFor(a: Antaganden, b: Pick<Bas, 'ar' | 'omsattning' | 'nettoskuld' | 'aktier'> & Partial<Pick<Bas, 'dag' | 'ppa0' | 'ppa_hist' | 'brygga'>>): string {
  // Förvärvsavskrivningarna åren före (EBITA-historiken) bara när de finns – nycklarna från före dem står sig.
  const ph = b.ppa_hist && Object.keys(b.ppa_hist).length ? { ppa_hist: b.ppa_hist } : {};
  const s = JSON.stringify({ a, b: { ar: b.ar, oms: b.omsattning, nd: b.nettoskuld, aktier: b.aktier, dag: b.dag ?? null, ppa0: b.ppa0 ?? null, brygga: b.brygga ?? null, ...ph } });
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** Drivarna vars förslag går att använda direkt (raderna år 1–10). */
export const ANVANDBARA: Partial<Record<PunktId, Drivare>> = {
  tillvaxt: 'tillvaxt',
  ebitda: 'ebitda',
  marginal: 'marginal',
  ppa: 'ppa',
  capex: 'capex',
  leasing: 'leasing',
  forvarv: 'forvarv',
  rorelsekapital: 'rorelsekapital',
  skatt: 'skatt',
};

// ---------------------------------------------------------------- leasingen i bolagets rapport

/** Raderna om nettoskuld, leasingskulder och nyttjanderätter ur bolagets senaste kvartalsrapport i repot
 *  (rapportdokument/), ordagrant – så att granskningen kan avgöra om Börsdatas nettoskuld har leasingskulderna med
 *  (prompten, steg 2). Byggs i src/lib/dcfdata.ts och skickas med i underlaget som leasing_i_rapporten. */
export type LeasingRapport = { rapport: string; period: string; publicerad: string | null; kalla: string; utdrag: string[] };

const LEASING_ORD = /\blease|\bleasing|nyttjanderätt|right[- ]of[- ]use|IFRS ?16|net debt|nettoskuld|interest[- ]bearing (?:liabilit|net debt)|räntebärande (?:skulder|nettoskuld)/i;
const TABELL_SKILJE = /^\|\s*:?-{2,}/;

/** Utdraget ur en rapports text (Markdown): meningarna och tabellraderna som nämner leasing eller nettoskuld –
 *  tabellraderna under tabellens rubrikrader, så att kolumnernas datum syns. Högst `tak` tecken och 400 per rad. */
export function leasingUtdrag(kropp: string, tak = 8000): string[] {
  const rader = kropp.split('\n');
  const kort = (s: string) => (s.length > 400 ? `${s.slice(0, 399)}…` : s);
  const bitar: string[] = [];
  for (let i = 0; i < rader.length; ) {
    if (rader[i].startsWith('|')) {
      let j = i;
      while (j < rader.length && rader[j].startsWith('|')) j++;
      const block = rader.slice(i, j);
      const k = block.findIndex((x) => TABELL_SKILJE.test(x));
      const huvud = k >= 0 ? block.slice(0, k) : block.slice(0, 1);
      const traffar = block.slice(k >= 0 ? k + 1 : 1).filter((x) => LEASING_ORD.test(x));
      if (traffar.length) bitar.push([...huvud, ...traffar].map(kort).join('\n'));
      i = j;
    } else {
      const t = rader[i].trim();
      if (t && LEASING_ORD.test(t)) bitar.push(kort(t));
      i++;
    }
  }
  const ut: string[] = [];
  const sedda = new Set<string>();
  let n = 0;
  for (const b of bitar) {
    if (sedda.has(b) || n + b.length > tak) continue;
    sedda.add(b);
    ut.push(b);
    n += b.length;
  }
  return ut;
}

// ---------------------------------------------------------------- prompten

/** Promptens avsnitt (rubrikerna ## …) med texten under dem. */
export function avsnitt(kropp: string): Record<string, string> {
  const ut: Record<string, string> = {};
  let rubrik: string | null = null;
  let rader: string[] = [];
  const spara = () => {
    if (rubrik) ut[rubrik] = rader.join('\n').trim();
  };
  for (const rad of kropp.split('\n')) {
    const m = /^##\s+(.+?)\s*$/.exec(rad);
    if (m) {
      spara();
      rubrik = m[1];
      rader = [];
    } else if (rubrik) rader.push(rad);
  }
  spara();
  return ut;
}
