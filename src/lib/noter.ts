// Noterna: källhänvisningarna i en text står som fotnoter i Markdown ([^1] efter påståendet, [^1]: … efter stycket)
// i stället för i parentes i löptexten – förstudierna sedan prompt v1.4. Bygget ger markören klassen not och
// [data-ej-markera] (src/lib/loader.ts, noter), och på skärmen är den en liten asterisk. Musen över asterisken visar
// noten i en liten ruta; ett tryck eller klick låser rutan, tills man trycker utanför, på asterisken igen eller Esc.
// Noterna står också samlade sist i texten (Noter), med numren – som i PDF:en av sidan och utskriften.

const REF = 'a[data-footnote-ref]';

export function startaNoter() {
  if (!document.querySelector(REF)) return;
  const ruta = document.createElement('div');
  ruta.className = 'notruta ej-utskrift';
  ruta.id = 'notruta';
  ruta.setAttribute('role', 'note');
  ruta.setAttribute('data-ej-markera', '');
  ruta.hidden = true;
  document.body.append(ruta);

  let aktiv: HTMLAnchorElement | null = null;
  let last = false;
  let visaTid = 0;
  let gomTid = 0;

  /** Notens text ur listan sist på sidan, utan pilarna tillbaka till texten. */
  function innehall(a: HTMLAnchorElement): DocumentFragment | null {
    const id = decodeURIComponent(a.hash.slice(1));
    const li = id ? document.getElementById(id) : null;
    if (!li) return null;
    const kopia = li.cloneNode(true) as HTMLElement;
    for (const e of kopia.querySelectorAll('[data-footnote-backref]')) e.remove();
    for (const e of kopia.querySelectorAll('[id]')) e.removeAttribute('id');
    const f = document.createDocumentFragment();
    f.append(...kopia.childNodes);
    return f;
  }

  function placera(a: HTMLAnchorElement) {
    const r = a.getBoundingClientRect();
    const sx = window.scrollX;
    const sy = window.scrollY;
    const bredd = ruta.offsetWidth;
    const hojd = ruta.offsetHeight;
    const kant = 8;
    const vanster = Math.min(Math.max(kant, r.left + r.width / 2 - bredd / 2), document.documentElement.clientWidth - bredd - kant);
    const under = r.bottom + 6 + hojd <= window.innerHeight - kant || r.top - 6 - hojd < kant;
    ruta.style.left = `${Math.round(vanster + sx)}px`;
    ruta.style.top = `${Math.round((under ? r.bottom + 6 : r.top - 6 - hojd) + sy)}px`;
  }

  function visa(a: HTMLAnchorElement, lasa: boolean) {
    clearTimeout(gomTid);
    clearTimeout(visaTid);
    if (aktiv !== a) {
      const f = innehall(a);
      if (!f) return;
      aktiv?.setAttribute('aria-expanded', 'false');
      ruta.replaceChildren(f);
      aktiv = a;
      last = lasa;
    } else last = last || lasa;
    a.setAttribute('aria-expanded', 'true');
    a.setAttribute('aria-controls', ruta.id);
    ruta.classList.toggle('notruta--last', last);
    ruta.hidden = false;
    placera(a);
  }

  function gom() {
    clearTimeout(gomTid);
    clearTimeout(visaTid);
    ruta.hidden = true;
    aktiv?.setAttribute('aria-expanded', 'false');
    aktiv = null;
    last = false;
  }

  const ref = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLAnchorElement>(REF) : null);
  const iRutan = (t: EventTarget | null) => t instanceof Node && ruta.contains(t);

  // Musen: rutan kommer efter ett ögonblick och går när musen lämnat både asterisken och rutan (man ska hinna in i
  // rutan för att klicka på en länk i noten).
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const a = ref(e.target);
    if (a) {
      clearTimeout(gomTid);
      if (aktiv !== a || ruta.hidden) {
        clearTimeout(visaTid);
        visaTid = window.setTimeout(() => visa(a, false), aktiv && !ruta.hidden ? 0 : 120);
      }
    } else if (iRutan(e.target)) clearTimeout(gomTid);
  });
  document.addEventListener('pointerout', (e) => {
    if (e.pointerType !== 'mouse' || last) return;
    if (!ref(e.target) && !iRutan(e.target)) return;
    if (ref(e.relatedTarget) === aktiv || iRutan(e.relatedTarget)) return;
    clearTimeout(visaTid);
    gomTid = window.setTimeout(gom, 220);
  });
  // Tryck och klick: låser rutan (eller stänger den, på samma asterisk); ett tryck utanför stänger den.
  document.addEventListener('click', (e) => {
    const a = ref(e.target);
    if (a) {
      e.preventDefault();
      if (aktiv === a && last && !ruta.hidden) gom();
      else visa(a, true);
      return;
    }
    if (!ruta.hidden && !iRutan(e.target)) gom();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !ruta.hidden) {
      const a = aktiv;
      gom();
      a?.focus();
    }
  });
  // Tangentbordet: fokus på asterisken visar noten.
  document.addEventListener('focusin', (e) => {
    const a = ref(e.target);
    if (a && a.matches(':focus-visible')) visa(a, false);
  });
  window.addEventListener('resize', () => {
    if (aktiv && !ruta.hidden) placera(aktiv);
  });
}
