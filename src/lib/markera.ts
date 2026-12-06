// Markeringarna i webbläsaren (komponenten Markeringar.astro): överstrykningar i gult, grönt eller rött i en text på
// sajten, med en frivillig kommentar. Markera text → verktygsraden under markeringen (tre färger och Kommentera); ett
// tryck på en överstrykning öppnar rutan för den (färg, kommentar, ta bort). Listan "Mina markeringar" på sidan
// visar alla, också de som inte längre hittas i texten. starta() lämnar en vy över markeringarna som de ser ut just
// nu – PDF:en av sidan (src/lib/pdf.ts) skriver in dem och kommentarerna i filen.
//
// Sparandet: varje ändring gäller direkt i den här webbläsaren (localStorage) och skickas samlad till dagboken –
// ett inlägg per sida och läsning (typ markering, worker/inlaggsdelar.js) – en stund efter den senaste ändringen, när sidan
// lämnas eller när jag trycker Spara nu. Bygget lägger sedan in dem i sidan; ändringar som bygget redan känner
// (andringar) släpps lokalt. Det senaste per markering gäller, och borttagen tar bort den.
//
// Platsen i texten: alla textnoder i behållaren ([data-markera]) utom i skript, stilar, SVG och [data-ej-markera],
// jämförda utan blanksteg – en markering över två stycken blir annars olika i olika webbläsare. Citatet byggs ur samma
// textnoder, så att en fotnots nummer mitt i markeringen inte kommer med (då hittades den inte och syntes inte). Finns texten på
// flera ställen väljs det där texten före och efter (fore, efter) stämmer bäst.
//
// Bolaget: varje markering får ett bolag när det går – sidans bolag (förstudien, analysen), annars det närmaste
// [data-bolag] (flaggkorten, svaren på Sparring), annars en gissning ur rubriken den står under och innehavsblocket
// (src/lib/bolagsmatch.ts, med bolagslistan sidan skickar med). Kommentarrutan visar bolaget och låter mig byta.
//
// Text som kommer efter att sidan laddats – originalet som PDF på rapportsidan (src/lib/originalet.ts), där textlagren
// ritas när PDF:en hämtats: sidan säger till med händelsen markera:texten-andrad, och markeringarna ritas om. Medan
// texten väntar har behållaren den kommer i [data-markera-vantar], så att en länk till en markering väntar in den. En
// sådan text kan själv ge rubriken för en ny markering ("Sida 4 – CEO comment"): markera:rubrik skickas från platsen
// och den som svarar fyller i detail.rubrik.
//
// Spara (sidan Sparat, src/lib/spara.ts): verktygsraden har också ☆ Spara – texten blir en gul markering och rutan för
// att spara den öppnas – och rutan för en överstrykning har ☆ Spara (★ Sparat när den redan är sparad). Det sparade är
// ett eget inlägg i dagboken (typ sparat) med markeringens id som ankare och texten som den såg ut.
import { gissaBolag, type Kandidat } from './bolagsmatch';
import { oppnaRuta, lage, idFor, type Post as SparaPost } from './spara';

export type Farg = 'gul' | 'gron' | 'rod';
export type Markering = {
  id: string;
  andring: string;
  farg?: Farg;
  citat: string;
  fore?: string;
  efter?: string;
  rubrik?: string;
  kommentar?: string;
  /** Avgörande för caset (◆, sedan 9 november 2026) – oberoende av färgen. */
  avgorande?: boolean;
  /** Bolaget markeringen hör till (bolagets id) – gissat, eller valt i kommentarrutan. */
  bolag?: string[];
  skapad?: string;
  andrad?: string;
  borttagen?: boolean;
};
type Op = Markering & { tid: string; skickad?: boolean; forsokt?: string };
type Lokalt = Record<string, { titel: string; bolag: string[]; ops: Op[] }>;
/** Sparringpartnerns svar på en markering (src/lib/sparring.ts, kortform): status, rubrik, början av texten och länken. */
/** `av` = Formen när kommentaren bara handlade om formen (src/lib/formen.ts) – då är det inget svar från Sparringpartnern. */
export type Svar = { id: string; status: string; statusNamn: string; slag: string; rubrik: string; text: string; url: string; datum: string; av?: string };
type Data = {
  sida: string;
  titel: string;
  bolag: string[];
  markeringar: Markering[];
  andringar: string[];
  svar?: Record<string, Svar>;
  bolagslista?: Kandidat[];
  /** Det sparade på sidan (src/lib/sparat.ts, forSida): postens id → fälten – markerade texter och sidan själv. */
  sparade?: Record<string, SparaPost>;
  /** Temana jag använt, för förslagen i rutan Spara. */
  teman?: string[];
};
/** Markeringarna på sidan som de ser ut just nu – bygget och de lokala ändringarna – för PDF:en (src/lib/pdf.ts). */
export type Markeringsvy = {
  sida: string;
  titel: string;
  /** Sidans bolag (förstudien, analysen) – tomt på briefer och brev, där varje markering har sitt eget. */
  bolag: string[];
  /** I textens ordning, de som inte längre hittas i texten sist. */
  aktuella: () => (Markering & { hittad: boolean })[];
  svar: (id: string) => Svar | undefined;
  /** Bolagets namn ur sidans bolagslista, annars id:t. */
  bolagNamn: (id: string) => string;
};

const FARGER: Farg[] = ['gul', 'gron', 'rod'];
export const FARG_NAMN: Record<Farg, string> = { gul: 'Gul', gron: 'Grön', rod: 'Röd' };
const LAGRING = 'noterat-markeringar';
const VANTA = 25_000; // ms efter den senaste ändringen innan markeringarna skickas
const FORSOK_IGEN = 3 * 60_000; // ett utskick som inte kvitterats (sidan stängdes) skickas igen efter så här länge
const CITAT_MAX = 3000;
const OMGIVNING = 48;
const MAN = ['jan', 'feb', 'mars', 'apr', 'maj', 'juni', 'juli', 'aug', 'sep', 'okt', 'nov', 'dec'];

const strip = (s: string) => s.replace(/\s+/g, '');
const ihop = (s: string) => s.replace(/\s+/g, ' ').trim();
const slump = (n = 10) => {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return [...a].map((x) => 'abcdefghijklmnopqrstuvwxyz0123456789'[x % 36]).join('');
};
const idag = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
/** "1 nov kl. 06.31" – när en markering gjordes eller ändrades. */
export const nar = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  const dag = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(d);
  // "2026-11-01 06:31"
  return `${Number(dag.slice(8, 10))} ${MAN[Number(dag.slice(5, 7)) - 1]} kl. ${dag.slice(11, 16).replace(':', '.')}`;
};
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, klass?: string, text?: string) => {
  const e = document.createElement(tag);
  if (klass) e.className = klass;
  if (text !== undefined) e.textContent = text;
  return e;
};

// ---------------------------------------------------------------- Texten och platsen

type Index = {
  str: string;
  noder: Text[];
  nod: number[];
  off: number[];
  /** All text i behållaren utan blanksteg, också den som inte räknas (fotnoternas nummer, knappar) – för markeringar
   *  sparade före 7 nov 2026, vars citat kunde få med den texten. */
  alla: string;
  /** För varje tecken i alla: hur många tecken i str som står före det (sist: str.length). */
  ren: number[];
};

const UTOM = 'script, style, noscript, svg, textarea, [data-ej-markera]';

function index(rot: Element): Index {
  const walker = document.createTreeWalker(rot, NodeFilter.SHOW_TEXT);
  const tecken: string[] = [];
  const noder: Text[] = [];
  const nod: number[] = [];
  const off: number[] = [];
  const alla: string[] = [];
  const ren: number[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = n as Text;
    const v = t.data;
    const med = !t.parentElement?.closest(UTOM);
    const i = med ? noder.push(t) - 1 : -1;
    for (let k = 0; k < v.length; k++) {
      const c = v[k];
      if (c === ' ' || c === '\n' || c === '\t' || c === '\r' || /\s/.test(c)) continue;
      alla.push(c);
      ren.push(tecken.length);
      if (!med) continue;
      tecken.push(c);
      nod.push(i);
      off.push(k);
    }
  }
  ren.push(tecken.length);
  return { str: tecken.join(''), noder, nod, off, alla: alla.join(''), ren };
}

/** Bästa träffen för nålen i höstacken: där texten före och efter stämmer bäst när den finns på flera ställen. */
function bastTraff(hog: string, nal: string, m: Markering): number {
  const traffar: number[] = [];
  for (let i = hog.indexOf(nal); i !== -1 && traffar.length < 200; i = hog.indexOf(nal, i + 1)) traffar.push(i);
  if (!traffar.length) return -1;
  let bast = traffar[0];
  if (traffar.length > 1) {
    const f = strip(m.fore ?? '');
    const e = strip(m.efter ?? '');
    let poang = -1;
    for (const t of traffar) {
      let p = 0;
      for (let k = 1; k <= f.length && t - k >= 0 && hog[t - k] === f[f.length - k]; k++) p++;
      const s = t + nal.length;
      for (let k = 0; k < e.length && s + k < hog.length && hog[s + k] === e[k]; k++) p++;
      if (p > poang) {
        poang = p;
        bast = t;
      }
    }
  }
  return bast;
}

/** Var i texten (utan blanksteg) markeringen står: [start, slut) – eller null när texten inte finns. En markering vars
 *  citat fick med text som inte räknas (en fotnots nummer mitt i, sparad före 7 nov 2026) söks i all text och läggs
 *  över den räknade texten i samma omfång. */
function hitta(ix: Index, m: Markering): [number, number] | null {
  const nal = strip(m.citat);
  if (!nal) return null;
  const t = bastTraff(ix.str, nal, m);
  if (t !== -1) return [t, t + nal.length];
  const u = bastTraff(ix.alla, nal, m);
  if (u === -1) return null;
  const a = ix.ren[u];
  const b = ix.ren[u + nal.length];
  return b > a ? [a, b] : null;
}

/** Texten mellan två tecken (utan blanksteg) med blankstegen kvar – bara den text som räknas, så att en fotnots nummer
 *  eller en knapp mitt i markeringen inte kommer med i citatet (Range.toString tar med allt). */
function textMellan(ix: Index, a: number, b: number): string {
  const i0 = ix.nod[a];
  const i1 = ix.nod[b - 1];
  let s = '';
  for (let i = i0; i <= i1; i++) {
    const d = ix.noder[i].data;
    s += d.slice(i === i0 ? ix.off[a] : 0, i === i1 ? ix.off[b - 1] + 1 : d.length);
  }
  return s;
}

function omfang(ix: Index, a: number, b: number): Range {
  const r = document.createRange();
  r.setStart(ix.noder[ix.nod[a]], ix.off[a]);
  r.setEnd(ix.noder[ix.nod[b - 1]], ix.off[b - 1] + 1);
  return r;
}

/** Första tecknet i texten (utan blanksteg) som står vid eller efter punkten. */
function forstaFran(ix: Index, node: Node, offset: number): number {
  const r = document.createRange();
  r.setStart(node, offset);
  r.collapse(true);
  let lo = 0;
  let hi = ix.str.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (r.comparePoint(ix.noder[ix.nod[mid]], ix.off[mid]) < 0) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Lägger överstrykningen över omfånget: textnoderna delas vid gränserna och delarna läggs i <mark>. */
function stryk(rot: Element, r: Range, m: Markering): HTMLElement[] {
  const noder: Text[] = [];
  const walker = document.createTreeWalker(r.commonAncestorContainer.nodeType === 3 ? r.commonAncestorContainer.parentNode! : r.commonAncestorContainer, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if (r.intersectsNode(n) && rot.contains(n)) noder.push(n as Text);
  const delar: HTMLElement[] = [];
  for (const t of noder) {
    if (t.parentElement?.closest(UTOM)) continue;
    const start = t === r.startContainer ? r.startOffset : 0;
    const slut = t === r.endContainer ? r.endOffset : t.length;
    if (start >= slut || !t.data.slice(start, slut).trim()) continue;
    let n = t;
    if (slut < n.length) n.splitText(slut);
    if (start > 0) n = n.splitText(start);
    const mk = el('mark', `mk mk--${m.farg}${m.avgorande ? ' mk--avgorande' : ''}`);
    mk.dataset.mk = m.id;
    n.parentNode!.insertBefore(mk, n);
    mk.append(n);
    delar.push(mk);
  }
  if (delar.length) {
    delar[0].id = m.id;
    delar[0].classList.add('mk--forst');
    delar.at(-1)!.classList.add('mk--sist');
    if (m.kommentar) for (const d of delar) d.dataset.kommentar = '1';
    const namn = `${FARG_NAMN[m.farg!]}${m.avgorande ? ', avgörande' : ''}`;
    for (const d of delar) d.title = m.kommentar ? `${namn} · ${m.kommentar.slice(0, 200)}` : `${namn} markering – tryck för att kommentera`;
  }
  return delar;
}

function avstryk(rot: Element) {
  for (const mk of rot.querySelectorAll<HTMLElement>('mark.mk')) {
    const p = mk.parentNode!;
    while (mk.firstChild) p.insertBefore(mk.firstChild, mk);
    p.removeChild(mk);
  }
  rot.normalize();
}

// ---------------------------------------------------------------- Lagring

function lasLokalt(): Lokalt {
  try {
    return JSON.parse(localStorage.getItem(LAGRING) ?? '{}') as Lokalt;
  } catch {
    return {};
  }
}
function sparaLokalt(l: Lokalt) {
  try {
    localStorage.setItem(LAGRING, JSON.stringify(l));
  } catch {
    /* privat läge eller full lagring – ändringarna gäller ändå tills sidan laddas om */
  }
}

// ---------------------------------------------------------------- Sidan

export function starta(): Markeringsvy | null {
  const rot = document.querySelector<HTMLElement>('[data-markera]');
  const dataEl = document.getElementById('mk-data');
  if (!rot || !dataEl) return null;
  let data: Data;
  try {
    data = JSON.parse(dataEl.textContent ?? '{}') as Data;
  } catch {
    return null;
  }
  const SIDA = data.sida;
  const kanda = new Set(data.andringar);
  const lista = document.querySelector<HTMLElement>('[data-mk-lista]');
  let minne: Lokalt = {};
  const bolagslista: Kandidat[] = data.bolagslista ?? [];
  const bolagNamn = (id: string) => bolagslista.find((k) => k.id === id)?.namn ?? id;
  /** Bolaget för en ny markering: sidans, det närmaste [data-bolag], eller en gissning ur rubriken och innehavsblocket. */
  function gissa(start: Node, rubrikEl: Element | null, rubrik: string): string[] {
    if (data.bolag.length) return [data.bolag[0]];
    const el = start.nodeType === 3 ? start.parentElement : (start as Element);
    const narmast = el?.closest<HTMLElement>('[data-bolag]')?.dataset.bolag?.split(/\s+/).find((b) => bolagslista.some((k) => k.id === b));
    if (narmast) return [narmast];
    const block = el?.closest<HTMLElement>('.block--innehav');
    const innehav = block?.querySelector('mark.innehav')?.textContent ?? '';
    const hId = rubrikEl?.id && bolagslista.some((k) => k.id === rubrikEl.id) ? rubrikEl.id : null;
    if (hId) return [hId];
    const g = gissaBolag([innehav, rubrik, el?.closest<HTMLElement>('[id]')?.id?.replace(/-/g, ' ') ?? null], bolagslista);
    return g ? [g] : [];
  }

  // Lokala ändringar som bygget redan har släpps; skickade som aldrig syns i ett bygge släpps efter två veckor.
  {
    const l = lasLokalt();
    const s = l[SIDA];
    if (s) {
      const gammal = Date.now() - 14 * 86_400_000;
      s.ops = s.ops.filter((o) => !kanda.has(o.andring) && !(o.skickad && Date.parse(o.tid) < gammal));
      if (!s.ops.length) delete l[SIDA];
      sparaLokalt(l);
    }
    minne = l;
  }
  const lokal = () => {
    const l = lasLokalt();
    // Ingen lagring (privat läge): det som ändrats under besöket finns i minnet.
    return Object.keys(l).length || !minne[SIDA] ? l : minne;
  };

  /** Markeringarna som de ser ut nu: bygget och de lokala ändringarna ovanpå, i den ordning de gjordes. */
  function aktuella(): { per: Map<string, Markering & { lokal?: boolean; osand?: boolean }> } {
    const per = new Map<string, Markering & { lokal?: boolean; osand?: boolean }>();
    for (const m of data.markeringar) per.set(m.id, { ...m });
    const s = lokal()[SIDA];
    for (const o of [...(s?.ops ?? [])].sort((a, b) => a.tid.localeCompare(b.tid))) {
      if (kanda.has(o.andring)) continue;
      if (o.borttagen) {
        per.delete(o.id);
        continue;
      }
      const fore = per.get(o.id);
      per.set(o.id, { ...o, skapad: fore?.skapad ?? o.tid, andrad: o.tid, lokal: true, osand: !o.skickad });
    }
    return { per };
  }

  // ---- Ritningen

  let hittade = new Map<string, HTMLElement[]>();
  let saknas: Markering[] = [];
  function rita() {
    avstryk(rot!);
    hittade = new Map();
    saknas = [];
    const { per } = aktuella();
    const ix = index(rot!);
    // Alla omfång först (de följer texten när noderna delas), sedan överstrykningarna.
    const planer: [Markering, Range][] = [];
    for (const m of per.values()) {
      const p = hitta(ix, m);
      if (!p) {
        saknas.push(m);
        continue;
      }
      planer.push([m, omfang(ix, p[0], p[1])]);
    }
    for (const [m, r] of planer) {
      const delar = stryk(rot!, r, m);
      if (delar.length) hittade.set(m.id, delar);
      else saknas.push(m);
    }
    ritaLista(per);
    // PDF-menyn (src/lib/pdf.ts) och annat på sidan som vill veta hur många markeringar som finns just nu.
    document.dispatchEvent(new CustomEvent('markeringar:ritade', { detail: { antal: per.size } }));
  }

  /** Markeringarna i textens ordning; de som inte hittas i texten sist, i den ordning de gjordes. */
  function iOrdning(per: Map<string, Markering & { lokal?: boolean; osand?: boolean }>) {
    return [...per.values()].sort((a, b) => {
      const x = hittade.get(a.id)?.[0];
      const y = hittade.get(b.id)?.[0];
      if (x && y) return x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
      if (x) return -1;
      if (y) return 1;
      return (a.skapad ?? '').localeCompare(b.skapad ?? '');
    });
  }

  // ---- Listan "Mina markeringar"

  function ritaLista(per: Map<string, Markering & { lokal?: boolean; osand?: boolean }>) {
    if (!lista) return;
    const ul = lista.querySelector<HTMLElement>('.mk-lista-poster')!;
    const antal = lista.querySelector<HTMLElement>('.mk-lista-antal')!;
    const tom = lista.querySelector<HTMLElement>('.mk-lista-tom')!;
    ul.replaceChildren();
    for (const m of iOrdning(per)) {
      const li = el('li', `mk-post mk-post--${m.farg}`);
      li.dataset.mk = m.id;
      const topp = el('span', 'mk-post-topp');
      topp.append(el('span', `mk-prick mk-prick--${m.farg}`));
      if (!data.bolag.length && m.bolag?.length) topp.append(el('span', 'mk-post-bolag', m.bolag.map(bolagNamn).join(', ')));
      topp.append(el('span', 'mk-post-rubrik', m.rubrik ?? ''));
      if (!hittade.has(m.id)) topp.append(el('span', 'mk-post-saknas', rot!.querySelector('[data-markera-vantar]') ? 'Texten laddas …' : 'Hittas inte längre i texten'));
      if (m.osand) topp.append(el('span', 'mk-post-lokal', 'Sparas snart'));
      if (m.avgorande) topp.append(el('span', 'mk-post-avgorande', '◆ Avgörande'));
      if (arSparad(m.id)) topp.append(el('span', 'mk-post-sparad', '★ Sparat'));
      li.append(topp);
      const citat = el('button', 'mk-post-citat', `”${m.citat.length > 240 ? `${m.citat.slice(0, 239).trimEnd()}…` : m.citat}”`);
      citat.type = 'button';
      citat.dataset.mkVisa = m.id;
      li.append(citat);
      if (m.kommentar) li.append(el('span', 'mk-post-kommentar', m.kommentar));
      const sv = data.svar?.[m.id];
      if (sv) {
        const a = el('a', `mk-post-svar mk-post-svar--${sv.status}`, `${sv.av ?? 'Sparringpartnern'}: ${sv.statusNamn.toLowerCase()}`);
        a.href = sv.url;
        a.title = sv.rubrik;
        li.append(a);
      }
      li.append(el('span', 'mk-post-nar', nar(m.andrad ?? m.skapad)));
      ul.append(li);
    }
    antal.textContent = String(per.size);
    tom.hidden = per.size > 0;
    lista.dataset.antal = String(per.size);
  }

  // ---- Ändringar

  let timer = 0;
  function andra(op: Omit<Op, 'tid' | 'andring'> & { andring?: string }) {
    const l = lokal();
    const s = (l[SIDA] ??= { titel: data.titel, bolag: data.bolag, ops: [] });
    s.titel = data.titel;
    s.ops.push({ ...op, andring: op.andring ?? slump(12), tid: new Date().toISOString() } as Op);
    minne = l;
    sparaLokalt(l);
    rita();
    planera();
  }
  function planera(ms = VANTA) {
    clearTimeout(timer);
    visaStatus();
    timer = window.setTimeout(() => skicka(false), ms);
  }

  // ---- Utskicket till dagboken

  let skickar = false;
  let igen = false;
  let senasteFel = '';
  let sparadNyss = false;
  async function skicka(stanger: boolean) {
    if (skickar) {
      igen = true;
      return;
    }
    // Inte mitt i en kommentar – utom när sidan lämnas.
    if (!stanger && ruta && ruta.querySelector('textarea')) {
      planera(10_000);
      return;
    }
    const l = lokal();
    const s = l[SIDA];
    if (!s) return;
    const nu = Date.now();
    const kandidat = (o: Op) => !o.skickad && (!o.forsokt || nu - Date.parse(o.forsokt) > FORSOK_IGEN);
    const att = s.ops.filter(kandidat);
    if (!att.length) {
      visaStatus();
      return;
    }
    // Det senaste per markering; äldre osända ändringar av samma markering behövs inte längre.
    const per = new Map<string, Op>();
    for (const o of [...att].sort((a, b) => a.tid.localeCompare(b.tid))) per.set(o.id, o);
    const behall = new Set([...per.values()]);
    s.ops = s.ops.filter((o) => !kandidat(o) || behall.has(o));
    const forsokt = new Date().toISOString();
    for (const o of per.values()) o.forsokt = forsokt;
    minne = l;
    sparaLokalt(l);
    const poster = [...per.values()].map((o) => {
      const x: Record<string, unknown> = { id: o.id, andring: o.andring, citat: o.citat };
      if (o.borttagen) x.borttagen = true;
      else {
        x.farg = o.farg;
        for (const k of ['fore', 'efter', 'rubrik', 'kommentar'] as const) if (o[k]) x[k] = o[k];
        if (o.avgorande) x.avgorande = true;
        if (o.bolag?.length) x.bolag = o.bolag;
      }
      return x;
    });
    // Högst 50 per inlägg och under 60 kB (keepalive klarar inte mer).
    const delar: Record<string, unknown>[][] = [];
    let del: Record<string, unknown>[] = [];
    let storlek = 0;
    for (const p of poster) {
      const n = JSON.stringify(p).length;
      if (del.length && (del.length >= 50 || storlek + n > 55_000)) {
        delar.push(del);
        del = [];
        storlek = 0;
      }
      del.push(p);
      storlek += n;
    }
    if (del.length) delar.push(del);

    skickar = true;
    senasteFel = '';
    visaStatus('sparar');
    try {
      for (const d of delar) {
        const svar = await fetch('/api/dagbok', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          keepalive: stanger,
          body: JSON.stringify({ typ: 'markering', datum: idag(), sida: SIDA, titel: data.titel, ...(data.bolag.length ? { bolag: data.bolag } : {}), markeringar: d }),
        });
        const j = await svar.json().catch(() => ({}) as { fel?: string });
        if (!svar.ok) throw new Error((j as { fel?: string }).fel || `Servern svarade ${svar.status}.`);
        const klara = new Set(d.map((x) => x.andring as string));
        const l2 = lokal();
        for (const o of l2[SIDA]?.ops ?? []) if (klara.has(o.andring)) o.skickad = true;
        minne = l2;
        sparaLokalt(l2);
      }
      sparadNyss = true;
      window.setTimeout(() => {
        sparadNyss = false;
        visaStatus();
      }, 5000);
    } catch (err) {
      senasteFel = (err as Error).message || 'Okänt fel.';
      // Försök igen om en minut: släpp spärren för de här ändringarna.
      const l2 = lokal();
      for (const o of l2[SIDA]?.ops ?? []) if (o.forsokt === forsokt && !o.skickad) delete o.forsokt;
      minne = l2;
      sparaLokalt(l2);
      if (!stanger) planera(60_000);
    } finally {
      skickar = false;
      rita();
      visaStatus();
      if (igen) {
        igen = false;
        planera(1000);
      }
    }
  }

  // Sidan lämnas eller göms (mobilen låses, en annan flik): skicka det som väntar direkt.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') skicka(true);
  });
  window.addEventListener('pagehide', () => skicka(true));

  // ---- Statusraden

  const status = el('div', 'mk-status ej-utskrift');
  status.setAttribute('role', 'status');
  status.hidden = true;
  document.body.append(status);
  function visaStatus(lage?: 'sparar') {
    const s = lokal()[SIDA];
    const osanda = (s?.ops ?? []).filter((o) => !o.skickad).length;
    status.replaceChildren();
    status.classList.toggle('mk-status--fel', !!senasteFel);
    if (lage === 'sparar' || skickar) {
      status.textContent = 'Sparar markeringarna i dagboken …';
    } else if (senasteFel && osanda) {
      status.append(el('span', '', `Markeringarna kunde inte sparas: ${senasteFel} `));
      const k = el('button', 'mk-status-knapp', 'Försök igen');
      k.type = 'button';
      k.addEventListener('click', () => skicka(false));
      status.append(k);
    } else if (osanda) {
      status.append(el('span', '', `${osanda === 1 ? 'En ändring' : `${osanda} ändringar`} sparas om en stund `));
      const k = el('button', 'mk-status-knapp', 'Spara nu');
      k.type = 'button';
      k.addEventListener('click', () => skicka(false));
      status.append(k);
    } else if (sparadNyss) {
      status.textContent = 'Markeringarna är sparade i dagboken.';
    } else {
      status.hidden = true;
      return;
    }
    status.hidden = false;
  }

  // ---- Verktygsraden vid en markering

  const verktyg = el('div', 'mk-verktyg ej-utskrift');
  verktyg.setAttribute('role', 'toolbar');
  verktyg.setAttribute('aria-label', 'Markera texten');
  verktyg.hidden = true;
  verktyg.append(el('span', 'mk-verktyg-etikett', 'Markera'));
  for (const f of FARGER) {
    const k = el('button', `mk-farg mk-farg--${f}`);
    k.type = 'button';
    k.dataset.farg = f;
    k.setAttribute('aria-label', `Markera ${FARG_NAMN[f].toLowerCase()}`);
    k.title = FARG_NAMN[f];
    verktyg.append(k);
  }
  const kommentera = el('button', 'mk-verktyg-kommentera', 'Kommentera');
  kommentera.type = 'button';
  kommentera.dataset.farg = 'kommentar';
  verktyg.append(kommentera);
  // Spara: texten blir en gul markering och rutan för att spara den öppnas (sidan Sparat).
  const sparaKnapp = el('button', 'mk-verktyg-kommentera mk-verktyg-spara', '☆ Spara');
  sparaKnapp.type = 'button';
  sparaKnapp.dataset.farg = 'spara';
  sparaKnapp.title = 'Spara texten på sidan Sparat – för att gå tillbaka till den och kanske skriva om den';
  verktyg.append(sparaKnapp);
  document.body.append(verktyg);

  let senasteUrval: Range | null = null;
  function placera(e: HTMLElement, r: Range | DOMRect, underst = true) {
    const rects = r instanceof Range ? [...r.getClientRects()].filter((x) => x.width || x.height) : [r];
    if (!rects.length) return false;
    const forsta = rects[0];
    const sista = rects.at(-1)!;
    e.hidden = false;
    const b = e.offsetWidth;
    const h = e.offsetHeight;
    let top = sista.bottom + 10;
    if (!underst || top + h > window.innerHeight - 8) top = Math.max(8, forsta.top - h - 10);
    const mitt = (underst ? sista : forsta).left + (underst ? sista : forsta).width / 2;
    const left = Math.min(Math.max(8, mitt - b / 2), window.innerWidth - b - 8);
    e.style.top = `${Math.round(top + window.scrollY)}px`;
    e.style.left = `${Math.round(left + window.scrollX)}px`;
    return true;
  }
  // Pekskärmen (iPad, iPhone): systemets egen meny (Kopiera, Sök …) ritas ovanpå sidan och lägger sig över en
  // verktygsrad vid markeringen. Raden sitter därför stilla vid skärmens nederkant – och högst upp i stället när
  // markeringen står lågt på skärmen, där systemmenyn hamnar. Med mus ligger raden kvar vid markeringen.
  let pekskarm = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  document.addEventListener('pointerdown', (e) => (pekskarm = e.pointerType !== 'mouse'), true);
  function placeraFast(e: HTMLElement, r: Range) {
    const rects = [...r.getClientRects()].filter((x) => x.width || x.height);
    const sista = rects.at(-1);
    e.hidden = false;
    e.style.top = '';
    e.style.left = '';
    e.classList.add('mk-verktyg--fast');
    e.classList.toggle('mk-verktyg--topp', !!sista && sista.bottom > window.innerHeight - 190);
  }

  function urvalet(): Range | null {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    const r = sel.getRangeAt(0);
    if (!rot!.contains(r.commonAncestorContainer)) return null;
    if (!String(sel).trim()) return null;
    return r;
  }
  let vantar = 0;
  document.addEventListener('selectionchange', () => {
    clearTimeout(vantar);
    vantar = window.setTimeout(() => {
      const r = urvalet();
      if (!r) {
        if (!verktyg.matches(':hover')) verktyg.hidden = true;
        return;
      }
      senasteUrval = r.cloneRange();
      stangRuta();
      if (pekskarm) {
        placeraFast(verktyg, r);
      } else {
        verktyg.classList.remove('mk-verktyg--fast', 'mk-verktyg--topp');
        placera(verktyg, r);
      }
    }, 220);
  });
  // Knapparna tar inte bort markeringen (urvalet) när de trycks.
  verktyg.addEventListener('pointerdown', (e) => e.preventDefault());
  verktyg.addEventListener('mousedown', (e) => e.preventDefault());
  // Pekskärmen: knappen tas på pointerup – i Safari på iPhone kan ett tryck annars bara ta bort urvalet utan att
  // ge något click. Musen och tangentbordet: click.
  let viaPekare = false;
  verktyg.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'mouse') return;
    viaPekare = true;
    window.setTimeout(() => (viaPekare = false), 500);
    valjFarg(e);
  });
  verktyg.addEventListener('click', (e) => {
    if (!viaPekare) valjFarg(e);
  });
  function valjFarg(e: Event) {
    const k = e.target instanceof Element ? e.target.closest<HTMLButtonElement>('button[data-farg]') : null;
    if (!k || !senasteUrval) return;
    const ny = nyMarkering(senasteUrval);
    verktyg.hidden = true;
    if (!ny) return;
    window.getSelection()?.removeAllRanges();
    senasteUrval = null;
    if ('fel' in ny) {
      visaMeddelande(ny.fel);
      return;
    }
    const farg = (k.dataset.farg === 'kommentar' || k.dataset.farg === 'spara' ? 'gul' : k.dataset.farg) as Farg;
    andra({ ...ny, farg });
    if (k.dataset.farg === 'kommentar') oppna(ny.id, true);
    if (k.dataset.farg === 'spara') sparaMarkering(ny.id);
  }

  // ---- Spara en markerad text (sidan Sparat)

  /** Den sparade posten för en markering: kvittensen efter bygget går före det bygget känner. */
  const sparadPost = (mkId: string) => {
    const id = idFor.markering(mkId);
    return lage(id, data.sparade?.[id] ?? null);
  };
  function arSparad(mkId: string) {
    return Boolean(sparadPost(mkId));
  }
  /** Rutan Spara för en markering: texten som den ser ut nu, rubriken, sidan och bolaget; varför, tema och
   *  månadsbrevet som jag senast sparade dem när den redan är sparad. */
  function sparaMarkering(id: string) {
    const m = aktuella().per.get(id);
    if (!m) return;
    const nu = sparadPost(m.id);
    const post: SparaPost = nu
      ? { ...nu, utdrag: m.citat, ...(m.rubrik ? { rubrik: m.rubrik } : {}) }
      : {
          id: idFor.markering(m.id),
          slag: 'markering',
          sida: SIDA,
          ankare: m.id,
          titel: data.titel,
          ...(m.rubrik ? { rubrik: m.rubrik } : {}),
          utdrag: m.citat,
          skriva: true,
          bolag: m.bolag?.length ? m.bolag : data.bolag,
        };
    stangRuta();
    const vid = hittade.get(id)?.at(-1) ?? lista?.querySelector(`[data-mk="${id}"]`) ?? rot!;
    oppnaRuta({ post, sparad: Boolean(nu), vid, teman: data.teman, nar: () => rita() });
  }

  /** En ny markering ur urvalet: texten, några tecken före och efter, och rubriken den står under. */
  function nyMarkering(r: Range): Omit<Markering, 'andring'> | { fel: string } | null {
    const ix = index(rot!);
    const a = forstaFran(ix, r.startContainer, r.startOffset);
    const b = forstaFran(ix, r.endContainer, r.endOffset);
    if (b - a < 2) return null;
    const citat = ihop(textMellan(ix, a, b));
    if (citat.length > CITAT_MAX) return { fel: `Markera högst ${CITAT_MAX} tecken åt gången – ett par stycken.` };
    const fore = a > 0 ? ihop(textMellan(ix, Math.max(0, a - OMGIVNING), a)) : '';
    const efter = b < ix.str.length ? ihop(textMellan(ix, b, Math.min(ix.str.length, b + OMGIVNING))) : '';
    let rubrik = '';
    let rubrikEl: Element | null = null;
    const start = ix.noder[ix.nod[a]];
    for (const h of rot!.querySelectorAll('h1, h2, h3, h4')) {
      if (h.compareDocumentPosition(start) & Node.DOCUMENT_POSITION_FOLLOWING) {
        rubrik = ihop(h.textContent ?? '');
        rubrikEl = h;
      } else break;
    }
    // Texten kan ge rubriken själv (originalet som PDF: sidan och avsnittet i PDF:ens innehållsförteckning).
    const fraga = { rubrik: '' };
    start.parentElement?.dispatchEvent(new CustomEvent('markera:rubrik', { bubbles: true, detail: fraga }));
    if (fraga.rubrik) {
      rubrik = ihop(fraga.rubrik);
      rubrikEl = null;
    }
    const bolag = gissa(start, rubrikEl, rubrik);
    return { id: `mk-${slump(10)}`, citat, fore, efter, ...(rubrik ? { rubrik: rubrik.slice(0, 200) } : {}), ...(bolag.length ? { bolag } : {}) };
  }

  function visaMeddelande(text: string) {
    status.replaceChildren(el('span', '', text));
    status.classList.add('mk-status--fel');
    status.hidden = false;
    window.setTimeout(() => visaStatus(), 5000);
  }

  // ---- Rutan för en markering

  let ruta: HTMLElement | null = null;
  function stangRuta() {
    ruta?.remove();
    ruta = null;
  }
  function oppna(id: string, skriv = false, bekrafta = false) {
    stangRuta();
    const m = aktuella().per.get(id);
    const delar = hittade.get(id);
    if (!m) return;
    const r = el('div', 'mk-ruta ej-utskrift');
    r.setAttribute('role', 'dialog');
    r.setAttribute('aria-label', 'Markering');
    r.dataset.mk = id;
    const farger = el('div', 'mk-ruta-farger');
    for (const f of FARGER) {
      const k = el('button', `mk-farg mk-farg--${f}`);
      k.type = 'button';
      k.setAttribute('aria-label', FARG_NAMN[f]);
      k.title = FARG_NAMN[f];
      k.setAttribute('aria-pressed', String(m.farg === f));
      k.addEventListener('click', () => {
        if (m.farg === f) return;
        andra({ ...bara(m), farg: f });
        oppna(id);
      });
      farger.append(k);
    }
    // Avgörande (◆, sedan 9 november 2026): det som avgör caset, oberoende av färgen – djupdykningen lägger mest kraft
    // där, analysen gör det till en punkt den bemöter, och efter godkännandet sätter det igång en omprövning.
    const avg = el('button', `mk-avgorande${m.avgorande ? ' mk-avgorande--pa' : ''}`, m.avgorande ? '◆ Avgörande' : '◇ Avgörande');
    avg.type = 'button';
    avg.title = 'Avgörande för caset – oberoende av färgen';
    avg.setAttribute('aria-pressed', String(Boolean(m.avgorande)));
    avg.addEventListener('click', () => {
      andra({ ...bara(m), avgorande: m.avgorande ? undefined : true });
      oppna(id);
    });
    farger.append(avg);
    const stang = el('button', 'mk-ruta-stang', '×');
    stang.type = 'button';
    stang.setAttribute('aria-label', 'Stäng');
    stang.addEventListener('click', stangRuta);
    farger.append(stang);
    r.append(farger);

    if (skriv) {
      const ta = el('textarea', 'mk-ruta-text');
      ta.rows = 4;
      ta.maxLength = 4000;
      ta.placeholder = 'Kommentar – vad du ser, vad du ska kolla …';
      ta.value = m.kommentar ?? '';
      // Bolaget: det gissade förvalt, alla bolag sajten känner att välja bland, eller inget.
      const bolagRad = el('label', 'mk-ruta-bolag');
      bolagRad.append(el('span', 'mk-ruta-bolag-etikett', 'Bolag'));
      const val = el('select', 'mk-ruta-bolag-val');
      const inget = el('option', '', 'Inget bolag');
      inget.value = '';
      val.append(inget);
      for (const k of bolagslista) {
        const o = el('option', '', k.namn);
        o.value = k.id;
        val.append(o);
      }
      const nuvarande = m.bolag?.[0] ?? '';
      if (nuvarande && !bolagslista.some((k) => k.id === nuvarande)) {
        const o = el('option', '', nuvarande);
        o.value = nuvarande;
        val.append(o);
      }
      val.value = nuvarande;
      bolagRad.append(val);
      const spara = el('button', 'mk-knapp mk-knapp--fylld', 'Spara');
      spara.type = 'button';
      const avbryt = el('button', 'mk-knapp', 'Avbryt');
      avbryt.type = 'button';
      spara.addEventListener('click', () => {
        const v = ta.value.trim();
        const b = val.value ? [val.value] : [];
        if (v !== (m.kommentar ?? '') || b.join() !== (m.bolag ?? []).join()) andra({ ...bara(m), kommentar: v || undefined, bolag: b.length ? b : undefined });
        oppna(id);
      });
      avbryt.addEventListener('click', () => oppna(id));
      ta.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) spara.click();
      });
      const rad = el('div', 'mk-ruta-knappar');
      rad.append(spara, avbryt);
      r.append(ta, bolagRad, rad);
      window.setTimeout(() => ta.focus({ preventScroll: true }), 30);
    } else if (bekrafta) {
      r.append(el('p', 'mk-ruta-fraga', 'Ta bort markeringen?'));
      const ja = el('button', 'mk-knapp mk-knapp--fara', 'Ta bort');
      ja.type = 'button';
      const nej = el('button', 'mk-knapp', 'Avbryt');
      nej.type = 'button';
      ja.addEventListener('click', () => {
        andra({ id: m.id, citat: m.citat, borttagen: true });
        stangRuta();
      });
      nej.addEventListener('click', () => oppna(id));
      const rad = el('div', 'mk-ruta-knappar');
      rad.append(ja, nej);
      r.append(rad);
    } else {
      if (m.kommentar) r.append(el('p', 'mk-ruta-kommentar', m.kommentar));
      const sv = data.svar?.[m.id];
      if (sv) {
        const box = el('div', `mk-ruta-svar mk-ruta-svar--${sv.status}`);
        const topp = el('p', 'mk-ruta-svar-topp');
        topp.append(el('span', 'mk-ruta-svar-namn', sv.av ?? 'Sparringpartnern'), el('span', `mk-ruta-svar-status`, sv.av ? ` · ${sv.statusNamn.toLowerCase()}` : ` · ${sv.slag.toLowerCase()} · ${sv.statusNamn.toLowerCase()}`));
        box.append(topp);
        box.append(el('p', 'mk-ruta-svar-text', sv.text));
        const lank = el('a', 'mk-ruta-svar-lank', sv.av ? `${sv.av} →` : 'Hela svaret på Sparring →');
        lank.href = sv.url;
        box.append(lank);
        r.append(box);
      }
      const rad = el('div', 'mk-ruta-knappar');
      const k = el('button', 'mk-knapp', m.kommentar ? 'Ändra kommentaren' : 'Kommentera');
      k.type = 'button';
      k.addEventListener('click', () => oppna(id, true));
      const sparad = arSparad(m.id);
      const sp = el('button', 'mk-knapp', sparad ? '★ Sparat' : '☆ Spara');
      sp.type = 'button';
      sp.title = sparad ? 'Ändra det sparade, eller ta bort det ur Sparat' : 'Spara texten på sidan Sparat – för att gå tillbaka till den och kanske skriva om den';
      sp.addEventListener('click', () => sparaMarkering(id));
      const t = el('button', 'mk-knapp mk-knapp--tyst', 'Ta bort');
      t.type = 'button';
      t.addEventListener('click', () => oppna(id, false, true));
      rad.append(k, sp, t);
      r.append(rad);
      const bolagsrad = m.bolag?.length ? `Bolag: ${m.bolag.map(bolagNamn).join(', ')} · ` : data.bolag.length ? '' : 'Inget bolag · ';
      r.append(el('p', 'mk-ruta-nar', `${bolagsrad}${m.skapad && m.andrad && m.skapad !== m.andrad ? `Ändrad ${nar(m.andrad)}` : `Markerad ${nar(m.skapad)}`}${m.osand ? ' · sparas snart' : ''}`));
    }
    document.body.append(r);
    ruta = r;
    const mal = delar?.[0];
    if (mal) placera(r, (delar!.at(-1) ?? mal).getBoundingClientRect());
    else {
      // Markeringen hittas inte i texten: rutan vid listan.
      const li = lista?.querySelector(`[data-mk="${id}"]`);
      if (li) placera(r, li.getBoundingClientRect());
    }
  }
  /** Markeringens fält utan det som bara hör till sidan. */
  const bara = (m: Markering): Omit<Markering, 'andring'> => ({ id: m.id, farg: m.farg, citat: m.citat, fore: m.fore, efter: m.efter, rubrik: m.rubrik, kommentar: m.kommentar, avgorande: m.avgorande, bolag: m.bolag });

  rot.addEventListener('click', (e) => {
    const t = e.target instanceof Element ? e.target : null;
    const mk = t?.closest<HTMLElement>('mark.mk');
    if (!mk || t?.closest('a, button, img')) return;
    if (String(window.getSelection() ?? '').trim()) return;
    e.preventDefault();
    oppna(mk.dataset.mk!);
  });
  document.addEventListener('click', (e) => {
    if (!ruta) return;
    const t = e.target instanceof Element ? e.target : null;
    // En knapp i rutan kan just ha ersatt rutan med en ny (Kommentera, en annan färg) – den gamla är då lös från sidan.
    // Verktygsradens Kommentera öppnar rutan i samma klick – det klicket ska inte stänga den igen.
    if (t && (t.closest('.mk-ruta') || t.closest('.mk-verktyg') || t.closest('mark.mk') || t.closest('[data-mk-visa]'))) return;
    stangRuta();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      stangRuta();
      verktyg.hidden = true;
    }
  });

  // Listan: ett tryck på texten visar markeringen på sidan.
  lista?.addEventListener('click', (e) => {
    const k = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-mk-visa]') : null;
    if (!k) return;
    visa(k.dataset.mkVisa!);
  });
  function visa(id: string) {
    const delar = hittade.get(id);
    if (!delar?.length) {
      oppna(id);
      return;
    }
    delar[0].scrollIntoView({ block: 'center', behavior: 'smooth' });
    for (const d of delar) d.classList.add('mk--blink');
    window.setTimeout(() => {
      for (const d of delar) d.classList.remove('mk--blink');
      oppna(id);
    }, 900);
  }

  rita();
  visaStatus();
  // Ändringar som inte kom fram förra gången skickas nu.
  if ((lokal()[SIDA]?.ops ?? []).some((o) => !o.skickad)) planera(4000);
  // Länk direkt till en markering: /forstudie/…/#mk-… – när texten den står i väntar (originalet som PDF), när texten
  // kommit.
  let lankad = location.hash.startsWith('#mk-') ? decodeURIComponent(location.hash.slice(1)) : '';
  const visaLankad = () => {
    if (!lankad || (!hittade.has(lankad) && rot.querySelector('[data-markera-vantar]'))) return;
    const id = lankad;
    lankad = '';
    visa(id);
  };
  if (lankad) window.setTimeout(visaLankad, 300);
  // Text som kommit efter att sidan laddats (eller bytts mot en annan vy av samma text): markeringarna ritas om. En
  // öppen ruta står kvar – en kommentar kan vara på väg.
  document.addEventListener('markera:texten-andrad', () => {
    rita();
    if (lankad) window.setTimeout(visaLankad, 50);
  });

  return {
    sida: SIDA,
    titel: data.titel,
    bolag: data.bolag,
    aktuella: () => iOrdning(aktuella().per).map((m) => ({ ...m, hittad: hittade.has(m.id) })),
    svar: (id) => data.svar?.[id],
    bolagNamn,
  };
}
