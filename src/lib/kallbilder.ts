// Bilderna ur källorna i förstudierna (prompter/forstudie.md, "Bilder ur källorna"): en sida ur bolagets presentation,
// årsredovisning eller kapitalmarknadsdag visas som originalet – PDF-sidan ritad med PDF.js, med texten att markera och
// kommentera ovanpå, som rapportsidans original (src/lib/originalet.ts, som den delar PDF.js och urvalshjälpen med).
// Bygget ger <img> attributet data-original när originalsidan (.pdf, samma namn) ligger bredvid bilden
// (src/lib/loader.ts, originalsidor) – scripts/presentationsbilder.py sparar båda. Graferna, analyshusens sidor (bara
// bild) och äldre bilder står som vanliga bilder.
//
// Bilden står kvar under originalet i en ram (.kallbild): den syns tills sidan ritats, när originalsidan inte går att
// läsa, och i PDF:en av sidan och utskriften – kopian där tar bort canvas och .ej-utskrift (src/lib/pdf.ts), alltså
// sidbilden och textlagret. Textlagren läses för alla bilder direkt – markeringarna hittas i dem – medan sidbilderna
// ritas när de närmar sig skärmen och släpps när de är långt bort. Medan textlagret väntar har ramen
// [data-markera-vantar]; när det kommit skickas markera:texten-andrad, och markeringarna ritas om (src/lib/markera.ts).
// En ny markering i en bild får rubriken den står under och bildens namn (markera:rubrik). Knappen ⤢ i hörnet visar
// bilden större (Base.astro, data-bild) – ett tryck på själva sidan är till för att markera.
import type { PDFPageProxy, RenderTask } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { pdfjs, efterTextlager, urvalsHjalp, RESURSER, maxPunkter } from './originalet';

type Kallbild = {
  ram: HTMLElement;
  img: HTMLImageElement;
  pdf: string;
  bild: HTMLElement;
  sida: PDFPageProxy | null;
  /** Sidans bredd i CSS-pixlar vid skala 1. */
  bredd: number;
  skala: number;
  canvas: HTMLCanvasElement | null;
  ritadSkala: number;
  ritadTathet: number;
  uppgift: RenderTask | null;
  /** Nära det man läser – då ska sidbilden finnas. */
  nara: boolean;
};

/** Sidbilderna ritas inom så här långt från skärmen; de utanför släpps. */
const NARA = '120% 0px';

const andrad = () => document.dispatchEvent(new CustomEvent('markera:texten-andrad'));
const span = (klass: string) => Object.assign(document.createElement('span'), { className: klass });
const nolla = (c: HTMLCanvasElement) => {
  c.width = 0;
  c.height = 0;
  c.remove();
};

/** Ramen kring en bild med originalsida: bilden, platsen för sidbilden och knappen som visar bilden större. */
function ram(img: HTMLImageElement): Kallbild {
  const r = span('kallbild');
  r.setAttribute('data-markera-vantar', '');
  img.replaceWith(r);
  r.append(img);
  const bild = span('kallbild-bild ej-utskrift');
  bild.setAttribute('aria-hidden', 'true');
  const stor = document.createElement('button');
  stor.type = 'button';
  stor.className = 'kallbild-stor ej-utskrift';
  stor.setAttribute('data-ej-markera', '');
  stor.dataset.bild = img.currentSrc || img.src;
  if (img.alt) stor.dataset.bildText = img.alt;
  stor.title = 'Visa bilden större';
  stor.setAttribute('aria-label', 'Visa bilden större');
  stor.textContent = '⤢';
  r.append(bild, stor);
  // Rubriken till en ny markering i bilden: rubriken bilden står under, och bildens namn.
  r.addEventListener('markera:rubrik', (e) => {
    const svar = (e as CustomEvent<{ rubrik: string }>).detail;
    if (!svar) return;
    let rubrik = '';
    const behallare = r.closest('[data-markera]');
    if (behallare) {
      for (const h of behallare.querySelectorAll('h1, h2, h3, h4')) {
        if (h.compareDocumentPosition(r) & Node.DOCUMENT_POSITION_FOLLOWING) rubrik = (h.textContent ?? '').replace(/\s+/g, ' ').trim();
        else break;
      }
    }
    const namn = img.alt ? `bild: ${img.alt}` : 'bild';
    svar.rubrik = rubrik ? `${rubrik} (${namn})` : namn;
  });
  return { ram: r, img, pdf: img.dataset.original ?? '', bild, sida: null, bredd: 0, skala: 1, canvas: null, ritadSkala: 0, ritadTathet: 0, uppgift: null, nara: false };
}

/** Bilderna med originalsida ([data-original]) i rot: ramarna direkt, sedan originalsidorna en i taget. */
export function startaKallbilder(rot: ParentNode = document) {
  const bilder = [...rot.querySelectorAll<HTMLImageElement>('img[data-original]')].filter((i) => !i.closest('.kallbild')).map(ram);
  if (!bilder.length) return;
  urvalsHjalp();
  void lasAlla(bilder);
}

async function lasAlla(bilder: Kallbild[]) {
  let lib: Awaited<ReturnType<typeof pdfjs>>;
  try {
    lib = await pdfjs();
  } catch (e) {
    console.warn('Bilderna ur källorna: PDF.js gick inte att ladda – bilderna står kvar.', e);
    for (const b of bilder) b.ram.removeAttribute('data-markera-vantar');
    andrad();
    return;
  }

  // Skalan: ramens bredd genom sidans. Textlagret följer med av sig självt (--scale-factor); sidbilden ritas om.
  const skala = (b: Kallbild) => {
    const w = b.ram.clientWidth;
    if (!w || !b.bredd) return false;
    const s = w / b.bredd;
    if (Math.abs(s - b.skala) / s < 0.001 && b.ram.style.getPropertyValue('--scale-factor')) return false;
    b.skala = s;
    b.ram.style.setProperty('--scale-factor', String(s));
    return true;
  };

  // Skärpan: en bildpunkt i sidbilden per bildpunkt på skärmen, också när man zoomar (som originalet.ts).
  const tathet = (b: Kallbild) => {
    const vv = window.visualViewport;
    let zoom = 1;
    if (vv && vv.scale > 1.05) {
      const r = b.ram.getBoundingClientRect();
      if (r.right > vv.offsetLeft && r.left < vv.offsetLeft + vv.width && r.bottom > vv.offsetTop && r.top < vv.offsetTop + vv.height) zoom = vv.scale;
    }
    return (window.devicePixelRatio || 1) * zoom;
  };

  const slapp = (b: Kallbild) => {
    b.uppgift?.cancel();
    b.uppgift = null;
    if (b.canvas) {
      nolla(b.canvas);
      b.canvas = null;
      b.ritadSkala = 0;
      b.ritadTathet = 0;
    }
  };

  async function rita(b: Kallbild) {
    const sk = b.skala;
    if (!b.nara || !sk || !b.sida) return;
    const t = tathet(b);
    if (b.canvas && Math.abs(b.ritadSkala - sk) / sk < 0.02 && Math.abs(b.ritadTathet - t) / t < 0.08) return;
    const vp = b.sida.getViewport({ scale: sk });
    let k = t;
    const yta = vp.width * vp.height * k * k;
    const max = maxPunkter();
    if (yta > max) k *= Math.sqrt(max / yta);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(vp.width * k));
    canvas.height = Math.max(1, Math.round(vp.height * k));
    const uppgift = b.sida.render({ canvas, viewport: vp, transform: k === 1 ? undefined : [k, 0, 0, k, 0, 0] });
    b.uppgift = uppgift;
    try {
      await uppgift.promise;
    } catch (e) {
      nolla(canvas);
      throw e;
    } finally {
      if (b.uppgift === uppgift) b.uppgift = null;
    }
    if (!b.nara) return nolla(canvas);
    if (b.canvas) nolla(b.canvas);
    b.bild.replaceChildren(canvas);
    b.canvas = canvas;
    b.ritadSkala = sk;
    b.ritadTathet = t;
  }

  // Sidbilderna en i taget, den närmast mitten av skärmen först.
  const ko = new Set<Kallbild>();
  let ritar = false;
  const narmast = () => {
    let bast: Kallbild | null = null;
    let avstand = Infinity;
    const mitt = window.innerHeight / 2;
    for (const b of ko) {
      const r = b.ram.getBoundingClientRect();
      const a = Math.abs((r.top + r.bottom) / 2 - mitt);
      if (a < avstand) {
        avstand = a;
        bast = b;
      }
    }
    return bast;
  };
  async function nasta() {
    if (ritar) return;
    const b = narmast();
    if (!b) return;
    ko.delete(b);
    ritar = true;
    try {
      await rita(b);
    } catch (e) {
      if (!(e instanceof lib.RenderingCancelledException)) console.warn(`Bilderna ur källorna: ${b.pdf} gick inte att rita.`, e);
    } finally {
      ritar = false;
      void nasta();
    }
  }
  const perRam = new Map<Element, Kallbild>();
  const io = new IntersectionObserver(
    (poster) => {
      for (const p of poster) {
        const b = perRam.get(p.target);
        if (!b) continue;
        b.nara = p.isIntersecting;
        if (b.nara) ko.add(b);
        else {
          ko.delete(b);
          slapp(b);
        }
      }
      void nasta();
    },
    { rootMargin: NARA },
  );
  let omRitning = 0;
  const ro = new ResizeObserver((poster) => {
    let nagon = false;
    for (const p of poster) {
      const b = perRam.get(p.target);
      if (b && skala(b)) nagon = true;
    }
    if (!nagon) return;
    clearTimeout(omRitning);
    omRitning = window.setTimeout(() => {
      for (const b of perRam.values()) if (b.nara) ko.add(b);
      void nasta();
    }, 200);
  });
  let omSkarpa = 0;
  const skarpa = () => {
    clearTimeout(omSkarpa);
    omSkarpa = window.setTimeout(() => {
      for (const b of perRam.values()) if (b.nara) ko.add(b);
      void nasta();
    }, 250);
  };
  window.addEventListener('resize', skarpa);
  window.visualViewport?.addEventListener('resize', skarpa);
  window.visualViewport?.addEventListener('scroll', () => {
    if ((window.visualViewport?.scale ?? 1) > 1.05) skarpa();
  });

  // Originalsidorna, en i taget: textlagret läggs i ramen när det är färdigt, och sidan börjar bevakas för sidbilden.
  let senast = performance.now();
  for (const b of bilder) {
    try {
      if (!b.pdf) throw new Error('adressen saknas');
      const r = await fetch(b.pdf, { credentials: 'same-origin' });
      if (!r.ok) throw new Error(`sajten svarade ${r.status}`);
      const doc = await lib.getDocument({
        data: new Uint8Array(await r.arrayBuffer()),
        cMapUrl: `${RESURSER}cmaps/`,
        cMapPacked: true,
        standardFontDataUrl: `${RESURSER}standard_fonts/`,
        wasmUrl: `${RESURSER}wasm/`,
        iccUrl: `${RESURSER}iccs/`,
        enableXfa: false,
      }).promise;
      const sida = await doc.getPage(1);
      const vp = sida.getViewport({ scale: 1 });
      b.sida = sida;
      b.bredd = vp.width;
      b.ram.style.aspectRatio = `${vp.width} / ${vp.height}`;
      b.ram.style.setProperty('--user-unit', String(vp.userUnit || 1));
      skala(b);
      const lager = span('textLayer ej-utskrift');
      await new lib.TextLayer({ textContentSource: sida.streamTextContent(), container: lager, viewport: sida.getViewport({ scale: b.skala || 1 }) }).render();
      efterTextlager(lager);
      b.ram.insertBefore(lager, b.ram.querySelector('.kallbild-stor'));
      b.ram.classList.add('kallbild--original');
      perRam.set(b.ram, b);
      io.observe(b.ram);
      ro.observe(b.ram);
    } catch (e) {
      console.warn(`Bilderna ur källorna: originalsidan ${b.pdf} gick inte att läsa – bilden står kvar.`, e);
    } finally {
      b.ram.removeAttribute('data-markera-vantar');
    }
    if (performance.now() - senast > 1000) {
      senast = performance.now();
      andrad();
    }
  }
  andrad();
}
