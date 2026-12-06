// Basfallet ur en djupdykning eller förstudie som DCF-scenario: knappen "DCF med basfallet" på /djupdykning/<id>/ och
// /forstudie/<id>/ öppnar DCF:n (/dcf/<bolag>/, eller /dcf/ny/ för ett bolag utan Börsdatas siffror) med antagandena –
// och utgångsläget, när studien har det – förifyllda som ett utkast. Scenariot läses i första hand ur fältet `dcf` i
// YAML-huvudet (djupdykningsprompten v1.4), i andra hand ur tabellen "Förslag till DCF-antaganden" i texten (de äldre
// djupdykningarna). Bygget skriver alla scenarier till /dcf/scenarier.json (src/pages/dcf/scenarier.json.ts); sidan
// hämtar det den pekas till med ?scenario=<kalla>:<studiens id>. Claudes förslag, aldrig Louises ord – DCF:n sparas som
// vanligt av Louise.
import { DRIVARE, EGNA_AR, GRANSER, interpolera, type Drivare, type Rad } from './dcf';

export type ScenarioKalla = 'djupdykning' | 'forstudie';

/** Utgångsläget ur studien – senaste helåret i rapportvalutan, miljoner; det sidan för ett nytt bolag fyller i. */
export type ScenarioUtgang = {
  ar?: number;
  omsattning?: number;
  rorelsekapital?: number;
  investerat?: number;
  nettoskuld?: number;
  aktier?: number;
  kurs?: number;
  rapportvaluta?: string;
  kursvaluta?: string;
  /** Nettoskuldens balansdag (ÅÅÅÅ-MM-DD) – värderingsdagen. */
  dag?: string;
};

export type ScenarioAntaganden = Partial<Record<Drivare, Rad>> & {
  avkastningskrav?: number;
  laneranta?: number;
  g?: number;
  terminal?: 1 | 2;
  terminal_roic?: number;
};

export type Scenario = {
  /** `<kalla>:<studiens id>` – det ?scenario= pekar på. */
  id: string;
  kalla: ScenarioKalla;
  /** Studiens id (filnamnet utan .md) och sida. */
  studie: string;
  sida: string;
  bolag: string;
  namn: string;
  datum: string;
  ticker: string | null;
  antaganden: ScenarioAntaganden;
  utgang: ScenarioUtgang | null;
  /** Varifrån antagandena lästes: huvudet (`dcf`) eller tabellen i texten. */
  ur: 'huvud' | 'tabell';
};

const DRIVARE_SET = new Set<string>(DRIVARE);
const tal = (v: unknown): number | null => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const s = v.replace(/\s/g, '').replace(/[−–]/g, '-').replace(',', '.').replace('%', '');
  const n = Number(s);
  return s !== '' && Number.isFinite(n) ? n : null;
};
const inom = (d: string, v: number | null): number | null => {
  if (v == null) return null;
  const g = (GRANSER as Record<string, [number, number] | undefined>)[d];
  return g && (v < g[0] || v > g[1]) ? null : v;
};

/** En rad ur huvudet: en lista år 1–10 (null = som året före) eller ett objekt { 1: 44, 5: 10, 10: 4 } med
 *  ankaråren – åren emellan en rak linje (som tabellens ankarår). */
function radUr(d: string, v: unknown): Rad | null {
  const r: Rad = Array.from({ length: EGNA_AR }, () => null);
  if (Array.isArray(v)) {
    v.slice(0, EGNA_AR).forEach((x, i) => (r[i] = inom(d, tal(x))));
    return r.some((x) => x != null) ? r : null;
  }
  if (v && typeof v === 'object') {
    let nagot = false;
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      const t = Number(k);
      if (Number.isInteger(t) && t >= 1 && t <= EGNA_AR) {
        r[t - 1] = inom(d, tal(x));
        nagot = nagot || r[t - 1] != null;
      }
    }
    if (!nagot) return null;
    const v1 = r[0] ?? 0;
    return interpolera(r, v1).map((x, i) => (i === 0 ? r[0] : x));
  }
  return null;
}

/** Scenariot ur fältet `dcf` i YAML-huvudet: { utgang: {…}, antaganden: {…}, ticker }. */
export function scenarioUrHuvud(dcf: unknown): { antaganden: ScenarioAntaganden; utgang: ScenarioUtgang | null; ticker: string | null } | null {
  if (!dcf || typeof dcf !== 'object') return null;
  const o = dcf as Record<string, unknown>;
  const ant = (o.antaganden && typeof o.antaganden === 'object' ? o.antaganden : o) as Record<string, unknown>;
  const antaganden: ScenarioAntaganden = {};
  for (const [k, v] of Object.entries(ant)) {
    if (DRIVARE_SET.has(k)) {
      const r = radUr(k, v);
      if (r) antaganden[k as Drivare] = r;
    } else if (k === 'avkastningskrav' || k === 'laneranta' || k === 'g' || k === 'terminal_roic') {
      const x = inom(k, tal(v));
      if (x != null) antaganden[k] = x;
    } else if (k === 'terminal') {
      const x = tal(v);
      if (x === 1 || x === 2) antaganden.terminal = x;
    }
  }
  let utgang: ScenarioUtgang | null = null;
  if (o.utgang && typeof o.utgang === 'object') {
    const u = o.utgang as Record<string, unknown>;
    const t = (k: string) => tal(u[k]) ?? undefined;
    const str = (k: string) => (typeof u[k] === 'string' && (u[k] as string).trim() ? (u[k] as string).trim().toUpperCase() : undefined);
    utgang = {
      ar: t('ar'),
      omsattning: t('omsattning'),
      rorelsekapital: t('rorelsekapital'),
      investerat: t('investerat'),
      nettoskuld: t('nettoskuld'),
      aktier: t('aktier'),
      kurs: t('kurs'),
      rapportvaluta: str('valuta') ?? str('rapportvaluta'),
      kursvaluta: str('kursvaluta') ?? str('valuta') ?? str('rapportvaluta'),
      dag: typeof u.dag === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(u.dag) ? u.dag : undefined,
    };
    for (const k of Object.keys(utgang) as (keyof ScenarioUtgang)[]) if (utgang[k] === undefined) delete utgang[k];
    if (!Object.keys(utgang).length) utgang = null;
  }
  const ticker = typeof o.ticker === 'string' && o.ticker.trim() ? o.ticker.trim().toUpperCase() : null;
  if (!Object.keys(antaganden).length && !utgang) return null;
  return { antaganden, utgang, ticker };
}

/** Kursen ur huvudets `kurs` ('2 135 NTD (6 nov 2026, TWSE)' → 2135 NTD). */
export function kursUrText(s: string | undefined): { kurs: number; valuta: string } | null {
  if (!s) return null;
  const m = s.match(/^\s*([\d][\d\s ]*(?:[,.]\d+)?)\s*([A-Za-z]{3})\b/);
  if (!m) return null;
  const kurs = tal(m[1]);
  return kurs != null && kurs > 0 ? { kurs, valuta: m[2].toUpperCase() } : null;
}

/** Vilken rad i tabellen en cell i första kolumnen är. */
function radNamn(cell: string): Drivare | 'avskr' | null {
  const s = cell.toLowerCase();
  if (/tillv[äa]xt/.test(s)) return 'tillvaxt';
  if (/ebitda/.test(s)) return 'ebitda';
  if (/r[öo]relsemarginal|ebit-?marginal|\bebita?\b/.test(s)) return 'marginal';
  if (/avskrivning/.test(s)) return 'avskr';
  if (/capex|investering/.test(s)) return 'capex';
  if (/r[öo]relsekapital/.test(s)) return 'rorelsekapital';
  if (/skatt/.test(s)) return 'skatt';
  if (/f[öo]rv[äa]rv/.test(s)) return 'forvarv';
  if (/ppa/.test(s)) return 'ppa';
  if (/leasing/.test(s)) return 'leasing';
  return null;
}

/** Scenariot ur tabellen "Förslag till DCF-antaganden" i texten – kolumnerna är år (2026), spann (2030–2035) och
 *  Terminal; en cell kan vara ett tal eller "10 → 4" (en rak linje över spannet). Basåret är året före den första
 *  årskolumnen. Avkastningskrav, g, terminalmetod och ROIC i terminalen ur källraden under tabellen. */
export function scenarioUrTabell(body: string): ScenarioAntaganden | null {
  const start = body.search(/\*\*F[öo]rslag till DCF-antaganden\*\*/i);
  if (start < 0) return null;
  const rader = body
    .slice(start)
    .split('\n')
    .slice(1);
  const tabell: string[][] = [];
  let i = 0;
  while (i < rader.length && !rader[i].trim().startsWith('|')) i++;
  for (; i < rader.length && rader[i].trim().startsWith('|'); i++) {
    const celler = rader[i]
      .trim()
      .replace(/^\||\|$/g, '')
      .split('|')
      .map((c) => c.trim());
    if (celler.every((c) => /^:?-+:?$/.test(c))) continue;
    tabell.push(celler);
  }
  if (tabell.length < 2) return null;
  // Kolumnerna: för varje kolumn de prognosår (t) den täcker, eller 'terminal'.
  const huvud = tabell[0];
  const kolAr: ({ fran: number; till: number } | 'terminal' | null)[] = huvud.map((h) => {
    const s = h.replace(/\s/g, '');
    const ett = s.match(/^(\d{4})$/);
    if (ett) return { fran: Number(ett[1]), till: Number(ett[1]) };
    const spann = s.match(/^(\d{4})[–-](\d{4})$/);
    if (spann) return { fran: Number(spann[1]), till: Number(spann[2]) };
    if (/terminal|evig/i.test(h)) return 'terminal';
    return null;
  });
  const forsta = kolAr.find((k): k is { fran: number; till: number } => typeof k === 'object' && k !== null);
  if (!forsta) return null;
  const basAr = forsta.fran - 1;
  const ut: ScenarioAntaganden = {};
  let avskr: Rad | null = null;
  for (const celler of tabell.slice(1)) {
    const namn = radNamn(celler[0] ?? '');
    if (!namn) continue;
    const rad: Rad = Array.from({ length: EGNA_AR }, () => null);
    let terminal: number | null = null;
    celler.forEach((cell, k) => {
      const kol = kolAr[k];
      if (!kol || k === 0) return;
      const pil = cell.split(/→|->/).map((x) => tal(x));
      if (kol === 'terminal') {
        terminal = pil[0];
        return;
      }
      const a = pil[0];
      const b = pil.length > 1 ? pil[1] : a;
      if (a == null || b == null) return;
      for (let ar = kol.fran; ar <= kol.till; ar++) {
        const t = ar - basAr;
        if (t < 1 || t > EGNA_AR) continue;
        const v = kol.till === kol.fran ? a : a + ((b - a) * (ar - kol.fran)) / (kol.till - kol.fran);
        rad[t - 1] = Math.round(v * 100) / 100;
      }
    });
    if (namn === 'avskr') avskr = rad;
    else if (rad.some((x) => x != null)) ut[namn] = rad.map((x) => inom(namn, x));
    if (namn === 'tillvaxt' && terminal != null) ut.g = inom('g', terminal) ?? undefined;
  }
  // EBITDA-marginalen = EBIT-marginalen + avskrivningarna, när tabellen har avskrivningar i stället för EBITDA.
  if (!ut.ebitda && avskr && ut.marginal) {
    const m = ut.marginal;
    let senM: number | null = null;
    let senA: number | null = null;
    ut.ebitda = m.map((x, i) => {
      senM = x ?? senM;
      senA = avskr![i] ?? senA;
      return senM != null && senA != null ? Math.round((senM + senA) * 100) / 100 : null;
    });
  }
  // Källraden under tabellen: avkastningskrav, g, terminalmetod och ROIC i terminalen.
  const efter = rader.slice(i, i + 6).join(' ');
  const pct = (re: RegExp) => {
    const m = efter.match(re);
    return m ? tal(m[1]) : null;
  };
  const krav = inom('avkastningskrav', pct(/avkastningskrav(?:et)?\s+(?:p[åa]\s+)?(\d+(?:[,.]\d+)?)\s*%/i));
  if (krav != null) ut.avkastningskrav = krav;
  const g = inom('g', pct(/\bg\s+(\d+(?:[,.]\d+)?)\s*%/));
  if (g != null) ut.g = g;
  const roic = inom('terminal_roic', pct(/ROIC i terminal(?:en|perioden)[^.%]*?(\d+(?:[,.]\d+)?)\s*%/i));
  if (roic != null) ut.terminal_roic = roic;
  if (/terminalmetod\s*2|metod\s*2/i.test(efter)) ut.terminal = 2;
  else if (/terminalmetod\s*1|metod\s*1/i.test(efter)) ut.terminal = 1;
  return Object.keys(ut).length ? ut : null;
}

type Studie = {
  id: string;
  body?: string;
  data: { bolag: string; namn: string; datum: Date; kurs?: string; dcf?: unknown };
};

/** Scenariot för en studie, eller null när den varken har `dcf` i huvudet eller tabellen i texten. */
export function scenarioFor(kalla: ScenarioKalla, n: Studie): Scenario | null {
  const grund = { id: `${kalla}:${n.id}`, kalla, studie: n.id, sida: `/${kalla}/${n.id}/`, bolag: n.data.bolag, namn: n.data.namn, datum: n.data.datum.toISOString().slice(0, 10) };
  const huvud = scenarioUrHuvud(n.data.dcf);
  const kurs = kursUrText(n.data.kurs);
  if (huvud) {
    const utgang = huvud.utgang ?? (kurs ? { kurs: kurs.kurs, kursvaluta: kurs.valuta } : null);
    if (utgang && utgang.kurs == null && kurs) {
      utgang.kurs = kurs.kurs;
      utgang.kursvaluta = utgang.kursvaluta ?? kurs.valuta;
    }
    return { ...grund, ticker: huvud.ticker, antaganden: huvud.antaganden, utgang, ur: 'huvud' };
  }
  const tabell = scenarioUrTabell(n.body ?? '');
  if (!tabell) return null;
  return { ...grund, ticker: null, antaganden: tabell, utgang: kurs ? { kurs: kurs.kurs, kursvaluta: kurs.valuta } : null, ur: 'tabell' };
}
