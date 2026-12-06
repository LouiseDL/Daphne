// Analysen i anteckningsboken i webbläsaren (fliken Analyser, sedan 18 november 2026) – rutan
// src/components/AnalysRuta.astro, som anteckningsboken (src/lib/bok.ts) styr med ladda(), lamna() och html().
//
// Texten är min analys i Analysdatabanken (analysdatabank/_om-analysdatabanken.md): min senaste version, annars Claudes
// utkast – eller versionen jag sparat efter bygget. Den skrivs i redigeraren (src/lib/redigerare.ts) och översätts till
// och från analysens Markdown (src/lib/analysmd.ts). Spara version (och Ctrl+S) sparar en ny version i dagboken, som
// knappen på analysens sida: typ databank, besked version, avser = utkastet, bolaget och hela texten – mina ord, låsta
// som alla inlägg. På datorn sparas den också när jag går till en annan sida i boken, om något ändrats.
//
// Webbläsaren håller två saker, delade med analysens sida (/analysdatabank/<bolag>/), så att jag kan byta mellan dem:
// utkastet medan jag skriver (noterat-analys-<bolag>, { text, tid }) och versionen jag sparat efter bygget
// (noterat-analys-sparad-<bolag>, { text, id, klockslag, tid } – gäller tills sajten byggts om). Granskningen,
// godkännandet och Word står kvar på analysens sida.
//
// Mina egna analyser ur Drive (sedan 18 november 2026, src/lib/egenanalys.ts) skrivs om i samma ruta: texten är den
// senaste versionen, annars originalet, och Spara version sparar en ny version som en anteckning i fliken Analyser –
// analysens sida (/analyser/<id>/) visar den när sajten byggts om. Utkastet och den sparade versionen har nycklarna
// noterat-egenanalys-<id> och noterat-egenanalys-sparad-<id>; analysens sida läser den sparade.
import type { JSONContent } from '@tiptap/core';
import type { Redigerare } from './redigerare';
import { analysRedigeraHtml, tillAnalys, tillEgenAnalys } from './analysmd';
import { forbered, laddaUpp, bildtext } from './dagboksbilder';
import { rakna, utanMarkorer } from './fargkod';
import { arEgenSida, egenSida, raknaFarger, renOrd, sparadNyckel, utkastNyckel, versionsInlagg, VERSION_LANG } from './egenanalys';

type Gemensamt = {
  /** Texten jag arbetar med, som Markdown, och som HTML att läsa (mobilen). */
  text: string;
  html: string;
  ord: number;
  fargkod: { pos: number; neg: number };
  /** Hur många versioner jag sparat. */
  versioner: number;
};
/** Min analys i Analysdatabanken (src/pages/anteckningar/analys/[bolag].json.ts). */
export type DatabankData = Gemensamt & {
  slag?: 'databank';
  bolag: string;
  namn: string;
  utkast: string;
  status: string;
  statusNamn: string;
  /** Köpanalys eller säljanalys när jag valt det när utkastet skrevs – annars null (neutral). */
  inriktning?: string | null;
  aktuell: { slag: 'utkast' | 'version'; id: string; skriven: string; nar: string };
  godkand: string | null;
  omprova: string | null;
  granskning: { nar: string; dom: string | null; galler: boolean; nyckel: string | null; html: string } | null;
};
/** En egen analys ur Drive (src/pages/anteckningar/egen/[id].json.ts). */
export type EgenData = Gemensamt & {
  slag: 'egen';
  id: string;
  bolag: string;
  /** Bolagets namn och analysens rubrik. */
  namn: string;
  titel: string;
  /** Word eller Google Docs, och gällande eller ersatt. */
  typ: string;
  status: string;
  /** Analysens sida, originalet i Drive och originalet som PDF. */
  sida: string;
  original: { namn: string; url: string } | null;
  pdf: string | null;
  aktuell: { slag: 'original' | 'version'; id: string; skriven: string; nar: string };
};
export type AnalysData = DatabankData | EgenData;
export const arEgen = (d: AnalysData): d is EgenData => d.slag === 'egen';
/** Analysens sida i boken: analys-<bolag> eller egen-<id>. */
export const sidaFor = (d: AnalysData): string => (arEgen(d) ? egenSida(d.id) : `analys-${d.bolag}`);
type Sparad = { text: string; id: string; klockslag: string; tid: string };

const LOKAL = (d: AnalysData) => (arEgen(d) ? utkastNyckel(d.id) : `noterat-analys-${d.bolag}`);
const SPARAD = (d: AnalysData) => (arEgen(d) ? sparadNyckel(d.id) : `noterat-analys-sparad-${d.bolag}`);
const MIN = 200;
const MAN = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];

const byggd = () => Date.parse(document.body.dataset.byggd ?? '') || 0;
const idag = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const klockslag = (d = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit' }).format(d).replace(':', '.');
const kortAr = (iso: string) => {
  const d = new Date(iso);
  return `${d.getDate()} ${MAN[d.getMonth()]} ${d.getFullYear()}`;
};
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function las<T>(nyckel: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(nyckel) ?? 'null') as T | null;
  } catch {
    return null;
  }
}
function skriv(nyckel: string, v: unknown) {
  try {
    if (v === null) localStorage.removeItem(nyckel);
    else localStorage.setItem(nyckel, JSON.stringify(v));
  } catch {
    /* privat läge */
  }
}

/** Versionen jag sparat efter bygget – den gäller tills sajten byggts om (också på analysens sida). sida: analysens sida
 *  i boken (analys-<bolag> eller egen-<id>). */
export function sparadNu(sida: string): Sparad | null {
  const nyckel = arEgenSida(sida) ? sparadNyckel(sida.slice('egen-'.length)) : `noterat-analys-sparad-${sida.replace(/^analys-/, '')}`;
  const s = las<Sparad>(nyckel);
  return s && (Date.parse(s.tid) || 0) > byggd() ? s : null;
}

export type Analysruta = {
  /** Visar analysen i rutan (boken har sparat den förra med lamna()). */
  ladda(d: AnalysData): Promise<void>;
  /** Jag går till en annan sida: analysen sparas som en ny version om den ändrats. */
  lamna(): void;
  /** Texten i rutan som HTML, att läsa (mobilen efter en sparning). */
  html(): string;
};

export function kopplaAnalysRuta(ram: HTMLElement): Analysruta {
  const form = ram.querySelector<HTMLFormElement>('form[data-ab-ruta]')!;
  const yta = form.querySelector<HTMLElement>('[data-an-yta]')!;
  const verktyg = form.querySelector<HTMLElement>('[data-an-verktyg]');
  const huvud = form.querySelector<HTMLElement>('[data-ab-huvud]')!;
  const status = form.querySelector<HTMLElement>('[data-status]')!;
  const vstatus = form.querySelector<HTMLElement>('[data-an-vstatus]');
  const ordEl = form.querySelector<HTMLElement>('[data-ab-ord]');
  const bildVal = form.querySelector<HTMLInputElement>('input[type="file"]');
  const sparaKnappar = [...form.querySelectorAll<HTMLButtonElement>('button[type="submit"]')];
  const sida = () => ram.classList.contains('an-ram--sida');

  let red: Redigerare | null = null;
  let d: AnalysData | null = null;
  /** Texten som sparats (min senaste version, utkastet eller det jag sparat nu) – som redigeraren skriver den. */
  let grund = '';
  let nu = '';
  let pagar = 0;
  let timer = 0;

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
      vstatus.replaceChildren(kort ?? text);
      vstatus.className = `an-vstatus${klass ? ` an-vstatus--${klass}` : ''}`;
      if (knapp) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'an-lanknapp';
        b.textContent = knapp.text;
        b.addEventListener('click', knapp.gor);
        vstatus.append(' ', b);
      }
    }
  };
  const raknaOrd = () => {
    if (!ordEl) return;
    if (d && arEgen(d)) {
      const f = raknaFarger(nu);
      ordEl.textContent = `${renOrd(nu).toLocaleString('sv-SE')} ord${f.pos + f.neg ? ` · ${f.pos} gröna och ${f.neg} röda` : ''}`;
      return;
    }
    const f = rakna(nu);
    ordEl.textContent = `${utanMarkorer(nu).split(/\s+/).filter(Boolean).length.toLocaleString('sv-SE')} ord · ${f.pos} gröna och ${f.neg} röda${f.trasig ? ' · en färgmarkering är inte stängd' : ''}`;
  };

  /** Raden överst: rubriken, läget, granskningen och länkarna till analysens sida. */
  const ritaHuvud = (s: Sparad | null) => {
    if (!d) return;
    if (arEgen(d)) return ritaEgetHuvud(d, s);
    const g = d.granskning;
    // Namnet står i analysens egen rubrik (# … i texten) – här läget: vems text det är och när den skrevs.
    const min = s ? `min version, sparad ${s.klockslag} i dag` : d.aktuell.slag === 'version' ? `min version ${d.aktuell.nar}` : `skrivet ${d.aktuell.nar} – ännu inte mina ord`;
    huvud.innerHTML =
      `<p class="ab-lage"><span class="tagg${d.status === 'godkand' && !s ? ' tagg--ljus' : ' tagg--massing'}">${esc(s ? 'Under arbete' : d.statusNamn)}</span>${d.inriktning ? ` <span class="tagg">${esc(d.inriktning)}</span>` : ''} ${esc(min)}` +
      (d.versioner ? ` · ${d.versioner === 1 ? '1 version' : `${d.versioner} versioner`}` : '') +
      (g ? ` · granskad ${esc(g.nar)}${g.dom ? `: ${esc(g.dom)}` : ''}${g.galler && !s ? '' : ' (före ändringarna)'}` : '') +
      (d.omprova ? ` · <span class="ab-omprova">ompröva – ${esc(d.omprova)}</span>` : '') +
      '</p>' +
      `<p class="ab-lankar"><a href="/analysdatabank/${esc(d.bolag)}/">Granska, godkänn och Word på analysens sida</a> · <a href="/bolag/${esc(d.bolag)}/">Bolagssidan</a></p>` +
      '<p class="ab-hjalp">Grön text talar starkt för caset, röd starkt emot – färgkoden i analysen. Noterna står som [^3] i texten och [^3]: … sist. Sparas som en ny version när du går till en annan sida, eller med Spara version.</p>';
    const rub = ram.querySelector<HTMLElement>('[data-ab-rubrik]');
    if (rub) rub.textContent = `${d.namn}: min analys`;
  };
  /** En egen analys: vems text det är och när den skrevs, och länkarna till analysens sida och originalet. */
  const ritaEgetHuvud = (e: EgenData, s: Sparad | null) => {
    const min = s ? `min version, sparad ${s.klockslag} i dag` : e.aktuell.slag === 'version' ? `min version ${e.aktuell.nar}` : `originalet${e.typ ? ` ur ${e.typ}` : ''}${e.aktuell.nar ? `, ${e.aktuell.nar}` : ''}`;
    const n = e.versioner + (s && e.aktuell.id !== s.id ? 1 : 0);
    huvud.innerHTML =
      `<p class="ab-lage"><span class="tagg tagg--massing">Egen analys</span>${e.status === 'ersatt' ? ' <span class="tagg tagg--tyst">ersatt</span>' : ''} ${esc(min)}` +
      (n ? ` · ${n === 1 ? '1 version' : `${n} versioner`}` : '') +
      '</p>' +
      `<p class="ab-lankar"><a href="${esc(e.sida)}">Analysens sida – läs och ladda ner som PDF</a>` +
      (e.original && /^https?:\/\//.test(e.original.url) ? ` · <a href="${esc(e.original.url)}">Originalet i Drive</a>` : '') +
      ` · <a href="/bolag/${esc(e.bolag)}/">Bolagssidan</a></p>` +
      '<p class="ab-hjalp">Grön text talar för caset, röd emot. Sparas som en ny version när du går till en annan sida, eller med Spara version – analysens sida visar den senaste versionen när sajten byggts om. Originalet står kvar, i repot och i Drive.</p>';
    const rub = ram.querySelector<HTMLElement>('[data-ab-rubrik]');
    if (rub) rub.textContent = e.titel;
  };

  // ---------------------------------------------------------------- Ändringarna och utkastet
  const andrad = (md: string) => {
    nu = md;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      raknaOrd();
      if (!d) return;
      if (nu === grund) {
        skriv(LOKAL(d), null);
        if (vstatus?.textContent === 'Inte sparad än') visaStatus('');
      } else {
        skriv(LOKAL(d), { text: nu, tid: new Date().toISOString() });
        visaStatus(sida() ? 'Ändrad – sparas som en ny version när du går till en annan sida, eller med Ctrl+S.' : `Utkastet sparat i webbläsaren ${klockslag()}.`, 'tyst', undefined, 'Inte sparad än');
      }
    }, 500);
  };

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
  bildVal?.addEventListener('change', () => {
    const f = [...(bildVal.files ?? [])];
    bildVal.value = '';
    if (f.length && red) red.bilder(f);
  });

  // ---------------------------------------------------------------- Redigeraren
  let laddar: Promise<Redigerare | null> | null = null;
  const redigeraren = (md: string): Promise<Redigerare | null> => {
    if (red) return Promise.resolve(red);
    if (!laddar)
      laddar = import('./redigerare')
        .then(({ skapaRedigerare }) => {
          red = skapaRedigerare({
            yta,
            verktyg,
            md,
            platshallare: 'Analysen …',
            andrad,
            fokuserad: () => {},
            laddaUpp: laddaUppBild,
            fel: (text) => visaStatus(text, 'fel'),
            // Färgerna som färgkoden i Analysdatabanken och som spann i mina egna analyser – efter analysen som står i
            // rutan just nu.
            format: { tillHtml: analysRedigeraHtml, tillMd: (doc: JSONContent) => (d && arEgen(d) ? tillEgenAnalys(doc) : tillAnalys(doc)) },
            etikett: 'Analysen',
          });
          form.classList.add('an-wysiwyg');
          return red;
        })
        .catch(() => {
          laddar = null;
          visaStatus('Redigeraren gick inte att ladda – skriv om analysen på analysens sida i stället.', 'fel');
          return null;
        });
    return laddar;
  };

  // ---------------------------------------------------------------- Spara
  let kedja: Promise<unknown> = Promise.resolve();
  const spara = (hur: 'knapp' | 'auto'): Promise<boolean> => {
    if (!d) return Promise.resolve(false);
    // Det som står nu – också om jag hunnit till en annan analys när sparningen kommer i tur.
    const vad = { d, text: nu, grund };
    const p = kedja.then(() => gor(vad, hur));
    kedja = p.catch(() => false);
    return p;
  };
  async function gor(v: { d: AnalysData; text: string; grund: string }, hur: 'knapp' | 'auto'): Promise<boolean> {
    const aktuell = () => d === v.d;
    if (v.text === v.grund) {
      if (hur === 'knapp' && aktuell()) visaStatus('Inget nytt att spara.', 'tyst', undefined, 'Inget nytt att spara');
      return false;
    }
    if (v.text.trim().length < MIN) {
      if (aktuell()) visaStatus('Analysen är för kort för att sparas som version.', 'fel');
      return false;
    }
    if (arEgen(v.d) && v.text.length > VERSION_LANG) {
      if (aktuell()) visaStatus(`Analysen är för lång för att sparas på sajten – högst ${VERSION_LANG.toLocaleString('sv-SE')} tecken. Korta den, eller skriv om den i Word och läs in den i chatten.`, 'fel');
      return false;
    }
    if (/#uppladdning-/.test(v.text) || pagar) {
      if (aktuell()) visaStatus('En bild laddas fortfarande upp – vänta ett ögonblick och spara igen.', 'fel');
      return false;
    }
    if (aktuell()) {
      for (const k of sparaKnappar) k.disabled = true;
      visaStatus('Sparar versionen …', 'tyst');
    }
    try {
      // En egen analys sparas som en anteckning i fliken Analyser (src/lib/egenanalys.ts), en analys i
      // Analysdatabanken som en version i banken.
      const inlagg = arEgen(v.d)
        ? versionsInlagg(v.d, v.text, idag())
        : { typ: 'databank', datum: idag(), bolag: [v.d.bolag], avser: v.d.utkast, besked: 'version', titel: v.d.namn, text: v.text };
      const r = await fetch('/api/dagbok', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(inlagg),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.fel || `Servern svarade ${r.status}.`);
      const s: Sparad = { text: v.text, id: j.id, klockslag: j.klockslag ?? klockslag(), tid: new Date().toISOString() };
      skriv(SPARAD(v.d), s);
      // Utkastet går när det som sparades är det som står där.
      const lokal = las<{ text: string }>(LOKAL(v.d));
      if (!lokal || lokal.text === v.text) skriv(LOKAL(v.d), null);
      // Analysen är gjord för i dag i kön Analyser, som knappen på analysens sida.
      if (!arEgen(v.d))
        try {
          const k = JSON.parse(localStorage.getItem('noterat-klart') ?? '{}');
          k[`analys:${v.d.bolag}`] = new Date().toISOString();
          localStorage.setItem('noterat-klart', JSON.stringify(k));
        } catch {
          /* privat läge */
        }
      if (aktuell()) {
        grund = v.text;
        ritaHuvud(s);
        visaStatus(
          arEgen(v.d)
            ? `Versionen är sparad ${s.klockslag}. Analysens sida visar den när sajten byggts om – om någon minut.`
            : `Versionen är sparad ${s.klockslag}. Granska den eller godkänn på analysens sida.`,
          'ok',
          undefined,
          `Sparad ${s.klockslag}`,
        );
        if (nu !== grund) skriv(LOKAL(v.d), { text: nu, tid: new Date().toISOString() });
      }
      document.dispatchEvent(new CustomEvent('analys:sparad', { detail: { bolag: v.d.bolag, sida: sidaFor(v.d) } }));
      if (aktuell() && !sida() && hur === 'knapp') form.dispatchEvent(new CustomEvent('anteckning:klar', { bubbles: true }));
      return true;
    } catch (e) {
      if (aktuell()) visaStatus(`Gick inte att spara: ${e instanceof Error ? e.message : 'okänt fel'} Texten finns kvar i webbläsaren.`, 'fel', undefined, 'Kunde inte spara – texten finns kvar');
      return false;
    } finally {
      if (aktuell()) for (const k of sparaKnappar) k.disabled = false;
    }
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (red) nu = red.text();
    void spara('knapp');
  });
  form.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === 's' || e.key === 'S') && (e.ctrlKey || e.metaKey) && !e.altKey) {
      e.preventDefault();
      form.requestSubmit();
    } else if (e.key === 'Escape' && ram.dataset.anStangbar === 'ja') {
      e.preventDefault();
      form.dispatchEvent(new CustomEvent('anteckning:stang', { bubbles: true }));
    }
  });
  form.querySelector('[data-avbryt]')?.addEventListener('click', () => form.dispatchEvent(new CustomEvent('anteckning:stang', { bubbles: true })));
  // Stängs fliken i webbläsaren mitt i en mening står texten kvar till nästa gång.
  window.addEventListener('pagehide', () => {
    if (!d || !red) return;
    const t = red.text();
    if (t !== grund) skriv(LOKAL(d), { text: t, tid: new Date().toISOString() });
  });
  ram.querySelector('[data-an-stang]')?.addEventListener('click', () => form.dispatchEvent(new CustomEvent('anteckning:stang', { bubbles: true })));

  return {
    async ladda(ny: AnalysData) {
      // Det som stod här förut har boken redan sparat med lamna().
      d = ny;
      const s = sparadNu(sidaFor(ny));
      const bas = s ? s.text : ny.text;
      const lokal = las<{ text: string; tid: string }>(LOKAL(ny));
      visaStatus('');
      ritaHuvud(s);
      const r = await redigeraren(bas);
      if (!r || d !== ny) return;
      r.satt(bas);
      grund = r.text();
      nu = grund;
      if (lokal && lokal.text.trim() && lokal.text.trim() !== bas.trim()) {
        r.satt(lokal.text);
        nu = r.text();
        if (nu !== grund)
          visaStatus(`Texten från ${kortAr(lokal.tid)} ${klockslag(new Date(lokal.tid))} som inte sparats är tillbaka.`, 'tyst', {
            text: 'Släng den',
            gor: () => {
              skriv(LOKAL(ny), null);
              red?.satt(bas);
              nu = grund;
              raknaOrd();
              visaStatus('');
            },
          }, 'Osparad text');
      }
      raknaOrd();
    },
    lamna() {
      window.clearTimeout(timer);
      if (!d || !red) return;
      nu = red.text();
      if (nu !== grund) {
        skriv(LOKAL(d), { text: nu, tid: new Date().toISOString() });
        void spara('auto');
      }
    },
    html() {
      return yta.querySelector('.an-redigera')?.innerHTML ?? '';
    },
  };
}
