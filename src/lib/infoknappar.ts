// Hjälptexterna bakom en infoknapp. Ett formulär visar bara rubrikerna och fälten; hjälptexten till ett fält ligger
// bakom en liten knapp (i) vid fältets rubrik – ett tryck visar den, ett till döljer den, och på en dator syns den
// också som en ruta när pekaren vilar på knappen. Det gör formuläret kompakt utan att förklaringarna försvinner.
//
// Det som flyttas: varje .hjalp utan id i roten. Texter med id skriver formuläret själv medan jag fyller i
// (ledtrådar, påminnelser, uppsidan mot målkursen) – de står kvar synliga där de är. En .hjalp.synlig flyttas inte.
// Sidan ska dölja .hjalp utan id tills roten fått klassen info-klar, och visa .info-text först med klassen visas.
// Rubriken är fältets legend eller etikett; för en text under ett fältpar det första fältets etikett; för en
// kryssruta utan etikett raden med rutan; i en utfällning (details) dess summary.
//
// Knappar som redan står i sidan (class="info-knapp" med aria-controls) fungerar likadant.

let nr = 0;
let kopplad = false;

const dold = (n: Node) => n instanceof HTMLElement && (n.hidden || getComputedStyle(n).display === 'none');
/** Texten i ett element utan det som är dolt (t.ex. varianten för ett nytt bolag när rutan Nyinvestering inte är ikryssad). */
const synligText = (el: Element) =>
  [...el.childNodes]
    .map((n) => (dold(n) ? '' : (n.textContent ?? '')))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();

/** Texten i en hjälpruta som rader, för knappens titel – bara det som gäller för den här typen av inlägg. Rutan är
 *  dold när den är stängd, men barnen har sina egna värden, så det går att läsa vad som skulle synas. */
function rader(el: Element): string[] {
  if (dold(el)) return [];
  if (el.matches('p, li')) {
    const t = synligText(el);
    return t ? [t] : [];
  }
  if (el.matches('dl'))
    return [...el.querySelectorAll('dt')].map((dt) => `${dt.textContent?.trim()} – ${dt.nextElementSibling ? synligText(dt.nextElementSibling) : ''}`);
  return [...el.children].flatMap(rader);
}

function titelFor(knapp: HTMLElement) {
  const ruta = document.getElementById(knapp.getAttribute('aria-controls') ?? '');
  if (!ruta) return;
  // Rutan är dold (display: none) när den är stängd – läs texten ur barnen, som har sina egna värden. En ruta med bara
  // text (som DCF-tabellens) får sin text som titel.
  const r = [...ruta.children].flatMap(rader);
  knapp.title = (r.length ? r : [synligText(ruta)]).filter(Boolean).join('\n');
}

function vaxla(knapp: HTMLElement, visa?: boolean) {
  const ruta = document.getElementById(knapp.getAttribute('aria-controls') ?? '');
  if (!ruta) return;
  const ny = visa ?? knapp.getAttribute('aria-expanded') !== 'true';
  knapp.setAttribute('aria-expanded', String(ny));
  ruta.classList.toggle('visas', ny);
  // En hjälptext i en stängd utfällning: öppna den, annars syns ingenting.
  if (ny) {
    const d = ruta.closest('details');
    if (d && !d.open) d.open = true;
  }
}

/** Knappen och rutan för en rubrik; rutan läggs direkt efter rubriken. */
function skapa(rubrik: Element, namn: string): HTMLElement {
  const ruta = document.createElement('div');
  ruta.className = 'info-text';
  ruta.id = `info-${++nr}`;
  const knapp = document.createElement('button');
  knapp.type = 'button';
  knapp.className = 'info-knapp';
  knapp.textContent = 'i';
  knapp.setAttribute('aria-expanded', 'false');
  knapp.setAttribute('aria-controls', ruta.id);
  knapp.setAttribute('aria-label', `Om ${namn || 'fältet'}`);
  rubrik.append(knapp);
  rubrik.after(ruta);
  return ruta;
}

/** Rubriken som hjälptexten hör till, och var rutan ska stå. */
function rubrikFor(h: HTMLElement): Element | null {
  const details = h.closest('details');
  const falt = h.closest('fieldset, .falt');
  if (falt && (!details || details.contains(falt))) {
    const r = falt.querySelector(':scope > legend, :scope > label:not(.chip)');
    if (r) return r;
    const rad = falt.querySelector(':scope > .val-rad');
    if (rad) return rad;
  }
  if (details && h.parentElement === details) return details.querySelector(':scope > summary');
  // En text under ett fältpar: det första fältets etikett.
  const fore = h.previousElementSibling;
  if (fore?.matches('.falt-par')) return fore.querySelector(':scope > .falt > label');
  return null;
}

/** Flyttar hjälptexterna i roten bakom infoknappar och kopplar alla infoknappar på sidan. */
export function kopplaInfo(rot: ParentNode = document) {
  const rutor = new Map<Element, HTMLElement>();
  for (const h of [...rot.querySelectorAll<HTMLElement>('.hjalp:not([id]):not(.synlig)')]) {
    const rubrik = rubrikFor(h);
    if (!rubrik) continue;
    let ruta = rutor.get(rubrik);
    if (!ruta) {
      // Rubrikens namn utan stjärnor och förklaringar, för skärmläsaren: "Om Övertygelse".
      const namn = [...rubrik.childNodes]
        .filter((n) => n.nodeType === Node.TEXT_NODE || (n instanceof HTMLElement && !n.matches('.krav, .meta, .info-knapp, input')))
        .map((n) => n.textContent ?? '')
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      ruta = skapa(rubrik, namn);
      rutor.set(rubrik, ruta);
    }
    ruta.append(h);
  }
  // Sidans stil döljer hjälptexterna tills de flyttats (.info-klar), så att formuläret inte hoppar när sidan laddas.
  if (rot instanceof Element) rot.classList.add('info-klar');
  if (kopplad) return;
  kopplad = true;
  document.addEventListener('click', (e) => {
    const knapp = (e.target as Element | null)?.closest?.<HTMLElement>('.info-knapp[aria-controls]');
    if (!knapp) return;
    // Knappen sitter ofta i en etikett eller en summary: varken fältet eller utfällningen ska reagera.
    e.preventDefault();
    e.stopPropagation();
    vaxla(knapp);
  });
  // Titeln – rutan på en dator när pekaren vilar på knappen – räknas när den behövs, så att den följer typen av inlägg.
  for (const typ of ['pointerover', 'focusin'] as const)
    document.addEventListener(typ, (e) => {
      const knapp = (e.target as Element | null)?.closest?.<HTMLElement>('.info-knapp[aria-controls]');
      if (knapp) titelFor(knapp);
    });
}
