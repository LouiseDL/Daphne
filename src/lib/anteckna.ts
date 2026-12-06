// Anteckningsrutan i webbläsaren (src/components/AnteckningRuta.astro) och listorna med anteckningar (fliken
// Anteckningar på bolagssidan och anteckningens sida; anteckningsboken /anteckningar/ är src/lib/bok.ts, som använder
// samma ruta – anteckning:ladda byter vad den skriver och oppnaRuta() öppnar den). Rutan skriver en anteckning – sorten,
// bolagen, en frivillig rubrik, dagen den gäller, texten och Pröva med Sparringpartnern – och Spara skickar den till
// dagboken (typ anteckning, POST /api/dagbok). Ändra sparar ett nytt inlägg med samma id (en ny version), Ta bort ett
// med borttagen: true och Återställ den senaste versionen igen – det senaste per id gäller (src/lib/anteckningar.ts).
//
// Skrivläget (sedan 16 november 2026, förvalt): en öppen ruta fyller fönstret – fälten kompakt överst, texten på resten
// av ytan och knapparna nederst, som en sida i OneNote. Höjden följer det synliga fönstret (visualViewport), så att
// Spara syns ovanför tangentbordet på mobilen, och på en liten skärm fälls fälten ihop till en rad medan jag skriver.
// Mindre visar rutan på sidan i stället; valet sparas i webbläsaren (noterat-anteckning-skrivlage).
//
// Utkastet sparas i webbläsaren medan jag skriver (noterat-anteckning-utkast:<rutans nyckel>) och kommer tillbaka om
// sidan stängs eller laddas om innan jag sparat – och Stäng (eller Esc) stänger rutan med utkastet kvar. Bilder klistras in (Ctrl+V), dras in eller väljs; de krymps och sparas
// som dagbokens bilder (src/lib/dagboksbilder.ts, POST /api/bild) och står i texten där markören var.
//
// Kvittensen sparas i webbläsaren (noterat-anteckningar) och gäller tills sajten byggts om, så att listorna och
// anteckningens sida visar det jag sparat direkt – också om sidan laddas om före bygget. Händelsen anteckning:sparad
// (detail { falt } eller { id, borttagen }) säger till sidan när något sparats.
import { forbered, laddaUpp, bildtext } from './dagboksbilder';
import { gissaBolag, norm, type Kandidat } from './bolagsmatch';
import { anteckningHtml, utanRubrikrad, rubrikUr, renText as renMd } from './anteckningmd';
import type { Redigerare } from './redigerare';
import { bevakaBilder } from './bildforhands';
import { kopplaBedomning, visaSparadeTal, vantandeNyckel, ochLista, type Vantande, type Sparad } from './bedomningsrad';
import { arFlik, VECKOPLANERING } from './flikar';

export type Sort = 'tanke' | 'analys' | 'mote' | 'kvartal' | 'spontan';
export type Falt = { id: string; sort: Sort; titel: string; bolag: string[]; bolagsnamn?: Record<string, string>; datum: string; text: string; prova: boolean; inlagg?: string; andrad?: string };
type Kvitto = { falt?: Falt; borttagen?: boolean; titel?: string; tid: string };
/** Det en ny sida börjar med (anteckning:ladda) – en ny vecka i Veckoplanering. */
export type Mall = { titel?: string; datum?: string; text?: string; sort?: Sort; prova?: boolean };
/** bed: övertygelse och risk/reward jag ändrat och inte sparat (src/lib/bedomningsrad.ts). */
type Utkast = { sort: Sort; titel: string; datum: string; text: string; bolag: { id: string; namn: string; ny?: boolean }[]; prova: boolean; tid: string; bed?: Vantande };

export const SORT_NAMN: Record<Sort, string> = { tanke: 'Tanke', spontan: 'Spontan tanke', mote: 'Bolagsmöte', kvartal: 'Kvartalsuppföljning', analys: 'Egen analys' };
const PROVA_FORVALT: Sort[] = ['tanke', 'spontan'];
const LAGRING = 'noterat-anteckningar';
const UTKAST = 'noterat-anteckning-utkast:';
const SKRIVLAGE = 'noterat-anteckning-skrivlage';
const MAN = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];

const byggd = () => Date.parse(document.body.dataset.byggd ?? '') || 0;
const idag = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const klockslag = (d = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit' }).format(d).replace(':', '.');
const kortAr = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${MAN[m - 1]} ${y}`;
};
const slump = (n = 10) => {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return [...a].map((x) => 'abcdefghijklmnopqrstuvwxyz0123456789'[x % 36]).join('');
};
export const nyttId = () => `an-${slump(10)}`;
const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const renText = (md: string) => renMd(md).replace(/\s+/g, ' ').trim();
const utdrag = (s: string, n = 280) => (s.length > n ? `${s.slice(0, n - 1).replace(/\s+\S*$/, '')} …` : s);

function las<T>(nyckel: string, reserv: T): T {
  try {
    const v = localStorage.getItem(nyckel);
    return v ? (JSON.parse(v) as T) : reserv;
  } catch {
    return reserv;
  }
}
function skriv(nyckel: string, v: unknown) {
  try {
    if (v === null) localStorage.removeItem(nyckel);
    else localStorage.setItem(nyckel, JSON.stringify(v));
  } catch {
    /* privat läge: inget sparas i webbläsaren */
  }
}

/** Kvittenserna efter bygget, i den här webbläsaren: anteckningens id → det jag sparat eller att jag tog bort den. */
export function kvitton(): Record<string, Kvitto> {
  const b = byggd();
  return Object.fromEntries(Object.entries(las<Record<string, Kvitto>>(LAGRING, {})).filter(([, k]) => (Date.parse(k.tid) || 0) > b));
}
function sparaKvitto(id: string, k: Kvitto) {
  const alla = las<Record<string, Kvitto>>(LAGRING, {});
  alla[id] = k;
  const poster = Object.entries(alla)
    .sort((a, b) => b[1].tid.localeCompare(a[1].tid))
    .slice(0, 100);
  skriv(LAGRING, Object.fromEntries(poster));
}

let kandidaterCache: Kandidat[] | null = null;
function kandidater(): Kandidat[] {
  if (kandidaterCache) return kandidaterCache;
  const el = document.querySelector<HTMLScriptElement>('script[data-an-kandidater]');
  try {
    kandidaterCache = el ? (JSON.parse(el.textContent ?? '[]') as Kandidat[]) : [];
  } catch {
    kandidaterCache = [];
  }
  return kandidaterCache;
}
/** Bolagets namn: sajtens, annars det jag skrev när anteckningen sparades. */
function namnFor(id: string, reserv?: string): string {
  return kandidater().find((k) => k.id === id)?.namn ?? reserv ?? id;
}
/** Det jag skrev i bolagsrutan, som ett bolag: ett bolag sajten känner (namnet, ett annat namn eller id:t), annars ett nytt. */
function tolkaBolag(text: string): { id: string; namn: string; ny?: boolean } | null {
  const t = text.trim();
  if (!t) return null;
  const n = norm(t);
  const k = kandidater().find((x) => norm(x.namn) === n || x.id === slug(t) || (x.alias ?? []).some((a) => norm(a) === n));
  if (k) return { id: k.id, namn: k.namn };
  const id = slug(t);
  return id ? { id, namn: t, ny: true } : null;
}

// ---------------------------------------------------------------- Skicka

async function posta(body: Record<string, unknown>, keepalive = false): Promise<{ id: string; klockslag?: string }> {
  let r: Response;
  const kropp = JSON.stringify(body);
  try {
    // keepalive: sparningen går klart också när sidan stängs – bara för en kortare text (webbläsarens gräns är 64 kB).
    r = await fetch('/api/dagbok', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: kropp, keepalive: keepalive && kropp.length < 30000 });
  } catch {
    throw new Error('Sajten svarar inte – kontrollera nätet, eller ladda om sidan om inloggningen gått ut. Texten finns kvar i rutan.');
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.fel || `Servern svarade ${r.status}. Texten finns kvar i rutan.`);
  return j;
}

/** Sparar anteckningen (en ny eller en ny version) och kvittensen. Rubriken är den jag skrivit, annars första raden utan
 *  formatering (rubrikUr i src/lib/anteckningmd.ts) – den skickas alltid, så att Workern inte behöver känna
 *  formateringen. tyst: sparad av sidan i anteckningsboken, som redan visar det som sparats. */
export async function sparaAnteckning(f: Falt & { egenTitel?: boolean }, opt: { tyst?: boolean; keepalive?: boolean } = {}): Promise<Falt> {
  const titel = (f.egenTitel && f.titel) || rubrikUr(f.text) || SORT_NAMN[f.sort];
  const j = await posta(
    {
      typ: 'anteckning',
      datum: f.datum,
      anteckning: f.id,
      sort: f.sort,
      titel,
      ...(f.bolag.length ? { bolag: f.bolag } : {}),
      ...(f.bolagsnamn && Object.keys(f.bolagsnamn).length ? { bolagsnamn: f.bolagsnamn } : {}),
      text: f.text,
      ...(f.prova ? { prova: true } : {}),
    },
    opt.keepalive,
  );
  const tid = new Date().toISOString();
  const falt: Falt = { id: f.id, sort: f.sort, titel, bolag: f.bolag, ...(f.bolagsnamn && Object.keys(f.bolagsnamn).length ? { bolagsnamn: f.bolagsnamn } : {}), datum: f.datum, text: f.text, prova: f.prova, inlagg: j.id, andrad: tid };
  sparaKvitto(f.id, { falt, tid });
  document.dispatchEvent(new CustomEvent('anteckning:sparad', { detail: { falt, tyst: Boolean(opt.tyst) } }));
  return falt;
}
export async function taBortAnteckning(id: string, titel: string): Promise<void> {
  await posta({ typ: 'anteckning', datum: idag(), anteckning: id, borttagen: true, ...(titel ? { titel } : {}) });
  sparaKvitto(id, { borttagen: true, titel, tid: new Date().toISOString() });
  document.dispatchEvent(new CustomEvent('anteckning:sparad', { detail: { id, borttagen: true } }));
}

// ---------------------------------------------------------------- Rutan

const rutor = new WeakSet<HTMLFormElement>();
type Underlag = Utkast & { id: string | null; nyckel: string };

export function kopplaRuta(form: HTMLFormElement): void {
  if (rutor.has(form)) return;
  rutor.add(form);
  const $ = <T extends Element>(s: string) => form.querySelector<T>(s)!;
  const ta = $<HTMLTextAreaElement>('textarea[name="text"]');
  const titelIn = $<HTMLInputElement>('input[name="titel"]');
  const datumIn = $<HTMLInputElement>('input[name="datum"]');
  const prova = $<HTMLInputElement>('input[name="prova"]');
  const status = $<HTMLElement>('[data-status]');
  const chips = $<HTMLElement>('[data-bolagen]');
  const bolagIn = $<HTMLInputElement>('[data-bolaginput]');
  const forslag = $<HTMLElement>('[data-forslag]');
  const sparaKnappar = [...form.querySelectorAll<HTMLButtonElement>('button[type="submit"]')];
  const bildKnapp = form.querySelector<HTMLButtonElement>('[data-bild]');
  const bildVal = form.querySelector<HTMLInputElement>('input[type="file"]');
  const sortRadios = [...form.querySelectorAll<HTMLInputElement>('input[name="sort"]')];
  const yta = form.querySelector<HTMLElement>('[data-an-yta]');
  const verktyg = form.querySelector<HTMLElement>('[data-an-verktyg]');
  const vstatus = form.querySelector<HTMLElement>('[data-an-vstatus]');
  const ram = form.closest<HTMLElement>('[data-an-ruta-ram]');
  const sammanfattning = ram?.querySelector<HTMLButtonElement>('[data-an-sammanfattning]') ?? null;
  const rubrikEl = ram?.querySelector<HTMLElement>('.an-ram-rubrik') ?? null;
  const stor = () => Boolean(ram?.classList.contains('an-ram--stor'));
  /** Sidan i anteckningsboken (an-ram--sida): rutan står öppen på sidan, som i OneNote, och sparar själv. */
  const sida = () => Boolean(ram?.classList.contains('an-ram--sida'));
  // Övertygelse och risk/reward för innehaven i anteckningen (src/lib/bedomningsrad.ts) – sparas med anteckningen.
  const bedEl = form.querySelector<HTMLElement>('[data-an-bedomning]');
  const bed = bedEl
    ? kopplaBedomning({
        el: bedEl,
        bolag: () => bolag,
        andrat: () => {
          andrat();
          sammanfatta();
        },
        sida,
        posta,
      })
    : null;
  // En liten skärm (eller ett lågt fönster, som med tangentbordet uppe i liggande läge): fälten fälls ihop medan jag skriver.
  const smal = matchMedia('(max-width: 640px), (max-height: 560px)');
  // Nyckeln för utkastet, bolaget som är förvalt i en ny anteckning och anteckningen som ändras – anteckningsboken
  // byter dem när rutan används för en annan sida (händelsen anteckning:ladda nedan).
  let nyckel = UTKAST + (form.dataset.nyckel ?? 'ny');
  let fast: { id: string; namn: string; ny?: boolean }[] = form.dataset.bolag ? [{ id: form.dataset.bolag, namn: namnFor(form.dataset.bolag) }] : [];
  let befintlig: Falt | null = null;
  // En ny sida i anteckningsboken har sitt id från början, så att den sparas som samma anteckning varje gång.
  let nyId: string | null = null;
  // Mallen för en ny sida (en ny vecka i Veckoplanering, src/lib/veckoplanering.ts): rubriken, dagen och texten den
  // börjar med. Lämnas sidan orörd är den fortfarande tom.
  let mall: Mall | null = null;
  try {
    const f = form.querySelector('script[data-falt]');
    befintlig = f ? (JSON.parse(f.textContent ?? 'null') as Falt) : null;
  } catch {
    befintlig = null;
  }
  // Det jag sparat efter bygget går före det bygget känner.
  if (befintlig) {
    const k = kvitton()[befintlig.id];
    if (k?.falt) befintlig = k.falt;
  }
  let bolag: { id: string; namn: string; ny?: boolean }[] = [];
  let provaRord = false;
  let pagar = 0;
  let sparar = false;
  let red: Redigerare | null = null;
  const aktuelltId = () => befintlig?.id ?? nyId;

  const sort = (): Sort => (sortRadios.find((r) => r.checked)?.value as Sort) ?? 'tanke';
  /** Beskedet under rutan – och kort i verktygsraden på sidan i anteckningsboken (kort). */
  const visaStatus = (text: string, klass = '', knapp?: { text: string; gor: () => void }, kort?: string) => {
    status.textContent = text;
    status.className = `an-status${klass ? ` an-status--${klass}` : ''}`;
    if (knapp) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'an-lanknapp';
      b.textContent = knapp.text;
      b.addEventListener('click', knapp.gor);
      status.append(' ', b);
    }
    if (vstatus) {
      vstatus.textContent = kort ?? text;
      vstatus.className = `an-vstatus${klass ? ` an-vstatus--${klass}` : ''}`;
    }
  };
  const rita = () => {
    chips.replaceChildren(
      ...bolag.map((b) => {
        const c = document.createElement('span');
        // En flik i anteckningsboken (flik-…) står som en flik, inte som ett bolag.
        c.className = arFlik(b.id) ? 'an-chip an-chip--flik' : 'an-chip';
        c.textContent = b.namn;
        if (arFlik(b.id)) c.title = `Fliken ${b.namn} i anteckningsboken`;
        else if (b.ny) c.title = 'Ett nytt bolag – sajten får en sida för det när anteckningen sparats';
        const x = document.createElement('button');
        x.type = 'button';
        x.setAttribute('aria-label', `Ta bort ${b.namn}`);
        x.textContent = '×';
        x.addEventListener('click', () => {
          bolag = bolag.filter((y) => y.id !== b.id);
          rita();
          andrat();
        });
        c.append(x);
        return c;
      }),
    );
    gissa();
    sammanfatta();
    bed?.rita();
  };
  const laggTill = (b: { id: string; namn: string; ny?: boolean } | null) => {
    if (!b || bolag.some((x) => x.id === b.id)) return;
    bolag.push(b);
    rita();
    andrat();
  };
  // Rutan på sidan växer med texten; i skrivläget fyller texten ytan och höjden sätts av sidans form (flex).
  const vaxa = () => {
    if (stor() || ta.hidden) {
      ta.style.height = '';
      return;
    }
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(Math.max(ta.scrollHeight + 2, Math.max(224, window.innerHeight * 0.45)), window.innerHeight * 0.85)}px`;
  };
  // Raden som visar sorten, bolagen, dagen och rubriken när fälten är ihopfällda.
  const sammanfatta = () => {
    if (!sammanfattning) return;
    const delar = [
      SORT_NAMN[sort()],
      bolag.length ? bolag.map((b) => b.namn).join(', ') : 'inget bolag',
      datumIn.value ? kortAr(datumIn.value) : '',
      titelIn.value.trim() ? `”${titelIn.value.trim()}”` : '',
      // Övertygelse eller risk/reward jag ändrat och inte sparat syns också när fälten är ihopfällda.
      bed && vantandeNyckel(bed.vantande()) ? 'bedömningen ändrad' : '',
    ].filter(Boolean);
    sammanfattning.replaceChildren();
    const t = document.createElement('span');
    t.textContent = delar.join(' · ');
    const b = document.createElement('b');
    b.textContent = 'Ändra';
    sammanfattning.append(t, b);
  };
  const fallIhop = (ihop: boolean) => {
    const ja = ihop && stor() && smal.matches;
    form.classList.toggle('an-kompakt', ja);
    ram?.classList.toggle('an-ram--kompakt', ja);
    if (sammanfattning) sammanfattning.hidden = !ja;
    if (ja) sammanfatta();
  };
  // Förslaget på bolag ur texten, när inget bolag är valt.
  let gissat: string | null = null;
  const gissa = () => {
    gissat = null;
    forslag.hidden = true;
    // Inget förslag när ett bolag redan står där – och inte i veckoplaneringen, där bolagen i texten är att göra.
    if (bolag.some((b) => !arFlik(b.id) || b.id === VECKOPLANERING)) return;
    // Bara bolag – en flik föreslås aldrig.
    const id = gissaBolag([titelIn.value, ta.value.slice(0, 2000)], kandidater().filter((k) => !arFlik(k.id)));
    if (!id) return;
    gissat = id;
    forslag.replaceChildren();
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'an-lanknapp';
    b.textContent = `Gäller det ${namnFor(id)}?`;
    b.addEventListener('click', () => laggTill({ id, namn: namnFor(id) }));
    forslag.append(b);
    forslag.hidden = false;
  };

  const lage = (): Utkast => ({ sort: sort(), titel: titelIn.value, datum: datumIn.value, text: ta.value, bolag, prova: prova.checked, tid: new Date().toISOString(), bed: bed?.vantande() ?? {} });
  const fyll = (u: Partial<Utkast> & { bolag?: Utkast['bolag'] }) => {
    if (u.sort) for (const r of sortRadios) r.checked = r.value === u.sort;
    titelIn.value = u.titel ?? '';
    datumIn.value = u.datum || idag();
    ta.value = u.text ?? '';
    bolag = u.bolag ? [...u.bolag] : [];
    prova.checked = Boolean(u.prova);
    red?.satt(ta.value);
    bed?.satt(u.bed);
    rita();
    vaxa();
    sammanfatta();
  };
  const grund = (): Utkast =>
    befintlig
      ? {
          sort: befintlig.sort,
          titel: befintlig.titel,
          datum: befintlig.datum,
          text: befintlig.text,
          bolag: befintlig.bolag.map((id) => ({ id, namn: namnFor(id, befintlig!.bolagsnamn?.[id]), ...(befintlig!.bolagsnamn?.[id] ? { ny: true } : {}) })),
          // En ny version prövas bara om jag kryssar i det igen.
          prova: false,
          tid: '',
        }
      : {
          sort: mall?.sort ?? ((form.dataset.sort as Sort) || 'tanke'),
          titel: mall?.titel ?? '',
          datum: mall?.datum || idag(),
          text: mall?.text ?? '',
          bolag: fast.map((b) => ({ ...b })),
          prova: mall?.prova ?? PROVA_FORVALT.includes(mall?.sort ?? ((form.dataset.sort as Sort) || 'tanke')),
          tid: '',
        };
  const likaAnteckning = (a: Utkast, b: Utkast) =>
    a.text === b.text && a.titel === b.titel && a.sort === b.sort && a.datum === b.datum && a.prova === b.prova && a.bolag.map((x) => x.id).join() === b.bolag.map((x) => x.id).join();
  const lika = (a: Utkast, b: Utkast) => likaAnteckning(a, b) && vantandeNyckel(a.bed) === vantandeNyckel(b.bed);
  // Det som senast sparats (eller lästs in) – det jag ändrat är det som skiljer sig från det.
  let sparat: Utkast = grund();
  const likaGrund = () => lika(lage(), sparat);
  const underlag = (): Underlag => ({ ...lage(), bolag: bolag.map((b) => ({ ...b })), id: aktuelltId(), nyckel });

  let timer = 0;
  let autoTimer = 0;
  function andrat() {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      const rent = likaGrund();
      if (rent) skriv(nyckel, null);
      else skriv(nyckel, lage());
      if (sida()) {
        // Sidan i anteckningsboken sparas när jag går vidare – och efter en minut utan att jag skrivit.
        window.clearTimeout(autoTimer);
        if (!rent) autoTimer = window.setTimeout(() => sparaOmAndrad(), 60000);
        if (!sparar && !rent) visaStatus('Ändrad – sparas när du går till en annan sida, eller med Ctrl+S.', 'tyst', undefined, 'Inte sparad än');
        // Tillbaka som det var (ångrat): beskedet om en ändring går.
        else if (!sparar && rent && vstatus?.textContent === 'Inte sparad än') visaStatus('');
      } else if (!rent && !sparar && !status.classList.contains('an-status--fel')) visaStatus(`Utkastet sparat i webbläsaren ${klockslag()}.`, 'tyst');
      form.dispatchEvent(new CustomEvent('anteckning:utkast', { bubbles: true, detail: { id: aktuelltId(), titel: titelIn.value.trim() || rubrikUr(ta.value) } }));
    }, 500);
  }

  // Börja: grunden, och ett utkast som inte sparats om det finns.
  const borja = () => {
    fyll(grund());
    sparat = grund();
    const u = las<Utkast | null>(nyckel, null);
    if (u && (u.text || u.titel || vantandeNyckel(u.bed))) {
      fyll(u);
      provaRord = true;
      visaStatus(
        `Utkastet från ${kortAr(u.tid)} ${klockslag(new Date(u.tid))} är tillbaka.`,
        'tyst',
        {
          text: 'Släng utkastet',
          gor: () => {
            skriv(nyckel, null);
            fyll(grund());
            visaStatus('');
          },
        },
        'Utkast – inte sparat',
      );
    }
  };
  borja();

  // ---------------------------------------------------------------- Spara
  // Sparningarna görs en i taget. u är det som stod i rutan när jag sparade – på sidan i anteckningsboken kan jag ha
  // gått vidare till en annan sida innan sparningen är klar (aktuell() säger om den fortfarande står i rutan).
  let kedja: Promise<unknown> = Promise.resolve();
  const spara = (u: Underlag, hur: 'knapp' | 'auto', keepalive = false): Promise<Falt | null> => {
    const p = kedja.then(() => gor(u, hur, keepalive));
    kedja = p.catch(() => null);
    return p;
  };
  async function gor(u: Underlag, hur: 'knapp' | 'auto', keepalive: boolean): Promise<Falt | null> {
    const aktuell = () => u.nyckel === nyckel;
    if (aktuell() && sida() && lika(u, sparat)) return null;
    // Övertygelse och risk/reward jag ändrat sparas efter anteckningen, som de länkar till. En ändring där det ena fattas
    // väntar kvar: på sidan i boken sparas anteckningen ändå, i rutan säger Spara till först.
    const bedVantar = Boolean(bed?.attSpara(u.bed ?? {}));
    const saknas = bed?.saknas(u.bed ?? {}) ?? [];
    const harText = Boolean(u.text.trim());
    // Anteckningen sparas när den ändrats – i rutan utanför boken också oförändrad (Spara ny version), utom när det bara
    // är bedömningen jag ändrat.
    const medAnteckning = harText && (!likaAnteckning(u, sparat) || (!sida() && !bedVantar));
    if (saknas.length && !sida() && hur === 'knapp') {
      visaStatus(`Välj också ${ochLista(saknas)} – eller klicka en gång till på det du ändrat, så står det kvar som det var.`, 'fel');
      return null;
    }
    if (!medAnteckning && !bedVantar) {
      if (saknas.length) {
        if (aktuell()) visaStatus(`Välj också ${ochLista(saknas)} – då sparas bedömningen.`, 'tyst', undefined, `Välj också ${saknas[0].replace(/ för .*/, '')}`);
      } else if (!harText && hur === 'knapp') {
        visaStatus('Skriv anteckningen först.', 'fel');
        if (red) red.fokus('end');
        else ta.focus();
      }
      return null;
    }
    if (medAnteckning && /#uppladdning-/.test(u.text)) {
      if (hur === 'knapp') visaStatus('En bild laddas fortfarande upp – vänta ett ögonblick och spara igen.', 'fel');
      else if (aktuell()) {
        window.clearTimeout(autoTimer);
        autoTimer = window.setTimeout(() => sparaOmAndrad(), 3000);
      }
      return null;
    }
    const id = u.id ?? nyttId();
    if (aktuell()) {
      sparar = true;
      for (const k of sparaKnappar) k.disabled = true;
      visaStatus('Sparar …', 'tyst');
    }
    try {
      const falt = medAnteckning
        ? await sparaAnteckning(
            {
              id,
              sort: u.sort,
              titel: u.titel.trim(),
              egenTitel: u.titel.trim() !== '',
              bolag: u.bolag.map((b) => b.id),
              // Namnen på bolagen sajten inte känner, så att bolagssidan får namnet och inte id:t – och alltid flikarnas
              // namn, så att fliken heter som jag skrev den på alla enheter.
              bolagsnamn: Object.fromEntries(u.bolag.filter((b) => b.ny || arFlik(b.id)).map((b) => [b.id, b.namn])),
              datum: u.datum || idag(),
              text: u.text.replace(/\s+$/, ''),
              prova: u.prova,
            },
            { tyst: sida() || !aktuell(), keepalive },
          )
        : null;
      // Bedömningen länkar till anteckningen: den jag nyss sparade, eller den som står i rutan (sparad förut).
      const lank = falt ? { id: falt.id, titel: falt.titel } : harText && u.id ? { id: u.id, titel: u.titel.trim() || rubrikUr(u.text) || SORT_NAMN[u.sort] } : null;
      let sparade: Sparad[] = [];
      let bedFel = '';
      if (bedVantar && bed) {
        try {
          sparade = await bed.spara(u.bed ?? {}, { anteckning: lank, keepalive });
        } catch (err) {
          bedFel = err instanceof Error ? err.message : 'Det gick inte att spara.';
        }
      }
      const kl = klockslag();
      const bedText = sparade.length
        ? ` ${
            sparade.length === 1
              ? `Bedömningen av ${sparade[0].namn} – övertygelse ${sparade[0].ov}, risk/reward ${sparade[0].rr} –`
              : `Bedömningarna av ${ochLista(sparade.map((x) => x.namn))}`
          } syns i Portföljkonstruktion och på bolagssidan när sajten byggts om.`
        : '';
      const efter = bedFel ? ` Bedömningen gick inte att spara: ${bedFel} Den står kvar och sparas nästa gång.` : saknas.length ? ` Välj också ${ochLista(saknas)} – då sparas bedömningen.` : '';
      if (!aktuell()) {
        // En sida jag lämnat: utkastet går när det som sparades är det som stod där – och inget av bedömningen väntar.
        const kvar = las<Utkast | null>(u.nyckel, null);
        if (!bedFel && !saknas.length && (!kvar || (kvar.text === u.text && kvar.titel === u.titel))) skriv(u.nyckel, null);
      } else if (sida()) {
        // Sidan står kvar: nästa sparning blir en ny version av samma anteckning.
        if (falt) {
          befintlig = falt;
          nyId = null;
        }
        sparat = { ...u, bed: {}, bolag: u.bolag.map((b) => ({ ...b })) };
        if (likaGrund()) skriv(nyckel, null);
        else skriv(nyckel, lage());
        const sparadText = falt ? `Sparad ${kl}. Den syns på alla enheter när sajten byggts om, om ett par minuter.` : '';
        if (bedFel) {
          visaStatus(`${sparadText}${efter}`.trim(), 'fel', undefined, 'Bedömningen kunde inte sparas');
          window.clearTimeout(autoTimer);
          autoTimer = window.setTimeout(() => sparaOmAndrad(), 60000);
        } else {
          const kort = falt ? `Sparad ${kl}` : `Bedömningen sparad ${kl}`;
          visaStatus(`${sparadText}${bedText}${efter}`.trim(), 'ok', undefined, saknas.length ? `${kort} – välj också ${saknas[0].replace(/ för .*/, '')}` : kort);
        }
      } else if (bedFel) {
        // Anteckningen sparades men inte bedömningen: rutan står kvar med ändringen, och nästa Spara är en ny version.
        if (falt) befintlig = falt;
        sparat = grund();
        skriv(nyckel, lage());
        visaStatus(`${falt ? `Sparad ${kl}.` : ''}${efter}`.trim(), 'fel');
      } else {
        skriv(nyckel, null);
        visaStatus(`${falt ? `Sparad ${kl}. Den syns här direkt och på alla enheter när sajten byggts om, om ett par minuter.` : ''}${bedText}`.trim(), 'ok');
        if (befintlig) befintlig = falt ?? befintlig;
        else {
          fyll(grund());
          provaRord = false;
        }
        sparat = grund();
        form.dispatchEvent(new CustomEvent('anteckning:klar', { bubbles: true, detail: { falt } }));
      }
      return falt;
    } catch (err) {
      if (aktuell()) {
        visaStatus(err instanceof Error ? err.message : 'Det gick inte att spara.', 'fel', undefined, 'Kunde inte spara – utkastet finns kvar');
        if (sida()) {
          window.clearTimeout(autoTimer);
          autoTimer = window.setTimeout(() => sparaOmAndrad(), 60000);
        }
      }
      return null;
    } finally {
      if (aktuell()) {
        sparar = false;
        for (const k of sparaKnappar) k.disabled = false;
      }
    }
  }
  /** Sidan i anteckningsboken sparas om något ändrats – när jag går vidare, efter en stund eller när fliken döljs. */
  const sparaOmAndrad = (keepalive = false) => {
    window.clearTimeout(autoTimer);
    if (sida() && !likaGrund()) void spara(underlag(), 'auto', keepalive);
  };

  // Anteckningsboken använder samma ruta för alla sidor: anteckning:ladda byter till en ny anteckning om ett bolag (bolag,
  // nyckel, id för en ny sida i boken) eller till att ändra en (falt). Det som stod i rutan sparas först som utkast – och
  // på sidan i boken på sajten. anteckning:avbryt stänger rutan som Stäng, med utkastet kvar.
  form.addEventListener('anteckning:ladda', (e) => {
    const d = (e as CustomEvent<{ falt?: Falt | null; id?: string; bolag?: { id: string; namn: string; ny?: boolean }[]; sort?: Sort; nyckel: string; rubrik?: string; kasta?: boolean; mall?: Mall }>).detail;
    window.clearTimeout(timer);
    window.clearTimeout(autoTimer);
    // kasta: sidan togs bort (eller den nya sidan slängdes) – det som stod i rutan sparas inte.
    if (d.kasta) skriv(nyckel, null);
    else if (!likaGrund()) {
      skriv(nyckel, lage());
      if (sida()) void spara(underlag(), 'auto');
    }
    nyckel = UTKAST + d.nyckel;
    befintlig = d.falt ?? null;
    if (befintlig) {
      const k = kvitton()[befintlig.id];
      if (k?.falt) befintlig = k.falt;
    }
    nyId = befintlig ? null : (d.id ?? null);
    fast = (d.bolag ?? []).map((b) => ({ ...b }));
    mall = befintlig ? null : (d.mall ?? null);
    if (d.sort) form.dataset.sort = d.sort;
    provaRord = false;
    visaStatus('');
    borja();
    for (const k of sparaKnappar) if (!k.dataset.verktyg) k.innerHTML = befintlig ? '<span class="an-langord">Spara ny version</span><span class="an-kortord">Spara</span>' : 'Spara';
    if (rubrikEl && d.rubrik) rubrikEl.textContent = d.rubrik;
  });

  // Anteckningsboken frågar om sidan i rutan är en ny sida jag inte rört (src/lib/bok.ts) – den slängs när jag går
  // vidare. Händelsen är synkron: svaret står i detail när dispatchEvent kommer tillbaka.
  form.addEventListener('anteckning:fraga', (e) => {
    const d = (e as CustomEvent<{ orord?: boolean }>).detail;
    if (d) d.orord = !befintlig && likaGrund();
  });

  // Anteckningsboken lämnar sidan utan att ge rutan en ny (en analys öppnas i stället): sidan sparas om den ändrats.
  form.addEventListener('anteckning:sparanu', () => sparaOmAndrad());

  // Fälten fälls ihop när jag börjar skriva i texten (skrivläget, liten skärm), och fälls ut med raden överst.
  ta.addEventListener('focus', () => fallIhop(true));
  sammanfattning?.addEventListener('click', () => {
    fallIhop(false);
    form.querySelector<HTMLElement>('.an-sort:has(input:checked) input, .an-sort input')?.focus({ preventScroll: true });
  });
  // Rutan bytte läge (skrivläget eller rutan på sidan), eller öppnades.
  form.addEventListener('anteckning:storlek', () => {
    vaxa();
    if (!stor()) fallIhop(false);
  });
  form.addEventListener('anteckning:oppnad', () => {
    startaRedigerare();
    bed?.rita();
    vaxa();
    sammanfatta();
    if (!status.textContent && !matchMedia('(pointer: coarse)').matches)
      visaStatus('Ctrl+Enter sparar, Esc stänger. Utkastet sparas i webbläsaren medan du skriver.', 'tyst');
  });
  // Markören i texten (eller i rubriken): anteckning:fokus med var start, end eller titel.
  form.addEventListener('anteckning:fokus', (e) => {
    const v = (e as CustomEvent<{ var?: 'start' | 'end' | 'titel' | 'ruta' }>).detail?.var ?? 'end';
    if (v === 'titel') titelIn.focus({ preventScroll: true });
    else if (red) red.fokus(v);
    else {
      ta.focus({ preventScroll: true });
      ta.selectionStart = ta.selectionEnd = v === 'start' ? 0 : ta.value.length;
      if (v !== 'start') ta.scrollTop = ta.scrollHeight;
    }
  });
  for (const r of sortRadios)
    r.addEventListener('change', () => {
      // Pröva med Sparringpartnern följer sorten i en ny anteckning – tills jag själv kryssat i eller ur.
      if (!befintlig && !provaRord) prova.checked = PROVA_FORVALT.includes(sort());
      andrat();
    });
  prova.addEventListener('change', () => {
    provaRord = true;
    andrat();
  });
  titelIn.addEventListener('input', () => {
    andrat();
    gissa();
    sammanfatta();
  });
  // Enter i rubriken går till texten, som i OneNote.
  titelIn.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    if (red) red.fokus('start');
    else ta.focus();
  });
  datumIn.addEventListener('change', () => {
    andrat();
    sammanfatta();
  });
  let gissaTimer = 0;
  ta.addEventListener('input', () => {
    vaxa();
    andrat();
    window.clearTimeout(gissaTimer);
    gissaTimer = window.setTimeout(gissa, 700);
  });
  bolagIn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      laggTill(tolkaBolag(bolagIn.value));
      bolagIn.value = '';
    } else if (e.key === 'Backspace' && !bolagIn.value && bolag.length) {
      bolag.pop();
      rita();
      andrat();
    }
  });
  // Ett val i listan (datalist) är ett helt namn – lägg till det direkt. Ett namn jag skriver själv läggs till med
  // Enter, komma eller när jag lämnar rutan.
  bolagIn.addEventListener('input', (e) => {
    const typ = (e as InputEvent).inputType;
    if (typ && typ !== 'insertReplacementText') return;
    const n = norm(bolagIn.value);
    if (n && kandidater().some((k) => norm(k.namn) === n)) {
      laggTill(tolkaBolag(bolagIn.value));
      bolagIn.value = '';
    }
  });
  bolagIn.addEventListener('blur', () => {
    if (bolagIn.value.trim()) {
      laggTill(tolkaBolag(bolagIn.value));
      bolagIn.value = '';
    }
  });

  // ---------------------------------------------------------------- Bilderna
  const laddaUppBild = async (fil: File): Promise<{ sokvag: string; alt: string }> => {
    pagar++;
    visaStatus('Laddar upp bilden …', 'tyst');
    try {
      const { sokvag } = await laddaUpp(await forbered(fil));
      visaStatus('Bilden är sparad.', 'tyst');
      return { sokvag, alt: bildtext(fil) };
    } finally {
      pagar--;
    }
  };
  // I textrutan (utan redigeraren): där markören står, på en egen rad. Platshållaren byts mot bilden när den sparats.
  const bilder = async (filer: File[]) => {
    if (red) {
      red.bilder(filer);
      return;
    }
    for (const fil of filer) {
      const nr = slump(6);
      const plats = `![Laddar upp bild …](#uppladdning-${nr})`;
      const s = ta.selectionStart ?? ta.value.length;
      const e = ta.selectionEnd ?? s;
      const fore = ta.value.slice(0, s);
      const efter = ta.value.slice(e);
      const ins = `${fore && !fore.endsWith('\n') ? '\n' : ''}${plats}\n`;
      ta.value = fore + ins + efter;
      ta.selectionStart = ta.selectionEnd = fore.length + ins.length;
      vaxa();
      try {
        const { sokvag, alt } = await laddaUppBild(fil);
        ta.value = ta.value.replace(plats, `![${alt}](${sokvag})`);
      } catch (err) {
        ta.value = ta.value.replace(`${plats}\n`, '').replace(plats, '');
        visaStatus(err instanceof Error ? err.message : 'Bilden gick inte att spara.', 'fel');
      } finally {
        vaxa();
        andrat();
      }
    }
  };
  const bildfiler = (dt: DataTransfer | null | undefined): File[] => {
    if (!dt) return [];
    const f = Array.from(dt.files ?? []).filter((x) => x.type.startsWith('image/'));
    if (f.length) return f;
    return Array.from(dt.items ?? [])
      .filter((it) => it.kind === 'file' && it.type.startsWith('image/'))
      .map((it) => it.getAsFile())
      .filter((x): x is File => Boolean(x));
  };
  ta.addEventListener('paste', (e) => {
    const f = bildfiler(e.clipboardData);
    // Celler ur Excel har ofta en bild med sig – då klistras texten in som vanligt (blir en tabell).
    if (!f.length || e.clipboardData?.getData('text/plain').trim()) return;
    e.preventDefault();
    bilder(f);
  });
  ta.addEventListener('dragover', (e) => {
    if ([...(e.dataTransfer?.types ?? [])].includes('Files')) e.preventDefault();
  });
  ta.addEventListener('drop', (e) => {
    const f = bildfiler(e.dataTransfer);
    if (!f.length) return;
    e.preventDefault();
    bilder(f);
  });
  bildKnapp?.addEventListener('click', () => bildVal?.click());
  bildVal?.addEventListener('change', () => {
    const f = [...(bildVal.files ?? [])];
    bildVal.value = '';
    if (f.length) bilder(f);
  });

  // ---------------------------------------------------------------- Redigeraren
  // Laddas när webbläsaren har tid (och senast när rutan öppnas); tills dess, och om den inte går att ladda, står
  // textrutan där. Det jag skriver i redigeraren hamnar i textrutan som text (src/lib/redigerare.ts, tillText), så att
  // utkastet, förslaget på bolag och sparandet fungerar som förut.
  let laddar = false;
  function startaRedigerare() {
    if (red || laddar || !yta) return;
    laddar = true;
    import('./redigerare')
      .then(({ skapaRedigerare }) => {
        const fokus = document.activeElement === ta;
        red = skapaRedigerare({
          yta,
          verktyg,
          md: ta.value,
          platshallare: 'Skriv … Klistra in skärmdumpar, celler ur Excel och text ur OneNote.',
          andrad: (md) => {
            ta.value = md;
            ta.dispatchEvent(new Event('input'));
          },
          fokuserad: () => fallIhop(true),
          laddaUpp: laddaUppBild,
          fel: (text) => visaStatus(text, 'fel'),
        });
        ta.hidden = true;
        yta.hidden = false;
        form.classList.add('an-wysiwyg');
        if (fokus) red.fokus('end');
      })
      .catch(() => {
        laddar = false;
      });
  }
  const ledig = (window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  if (ledig) ledig.call(window, () => startaRedigerare(), { timeout: 2000 });
  else setTimeout(startaRedigerare, 400);

  // ---------------------------------------------------------------- Tangenterna, Stäng och Spara
  // Ctrl+Enter och Ctrl+S (⌘) sparar; Esc stänger med utkastet kvar.
  const stangRutan = () => {
    window.clearTimeout(timer);
    if (likaGrund()) skriv(nyckel, null);
    else skriv(nyckel, lage());
    if (!sparar && !status.classList.contains('an-status--fel')) visaStatus(likaGrund() ? '' : `Utkastet finns kvar – ${klockslag()}.`, 'tyst');
    form.dispatchEvent(new CustomEvent('anteckning:stang', { bubbles: true }));
  };
  form.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === 's' || e.key === 'S') && (e.ctrlKey || e.metaKey) && !e.altKey) {
      e.preventDefault();
      form.requestSubmit();
    } else if (e.key === 'Escape' && ram?.dataset.anStangbar === 'ja' && !(e.target as HTMLElement).matches('[data-bolaginput]')) {
      e.preventDefault();
      stangRutan();
    }
  });
  form.querySelector('[data-avbryt]')?.addEventListener('click', stangRutan);
  form.addEventListener('anteckning:avbryt', () => {
    if (ram && !ram.hidden && !sida()) stangRutan();
  });
  // Krysset i rutans överkant gör samma sak som Stäng.
  ram?.querySelector('[data-an-stang]')?.addEventListener('click', stangRutan);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (sparar && !sida()) return;
    if (bolagIn.value.trim()) {
      laggTill(tolkaBolag(bolagIn.value));
      bolagIn.value = '';
    }
    if (sida() && likaGrund()) {
      if (!sparar) visaStatus('Inget nytt att spara.', 'tyst', undefined, status.classList.contains('an-status--ok') ? vstatus?.textContent ?? '' : 'Inget nytt att spara');
      return;
    }
    if (pagar) {
      visaStatus('Väntar på att bilden laddats upp …', 'tyst');
      while (pagar) await new Promise((r) => setTimeout(r, 200));
    }
    window.clearTimeout(timer);
    await spara(underlag(), 'knapp');
  });
  // Utkastet sparas också när sidan lämnas – och sidan i anteckningsboken på sajten.
  window.addEventListener('pagehide', () => {
    if (!likaGrund()) skriv(nyckel, lage());
    sparaOmAndrad(true);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') sparaOmAndrad(true);
  });
}

// ---------------------------------------------------------------- Listorna

/** Ett kort för en anteckning som sparats efter bygget – samma form som AnteckningKort.astro. */
function kortHtml(f: Falt, visaBolag: boolean): string {
  const text = utanRubrikrad(f.text, f.titel);
  const ren = renText(text);
  const helt = ren.length <= 600;
  // Bolagen leder till bolagssidan, flikarna till fliken i anteckningsboken.
  const bolagRad =
    visaBolag && f.bolag.length
      ? `<p class="an-kort-bolag sans">${f.bolag
          .map((id) => `<a href="${arFlik(id) ? `/anteckningar/?bolag=${esc(id)}` : `/bolag/${esc(id)}/`}">${esc(namnFor(id, f.bolagsnamn?.[id]))}</a>`)
          .join(' · ')}</p>`
      : '';
  return `<div class="an-kort-huvud sans">
      <span class="tagg tagg--massing">${esc(SORT_NAMN[f.sort])}</span>
      <a class="an-kort-titel" href="/anteckningar/${esc(f.id)}/">${esc(f.titel)}</a>
      <span class="meta an-kort-dag">${esc(kortAr(f.datum))}</span>
      <span class="tagg tagg--ljus" title="Visas så här tills sajten byggts om">Sparad nu</span>
      ${f.prova ? '<span class="tagg tagg--tyst">Väntar på Sparringpartnern</span>' : ''}
    </div>
    ${bolagRad}
    ${helt ? `<div class="an-text prosa">${anteckningHtml(text)}</div>` : `<p class="an-utdrag">${esc(utdrag(ren))}</p><details class="an-hela"><summary>Visa hela</summary><div class="an-text prosa">${anteckningHtml(text)}</div></details>`}`;
}

/** Listorna på sidan: det jag sparat eller tagit bort efter bygget visas direkt. En lista med data-bolag tar bara
 *  anteckningar om det bolaget. */
export function uppdateraListor(): void {
  const k = kvitton();
  for (const lista of document.querySelectorAll<HTMLElement>('[data-an-lista]')) {
    const bolagFilter = lista.dataset.bolag || '';
    const visaBolag = lista.dataset.visaBolag !== 'nej';
    const kort = lista.querySelector<HTMLElement>('[data-an-kortlista]') ?? lista;
    let nytt = false;
    for (const [id, kv] of Object.entries(k)) {
      const fanns = lista.querySelector<HTMLElement>(`[data-an-id="${CSS.escape(id)}"]`);
      if (kv.borttagen) {
        if (fanns) fanns.hidden = true;
        continue;
      }
      const f = kv.falt;
      if (!f) continue;
      if (bolagFilter && !f.bolag.includes(bolagFilter)) {
        if (fanns) fanns.hidden = true;
        continue;
      }
      // Kvittensen är nyare än bygget (kvitton() jämför med data-byggd) och går före kortet bygget ritade – utom när
      // kortet redan är kvittensens (ritat förut på sidan).
      if (fanns && fanns.dataset.anInlagg && fanns.dataset.anInlagg === f.inlagg) continue;
      const el = fanns ?? document.createElement('article');
      el.className = 'an-kort an-kort--ny';
      el.dataset.anId = f.id;
      el.dataset.anAndrad = f.andrad ?? kv.tid;
      el.dataset.anInlagg = f.inlagg ?? '';
      el.dataset.anSort = f.sort;
      el.dataset.anBolag = f.bolag.join(' ');
      el.dataset.anSok = [f.titel, ...f.bolag.map((b) => namnFor(b, f.bolagsnamn?.[b])), renText(f.text)].join(' ').toLowerCase();
      el.id = f.id;
      el.hidden = false;
      el.innerHTML = kortHtml(f, visaBolag);
      if (!fanns) {
        kort.prepend(el);
        nytt = true;
      }
    }
    if (nytt) for (const t of lista.querySelectorAll<HTMLElement>('[data-an-tom]')) t.hidden = true;
    lista.dispatchEvent(new CustomEvent('anteckning:listan', { bubbles: true }));
  }
}

// ---------------------------------------------------------------- Knapparna Ta bort och Återställ

function kopplaKnappar() {
  document.addEventListener('click', async (e) => {
    const bort = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-an-ta-bort]');
    if (bort) {
      // Två tryck: det första frågar, det andra tar bort.
      if (bort.dataset.fraga !== 'ja') {
        bort.dataset.fraga = 'ja';
        const forut = bort.textContent;
        bort.textContent = 'Tryck igen för att ta bort';
        window.setTimeout(() => {
          bort.dataset.fraga = '';
          bort.textContent = forut;
        }, 4000);
        return;
      }
      bort.disabled = true;
      try {
        await taBortAnteckning(bort.dataset.anTaBort!, bort.dataset.titel ?? '');
        bort.textContent = 'Borttagen';
      } catch (err) {
        bort.disabled = false;
        bort.textContent = err instanceof Error ? err.message : 'Det gick inte att ta bort.';
      }
      return;
    }
    const ater = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-an-aterstall]');
    if (ater) {
      ater.disabled = true;
      try {
        const f = JSON.parse(ater.dataset.anAterstall ?? '{}') as Falt;
        await sparaAnteckning({ ...f, egenTitel: true, prova: false });
        ater.textContent = 'Återställd';
      } catch (err) {
        ater.disabled = false;
        ater.textContent = err instanceof Error ? err.message : 'Det gick inte att återställa.';
      }
    }
  });
}

let startat = false;
let oppnaFn: ((ruta: HTMLElement | null) => void) | null = null;
/** Öppnar en ruta (ramen med data-an-ruta-ram) – i skrivläget eller på sidan, som + Ny anteckning och Ändra. */
export function oppnaRuta(ruta: HTMLElement | null): void {
  oppnaFn?.(ruta);
}
/** Kopplar rutorna, knapparna och listorna på sidan – en gång. */
export function anteckningar(): void {
  for (const f of document.querySelectorAll<HTMLFormElement>('form[data-an-ruta]')) kopplaRuta(f);
  if (startat) return;
  startat = true;
  // En bild jag nyss klistrat in syns direkt, och sajtens fil när den byggts om (src/lib/bildforhands.ts).
  bevakaBilder();
  // Talet Bedömning överst på bolagssidan visar det jag sparat i anteckningarna direkt (src/lib/bedomningsrad.ts).
  visaSparadeTal();
  document.addEventListener('anteckning:bedomning', () => visaSparadeTal());
  kopplaKnappar();
  uppdateraListor();
  document.addEventListener('anteckning:sparad', () => uppdateraListor());
  // Skrivläget: en öppen ruta fyller fönstret (förvalt) – eller står på sidan (Mindre). Valet sparas i webbläsaren.
  // I skrivläget följer rutan det synliga fönstret (visualViewport): med tangentbordet uppe på mobilen slutar den ovanför
  // det, så att texten och Spara syns.
  const villStor = () => las<string>(SKRIVLAGE, 'stor') !== 'ruta';
  const folj = new WeakMap<HTMLElement, () => void>();
  const satStor = (ram: HTMLElement, pa: boolean) => {
    // Sidan i anteckningsboken står alltid på sidan.
    if (ram.classList.contains('an-ram--sida')) pa = false;
    ram.classList.toggle('an-ram--stor', pa);
    const knapp = ram.querySelector<HTMLButtonElement>('[data-an-storlek]');
    if (knapp) {
      knapp.textContent = pa ? 'Mindre' : 'Större';
      knapp.title = pa ? 'Visa rutan på sidan i stället' : 'Skrivläget – rutan fyller fönstret';
    }
    folj.get(ram)?.();
    folj.delete(ram);
    const vv = window.visualViewport;
    if (pa && vv) {
      const passa = () => {
        ram.style.top = `${vv.offsetTop}px`;
        ram.style.height = `${vv.height}px`;
      };
      passa();
      vv.addEventListener('resize', passa);
      vv.addEventListener('scroll', passa);
      folj.set(ram, () => {
        vv.removeEventListener('resize', passa);
        vv.removeEventListener('scroll', passa);
        ram.style.top = '';
        ram.style.height = '';
      });
    }
    // Sidan bakom rullar inte medan skrivläget är öppet.
    document.documentElement.classList.toggle('an-skrivlage', Boolean(document.querySelector('.an-ram--stor:not([hidden])')));
    ram.querySelector('form')?.dispatchEvent(new CustomEvent('anteckning:storlek'));
  };
  // En ruta som öppnas med en knapp (+ Ny anteckning, Ändra) eller en länk (#anteckning-ny, Anteckna).
  const oppna = (ruta: HTMLElement | null) => {
    if (!ruta) return;
    ruta.hidden = false;
    for (const k of document.querySelectorAll<HTMLButtonElement>(`[data-an-oppna="${ruta.id}"]`)) k.hidden = true;
    ruta.closest<HTMLElement>('[data-an-oppnas]')?.classList.add('an-oppen');
    satStor(ruta, villStor());
    if (!ruta.classList.contains('an-ram--stor')) ruta.scrollIntoView({ block: 'nearest' });
    const form = ruta.querySelector('form');
    form?.dispatchEvent(new CustomEvent('anteckning:oppnad'));
    // Markören sist – det vanliga är att fylla på en anteckning.
    form?.dispatchEvent(new CustomEvent('anteckning:fokus', { detail: { var: 'end' } }));
  };
  oppnaFn = oppna;
  // Knapparna som öppnar en ruta – också de som ritas efteråt.
  document.addEventListener('click', (e) => {
    const k = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-an-oppna]');
    if (k) oppna(document.getElementById(k.dataset.anOppna!));
  });
  for (const k of document.querySelectorAll<HTMLButtonElement>('[data-an-storlek]'))
    k.addEventListener('click', () => {
      const ram = k.closest<HTMLElement>('[data-an-ruta-ram]');
      if (!ram) return;
      const pa = !ram.classList.contains('an-ram--stor');
      skriv(SKRIVLAGE, pa ? 'stor' : 'ruta');
      satStor(ram, pa);
      if (!pa) ram.scrollIntoView({ block: 'start' });
      ram.querySelector<HTMLTextAreaElement>('textarea')?.focus({ preventScroll: true });
    });
  // Stäng (Esc, krysset) och en anteckning som sparats: rutan stängs – utkastet finns kvar – och knappen som öppnade
  // den kommer tillbaka. #anteckning-ny och ?ny=1 tas ur adressen, så att rutan inte öppnas igen vid en omladdning.
  const stang = (e: Event) => {
    const ram = (e.target as HTMLElement).closest<HTMLElement>('[data-an-ruta-ram]');
    if (!ram || ram.dataset.anStangbar !== 'ja') return;
    ram.hidden = true;
    satStor(ram, false);
    ram.closest<HTMLElement>('[data-an-oppnas]')?.classList.remove('an-oppen');
    for (const k of document.querySelectorAll<HTMLButtonElement>(`[data-an-oppna="${ram.id}"]`)) k.hidden = false;
    const u = new URL(location.href);
    if (u.hash === '#anteckning-ny' || u.searchParams.has('ny')) {
      u.searchParams.delete('ny');
      if (u.hash === '#anteckning-ny') u.hash = document.getElementById('anteckningar') ? '#anteckningar' : '';
      history.replaceState(null, '', u.toString());
    }
  };
  document.addEventListener('anteckning:stang', stang);
  document.addEventListener('anteckning:klar', stang);
  const fran = () => {
    if (location.hash === '#anteckning-ny') oppna(document.getElementById('anteckning-ny'));
  };
  fran();
  window.addEventListener('hashchange', fran);
  // En länk till #anteckning-ny på samma sida (Anteckna i sidhuvudet, på bolagssidan) öppnar rutan också när adressen
  // redan slutar så – då kommer ingen hashchange.
  document.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href]');
    if (!a || a.hash !== '#anteckning-ny' || a.pathname !== location.pathname) return;
    const ruta = document.getElementById('anteckning-ny');
    if (!ruta) return;
    window.setTimeout(() => oppna(ruta), 0);
  });
}
