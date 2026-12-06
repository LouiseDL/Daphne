// Originalet på rapportsidan (/rapportlasning/<id>/, src/components/vy/RapportVy.astro): bolagets rapport och
// presentation som de ser ut i PDF:en, med texten att markera och kommentera som all annan text på sajten.
//
// PDF:en hämtas genom Workern (GET /api/originalet – bara dokumenten i sajtens förteckning, sparade i Cloudflares cache;
// SEC:s HTML-rapporter gör Workern till PDF första gången och sparar i KV, data-rl-format="html" på sektionen)
// och ritas med PDF.js (pdfjs-dist, varianten legacy, som också går i Safari ett par år tillbaka): varje sida som en
// bild (canvas) med PDF.js textlager ovanpå – genomskinlig text på samma plats som i PDF:en – så att ett urval öppnar
// markeringarnas verktygsrad och de sparade markeringarna läggs på sin plats på sidan (src/lib/markera.ts, som ritar om
// dem vid händelsen markera:texten-andrad när textlagren är klara). Textlagren ritas för alla sidor direkt – de behövs
// för att hitta markeringarna – men bilderna bara för sidorna nära det man läser; de längre bort släpps, så att minnet
// räcker på mobilen. Sidorna fyller lässpaltens bredd och ritas om när den ändras.
//
// Bara en av vyerna – PDF:en eller texten ur PDF:en (rapportdokument/) – står i behållaren som markeras, så att
// markeringarna aldrig läggs i en dold kopia: texten väntar annars utanför ([data-rl-parkering]). Knappen Visa som text /
// Visa som PDF växlar, och valet sparas i webbläsaren per slag (rapport, presentation). Går originalet inte att hämta
// visas texten med en rad om varför. PDF:en av sidan och utskriften (src/lib/pdf.ts) tar texten: händelserna pdf:fore
// och pdf:efter byter till texten och tillbaka.
//
// En ny markering i PDF:en får sidan och avsnittet ur PDF:ens egen innehållsförteckning som rubrik ("Sida 4 – CEO
// comment"; "Bild 3" i en presentation) – svaret på markera:rubrik.
import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from 'pdfjs-dist/legacy/build/pdf.mjs';
import arbetaren from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

type Pdfjs = typeof import('pdfjs-dist/legacy/build/pdf.mjs');
type Slag = 'rapport' | 'presentation';
type Vy = 'pdf' | 'text';
type Original = {
  vy: () => Vy;
  visa: (vy: Vy, val?: { spara?: boolean; tyst?: boolean }) => void;
  /** Den första hämtningen är klar (eller blev aldrig av) – nästa dokument på sidan hämtas sedan. */
  klar: Promise<void>;
};
type Sida = {
  nr: number;
  el: HTMLElement;
  bild: HTMLElement;
  lager: HTMLElement;
  sida: PDFPageProxy;
  /** Sidans bredd i CSS-pixlar vid skala 1, med sidans egen rotation. */
  bredd: number;
  skala: number;
  canvas: HTMLCanvasElement | null;
  ritadSkala: number;
  /** Pixeltätheten bilden ritades för – skärmens, gånger nypzoomen; bilden ritas om när den ändras. */
  ritadTathet: number;
  uppgift: RenderTask | null;
  /** Inom NARA från det man läser – då ska bilden finnas. */
  nara: boolean;
  /** Avsnitten ur PDF:ens innehållsförteckning som börjar på sidan: var (andel av sidans höjd) och namnet. */
  rubriker: { y: number; titel: string }[];
};

/** Valet Visa som text / Visa som PDF per slag, i webbläsaren. */
const LAGRING = 'noterat-rapportvy';
/** PDF.js datafiler – typsnitten, CMap-tabellerna, wasm-avkodarna och färgprofilen – kopieras ur pdfjs-dist till
 *  dist/pdfjs/ vid bygget (astro.config.mjs). */
export const RESURSER = '/pdfjs/';
const resurser = () => RESURSER;
/** Sidbilderna ritas inom så här långt från skärmen (en dryg skärmhöjd åt vardera hållet); de utanför släpps. */
const NARA = '120% 0px';
/** Högst så många bildpunkter i en sidbild – iPhone och iPad orkar inte hur stora bilder som helst; en dator mer, så att
 *  sidorna står skarpa också när man zoomar in långt. */
const MAX_PUNKTER_PEK = 6_000_000;
const MAX_PUNKTER_DATOR = 20_000_000;
export const maxPunkter = () => (matchMedia('(pointer: coarse)').matches ? MAX_PUNKTER_PEK : MAX_PUNKTER_DATOR);

/** Workerns förklaring när originalet inte går att få (en hel mening, visas som den är). */
class Besked extends Error {}

const andrad = () => document.dispatchEvent(new CustomEvent('markera:texten-andrad'));
const innehall = () => window.dispatchEvent(new Event('innehall:uppdatera'));
const mb = (byte: number) => `${(byte / 1048576).toLocaleString('sv-SE', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} MB`;
const div = (klass: string) => Object.assign(document.createElement('div'), { className: klass });

// ---------------------------------------------------------------- PDF.js

let biblioteket: Promise<Pdfjs> | null = null;
/** PDF.js laddas först när en PDF ska visas (en egen fil, och arbetaren i en egen tråd). Också för bilderna ur källorna
 *  i förstudierna (src/lib/kallbilder.ts), som delar urvalshjälpen och textlagrens efterbehandling härifrån. */
export function pdfjs(): Promise<Pdfjs> {
  biblioteket ??= import('pdfjs-dist/legacy/build/pdf.mjs').then(
    (m) => {
      m.GlobalWorkerOptions.workerSrc = arbetaren;
      return m;
    },
    (e: unknown) => {
      biblioteket = null;
      throw e;
    },
  );
  return biblioteket;
}

// ---------------------------------------------------------------- Valet i webbläsaren

function lasVal(): Partial<Record<Slag, Vy>> {
  try {
    const v = JSON.parse(localStorage.getItem(LAGRING) ?? '{}') as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Partial<Record<Slag, Vy>>) : {};
  } catch {
    return {};
  }
}
function sparaVal(slag: Slag, vy: Vy) {
  try {
    const v = lasVal();
    v[slag] = vy;
    localStorage.setItem(LAGRING, JSON.stringify(v));
  } catch {
    /* privat läge eller full lagring – valet gäller tills sidan laddas om */
  }
}

// ---------------------------------------------------------------- Urvalet i textlagren

// PDF.js knep (TextLayerBuilder i pdfjs-dist/web/pdf_viewer.mjs): ett tomt block sist i varje textlager
// (endOfContent) flyttas under urvalet till platsen där det slutar, så att ett urval som dras ut i tom yta på sidan
// inte tar med resten av sidans text – i Safari och äldre Chrome. Firefox och nya Chrome klarar det själva.
const lagren = new Map<HTMLElement, HTMLElement>();
let urvalStartat = false;
export function urvalsHjalp() {
  if (urvalStartat) return;
  urvalStartat = true;
  let nere = false;
  let fore: Range | null = null;
  let klararSjalv: boolean | undefined;
  const aterstall = (slut: HTMLElement, lager: HTMLElement) => {
    if (lager.lastChild === slut && !lager.classList.contains('selecting')) return;
    lager.append(slut);
    slut.style.width = '';
    slut.style.height = '';
    slut.style.userSelect = '';
    lager.classList.remove('selecting');
  };
  const alla = () => lagren.forEach(aterstall);
  document.addEventListener('pointerdown', () => (nere = true));
  document.addEventListener('pointerup', () => {
    nere = false;
    alla();
  });
  window.addEventListener('blur', () => {
    nere = false;
    alla();
  });
  document.addEventListener('keyup', () => {
    if (!nere) alla();
  });
  document.addEventListener('selectionchange', () => {
    const sel = document.getSelection();
    if (!sel || sel.rangeCount === 0) {
      alla();
      return;
    }
    const aktiva = new Set<HTMLElement>();
    for (let i = 0; i < sel.rangeCount; i++) {
      const r = sel.getRangeAt(i);
      for (const l of lagren.keys()) if (!aktiva.has(l) && r.intersectsNode(l)) aktiva.add(l);
    }
    for (const [l, slut] of lagren) {
      if (aktiva.has(l)) l.classList.add('selecting');
      else aterstall(slut, l);
    }
    if (!aktiva.size) return;
    if (klararSjalv === undefined) {
      const forsta = lagren.keys().next().value;
      klararSjalv = !!forsta && getComputedStyle(forsta).getPropertyValue('-moz-user-select') === 'none';
      if (!klararSjalv) {
        const m = /\bChrome\/(\d+)\b/.exec(navigator.userAgent);
        klararSjalv = !!m && Number(m[1]) >= 148;
      }
    }
    if (klararSjalv) return;
    const r = sel.getRangeAt(0);
    const borjan = !!fore && (r.compareBoundaryPoints(Range.END_TO_END, fore) === 0 || r.compareBoundaryPoints(Range.START_TO_END, fore) === 0);
    let ankare: Node | null = borjan ? r.startContainer : r.endContainer;
    if (ankare.nodeType === Node.TEXT_NODE) ankare = ankare.parentNode;
    // Inne i en överstrykning (mark.mk) gäller textraden den står i.
    if (ankare instanceof Element && ankare.matches('mark.mk')) ankare = ankare.parentNode;
    if (!borjan && r.endOffset === 0) {
      do {
        while (ankare && !ankare.previousSibling) ankare = ankare.parentNode;
        ankare = ankare?.previousSibling ?? null;
      } while (ankare && !ankare.childNodes.length);
    }
    const lager = ankare?.parentElement?.closest<HTMLElement>('.textLayer');
    const slut = lager ? lagren.get(lager) : undefined;
    if (ankare && lager && slut && ankare.parentElement) {
      slut.style.width = lager.style.width;
      slut.style.height = lager.style.height;
      slut.style.userSelect = 'text';
      ankare.parentElement.insertBefore(slut, borjan ? ankare : ankare.nextSibling);
    }
    fore = r.cloneRange();
  });
}

/** Textlagret färdigt: radbrytningarna (<br>) får en radbrytning i texten efter sig, så att ett citat över två rader
 *  inte skrivs ihop ("…grew by" + "10 %"), och sidan slutar med en – nästa sidas text börjar på ett nytt ord. Sist
 *  blocket för urvalet (endOfContent). */
export function efterTextlager(lager: HTMLElement) {
  for (const br of lager.querySelectorAll('br')) br.after(document.createTextNode('\n'));
  lager.append(document.createTextNode('\n'));
  const slut = div('endOfContent');
  lager.append(slut);
  lager.addEventListener('mousedown', () => lager.classList.add('selecting'));
  lagren.set(lager, slut);
}

// ---------------------------------------------------------------- Hämtningen

/** Svaret läst till slut, med hur långt det kommit (totalt: Content-Length, annars uppskattningen ur förteckningen). */
async function lasAllt(r: Response, uppskattat: number, forlopp: (las: number, totalt: number) => void): Promise<Uint8Array> {
  const totalt = Number(r.headers.get('Content-Length')) || uppskattat;
  if (!r.body) return new Uint8Array(await r.arrayBuffer());
  const lasare = r.body.getReader();
  const delar: Uint8Array[] = [];
  let las = 0;
  let senast = 0;
  for (;;) {
    const { done, value } = await lasare.read();
    if (done) break;
    delar.push(value);
    las += value.byteLength;
    const nu = performance.now();
    if (nu - senast > 100) {
      senast = nu;
      forlopp(las, totalt && Math.max(totalt, las));
    }
  }
  const ut = new Uint8Array(las);
  let i = 0;
  for (const d of delar) {
    ut.set(d, i);
    i += d.byteLength;
  }
  return ut;
}

/** Statusraden medan originalet hämtas och öppnas: en rad text och en förloppsstapel. */
function statusRad(forsta = 'Hämtar originalet …') {
  const el = div('rl-pdf-status meta sans');
  el.dataset.ejMarkera = '';
  el.setAttribute('role', 'status');
  const text = Object.assign(document.createElement('p'), { textContent: forsta });
  const stapel = document.createElement('progress');
  stapel.max = 1;
  el.append(text, stapel);
  return {
    el,
    text: (t: string) => (text.textContent = t),
    andel: (a: number | null) => (a === null ? stapel.removeAttribute('value') : (stapel.value = Math.min(1, a))),
  };
}

// ---------------------------------------------------------------- Ett dokument

function dokument(sektion: HTMLElement, parkering: HTMLElement, fore: Promise<unknown>): Original | null {
  const id = sektion.dataset.rlDok ?? '';
  const slag: Slag = sektion.dataset.rlSlag === 'presentation' ? 'presentation' : 'rapport';
  const plats = sektion.querySelector<HTMLElement>('[data-rl-vy]');
  const pdfEl = sektion.querySelector<HTMLElement>('[data-rl-pdf]');
  const textEl = parkering.querySelector<HTMLElement>(`[data-rl-text="${CSS.escape(id)}"]`) ?? sektion.querySelector<HTMLElement>(`[data-rl-text="${CSS.escape(id)}"]`);
  const knapp = sektion.querySelector<HTMLButtonElement>('[data-rl-vaxla]');
  const felRad = sektion.querySelector<HTMLElement>('[data-rl-fel]');
  const om = [...sektion.querySelectorAll<HTMLElement>('[data-rl-om]')];
  if (!id || !plats || !pdfEl || !textEl) return null;

  let vy: Vy = 'pdf';
  let laddning: Promise<void> | null = null;
  let sidor: Sida[] = [];
  // Dokumenten på sidan hämtas ett i taget, rapporten först (presentationen först när adressen pekar dit): det första
  // går fortare att läsa när det inte delar förbindelsen med det andra.
  let vantaPa: Promise<unknown> | null = fore;
  let forstaKlar: (() => void) | null = null;
  const klar = new Promise<void>((ok) => (forstaKlar = ok));
  const markeraKlar = () => {
    forstaKlar?.();
    forstaKlar = null;
  };

  function visa(ny: Vy, { spara = false, tyst = false }: { spara?: boolean; tyst?: boolean } = {}) {
    if (ny === 'text') plats!.replaceChildren(textEl!);
    else {
      parkering.append(textEl!);
      plats!.replaceChildren(pdfEl!);
    }
    vy = ny;
    sektion.dataset.rlVisas = ny;
    if (knapp) {
      knapp.textContent = ny === 'pdf' ? 'Visa som text' : 'Visa som PDF';
      knapp.title = ny === 'pdf' ? 'Texten ur PDF:en i stället för sidorna' : 'Sidorna som i originalet';
      knapp.hidden = false;
    }
    for (const e of om) e.hidden = e.dataset.rlOm !== ny;
    if (spara) sparaVal(slag, ny);
    if (ny === 'pdf') {
      if (felRad) felRad.hidden = true;
      laddning ??= ladda().catch(fel).finally(markeraKlar);
    }
    if (!tyst) {
      andrad();
      innehall();
    }
  }

  function fel(e: unknown) {
    laddning = null;
    pdfEl!.removeAttribute('data-markera-vantar');
    pdfEl!.replaceChildren();
    if (felRad) {
      // Workerns besked är hela meningar; PDF.js och nätet får en.
      const m = (e as Error)?.message || 'okänt fel';
      felRad.textContent = `${e instanceof Besked ? m : `Originalet gick inte att visa (${m.replace(/\.$/, '')}).`} Här är texten ur dokumentet – Visa som PDF försöker igen.`;
      felRad.hidden = false;
    }
    if (vy === 'pdf') visa('text');
  }

  async function ladda() {
    pdfEl!.setAttribute('data-markera-vantar', '');
    // SEC:s HTML-dokument görs till PDF av Workern första gången (några sekunder); sedan kommer det ur KV.
    const status = statusRad(sektion.dataset.rlFormat === 'html' ? 'Hämtar originalet – första gången görs SEC:s dokument till PDF, det tar några sekunder …' : undefined);
    pdfEl!.replaceChildren(status.el);
    if (vantaPa) {
      const v = vantaPa;
      vantaPa = null;
      await v.catch(() => undefined);
    }
    let r: Response;
    try {
      r = await fetch(`${sektion.dataset.rlApi || '/api/originalet'}?dok=${encodeURIComponent(id)}&v=${encodeURIComponent(sektion.dataset.rlV ?? '')}`, { credentials: 'same-origin' });
    } catch {
      throw new Error('anropet till sajten gick inte fram');
    }
    if (!r.ok) {
      const j = (await r.json().catch(() => ({}))) as { fel?: string };
      throw j.fel ? new Besked(j.fel) : new Error(`sajten svarade ${r.status}`);
    }
    const data = await lasAllt(r, Number(sektion.dataset.rlStorlek || 0) * 1048576, (las, totalt) => {
      status.text(`Hämtar originalet … ${mb(las)}${totalt ? ` av ${mb(totalt)}` : ''}`);
      status.andel(totalt ? las / totalt : null);
    });
    status.text('Öppnar PDF:en …');
    status.andel(null);
    const lib = await pdfjs();
    const doc = await lib.getDocument({
      data,
      cMapUrl: `${resurser()}cmaps/`,
      cMapPacked: true,
      standardFontDataUrl: `${resurser()}standard_fonts/`,
      wasmUrl: `${resurser()}wasm/`,
      iccUrl: `${resurser()}iccs/`,
      enableXfa: false,
    }).promise;
    await visaSidorna(lib, doc);
  }

  async function visaSidorna(lib: Pdfjs, doc: PDFDocumentProxy) {
    const nya: Sida[] = [];
    for (let nr = 1; nr <= doc.numPages; nr++) {
      const sida = await doc.getPage(nr);
      const vp = sida.getViewport({ scale: 1 });
      const el = div('rl-pdf-sida');
      el.dataset.sida = String(nr);
      el.style.aspectRatio = `${vp.width} / ${vp.height}`;
      el.style.setProperty('--user-unit', String(vp.userUnit || 1));
      const bild = div('rl-pdf-bild');
      bild.setAttribute('aria-hidden', 'true');
      // Textlagret läggs på sidan först när det är färdigt (se nedan).
      const lager = div('textLayer');
      el.append(bild);
      nya.push({ nr, el, bild, lager, sida, bredd: vp.width, skala: 1, canvas: null, ritadSkala: 0, ritadTathet: 0, uppgift: null, nara: false, rubriker: [] });
    }
    sidor = nya;

    // Bredden: lässpaltens (platsen står alltid kvar på sidan, också när texten visas).
    let bredd = 0;
    const skala = () => {
      const b = plats!.clientWidth;
      if (!b || Math.abs(b - bredd) < 0.5) return false;
      bredd = b;
      for (const s of sidor) {
        s.skala = b / s.bredd;
        s.el.style.setProperty('--scale-factor', String(s.skala));
      }
      return true;
    };
    skala();
    pdfEl!.replaceChildren(...sidor.map((s) => s.el));
    if (vy === 'pdf') innehall();

    // Bilderna: en i taget, den närmast mitten av skärmen först.
    const ko = new Set<Sida>();
    let ritar = false;
    const nolla = (c: HTMLCanvasElement) => {
      c.width = 0;
      c.height = 0;
      c.remove();
    };
    const slapp = (s: Sida) => {
      s.uppgift?.cancel();
      s.uppgift = null;
      if (s.canvas) {
        nolla(s.canvas);
        s.canvas = null;
        s.ritadSkala = 0;
        s.ritadTathet = 0;
      }
    };
    // Medan textlagren ritas tar bilderna bara sidorna på skärmen – sidbilderna ritas i webbläsarens huvudtråd och
    // skulle annars hålla tillbaka textlagren (och markeringarna) på en långsam mobil.
    let textKlar = false;
    const narmast = () => {
      let bast: Sida | null = null;
      let avstand = Infinity;
      const mitt = window.innerHeight / 2;
      for (const s of ko) {
        const r = s.el.getBoundingClientRect();
        if (!textKlar && (r.bottom < 0 || r.top > window.innerHeight)) continue;
        const a = Math.abs((r.top + r.bottom) / 2 - mitt);
        if (a < avstand) {
          avstand = a;
          bast = s;
        }
      }
      return bast;
    };
    // Skärpan: en bildpunkt i sidbilden per bildpunkt på skärmen. Skärmens pixeltäthet ändras med webbläsarens zoom
    // (Ctrl +) och när fönstret flyttas till en annan skärm; nypzoom (pekplattan, iPad) förstorar sidorna utan att ändra
    // den – då räknas zoomen in för sidorna i den förstorade delen. Lite mer på en smal skärm, där man nyper mest.
    const tathet = (s: Sida) => {
      const vv = window.visualViewport;
      let zoom = 1;
      if (vv && vv.scale > 1.05) {
        const r = s.el.getBoundingClientRect();
        if (r.right > vv.offsetLeft && r.left < vv.offsetLeft + vv.width && r.bottom > vv.offsetTop && r.top < vv.offsetTop + vv.height) zoom = vv.scale;
      }
      return (window.devicePixelRatio || 1) * zoom * (bredd < 560 ? 1.25 : 1);
    };
    async function rita(s: Sida) {
      const sk = s.skala;
      if (!s.nara || !sk) return;
      const t = tathet(s);
      if (s.canvas && Math.abs(s.ritadSkala - sk) / sk < 0.02 && Math.abs(s.ritadTathet - t) / t < 0.08) return;
      const vp = s.sida.getViewport({ scale: sk });
      // Aldrig fler bildpunkter än maxPunkter – en mycket stor nypzoom får nöja sig med det.
      let k = t;
      const yta = vp.width * vp.height * k * k;
      const max = maxPunkter();
      if (yta > max) k *= Math.sqrt(max / yta);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(vp.width * k));
      canvas.height = Math.max(1, Math.round(vp.height * k));
      const uppgift = s.sida.render({ canvas, viewport: vp, transform: k === 1 ? undefined : [k, 0, 0, k, 0, 0] });
      s.uppgift = uppgift;
      try {
        await uppgift.promise;
      } catch (e) {
        nolla(canvas);
        throw e;
      } finally {
        if (s.uppgift === uppgift) s.uppgift = null;
      }
      if (!s.nara) return nolla(canvas);
      if (s.canvas) nolla(s.canvas);
      s.bild.replaceChildren(canvas);
      s.canvas = canvas;
      s.ritadSkala = sk;
      s.ritadTathet = t;
    }
    async function nasta() {
      if (ritar) return;
      const s = narmast();
      if (!s) return;
      ko.delete(s);
      ritar = true;
      try {
        await rita(s);
      } catch (e) {
        if (!(e instanceof lib.RenderingCancelledException)) console.warn(`Originalet: sidan ${s.nr} gick inte att rita.`, e);
      } finally {
        ritar = false;
        void nasta();
      }
    }
    const perEl = new Map(sidor.map((s) => [s.el, s] as const));
    const io = new IntersectionObserver(
      (poster) => {
        for (const p of poster) {
          const s = perEl.get(p.target as HTMLElement);
          if (!s) continue;
          s.nara = p.isIntersecting;
          if (s.nara) ko.add(s);
          else {
            ko.delete(s);
            slapp(s);
          }
        }
        void nasta();
      },
      { rootMargin: NARA },
    );
    for (const s of sidor) io.observe(s.el);
    // Medan bara sidorna på skärmen ritas: en sida som rullas in på skärmen ritas direkt.
    const vidRullning = () => void nasta();
    window.addEventListener('scroll', vidRullning, { passive: true });
    // Lässpalten ändrar bredd (fönstret, mobilen vänds, webbläsarens zoom): textlagren följer med av sig själva
    // (--scale-factor); bilderna ritas om, de närmaste först.
    let omRitning = 0;
    new ResizeObserver(() => {
      if (!skala()) return;
      clearTimeout(omRitning);
      omRitning = window.setTimeout(() => {
        for (const s of sidor) if (s.nara) ko.add(s);
        void nasta();
      }, 200);
    }).observe(plats!);
    // Zoomen: webbläsarens zoom ändrar pixeltätheten – ofta utan att spalten ändrar bredd – och nypzoom den synliga delen.
    // Sidorna nära det man läser ritas om, skarpare (eller med färre bildpunkter när man zoomar ut igen).
    let omSkarpa = 0;
    const skarpa = () => {
      clearTimeout(omSkarpa);
      omSkarpa = window.setTimeout(() => {
        for (const s of sidor) if (s.nara) ko.add(s);
        void nasta();
      }, 250);
    };
    window.addEventListener('resize', skarpa);
    window.visualViewport?.addEventListener('resize', skarpa);
    window.visualViewport?.addEventListener('scroll', () => {
      if ((window.visualViewport?.scale ?? 1) > 1.05) skarpa();
    });
    const nyTathet = () =>
      matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`).addEventListener(
        'change',
        () => {
          skarpa();
          nyTathet();
        },
        { once: true },
      );
    nyTathet();

    // Innehållsförteckningen i PDF:en ger rubrikerna till nya markeringar – medan textlagren ritas.
    void rubrikerUrInnehall(doc, sidor);

    // Textlagren, sida för sida; bilderna på skärmen ritas emellan. Varje lager byggs utanför sidan och läggs dit när
    // det är klart: PDF.js mäter varje textrad med typsnittet i en canvas, och med raderna redan på sidan räknar
    // webbläsaren om sidans stil vid varje mätning (sekunder för en rapport). Markeringarna ritas om en gång i sekunden
    // medan lagren kommer – de på de första sidorna syns innan hela rapporten lästs – och en sista gång när alla är klara.
    let senast = performance.now();
    for (const s of sidor) {
      try {
        const tl = new lib.TextLayer({ textContentSource: s.sida.streamTextContent(), container: s.lager, viewport: s.sida.getViewport({ scale: s.skala || 1 }) });
        await tl.render();
      } catch (e) {
        console.warn(`Originalet: texten på sidan ${s.nr} gick inte att läsa.`, e);
      }
      efterTextlager(s.lager);
      s.el.append(s.lager);
      if (vy === 'pdf' && performance.now() - senast > 1000) {
        senast = performance.now();
        andrad();
      }
    }
    pdfEl!.removeAttribute('data-markera-vantar');
    textKlar = true;
    window.removeEventListener('scroll', vidRullning);
    void nasta();
    if (vy === 'pdf') andrad();
  }

  // Rubriken till en ny markering i PDF:en (markera.ts frågar med markera:rubrik): sidan, och det senaste avsnittet i
  // PDF:ens innehållsförteckning före platsen – på samma sida ovanför, eller på en sida före.
  pdfEl.addEventListener('markera:rubrik', (e) => {
    const svar = (e as CustomEvent<{ rubrik: string }>).detail;
    const t = e.target instanceof Element ? e.target : null;
    const el = t?.closest<HTMLElement>('.rl-pdf-sida');
    const s = el ? sidor[Number(el.dataset.sida) - 1] : undefined;
    if (!svar || !t || !s) return;
    const rad = t.closest<HTMLElement>('.textLayer > span');
    const y = rad ? (parseFloat(rad.style.top) || 0) / 100 : 0;
    let titel = '';
    for (let i = s.nr - 1; i >= 0 && !titel; i--) {
      const r = sidor[i].rubriker;
      for (let k = r.length - 1; k >= 0; k--) {
        if (i < s.nr - 1 || r[k].y <= y + 0.005) {
          titel = r[k].titel;
          break;
        }
      }
    }
    const namn = slag === 'presentation' ? `Bild ${s.nr}` : `Sida ${s.nr}`;
    svar.rubrik = titel ? `${namn} – ${titel}` : namn;
  });

  knapp?.addEventListener('click', () => visa(vy === 'pdf' ? 'text' : 'pdf', { spara: true }));
  const valt = lasVal()[slag] === 'text' ? 'text' : 'pdf';
  // Med texten vald byts vyn innan markeringarna hittats första gången – de ritas om.
  visa(valt, { tyst: valt === 'pdf' });
  if (valt === 'text') {
    vantaPa = null;
    markeraKlar();
  }
  return { vy: () => vy, visa, klar };
}

/** Avsnitten i PDF:ens innehållsförteckning (bokmärkena): vilken sida och var på sidan vart och ett börjar. */
async function rubrikerUrInnehall(doc: PDFDocumentProxy, sidor: Sida[]) {
  type Post = Awaited<ReturnType<PDFDocumentProxy['getOutline']>>[number];
  let poster: Post[] | null = null;
  try {
    poster = await doc.getOutline();
  } catch {
    return;
  }
  if (!poster?.length) return;
  const platt: { titel: string; dest: Post['dest'] }[] = [];
  const ga = (lista: Post[], djup: number) => {
    for (const p of lista) {
      if (platt.length >= 400) return;
      if (p.dest) platt.push({ titel: p.title, dest: p.dest });
      if (p.items?.length && djup < 5) ga(p.items as Post[], djup + 1);
    }
  };
  ga(poster, 0);
  for (const { titel, dest } of platt) {
    try {
      const d = typeof dest === 'string' ? await doc.getDestination(dest) : dest;
      if (!Array.isArray(d) || !d.length) continue;
      const ref = d[0] as unknown;
      const index = typeof ref === 'number' ? ref : ref && typeof ref === 'object' ? await doc.getPageIndex(ref as Parameters<PDFDocumentProxy['getPageIndex']>[0]) : -1;
      const s = sidor[index];
      const namn = String(titel ?? '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 120);
      if (!s || !namn) continue;
      const typ = (d[1] as { name?: string } | undefined)?.name;
      const topp = typ === 'XYZ' ? d[3] : typ === 'FitH' || typ === 'FitBH' ? d[2] : typ === 'FitR' ? d[5] : null;
      let y = 0;
      if (typeof topp === 'number') {
        const vp = s.sida.getViewport({ scale: 1 });
        y = Math.min(1, Math.max(0, vp.convertToViewportPoint(0, topp)[1] / vp.height));
      }
      s.rubriker.push({ y, titel: namn });
    } catch {
      /* en trasig länk i innehållsförteckningen hoppas över */
    }
  }
  for (const s of sidor) s.rubriker.sort((a, b) => a.y - b.y);
}

/** Ankaret i adressen (#presentationen från ikonen i tabellen, #rapporten, #mina, #pdf-…) hålls kvar överst i bild tills
 *  jag själv rullar, trycker eller skriver: webbläsaren hoppar dit när sidan laddas, men då är sidan ännu för kort för att
 *  nå dit, och när originalen ovanför ritas växer de och skjuter ankaret nedåt. Varje gång sidan ändrar höjd rullas
 *  ankaret fram igen – högst en halv minut, och på nytt när jag väljer ett avsnitt i sidan (hashchange). */
function hallAnkaret() {
  const HANDELSER = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;
  let sluta: (() => void) | null = null;
  const hall = () => {
    sluta?.();
    const id = decodeURIComponent(location.hash.slice(1));
    const mal = id ? document.getElementById(id) : null;
    if (!mal || typeof ResizeObserver === 'undefined') return;
    const fram = () => {
      const topp = mal.getBoundingClientRect().top;
      if (topp >= -2 && topp <= 40) return;
      mal.scrollIntoView({ block: 'start' });
    };
    const ro = new ResizeObserver(fram);
    const avbryt = () => sluta?.();
    const tid = setTimeout(avbryt, 30_000);
    sluta = () => {
      ro.disconnect();
      clearTimeout(tid);
      for (const h of HANDELSER) removeEventListener(h, avbryt, true);
      sluta = null;
    };
    for (const h of HANDELSER) addEventListener(h, avbryt, { capture: true, passive: true });
    ro.observe(document.body);
    fram();
  };
  addEventListener('hashchange', () => setTimeout(hall, 0));
  hall();
}

/** Rapportsidans original ([data-rl-dok], ett per PDF-dokument): PDF:en eller texten, och knappen som växlar. */
export function startaOriginalen() {
  hallAnkaret();
  const parkering = document.querySelector<HTMLElement>('[data-rl-parkering]');
  if (!parkering) return;
  const original: Original[] = [];
  let fore: Promise<unknown> = Promise.resolve();
  // Dokumentet adressen pekar på (#presentationen när jag tryckt på presentationsikonen i tabellen) hämtas först – det är
  // det jag vill läsa; de andra i sidans ordning.
  const mal = decodeURIComponent(location.hash.slice(1));
  const sektioner = [...document.querySelectorAll<HTMLElement>('[data-rl-dok]')];
  sektioner.sort((a, b) => Number(b.id === mal) - Number(a.id === mal));
  for (const s of sektioner) {
    const o = dokument(s, parkering, fore);
    if (!o) continue;
    original.push(o);
    fore = o.klar;
  }
  if (!original.length) return;
  urvalsHjalp();
  // PDF:en av sidan och utskriften (src/lib/pdf.ts): texten i stället för sidbilderna medan de görs.
  let tillbaka: Original[] = [];
  document.addEventListener('pdf:fore', () => {
    tillbaka = original.filter((o) => o.vy() === 'pdf');
    for (const o of tillbaka) o.visa('text', { tyst: true });
    if (tillbaka.length) andrad();
  });
  document.addEventListener('pdf:efter', () => {
    const t = tillbaka;
    tillbaka = [];
    for (const o of t) o.visa('pdf', { tyst: true });
    if (t.length) andrad();
  });
}
