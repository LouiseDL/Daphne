// Knappen Granska med Claude på DCF-sidan (prompter/dcf-granskning.md). Skickar sidans underlag till Workern
// (POST /api/dcf-granskning) i två steg – bolagets mål med webbsökning, sedan granskningen – och visar svaret som
// infoknappar vid antagandena: grön ✓ rimligt, gul ? överväg, röd ! ändra. Ett tryck på knappen visar Claudes kommentar
// under raden, och på en dator syns den också när pekaren vilar på knappen (src/lib/infoknappar.ts, som kopplar alla
// .info-knapp på sidan). Ett förslag med tal går att använda direkt – det fyller rutorna, och DCF:n sparas som vanligt.
// Den senaste granskningen kommer ur bygget (dcf/granskning/<bolag>/); en ny ligger kvar i webbläsaren tills sajten byggts om.
import { BEDOMNINGAR, FALT_ID, PUNKTER, granskningUr, type Granskning, type Punkt, type PunktId } from './dcfgranskning';

const LAGER = 'noterat-dcf-granskning';
const MAN = ['jan', 'feb', 'mars', 'apr', 'maj', 'juni', 'juli', 'aug', 'sep', 'okt', 'nov', 'dec'];

export type GranskningCtx = {
  rot: HTMLElement;
  bolag: string;
  namn: string;
  ticker: string | null;
  /** Den senaste granskningen ur bygget. */
  fran: Granskning | null;
  /** Hur många dagar bolagets sökta mål används igen (promptens mal_dagar). */
  malDagar: number;
  /** Promptens version – en sökning gjord med en annan version används inte igen, så att en ändrad sökning gäller direkt. */
  version: string;
  /** När sajten byggdes (ms) – en granskning i webbläsaren som är äldre än bygget finns i sidan. */
  byggd: number;
  /** Underlaget till Claude, eller null när modellen inte går att räkna. */
  underlag: () => Record<string, unknown> | null;
  /** Antagandenas fingeravtryck nu. */
  nyckel: () => string;
  /** Använder förslaget i en punkt: null när det gick, annars varför inte. */
  anvand: (p: Punkt) => string | null;
  /** Marginalradens mått nu (EBIT eller EBITA). */
  margNamn: () => string;
};

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const tal = (x: number) => x.toLocaleString('sv-SE', { maximumFractionDigits: 2 }).replace('-', '−');
/** "1 nov 08.12" ur en ISO-tid, i Stockholmstid. */
function kortTid(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  const iAr = String(new Date().getFullYear()) === p.year;
  return `${Number(p.day)} ${MAN[Number(p.month) - 1]}${iAr ? '' : ` ${p.year}`} ${p.hour}.${p.minute}`;
}
const dagarSedan = (dag: string) => (Date.now() - Date.parse(`${dag}T12:00:00Z`)) / 86400000;

function lasLager(): Record<string, { g: Granskning; tid: string }> {
  try {
    return JSON.parse(localStorage.getItem(LAGER) ?? '{}') ?? {};
  } catch {
    return {};
  }
}
function skrivLager(bolag: string, v: { g: Granskning; tid: string } | null) {
  try {
    const alla = lasLager();
    if (v) alla[bolag] = v;
    else delete alla[bolag];
    localStorage.setItem(LAGER, JSON.stringify(alla));
  } catch {
    // Privat läge eller full lagring – granskningen syns ändå tills sidan laddas om.
  }
}

/** Anropar Workern; svaret kan börja med blanksteg (Workern håller anslutningen öppen medan Claude arbetar). */
async function anropa(body: Record<string, unknown>) {
  const r = await fetch('/api/dcf-granskning', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(body) });
  const t = await r.text();
  let j: Record<string, unknown>;
  try {
    j = JSON.parse(t);
  } catch {
    throw new Error(r.ok ? 'Svaret gick inte att läsa – ladda om sidan (inloggningen kan ha gått ut).' : `Servern svarade ${r.status}.`);
  }
  if (!r.ok || j.fel) throw new Error(String(j.fel ?? `Servern svarade ${r.status}.`));
  return j;
}

export function kopplaGranskning(c: GranskningCtx) {
  const rad = document.getElementById('dcf-claude');
  if (!rad) return { rita: () => {}, senaste: () => null as Granskning | null, inaktuell: () => false };
  const knapp = rad.querySelector<HTMLButtonElement>('[data-gor="claude-granska"]')!;
  const status = document.getElementById('dcf-claude-status')!;
  const chips = document.getElementById('dcf-claude-chips')!;
  const rutor = document.getElementById('dcf-claude-rutor')!;

  // Den senaste: ur bygget, eller en nyare som bara finns i den här webbläsaren.
  let g: Granskning | null = c.fran;
  const lokal = lasLager()[c.bolag];
  if (lokal) {
    const lg = granskningUr(lokal.g);
    if (lg && (!g || lg.skriven > g.skriven)) g = lg;
    else if (Date.parse(lokal.tid) <= c.byggd) skrivLager(c.bolag, null);
  }
  let arbetar = false;
  let not = '';

  // ---------------------------------------------------------------- infoknapparna

  const knappHtml = (p: Punkt, id: string, namn: string) => {
    const b = BEDOMNINGAR[p.bedomning];
    return `<button type="button" class="info-knapp claude-info claude-info--${p.bedomning}" data-claude aria-expanded="false" aria-controls="${id}" aria-label="Claude om ${esc(namn.toLowerCase())}: ${esc(b.namn.toLowerCase())}">${b.tecken}</button>`;
  };
  /** Förslagets tal på knappen: "10 · 10,5 · 11 · 12 %" (år 1, 2, 3 …), ett tal för ett fält, metoden för terminalen. */
  const forslagText = (p: Punkt) => {
    if (p.id === 'terminal') return p.nya_varden[0] === 1 || p.nya_varden[0] === 2 ? `metod ${p.nya_varden[0]}` : '';
    const v = p.nya_varden;
    if (!v.length) return '';
    if (FALT_ID[p.id]) return `${tal(v[0])} %`;
    return `${v.map(tal).join(' · ')} %${v.length > 1 ? ` (år 1–${v.length}${v.length < 10 ? ', sedan som år ' + v.length : ''})` : ' alla år'}`;
  };
  const kanAnvandas = (p: Punkt) => p.nya_varden.length > 0 && !['data', 'avskrivningar', 'roic', 'aterinvestering'].includes(p.id);
  const inaktuell = () => Boolean(g && g.nyckel && g.nyckel !== c.nyckel());

  const rutaHtml = (p: Punkt) => {
    const b = BEDOMNINGAR[p.bedomning];
    const ft = kanAnvandas(p) ? forslagText(p) : '';
    return `<p class="claude-dom"><strong class="claude-ord claude-ord--${p.bedomning}">${esc(b.namn)}.</strong> ${esc(p.kommentar)}</p>${
      p.forslag ? `<p><span class="claude-etikett">Förslag:</span> ${esc(p.forslag)}</p>` : ''
    }${p.historik ? `<p><span class="claude-etikett">Historiken:</span> ${esc(p.historik)}</p>` : ''}${
      ft
        ? `<div class="claude-gor"><button type="button" class="litenknapp" data-gor="claude-anvand" data-id="${p.id}">Använd förslaget: ${esc(ft)}</button><span class="claude-anvant" data-anvant="${p.id}"></span></div>`
        : ''
    }`;
  };

  /** Platsen för en punkts knapp: rubriken (där knappen läggs) och var rutan ska stå. */
  function plats(id: PunktId): { rubrik: Element; efter: (el: HTMLElement) => void; tabell: boolean } | null {
    const p = PUNKTER.find((x) => x.id === id)!;
    if (p.plats === 'drivare' || p.plats === 'harledd') {
      const tr = c.rot.querySelector<HTMLTableRowElement>(p.plats === 'drivare' ? `tr[data-d="${id}"]` : `tr[data-harledd="${id}"]`);
      const th = tr?.querySelector('.ant-namn');
      if (!tr || !th) return null;
      return { rubrik: th, efter: (el) => tr.after(el), tabell: true };
    }
    if (p.plats === 'falt') {
      const f = document.getElementById(FALT_ID[id]!);
      const fr = f?.closest('.falt-rad');
      const lab = fr?.querySelector('label');
      if (!fr || !lab) return null;
      return { rubrik: lab, efter: (el) => fr.append(el), tabell: false };
    }
    if (p.plats === 'metod') {
      const m = c.rot.querySelector('.metod');
      if (!m) return null;
      const rub = document.createElement('span');
      rub.className = 'claude-metod';
      rub.dataset.claude = '';
      rub.textContent = 'Terminalmetoden';
      m.before(rub);
      return { rubrik: rub, efter: (el) => m.after(el), tabell: false };
    }
    return null;
  }

  function ritaKnappar() {
    for (const el of c.rot.querySelectorAll('[data-claude]')) el.remove();
    chips.innerHTML = '';
    rutor.innerHTML = '';
    if (!g) return;
    const kolumner = c.rot.querySelector('table.ant thead tr')?.children.length ?? 1;
    for (const p of g.punkter) {
      const info = PUNKTER.find((x) => x.id === p.id)!;
      const id = `dcf-claude-${p.id}`;
      if (info.plats === 'rad') {
        chips.insertAdjacentHTML('beforeend', `<span class="claude-chip">${esc(info.namn)} ${knappHtml(p, id, info.namn)}</span>`);
        rutor.insertAdjacentHTML('beforeend', `<div class="claude-ruta claude-ruta--${p.bedomning}" id="${id}">${rutaHtml(p)}</div>`);
        continue;
      }
      const pl = plats(p.id);
      if (!pl) continue;
      const namn = p.id === 'marginal' ? `${c.margNamn()}-marginal` : info.namn;
      // Knappen efter radens egen infoknapp (eller enheten), före knappen som tömmer raden.
      const fore = pl.rubrik.querySelector('.rad-tom');
      const k = document.createElement('span');
      k.dataset.claude = '';
      k.className = 'claude-plats';
      k.innerHTML = knappHtml(p, id, namn);
      if (fore) fore.before(k);
      else pl.rubrik.append(k);
      let ruta: HTMLElement;
      if (pl.tabell) {
        ruta = document.createElement('tr');
        ruta.className = 'claude-tr';
        ruta.innerHTML = `<td colspan="${kolumner}"><div class="claude-ruta claude-ruta--${p.bedomning}">${rutaHtml(p)}</div></td>`;
      } else {
        ruta = document.createElement('div');
        ruta.className = `claude-ruta claude-ruta--falt claude-ruta--${p.bedomning}`;
        ruta.innerHTML = rutaHtml(p);
      }
      ruta.id = id;
      ruta.dataset.claude = '';
      pl.efter(ruta);
    }
    // Helheten: sammanfattningen, det man måste tro på, bolagets mål med källorna och vad granskningen kostade.
    const k = g.kostnad;
    const kallor = g.mal.kallor.length
      ? `<p class="claude-kallor">Källor: ${g.mal.kallor.map((x) => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.titel || x.url)}</a>`).join(' · ')}</p>`
      : '';
    const malKalla = g.mal.kalla && !g.mal.kallor.some((x) => x.url === g!.mal.kalla) ? (/^https?:\/\//.test(g.mal.kalla) ? ` <a href="${esc(g.mal.kalla)}" target="_blank" rel="noopener">Källa</a>` : ` (${esc(g.mal.kalla)})`) : '';
    const helhet = `<p><strong>${esc(g.sammanfattning)}</strong></p>${
      g.maste_tro.length ? `<p class="claude-etikett">Det du måste tro på för att köpa vid dagens kurs</p><ul>${g.maste_tro.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>` : ''
    }${g.mal.text ? `<p><span class="claude-etikett">Bolagets mål:</span> ${esc(g.mal.text)}${g.mal.datum ? ` (${esc(g.mal.datum)})` : ''}${malKalla}</p>` : ''}${kallor}<p class="claude-meta">${esc(
      [`Claude (${g.modell.replace(/^claude-/, '').replace(/-(\d+)-(\d+)$/, ' $1.$2')})`, kortTid(g.skriven), g.prompt ? `prompt ${g.prompt}` : '', k?.usd != null ? `≈ ${k.usd.toLocaleString('sv-SE', { maximumFractionDigits: 2 })} USD` : '', g.mal.sokt ? `målen sökta ${g.mal.sokt}` : '']
        .filter(Boolean)
        .join(' · '),
    )}</p>`;
    chips.insertAdjacentHTML(
      'afterbegin',
      `<span class="claude-chip">Helheten <button type="button" class="info-knapp claude-info claude-info--helhet" data-claude aria-expanded="false" aria-controls="dcf-claude-helheten" aria-label="Claudes helhetsbild">i</button></span>`,
    );
    rutor.insertAdjacentHTML('afterbegin', `<div class="claude-ruta claude-ruta--helhet" id="dcf-claude-helheten">${helhet}</div>`);
  }

  // ---------------------------------------------------------------- raden med knappen

  function ritaStatus() {
    if (arbetar) return;
    knapp.textContent = g ? 'Granska igen' : 'Granska med Claude';
    if (!g) {
      status.innerHTML = `${not ? `<span class="claude-fel">${esc(not)}</span> ` : ''}<span class="claude-hint">Prövar tillväxt, marginal, rörelsekapital och capex mot historiken och bolagets mål – en till två minuter.</span>`;
      return;
    }
    const n = (b: string) => g!.punkter.filter((p) => p.bedomning === b && p.id !== 'data').length;
    const delar = [n('andra') ? `${n('andra')} att ändra` : '', n('overvag') ? `${n('overvag')} att överväga` : ''].filter(Boolean);
    status.innerHTML = `${not ? `<span class="claude-fel">${esc(not)}</span> ` : ''}Claude ${esc(kortTid(g.skriven))}: ${esc(delar.length ? delar.join(', ') : 'antagandena är rimliga')}.${
      inaktuell() ? ' <span class="claude-inaktuell">Antagandena har ändrats sedan dess – granska igen för en ny bedömning.</span>' : ''
    } <span class="claude-hint">✓ rimligt · ? överväg · ! ändra – tryck eller peka på tecknen.</span>`;
  }

  function ritaArbete(steg: 'mal' | 'granska', start: number) {
    const s = Math.round((Date.now() - start) / 1000);
    status.innerHTML = `<span class="claude-arbetar">${steg === 'mal' ? 'Claude söker bolagets mål' : 'Claude granskar antagandena och historiken'} … ${s} s</span>`;
  }

  async function granska() {
    if (arbetar) return;
    const u = c.underlag();
    if (!u) {
      not = 'Modellen går inte att räkna – rätta utgångsläget eller antagandena först.';
      ritaStatus();
      return;
    }
    const nyckel = c.nyckel();
    arbetar = true;
    not = '';
    knapp.disabled = true;
    const start = Date.now();
    let steg: 'mal' | 'granska' = 'mal';
    ritaArbete(steg, start);
    const tick = window.setInterval(() => ritaArbete(steg, start), 1000);
    try {
      // Bolagets mål: sökningen från förra granskningen när den är färsk och gjord med samma prompt, annars en ny.
      let mal: { text: string; kallor: unknown[]; sokt: string | null } | null =
        g && g.mal.sokt && g.mal.sokning && g.prompt === c.version && dagarSedan(g.mal.sokt) < c.malDagar ? { text: g.mal.sokning, kallor: g.mal.kallor, sokt: g.mal.sokt } : null;
      let kostnadMal: unknown = null;
      let malFel = '';
      if (!mal) {
        try {
          const j = await anropa({ steg: 'mal', bolag: c.bolag, namn: c.namn, ticker: c.ticker });
          mal = j.mal as typeof mal;
          kostnadMal = j.kostnad ?? null;
        } catch (e) {
          malFel = (e as Error).message;
        }
      }
      steg = 'granska';
      ritaArbete(steg, start);
      const j = await anropa({ steg: 'granska', bolag: c.bolag, namn: c.namn, ticker: c.ticker, nyckel, mal, kostnad_mal: kostnadMal, underlag: u });
      const ny = granskningUr(j.granskning);
      if (!ny) throw new Error('Svaret saknade granskningen.');
      g = ny;
      skrivLager(c.bolag, { g: ny, tid: new Date().toISOString() });
      not = [malFel ? `Bolagets mål gick inte att söka (${malFel}).` : '', typeof j.varning === 'string' ? j.varning : ''].filter(Boolean).join(' ');
      ritaKnappar();
    } catch (e) {
      not = `Granskningen gick inte: ${(e as Error).message}`;
    } finally {
      window.clearInterval(tick);
      arbetar = false;
      knapp.disabled = false;
      ritaStatus();
    }
  }

  knapp.addEventListener('click', () => void granska());
  c.rot.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-gor="claude-anvand"]');
    if (!b || !g) return;
    const p = g.punkter.find((x) => x.id === b.dataset.id);
    if (!p) return;
    // Förslaget på marginalen gäller måttet när granskningen gjordes.
    const fel =
      p.id === 'marginal' && g.marginalrad && g.marginalrad !== c.margNamn()
        ? `Förslaget gäller ${g.marginalrad}-marginalen – välj ${g.marginalrad} som marginalrad först.`
        : c.anvand(p);
    const ut = c.rot.querySelector<HTMLElement>(`[data-anvant="${p.id}"]`);
    if (ut) ut.textContent = fel ?? 'Använt – spara DCF:n för att behålla det.';
    if (!fel) b.disabled = true;
    ritaStatus();
  });

  ritaKnappar();
  ritaStatus();
  // Den senaste granskningen och om antagandena ändrats sedan dess – för kontrollerna i högerspalten.
  return { rita: ritaStatus, senaste: () => g, inaktuell };
}
