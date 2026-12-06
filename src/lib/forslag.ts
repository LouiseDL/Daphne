// Förslaget (Portföljsimulering, delen Förslaget): simuleringen som ett dokument att dela – vad jag vill göra och varför,
// affärerna med en rad varför per affär, portföljen före och efter och, som bilagor, det jag skrivit och läst om
// bolagen (src/lib/forslagsmaterial.ts säger vad som finns). Dokumentet görs i webbläsaren ur simuleringen som den
// står på sidan just nu och blir antingen en PDF (Workern, POST /api/pdf – samma väg som knappen PDF på analyserna)
// eller en fristående sida: en HTML-fil med stilen och bilderna inlagda, som går att öppna utan att vara inloggad på
// sajten och alltså går att skicka till någon som inte når den.
//
// Orden är mina: rubriken, texten Vad jag vill göra och varför och raden Varför per affär skrivs ordagrant som jag
// skrev dem. De sparas med utkastet (KV, nyckeln simulering:<portfölj>) och står aldrig i repot. Bilagorna hämtas från
// sidorna själva när dokumentet görs, så att det alltid är den senaste versionen, och varje bilaga säger vems ord det är.
import { hamtaPdf, sjalvforsorjande, sparaFil } from './pdf';
import type { Material } from './forslagsmaterial';

export type { Material };

/** Det jag skriver i delen Förslaget – sparas med utkastet. */
export type ForslagLage = {
  rubrik?: string;
  text?: string;
  /** Varför, per bolag (affärens id). */
  varfor?: Record<string, string>;
  /** Bilagorna jag valt: materialets nyckel. */
  bilagor?: string[];
};

export type ForslagAffar = {
  id: string;
  namn: string;
  ticker: string;
  riktning: 'kop' | 'salj';
  atgard: string;
  fran: string;
  till: string;
  delta: string;
  belopp: string;
  aktier: string;
  dagar: string;
  varfor: string;
};
export type ForslagRad = { namn: string; fore: string; efter: string; not?: string };
export type ForslagIn = {
  portfolj: string;
  rubrik: string;
  text: string;
  /** Dagen i klartext och som ÅÅÅÅ-MM-DD (filnamnet). */
  dag: string;
  dagIso: string;
  varde: string;
  enhet: string;
  kursdag: string;
  affarer: ForslagAffar[];
  /** Summeringen under affärerna: köp, sälj, omsättning, handelsdagar och kostnad. */
  summering: string;
  nyckeltal: ForslagRad[];
  /** Reglerna som inte hålls eller ligger nära gränsen efter affärerna; tomt = alla hålls. */
  regler: { namn: string; fore: string; efter: string; text: string; niva: 'over' | 'varning' | 'nara' }[];
  reglerText: string;
  sektorer: ForslagRad[];
  vikter: { namn: string; fore: string; efter: string; delta: string; riktning: 'kop' | 'salj' | '' }[];
  bilagor: (Material & { bolag: string })[];
};

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
/** Mina ord som stycken – radbrytningarna behålls, inget annat ändras. */
const stycken = (s: string) =>
  s
    .trim()
    .split(/\n\s*\n/)
    .map((p) => `<p>${esc(p.trim()).replace(/\n/g, '<br>')}</p>`)
    .join('');

const VEMS: Record<Material['vems'], string> = {
  jag: 'Mina ord.',
  Claude: 'Claudes text, skriven på min begäran – inte mina ord.',
  båda: 'Sammanställt av Claude ur mina markeringar och anteckningar; mina ord står inom citattecken.',
};

/** Stilen för dokumentet – samma på sidan (förhandsvisningen), i PDF:en och i den fristående sidan. */
export const FORSLAG_CSS = `
.forslag-dok{font-family:var(--serif,Georgia,serif);color:var(--ink,#1c211e);font-size:11.5pt;line-height:1.5}
.forslag-dok .fd-ovan{font-family:var(--sans,Helvetica,Arial,sans-serif);font-size:8.5pt;letter-spacing:.08em;text-transform:uppercase;color:var(--ink-3,#5f655e);margin:0 0 .3em}
.forslag-dok h1{font-size:21pt;line-height:1.15;margin:0 0 .25em;font-weight:600}
.forslag-dok .fd-meta{font-family:var(--sans,Helvetica,Arial,sans-serif);font-size:9pt;color:var(--ink-3,#5f655e);margin:0 0 1.2em;padding-bottom:.8em;border-bottom:1px solid var(--line-strong,#bbb3a8)}
.forslag-dok h2{font-size:13.5pt;margin:1.5em 0 .45em;font-weight:600;break-after:avoid}
.forslag-dok h3{font-size:11pt;margin:1.1em 0 .3em;font-weight:600;break-after:avoid}
.forslag-dok p{margin:0 0 .6em}
.forslag-dok .fd-ingress p{font-size:12pt}
.forslag-dok .fd-tom{font-family:var(--sans,Helvetica,Arial,sans-serif);font-size:9.5pt;color:var(--ink-3,#5f655e);font-style:italic}
.forslag-dok table.fd-tab{width:100%;border-collapse:collapse;font-family:var(--sans,Helvetica,Arial,sans-serif);font-size:9pt;line-height:1.35;margin:.2em 0 .5em}
.forslag-dok table.fd-tab th{text-align:left;font-weight:600;font-size:8pt;letter-spacing:.04em;text-transform:uppercase;color:var(--ink-3,#5f655e);border-bottom:1px solid var(--line-strong,#bbb3a8);padding:.3em .5em .3em 0;vertical-align:bottom}
.forslag-dok table.fd-tab td{border-bottom:1px solid var(--line,#d6d1c9);padding:.32em .5em .32em 0;vertical-align:top}
.forslag-dok table.fd-tab .num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap;padding-right:0;padding-left:.5em}
.forslag-dok table.fd-tab tr.fd-har-varfor td{border-bottom:0;padding-bottom:.1em}
.forslag-dok table.fd-tab tr.fd-varfor td{padding-top:0;padding-bottom:.55em;font-family:var(--serif,Georgia,serif);font-size:10pt;line-height:1.45;color:var(--ink,#1c211e)}
.forslag-dok table.fd-tab tr{break-inside:avoid}
.forslag-dok .fd-bolag{font-weight:600}
.forslag-dok .fd-ticker{color:var(--ink-3,#5f655e);font-weight:400}
.forslag-dok .fd-kop{color:var(--green,#2a7448);font-weight:600}
.forslag-dok .fd-salj{color:var(--red,#a8321f);font-weight:600}
.forslag-dok .fd-not{font-family:var(--sans,Helvetica,Arial,sans-serif);font-size:8.5pt;color:var(--ink-3,#5f655e);margin:.2em 0 .8em}
.forslag-dok .fd-tva{display:grid;grid-template-columns:1fr 1fr;gap:0 2.2em;align-items:start}
.forslag-dok .fd-tva>div{break-inside:avoid}
.forslag-dok ul.fd-lista{font-family:var(--sans,Helvetica,Arial,sans-serif);font-size:9pt;margin:.2em 0 .8em;padding-left:1.1em}
.forslag-dok ul.fd-lista li{margin:.15em 0}
.forslag-dok .fd-bilaga{break-before:page;margin-top:2.4em;padding-top:1em;border-top:2px solid var(--line-strong,#bbb3a8)}
.forslag-dok .fd-bilaga-huvud{font-family:var(--sans,Helvetica,Arial,sans-serif);margin:0 0 1.2em;padding-bottom:.7em;border-bottom:1px solid var(--line,#d6d1c9)}
.forslag-dok .fd-bilaga-nr{font-size:8.5pt;letter-spacing:.08em;text-transform:uppercase;color:var(--ink-3,#5f655e);margin:0}
.forslag-dok .fd-bilaga-titel{font-family:var(--serif,Georgia,serif);font-size:16pt;font-weight:600;margin:.1em 0 .15em}
.forslag-dok .fd-bilaga-vems{font-size:9pt;color:var(--ink-3,#5f655e);margin:0}
.forslag-dok .fd-bilaga-text{font-size:10.5pt}
.forslag-dok .fd-bilaga-text img{max-width:100%;height:auto}
.forslag-dok .fd-bilaga-text .tumme{border:0;background:none;padding:0;display:block;margin:.4em 0}
.forslag-dok .fd-bilaga-text .tumme img{max-height:90mm;width:auto}
.forslag-dok .fd-bilaga-text details>summary{list-style:none}
@media (max-width:640px){.forslag-dok .fd-tva{grid-template-columns:1fr}}
@media print{.forslag-dok{font-size:10.5pt}.forslag-dok table.fd-tab{font-size:8.5pt}}
`;
/** Bara i den fristående sidan och PDF:en: sidans ram. */
const FRISTAENDE_CSS = `
html,body{margin:0;background:var(--paper,#fbfaf7)}
main.forslag-sida{max-width:820px;margin:0 auto;padding:32px 24px 64px}
main.forslag-sida>.sida-text{max-width:none}
@media print{main.forslag-sida{max-width:none;padding:0}}
`;

const tabell = (huvud: string[], rader: string[], num: number[] = []) =>
  `<table class="fd-tab"><thead><tr>${huvud.map((h, i) => `<th${num.includes(i) ? ' class="num"' : ''}>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rader.join('')}</tbody></table>`;

/** Dokumentets egen del – allt utom bilagornas text. */
export function forslagHtml(f: ForslagIn): string {
  const kolumner = 7;
  const affarer = f.affarer.length
    ? tabell(
        ['Bolag', 'Åtgärd', 'Vikt i dag', 'Målvikt', 'Ändring', f.enhet, 'Aktier', 'Handelsdagar'].slice(0, kolumner + 1),
        f.affarer.map((a) => {
          const rad = `<tr${a.varfor ? ' class="fd-har-varfor"' : ''}><td><span class="fd-bolag">${esc(a.namn)}</span>${a.ticker ? ` <span class="fd-ticker">${esc(a.ticker)}</span>` : ''}</td><td class="${a.riktning === 'kop' ? 'fd-kop' : 'fd-salj'}">${esc(a.atgard)}</td><td class="num">${esc(a.fran)}</td><td class="num">${esc(a.till)}</td><td class="num ${a.riktning === 'kop' ? 'fd-kop' : 'fd-salj'}">${esc(a.delta)}</td><td class="num">${esc(a.belopp)}</td><td class="num">${esc(a.aktier)}</td><td class="num">${esc(a.dagar)}</td></tr>`;
          return a.varfor ? `${rad}<tr class="fd-varfor"><td colspan="${kolumner + 1}">${esc(a.varfor.trim()).replace(/\n/g, '<br>')}</td></tr>` : rad;
        }),
        [2, 3, 4, 5, 6, 7],
      ) + `<p class="fd-not">${esc(f.summering)}</p>`
    : '<p class="fd-tom">Inga affärer – målvikterna är dagens.</p>';

  const nyckeltal = tabell(
    ['', 'I dag', 'Efter'],
    f.nyckeltal.map((r) => `<tr><td>${esc(r.namn)}${r.not ? ` <span class="fd-ticker">${esc(r.not)}</span>` : ''}</td><td class="num">${esc(r.fore)}</td><td class="num">${esc(r.efter)}</td></tr>`),
    [1, 2],
  );
  const sektorer = f.sektorer.length
    ? tabell(
        ['Sektor', 'I dag', 'Efter'],
        f.sektorer.map((r) => `<tr><td>${esc(r.namn)}</td><td class="num">${esc(r.fore)}</td><td class="num">${esc(r.efter)}</td></tr>`),
        [1, 2],
      )
    : '';
  const regler = f.regler.length
    ? `<ul class="fd-lista">${f.regler.map((r) => `<li><b class="${r.niva === 'over' ? 'fd-salj' : ''}">${esc(r.namn)}</b> – ${esc(r.text)} (i dag: ${esc(r.fore)}, efter: ${esc(r.efter)})</li>`).join('')}</ul>`
    : '';
  const vikter = tabell(
    ['Innehav', 'I dag', 'Mål', 'Ändring'],
    f.vikter.map(
      (v) =>
        `<tr><td>${v.riktning ? `<span class="fd-bolag">${esc(v.namn)}</span>` : esc(v.namn)}</td><td class="num">${esc(v.fore)}</td><td class="num">${esc(v.efter)}</td><td class="num ${v.riktning === 'kop' ? 'fd-kop' : v.riktning === 'salj' ? 'fd-salj' : ''}">${esc(v.delta)}</td></tr>`,
    ),
    [1, 2, 3],
  );
  const bilagelista = f.bilagor.length
    ? `<h2>Bilagor</h2><ul class="fd-lista">${f.bilagor.map((b, i) => `<li>Bilaga ${i + 1}: ${esc(b.bolag)} – ${esc(b.slag)}${b.datum ? `, ${esc(b.datum)}` : ''}</li>`).join('')}</ul>`
    : '';

  return [
    `<p class="fd-ovan">Förslag · ${esc(f.portfolj)}</p>`,
    `<h1>${esc(f.rubrik)}</h1>`,
    `<p class="fd-meta">${esc(f.dag)} · portföljens värde ${esc(f.varde)} · kurser ${esc(f.kursdag)}</p>`,
    `<h2>Vad jag vill göra och varför</h2>`,
    f.text.trim() ? `<div class="fd-ingress">${stycken(f.text)}</div>` : '<p class="fd-tom">Ingen text skriven än.</p>',
    `<h2>Affärerna</h2>`,
    affarer,
    `<h2>Portföljen före och efter</h2>`,
    `<div class="fd-tva"><div>${nyckeltal}</div><div>${sektorer}</div></div>`,
    `<p class="fd-not">${esc(f.reglerText)}</p>`,
    regler,
    `<h2>Hela portföljen</h2>`,
    vikter,
    bilagelista,
  ].join('\n');
}

// ---------------------------------------------------------------- bilagorna: texten hämtad från sidan själv

/** Det som inte hör hemma i en bilaga: knappar, formulär, menyer, länkrader och det som är dolt i utskrift. */
const BORT =
  'script, style, template, form, input, textarea, select, nav, dialog, iframe, button:not(.tumme), .ej-utskrift, .tillbaka, .mk-rad, .pdf-meny, .knappar, .radknapp, .upp, .skriv-lank, .sok-lank, .sektion-huvud .antal, .gillar-alla, [data-pdf-meny], [hidden]';

type Bilaga = { m: Material & { bolag: string }; html: string; stilar: string[]; fel?: string };

async function hamtaBilaga(m: Material & { bolag: string }): Promise<Bilaga> {
  try {
    const r = await fetch(m.href, { credentials: 'same-origin' });
    if (!r.ok) throw new Error(`sidan svarade ${r.status}`);
    const dok = new DOMParser().parseFromString(await r.text(), 'text/html');
    const stilar = [...dok.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].map((l) => l.getAttribute('href') ?? '').filter(Boolean);
    const rot = document.createElement('div');
    if (m.typ === 'tankar') {
      // Bolagssidan: bara Läget i mitt huvud och Gillar · Gillar inte.
      for (const id of ['lage', 'gillar']) {
        const del = dok.getElementById(id);
        if (del) rot.append(document.importNode(del, true));
      }
    } else {
      const text = dok.querySelector('main .sida-text') ?? dok.querySelector('main');
      if (text) rot.append(...[...document.importNode(text, true).childNodes]);
    }
    if (!rot.textContent?.trim()) throw new Error('sidan har ingen text');
    for (const e of rot.querySelectorAll(BORT)) e.remove();
    // Sidans egen rubrik ersätts av bilagans, och adresserna pekar på sajten.
    rot.querySelector('h1')?.remove();
    // Analyserna står hela, med ihopfällda delar öppna; mina tankar hålls korta – temana i Gillar · Gillar inte står kvar
    // ihopfällda, med stapeln och talen.
    if (m.typ !== 'tankar') for (const d of rot.querySelectorAll('details')) d.setAttribute('open', '');
    for (const e of rot.querySelectorAll('[id]')) e.removeAttribute('id');
    for (const img of rot.querySelectorAll('img')) {
      const src = img.getAttribute('src');
      if (src && !src.startsWith('data:')) img.setAttribute('src', new URL(src, new URL(m.href, location.href)).href);
    }
    for (const a of rot.querySelectorAll('a[href]')) {
      const href = a.getAttribute('href')!;
      if (href.startsWith('#')) a.removeAttribute('href');
      else a.setAttribute('href', new URL(href, new URL(m.href, location.href)).href);
    }
    return { m, html: rot.innerHTML, stilar };
  } catch (e) {
    return { m, html: '', stilar: [], fel: (e as Error).message || 'okänt fel' };
  }
}

const bilagaHtml = (b: Bilaga, nr: number) =>
  `<section class="fd-bilaga"><header class="fd-bilaga-huvud"><p class="fd-bilaga-nr">Bilaga ${nr} · ${esc(b.m.slag)}${b.m.datum ? ` · ${esc(b.m.datum)}` : ''}</p><p class="fd-bilaga-titel">${esc(b.m.bolag)}${b.m.titel && b.m.titel !== b.m.bolag ? ` – ${esc(b.m.titel)}` : ''}</p><p class="fd-bilaga-vems">${esc(VEMS[b.m.vems])}</p></header><div class="fd-bilaga-text prosa">${
    b.fel ? `<p class="fd-tom">Bilagan kunde inte hämtas (${esc(b.fel)}).</p>` : b.html
  }</div></section>`;

export type Dokument = { html: string; titel: string; filnamn: string; saknade: string[] };

/**
 * Hela dokumentet som en fristående HTML-sida: förslaget, bilagorna hämtade från sina sidor, sajtens stil och
 * bilderna inlagda. Inga skript. Samma fil blir PDF:en (Workern) och sidan att dela.
 */
export async function forslagDokument(f: ForslagIn, visa: (text: string) => void = () => {}): Promise<Dokument> {
  if (f.bilagor.length) visa(f.bilagor.length === 1 ? 'Hämtar bilagan …' : `Hämtar ${f.bilagor.length} bilagor …`);
  const bilagor = await Promise.all(f.bilagor.map(hamtaBilaga));
  const titel = `Förslag ${f.portfolj} ${f.dagIso} – ${f.rubrik}`.slice(0, 180);
  const dok = document.implementation.createHTMLDocument(titel);
  const rot = dok.documentElement;
  rot.lang = 'sv';
  rot.classList.add('pdf', 'pdf--utan');
  const meta = dok.createElement('meta');
  meta.setAttribute('charset', 'utf-8');
  dok.head.prepend(meta);
  const vy = dok.createElement('meta');
  vy.name = 'viewport';
  vy.content = 'width=device-width, initial-scale=1';
  dok.head.append(vy);
  // Sajtens stilmallar: den här sidans och bilagesidornas egna (Astros stil per sida), var och en en gång.
  const stilar = new Set<string>([...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].map((l) => l.getAttribute('href') ?? '').filter(Boolean));
  for (const b of bilagor) for (const s of b.stilar) stilar.add(s);
  for (const href of stilar) {
    const l = dok.createElement('link');
    l.rel = 'stylesheet';
    l.setAttribute('href', href);
    dok.head.append(l);
  }
  const stil = dok.createElement('style');
  stil.textContent = FORSLAG_CSS + FRISTAENDE_CSS;
  dok.head.append(stil);
  const main = dok.createElement('main');
  main.className = 'forslag-sida';
  main.innerHTML = `<div class="sida-text"><article class="forslag-dok">${forslagHtml(f)}${bilagor.map((b, i) => bilagaHtml(b, i + 1)).join('')}</article></div>`;
  dok.body.append(main);
  visa('Lägger in stilen och bilderna …');
  await sjalvforsorjande(rot);
  // Stilmallarna ligger nu först i <head>; dokumentets egen stil ska gälla sist.
  dok.head.append(stil);
  return {
    html: `<!doctype html>\n${rot.outerHTML}`,
    titel,
    filnamn: titel.replace(/:\s*/g, ' ').replace(/[\\/*?"<>|]/g, '').replace(/\s+/g, ' ').trim(),
    saknade: bilagor.filter((b) => b.fel).map((b) => `${b.m.bolag} – ${b.m.slag}`),
  };
}

/** PDF:en av dokumentet, gjord av Workern (Browser Run) och nedladdad direkt. */
export async function forslagPdf(d: Dokument, visa: (text: string) => void) {
  visa('Gör PDF:en …');
  const blob = await hamtaPdf(JSON.stringify({ titel: d.titel, sida: location.pathname, lage: 'utan', html: d.html }), visa);
  sparaFil(blob, `${d.filnamn}.pdf`);
}

/** Dokumentet som en fristående HTML-fil – går att öppna utan inloggning och att skicka vidare. */
export function forslagFil(d: Dokument) {
  sparaFil(new Blob([d.html], { type: 'text/html;charset=utf-8' }), `${d.filnamn}.html`);
}

/** Dokumentet i en ny flik – för att läsa det som mottagaren ser det, eller skriva ut det (Spara som PDF). */
export function forslagFlik(d: Dokument, skrivUt = false): boolean {
  const adress = URL.createObjectURL(new Blob([d.html], { type: 'text/html;charset=utf-8' }));
  const f = window.open(adress, '_blank');
  window.setTimeout(() => URL.revokeObjectURL(adress), 120_000);
  if (!f) return false;
  if (skrivUt) f.addEventListener('load', () => window.setTimeout(() => f.print(), 300));
  return true;
}
