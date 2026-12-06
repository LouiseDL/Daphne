// Knappen Spara i webbläsaren (sidan Sparat, src/lib/sparat.ts): rutan som sparar något jag vill gå tillbaka till –
// ett svar i sparringen, en markerad text, en hel sida, en länk eller en anteckning – med varför (mina ord), ett tema
// och märket Att skriva om (ett månadsbrev, ett mail eller ett blogginlägg). Spara skickar ett inlägg i dagboken (typ
// sparat, POST /api/dagbok); Ändra sparar ett nytt inlägg med samma id och Ta bort ett med borttagen: true – det
// senaste per id gäller.
//
// Kvittensen sparas i webbläsaren (noterat-sparat) och gäller tills sajten byggts om, så att knapparna och sidan
// Sparat stämmer direkt. Händelsen sparat:andrat (detail { id, post }) säger till sidan när något sparats eller tagits
// bort, så att den kan rita om sina knappar.

export type Slag = 'sparring' | 'markering' | 'sida' | 'lank' | 'anteckning';
export type Post = {
  id: string;
  slag: Slag;
  sida?: string;
  ankare?: string;
  url?: string;
  titel: string;
  rubrik?: string;
  utdrag?: string;
  kommentar?: string;
  tema?: string;
  /** Att skriva om. */
  skriva: boolean;
  bolag: string[];
};
type Kvitto = { post?: Post; borttagen?: boolean; tid: string };

const LAGRING = 'noterat-sparat';
const SLAG_NAMN: Record<Slag, string> = { sparring: 'Svaret', markering: 'Den markerade texten', sida: 'Sidan', lank: 'Länken', anteckning: 'Anteckningen' };

const byggd = () => Date.parse(document.body.dataset.byggd ?? '') || 0;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, klass = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (klass) e.className = klass;
  if (text) e.textContent = text;
  return e;
};
const idag = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const kort = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const slump = (n = 10) => {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return [...a].map((x) => 'abcdefghijklmnopqrstuvwxyz0123456789'[x % 36]).join('');
};
const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[åä]/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90);

/** Den sparade postens id: samma sak sparad två gånger blir samma post (en ändring), inte två. */
export const idFor = {
  sparring: (svar: string) => `sp-${svar}`,
  markering: (mk: string) => `sp-${mk}`,
  sida: (sida: string) => `sp-sida-${slug(sida) || 'start'}`,
  ny: () => `sp-${slump(10)}`,
};

/** Kvittenserna efter bygget, i den här webbläsaren: postens id → det jag sparade eller att jag tog bort den. */
export function kvitton(): Record<string, Kvitto> {
  try {
    const alla = JSON.parse(localStorage.getItem(LAGRING) ?? '{}') as Record<string, Kvitto>;
    const b = byggd();
    return Object.fromEntries(Object.entries(alla).filter(([, k]) => (Date.parse(k.tid) || 0) > b));
  } catch {
    return {};
  }
}
function sparaKvitto(id: string, k: Kvitto) {
  try {
    const alla = JSON.parse(localStorage.getItem(LAGRING) ?? '{}') as Record<string, Kvitto>;
    alla[id] = k;
    // Bara de senaste – en kvittens behövs bara tills sajten byggts om.
    const poster = Object.entries(alla)
      .sort((a, b) => b[1].tid.localeCompare(a[1].tid))
      .slice(0, 200);
    localStorage.setItem(LAGRING, JSON.stringify(Object.fromEntries(poster)));
  } catch {
    /* privat läge: inga kvittenser */
  }
}

/** Postens läge nu: det jag sparat efter bygget går före det bygget känner. null = inte sparad. En kvittens från
 *  före 4 november 2026 har märket manadsbrev – det läses som skriva. */
export function lage(id: string, byggt?: Post | null): Post | null {
  const k = kvitton()[id];
  const p = k ? (k.borttagen ? null : (k.post ?? null)) : (byggt ?? null);
  if (p && p.skriva === undefined) p.skriva = Boolean((p as Post & { manadsbrev?: boolean }).manadsbrev);
  return p;
}

/** Skickar posten – eller att den tas bort – till dagboken och sparar kvittensen. Kastar ett fel med Workerns text. */
export async function skicka(post: Post | { id: string; borttagen: true; titel?: string }): Promise<void> {
  const bort = 'borttagen' in post;
  const body = bort
    ? { typ: 'sparat', datum: idag(), sparat: post.id, borttagen: true, ...(post.titel ? { titel: post.titel } : {}) }
    : {
        typ: 'sparat',
        datum: idag(),
        sparat: post.id,
        slag: post.slag,
        ...(post.sida ? { sida: post.sida } : {}),
        ...(post.ankare ? { ankare: post.ankare } : {}),
        ...(post.url ? { url: post.url } : {}),
        titel: post.titel,
        ...(post.rubrik ? { rubrik: post.rubrik } : {}),
        ...(post.utdrag ? { utdrag: post.utdrag } : {}),
        ...(post.kommentar ? { kommentar: post.kommentar } : {}),
        ...(post.tema ? { tema: post.tema } : {}),
        skriva: post.skriva,
        ...(post.bolag.length ? { bolag: post.bolag } : {}),
      };
  const r = await fetch('/api/dagbok', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.fel || `Servern svarade ${r.status}.`);
  const tid = new Date().toISOString();
  sparaKvitto(post.id, bort ? { borttagen: true, tid } : { post: post as Post, tid });
  document.dispatchEvent(new CustomEvent('sparat:andrat', { detail: { id: post.id, post: bort ? null : post } }));
}

// ---- Rutan

let oppen: HTMLElement | null = null;
let stangLyssnare: ((e: Event) => void) | null = null;
export function stangRuta() {
  oppen?.remove();
  oppen = null;
  if (stangLyssnare) {
    document.removeEventListener('pointerdown', stangLyssnare, true);
    document.removeEventListener('keydown', stangLyssnare, true);
    stangLyssnare = null;
  }
}

function placera(r: HTMLElement, vid: Element | DOMRect) {
  const rect = vid instanceof Element ? vid.getBoundingClientRect() : vid;
  const b = r.offsetWidth;
  const h = r.offsetHeight;
  let top = rect.bottom + 8;
  if (top + h > window.innerHeight - 8) top = Math.max(8, rect.top - h - 8);
  const left = Math.min(Math.max(8, rect.left + rect.width / 2 - b / 2), window.innerWidth - b - 8);
  r.style.top = `${Math.round(top + window.scrollY)}px`;
  r.style.left = `${Math.round(Math.max(8, left) + window.scrollX)}px`;
}

/** Temana jag använt – sidan skickar dem med (src/lib/sparat.ts, teman) – som förslag i rutan. */
function temaLista(teman: string[]): string {
  let dl = document.getElementById('sv-teman') as HTMLDataListElement | null;
  if (!dl) {
    dl = el('datalist');
    dl.id = 'sv-teman';
    document.body.append(dl);
  }
  const finns = new Set([...dl.options].map((o) => o.value));
  for (const t of teman) {
    if (finns.has(t)) continue;
    const o = el('option');
    o.value = t;
    dl.append(o);
  }
  return dl.id;
}

/**
 * Rutan vid knappen: varför (mina ord, frivilligt), tema och Att skriva om – Spara och Avbryt, och Ta bort när
 * posten redan är sparad. nar anropas med posten när den sparats, med null när den tagits bort.
 */
export function oppnaRuta(opts: { post: Post; sparad: boolean; vid: Element | DOMRect; teman?: string[]; nar?: (post: Post | null) => void }) {
  stangRuta();
  const { post, sparad } = opts;
  const r = el('div', 'mk-ruta sv-ruta ej-utskrift');
  r.setAttribute('role', 'dialog');
  r.setAttribute('aria-label', sparad ? 'Ändra det sparade' : 'Spara');
  const topp = el('div', 'sv-ruta-topp');
  topp.append(el('p', 'sv-ruta-rubrik', sparad ? '★ Sparat' : '☆ Spara'));
  const stang = el('button', 'mk-ruta-stang', '×');
  stang.type = 'button';
  stang.setAttribute('aria-label', 'Stäng');
  stang.addEventListener('click', stangRuta);
  topp.append(stang);
  r.append(topp);
  r.append(el('p', 'sv-ruta-vad', `${SLAG_NAMN[post.slag]}: ${kort(post.slag === 'markering' && post.utdrag ? `”${post.utdrag}”` : post.titel, 140)}`));

  const ta = el('textarea', 'mk-ruta-text');
  ta.rows = 3;
  ta.maxLength = 4000;
  ta.placeholder = 'Varför – vad du vill ta med dig, eller vad du vill skriva om det (frivilligt)';
  ta.value = post.kommentar ?? '';
  ta.setAttribute('aria-label', 'Varför jag sparar det');
  r.append(ta);

  const temaRad = el('label', 'mk-ruta-bolag sv-ruta-tema');
  temaRad.append(el('span', 'mk-ruta-bolag-etikett', 'Tema'));
  const tema = el('input', 'mk-ruta-bolag-val');
  tema.type = 'text';
  tema.maxLength = 120;
  tema.placeholder = 't.ex. AI-investeringarna';
  tema.value = post.tema ?? '';
  tema.setAttribute('list', temaLista(opts.teman ?? []));
  temaRad.append(tema);
  r.append(temaRad);

  const brevRad = el('label', 'sv-ruta-brev');
  const brev = el('input');
  brev.type = 'checkbox';
  brev.checked = sparad ? post.skriva : true;
  brevRad.append(brev, el('span', '', 'Att skriva om – i ett månadsbrev, ett mail eller ett blogginlägg'));
  r.append(brevRad);

  const status = el('p', 'sv-ruta-status');
  status.setAttribute('aria-live', 'polite');
  const rad = el('div', 'mk-ruta-knappar');
  const spara = el('button', 'mk-knapp mk-knapp--fylld', sparad ? 'Spara ändringen' : 'Spara');
  spara.type = 'button';
  const avbryt = el('button', 'mk-knapp', 'Avbryt');
  avbryt.type = 'button';
  avbryt.addEventListener('click', stangRuta);
  rad.append(spara, avbryt);
  let bort: HTMLButtonElement | null = null;
  if (sparad) {
    bort = el('button', 'mk-knapp mk-knapp--tyst', 'Ta bort ur Sparat');
    bort.type = 'button';
    rad.append(bort);
  }
  r.append(rad, status);
  const fot = el('p', 'mk-ruta-nar');
  const lank = el('a', '', 'Allt jag sparat →');
  lank.href = '/sparat/';
  fot.append(lank);
  r.append(fot);

  const upptagen = (ja: boolean, text = '') => {
    for (const k of [spara, avbryt, bort]) if (k) k.disabled = ja;
    status.textContent = text;
    status.classList.remove('sv-ruta-status--fel');
  };
  const fel = (e: unknown) => {
    for (const k of [spara, avbryt, bort]) if (k) k.disabled = false;
    status.textContent = `Gick inte att spara: ${(e as Error).message}`;
    status.classList.add('sv-ruta-status--fel');
  };
  spara.addEventListener('click', async () => {
    const ny: Post = { ...post, skriva: brev.checked };
    delete (ny as Post & { manadsbrev?: boolean }).manadsbrev;
    const v = ta.value.trim();
    const t = tema.value.trim();
    if (v) ny.kommentar = v;
    else delete ny.kommentar;
    if (t) ny.tema = t;
    else delete ny.tema;
    upptagen(true, 'Sparar …');
    try {
      await skicka(ny);
      stangRuta();
      opts.nar?.(ny);
    } catch (e) {
      fel(e);
    }
  });
  bort?.addEventListener('click', async () => {
    upptagen(true, 'Tar bort …');
    try {
      await skicka({ id: post.id, borttagen: true, titel: post.titel });
      stangRuta();
      opts.nar?.(null);
    } catch (e) {
      fel(e);
    }
  });
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) spara.click();
  });

  document.body.append(r);
  oppen = r;
  placera(r, opts.vid);
  window.setTimeout(() => ta.focus({ preventScroll: true }), 30);
  // Ett tryck utanför rutan eller Esc stänger den – men inte trycket som öppnade den.
  window.setTimeout(() => {
    if (oppen !== r) return;
    stangLyssnare = (e: Event) => {
      if (e instanceof KeyboardEvent) {
        if (e.key === 'Escape') stangRuta();
        return;
      }
      const t = e.target instanceof Element ? e.target : null;
      if (t && (t.closest('.sv-ruta') || (opts.vid instanceof Element && opts.vid.contains(t)))) return;
      stangRuta();
    };
    document.addEventListener('pointerdown', stangLyssnare, true);
    document.addEventListener('keydown', stangLyssnare, true);
  }, 0);
}

/** Början av sidans text – det en hel sida sparas med, så att sidan Sparat kan visa vad den handlar om. */
export function sidansBorjan(rot: Element | null, max = 600): string {
  if (!rot) return '';
  const delar: string[] = [];
  for (const p of rot.querySelectorAll('p, li')) {
    if (p.closest('[data-ej-markera], .ej-utskrift, nav, aside')) continue;
    const t = (p.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (t.length < 40) continue;
    delar.push(t);
    if (delar.join(' ').length >= max) break;
  }
  return kort(delar.join(' '), max);
}
