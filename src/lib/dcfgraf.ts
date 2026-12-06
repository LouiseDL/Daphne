// DCF-sidans grafer (fliken Grafer): SVG ritad i webbläsaren ur modellens räkenskaper, i rutans egen bredd så att
// texten alltid är läsbar. En axel per graf, utfallsåren grå och prognosåren i teal (mässing för en andra serie), ett
// band bakom prognosen, en tabell under varje graf och en hovring – eller piltangenterna – som visar talen år för år.
// Färgerna är samma som Möjlighetstavlans, prövade mot benvitt med dataviz-skriptet (teal och mässing skils åt även för
// färgblinda; det gråa utfallet skiljs från prognosen av bandet och förklaringen, inte av färgen ensam).

export const FARG = { prognos: '#008571', andra: '#b5732a', utfall: '#83857d', ljus: '#7fc2b8', bläck: '#232620' } as const;

const NF = new Map<number, Intl.NumberFormat>();
export const finns = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
export function fmt(x: number | null | undefined, d = 0): string {
  if (!finns(x)) return '–';
  let f = NF.get(d);
  if (!f) {
    f = new Intl.NumberFormat('sv-SE', { minimumFractionDigits: d, maximumFractionDigits: d });
    NF.set(d, f);
  }
  const s = f.format(x);
  return /^[-−]0(,0*)?$/.test(s) ? s.replace(/^[-−]/, '') : s.replace(/-/g, '−');
}
const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export type Enhet = 'belopp' | 'procent' | 'ggr' | 'aktie';
/** Ett värde i grafens enhet: belopp i miljoner, procent (andel in), gånger och kronor per aktie. */
export function tal(x: number | null | undefined, e: Enhet, kort = false): string {
  if (!finns(x)) return '–';
  if (e === 'procent') return `${fmt(x * 100, kort && Math.abs(x) >= 0.1 ? 0 : 1)} %`;
  if (e === 'ggr') return fmt(x, 1);
  if (e === 'aktie') return fmt(x, Math.abs(x) >= 1000 ? 0 : Math.abs(x) >= 100 ? 1 : 2);
  return fmt(x, Math.abs(x) >= 100 || kort ? 0 : 1);
}

export type GrafSerie = {
  namn: string;
  typ: 'stapel' | 'linje';
  /** Linjens färg, och staplarnas under prognosåren (utfallsårens staplar är grå). */
  farg: string;
  varden: (number | null)[];
};
export type Graf = {
  id: string;
  titel: string;
  under: string;
  /** Årtalen, och under dem "utfall" eller "år 1" … för hovringen. */
  ar: string[];
  arNot: string[];
  /** Antal utfallsår först i serien. */
  utfall: number;
  serier: GrafSerie[];
  enhet: Enhet;
  referens?: { namn: string; varde: number } | null;
  not?: string;
};
export type Steg = { namn: string; varde: number; farg: string; summa?: boolean };
export type Vattenfall = { id: string; titel: string; under: string; steg: Steg[]; kurs: number | null; enhet: string; not?: string; bred?: boolean };

type Hovdata =
  | { typ: 'tid'; g: Graf; x: number[]; topp: number; botten: number }
  | { typ: 'steg'; v: Vattenfall; rader: { y: number; h: number }[] };
const DATA = new Map<string, Hovdata>();

/** Jämna skalsteg. */
function steg(r: number) {
  const e = Math.pow(10, Math.floor(Math.log10(r)));
  const f = r / e;
  return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * e;
}
function skala(lo: number, hi: number, antal = 4) {
  if (!(hi > lo)) {
    const m = Math.abs(hi) || 1;
    lo -= m * 0.5;
    hi += m * 0.5;
  }
  const s = steg((hi - lo) / antal);
  const a = Math.floor(lo / s + 1e-9) * s;
  const b = Math.ceil(hi / s - 1e-9) * s;
  const ticks: number[] = [];
  for (let v = a; v <= b + s * 1e-6; v += s) ticks.push(Math.abs(v) < s * 1e-9 ? 0 : v);
  return { lo: a, hi: b, ticks };
}
/** En stapel med rundad ände bort från nollinjen och rak mot den. */
function stapel(x: number, w: number, y0: number, y1: number) {
  const h = Math.abs(y1 - y0);
  if (h < 0.5) return '';
  const r = Math.min(4, h, w / 2);
  const upp = y1 < y0;
  const yr = upp ? y1 + r : y1 - r;
  const sv = upp ? 1 : 0;
  return `M${x.toFixed(1)},${y0.toFixed(1)}V${yr.toFixed(1)}A${r},${r} 0 0 ${sv} ${(x + r).toFixed(1)},${y1.toFixed(1)}H${(x + w - r).toFixed(1)}A${r},${r} 0 0 ${sv} ${(x + w).toFixed(1)},${yr.toFixed(1)}V${y0.toFixed(1)}Z`;
}
const axelTal = (v: number, e: Enhet) => (e === 'procent' ? `${fmt(v * 100, Math.abs(v) < 0.1 && v !== 0 && Math.round(v * 1000) % 10 ? 1 : 0)} %` : e === 'ggr' ? fmt(v, Math.abs(v) < 10 && v % 1 ? 1 : 0) : fmt(v, 0));

/** En graf över åren: staplar och linjer på en axel, med prognosbandet. */
export function ritaGraf(g: Graf, W: number): string {
  const H = 230;
  const n = g.ar.length;
  const harLinjer = g.serier.some((s) => s.typ === 'linje');
  // Etiketten vid linjens slut: plats till höger när högst två linjer.
  const linjer = g.serier.filter((s) => s.typ === 'linje');
  const slutEtiketter = linjer.length > 0 && linjer.length <= 2;
  // Referenslinjens text står till höger om grafen när det finns plats – också när grafen bara har staplar.
  const refHoger = !!g.referens && (slutEtiketter || linjer.length === 0);
  const L = 50;
  const R = slutEtiketter ? (g.referens ? 80 : 58) : refHoger ? 80 : 12;
  const T = 22;
  const B = 24;
  const bredd = W - L - R;
  const band = bredd / Math.max(n, 1);
  const xs = Array.from({ length: n }, (_, i) => L + band * (i + 0.5));
  const alla = g.serier.flatMap((s) => s.varden.filter(finns));
  if (g.referens && finns(g.referens.varde)) alla.push(g.referens.varde);
  if (!alla.length) return `<figure class="graf"><figcaption><strong>${esc(g.titel)}</strong></figcaption><p class="meta">Inga tal att visa.</p></figure>`;
  const sk = skala(Math.min(0, ...alla), Math.max(0, ...alla));
  const y = (v: number) => T + (1 - (v - sk.lo) / (sk.hi - sk.lo)) * (H - T - B);
  const y0 = y(0);
  const delar: string[] = [];
  // Prognosbandet och gränsen mellan utfall och prognos.
  if (g.utfall > 0 && g.utfall < n) {
    const xg = L + band * g.utfall;
    delar.push(`<rect x="${xg.toFixed(1)}" y="${T}" width="${(L + bredd - xg).toFixed(1)}" height="${H - T - B}" class="g-band"/>`);
    delar.push(`<text x="${(xg - 5).toFixed(1)}" y="${T - 8}" text-anchor="end" class="g-svag">Utfall</text>`);
    delar.push(`<text x="${(xg + 5).toFixed(1)}" y="${T - 8}" class="g-svag">Prognos</text>`);
  } else if (g.utfall === 0) {
    delar.push(`<rect x="${L}" y="${T}" width="${bredd.toFixed(1)}" height="${H - T - B}" class="g-band"/>`);
    delar.push(`<text x="${L + 5}" y="${T - 8}" class="g-svag">Prognos</text>`);
  }
  // Rutnätet och y-axeln.
  for (const v of sk.ticks) {
    const yy = y(v);
    delar.push(`<line x1="${L}" x2="${(L + bredd).toFixed(1)}" y1="${yy.toFixed(1)}" y2="${yy.toFixed(1)}" class="${v === 0 ? 'g-noll' : 'g-rut'}"/>`);
    delar.push(`<text x="${L - 6}" y="${(yy + 3.5).toFixed(1)}" text-anchor="end" class="g-axel">${esc(axelTal(v, g.enhet))}</text>`);
  }
  // Årtalen: så tätt som de får plats, med första prognosåret alltid utskrivet.
  const varje = Math.max(1, Math.ceil(34 / band));
  for (let i = 0; i < n; i++) {
    if ((((i - g.utfall) % varje) + varje) % varje !== 0) continue;
    delar.push(`<text x="${xs[i].toFixed(1)}" y="${H - 7}" text-anchor="middle" class="g-axel">${esc(g.ar[i])}</text>`);
  }
  // Staplarna.
  const staplar = g.serier.filter((s) => s.typ === 'stapel');
  const sw = Math.min(24, band * 0.62);
  for (const s of staplar) {
    for (let i = 0; i < n; i++) {
      const v = s.varden[i];
      if (!finns(v)) continue;
      const d = stapel(xs[i] - sw / 2, sw, y0, y(v));
      if (d) delar.push(`<path d="${d}" fill="${i < g.utfall ? FARG.utfall : s.farg}"/>`);
    }
  }
  // Referenslinjen (WACC): texten läggs efter linjerna, när slutet på dem är känt.
  const yRef = g.referens && finns(g.referens.varde) ? y(g.referens.varde) : null;
  if (yRef != null) delar.push(`<line x1="${L}" x2="${(L + bredd).toFixed(1)}" y1="${yRef.toFixed(1)}" y2="${yRef.toFixed(1)}" class="g-ref"/>`);
  // Linjerna: två pixlar, avbrutna där värdet saknas, med en prick vid slutet.
  const slut: { y: number; text: string }[] = [];
  for (const s of linjer) {
    let d = '';
    let ny = true;
    for (let i = 0; i < n; i++) {
      const v = s.varden[i];
      if (!finns(v)) {
        ny = true;
        continue;
      }
      d += `${ny ? 'M' : 'L'}${xs[i].toFixed(1)},${y(v).toFixed(1)}`;
      ny = false;
    }
    if (d) delar.push(`<path d="${d}" fill="none" stroke="${s.farg}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`);
    const sista = [...s.varden.keys()].reverse().find((i) => finns(s.varden[i]));
    if (sista != null) {
      const v = s.varden[sista]!;
      delar.push(`<circle cx="${xs[sista].toFixed(1)}" cy="${y(v).toFixed(1)}" r="4" fill="${s.farg}" class="g-prick"/>`);
      // Talet vid kanten bara för en linje som går till sista året – en som slutar tidigare (utfallet) står där den slutar.
      if (sista === n - 1) slut.push({ y: y(v), text: `${tal(v, g.enhet)}` });
    }
  }
  // Talen vid linjernas slut – bara när de inte krockar (annars bär förklaringen och hovringen dem).
  const visaSlut = slutEtiketter && slut.length > 0 && (slut.length === 1 || Math.abs(slut[0].y - slut[1].y) >= 13);
  if (visaSlut) for (const e of slut) delar.push(`<text x="${(L + bredd + 8).toFixed(1)}" y="${(e.y + 4).toFixed(1)}" class="g-slut">${esc(e.text)}</text>`);
  if (yRef != null && g.referens) {
    const text = `${esc(g.referens.namn)} ${esc(tal(g.referens.varde, g.enhet))}`;
    const fri = !visaSlut || slut.every((e) => Math.abs(e.y - yRef) >= 13);
    if (refHoger && fri) delar.push(`<text x="${(L + bredd + 8).toFixed(1)}" y="${(yRef + 4).toFixed(1)}" class="g-reftext">${text}</text>`);
    else delar.push(`<text x="${(L + bredd - 4).toFixed(1)}" y="${(yRef + 14).toFixed(1)}" text-anchor="end" class="g-reftext">${text}</text>`);
  }
  // Hovringens hårkors.
  delar.push(`<line class="g-kors" x1="0" x2="0" y1="${T}" y2="${H - B}" visibility="hidden"/>`);
  DATA.set(g.id, { typ: 'tid', g, x: xs, topp: T, botten: H - B });
  const forklaring = g.serier.flatMap((s) =>
    s.typ === 'stapel' && g.utfall > 0 && g.utfall < n
      ? [
          `<span><span class="g-nyckel" style="background:${FARG.utfall}"></span>${esc(s.namn)}, utfall</span>`,
          `<span><span class="g-nyckel" style="background:${s.farg}"></span>${esc(s.namn)}, prognos</span>`,
        ]
      : [`<span><span class="${s.typ === 'linje' ? 'g-nyckel g-nyckel--linje' : 'g-nyckel'}" style="background:${s.farg}"></span>${esc(s.namn)}</span>`],
  );
  const sammanfattning = `${g.titel}: ${g.serier.map((s) => `${s.namn} ${tal(s.varden.find(finns) ?? null, g.enhet)} år ${g.ar[s.varden.findIndex(finns)] ?? ''} till ${tal([...s.varden].reverse().find(finns) ?? null, g.enhet)} år ${g.ar.at(-1)}`).join('; ')}. Tabellen under grafen har alla tal.`;
  return `<figure class="graf" data-graf="${esc(g.id)}">
    <figcaption><strong>${esc(g.titel)}</strong><span>${esc(g.under)}</span></figcaption>
    ${harLinjer || staplar.length > 0 ? `<p class="g-forklaring">${forklaring.join('')}</p>` : ''}
    <div class="g-yta">
      <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" tabindex="0" role="img" aria-label="${esc(sammanfattning)}" data-graf="${esc(g.id)}">${delar.join('')}</svg>
      <div class="g-tips" hidden></div>
    </div>
    ${g.not ? `<p class="g-not">${esc(g.not)}</p>` : ''}
    <details class="g-tabell"><summary>Tabell</summary>
      <div class="tabell-ram"><table class="tabell lang-tabell">
        <thead><tr><th scope="col"></th>${g.ar.map((a, i) => `<th scope="col" class="num">${esc(a)}<br><span class="svag">${esc(g.arNot[i])}</span></th>`).join('')}</tr></thead>
        <tbody>${g.serier.map((s) => `<tr><th scope="row">${esc(s.namn)}</th>${s.varden.map((v) => `<td class="num">${esc(tal(v, g.enhet))}</td>`).join('')}</tr>`).join('')}${
          g.referens ? `<tr><th scope="row">${esc(g.referens.namn)}</th>${g.ar.map(() => `<td class="num">${esc(tal(g.referens!.varde, g.enhet))}</td>`).join('')}</tr>` : ''
        }</tbody>
      </table></div>
    </details>
  </figure>`;
}

/** Värdet per aktie i delar: nuvärdena, terminalvärdet och nettoskulden steg för steg, med kursen inritad. */
export function ritaVattenfall(v: Vattenfall, W: number): string {
  const radH = 34;
  const T = 24;
  const etikett = Math.min(170, Math.max(120, W * 0.3));
  const L = etikett + 8;
  const R = 54;
  const H = T + radH * v.steg.length + 8;
  // De flytande staplarna: varje del börjar där den förra slutade; summan står från noll.
  let acc = 0;
  const lagen = v.steg.map((s) => {
    if (s.summa) {
      const r = { fran: 0, till: s.varde };
      acc = s.varde;
      return r;
    }
    const r = { fran: acc, till: acc + s.varde };
    acc += s.varde;
    return r;
  });
  const alla = [0, ...lagen.flatMap((x) => [x.fran, x.till]), ...(finns(v.kurs) ? [v.kurs] : [])];
  const lo = Math.min(...alla);
  const hi = Math.max(...alla);
  const luft = (hi - lo) * 0.04 || 1;
  const dlo = lo < 0 ? lo - luft : 0;
  const dhi = hi + luft;
  const x = (t: number) => L + ((t - dlo) / (dhi - dlo)) * (W - L - R);
  const delar: string[] = [];
  const rader: { y: number; h: number }[] = [];
  delar.push(`<line x1="${x(0).toFixed(1)}" x2="${x(0).toFixed(1)}" y1="${T - 4}" y2="${H - 4}" class="g-noll"/>`);
  v.steg.forEach((s, i) => {
    const y = T + i * radH;
    rader.push({ y, h: radH });
    const { fran, till } = lagen[i];
    const a = x(Math.min(fran, till));
    const b = x(Math.max(fran, till));
    const bh = 16;
    const by = y + (radH - bh) / 2;
    if (i > 0 && !s.summa) {
      // En tunn länk från förra stapelns slut.
      const xf = x(fran);
      delar.push(`<line x1="${xf.toFixed(1)}" x2="${xf.toFixed(1)}" y1="${(by - (radH - bh) - 0.5).toFixed(1)}" y2="${by.toFixed(1)}" class="g-lank"/>`);
    }
    const w = Math.max(b - a, 1);
    const r = Math.min(4, w / 2, bh / 2);
    delar.push(`<rect x="${a.toFixed(1)}" y="${by.toFixed(1)}" width="${w.toFixed(1)}" height="${bh}" rx="${r}" fill="${s.farg}"/>`);
    delar.push(`<text x="${etikett}" y="${(y + radH / 2 + 4).toFixed(1)}" text-anchor="end" class="${s.summa ? 'g-namn g-namn--summa' : 'g-namn'}">${esc(s.namn)}</text>`);
    const talet = `${s.varde < 0 && !s.summa ? '−' : ''}${fmt(Math.abs(s.varde), Math.abs(s.varde) >= 100 ? 0 : 1)}`;
    if (s.summa && w > 70) delar.push(`<text x="${(b - 8).toFixed(1)}" y="${(y + radH / 2 + 4).toFixed(1)}" text-anchor="end" class="g-varde g-varde--inne">${esc(talet)} ${esc(v.enhet)}</text>`);
    else {
      const tx = s.varde >= 0 || s.summa ? b + 6 : a - 6;
      delar.push(`<text x="${tx.toFixed(1)}" y="${(y + radH / 2 + 4).toFixed(1)}" text-anchor="${s.varde >= 0 || s.summa ? 'start' : 'end'}" class="g-varde">${esc(talet)}</text>`);
    }
    delar.push(`<rect x="0" y="${y}" width="${W}" height="${radH}" class="g-traff" data-i="${i}"/>`);
  });
  if (finns(v.kurs)) {
    const xk = x(v.kurs);
    delar.push(`<line x1="${xk.toFixed(1)}" x2="${xk.toFixed(1)}" y1="${T - 6}" y2="${H - 4}" class="g-kurs"/>`);
    delar.push(`<text x="${xk.toFixed(1)}" y="${T - 10}" text-anchor="middle" class="g-reftext">Kurs ${esc(fmt(v.kurs, Math.abs(v.kurs) >= 100 ? 0 : 1))}</text>`);
  }
  DATA.set(v.id, { typ: 'steg', v, rader });
  const summa = v.steg.find((s) => s.summa);
  return `<figure class="graf${v.bred ? ' graf--bred' : ''}" data-graf="${esc(v.id)}">
    <figcaption><strong>${esc(v.titel)}</strong><span>${esc(v.under)}</span></figcaption>
    <div class="g-yta" style="max-width:${W}px">
      <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" tabindex="0" role="img" aria-label="${esc(`${v.titel}: ${v.steg.map((s) => `${s.namn} ${fmt(s.varde, 1)}`).join(', ')}${finns(v.kurs) ? `; kursen ${fmt(v.kurs, 1)}` : ''} ${v.enhet}.`)}" data-graf="${esc(v.id)}">${delar.join('')}</svg>
      <div class="g-tips" hidden></div>
    </div>
    ${v.not ? `<p class="g-not">${esc(v.not)}</p>` : ''}
    <details class="g-tabell"><summary>Tabell</summary>
      <div class="tabell-ram"><table class="tabell kort-tabell"><tbody>
        ${v.steg.map((s) => `<tr><th scope="row">${esc(s.namn)}</th><td class="num">${esc(fmt(s.varde, Math.abs(s.varde) >= 100 ? 0 : 2))} ${esc(v.enhet)}</td></tr>`).join('')}
        ${finns(v.kurs) ? `<tr><th scope="row">Kursen</th><td class="num">${esc(fmt(v.kurs, 2))} ${esc(v.enhet)}</td></tr>` : ''}
        ${summa && finns(v.kurs) && v.kurs > 0 ? `<tr><th scope="row">Upp-/nedsida</th><td class="num">${esc(`${summa.varde / v.kurs - 1 > 0 ? '+' : ''}${fmt((summa.varde / v.kurs - 1) * 100, 1)} %`)}</td></tr>` : ''}
      </tbody></table></div>
    </details>
  </figure>`;
}

// ---------------------------------------------------------------- hovringen

function tipsRad(farg: string, linje: boolean, varde: string, namn: string) {
  const rad = document.createElement('div');
  rad.className = 'g-tipsrad';
  const nyckel = document.createElement('span');
  nyckel.className = linje ? 'g-tipsnyckel' : 'g-tipsnyckel g-tipsnyckel--fylld';
  nyckel.style.background = farg;
  const v = document.createElement('strong');
  v.textContent = varde;
  const n = document.createElement('span');
  n.textContent = namn;
  rad.append(nyckel, v, n);
  return rad;
}

function visa(svg: SVGSVGElement, i: number) {
  const id = svg.dataset.graf ?? '';
  const d = DATA.get(id);
  const yta = svg.parentElement as HTMLElement;
  const tips = yta.querySelector<HTMLElement>('.g-tips');
  if (!d || !tips) return;
  svg.dataset.i = String(i);
  tips.replaceChildren();
  const rubrik = document.createElement('div');
  rubrik.className = 'g-tipsrubrik';
  let xPx = 0;
  let yPx = 0;
  if (d.typ === 'tid') {
    const g = d.g;
    i = Math.max(0, Math.min(g.ar.length - 1, i));
    rubrik.textContent = `${g.ar[i]} · ${g.arNot[i]}`;
    tips.append(rubrik);
    for (const s of g.serier) tips.append(tipsRad(s.typ === 'stapel' && i < g.utfall ? FARG.utfall : s.farg, s.typ === 'linje', tal(s.varden[i], g.enhet), s.namn));
    if (g.referens) tips.append(tipsRad(FARG.bläck, true, tal(g.referens.varde, g.enhet), g.referens.namn));
    const kors = svg.querySelector<SVGLineElement>('.g-kors');
    if (kors) {
      kors.setAttribute('x1', d.x[i].toFixed(1));
      kors.setAttribute('x2', d.x[i].toFixed(1));
      kors.setAttribute('visibility', 'visible');
    }
    xPx = d.x[i];
    yPx = d.topp;
  } else {
    const v = d.v;
    i = Math.max(0, Math.min(v.steg.length - 1, i));
    const s = v.steg[i];
    rubrik.textContent = s.namn;
    tips.append(rubrik, tipsRad(s.farg, false, `${fmt(s.varde, Math.abs(s.varde) >= 100 ? 0 : 2)} ${v.enhet}`, s.summa ? 'per aktie' : 'per aktie, steget'));
    for (const r of svg.querySelectorAll('.g-traff')) r.classList.toggle('g-traff--vald', (r as SVGElement).dataset.i === String(i));
    xPx = svg.viewBox.baseVal.width / 2;
    yPx = d.rader[i].y + d.rader[i].h;
  }
  tips.hidden = false;
  // Rutan bredvid hårkorset – till vänster om det när det inte får plats till höger.
  const skal = svg.getBoundingClientRect().width / (svg.viewBox.baseVal.width || 1);
  const bredd = tips.offsetWidth;
  const ytaB = yta.clientWidth;
  let left = xPx * skal + 12;
  if (left + bredd > ytaB) left = xPx * skal - 12 - bredd;
  tips.style.left = `${Math.max(0, left)}px`;
  tips.style.top = `${yPx * skal + (d.typ === 'tid' ? 4 : 2)}px`;
}

function dolj(svg: SVGSVGElement) {
  const tips = svg.parentElement?.querySelector<HTMLElement>('.g-tips');
  if (tips) tips.hidden = true;
  svg.querySelector('.g-kors')?.setAttribute('visibility', 'hidden');
  for (const r of svg.querySelectorAll('.g-traff--vald')) r.classList.remove('g-traff--vald');
  delete svg.dataset.i;
}

function narmast(svg: SVGSVGElement, e: PointerEvent): number | null {
  const d = DATA.get(svg.dataset.graf ?? '');
  if (!d) return null;
  const ruta = svg.getBoundingClientRect();
  const skal = (svg.viewBox.baseVal.width || 1) / ruta.width;
  const px = (e.clientX - ruta.left) * skal;
  const py = (e.clientY - ruta.top) * skal;
  if (d.typ === 'tid') {
    let bast = 0;
    for (let i = 1; i < d.x.length; i++) if (Math.abs(d.x[i] - px) < Math.abs(d.x[bast] - px)) bast = i;
    return bast;
  }
  const i = d.rader.findIndex((r) => py >= r.y && py < r.y + r.h);
  return i >= 0 ? i : null;
}

/** Hovringen och tangenterna för alla grafer i rutan – kopplas en gång, graferna kan ritas om hur ofta som helst. */
export function kopplaGrafer(ruta: HTMLElement) {
  ruta.addEventListener('pointermove', (e) => {
    const svg = (e.target as Element).closest?.('svg[data-graf]') as SVGSVGElement | null;
    if (!svg) return;
    const i = narmast(svg, e);
    if (i == null) dolj(svg);
    else visa(svg, i);
  });
  // pointerleave bubblar inte, men går genom fångstfasen: bara när pekaren lämnar själva grafen.
  ruta.addEventListener(
    'pointerleave',
    (e) => {
      const svg = e.target as Element;
      if (svg instanceof SVGSVGElement && svg.dataset.graf) dolj(svg);
    },
    true,
  );
  ruta.addEventListener('focusin', (e) => {
    const svg = (e.target as Element).closest?.('svg[data-graf]') as SVGSVGElement | null;
    if (!svg) return;
    const d = DATA.get(svg.dataset.graf ?? '');
    if (d) visa(svg, d.typ === 'tid' ? d.g.utfall : 0);
  });
  ruta.addEventListener('focusout', (e) => {
    const svg = (e.target as Element).closest?.('svg[data-graf]') as SVGSVGElement | null;
    if (svg) dolj(svg);
  });
  ruta.addEventListener('keydown', (e) => {
    const svg = (e.target as Element).closest?.('svg[data-graf]') as SVGSVGElement | null;
    if (!svg || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
    const d = DATA.get(svg.dataset.graf ?? '');
    if (!d) return;
    e.preventDefault();
    const n = d.typ === 'tid' ? d.g.ar.length : d.v.steg.length;
    const nu = Number(svg.dataset.i ?? (d.typ === 'tid' ? d.g.utfall : 0));
    const fram = e.key === 'ArrowRight' || e.key === 'ArrowDown';
    const i = e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : Math.max(0, Math.min(n - 1, nu + (fram ? 1 : -1)));
    visa(svg, i);
  });
}
