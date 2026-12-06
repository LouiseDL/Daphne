// Driftens räkning: vilket tillfälle en körning senast skulle ha lämnat något, och om det finns. Ren räkning utan
// astro:content, så att webbläsaren kan räkna om läget mot klockan när sidan visas (src/components/Drift.astro) –
// en körning som stoppats skriver ingenting och ger ingen ny build, så läget måste räknas mot klockan, inte bara vid
// bygget. Bygget samlar det som finns (src/lib/drift.ts); schemat, vad körningen lämnar och marginalen står i
// bevakning/korningar.yaml (cron, lamnar, marginal, sedan, reserv_for).

/** Vad en körning lämnar i repot, och alltså vad driften letar efter. */
export type Lamnar = 'dagsbrief' | 'veckobrev' | 'manadsbrev' | 'forstudie' | 'djupdykning' | 'status';

export type DriftPost = {
  /** Körningens id – samma som ankaret på /agenter/. */
  id: string;
  namn: string;
  /** Schemat som cron i fem fält, i svensk tid (samma uttryck som den schemalagda uppgiften, CRON_TZ=Europe/Stockholm). */
  cron: string;
  /** Minuter efter starten då det körningen lämnar ska finnas. */
  marginal: number;
  lamnar: Lamnar;
  /** Första dagen ett tillfälle räknas (ÅÅÅÅ-MM-DD) – tillfällen innan uppgiften fanns räknas inte. */
  sedan: string | null;
  /** Det som finns: dagar (ÅÅÅÅ-MM-DD) för briefer och förstudier, ÅÅÅÅ-Vxx för veckobrev, ÅÅÅÅ-MM för månadsbrev. */
  finns: string[];
  /** Statusfilens senaste körning (ISO-tid) – för körningar som lämnar bevakning/status/<körning>.yaml. */
  senast: string | null;
  /** Varför inget väntas just nu (förstudiens kö står still), annars null. */
  stilla: string | null;
  /** Reserven som tar över när det ordinarie tillfället uteblir. */
  reserv: { namn: string; cron: string; marginal: number } | null;
};

/** ok: finns · vantar: saknas men reserven har inte gått klart än · uteblev: saknas · stilla: inget väntas · ingen: inget
 *  tillfälle har passerat sedan uppgiften skapades. */
export type Tillstand = 'ok' | 'vantar' | 'uteblev' | 'stilla' | 'ingen';

export type Lage = {
  id: string;
  namn: string;
  tillstand: Tillstand;
  /** Kort, utan körningens namn – för raden på Agenter. */
  kort: string;
  /** Hela meningen, med namnet – för startsidan. */
  text: string;
};

export type Sammanfattning = {
  lagen: Lage[];
  /** De som räknats (ett tillfälle har passerat). */
  kontrollerade: number;
  niva: 'ok' | 'vantar' | 'fel';
};

// ---------- Tiden i Stockholm ----------

const TZ = 'Europe/Stockholm';
const FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const MAN_KORT = ['jan', 'feb', 'mars', 'apr', 'maj', 'juni', 'juli', 'aug', 'sep', 'okt', 'nov', 'dec'];
const MANAD = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];

type Vagg = { ar: number; man: number; dag: number; tim: number; min: number };

/** Väggtiden i Stockholm vid en tidpunkt (millisekunder). */
function vagg(t: number): Vagg {
  const p: Record<string, string> = {};
  for (const x of FMT.formatToParts(new Date(t))) p[x.type] = x.value;
  return { ar: Number(p.year), man: Number(p.month), dag: Number(p.day), tim: Number(p.hour) % 24, min: Number(p.minute) };
}

/** Tidpunkten (millisekunder) för en väggtid i Stockholm – sommartiden räknas in. */
function franVagg(ar: number, man: number, dag: number, tim: number, min: number): number {
  const mal = Date.UTC(ar, man - 1, dag, tim, min);
  let t = mal;
  for (let i = 0; i < 3; i++) {
    const v = vagg(t);
    const diff = Date.UTC(v.ar, v.man - 1, v.dag, v.tim, v.min) - mal;
    if (diff === 0) break;
    t -= diff;
  }
  return t;
}

const tva = (n: number) => String(n).padStart(2, '0');
/** "2026-11-03" – dagen i Stockholm. */
export function stockholmDag(t: number): string {
  const v = vagg(t);
  return `${v.ar}-${tva(v.man)}-${tva(v.dag)}`;
}
/** "05.56" – klockslaget i Stockholm. */
export function klock(t: number): string {
  const v = vagg(t);
  return `${tva(v.tim)}.${tva(v.min)}`;
}
/** "3 nov" ur "2026-11-03". */
function kortDag(dag: string): string {
  const [, m, d] = dag.split('-').map(Number);
  return `${d} ${MAN_KORT[m - 1]}`;
}
/** ISO-veckan, "2026-V45", för en dag "ÅÅÅÅ-MM-DD". */
export function isoVeckaId(dag: string): string {
  const [y, m, d] = dag.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  const vd = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - vd);
  const ar = t.getUTCFullYear();
  const vecka = Math.ceil(((t.getTime() - Date.UTC(ar, 0, 1)) / 86400000 + 1) / 7);
  return `${ar}-V${tva(vecka)}`;
}
/** Månaden före dagen, "2026-10" för "2026-11-01". */
function foregaendeManad(dag: string): string {
  const [y, m] = dag.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${tva(m - 1)}`;
}

// ---------- Schemat ----------

type Cron = { min: number[]; tim: number[]; dag: Set<number> | null; man: Set<number> | null; vdag: Set<number> | null };

function falt(s: string, lo: number, hi: number): Set<number> | null {
  if (s === '*') return null;
  const ut = new Set<number>();
  for (const del of s.split(',')) {
    const [omr, stegText] = del.split('/');
    const steg = stegText ? Number(stegText) : 1;
    const [a, b] = omr === '*' ? [lo, hi] : omr.split('-').map(Number);
    const slut = b ?? (stegText ? hi : a);
    if (!Number.isFinite(a) || !Number.isFinite(slut) || !(steg > 0)) throw new Error(`Ogiltigt fält i schemat: ${s}`);
    for (let x = a; x <= slut; x += steg) if (x >= lo && x <= hi) ut.add(x);
  }
  return ut;
}

const alla = (lo: number, hi: number) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);

/** Tolkar ett cron-uttryck i fem fält (minut timme dag månad veckodag; söndag är 0 eller 7). */
export function tolka(cron: string): Cron {
  const f = cron.trim().split(/\s+/);
  if (f.length !== 5) throw new Error(`Schemat ska ha fem fält: ${cron}`);
  const vdag = falt(f[4], 0, 7);
  if (vdag?.has(7)) vdag.add(0);
  const min = [...(falt(f[0], 0, 59) ?? alla(0, 59))].sort((a, b) => b - a);
  const tim = [...(falt(f[1], 0, 23) ?? alla(0, 23))].sort((a, b) => b - a);
  return { min, tim, dag: falt(f[2], 1, 31), man: falt(f[3], 1, 12), vdag };
}

/** Går schemat den här dagen? Som cron: är både dag och veckodag satta räcker det att en av dem stämmer. */
function gar(c: Cron, ar: number, man: number, dag: number): boolean {
  if (c.man && !c.man.has(man)) return false;
  const vd = new Date(Date.UTC(ar, man - 1, dag)).getUTCDay();
  const dagOk = !c.dag || c.dag.has(dag);
  const vdOk = !c.vdag || c.vdag.has(vd);
  return c.dag && c.vdag ? dagOk || vdOk : dagOk && vdOk;
}

/** Schemats tillfällen en viss dag i Stockholm, senast först. */
function tillfallenDag(c: Cron, ar: number, man: number, dag: number): number[] {
  if (!gar(c, ar, man, dag)) return [];
  const ut: number[] = [];
  for (const h of c.tim) for (const m of c.min) ut.push(franVagg(ar, man, dag, h, m));
  return ut.sort((a, b) => b - a);
}

/** Det senaste tillfället i schemat som inte ligger efter `fore`, högst ett drygt år bakåt. */
export function senasteTillfalle(c: Cron, fore: number, maxDagar = 400): number | null {
  const v = vagg(fore);
  let dag = Date.UTC(v.ar, v.man - 1, v.dag);
  for (let i = 0; i <= maxDagar; i++, dag -= 86400000) {
    const d = new Date(dag);
    for (const t of tillfallenDag(c, d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate())) if (t <= fore) return t;
  }
  return null;
}

// ---------- Läget ----------

/** Läget för en körning vid tidpunkten `nu`: det senaste tillfället vars marginal passerat, och om det körningen
 *  skulle lämna då finns. */
export function lage(p: DriftPost, nu: number): Lage {
  const bas = { id: p.id, namn: p.namn };
  const t = senasteTillfalle(tolka(p.cron), nu - p.marginal * 60000);
  if (t === null || (p.sedan && stockholmDag(t) < p.sedan)) return { ...bas, tillstand: 'ingen', kort: 'inte körd än', text: `${p.namn} har inte gått än` };
  const dag = stockholmDag(t);
  let finns = false;
  let vad = '';
  let saknas = '';
  switch (p.lamnar) {
    case 'dagsbrief':
      finns = p.finns.includes(dag);
      vad = `briefen ${kortDag(dag)}`;
      saknas = `${kortDag(dag)} saknas`;
      break;
    case 'veckobrev': {
      const v = isoVeckaId(dag);
      finns = p.finns.includes(v);
      vad = `brevet för vecka ${Number(v.slice(6))}`;
      saknas = `för vecka ${Number(v.slice(6))} saknas`;
      break;
    }
    case 'manadsbrev': {
      const m = foregaendeManad(dag);
      finns = p.finns.includes(m);
      vad = `brevet för ${MANAD[Number(m.slice(5)) - 1]}`;
      saknas = `för ${MANAD[Number(m.slice(5)) - 1]} saknas`;
      break;
    }
    case 'forstudie':
      finns = p.finns.includes(dag);
      vad = `förstudien ${kortDag(dag)}`;
      saknas = `${kortDag(dag)} saknas`;
      if (!finns && p.stilla) return { ...bas, tillstand: 'stilla', kort: p.stilla, text: `${p.namn}: ${p.stilla}` };
      break;
    case 'djupdykning':
      finns = p.finns.includes(dag);
      vad = `djupdykningen ${kortDag(dag)}`;
      saknas = `${kortDag(dag)} saknas`;
      if (!finns && p.stilla) return { ...bas, tillstand: 'stilla', kort: p.stilla, text: `${p.namn}: ${p.stilla}` };
      break;
    case 'status':
      finns = Boolean(p.senast) && Date.parse(p.senast!) >= t;
      vad = `körningen ${kortDag(dag)} ${klock(t)}`;
      saknas = `uteblev ${kortDag(dag)} ${klock(t)}`;
      break;
  }
  if (finns) return { ...bas, tillstand: 'ok', kort: `${vad} finns`, text: `${p.namn}: ${vad} finns` };

  // Reserven samma dag: har den inte startat, eller inte hunnit klart, väntar vi på den.
  if (p.reserv) {
    const [ar, man, d] = dag.split('-').map(Number);
    const r = tillfallenDag(tolka(p.reserv.cron), ar, man, d).filter((x) => x >= t).at(-1);
    if (r !== undefined && nu < r + p.reserv.marginal * 60000) {
      const nar = nu < r ? `reserven kör ${klock(r)}` : 'reserven kör nu';
      return { ...bas, tillstand: 'vantar', kort: `${saknas} – ${nar}`, text: `${p.namn} ${saknas} – ${nar}` };
    }
    if (r !== undefined) return { ...bas, tillstand: 'uteblev', kort: `${saknas}, också efter reserven`, text: `${p.namn} ${saknas}, också efter reserven ${klock(r)}` };
  }
  return { ...bas, tillstand: 'uteblev', kort: saknas, text: `${p.namn} ${saknas}` };
}

/** Lägesmärket på Agenter: en bock när det finns, en röd tagg när det uteblivit, en gul när reserven inte gått klart
 *  och en grå rad när förstudiens kö står still. Inget märke före första tillfället. */
export function marke(l: Lage | undefined): { text: string; klass: string; titel: string } | null {
  if (!l || l.tillstand === 'ingen') return null;
  if (l.tillstand === 'ok') return { text: '✓', klass: 'drift-marke drift-marke--ok', titel: `Driften: ${l.kort}` };
  if (l.tillstand === 'stilla') return { text: 'står still', klass: 'drift-marke drift-marke--stilla', titel: `Driften: ${l.kort}` };
  if (l.tillstand === 'vantar') return { text: l.kort, klass: 'drift-marke tagg tagg--bevaka', titel: `Driften: ${l.text}` };
  return { text: l.kort, klass: 'drift-marke tagg tagg--varning', titel: `Driften: ${l.text}` };
}

/** Alla körningarnas läge och den sammanlagda nivån: fel när något uteblivit, vantar när något väntar på reserven. */
export function sammanfatta(poster: DriftPost[], nu: number): Sammanfattning {
  const lagen = poster.map((p) => lage(p, nu));
  const kontrollerade = lagen.filter((l) => l.tillstand !== 'ingen').length;
  const niva = lagen.some((l) => l.tillstand === 'uteblev') ? 'fel' : lagen.some((l) => l.tillstand === 'vantar') ? 'vantar' : 'ok';
  return { lagen, kontrollerade, niva };
}
