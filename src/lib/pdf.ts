// PDF:en av en sida (komponenten Markeringar.astro): knappen PDF ovanför texten ger två val – sidan utan markeringar,
// eller med mina markeringar och kommentarer. Sidan görs i ordning för papper med sajtens utskriftsstil (global.css,
// @media print): sajtens huvud, menyer och knappar bort, ett huvud med sidans namn och dagen överst och – med
// markeringarna – överstrykningarna kvar i färg, varje kommentar som en not direkt efter stycket den hör till
// (en siffra i texten pekar på den) och en bilaga sist med alla markeringar: färgen, rubriken den står under, texten,
// kommentaren och Sparringpartnerns svar när det finns.
//
// Filen görs av Workern (POST /api/pdf): sidan som den ser ut just nu – också markeringar som inte sparats än – skickas
// som självförsörjande HTML (stilen och bilderna inlagda, inget hämtas utifrån) och Cloudflares huvudlösa webbläsare
// (Browser Run) gör en A4-PDF av den med samma stil som utskriften; PDF:en laddas ner direkt. Kan Workern inte göra
// den – tjänsten är inte påkopplad, dagens tid är slut, sidan är för stor – erbjuds i stället webbläsarens egen
// utskrift (window.print) av samma förberedda sida, där "Spara som PDF" ger samma resultat.
//
// Originalet som PDF på rapportsidan (src/lib/originalet.ts) – sidbilder med ett genomskinligt textlager – kommer med
// som texten ur PDF:en: händelsen pdf:fore byter till texten medan kopian görs (eller utskriften pågår), pdf:efter byter
// tillbaka.
//
// Sidan skickas gzip-packad (CompressionStream, finns i alla webbläsare sedan 2023; annars som vanlig JSON) – en
// förstudie krymper från ett par hundra kilobyte till några tiotal. Går anropet inte fram alls (Safari på iPhone
// säger "Load failed" när den återanvänder en förbindelse som hunnit dö, och gör – till skillnad från Chrome – aldrig
// om en POST av sig själv) görs det om upp till tre gånger, med en liten GET emellan som väcker förbindelsen; tjänsten
// sparar ingenting, så ett nytt försök är ofarligt.
import { FARG_NAMN, nar, type Markering, type Markeringsvy } from './markera';

export type Lage = 'utan' | 'med';
/** Klassen på allt PDF:en lägger till i sidan – det tas bort igen när utskriften är klar. */
const TILLAGG = 'pdf-tillagg';

/** Större sidor än så skickas inte till Workern (gränsen i worker/pdf.js är densamma). */
const HTML_MAX = 40 * 1024 * 1024;
/** Så många gånger anropet görs när det inte går fram (nätverksfel utan svar), och pausen före varje nytt försök. */
const FORSOK = 3;
const FORSOK_PAUS = 900;
const CITAT_KORT = 320;
/** Det block i texten en not ställs efter. */
const BLOCK = 'p, li, dd, dt, h1, h2, h3, h4, h5, h6, blockquote, pre, table, figure';
const MAN = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, klass?: string, text?: string) => {
  const e = document.createElement(tag);
  if (klass) e.className = klass;
  if (text !== undefined) e.textContent = text;
  return e;
};
const idag = () => {
  const d = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return `${Number(d.slice(8, 10))} ${MAN[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
};
const kortCitat = (s: string) => (s.length > CITAT_KORT ? `${s.slice(0, CITAT_KORT - 1).trimEnd()}…` : s);

/** Filnamnet: sidans namn utan tecken som filsystemen inte tål, t.ex. "Förstudie Amazon – Noterat (med markeringar).pdf". */
export function filnamn(titel: string, lage: Lage) {
  const namn = titel
    .replace(/:\s*/g, ' ')
    .replace(/[\\/*?"<>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return `${namn || 'Sida'} – ${(document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]')?.content || 'Noterat')}${lage === 'med' ? ' (med markeringar)' : ''}.pdf`;
}

/** Var noten till en markering ställs: efter stycket (eller tabellen) som markeringens sista del står i – i en
 *  listpunkt eller en definition sist inuti den, så att listan hålls ihop. */
function platsFor(del: HTMLElement, rot: HTMLElement): { vid: Element; inuti: boolean } {
  const block = del.closest(BLOCK);
  const tabell = del.closest('table');
  if (tabell && rot.contains(tabell)) return { vid: tabell, inuti: false };
  if (!block || !rot.contains(block) || block === rot) return { vid: del, inuti: false };
  if (block.matches('li, dd, dt')) return { vid: block, inuti: true };
  return { vid: block, inuti: false };
}

/**
 * Gör sidan i ordning för PDF:en eller utskriften, i det dokument (eller den kopia av det) som rot är. Allt som läggs
 * till får klassen pdf-tillagg och data-ej-markera, så att markeringarna (markera.ts) lämnar det i fred och så att
 * det går att ta bort igen. Med markeringarna skrivs kommentarerna in som noter och alla markeringar samlas i en
 * bilaga sist i texten.
 */
export function forbered(rot: HTMLElement, lage: Lage, vy: Markeringsvy) {
  rot.classList.add('pdf', `pdf--${lage}`);
  const lagg = <K extends keyof HTMLElementTagNameMap>(tag: K, klass: string, text?: string) => {
    const e = el(tag, `${klass} ${TILLAGG}`, text);
    e.dataset.ejMarkera = '';
    return e;
  };
  const text = rot.querySelector<HTMLElement>('main .sida-text');
  const markera = rot.querySelector<HTMLElement>('[data-markera]');

  // Huvudet överst: sajten, sidan och dagen.
  const huvud = lagg('header', 'pdf-huvud sans');
  huvud.append(el('span', 'pdf-huvud-sajt', (document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]')?.content || 'Noterat')), el('span', 'pdf-huvud-sida', vy.titel));
  huvud.append(el('span', 'pdf-huvud-dag', `${lage === 'med' ? 'Med mina markeringar och kommentarer · ' : ''}PDF ${idag()}`));
  (text ?? rot.querySelector('main') ?? rot.querySelector('body'))?.prepend(huvud);
  if (lage !== 'med' || !markera) return;

  const alla = vy.aktuella();
  if (!alla.length) return;
  let nr = 0;
  const rader: { m: Markering & { hittad: boolean }; nr?: number; delar: HTMLElement[] }[] = [];
  // Flera noter efter samma block (en tabell, ett stycke med två kommentarer) ställs i tur och ordning.
  const sistaNot = new Map<Element, Element>();
  for (const m of alla) {
    const delar = [...markera.querySelectorAll<HTMLElement>(`mark.mk[data-mk="${m.id}"]`)];
    const rad: (typeof rader)[number] = { m, delar };
    if (m.kommentar && delar.length) {
      rad.nr = ++nr;
      const sista = delar[delar.length - 1];
      // Siffran i texten …
      const ref = lagg('sup', 'pdf-not-ref', String(rad.nr));
      ref.id = `pdf-not-ref-${rad.nr}`;
      sista.after(ref);
      // … och noten efter stycket.
      const not = lagg('aside', `pdf-not pdf-not--${m.farg ?? 'gul'}`);
      not.id = `pdf-not-${rad.nr}`;
      const topp = el('span', 'pdf-not-topp');
      topp.append(el('span', 'pdf-not-nr', String(rad.nr)), el('span', 'pdf-not-etikett', 'Min kommentar'), el('span', 'pdf-not-nar', nar(m.andrad ?? m.skapad)));
      not.append(topp, el('span', 'pdf-not-text', m.kommentar));
      const { vid, inuti } = platsFor(sista, markera);
      if (inuti) vid.append(not);
      else (sistaNot.get(vid) ?? vid).after(not);
      sistaNot.set(vid, not);
    }
    rader.push(rad);
  }

  // Bilagan: alla markeringar i textens ordning.
  const bilaga = lagg('section', 'pdf-bilaga sans');
  bilaga.id = 'pdf-bilaga';
  bilaga.append(el('h2', 'pdf-bilaga-rubrik', 'Mina markeringar'));
  const medKommentar = rader.filter((r) => r.m.kommentar).length;
  const saknas = rader.filter((r) => !r.delar.length).length;
  bilaga.append(
    el(
      'p',
      'pdf-bilaga-ingress',
      `${alla.length === 1 ? 'En markering' : `${alla.length} markeringar`} på sidan${medKommentar ? `, ${medKommentar === 1 ? 'en' : medKommentar} med kommentar` : ''}` +
        `${saknas ? ` · ${saknas === 1 ? 'en hittas' : `${saknas} hittas`} inte längre i texten` : ''}. Siffrorna hänvisar till noterna i texten.`,
    ),
  );
  const lista = el('ol', 'pdf-bilaga-lista');
  for (const { m, nr: n, delar } of rader) {
    const post = el('li', `pdf-bilaga-post pdf-bilaga-post--${m.farg ?? 'gul'}`);
    const topp = el('p', 'pdf-bilaga-topp');
    topp.append(el('span', `pdf-prick pdf-prick--${m.farg ?? 'gul'}`), el('span', 'pdf-bilaga-farg', FARG_NAMN[m.farg ?? 'gul']));
    if (!vy.bolag.length && m.bolag?.length) topp.append(el('span', 'pdf-bilaga-bolag', m.bolag.map(vy.bolagNamn).join(', ')));
    if (m.rubrik) topp.append(el('span', 'pdf-bilaga-under', `under ”${m.rubrik}”`));
    if (n) topp.append(el('span', 'pdf-bilaga-nr', `not ${n}`));
    if (!delar.length) topp.append(el('span', 'pdf-bilaga-saknas', 'hittas inte längre i texten'));
    topp.append(el('span', 'pdf-bilaga-nar', nar(m.andrad ?? m.skapad)));
    post.append(topp, el('p', 'pdf-bilaga-citat', `”${kortCitat(m.citat)}”`));
    if (m.kommentar) post.append(el('p', 'pdf-bilaga-kommentar', m.kommentar));
    const sv = vy.svar(m.id);
    if (sv) {
      const p = el('p', `pdf-bilaga-svar pdf-bilaga-svar--${sv.status}`);
      const a = el('a', '', sv.av ? `${sv.av}: ${sv.statusNamn.toLowerCase()} – ${sv.rubrik}` : `Sparringpartnern: ${sv.slag.toLowerCase()} · ${sv.statusNamn.toLowerCase()} – ${sv.rubrik}`);
      a.href = sv.url;
      p.append(a);
      post.append(p);
    }
    lista.append(post);
  }
  bilaga.append(lista);
  markera.append(bilaga);
}

/** En kopia av sidan utan det som inte hör hemma i en PDF: skript, sajtens huvud, knappar, rutor och dialoger. */
function kopia(titel: string): HTMLElement {
  const k = document.documentElement.cloneNode(true) as HTMLElement;
  const bort =
    'script, noscript, iframe, video, audio, canvas, dialog, header.topp, nav.blad, .skriv-plus, .skriv-meny, .ej-utskrift, .mk-verktyg, .mk-ruta, .mk-status, ' +
    '.pa-sidan, .pa-sidan-knapp, .pa-sidan-vy, link[rel="manifest"], link[rel="icon"], link[rel="apple-touch-icon"], link[rel="preload"], link[rel="modulepreload"]';
  for (const e of k.querySelectorAll(bort)) e.remove();
  const head = k.querySelector('head');
  if (head) {
    // Länkarna i PDF:en går till sajten; bilderna och stilen läggs in i filen (sjalvforsorjande).
    const base = document.createElement('base');
    base.href = `${location.origin}/`;
    head.prepend(base);
    let t = head.querySelector('title');
    if (!t) head.append((t = document.createElement('title')));
    t.textContent = titel;
  }
  return k;
}

const dataUrl = (blob: Blob) =>
  new Promise<string>((ok, fel) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => fel(r.error);
    r.readAsDataURL(blob);
  });

/** Stilmallarna och sajtens egna bilder läggs in i kopian, så att PDF-tjänsten inte behöver hämta något från sajten
 *  (som den inte når – sajten ligger bakom Cloudflare Access). */
export async function sjalvforsorjande(k: HTMLElement) {
  const hamta = (adress: string) => fetch(adress, { credentials: 'same-origin' }).then((r) => (r.ok ? r : Promise.reject(new Error(`${r.status}`))));
  await Promise.all(
    [...k.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].map(async (l) => {
      const href = l.getAttribute('href');
      try {
        if (!href) throw new Error('utan adress');
        const style = document.createElement('style');
        style.textContent = await (await hamta(new URL(href, location.href).href)).text();
        l.replaceWith(style);
      } catch {
        l.remove();
      }
    }),
  );
  await Promise.all(
    [...k.querySelectorAll<HTMLImageElement>('img')].map(async (img) => {
      img.removeAttribute('srcset');
      img.removeAttribute('sizes');
      img.removeAttribute('loading');
      img.removeAttribute('decoding');
      const src = img.getAttribute('src');
      if (!src || src.startsWith('data:')) return;
      const adress = new URL(src, location.href);
      // Bara sajtens egna bilder läggs in; andra sajters bilder får stå kvar som länkar.
      if (adress.origin !== location.origin) return;
      try {
        img.setAttribute('src', await dataUrl(await (await hamta(adress.href)).blob()));
      } catch {
        img.setAttribute('alt', img.getAttribute('alt') || 'Bilden kunde inte läggas in i PDF:en.');
      }
    }),
  );
}

export function sparaFil(blob: Blob, namn: string) {
  const adress = URL.createObjectURL(blob);
  const a = el('a');
  a.href = adress;
  a.download = namn;
  a.rel = 'noopener';
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(adress), 120_000);
}

/** Anropet packat med gzip när webbläsaren kan (Workern läser huvudet X-Innehall), annars som vanlig JSON. */
async function packa(json: string): Promise<{ body: BodyInit; headers: Record<string, string> }> {
  if (typeof CompressionStream === 'function') {
    try {
      const packad = new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'));
      return { body: await new Response(packad).arrayBuffer(), headers: { 'Content-Type': 'application/octet-stream', 'X-Innehall': 'gzip' } };
    } catch {
      /* packningen gick inte – då skickas texten som den är */
    }
  }
  return { body: json, headers: { 'Content-Type': 'application/json' } };
}

/** Ett fel från fetch utan något svar alls (Safari: "Load failed", Chrome: "Failed to fetch") – värt ett nytt försök. */
const natverksfel = (e: unknown) => e instanceof TypeError;

const paus = (ms: number) => new Promise<void>((ok) => window.setTimeout(ok, ms));

/** Väcker förbindelsen till sajten före anropet: en GET gör webbläsaren om av sig själv på en ny förbindelse om den
 *  gamla dött, så att POST:en som följer går på en levande. Svaret spelar ingen roll. */
const vack = () => fetch('/api/vem', { credentials: 'same-origin', cache: 'no-store' }).catch(() => undefined);

/**
 * Hämtar PDF:en från Workern. Ett nätverksfel utan svar – anropet gick inte fram, eller filen bröts på vägen hem –
 * görs om upp till FORSOK gånger med en paus och en väckning emellan; ett svar från Workern som säger nej (4xx, 5xx)
 * görs inte om, utan blir ett fel med Workerns egen förklaring.
 */
export async function hamtaPdf(json: string, visa: (text: string) => void): Promise<Blob> {
  const { body, headers } = await packa(json);
  let senaste: unknown;
  for (let forsok = 1; forsok <= FORSOK; forsok++) {
    if (forsok > 1) {
      visa(`Anropet gick inte fram – försök ${forsok} av ${FORSOK} …`);
      await paus(FORSOK_PAUS * (forsok - 1));
    }
    await vack();
    try {
      const r = await fetch('/api/pdf', { method: 'POST', headers, credentials: 'same-origin', body });
      if (!r.ok) {
        const j = (await r.json().catch(() => ({}))) as { fel?: string };
        throw new Error(j.fel || `servern svarade ${r.status}`);
      }
      const blob = await r.blob();
      if (!blob.size) throw new TypeError('tom fil');
      return blob;
    } catch (e) {
      if (!natverksfel(e)) throw e;
      senaste = e;
    }
  }
  const varfor = (senaste as Error | undefined)?.message || 'nätverksfel';
  throw new Error(`anropet till sajten kom inte fram efter ${FORSOK} försök – ${varfor}`);
}

/** Knappen PDF ovanför texten (markeringen [data-pdf-meny] i Markeringar.astro), och det den gör. */
export function startaPdf(vy: Markeringsvy) {
  const meny = document.querySelector<HTMLDetailsElement>('[data-pdf-meny]');
  if (!meny) return;
  const medKnapp = meny.querySelector<HTMLButtonElement>('button[data-pdf="med"]');
  // Valet "med markeringar" följer antalet markeringar på sidan just nu (markera.ts säger till efter varje ritning).
  const uppdatera = (antal: number) => {
    if (!medKnapp) return;
    medKnapp.disabled = antal === 0;
    medKnapp.textContent = antal === 0 ? 'Med mina markeringar – inga på sidan än' : antal === 1 ? 'Med min markering och kommentar' : `Med mina ${antal} markeringar och kommentarer`;
  };
  uppdatera(vy.aktuella().length);
  document.addEventListener('markeringar:ritade', (e) => uppdatera(Number((e as CustomEvent<{ antal: number }>).detail?.antal ?? 0)));
  // Menyn stängs av ett tryck utanför eller med Esc.
  document.addEventListener('click', (e) => {
    if (meny.open && !(e.target instanceof Node && meny.contains(e.target))) meny.open = false;
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') meny.open = false;
  });

  // Statusraden nere till vänster, som markeringarnas.
  const status = el('div', 'mk-status pdf-status ej-utskrift');
  status.setAttribute('role', 'status');
  status.hidden = true;
  document.body.append(status);
  let gom = 0;
  function visa(text: string, { fel = false, knappar = [], ms }: { fel?: boolean; knappar?: { text: string; gor: () => void }[]; ms?: number } = {}) {
    clearTimeout(gom);
    status.replaceChildren(el('span', '', text));
    for (const knapp of knappar) {
      status.append(' ');
      const k = el('button', 'mk-status-knapp', knapp.text);
      k.type = 'button';
      k.addEventListener('click', () => {
        status.hidden = true;
        knapp.gor();
      });
      status.append(k);
    }
    status.classList.toggle('mk-status--fel', fel);
    status.hidden = false;
    if (ms) gom = window.setTimeout(() => (status.hidden = true), ms);
  }

  /** Webbläsarens egen utskrift av den förberedda sidan – "Spara som PDF" i utskriftsrutan ger filen. */
  function skrivUt(lage: Lage) {
    const rot = document.documentElement;
    const titel = document.title;
    document.dispatchEvent(new CustomEvent('pdf:fore'));
    forbered(rot, lage, vy);
    document.title = filnamn(vy.titel, lage).replace(/\.pdf$/, '');
    let stadat = false;
    const stada = () => {
      if (stadat) return;
      stadat = true;
      window.removeEventListener('afterprint', stada);
      rot.classList.remove('pdf', `pdf--${lage}`);
      for (const e of document.querySelectorAll(`.${TILLAGG}`)) e.remove();
      document.title = titel;
      document.dispatchEvent(new CustomEvent('pdf:efter'));
    };
    window.addEventListener('afterprint', stada);
    // Safari på iPhone och iPad lämnar inte alltid något afterprint: då städas sidan efter en stund.
    window.setTimeout(stada, 120_000);
    window.print();
  }

  let upptagen = false;
  async function ladda(lage: Lage) {
    if (upptagen) return;
    upptagen = true;
    visa('Gör PDF:en …');
    try {
      const namn = filnamn(vy.titel, lage);
      // Kopian görs med texten i stället för originalets sidbilder (src/lib/originalet.ts) – på ett ögonblick, i samma
      // steg, så att sidan inte hinner ritas om däremellan.
      document.dispatchEvent(new CustomEvent('pdf:fore'));
      let k: HTMLElement;
      try {
        k = kopia(namn.replace(/\.pdf$/, ''));
      } finally {
        document.dispatchEvent(new CustomEvent('pdf:efter'));
      }
      forbered(k, lage, vy);
      await sjalvforsorjande(k);
      const html = `<!doctype html>\n${k.outerHTML}`;
      if (html.length > HTML_MAX) throw new Error('sidan är för stor att skicka');
      const blob = await hamtaPdf(JSON.stringify({ titel: vy.titel, sida: vy.sida, lage, html }), (text) => visa(text));
      sparaFil(blob, namn);
      visa('PDF:en är klar.', { ms: 4000 });
    } catch (e) {
      const varfor = (e as Error).message || 'okänt fel';
      visa(`PDF:en kunde inte göras av sajten (${varfor}).`, {
        fel: true,
        knappar: [
          { text: 'Försök igen', gor: () => void ladda(lage) },
          { text: 'Skriv ut som PDF i stället', gor: () => skrivUt(lage) },
        ],
      });
    } finally {
      upptagen = false;
    }
  }

  meny.addEventListener('click', (e) => {
    const k = e.target instanceof Element ? e.target.closest<HTMLButtonElement>('button[data-pdf]') : null;
    if (!k || k.disabled) return;
    e.preventDefault();
    meny.open = false;
    const lage = k.dataset.pdf === 'med' ? 'med' : 'utan';
    // Med Alt (⌥) går det direkt till webbläsarens utskrift.
    if (e.altKey) skrivUt(lage);
    else void ladda(lage);
  });
}
