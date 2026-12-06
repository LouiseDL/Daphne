// One-pagerns text (sedan 1 december 2026): källan till en version, talen som räknas mot kursen och jämförelsen mellan
// två versioner. Ingen DOM och inget ur bygget här – filen läses både när sajten byggs (PDF:en, sidorna) och i
// webbläsaren (redigeraren, förhandsgranskningen), så att det jag ser när jag skriver är det som publiceras.
//
// En version är uppgifterna (Meta) och texten: första stycket är caset i en mening, sedan avsnitt under ## Rubrik, ett
// stycke per rad, **fet** och *kursiv*. Tal som beror på kursen skrivs som {namn}, så att de räknas om vid varje bygge:
//   {kurs}  {kursdag}  {kursdag|kort}       senaste stängningen och dagen
//   {bas}                                   värdet med namnet bas (ur uppgifterna)
//   {bas|uppsida}                           värdet mot kursen: +30 %
//   {bas|per år}                            årlig avkastning från kursen till värdet på horisonten (fem år): 2,3 %
//   {koptak|fall}                           hur många procent kursen måste falla till värdet: 30
//   {kurva:krav}                            läget på en kurva (ur uppgifterna) där värdet möter kursen: 9,6
//   {köpläge}                               var kursen står mot köpintervallet, som en halv mening
// Detaljerna: docs/sajten.md, avsnittet One-pagern.

export const ONEPAGER_FLIK = 'flik-onepager';
export const SLAG = ['version', 'revidering'] as const;
export type Slag = (typeof SLAG)[number];

export type Meta = {
  /** version = tesen, slutsatsen eller det som följs upp har ändrats (2.0); revidering = siffror och formuleringar (1.1). */
  slag: Slag;
  /** Vad som ändrades och varför – raden i tidslinjen. */
  andring: string;
  typ: 'kop' | 'salj';
  namn: string;
  /** Raden under datumet uppe till höger: "VSURE · Nasdaq Stockholm". */
  underrad: string;
  valuta: string;
  /** Kursen och dagen när versionen publicerades – det en äldre version visas med. */
  kurs: number | null;
  kursdag: string | null;
  varden: Record<string, number>;
  /** Namnet på det värde som är riktkursen. */
  riktkurs: string | null;
  overtygelse: number | null;
  /** År till värdena som {…|per år} räknas mot. */
  horisont: number;
  kopintervall: [number, number] | null;
  kurvor: Record<string, [number, number][]>;
  /** Raden under rubriken, med {…}. */
  nyckelrad: string;
  /** Källraden i sidfoten. */
  kalla: string;
};

export const TOM_META: Meta = {
  slag: 'version',
  andring: '',
  typ: 'kop',
  namn: '',
  underrad: '',
  valuta: 'SEK',
  kurs: null,
  kursdag: null,
  varden: {},
  riktkurs: null,
  overtygelse: null,
  horisont: 5,
  kopintervall: null,
  kurvor: {},
  nyckelrad: 'Kurs {kurs} {valuta} ({kursdag|kort})',
  kalla: '',
};

const tal = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : typeof x === 'string' && x.trim() && Number.isFinite(Number(x.replace(',', '.'))) ? Number(x.replace(',', '.')) : null);
export const NAMN = /^[a-zåäö][a-zåäö0-9_]{0,29}$/;

/** Uppgifterna ur det som stod i filen eller blocket – allt som saknas eller är fel får sitt förval. */
export function metaUr(r: Record<string, unknown> | null | undefined): Meta {
  const m: Meta = { ...TOM_META, varden: {}, kurvor: {} };
  if (!r || typeof r !== 'object') return m;
  const str = (k: string, max: number) => (typeof r[k] === 'string' ? (r[k] as string).replace(/\s+/g, ' ').trim().slice(0, max) : null);
  if (r.slag === 'revidering') m.slag = 'revidering';
  m.andring = str('andring', 400) ?? '';
  if (r.typ === 'salj') m.typ = 'salj';
  m.namn = str('namn', 80) ?? '';
  m.underrad = str('underrad', 120) ?? '';
  m.valuta = (str('valuta', 6) ?? 'SEK').toUpperCase();
  m.kurs = tal(r.kurs);
  const kd = r.kursdag instanceof Date ? r.kursdag.toISOString().slice(0, 10) : str('kursdag', 10);
  m.kursdag = kd && /^\d{4}-\d{2}-\d{2}$/.test(kd) ? kd : null;
  if (r.varden && typeof r.varden === 'object')
    for (const [k, v] of Object.entries(r.varden as Record<string, unknown>)) {
      const t = tal(v);
      if (NAMN.test(k) && t !== null) m.varden[k] = t;
    }
  const rk = str('riktkurs', 30);
  m.riktkurs = rk && rk in m.varden ? rk : null;
  const o = tal(r.overtygelse);
  m.overtygelse = o !== null && o >= 1 && o <= 5 ? Math.round(o) : null;
  const h = tal(r.horisont);
  m.horisont = h !== null && h >= 1 && h <= 20 ? h : 5;
  if (Array.isArray(r.kopintervall) && r.kopintervall.length === 2) {
    const [a, b] = [tal(r.kopintervall[0]), tal(r.kopintervall[1])];
    if (a !== null && b !== null && a < b) m.kopintervall = [a, b];
  }
  if (r.kurvor && typeof r.kurvor === 'object')
    for (const [k, v] of Object.entries(r.kurvor as Record<string, unknown>))
      if (NAMN.test(k) && Array.isArray(v)) {
        const p = v.map((x) => (Array.isArray(x) ? [tal(x[0]), tal(x[1])] : [null, null])).filter((x): x is [number, number] => x[0] !== null && x[1] !== null);
        if (p.length >= 2) m.kurvor[k] = p;
      }
  m.nyckelrad = str('nyckelrad', 300) ?? TOM_META.nyckelrad;
  m.kalla = str('kalla', 300) ?? '';
  return m;
}

// ------------------------------------------------------------------ Versionen som en anteckning i dagboken
//
// Det jag publicerar på sajten sparas som en anteckning i fliken flik-onepager (Workern behöver inget nytt): texten
// börjar med blocket ::: onepager … ::: – uppgifterna, ett värde per rad som JSON – och sedan one-pagerns text.

const BLOCK = /^:::\s*onepager\s*\n([\s\S]*?)\n:::[ \t]*(?:\n|$)/;

export function tillInlagg(meta: Meta, text: string): string {
  const rader = Object.entries(meta).map(([k, v]) => `${k}: ${JSON.stringify(v)}`);
  return `::: onepager\n${rader.join('\n')}\n:::\n\n${text.trim()}\n`;
}

export function urInlagg(kropp: string): { meta: Meta; text: string } | null {
  const m = BLOCK.exec(kropp.replace(/\r\n?/g, '\n').trimStart());
  if (!m) return null;
  const r: Record<string, unknown> = {};
  for (const rad of m[1].split('\n')) {
    const i = rad.indexOf(':');
    if (i < 1) continue;
    try {
      r[rad.slice(0, i).trim()] = JSON.parse(rad.slice(i + 1).trim());
    } catch {
      /* raden hoppas över – förvalet gäller */
    }
  }
  return { meta: metaUr(r), text: kropp.replace(/\r\n?/g, '\n').trimStart().slice(m[0].length).trim() };
}

/** Anteckningens id för bolagets one-pager (ANTECKNING_ID i worker/gemensamt.js: an- och 6–24 tecken). */
export const onepagerId = (bolag: string): string => `an-onepager${bolag.replace(/[^a-z0-9]/g, '').slice(0, 13)}`;

// ------------------------------------------------------------------ Talen

const MAN = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];
export const sv = (x: number, d = 1): string => (x + 1e-9).toFixed(d).replace('.', ',').replace('-', '−');
export const pct = (x: number): string => `${x >= 0 ? '+' : '−'}${Math.abs(Math.round(x))} %`;
export const dagLang = (iso: string): string => `${Number(iso.slice(8, 10))} ${MAN[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
export const dagKort = (iso: string): string => `${Number(iso.slice(8, 10))} ${MAN[Number(iso.slice(5, 7)) - 1].slice(0, 3)}`;
export const vardeText = (v: number): string => (Number.isInteger(v) ? String(v) : sv(v, 1));

export type Lage = { kurs: number; kursdag: string; meta: Meta };

function kurva(p: [number, number][], kurs: number): number | null {
  for (let i = 0; i + 1 < p.length; i++) {
    const [a, va] = p[i];
    const [b, vb] = p[i + 1];
    if ((va >= kurs && kurs >= vb) || (va <= kurs && kurs <= vb)) return va === vb ? a : a + ((b - a) * (va - kurs)) / (va - vb);
  }
  return null;
}

function kopLage(l: Lage): string | null {
  const k = l.meta.kopintervall;
  if (!k) return null;
  if (l.kurs > k[1]) return `Kursen ligger ${pct((l.kurs / k[1] - 1) * 100).replace('+', '')} över köpintervallets tak`;
  return l.kurs >= k[0] ? 'Kursen ligger i köpintervallet' : 'Kursen ligger under köpintervallet';
}

/** Ett {…} som text, eller null när det inte går att räkna (okänt namn, ingen kurs). */
export function los1(namn: string, vad: string | undefined, l: Lage): string | null {
  const n = namn.trim().toLowerCase();
  const v = vad?.trim().toLowerCase();
  if (n === 'kurs' && !v) return sv(l.kurs, 2);
  if (n === 'valuta' && !v) return l.meta.valuta;
  if (n === 'kursdag') return v === 'kort' ? dagKort(l.kursdag) : v ? null : dagLang(l.kursdag);
  if ((n === 'köpläge' || n === 'koplage') && !v) return kopLage(l);
  if (n.startsWith('kurva:') && !v) {
    const p = l.meta.kurvor[n.slice(6).trim()];
    const x = p ? kurva(p, l.kurs) : null;
    return x === null ? null : sv(x, 1);
  }
  const x = l.meta.varden[n];
  if (x === undefined) return null;
  if (!v) return vardeText(x);
  if (!(l.kurs > 0)) return null;
  if (v === 'uppsida') return pct((x / l.kurs - 1) * 100);
  if (v === 'per år' || v === 'per ar') {
    const a = ((x / l.kurs) ** (1 / l.meta.horisont) - 1) * 100;
    return `${a < 0 ? '−' : ''}${sv(Math.abs(a), 1)} %`;
  }
  if (v === 'fall') return String(Math.round((1 - x / l.kurs) * 100));
  return null;
}

const TOKEN = /\{([^{}|\n]{1,40})(?:\|([^{}\n]{1,20}))?\}/g;

/** Texten med talen inräknade. Det som inte går att räkna står kvar som det skrevs och räknas upp i okanda. */
export function los(text: string, l: Lage, okanda?: Set<string>): string {
  return text.replace(TOKEN, (allt, namn: string, vad?: string) => {
    const s = los1(namn, vad, l);
    if (s === null) okanda?.add(allt);
    return s ?? allt;
  });
}

/** Namnen som går att skriva i texten, med vad de blir nu – listan under redigeraren. */
export function namnlista(l: Lage): { kod: string; blir: string }[] {
  const ut: string[] = ['{kurs}', '{kursdag}', '{kursdag|kort}'];
  for (const k of Object.keys(l.meta.varden)) ut.push(`{${k}}`, `{${k}|uppsida}`, `{${k}|per år}`);
  for (const k of Object.keys(l.meta.kurvor)) ut.push(`{kurva:${k}}`);
  if (l.meta.kopintervall) ut.push('{köpläge}');
  return ut.map((kod) => ({ kod, blir: los(kod, l) }));
}

// ------------------------------------------------------------------ Texten som sida

export type Bit = { text: string; fet?: boolean; kursiv?: boolean };
export type Dok = { ingress: Bit[][]; avsnitt: { rubrik: string; stycken: Bit[][] }[]; utelamnat: string[] };

const FAST = /(\d) (%|EUR|MEUR|USD|NTD|SEK|NOK|DKK|GBP|CHF|JPY|kr|kronor|miljon|miljoner|miljard|miljarder|gånger)(?![\p{L}])/gu;
/** Ett tal och dess enhet hålls ihop på raden. */
export const fast = (t: string): string => t.replace(FAST, '$1 $2');

/** En rad som bitar: **fet**, *kursiv*; anteckningarnas övriga formatering ([texten]{röd}, ~~struket~~) blir bara texten. */
export function bitar(rad: string): Bit[] {
  let s = rad.replace(/\[([^\]]*)\]\{[^}\n]*\}/g, '$1').replace(/~~([^~]+)~~/g, '$1').replace(/<\/?(?:b|strong|i|em|u|span)[^>]*>/gi, (t) => (/^<\/?(b|strong)/i.test(t) ? '**' : /^<\/?(i|em)/i.test(t) ? '*' : ''));
  s = s.replace(/\[([^\]]+)\]\((?:[^)\s]+)\)/g, '$1');
  const ut: Bit[] = [];
  let fet = false;
  let kursiv = false;
  let buf = '';
  const tom = () => {
    if (buf) ut.push({ text: buf, ...(fet ? { fet } : {}), ...(kursiv ? { kursiv } : {}) });
    buf = '';
  };
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\' && i + 1 < s.length) buf += s[++i];
    else if (s[i] === '*' && s[i + 1] === '*') {
      tom();
      fet = !fet;
      i++;
    } else if (s[i] === '*') {
      tom();
      kursiv = !kursiv;
    } else buf += s[i];
  }
  tom();
  return ut;
}

/** Redigeraren skriver | och _ med ett \\ framför – inom {…} är de bara tecknen. */
export const rensaNamn = (t: string): string => t.replace(/\{[^{}\n]*\}/g, (x) => x.replace(/\\([|_*~[\]\\`])/g, '$1').replace(/\u00a0/g, ' '));

/** Texten som dokument: caset i en mening först, sedan avsnitten. Bilder och tabeller ryms inte på sidan och utelämnas. */
export function dokUr(text: string, l: Lage | null, okanda?: Set<string>): Dok {
  const d: Dok = { ingress: [], avsnitt: [], utelamnat: [] };
  for (const ra of text.replace(/\r\n?/g, '\n').split('\n')) {
    let rad = ra.trim();
    if (!rad) continue;
    if (/^!\[[^\]]*\]\([^)]*\)(\{[^}]*\})?$/.test(rad)) {
      if (!d.utelamnat.includes('bilder')) d.utelamnat.push('bilder');
      continue;
    }
    if (/^\|.*\|$/.test(rad)) {
      if (!d.utelamnat.includes('tabeller')) d.utelamnat.push('tabeller');
      continue;
    }
    const r = /^#{1,3}\s+(.*)$/.exec(rad);
    if (r) {
      d.avsnitt.push({ rubrik: bitar(r[1]).map((b) => b.text).join('').trim(), stycken: [] });
      continue;
    }
    rad = rad.replace(/^(?:[-*•]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/, '• ').replace(/^>\s*/, '');
    rad = rensaNamn(rad);
    const b = bitar(fast(l ? los(rad, l, okanda) : rad));
    if (!b.length) continue;
    if (d.avsnitt.length) d.avsnitt[d.avsnitt.length - 1].stycken.push(b);
    else d.ingress.push(b);
  }
  return d;
}

/** Dokumentet som ren text – för jämförelsen mellan två versioner och för sökningen. */
export const renText = (d: Dok): string =>
  [...d.ingress.map((s) => s.map((b) => b.text).join('')), ...d.avsnitt.flatMap((a) => [`## ${a.rubrik}`, ...a.stycken.map((s) => s.map((b) => b.text).join(''))])].join('\n');

/** Sidfoten: källan, vad uppsidorna är räknade mot och vem som skrivit. */
export function fot(meta: Meta, kursdag: string, av: 'eric' | 'claude'): string {
  const k = meta.kalla.trim().replace(/\.?$/, '.');
  return `${meta.kalla.trim() ? `${k} ` : ''}Värdena är analysens egna; uppsidor och avkastning är räknade mot stängningskursen ${dagLang(kursdag)}.${av === 'claude' ? ' Sammanfattad av Claude.' : ''} Ingen investeringsrekommendation.`;
}

// ------------------------------------------------------------------ Versionerna

/** Versionsnumren i ordning: den första är 1.0, en revidering höjer andra siffran och en ny version den första. */
export function nummer(slag: Slag[]): { stor: number; liten: number; namn: string; kod: string }[] {
  let stor = 0;
  let liten = 0;
  return slag.map((s, i) => {
    if (i === 0 || s === 'version') {
      stor++;
      liten = 0;
    } else liten++;
    return { stor, liten, namn: `${stor}.${liten}`, kod: `v${stor}-${liten}` };
  });
}

export type Del = { slag: 'lika' | 'bort' | 'ny'; text: string };

/** Skillnaden mellan två texter, ord för ord (längsta gemensamma följden) – rad för rad först, så att det går fort. */
export function skillnad(fore: string, efter: string): Del[] {
  const dela = (t: string) => t.split(/(\s+)/).filter((x) => x !== '');
  const a = dela(fore);
  const b = dela(efter);
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let slutA = a.length;
  let slutB = b.length;
  while (slutA > start && slutB > start && a[slutA - 1] === b[slutB - 1]) {
    slutA--;
    slutB--;
  }
  const x = a.slice(start, slutA);
  const y = b.slice(start, slutB);
  const ut: Del[] = [];
  const lagg = (slag: Del['slag'], text: string) => {
    const sist = ut[ut.length - 1];
    if (sist && sist.slag === slag) sist.text += text;
    else ut.push({ slag, text });
  };
  if (start) lagg('lika', a.slice(0, start).join(''));
  if (x.length * y.length > 4_000_000) {
    if (x.length) lagg('bort', x.join(''));
    if (y.length) lagg('ny', y.join(''));
  } else {
    const n = x.length;
    const m = y.length;
    const t = new Uint16Array((n + 1) * (m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i * (m + 1) + j] = x[i] === y[j] ? t[(i + 1) * (m + 1) + j + 1] + 1 : Math.max(t[(i + 1) * (m + 1) + j], t[i * (m + 1) + j + 1]);
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (x[i] === y[j]) {
        lagg('lika', x[i]);
        i++;
        j++;
      } else if (t[(i + 1) * (m + 1) + j] >= t[i * (m + 1) + j + 1]) lagg('bort', x[i++]);
      else lagg('ny', y[j++]);
    }
    while (i < n) lagg('bort', x[i++]);
    while (j < m) lagg('ny', y[j++]);
  }
  if (slutA < a.length) lagg('lika', a.slice(slutA).join(''));
  return ut;
}

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Ändringarna från en version till en annan som HTML: talen som ändrats först, sedan texten med det nya grönt och det
 *  strukna rött. Båda räknas mot samma kurs, så att bara det jag ändrat syns – inte att kursen rört sig. */
export function andringarHtml(fore: { meta: Meta; text: string }, efter: { meta: Meta; text: string }, kurs: number, kursdag: string): string {
  const tal: string[] = [];
  const rk = (m: Meta) => (m.riktkurs && m.varden[m.riktkurs] !== undefined ? m.varden[m.riktkurs] : null);
  const [ra, rb] = [rk(fore.meta), rk(efter.meta)];
  if (ra !== rb) tal.push(`Riktkurs: ${ra === null ? '–' : vardeText(ra)} → ${rb === null ? '–' : vardeText(rb)} ${esc(efter.meta.valuta)}`);
  for (const k of new Set([...Object.keys(fore.meta.varden), ...Object.keys(efter.meta.varden)])) {
    const [a, b] = [fore.meta.varden[k], efter.meta.varden[k]];
    if (a === b || (k === efter.meta.riktkurs && k === fore.meta.riktkurs)) continue;
    tal.push(`${esc(k)}: ${a === undefined ? 'nytt' : vardeText(a)}${b === undefined ? ' – borttaget' : ` → ${vardeText(b)}`}`);
  }
  if (fore.meta.overtygelse !== efter.meta.overtygelse) tal.push(`Övertygelse: ${fore.meta.overtygelse ?? '–'} → ${efter.meta.overtygelse ?? '–'}`);
  if (JSON.stringify(fore.meta.kopintervall) !== JSON.stringify(efter.meta.kopintervall))
    tal.push(`Köpintervall: ${fore.meta.kopintervall ? fore.meta.kopintervall.join('–') : '–'} → ${efter.meta.kopintervall ? efter.meta.kopintervall.join('–') : '–'}`);
  if (fore.meta.typ !== efter.meta.typ) tal.push(`Typ: ${fore.meta.typ === 'salj' ? 'säljanalys' : 'köpanalys'} → ${efter.meta.typ === 'salj' ? 'säljanalys' : 'köpanalys'}`);
  const delar = skillnad(renText(dokUr(fore.text, { kurs, kursdag, meta: fore.meta })), renText(dokUr(efter.text, { kurs, kursdag, meta: efter.meta })));
  const andrat = delar.some((d) => d.slag !== 'lika');
  const stycken: string[] = [];
  let rad = '';
  const klar = () => {
    if (rad.replace(/<[^>]+>/g, '').trim()) stycken.push(/^(?:<(?:ins|del)>)?## /.test(rad) ? `<h3>${rad.replace(/^(<(?:ins|del)>)?## /, '$1')}</h3>` : `<p>${rad}</p>`);
    rad = '';
  };
  for (const d of delar) {
    d.text.split('\n').forEach((bit, i) => {
      if (i) klar();
      if (bit) rad += d.slag === 'lika' ? esc(bit) : d.slag === 'ny' ? `<ins>${esc(bit)}</ins>` : `<del>${esc(bit)}</del>`;
    });
  }
  klar();
  if (!andrat && !tal.length) return '<p class="op-inga">Inga ändringar i texten eller talen.</p>';
  return `${tal.length ? `<ul class="op-tal">${tal.map((t) => `<li>${t}</li>`).join('')}</ul>` : ''}${andrat ? stycken.join('') : '<p class="op-inga">Texten är oförändrad.</p>'}`;
}
