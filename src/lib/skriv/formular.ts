// Skrivsidans skript (/dagbok/skriv/): typerna och fälten, köerna och snabbläget, förifyllningen ur adressen, facit och
// lärdomarna vid ett beslut, målkursen, utkastet i webbläsaren och sparandet via /api/dagbok. Formuläret står i
// src/components/skriv/Formular.astro och underlaget (#dagbok-data) räknas i src/lib/skrivdata.ts. Flyttat hit 13 november
// 2026 ur src/pages/dagbok/skriv.astro, oförändrat.
import { liknande, type LardomKort, type Namn as LardomNamn } from '../lardomsmatch';
import { antalBilder, kopplaBilder, utanBilder } from '../dagboksbilder';
import { kopplaAnalyser, type AnalysInfo } from '../dagboksanalyser';
import { kopplaInfo } from '../infoknappar';
import type { Bolag, Punkt, Affar, Inlagg, Oversyn, Bedom, FacitRad, Utfall, SkrivData } from '../skrivtyper';
import { FOKUS_TEMA, fokusNyckel } from '../fokus';
const D = JSON.parse(document.getElementById('dagbok-data')!.textContent!) as SkrivData;
const STEG_NAMN: Record<string, string> = { lista: 'på listan', djup: 'i djupanalys', avfardad: 'avfärdat', investerad: 'investerat', raderad: 'raderat från listan' };

const form = document.getElementById('dagbok') as HTMLFormElement;
// Hjälptexterna bakom infoknappar vid fältens rubriker – formuläret visar bara rubrikerna och fälten.
kopplaInfo(form);
const statusEl = document.getElementById('status')!;
const sparaKnapp = document.getElementById('spara') as HTMLButtonElement;
// Bilder i textrutorna: klistra in, dra in eller välj – sparas som filer och visas under rutan, som bara har mina ord;
// länkarna läggs sist i texten när formuläret läses (utkastet och inlägget, src/lib/dagboksbilder.ts).
// Analyslistan: en bild utan egna ord när ett bolag läggs på listan är en skärmdump ur HOLT – idén kommer från en
// HOLT-screen – så texten blir Holt-screen (går att skriva om). Samma etikett som kortet visar (src/lib/analyslista.ts).
const bilder = kopplaBilder(form, {
  ordForBild: (ta) => {
    if (ta.id !== 'pipe-text') return null;
    const st = form.querySelector<HTMLInputElement>('input[name="steg"]:checked')?.value ?? '';
    return st === '' || st === 'lista' ? 'Holt-screen' : null;
  },
});
const q = new URLSearchParams(location.search);
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
// Analyser när en affär loggas eller kompletteras: bifoga en fil eller hänvisa till en befintlig – länken hamnar i
// texten (src/lib/dagboksanalyser.ts). Bolaget är affärens; i kön står det redan, annars det som skrivits.
const analyser = kopplaAnalyser([$<HTMLTextAreaElement>('beslut-text'), $<HTMLTextAreaElement>('komp-text')], {
  befintliga: D.analyser,
  bolag: () => analysBolag(),
  fond: () => analysPortfolj() !== 'pa',
});
function analysBolag(): { id: string; namn: string } | null {
  const t = typ();
  if (t === 'komplettering') return komp ? { id: komp.bolagId, namn: komp.bolag } : null;
  if (t !== 'beslut') return null;
  if (affar && avserBeslut) return { id: affar.bolagId, namn: affar.bolag };
  const v = $<HTMLInputElement>('beslut-bolag').value.trim();
  if (!v) return null;
  const b = hittaBolag(v);
  return b ? { id: b.id, namn: b.namn } : { id: bolagId(v), namn: v };
}
function analysPortfolj(): string {
  if (typ() === 'komplettering') return komp?.portfolj ?? '';
  if (affar && avserBeslut) return affar.portfolj;
  return form.querySelector<HTMLInputElement>('#portfoljval input:checked')?.value ?? '';
}
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

// ---------- Bolag ----------
const hittaBolag = (text: string): Bolag | undefined => {
  const t = text.trim().toLowerCase();
  if (!t) return undefined;
  return D.bolag.find((b) => b.id === t || b.namn.toLowerCase() === t || b.alias.some((a) => a.toLowerCase() === t));
};
const bolagId = (text: string) => hittaBolag(text)?.id ?? D.listan.find((x) => x.namn.toLowerCase() === text.trim().toLowerCase())?.id ?? text.trim();
const bolagNamn = (id: string) => D.bolag.find((b) => b.id === id)?.namn ?? id;

// Tankens bolag är en lista; varje bolag med tes får ett val för hur tanken påverkar tesen.
let valdaBolag: string[] = [];
const effekt: Record<string, string> = {};
function ritaValda() {
  const ruta = $('valda-bolag');
  ruta.innerHTML = valdaBolag
    .map((id) => {
      const b = D.bolag.find((x) => x.id === id);
      const tes = b?.tes
        ? `<span class="effekt" role="group" aria-label="Tesen i ${esc(b.namn)}">Tesen: ${['starkare', 'oforandrad', 'svagare']
            .map((e) => `<label><input type="radio" name="effekt-${esc(id)}" value="${e}" ${effekt[id] === e ? 'checked' : ''}/> ${e === 'oforandrad' ? 'oförändrad' : e}</label>`)
            .join('')}</span>`
        : '';
      return `<span class="vald"><span class="vald-namn">${esc(bolagNamn(id))}</span> <button type="button" data-bort="${esc(id)}" aria-label="Ta bort ${esc(bolagNamn(id))}">×</button>${tes}</span>`;
    })
    .join('');
}
function laggTillBolag() {
  const inp = $<HTMLInputElement>('tanke-bolag');
  const id = bolagId(inp.value);
  if (id && !valdaBolag.includes(id)) valdaBolag.push(id);
  inp.value = '';
  ritaValda();
  sparaUtkast();
}
$('lagg-bolag').addEventListener('click', laggTillBolag);
$<HTMLInputElement>('tanke-bolag').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    laggTillBolag();
  }
});
$('valda-bolag').addEventListener('click', (e) => {
  const id = (e.target as HTMLElement).dataset.bort;
  if (!id) return;
  valdaBolag = valdaBolag.filter((x) => x !== id);
  delete effekt[id];
  ritaValda();
  sparaUtkast();
});
$('valda-bolag').addEventListener('change', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.name?.startsWith('effekt-')) effekt[t.name.slice(7)] = t.value;
  sparaUtkast();
});

// Risk/reward är obligatorisk för nya affärer från den här dagen; i köerna frågas den alltid efter.
const RISK_REWARD_FRAN = '2026-10-29';
// Övertygelse och risk/reward måste alltid med när en affär motiveras eller kompletteras – de döljs aldrig i köerna,
// inte heller när Beslutsloggen redan har dem.
const ALLTID = ['overtygelse', 'risk_reward'];
// ---------- Typ ----------
let avserBeslut = '';
const typ = () => (form.querySelector<HTMLInputElement>('input[name="typ"]:checked')?.value ?? 'beslut');
function visaTyp() {
  const t = typ();
  for (const el of form.querySelectorAll<HTMLElement>('[data-for]')) {
    const visa = el.dataset.for!.split(' ').includes(t);
    const affarFalt = el.classList.contains('affar-falt') && Boolean(avserBeslut);
    el.hidden = !visa || affarFalt || (el.classList.contains('ref') && !el.innerHTML);
    for (const f of el.querySelectorAll<HTMLInputElement>('input, textarea, select')) f.disabled = !visa || affarFalt;
  }
  $('datum-etikett').textContent = t === 'beslut' ? 'Affärens datum' : 'Datum';
  // Facitrutan och den extra meningen styrs av visaFacit (de har ingen data-for).
  visaFacit();
}
// Nyinvestering: Fyll i allt öppnas från början – också i kön Skriv motiveringarna – men inget av det är ett måste
//. Vid ökningar och minskningar är det stängt och går att öppna.
const nyinvRuta = $<HTMLInputElement>('nyinvestering');
const frivilligt = $<HTMLDetailsElement>('frivilligt');
// En komplettering av en nyinvestering ur kön: samma texter och fält som när rutan är ikryssad.
let kompNy = false;
// Öppna eller stäng bara när nyinvesteringen ändras – så att det jag själv öppnat eller stängt står kvar.
let senastNy: boolean | null = null;
const frivilligtIfyllt = () =>
  [...frivilligt.querySelectorAll<HTMLInputElement>('input, textarea')].some((el) => (el.type === 'checkbox' ? el.checked : Boolean(el.value.trim())) && !el.closest('.affar-falt'));
function visaNyinvestering() {
  const ny = nyinvRuta.checked || kompNy;
  form.classList.toggle('nyinvestering', ny);
  if (ny !== senastNy) {
    frivilligt.open = ny || frivilligtIfyllt();
    senastNy = ny;
  } else if (frivilligtIfyllt()) frivilligt.open = true;
  const rubrik = $('frivilligt-rubrik');
  rubrik.innerHTML = ny
    ? 'Fyll i allt <span>– förvalt vid en nyinvestering, men frivilligt</span>'
    : 'Fyll i allt <span>– frivilligt, gör beslutet lättare att följa upp</span>';
  // Titeln på svaren under Vad avgjorde (det som syns när pekaren vilar på dem): för ett innehav eller ett nytt bolag.
  for (const l of form.querySelectorAll<HTMLElement>('[data-varfor]')) {
    const h = D.varforHjalp[l.dataset.varfor!];
    if (h) l.title = ny ? h.nytt : h.innehav;
  }
  if (ny) for (const d of form.querySelectorAll<HTMLDetailsElement>('.frivilligt details.mer')) d.open = true;
}
// Bolaget är en enhet över portföljerna: äger en annan portfölj redan bolaget är köpet ett tillköp i
// samma investering, ingen nyinvestering – också när posten är ny i portföljen. För en affär ur kön står det ägandet
// på affärens dag (agsI, räknat vid bygget); annars dagens innehav.
const pfNamnNy = (pf: string) => D.portfoljer.find((p) => p.id === pf)?.namn ?? pf;
function agsIAndra(bolag: string, pf: string): string[] {
  const b = hittaBolag(bolag);
  return b && pf ? b.portfoljer.filter((p) => p !== pf) : [];
}
function annanAgare(): string[] {
  // avserBeslut först: affar finns först längre ned i skriptet.
  if (avserBeslut && affar) return affar.agsI ?? agsIAndra(affar.bolag, affar.portfolj);
  return agsIAndra($<HTMLInputElement>('beslut-bolag').value, form.querySelector<HTMLInputElement>('#portfoljval input:checked')?.value ?? '');
}
function visaAnnanAgare(nyPost: boolean) {
  const rad = $('nyinv-annan');
  const andra = nyPost ? annanAgare() : [];
  rad.hidden = !andra.length;
  rad.textContent = andra.length
    ? `${andra.map(pfNamnNy).join(' och ')} äger redan bolaget – köpet är ett tillköp i samma investering, ingen nyinvestering (bolaget är en enhet över portföljerna). Utfallet mäts ändå i portföljen.`
    : '';
}
form.addEventListener('change', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.name === 'nyinvestering') visaNyinvestering();
  if (t.name === 'atgard') {
    nyinvRuta.checked = t.value === 'Köp, ny post' && !annanAgare().length;
    visaAnnanAgare(t.value === 'Köp, ny post');
    visaNyinvestering();
  }
  if ((t.name === 'bolag' || t.name === 'portfolj') && typ() === 'beslut' && !avserBeslut) {
    const nyPost = form.querySelector<HTMLInputElement>('#atgardval input:checked')?.value === 'Köp, ny post';
    if (nyPost) {
      nyinvRuta.checked = !annanAgare().length;
      visaNyinvestering();
    }
    visaAnnanAgare(nyPost);
  }
  if (t.name === 'typ') {
    visaTyp();
    statusEl.textContent = '';
    if (!kontext) {
      try {
        localStorage.setItem('noterat-dagbok-senaste-typ', t.value);
      } catch {
        /* inget att minnas */
      }
      lasUtkast();
      visaTyp();
    }
    visaOversyn();
    visaSalt();
    visaBedomning();
  }
  if (t.name === 'portfolj') $('fond-hjalp').hidden = t.value === 'pa';
  if (t.name === 'val') {
    $('ny-troskel-falt').hidden = t.value !== 'andrar';
    $('atgard-etikett').textContent =
      t.value === 'i-forvag' ? 'Vad du gör om punkten utlöses' : t.value === 'stanger' ? 'Varför punkten stängs' : 'Vad och varför';
  }
});

// ---------- Punkter ----------
const punktSel = $<HTMLSelectElement>('punkt');
const grupper: [string, (p: Punkt) => boolean][] = [
  ['Utlösta och nära', (p) => p.status === 'utlost' || p.status === 'nara'],
  ['Saknar en åtgärd bestämd i förväg', (p) => p.status !== 'utlost' && p.status !== 'nara' && p.saknarAtgard],
  ['Övriga punkter', (p) => p.status !== 'utlost' && p.status !== 'nara' && !p.saknarAtgard],
];
for (const [namn, villkor] of grupper) {
  const lista = D.punkter.filter(villkor);
  if (!lista.length) continue;
  const g = document.createElement('optgroup');
  g.label = namn;
  for (const p of lista) g.append(new Option(`${p.bolag} – ${p.namn} (${p.statusNamn})`, p.id));
  punktSel.append(g);
}
function visaPunkt() {
  const p = D.punkter.find((x) => x.id === punktSel.value);
  const ref = $('punkt-ref');
  ref.innerHTML = p
    ? `<p><strong>${esc(p.bolag)} – ${esc(p.namn)}</strong> · ${esc(p.statusNamn)}</p>${p.citat ? `<p class="citat">${esc(p.citat)}</p>` : ''}${
        p.atgard ? `<p>Min plan: <span class="citat">${esc(p.atgard)}</span></p>` : p.saknarAtgard ? '<p class="meta">Ingen åtgärd bestämd i förväg.</p>' : ''
      }`
    : '';
  ref.hidden = !p || typ() !== 'atgard';
}
punktSel.addEventListener('change', visaPunkt);

// ---------- Översyn ----------
// Rutan under bolaget visar det som gäller nu: målkursen, senaste kursen, senaste översynen och påminnelserna.
const oversynBolag = $<HTMLInputElement>('oversyn-bolag');
const valutaInp = $<HTMLInputElement>('valuta');
let signalId = '';
function visaOversyn() {
  const b = hittaBolag(oversynBolag.value);
  const o = b ? D.oversyn[b.id] : undefined;
  const ref = $('oversyn-ref');
  if (!b) {
    ref.innerHTML = '';
  } else if (!o) {
    ref.innerHTML = `<p><strong>${esc(b.namn)}</strong> är inte ett innehav i portföljerna just nu – översynen sparas ändå.</p>`;
  } else {
    const rad = [
      o.malkurs ? `Målkurs <strong>${esc(o.malkurs)}</strong> (${esc(o.malkursDag)})` : 'Ingen målkurs ännu',
      o.kurs ? `senast ${esc(o.kurs)} (${esc(o.kursDag)})${o.kvar ? `, ${esc(o.kvar)} kvar` : ''}` : '',
    ].filter(Boolean);
    const sist = o.sist ? `Senaste översynen ${esc(o.sist)}${o.tesen ? ` – ${esc(o.tesen)}` : ''}.` : 'Ingen översyn ännu.';
    const pam = o.paminnelser.length
      ? `<ul class="pam">${o.paminnelser.map((p) => `<li><span class="pam-typ">${esc(p.marke)}</span> ${esc(p.rubrik)}</li>`).join('')}</ul>`
      : '';
    ref.innerHTML = `<p>${rad.join(' · ')}</p><p>${sist}${o.nastaRapport ? ` Nästa rapport: ${esc(o.nastaRapport)}.` : ''}</p>${pam}`;
    // Valutan följer bolaget tills jag skrivit en egen.
    if (o.valuta && (valutaAuto || !valutaInp.value)) valutaInp.value = o.valuta;
  }
  ref.hidden = !ref.innerHTML || typ() !== 'oversyn';
}
let valutaAuto = true;
valutaInp.addEventListener('input', () => {
  valutaAuto = !valutaInp.value;
  valutaInp.value = valutaInp.value.toUpperCase();
});
oversynBolag.addEventListener('change', visaOversyn);
oversynBolag.addEventListener('input', () => {
  if (hittaBolag(oversynBolag.value) || !oversynBolag.value) visaOversyn();
});

// ---------- Analyslistan ----------
// Rutan under bolaget visar var bolaget står på listan; fälten för djupanalysen och "väcks om" följer steget.
const pipeBolag = $<HTMLInputElement>('pipe-bolag');
const steg = () => form.querySelector<HTMLInputElement>('input[name="steg"]:checked')?.value ?? '';
function visaPipeline() {
  const id = bolagId(pipeBolag.value);
  const x = id ? D.listan.find((l) => l.id === id) : undefined;
  const ref = $('pipe-ref');
  ref.innerHTML = x
    ? `<p><strong>${esc(x.namn)}</strong> är ${esc(STEG_NAMN[x.steg] ?? x.steg)} sedan ${esc(x.sedan)}${x.prioritet ? `, prioritet ${x.prioritet}` : ''}.</p>${
        x.tes ? `<p>Tes: <span class="citat">${esc(x.tes)}</span></p>` : ''
      }${x.fraga ? `<p>Fråga: <span class="citat">${esc(x.fraga)}</span></p>` : ''}${x.lutning ? `<p>Lutning: <span class="citat">${esc(x.lutning)}</span></p>` : ''}${
        x.vaknar ? `<p>Väcks om: <span class="citat">${esc(x.vaknar)}</span></p>` : ''
      }`
    : pipeBolag.value.trim() && hittaBolag(pipeBolag.value)
      ? `<p><strong>${esc(hittaBolag(pipeBolag.value)!.namn)}</strong> är ett innehav – listan är för bolag jag inte äger, men det går att lägga in.</p>`
      : '';
  ref.hidden = !ref.innerHTML || typ() !== 'pipeline';
  const st = steg();
  for (const el of form.querySelectorAll<HTMLElement>('.pipe-djup')) el.classList.toggle('dold-falt', st !== 'djup');
  for (const el of form.querySelectorAll<HTMLElement>('.pipe-avfardad')) el.classList.toggle('dold-falt', st !== 'avfardad');
  $('prioval').classList.toggle('dold-falt', st !== 'lista');
  for (const el of form.querySelectorAll<HTMLElement>('.pipe-lista')) el.classList.toggle('dold-falt', st !== 'lista' && st !== '');
  $('pipe-etikett').textContent = st === 'avfardad' ? 'Varför inte – tes eller känsla?' : st === 'djup' ? 'Anteckning' : st === 'investerad' ? 'Varför' : st === 'analys' ? 'Varför gå vidare' : 'Varför – kolla vidare?';
  $('pipe-hjalp').textContent =
    st === 'avfardad'
      ? 'Det här är databasen: skriv så att du om ett år förstår varför du släppte bolaget.'
      : st === 'djup'
        ? 'Lutningen under veckan, domen på söndagen. Växer resonemanget – skriv en Tanke.'
        : st === 'investerad'
          ? 'En rad räcker: varför bolaget är värt att kolla vidare på – eller varför inte.'
          : st === 'analys'
            ? 'En rad räcker: varför jag går vidare. Claude skriver ett utkast till min analys samma eftermiddag (Analysdatabanken); köpet kommer när jag godkänt den.'
          : 'En rad räcker: varför bolaget är värt att kolla vidare på – eller varför inte. Kommer idén från HOLT: klistra in skärmdumpen, så blir texten Holt-screen.';
  // Tes och fråga följer med från listan när bolaget går till djupanalysen.
  if (st === 'djup' && x) {
    const tes = $<HTMLInputElement>('pipe-tes');
    const fraga = $<HTMLInputElement>('pipe-fraga');
    if (!tes.value && x.tes) tes.value = x.tes;
    if (!fraga.value && x.fraga) fraga.value = x.fraga;
  }
}
pipeBolag.addEventListener('change', visaPipeline);
pipeBolag.addEventListener('input', visaPipeline);
form.addEventListener('change', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.name === 'steg' || t.name === 'dom') {
    if (t.name === 'dom' && t.value === 'avfarda') satt('steg', 'avfardad');
    if (t.name === 'dom' && t.value === 'investera') satt('steg', 'analys');
    visaPipeline();
  }
});

// ---------- Sålt innehav ----------
// Rutan visar försäljningen och villkoret som gäller nu; portföljen fylls i när bolaget bara sålts ur en.
const saltBolag = $<HTMLInputElement>('salt-bolag');
const saltPortfolj = () => form.querySelector<HTMLInputElement>('#salt-portfoljval input:checked')?.value ?? '';
const valjSaltPortfolj = (pf: string) => {
  const el = form.querySelector<HTMLInputElement>(`#salt-portfoljval input[value="${CSS.escape(pf)}"]`);
  if (el) el.checked = true;
};
let saltFyllt = '';
function visaSalt() {
  const id = bolagId(saltBolag.value);
  const poster = D.salda.filter((x) => x.id === id);
  if (poster.length === 1 && !saltPortfolj()) valjSaltPortfolj(poster[0].portfolj);
  const x = poster.find((p) => p.portfolj === saltPortfolj()) ?? (poster.length === 1 ? poster[0] : undefined);
  const ref = $('salt-ref');
  const pfNamn = (pf: string) => D.portfoljer.find((p) => p.id === pf)?.namn ?? pf;
  ref.innerHTML = x
    ? `<p><strong>${esc(x.namn)}</strong> såldes ur ${esc(pfNamn(x.portfolj))} ${esc(x.salt)}${x.saljkurs ? ` på ${esc(x.saljkurs)}` : ''}${
        x.kurs ? ` · senast ${esc(x.kurs)} (${esc(x.kursDag)})${x.sedan ? `, ${esc(x.sedan)} sedan` : ''}` : ''
      }.</p>${
        x.villkorDag
          ? `<p>Gäller sedan ${esc(x.villkorDag)}: ${x.niva ? `${x.niva.riktning === 'under' ? 'under' : 'över'} ${esc(x.niva.kurs)} ${esc(x.niva.valuta)}` : ''}${x.niva && x.vaknar ? ' · ' : ''}${
              x.vaknar ? `<span class="citat">${esc(x.vaknar)}</span>` : ''
            }${x.slapp ? 'bevakas inte' : ''}</p>`
          : '<p class="meta">Inget villkor ännu.</p>'
      }`
    : saltBolag.value.trim() && hittaBolag(saltBolag.value)
      ? `<p><strong>${esc(hittaBolag(saltBolag.value)!.namn)}</strong> är inte sålt helt i någon portfölj – inlägget sparas ändå.</p>`
      : '';
  ref.hidden = !ref.innerHTML || typ() !== 'salt';
  // Det som gäller nu följer med som utgångspunkt, en gång per bolag och portfölj.
  if (x && saltFyllt !== `${x.id}:${x.portfolj}`) {
    saltFyllt = `${x.id}:${x.portfolj}`;
    const vaknar = $<HTMLInputElement>('salt-vaknar');
    const kurs = $<HTMLInputElement>('salt-kurs');
    const valuta = $<HTMLInputElement>('salt-valuta');
    if (!vaknar.value && x.vaknar) vaknar.value = x.vaknar;
    if (!kurs.value && x.niva) {
      kurs.value = x.niva.kurs;
      satt('riktning', x.niva.riktning);
    }
    if (!valuta.value) valuta.value = x.niva?.valuta ?? x.valuta;
  }
}
saltBolag.addEventListener('change', visaSalt);
saltBolag.addEventListener('input', () => {
  if (hittaBolag(saltBolag.value) || !saltBolag.value) visaSalt();
});
form.addEventListener('change', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.name === 'portfolj' && t.closest('#salt-portfoljval')) visaSalt();
});
$<HTMLInputElement>('salt-valuta').addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement;
  el.value = el.value.toUpperCase();
});

// ---------- Bedömning (Portföljkonstruktion) ----------
// Rutan visar läget för innehavet: vikten, senaste övertygelse och risk/reward med källa, korg, värdedrivare och
// faktorer. Det som gäller nu fylls i som utgångspunkt, en gång per bolag och portfölj – jag ändrar det jag vill.
const bedBolag = $<HTMLInputElement>('bed-bolag');
const bedPortfolj = () => form.querySelector<HTMLInputElement>('#bed-portfoljval input:checked')?.value ?? '';
const valjBedPortfolj = (pf: string) => {
  const el = form.querySelector<HTMLInputElement>(`#bed-portfoljval input[value="${CSS.escape(pf)}"]`);
  if (el) el.checked = true;
};
const pfNamnAv = (pf: string) => D.portfoljer.find((p) => p.id === pf)?.namn ?? pf;
const namnAv = (lista: { id: string; namn: string }[], id: string) => lista.find((x) => x.id === id)?.namn ?? id;
let bedFyllt = '';
function bedVal(): Bedom | undefined {
  const id = bolagId(bedBolag.value);
  const poster = D.bedom.filter((x) => x.id === id);
  if (poster.length === 1 && !bedPortfolj()) valjBedPortfolj(poster[0].portfolj);
  return poster.find((x) => x.portfolj === bedPortfolj()) ?? (poster.length === 1 ? poster[0] : undefined);
}
function visaBedomning() {
  const x = bedVal();
  const ref = $('bed-ref');
  const b = hittaBolag(bedBolag.value);
  if (x) {
    const nu = [
      x.overtygelse != null ? `övertygelse <strong>${x.overtygelse}</strong> (${esc(x.overtygelseKalla)})` : 'ingen övertygelse angiven',
      x.riskReward != null ? `risk/reward <strong>${x.riskReward}</strong> (${esc(x.riskRewardKalla)})` : 'ingen risk/reward angiven',
    ].join(' · ');
    const taggar = [
      x.korg ? namnAv(D.konstr.korgar, x.korg) : '',
      x.vardedrivare.length ? `värdedrivare: ${x.vardedrivare.map((v) => namnAv(D.konstr.vardedrivare, v)).join(', ')}` : '',
      x.faktorer.length ? `faktorer: ${x.faktorer.map((f) => namnAv(D.konstr.faktorer, f)).join(', ')}` : '',
    ].filter(Boolean);
    ref.innerHTML = `<p><strong>${esc(x.namn)}</strong> i ${esc(pfNamnAv(x.portfolj))}${x.vikt ? ` · vikt ${esc(x.vikt)}` : ''}${x.malvikt ? ` · målvikt ${esc(x.malvikt)}` : ''}${
      x.poang != null ? ` · poäng ${x.poang}` : ''
    }</p><p>Nu: ${nu}.</p>${
      taggar.length
        ? `<p class="meta">${x.taggKalla === 'utkast' ? 'Claudes utkast' : `Min bedömning ${esc(x.bedomningDag)}`}: ${esc(taggar.join(' · '))}.${
            x.taggKalla === 'utkast' ? ' Ifyllt nedan – bekräfta eller ändra.' : ''
          }</p>`
        : ''
    }`;
  } else if (b && bedBolag.value.trim()) {
    ref.innerHTML = `<p><strong>${esc(b.namn)}</strong> är inte ett innehav i ${bedPortfolj() ? esc(pfNamnAv(bedPortfolj())) : 'någon portfölj'} just nu – bedömningen sparas ändå.</p>`;
  } else ref.innerHTML = '';
  ref.hidden = !ref.innerHTML || typ() !== 'bedomning';
  if (x && bedFyllt !== `${x.id}:${x.portfolj}`) {
    bedFyllt = `${x.id}:${x.portfolj}`;
    if (x.overtygelse != null) satt('overtygelse', String(x.overtygelse));
    if (x.riskReward != null) satt('risk_reward', String(x.riskReward));
    if (x.korg) satt('korg', x.korg);
    for (const el of form.querySelectorAll<HTMLInputElement>('input[name="vardedrivare"]')) el.checked = x.vardedrivare.includes(el.value);
    for (const el of form.querySelectorAll<HTMLInputElement>('input[name="faktorer"]')) el.checked = x.faktorer.includes(el.value);
  }
  visaBedMojlighet(x?.id ?? (b && bedBolag.value.trim() ? b.id : ''), x?.korg ?? null);
  visaFordelning();
}
// Möjlighetstavlan i bedömningen: målkursen som gäller nu – förifylld en gång per bolag. Värdetillväxten används inte
// längre av tavlan; fältet är dolt.
let bedMojFyllt = '';
function visaBedMojlighet(id: string, _korg: string | null) {
  const hjalp = $('bed-mojlighet-hjalp');
  if (!id) {
    hjalp.textContent = '';
    return;
  }
  const sv = (x: number) => x.toLocaleString('sv-SE', { maximumFractionDigits: 2 });
  const mk = D.malkurser.filter((m) => m.bolagId === id).sort((a, b) => b.datum.localeCompare(a.datum) || b.skriven.localeCompare(a.skriven))[0] ?? null;
  const egen = D.egenTillvaxt[id];
  const sk = D.senast[id];
  if (bedMojFyllt !== id) {
    bedMojFyllt = id;
    $<HTMLInputElement>('bed-malkurs').value = mk ? sv(mk.kurs) : '';
    $<HTMLInputElement>('bed-valuta').value = mk ? mk.valuta : (sk?.valuta ?? '');
    $<HTMLInputElement>('bed-vardetillvaxt').value = egen ? sv(egen.varde) : '';
  }
  const uppsida = mk && sk && sk.valuta === mk.valuta ? Math.round((mk.kurs / sk.kurs - 1) * 1000) / 10 : null;
  hjalp.textContent = [
    mk
      ? `Målkursen nu: ${sv(mk.kurs)} ${mk.valuta} (${mk.datumText})${uppsida !== null ? `, ${uppsida > 0 ? '+' : uppsida < 0 ? '−' : ''}${sv(Math.abs(uppsida))} % mot kursen ${sk!.text}` : ''}`
      : 'Ingen målkurs ännu – utan den räknar Möjligheter ingen omvärdering',
    'Möjligheter räknar avkastningskravet ur WACC och bolagets skuld, och omvärderingen mot målkursen',
  ].join(' · ') + '.';
}
bedBolag.addEventListener('change', visaBedomning);
bedBolag.addEventListener('input', () => {
  if (hittaBolag(bedBolag.value) || !bedBolag.value) visaBedomning();
});
form.addEventListener('change', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.name === 'portfolj' && t.closest('#bed-portfoljval')) visaBedomning();
});

// ---------- Veckoplanen ----------
const veckaVal = $('vecka-val');
veckaVal.innerHTML = D.veckor
  .map((v, i) => `<label class="chip"><input type="radio" name="vecka" value="${esc(v)}" ${i === 0 ? 'checked' : ''}/> ${i === 0 ? 'Den här veckan' : 'Nästa vecka'} (v${Number(v.split('-V')[1])})${D.planer[v] ? ' – finns' : ''}</label>`)
  .join('');
function visaVeckoplan() {
  const v = form.querySelector<HTMLInputElement>('input[name="vecka"]:checked')?.value ?? '';
  const plan = D.planer[v];
  const mal = $<HTMLTextAreaElement>('vp-mal');
  const gora = $<HTMLTextAreaElement>('vp-gora');
  if (plan && !mal.value && !gora.value) {
    mal.value = plan.mal.join('\n');
    gora.value = plan.gora.join('\n');
  }
}
form.addEventListener('change', (e) => {
  if ((e.target as HTMLInputElement).name === 'vecka') visaVeckoplan();
});

// ---------- Uppföljning och tillägg ----------
const avserSel = $<HTMLSelectElement>('avser-beslut');
const attFolja = D.inlagg.filter((x) => x.typ === 'beslut' && x.forvantan && !x.uppfoljd).sort((a, b) => Number(b.forfallen) - Number(a.forfallen));
// Två slags uppföljningar: stora utfall vid 3, 6 och 12 månader (beslut som gått mycket bättre eller sämre än index –
// värdet är utfall:<besluts-id>:<horisont>), och beslut vars förväntan har ett datum (värdet är inläggets id).
const peUt = (x: number) => `${x > 0 ? '+' : x < 0 ? '−' : '±'}${Math.abs(x).toLocaleString('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} pe`;
const procUt = (x: number) => `${x > 0 ? '+' : x < 0 ? '−' : '±'}${Math.abs(x).toLocaleString('sv-SE', { maximumFractionDigits: 0 })} %`;
avserSel.append(new Option(attFolja.length || D.utfall.length ? 'Välj beslut' : 'Inget att följa upp just nu', ''));
if (D.utfall.length) {
  const g = document.createElement('optgroup');
  g.label = 'Stora utfall – efter 3, 6 och 12 månader';
  for (const x of D.utfall) g.append(new Option(`${x.bolag} · ${x.atgard.toLowerCase()} ${x.datumText} · ${x.horisontNamn}: ${peUt(x.utfall)} (${x.ratt ? 'rätt' : 'fel'})`, `utfall:${x.nyckel}`));
  avserSel.append(g);
}
if (attFolja.length) {
  const g = document.createElement('optgroup');
  g.label = 'Förväntan att följa upp';
  for (const x of attFolja) g.append(new Option(`${x.datumText} · ${x.bolag.join(', ') || 'beslut'}${x.forfallen ? ' – förfallen' : x.forvantanDatum ? ` – senast ${x.forvantanDatum}` : ''}`, x.id));
  avserSel.append(g);
}
const utfallAv = (varde: string) => (varde.startsWith('utfall:') ? D.utfall.find((u) => `utfall:${u.nyckel}` === varde) : undefined);
function visaAvser() {
  const u = utfallAv(avserSel.value);
  const x = u ? undefined : D.inlagg.find((i) => i.id === avserSel.value);
  const ref = $('uppf-ref');
  if (u) {
    const om = [u.overtygelse != null ? `övertygelse ${u.overtygelse}` : '', u.riskReward != null ? `risk/reward ${u.riskReward}` : '', u.varfor ? `varför nu: ${u.varfor.toLowerCase()}` : ''].filter(Boolean);
    ref.innerHTML = `<p><strong>${esc(u.bolag)}</strong> · ${esc(u.atgard.toLowerCase())} ${esc(u.datumText)}${u.antal > 1 ? ` (${u.antal} affärer inom 45 dagar räknade som ett beslut)` : ''} · efter ${esc(u.horisontNamn)}: <strong class="${u.ratt ? 'utfall-ratt' : 'utfall-fel'}">${peUt(u.utfall)} mot index – ${u.ratt ? 'mycket rätt' : 'mycket fel'}</strong>${
      u.abs !== null && u.index !== null ? ` (aktien ${procUt(u.abs)}, index ${procUt(u.index)})` : ''
    }.</p>${u.motivering ? `<p class="citat">${esc(utanBilder(u.motivering))}</p>` : '<p class="meta">Ingen motivering i Beslutsloggen.</p>'}${om.length ? `<p class="meta">${esc(om.join(' · '))}</p>` : ''}${
      u.forvantan ? `<p>Det här skulle hända: <strong>${esc(u.forvantan)}</strong></p>` : ''
    }${u.felOm ? `<p>Jag har fel om: ${esc(u.felOm)}</p>` : ''}${
      u.tidigare.length
        ? `<p class="meta">Det du skrev tidigare:</p><ul>${u.tidigare.map((t) => `<li>${esc(t.horisont)} (${esc(t.datumText)}): <strong>${esc(t.bedomning)}</strong> – ${esc(utanBilder(t.text))}</li>`).join('')}</ul>`
        : ''
    }<p class="meta">${u.typ === 'salj' ? 'En försäljning är rätt när aktien sedan gått sämre än index.' : 'Ett köp är rätt när aktien gått bättre än index.'} Frågan är om det berodde på skälet du skrev, eller på något annat.</p>`;
  } else
    ref.innerHTML = x
      ? `<p class="citat">${esc(x.utdrag)}</p><p>Det här skulle hända: <strong>${esc(x.forvantan)}</strong>${x.forvantanDatum ? ` (senast ${esc(x.forvantanDatum)})` : ''}</p>${
          x.felOm ? `<p>Jag har fel om: ${esc(x.felOm)}</p>` : ''
        }`
      : '';
  ref.hidden = !(u || x) || typ() !== 'uppfoljning';
}
avserSel.addEventListener('change', visaAvser);

// ---------- Förifyllning ur adressen ----------
const satt = (namn: string, varde: string) => {
  const el = form.querySelector<HTMLInputElement>(`[name="${namn}"][value="${CSS.escape(varde)}"]`);
  if (el) el.checked = true;
};
let kontext = '';
const qTyp = q.get('typ');
if (qTyp && ['beslut', 'oversyn', 'tanke', 'atgard', 'uppfoljning', 'tillagg', 'pipeline', 'veckoplan', 'salt', 'bedomning'].includes(qTyp)) satt('typ', qTyp);
// Bedömning från Portföljkonstruktion: bolaget och portföljen är kända; kön (?ko=1) går igenom innehaven i tur och
// ordning – de som saknar bedömning, eller alla (&alla=1), i en portfölj (&kopf=pa) eller båda.
let bedValt: Bedom | undefined;
if (qTyp === 'bedomning' && q.get('bolag')) {
  const id = q.get('bolag')!;
  const x = D.bedom.find((s) => s.id === id && (!q.get('portfolj') || s.portfolj === q.get('portfolj'))) ?? D.bedom.find((s) => s.id === id);
  bedBolag.value = x ? x.namn : (hittaBolag(id)?.namn ?? id);
  const pf = q.get('portfolj') ?? x?.portfolj ?? '';
  if (pf) valjBedPortfolj(pf);
  bedValt = x && x.portfolj === pf ? x : undefined;
  kontext = `bedomning:${x?.id ?? bolagId(id)}:${pf}`;
}
if (qTyp === 'salt' && q.get('bolag')) {
  const id = q.get('bolag')!;
  const x = D.salda.find((s) => s.id === id && (!q.get('portfolj') || s.portfolj === q.get('portfolj'))) ?? D.salda.find((s) => s.id === id);
  $<HTMLInputElement>('salt-bolag').value = x ? x.namn : (hittaBolag(id)?.namn ?? id);
  const pf = q.get('portfolj') ?? x?.portfolj ?? '';
  if (pf) valjSaltPortfolj(pf);
  kontext = `salt:${x?.id ?? bolagId(id)}:${pf}`;
}
if (qTyp === 'pipeline') {
  if (q.get('steg')) satt('steg', q.get('steg')!);
  if (q.get('bolag')) {
    const x = D.listan.find((l) => l.id === q.get('bolag')) ?? D.listan.find((l) => l.namn.toLowerCase() === q.get('bolag')!.toLowerCase());
    $<HTMLInputElement>('pipe-bolag').value = x ? x.namn : (hittaBolag(q.get('bolag')!)?.namn ?? q.get('bolag')!);
    kontext = `pipeline:${x?.id ?? bolagId(q.get('bolag')!)}`;
  }
  // Från en idé i idégenereringen (knappen Till analyslistan): tickern, förslaget till prioritet och idékällan.
  if (q.get('ticker')) $<HTMLInputElement>('pipe-ticker').value = q.get('ticker')!;
  if (q.get('prioritet')) satt('prioritet', q.get('prioritet')!);
  const kalla = form.querySelector<HTMLSelectElement>('#pipe-kalla');
  if (kalla && q.get('kalla_ide') && [...kalla.options].some((o) => o.value === q.get('kalla_ide'))) kalla.value = q.get('kalla_ide')!;
}
if (qTyp === 'veckoplan' && q.get('vecka')) {
  kontext = `veckoplan:${q.get('vecka')}`;
  if (!D.veckor.includes(q.get('vecka')!)) veckaVal.insertAdjacentHTML('beforeend', `<label class="chip"><input type="radio" name="vecka" value="${esc(q.get('vecka')!)}"/> v${Number(q.get('vecka')!.split('-V')[1])}</label>`);
  satt('vecka', q.get('vecka')!);
}
// Affärer jag laddat upp efter att sajten byggdes (sidan /transaktioner/ sparar dem i webbläsaren) räknas med
// i kön direkt, så att jag kan skriva motiveringarna utan att vänta på bygget.
try {
  const byggdNar = Date.parse(document.body.dataset.byggd ?? '') || 0;
  const nya = JSON.parse(localStorage.getItem('noterat-nya-affarer') ?? '[]') as (Affar & { uppladdad: string })[];
  const kvar = nya.filter((a) => (Date.parse(a.uppladdad) || 0) > byggdNar);
  if (kvar.length !== nya.length) localStorage.setItem('noterat-nya-affarer', JSON.stringify(kvar));
  for (const a of kvar) if (!D.utanMotivering.some((x) => x.id === a.id)) D.utanMotivering.push(a);
  // Äldst först, som på sajten i övrigt: den första motiveringen i ett bolag kan sedan användas igen.
  D.utanMotivering.sort((a, b) => a.datum.localeCompare(b.datum) || a.id.localeCompare(b.id));
} catch {
  /* privat läge */
}
// Kön "Komplettera besluten" (?komplettera=<id>): saknas motiveringen skrivs ett beslut med avser_beslut (som ?beslut=),
// annars en komplettering med bara de fält som saknas. Nyuppladdade affärer räknas med direkt (se ovan).
try {
  const byggdNar2 = Date.parse(document.body.dataset.byggd ?? '') || 0;
  const nya = JSON.parse(localStorage.getItem('noterat-nya-affarer') ?? '[]') as (Affar & { uppladdad: string })[];
  for (const a of nya)
    if ((Date.parse(a.uppladdad) || 0) > byggdNar2 && !D.komplettera.some((x) => x.id === a.id))
      D.komplettera.push({ ...a, saknas: ['motivering', 'overtygelse', 'risk_reward'], frivilliga: ['varfor', 'malkurs'], ny: false, motivering: null, overtygelse: null, skal: [], varfor: null, vardedrivare: [], forvantan: null });
  D.komplettera.sort((a, b) => a.datum.localeCompare(b.datum) || a.id.localeCompare(b.id));
} catch {
  /* privat läge */
}
const kompId = q.get('komplettera');
const komp = kompId ? D.komplettera.find((a) => a.id === kompId) : undefined;
const affar = komp && komp.saknas.includes('motivering') ? komp : D.utanMotivering.find((a) => a.id === q.get('beslut'));
if (komp && !komp.saknas.includes('motivering')) {
  satt('typ', 'komplettering');
  avserBeslut = komp.id;
  kontext = `komplettering:${komp.id}`;
  $('komp-ref').innerHTML = `<p><span class="ref-bolag"><strong>${esc(komp.bolag)}</strong> · </span>${esc(komp.atgard)} · ${esc(komp.storlek)} · ${esc(komp.kurs)} · ${esc(komp.datumText)}</p>${
    komp.motivering ? `<p class="meta">Motivering: ${esc(komp.motivering)}</p>` : ''
  }<p class="meta">Finns: ${[
    komp.overtygelse != null ? `övertygelse ${komp.overtygelse}` : '',
    komp.varfor ? `varför nu: ${(D.varforNamn[komp.varfor] ?? komp.varfor).toLowerCase()}` : '',
    komp.vardedrivare.length ? `värdedrivare ${komp.vardedrivare.map((v) => D.konstr.vardedrivare.find((x) => x.id === v)?.namn ?? v).join(', ')}` : '',
    komp.skal.length ? `skäl ${komp.skal.map((k) => D.skalNamn[k] ?? k).join(', ')}` : '',
    komp.forvantan ? `förväntan ”${esc(komp.forvantan)}”` : '',
  ]
    .filter(Boolean)
    .join(' · ') || '–'}. Saknas: ${komp.saknas.map((k) => D.uppgifter[k] ?? k).join(', ')}.${
    komp.frivilliga.length ? ` Frivilligt: ${komp.frivilliga.map((k) => D.uppgifter[k] ?? k).join(', ')}.` : ''
  }</p>`;
  $<HTMLInputElement>('datum').value = komp.datum;
}
if (affar) {
  satt('typ', 'beslut');
  avserBeslut = affar.id;
  kontext = `beslut:${affar.id}`;
  $('beslut-hjalp').innerHTML = 'Affären finns redan i Beslutsloggen. Motivering, övertygelse och risk/reward måste med <span class="krav">*</span> – resten är frivilligt.';
  $('beslut-ref').innerHTML = `<p><span class="ref-bolag"><strong>${esc(affar.bolag)}</strong> · </span>${esc(affar.atgard)} · ${esc(
    affar.storlek,
  )} · ${esc(affar.kurs)} · ${esc(affar.datumText)}</p>`;
  $<HTMLInputElement>('beslut-bolag').value = affar.bolag;
  satt('portfolj', affar.portfolj);
  $<HTMLInputElement>('storlek').value = affar.storlek;
  $<HTMLInputElement>('kurs').value = affar.kurs;
  $<HTMLInputElement>('datum').value = affar.datum;
  const nyPost = /ny post|nyköp|ny position/i.test(affar.atgard) || /\(0 →|^0 →/.test(affar.storlek);
  nyinvRuta.checked = nyPost && !annanAgare().length;
  visaAnnanAgare(nyPost);
  visaNyinvestering();
  const atg = affar.atgard.startsWith('Sälj') ? 'Sälj, hela posten' : affar.atgard.startsWith('Minska') ? 'Minska' : affar.atgard.includes('ny post') ? 'Köp, ny post' : 'Köp, ökar befintligt';
  satt('atgard', atg);
}
if (q.get('punkt')) {
  satt('typ', 'atgard');
  punktSel.value = q.get('punkt')!;
  kontext = `punkt:${punktSel.value}`;
}
if (q.get('avser')) {
  const x = D.inlagg.find((i) => i.id === q.get('avser'));
  if (x && (qTyp === 'uppfoljning' || (!qTyp && x.forvantan))) {
    satt('typ', 'uppfoljning');
    if (![...avserSel.options].some((o) => o.value === x.id)) avserSel.append(new Option(`${x.datumText} · ${x.bolag.join(', ')}`, x.id));
    avserSel.value = x.id;
    kontext = `uppf:${x.id}`;
  } else if (x) {
    satt('typ', 'tillagg');
    form.querySelector<HTMLElement>('.bara-tillagg')!.hidden = false;
    $('tillagg-ref').innerHTML = `<p>${esc(x.typNamn)} ${esc(x.datumText)}${x.bolag.length ? ` · ${esc(x.bolag.join(', '))}` : ''}</p><p class="citat">${esc(x.utdrag)}</p>`;
    kontext = `tillagg:${x.id}`;
  }
}
// Stora utfall (?typ=uppfoljning&utfall=<besluts-id>:<horisont>): beslutet är valt och kön kan beta av resten.
if (qTyp === 'uppfoljning' && q.get('utfall')) {
  const x = D.utfall.find((u) => u.nyckel === q.get('utfall'));
  if (x) {
    avserSel.value = `utfall:${x.nyckel}`;
    kontext = `utfall:${x.nyckel}`;
  }
}
if (q.get('bolag')) {
  const b = hittaBolag(q.get('bolag')!) ?? D.bolag.find((x) => x.id === q.get('bolag'));
  if (b) {
    $<HTMLInputElement>('beslut-bolag').value = b.namn;
    oversynBolag.value = b.namn;
    valdaBolag = [b.id];
    // En översyn från en påminnelse: utkastet hör till bolaget.
    if (qTyp === 'oversyn') kontext = `oversyn:${b.id}`;
  } else if (qTyp === 'beslut') {
    // Köpet efter en godkänd analys (Min analys på sidan Analyslistan): bolaget står bara på listan än.
    const x = D.listan.find((l) => l.id === q.get('bolag'));
    if (x) $<HTMLInputElement>('beslut-bolag').value = x.namn;
  }
}
if (qTyp === 'beslut' && q.get('atgard')) {
  // ?atgard=Köp, ny post – knappen Köp på Min analys-kortet; klicket kryssar i nyinvesteringen som vanligt.
  form.querySelector<HTMLInputElement>(`#atgardval input[value="${CSS.escape(q.get('atgard')!)}"]`)?.click();
}
if (qTyp === 'oversyn') {
  if (q.get('anledning')) satt('anledning', q.get('anledning')!);
  signalId = /^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/.test(q.get('signal') ?? '') ? q.get('signal')! : '';
}
// Logga beslutet från Portföljsimulering: portföljen, åtgärden och storleken förifyllda. Utkastet hör till affären, så
// att ett äldre utkast inte skriver över det simuleringen fyllt i.
if (qTyp === 'beslut' && (q.get('portfolj') || q.get('atgard') || q.get('storlek'))) {
  const pf = q.get('portfolj') ?? '';
  const pfEl = pf ? form.querySelector<HTMLInputElement>(`#portfoljval input[value="${CSS.escape(pf)}"]`) : null;
  if (pfEl) pfEl.checked = true;
  if (q.get('atgard')) satt('atgard', q.get('atgard')!);
  if (q.get('storlek')) $<HTMLInputElement>('storlek').value = q.get('storlek')!;
  kontext = `simulering:${q.get('bolag') ?? ''}:${pf}:${q.get('atgard') ?? ''}`;
}
if (!$<HTMLInputElement>('datum').value) $<HTMLInputElement>('datum').value = D.idag;

// ---------- Samma skäl som tidigare ----------
// Har jag redan motiverat en affär i samma bolag och riktning inom en månad (före eller efter), visas motiveringen
// ovanför "Varför nu" med ett val att fylla i den – mina ord ordagrant, att komplettera med det som är nytt. Kön går
// äldst först, så den första affären i ett bolag motiveras först. Det jag just sparat finns kvar i webbläsaren
// (noterat-motiveringar) tills sajten byggts om med inlägget, så att nästa affär i kön kan använda det direkt.
type Motivering = (typeof D.motiveringar)[number];
const MOT_NYCKEL = 'noterat-motiveringar';
const MAN_KORT = ['jan', 'feb', 'mars', 'apr', 'maj', 'juni', 'juli', 'aug', 'sep', 'okt', 'nov', 'dec'];
const kortDatum = (d: string) => `${Number(d.slice(8, 10))} ${MAN_KORT[Number(d.slice(5, 7)) - 1] ?? ''}`.trim();
const riktning = (atgard: string) => (/^\s*(sälj|minsk)/i.test(atgard) ? 'salj' : 'kop');
const dagarMellan = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
const SAMMA_SKAL_DAGAR = 31;
function lokalaMotiveringar(): Motivering[] {
  try {
    const alla = JSON.parse(localStorage.getItem(MOT_NYCKEL) ?? '[]') as (Motivering & { sparad: string })[];
    const iBygget = new Set(D.motiveringar.flatMap((m) => (m.inlagg ? [m.affar, m.inlagg] : [m.affar])));
    const grans = Date.now() - 14 * 86400000;
    return alla.filter((m) => (Date.parse(m.sparad) || 0) > grans && !iBygget.has(m.affar) && !(m.inlagg && iBygget.has(m.inlagg)));
  } catch {
    return [];
  }
}
function sparaMotivering(m: Motivering) {
  try {
    const alla = (JSON.parse(localStorage.getItem(MOT_NYCKEL) ?? '[]') as (Motivering & { sparad: string })[]).filter((x) => x.affar !== m.affar);
    alla.push({ ...m, sparad: new Date().toISOString() });
    localStorage.setItem(MOT_NYCKEL, JSON.stringify(alla.slice(-100)));
  } catch {
    /* privat läge: valet finns när sajten byggts om */
  }
}
// Affären som motiveras: ur kön, annars ur formulärets bolag, åtgärd, datum och portfölj.
function motiveringAvser(): { bolagId: string; typ: string | null; datum: string; portfolj: string; affar: string } | null {
  if (typ() !== 'beslut') return null;
  if (affar && avserBeslut) return { bolagId: affar.bolagId, typ: affar.typ || riktning(affar.atgard), datum: affar.datum, portfolj: affar.portfolj, affar: affar.id };
  const b = hittaBolag($<HTMLInputElement>('beslut-bolag').value);
  if (!b) return null;
  const atg = form.querySelector<HTMLInputElement>('#atgardval input:checked')?.value;
  return {
    bolagId: b.id,
    typ: atg ? riktning(atg) : null,
    datum: $<HTMLInputElement>('datum').value || D.idag,
    portfolj: form.querySelector<HTMLInputElement>('#portfoljval input:checked')?.value ?? '',
    affar: '',
  };
}
let tidigare: Motivering[] = [];
let ifylld = '';
function visaTidigare() {
  const k = motiveringAvser();
  const ruta = $('tidigare');
  const sedda = new Set<string>();
  // Samma portfölj först, sedan närmast i tid; samma text bara en gång.
  tidigare = !k
    ? []
    : [...lokalaMotiveringar(), ...D.motiveringar]
        .filter((m) => m.bolagId === k.bolagId && (!k.typ || m.typ === k.typ) && m.affar !== k.affar && m.text.trim() && Math.abs(dagarMellan(m.datum, k.datum)) <= SAMMA_SKAL_DAGAR)
        .sort(
          (a, b) =>
            Number(a.portfolj !== k.portfolj) - Number(b.portfolj !== k.portfolj) ||
            Math.abs(dagarMellan(a.datum, k.datum)) - Math.abs(dagarMellan(b.datum, k.datum)) ||
            a.datum.localeCompare(b.datum),
        )
        .filter((m) => {
          const t = m.text.replace(/\s+/g, ' ').trim();
          if (sedda.has(t)) return false;
          sedda.add(t);
          return true;
        })
        .slice(0, 3);
  const pfNamn = (pf: string) => D.portfoljer.find((p) => p.id === pf)?.namn ?? pf;
  const klipp = (s: string) => {
    const t = s.replace(/\s+/g, ' ').trim();
    return t.length > 260 ? t.slice(0, 250).replace(/\s+\S*$/, '') + ' …' : t;
  };
  ruta.innerHTML = tidigare.length
    ? `<p class="tidigare-rubrik">Samma skäl som tidigare?</p><ul>${tidigare
        .map(
          (m, i) =>
            `<li><p class="tidigare-meta"><strong>${esc(m.atgard || (m.typ === 'salj' ? 'Sälj' : 'Köp'))} ${esc(m.datumText)}</strong>${
              k && m.portfolj !== k.portfolj ? ` · ${esc(pfNamn(m.portfolj))}` : ''
            }${m.overtygelse != null ? ` · övertygelse ${m.overtygelse}` : ''}${m.riskReward != null ? ` · risk/reward ${m.riskReward}` : ''}${
              antalBilder(m.text) ? ` · ${antalBilder(m.text) === 1 ? 'en bild' : `${antalBilder(m.text)} bilder`}` : ''
            }</p><p class="tidigare-text">${esc(klipp(utanBilder(m.text)))}</p><button type="button" class="liten-knapp" data-anvand="${i}"${
              ifylld === utanBilder(m.text).trim() ? ' aria-pressed="true"' : ''
            }>${ifylld === utanBilder(m.text).trim() ? 'Ifylld ✓' : 'Använd motiveringen'}</button></li>`,
        )
        .join('')}</ul><p class="hjalp">Texten fylls i under Motivering, så att du kan lägga till det som är nytt sedan dess. Övertygelse och risk/reward väljer du själv.</p>`
    : '';
  ruta.hidden = !ruta.innerHTML || typ() !== 'beslut';
}
$('tidigare').addEventListener('click', (e) => {
  const knapp = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-anvand]');
  const m = knapp ? tidigare[Number(knapp.dataset.anvand)] : undefined;
  if (!m) return;
  const falt = $<HTMLTextAreaElement>('beslut-text');
  const skrivet = falt.value.trim();
  const text = m.text.trim();
  // Rutan har bara orden; motiveringens bilder flyttas ned till bilderna under rutan (dagboksbilder.ts, vid input).
  const ord = utanBilder(text).trim();
  // Tom ruta, eller bara en motivering jag fyllt i härifrån: ersätt. Annars före det jag redan skrivit – inget försvinner.
  if (!skrivet || skrivet === ifylld) falt.value = `${text}\n\n`;
  else if (!skrivet.includes(ord)) falt.value = `${text}\n\n${skrivet}\n`;
  ifylld = ord;
  falt.dispatchEvent(new Event('input', { bubbles: true }));
  visaTidigare();
  if (falt.scrollHeight > falt.clientHeight) falt.style.height = `${falt.scrollHeight + 4}px`;
  falt.focus({ preventScroll: true });
  falt.setSelectionRange(falt.value.length, falt.value.length);
  falt.scrollIntoView({ block: 'center', behavior: 'smooth' });
});
$<HTMLInputElement>('beslut-bolag').addEventListener('input', visaTidigare);
$<HTMLInputElement>('datum').addEventListener('change', visaTidigare);
form.addEventListener('change', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.name === 'atgard' || t.name === 'typ' || t.name === 'bolag' || (t.name === 'portfolj' && t.closest('#portfoljval'))) visaTidigare();
});

// ---------- Facit och Varför nu ----------
// Facit: när bolag och åtgärd är valda visar formuläret briefens flagga på affärens dag, om bolaget har en tes i
// Tes-banken och min träffbild för den sortens beslut (sidan Skicklighet, per affär, mot index – plus är rätt).
// Ett köp mot 🟡 eller 🔴, eller i ett bolag utan tes (utom en nyinvestering, där fälten nedan är tesen), kräver en
// extra mening när jag skriver beslutet själv; när en affär motiveras i kön är den frivillig.
const FLAGG_TEXT: Record<string, string> = { atgard: '🔴 överväg åtgärd', bevaka: '🟡 bevaka', ingen: '⚪ ingen åtgärd', ljuspunkt: '⚪ ljuspunkt', 'ej-bevakad': 'ej bevakad' };
const FLAGG_GRUPP: Record<string, string> = { atgard: 'atgard', bevaka: 'bevaka', ingen: 'ingen', ljuspunkt: 'ingen', 'ej-bevakad': 'ej-bevakad' };
const KAT_AV_ATGARD: Record<string, string> = { 'Köp, ny post': 'ny', 'Köp, ökar befintligt': 'okning', Minska: 'minskning', 'Sälj, hela posten': 'avslut' };
const KAT_NAMN: Record<string, string> = { ny: 'Nyköp', okning: 'Tillköp', minskning: 'Delförsäljning', avslut: 'Slutlig försäljning' };
const peText = (x: number | null | undefined) =>
  x === null || x === undefined ? '–' : `${x > 0 ? '+' : x < 0 ? '−' : '±'}${Math.abs(Math.round(x * 10) / 10).toLocaleString('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} pe`;
const kortDag = (iso: string) => `${Number(iso.slice(8, 10))} ${['jan', 'feb', 'mars', 'apr', 'maj', 'juni', 'juli', 'aug', 'sep', 'okt', 'nov', 'dec'][Number(iso.slice(5, 7)) - 1] ?? ''}`;
/** Kategorin som på sidan Skicklighet: ur storleken ("5 138 → 3 335") när den finns, annars ur åtgärden. */
function kategoriFor(riktning: string, atgard: string, storlek: string): string {
  const m = storlek.replace(/ /g, ' ').match(/(\d[\d ]*)\s*→\s*(\d[\d ]*)/);
  if (m) {
    if (Number(m[1].replace(/ /g, '')) === 0) return 'ny';
    if (Number(m[2].replace(/ /g, '')) === 0) return 'avslut';
  }
  if (/ny post/i.test(atgard)) return 'ny';
  if (/hela posten/i.test(atgard)) return 'avslut';
  return riktning === 'kop' ? 'okning' : 'minskning';
}
/** Briefens flagga för bolaget i den senaste briefen på eller före dagen; null när ingen brief finns. */
function flaggaVid(bolagId: string, datum: string): { flagga: string; datum: string } | null {
  const b = D.briefFlaggor.find((x) => x.datum <= datum);
  if (!b) return null;
  const f = b.f[bolagId];
  if (f) return { flagga: f, datum: b.datum };
  const agd = (D.bolag.find((x) => x.id === bolagId)?.portfoljer.length ?? 0) > 0;
  return { flagga: agd ? 'ingen' : 'ej-bevakad', datum: b.datum };
}
// Sammanhanget ovanför Varför nu: läget på affärens dag – rapporten, kursen mot index, vikten mot målvikten, egen
// analys, senaste översyn och affärer åt andra hållet i samma portfölj inom tre dagar. Räknat ur repot och visat
// innan jag svarar, utan förval. För en affär i köerna som står i Beslutsloggen kommer det ur sidan Skicklighet.
type Sammanhang = {
  rapportSedan: number | null;
  rapportSedanNamn: string;
  rapportTill: number | null;
  rapportTillNamn: string;
  m1: number | null;
  m3: number | null;
  vikt: number | null;
  malvikt: number | null;
  agd: boolean;
  analysDagar: number | null;
  analys: AnalysInfo | null;
  oversynDagar: number | null;
  byte: { bolag: string; typ: string; datum: string }[];
};
type AffarRef = { bolagId: string; typ: string | null; datum: string; portfolj: string; affar: string };
function sammanhangFor(k: AffarRef): Sammanhang {
  const ak = k.affar ? D.affarKontext[k.affar] : undefined;
  if (ak) return { ...ak, rapportSedanNamn: '', rapportTillNamn: '', vikt: null, malvikt: null, agd: true, analys: null };
  const rapp = D.rapportDagar[k.bolagId] ?? [];
  const forra = [...rapp].reverse().find((r) => r.d <= k.datum) ?? null;
  const nasta = rapp.find((r) => r.d > k.datum) ?? null;
  // Utvecklingen mot index gäller fram till den senaste kursfilen – visas bara när affären är färsk. Vikten är dagens:
  // den visas för ett beslut jag skriver nu om en affär högst en vecka gammal (samma gräns som när den sparas), inte
  // för en affär i kön (där kan den redan vara gjord).
  const farsk = Math.abs(dagarMellan(k.datum, D.kursDag)) <= 7;
  const rad = k.affar ? undefined : D.bedom.find((s) => s.id === k.bolagId && s.portfolj === k.portfolj);
  const x = rad && Math.abs(dagarMellan(k.datum, D.idag)) <= 7 ? rad : undefined;
  const analys = D.analyser.filter((a) => a.bolagId === k.bolagId && a.datum && a.datum <= k.datum).sort((a, b) => b.datum.localeCompare(a.datum))[0] ?? null;
  const ov = [...(D.oversynDagar[k.bolagId] ?? [])].reverse().find((d) => d <= k.datum) ?? null;
  // Affärer åt andra hållet i samma portfölj inom tre dagar: i Beslutsloggen, i kön och det jag just sparat här.
  const byte: Sammanhang['byte'] = [];
  if (k.typ && k.portfolj) {
    const sedda = new Set<string>();
    const kandidater = [
      ...[...lokalaMotiveringar(), ...D.motiveringar].map((m) => ({ id: m.affar, bolagId: m.bolagId, portfolj: m.portfolj, typ: m.typ, datum: m.datum })),
      ...D.utanMotivering.map((a) => ({ id: a.id, bolagId: a.bolagId, portfolj: a.portfolj, typ: a.typ || riktning(a.atgard), datum: a.datum })),
    ];
    for (const m of kandidater) {
      if (m.portfolj !== k.portfolj || m.bolagId === k.bolagId || m.typ === k.typ || sedda.has(m.id) || Math.abs(dagarMellan(m.datum, k.datum)) > 3) continue;
      sedda.add(m.id);
      byte.push({ bolag: bolagNamn(m.bolagId), typ: m.typ, datum: m.datum });
    }
    byte.sort((a, b) => a.datum.localeCompare(b.datum));
  }
  return {
    rapportSedan: forra ? dagarMellan(forra.d, k.datum) : null,
    rapportSedanNamn: forra?.r ?? '',
    rapportTill: nasta ? dagarMellan(k.datum, nasta.d) : null,
    rapportTillNamn: nasta?.r ?? '',
    m1: farsk ? (D.fore1[`${k.bolagId}:${k.portfolj}`] ?? null) : null,
    m3: farsk ? (D.fore3[`${k.bolagId}:${k.portfolj}`] ?? null) : null,
    vikt: x?.viktTal ?? null,
    malvikt: x?.malviktTal ?? null,
    // "Inte i portföljen" bara när portföljen är vald och bolaget saknas i den.
    agd: Boolean(rad) || Boolean(k.affar) || !k.portfolj,
    analysDagar: analys ? dagarMellan(analys.datum, k.datum) : null,
    analys,
    oversynDagar: ov ? dagarMellan(ov, k.datum) : null,
    byte,
  };
}
/** Rapportläget som på sidan Skicklighet: efter (högst sju dagar), inför (högst 14 dagar kvar) eller mellan – det
 *  sista bara när den förra rapporten står i kalendern. */
const rapportLage = (s: Sammanhang) =>
  s.rapportSedan !== null && s.rapportSedan <= 7 ? 'efter' : s.rapportTill !== null && s.rapportTill <= 14 ? 'infor' : s.rapportSedan !== null ? 'mellan' : null;
const dagText = (n: number) => (n === 1 ? '1 dag' : `${n} dagar`);
const talPro = (x: number) => `${x.toLocaleString('sv-SE', { maximumFractionDigits: 1 })} %`;
function sammanhangText(s: Sammanhang): string {
  const delar: string[] = [];
  const namn = (r: string) => (r ? ` (${esc(r)})` : '');
  if (s.rapportSedan !== null && s.rapportSedan <= 30) delar.push(`rapport ${s.rapportSedan === 0 ? 'samma dag' : `${dagText(s.rapportSedan)} före`}${namn(s.rapportSedanNamn)}`);
  if (s.rapportTill !== null && s.rapportTill <= 30) delar.push(`nästa rapport om ${dagText(s.rapportTill)}${namn(s.rapportTillNamn)}`);
  if (!delar.length) delar.push(s.rapportSedan === null && s.rapportTill === null ? 'ingen rapportdag i kalendern' : 'ingen rapport inom 30 dagar');
  if (s.m1 !== null || s.m3 !== null)
    delar.push(`kursen mot index ${[s.m1 !== null ? `${peText(s.m1)} på en månad` : '', s.m3 !== null ? `${peText(s.m3)} på ${s.m1 !== null ? 'tre' : 'tre månader'}` : ''].filter(Boolean).join(', ')}`);
  if (s.vikt !== null) delar.push(`vikt ${talPro(s.vikt)} ${s.malvikt !== null ? `mot målvikten ${talPro(s.malvikt)}` : '(målvikt saknas – ingen bedömning)'}`);
  else if (!s.agd) delar.push('inte i portföljen');
  if (s.analys) delar.push(`<a href="/analyser/${encodeURI(s.analys.id)}/">egen analys</a> ${esc(s.analys.datumText)}${s.analysDagar !== null && s.analysDagar > 60 ? ' – äldre än 60 dagar' : ''}`);
  else if (s.analysDagar !== null) delar.push(`egen analys ${dagText(s.analysDagar)} före`);
  else delar.push('ingen egen analys på sajten');
  if (s.oversynDagar !== null) delar.push(`översyn ${s.oversynDagar === 0 ? 'samma dag' : `${dagText(s.oversynDagar)} före`}`);
  if (s.byte.length) {
    // En rad per bolag och riktning, med dagarna: "sålde Bravida 13 okt och 16 okt".
    const grupper = new Map<string, { typ: string; bolag: string; dagar: string[] }>();
    for (const b of s.byte) {
      const g = grupper.get(`${b.typ}:${b.bolag}`) ?? { typ: b.typ, bolag: b.bolag, dagar: [] };
      if (!g.dagar.includes(b.datum)) g.dagar.push(b.datum);
      grupper.set(`${b.typ}:${b.bolag}`, g);
    }
    const lista = [...grupper.values()];
    delar.push(
      `${s.byte.length > 1 ? 'affärer' : 'en affär'} åt andra hållet: ${lista
        .slice(0, 3)
        .map((g) => `${g.typ === 'salj' ? 'sålde' : 'köpte'} ${esc(g.bolag)} ${g.dagar.map(kortDag).join(' och ')}`)
        .join(', ')}${lista.length > 3 ? ` och ${lista.length - 3} till` : ''}`,
    );
  }
  return `<strong>Läget:</strong> ${delar.join(' · ')}`;
}
/** Affären som frågan gäller: kompletteringen, affären i kön, eller formulärets bolag (också ett nytt). */
function affarForSammanhang(): AffarRef | null {
  if (typ() === 'komplettering') return komp ? { bolagId: komp.bolagId, typ: komp.typ || riktning(komp.atgard), datum: komp.datum, portfolj: komp.portfolj, affar: komp.id } : null;
  if (typ() !== 'beslut') return null;
  const k = motiveringAvser();
  if (k) return k;
  const namn = $<HTMLInputElement>('beslut-bolag').value.trim();
  if (!namn) return null;
  const atg = form.querySelector<HTMLInputElement>('#atgardval input:checked')?.value;
  return { bolagId: bolagId(namn), typ: atg ? riktning(atg) : null, datum: $<HTMLInputElement>('datum').value || D.idag, portfolj: form.querySelector<HTMLInputElement>('#portfoljval input:checked')?.value ?? '', affar: '' };
}
function visaSammanhang() {
  const el = $('varfor-kontext');
  const k = affarForSammanhang();
  el.innerHTML = k ? sammanhangText(sammanhangFor(k)) : '';
  el.hidden = !k;
}

// ---------- Lärdomar från liknande lägen ----------
// Ur lärdomsbanken: lärdomar vars beslut liknar det här – samma bolag, samma skäl till tidpunkten i samma riktning,
// samma sort, korg, värdedrivare eller bransch (src/lib/lardomsmatch.ts räknar). Högst tre; rutan syns bara när någon
// lärdom liknar beslutet. Värdedrivarna i en nyinvestering räknas när de är valda.
const BED_KORT: Record<string, string> = { 'ratt-ratt': 'Rätt av rätt skäl', 'ratt-fel': 'Tur', 'fel-ratt': 'Otur', 'fel-fel': 'Fel av fel skäl' };
function visaLardomar(k: { bolagId: string; typ: string | null; portfolj: string } | null, kat = '', varfor = '') {
  const ruta = $('lardom-ruta');
  const dolj = () => {
    ruta.hidden = true;
    ruta.innerHTML = '';
  };
  if (!k || !D.lardomar.length) return dolj();
  const info = D.lardomBolag[k.bolagId];
  const rad = D.bedom.find((x) => x.id === k.bolagId && x.portfolj === k.portfolj) ?? D.bedom.find((x) => x.id === k.bolagId);
  const nyVd = [...form.querySelectorAll<HTMLInputElement>('input[name="beslut_vardedrivare"]:checked')].map((x) => x.value);
  const traffar = liknande(
    D.lardomar,
    {
      bolagId: k.bolagId,
      typ: k.typ === 'kop' || k.typ === 'salj' ? k.typ : null,
      kategori: kat || null,
      varfor: varfor || null,
      korg: rad?.korg ?? info?.korg ?? null,
      vardedrivare: nyVd.length ? nyVd : (rad?.vardedrivare ?? info?.vardedrivare ?? []),
      sektor: info?.sektor ?? null,
    },
    D.lardomNamn,
  );
  if (!traffar.length) return dolj();
  ruta.innerHTML = `<p class="facit-rubrik">Lärdomar från liknande lägen</p><ul>${traffar
    .map((t) => {
      const l = t.lardom;
      const tagg = l.bedomning ? BED_KORT[l.bedomning] : l.kalla === 'tanke' ? 'Tanke' : l.kalla === 'anteckning' ? 'Anteckning' : 'Claude vid facit';
      return `<li><span class="lardom-tagg">${esc(tagg)}</span> <a href="${esc(l.href)}">${esc(l.bolagNamn || 'Lärdom')}, ${esc(l.datumText)}</a>: <span${l.egen ? ' class="citat"' : ''}>${esc(l.mening)}</span> <span class="meta">– ${esc(t.skal.join(', '))}</span></li>`;
    })
    .join('')}</ul><p class="meta"><a href="/lardomar/">Lärdomsbanken</a> har ${D.lardomar.length} ${D.lardomar.length === 1 ? 'lärdom' : 'lärdomar'}.</p>`;
  ruta.hidden = false;
}

let trotsMot: string[] = [];
function visaFacit() {
  visaSammanhang();
  // Fördelningen vid mätarna följer portföljen – också när skriptet själv valt den (kön, bedömningen).
  visaFordelning();
  const ruta = $('facit-ruta');
  const trotsFalt = $('trots-falt');
  const iKon = Boolean(affar && avserBeslut);
  let k = typ() === 'beslut' ? motiveringAvser() : null;
  // Ett bolag som inte finns på sajten än (en nyinvestering i ett nytt bolag): namnet räcker för träffbilden.
  if (!k && typ() === 'beslut' && !iKon) {
    const namn = $<HTMLInputElement>('beslut-bolag').value.trim();
    const atgNu = form.querySelector<HTMLInputElement>('#atgardval input:checked')?.value;
    if (namn && atgNu)
      k = {
        bolagId: bolagId(namn),
        typ: riktning(atgNu),
        datum: $<HTMLInputElement>('datum').value || D.idag,
        portfolj: form.querySelector<HTMLInputElement>('#portfoljval input:checked')?.value ?? '',
        affar: '',
      };
  }
  const atg = iKon ? affar!.atgard : (form.querySelector<HTMLInputElement>('#atgardval input:checked')?.value ?? '');
  if (!k || !k.typ || !atg) {
    ruta.hidden = true;
    ruta.innerHTML = '';
    trotsFalt.hidden = true;
    trotsMot = [];
    visaLardomar(null);
    return;
  }
  const kop = k.typ === 'kop';
  const ny = nyinvRuta.checked;
  const katPf = iKon ? kategoriFor(k.typ, affar!.atgard, affar!.storlek) : (KAT_AV_ATGARD[atg] ?? kategoriFor(k.typ, atg, ''));
  // En ny post i ett bolag som en annan portfölj äger är ett tillköp (bolaget är en enhet över portföljerna).
  const kat = katPf === 'ny' && annanAgare().length ? 'okning' : katPf;
  const fl = flaggaVid(k.bolagId, k.datum);
  const b = D.bolag.find((x) => x.id === k.bolagId);
  const tes = b?.tes ?? null;
  const fore = iKon ? (D.affarKontext[affar!.id]?.m3 ?? null) : (D.fore3[`${k.bolagId}:${k.portfolj}`] ?? null);
  const varfor = form.querySelector<HTMLInputElement>('input[name="varfor"]:checked')?.value ?? '';
  const ordet = kop ? 'Köp' : 'Försäljning';
  const rader: string[] = [];
  // Efter en månad när minst fem affärer nått dit, annars hittills (då räknas de nyaste affärerna med); efter tre
  // månader när minst fem nått dit.
  const rad = (nyckel: string, namn: string) => {
    const r = D.facit[nyckel];
    if (!r) return;
    const enManad = r.n1 >= 5 || r.nNu <= r.n1;
    const n = enManad ? r.n1 : r.nNu;
    const ratt = enManad ? r.ratt1 : r.rattNu;
    const snitt = enManad ? r.snitt1 : r.snittNu;
    if (!n) return;
    const traff = n < 10 ? `${ratt} av ${n} rätt` : `${Math.round((ratt / n) * 100)} % rätt`;
    // Markören (▼ eller ▲) visar riktningen när gruppen har minst fem affärer; under det är det brus.
    const klass = n >= 5 && snitt !== null ? (snitt < 0 && ratt / n < 0.5 ? ' class="facit-minus"' : snitt > 0 && ratt / n >= 0.5 ? ' class="facit-plus"' : '') : '';
    rader.push(
      `<li${klass}>${namn}: ${traff} och ${peText(snitt)} mot index ${enManad ? 'efter en månad' : 'hittills'} (n ${n})${
        r.n3 >= 5 ? `; efter tre månader ${peText(r.snitt3)}, ${r.ratt3} av ${r.n3} rätt` : ''
      }.</li>`,
    );
  };
  rad(`kat:${kat}`, KAT_NAMN[kat] ?? ordet);
  if (fore !== null)
    rad(
      `fore:${k.typ}:${fore < 0 ? 'svag' : 'stark'}`,
      kop
        ? `Köp efter att aktien gått ${fore < 0 ? 'sämre' : 'bättre'} än index i tre månader (nu ${peText(fore)})`
        : `Försäljning av en aktie som gått ${fore < 0 ? 'sämre' : 'bättre'} än index i tre månader – en ${fore < 0 ? 'förlorare' : 'vinnare'} (nu ${peText(fore)})`,
    );
  if (fl && !(ny && fl.flagga === 'ej-bevakad')) rad(`flagga:${k.typ}:${FLAGG_GRUPP[fl.flagga]}`, `${ordet} vid ${FLAGG_TEXT[fl.flagga]}`);
  if (!ny) rad(`tes:${k.typ}:${tes ? 'med' : 'utan'}`, `${ordet} i bolag ${tes ? 'med' : 'utan'} tes i Tes-banken`);
  if (varfor) rad(`varfor:${k.typ}:${varfor}`, `${ordet} där svaret var ${D.varforNamn[varfor] ?? varfor}`);
  // Information eller inte – Varför nu i två grupper – så länge svarets egen grupp är liten.
  const info = varfor ? (D.varforInfo[varfor] ?? '') : '';
  if (info && (D.facit[`varfor:${k.typ}:${varfor}`]?.nNu ?? 0) < 10)
    rad(`info:${k.typ}:${info}`, `${ordet} ${info === 'ja' ? 'på ny information – Bolaget eller Analysen' : 'utan ny information – Priset, Portföljen eller Byte'}`);
  // Rapportläget på affärens dag, som på sidan Skicklighet (rapportkalendern börjar 8 oktober 2026).
  const lage = rapportLage(sammanhangFor(k));
  if (lage) rad(`rapport:${k.typ}:${lage}`, `${ordet} ${lage === 'efter' ? 'inom en vecka efter en rapport' : lage === 'infor' ? 'inom två veckor före en rapport' : 'mellan rapporterna'}`);
  const flaggRad = fl
    ? `Briefen ${kortDag(fl.datum)}: <strong${fl.flagga === 'bevaka' || fl.flagga === 'atgard' ? ' class="facit-varning"' : ''}>${FLAGG_TEXT[fl.flagga]}</strong>`
    : 'Ingen brief före affärens dag';
  const tesRad = tes ? `<a href="/tesbank/${encodeURIComponent(tes)}/">tes i Tes-banken</a>` : ny ? 'ingen tes ännu – fälten under är tesen' : '<span class="facit-varning">ingen tes i Tes-banken</span>';
  const oppen = ruta.querySelector('.info-knapp')?.getAttribute('aria-expanded') === 'true';
  ruta.innerHTML = `<p class="facit-rubrik">Ditt facit för den här sortens beslut <button type="button" class="info-knapp" aria-expanded="${oppen}" aria-controls="facit-info" aria-label="Om facit">i</button></p><p class="facit-fot info-text${oppen ? ' visas' : ''}" id="facit-info">Per affär ur Beslutsloggen, mot portföljens index – plus är rätt: köp över index, försäljning under. Efter en månad när minst fem affärer nått dit, annars hittills; ▼ och ▲ först vid fem affärer. Under tio affärer är det mest brus. <a href="/skicklighet/">Skicklighet</a></p><p>${flaggRad} · ${tesRad}</p>${rader.length ? `<ul>${rader.join('')}</ul>` : '<p class="meta">Inga affärer av det här slaget i Beslutsloggen ännu.</p>'}`;
  ruta.hidden = false;
  visaLardomar(k, kat, varfor);
  // Den extra meningen: köp mot briefens 🟡 eller 🔴, eller i ett bolag utan tes (inte vid en nyinvestering).
  trotsMot = [];
  if (kop && fl && (fl.flagga === 'bevaka' || fl.flagga === 'atgard')) trotsMot.push(fl.flagga);
  if (kop && !tes && !ny) trotsMot.push('utan-tes');
  // Meningen är frivillig sedan 9 november 2026 – obligatoriskt är bara motiveringen, övertygelsen och risk/reward.
  // Fältet stängs inte av när det är dolt, så att utkastet behåller meningen; den skickas bara när den hör till köpet.
  trotsFalt.hidden = !trotsMot.length;
  const mot = trotsMot.filter((x) => x !== 'utan-tes').map((x) => FLAGG_TEXT[x]);
  const fraga = mot.length && trotsMot.includes('utan-tes') ? `Varför köper du trots ${mot[0]} och utan tes?` : mot.length ? `Varför köper du trots ${mot[0]}?` : 'Varför köper du utan tes i Tes-banken?';
  $('trots-etikett').innerHTML = `${esc(fraga)} <span class="meta">frivillig</span>`;
  $('trots-hjalp').textContent =
    mot.length && trotsMot.includes('utan-tes')
      ? 'En mening: vad du ser som briefen och Tes-banken inte fångar.'
      : mot.length
        ? 'En mening: vad du ser som briefen inte fångar – eller varför det briefen väntar på inte spelar roll.'
        : 'En mening: vad tesen är, tills den står i Tes-banken.';
}

// Varför nu: förval när analyslistan har domen Investera för en nyinvestering, och en ledtråd när svaret och
// mätarna inte hänger ihop – Bolaget bör flytta övertygelsen, Priset risk/reward, Portföljen och Byte ingen av dem.
// Jämförelsen görs mot min senaste bedömning (Portföljkonstruktion), bara när jag skriver beslutet själv.
let varforForvalt = false;
function visaVarfor() {
  const led = $('varfor-ledtrad');
  led.hidden = true;
  led.textContent = '';
  if (typ() !== 'beslut' || (affar && avserBeslut)) return;
  const b = hittaBolag($<HTMLInputElement>('beslut-bolag').value);
  if (!b) return;
  const atg = form.querySelector<HTMLInputElement>('#atgardval input:checked')?.value ?? '';
  const vald = () => form.querySelector<HTMLInputElement>('input[name="varfor"]:checked')?.value ?? '';
  if (!vald() && !varforForvalt && atg === 'Köp, ny post' && D.listan.find((x) => x.id === b.id)?.dom === 'investera') {
    satt('varfor', 'analysen');
    varforForvalt = true;
    visaFacit();
  }
  const v = vald();
  if (!v) return;
  if (varforForvalt && v === 'analysen' && atg === 'Köp, ny post') {
    led.textContent = 'Förvalt: analyslistan har domen Gå vidare och analysen för bolaget. Byt om något annat avgjorde tidpunkten.';
    led.hidden = false;
    return;
  }
  if (nyinvRuta.checked) return;
  const pf = form.querySelector<HTMLInputElement>('#portfoljval input:checked')?.value ?? '';
  const x = D.bedom.find((s) => s.id === b.id && s.portfolj === pf);
  if (!x) return;
  const ov = Number(form.querySelector<HTMLInputElement>('input[name="overtygelse"]:checked')?.value) || null;
  const rr = Number(form.querySelector<HTMLInputElement>('input[name="risk_reward"]:checked')?.value) || null;
  const ovAndrad = ov !== null && x.overtygelse !== null && ov !== x.overtygelse;
  const rrAndrad = rr !== null && x.riskReward !== null && rr !== x.riskReward;
  let text = '';
  if (v === 'bolaget' && ov !== null && x.overtygelse !== null && !ovAndrad)
    text = `Du valde Bolaget, men övertygelsen är densamma som senast (${x.overtygelse}, ${x.overtygelseKalla}). Ny information om bolaget brukar flytta den – var det priset som avgjorde?`;
  else if (v === 'priset' && rr !== null && x.riskReward !== null && !rrAndrad)
    text = `Du valde Priset, men risk/reward är densamma som senast (${x.riskReward}, ${x.riskRewardKalla}). Har kursen flyttat uppsidan mot nedsidan bör den ha ändrats.`;
  else if ((v === 'portfoljen' || v === 'byte') && (ovAndrad || rrAndrad))
    text = `Du valde ${D.varforNamn[v]}, men ${ovAndrad ? `övertygelsen var ${x.overtygelse} senast` : `risk/reward var ${x.riskReward} senast`}. Ändras mätarna är det bolaget eller priset som rört sig – stämmer svaret, eller ska mätarna stå kvar?`;
  if (text) {
    led.textContent = text;
    led.hidden = false;
  }
}
form.addEventListener('change', (e) => {
  const t = e.target as HTMLInputElement;
  if (['nyinvestering', 'atgard', 'bolag', 'portfolj', 'datum', 'varfor', 'overtygelse', 'risk_reward', 'beslut_vardedrivare'].includes(t.name)) {
    visaFacit();
    visaVarfor();
  }
  if (t.name === 'portfolj' || t.name === 'typ') visaFordelning();
});

// Fördelningen av övertygelse och risk/reward bland innehaven i portföljen i dag (senaste bedömningen, som i
// Portföljkonstruktion) – i hjälptexten vid mätarna, så att skalan används med spridning. Portföljen är affärens,
// bedömningens eller kompletteringens; är ingen vald visas båda.
function visaFordelning() {
  const t = typ();
  const pf =
    t === 'komplettering'
      ? (komp?.portfolj ?? '')
      : t === 'bedomning'
        ? (form.querySelector<HTMLInputElement>('#bed-portfoljval input:checked')?.value ?? '')
        : affar && avserBeslut
          ? affar.portfolj
          : (form.querySelector<HTMLInputElement>('#portfoljval input:checked')?.value ?? '');
  const pfs = (pf ? [pf] : D.portfoljer.map((p) => p.id)).filter((id) => D.bedom.some((b) => b.portfolj === id));
  for (const el of form.querySelectorAll<HTMLElement>('.fordelning[data-matare]')) {
    const falt = el.dataset.matare as 'overtygelse' | 'riskReward';
    el.textContent = pfs
      .map((id) => {
        const rader = D.bedom.filter((b) => b.portfolj === id);
        const antal = (v: number) => rader.filter((b) => b[falt] === v).length;
        const utan = rader.filter((b) => b[falt] == null).length;
        return `${pfNamnAv(id)} i dag: ${[5, 4, 3, 2, 1].map((v) => `${antal(v)} på ${v}`).join(', ')}${utan ? ` – ${utan} utan bedömning` : ''}.`;
      })
      .join(' ');
  }
}
$<HTMLInputElement>('beslut-bolag').addEventListener('input', () => {
  if (hittaBolag($<HTMLInputElement>('beslut-bolag').value)) {
    visaFacit();
    visaVarfor();
  }
});

// ---------- Målkursen ----------
// En affär kan ha en målkurs (riktkurs) – frivilligt sedan 30 oktober 2026, och inte alls när hela posten säljs.
// Fältet förifylls med den som gällde dagen för affären – den senaste i en översyn, ett beslut eller en komplettering
// den dagen eller före – och går att ändra eller tömma. Det jag just sparat finns kvar i webbläsaren
// (noterat-malkurser) tills sajten byggts om, så att nästa affär i kön förifylls med den direkt – också en målkurs
// satt direkt med rutan Sätt målkurs (MalkursKnapp.astro), som lägger sin där. Når kursen målkursen påminner sajten
// om en översyn.
type Mal = (typeof D.malkurser)[number];
const MAL_NYCKEL = 'noterat-malkurser';
const helaPosten = (atgard: string, storlek: string) => /hela posten/i.test(atgard) || /→\s*0\b(?![,.]\d)/.test(storlek);
const talText = (x: number) => x.toLocaleString('sv-SE', { maximumFractionDigits: 2 });
const talUr = (s: string) => Number(s.replace(/\s/g, '').replace(',', '.'));
const procentText = (x: number) => {
  const p = Math.round(x * 1000) / 10;
  return `${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(p).toLocaleString('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}\u00a0%`;
};
const MAL_KALLA: Record<string, string> = { oversyn: 'översynen', beslut: 'affären', komplettering: 'kompletteringen', bedomning: 'bedömningen', dcf: 'DCF:n', malkurs: 'satt direkt', logg: 'affären' };
function lokalaMalkurser(): Mal[] {
  try {
    const alla = JSON.parse(localStorage.getItem(MAL_NYCKEL) ?? '[]') as Mal[];
    const iBygget = new Set(D.malkurser.map((m) => m.inlagg));
    const grans = new Date(Date.now() - 14 * 86400000).toISOString();
    return alla.filter((m) => m.skriven > grans && !(m.inlagg && iBygget.has(m.inlagg)));
  } catch {
    return [];
  }
}
function sparaMalkurs(m: Mal) {
  try {
    const alla = JSON.parse(localStorage.getItem(MAL_NYCKEL) ?? '[]') as Mal[];
    alla.push(m);
    localStorage.setItem(MAL_NYCKEL, JSON.stringify(alla.slice(-100)));
  } catch {
    /* privat läge: förifyllningen kommer när sajten byggts om */
  }
}
const allaMalkurser = (bolagId: string) =>
  [...lokalaMalkurser(), ...D.malkurser].filter((m) => m.bolagId === bolagId).sort((a, b) => b.datum.localeCompare(a.datum) || b.skriven.localeCompare(a.skriven));
// Affären målkursen gäller: ur kön, annars ur formulärets bolag, åtgärd och datum.
function malkursAvser(): { bolagId: string; datum: string; hela: boolean } | null {
  const t = typ();
  if (t === 'komplettering' && komp) return { bolagId: komp.bolagId, datum: komp.datum, hela: false };
  if (t !== 'beslut') return null;
  if (affar && avserBeslut) return { bolagId: affar.bolagId, datum: affar.datum, hela: helaPosten(affar.atgard, affar.storlek) };
  const atg = form.querySelector<HTMLInputElement>('#atgardval input:checked')?.value ?? '';
  return { bolagId: hittaBolag($<HTMLInputElement>('beslut-bolag').value)?.id ?? '', datum: $<HTMLInputElement>('datum').value || D.idag, hela: atg === 'Sälj, hela posten' };
}
// Uppsidan från senaste kursen (negativ = nedsida); pund och pence räknas om, andra valutor jämförs inte.
function uppsidaMot(bolagId: string, kurs: number, valuta: string): number | null {
  const k = D.senast[bolagId];
  if (!k || !(kurs > 0)) return null;
  let m = kurs;
  if (valuta !== k.valuta) {
    if (valuta === 'GBX' && k.valuta === 'GBP') m = kurs / 100;
    else if (valuta === 'GBP' && k.valuta === 'GBX') m = kurs * 100;
    else return null;
  }
  return m / k.kurs - 1;
}
const malInp = $<HTMLInputElement>('beslut-malkurs');
const malValuta = $<HTMLInputElement>('beslut-valuta');
let malAuto = true;
let malFyllt = '';
let malForifylld: Mal | null = null;
function visaMalkurs() {
  const k = malkursAvser();
  if (!k) return;
  // En komplettering där affären redan har en målkurs: fältet är dolt och ska inte skickas med.
  if (typ() === 'komplettering' && komp && !komp.frivilliga.includes('malkurs')) return;
  const alla = k.bolagId ? allaMalkurser(k.bolagId) : [];
  const fore = alla.find((m) => m.datum <= k.datum) ?? null;
  const nyckel = `${k.bolagId}|${k.datum}|${k.hela}`;
  // Förifyll en gång per affär, och bara så länge jag inte skrivit en egen.
  if (malFyllt !== nyckel && (malAuto || !malInp.value)) {
    malFyllt = nyckel;
    malForifylld = fore && !k.hela ? fore : null;
    malInp.value = malForifylld ? talText(malForifylld.kurs) : '';
    if (malForifylld) malValuta.value = malForifylld.valuta;
    malAuto = true;
  }
  if (!malValuta.value && D.senast[k.bolagId]) malValuta.value = D.senast[k.bolagId].valuta;
  visaMalkursHjalp(k, alla, fore);
}
function visaMalkursHjalp(k = malkursAvser(), alla = k?.bolagId ? allaMalkurser(k.bolagId) : [], fore = k ? (alla.find((m) => m.datum <= k.datum) ?? null) : null) {
  const hjalp = $('malkurs-hjalp');
  if (!k) return;
  const kurs = talUr(malInp.value);
  const valuta = malValuta.value.trim().toUpperCase();
  const delar: string[] = [];
  if (k.hela) delar.push('Säljer du hela posten behövs ingen målkurs – skriv i stället vad som gör bolaget aktuellt igen (Sålt).');
  else if (fore && malInp.value && kurs === fore.kurs && valuta === fore.valuta)
    delar.push(`Målkursen sedan ${esc(fore.datumText)} (${MAL_KALLA[fore.typ] ?? fore.typ}) – ändra den om den inte gäller längre.`);
  else if (fore) delar.push(`Ändrad från ${esc(talText(fore.kurs))} ${esc(fore.valuta)} (${esc(fore.datumText)}).`);
  else {
    const senare = alla[0];
    delar.push(
      senare
        ? `Ingen målkurs före affären – den nuvarande är ${esc(talText(senare.kurs))} ${esc(senare.valuta)} (${esc(senare.datumText)}). <button type="button" data-malkurs="${senare.kurs}" data-valuta="${esc(senare.valuta)}">Använd ${esc(talText(senare.kurs))} ${esc(senare.valuta)}</button>`
        : 'Ingen målkurs sedan tidigare – fyll i en om du vill; den är frivillig.',
    );
  }
  const u = Number.isFinite(kurs) && kurs > 0 && valuta ? uppsidaMot(k.bolagId, kurs, valuta) : null;
  if (u !== null) {
    const sk = D.senast[k.bolagId];
    delar.push(`<strong class="${u < 0 ? 'nedsida' : 'uppsida'}">${esc(procentText(u))} ${u < 0 ? 'nedsida' : 'uppsida'}</strong> från senaste kursen ${esc(sk.text)} (${esc(sk.dag)}).`);
  }
  hjalp.innerHTML = delar.join(' ');
}
malInp.addEventListener('input', () => {
  malAuto = false;
  visaMalkursHjalp();
});
malValuta.addEventListener('input', () => {
  malValuta.value = malValuta.value.toUpperCase();
  malAuto = false;
  visaMalkursHjalp();
});
$('malkurs-hjalp').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-malkurs]');
  if (!b) return;
  malInp.value = talText(Number(b.dataset.malkurs));
  malValuta.value = b.dataset.valuta ?? malValuta.value;
  malAuto = false;
  malInp.dispatchEvent(new Event('input', { bubbles: true }));
  malInp.focus();
});
$<HTMLInputElement>('beslut-bolag').addEventListener('input', visaMalkurs);
$<HTMLInputElement>('datum').addEventListener('change', visaMalkurs);
form.addEventListener('change', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.name === 'atgard' || t.name === 'typ' || t.name === 'bolag') visaMalkurs();
});
// Analyserna att hänvisa till följer bolaget, och fondens förbehåll följer portföljen.
$<HTMLInputElement>('beslut-bolag').addEventListener('input', () => analyser.visa());
form.addEventListener('change', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.name === 'typ' || t.name === 'bolag' || t.name === 'portfolj') analyser.visa();
});

// ---------- Snabbläget och kön ----------
// Från en påminnelse (översyn av ett innehav, motivering till en affär) vet sajten redan bolaget, dagen
// och varför: då visas bara det jag måste skriva. ?ko=1 betar av hela listan, ett bolag i taget.
// Kvittenserna (noterat-klart) döljer det jag sparat tills sajten byggts om.
const lasKlart = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem('noterat-klart') ?? '{}');
  } catch {
    return {};
  }
};
/** tid: när inlägget sparades – commitens tid ur Workerns svar (skriven). Med webbläsarens klocka låg kvittensen alltid
 *  efter commiten, och bygget med inlägget dolde det som fortfarande skulle synas. */
const kvittera = (nyckel: string, tid?: string) => {
  try {
    const k = lasKlart();
    k[nyckel] = tid && Number.isFinite(Date.parse(tid)) ? new Date(Date.parse(tid)).toISOString() : new Date().toISOString();
    // Högst 200 kvittenser; de äldsta faller bort.
    const poster = Object.entries(k).sort((a, b) => b[1].localeCompare(a[1])).slice(0, 200);
    localStorage.setItem('noterat-klart', JSON.stringify(Object.fromEntries(poster)));
  } catch {
    /* privat läge */
  }
};
const byggd = Date.parse(document.body.dataset.byggd ?? '') || 0;
const arKlar = (nyckel: string) => (Date.parse(lasKlart()[nyckel] ?? '') || 0) > byggd;
const iKo = q.get('ko') === '1';
const oversynBolagVal = qTyp === 'oversyn' ? hittaBolag(oversynBolag.value) : undefined;
const snabbOversyn = Boolean(oversynBolagVal && D.oversyn[oversynBolagVal.id]);
const snabbMotivering = Boolean(affar);
const snabbKomplettera = Boolean(komp);
const snabbBedomning = qTyp === 'bedomning' && Boolean(bedValt);
// Stora utfall: ett beslut ur kön (?typ=uppfoljning&utfall=<id>:<horisont>).
const utfallValt = qTyp === 'uppfoljning' && q.get('utfall') ? D.utfall.find((u) => u.nyckel === q.get('utfall')) : undefined;
const snabbUtfall = Boolean(utfallValt);
const iKompletteraKo = snabbKomplettera || (iKo && kompId !== null);
type KoPost = { nyckel: string; namn: string; href: string };
// Bedömningskön: innehaven i portföljordning, störst först – de som saknar bedömning, eller alla.
const bedAlla = q.get('alla') === '1';
const bedKopf = q.get('kopf') ?? '';
const bedKo: KoPost[] = D.bedom
  .filter((x) => (!bedKopf || x.portfolj === bedKopf) && (bedAlla || x.saknar))
  .map((x) => ({
    nyckel: `bedomning:${x.id}:${x.portfolj}`,
    namn: `${x.namn} (${pfNamnAv(x.portfolj)})`,
    href: `${location.pathname}?typ=bedomning&bolag=${encodeURIComponent(x.id)}&portfolj=${encodeURIComponent(x.portfolj)}&ko=1${bedAlla ? '&alla=1' : ''}${bedKopf ? `&kopf=${encodeURIComponent(bedKopf)}` : ''}`,
  }));
const koLista: KoPost[] = qTyp === 'bedomning'
  ? bedKo
  : iKompletteraKo
  ? D.komplettera.map((a) => ({
      nyckel: `komplettera:${a.id}`,
      namn: `${a.bolag} ${a.atgard.toLowerCase()} ${a.datumText}`,
      href: `${location.pathname}?komplettera=${encodeURIComponent(a.id)}&ko=1`,
    }))
  : snabbOversyn || (iKo && qTyp === 'oversyn')
  ? D.ko.map((x) => ({
      nyckel: `oversyn:${x.id}`,
      namn: x.namn,
      href: `${location.pathname}?typ=oversyn&bolag=${encodeURIComponent(x.id)}&anledning=${x.anledning}${x.signal ? `&signal=${encodeURIComponent(x.signal)}` : ''}&ko=1`,
    }))
  : snabbMotivering || (iKo && q.get('beslut') !== null)
    ? D.utanMotivering.map((a) => ({ nyckel: `motivering:${a.id}`, namn: `${a.bolag} ${a.atgard.toLowerCase()} ${a.datumText}`, href: `${location.pathname}?beslut=${encodeURIComponent(a.id)}&ko=1` }))
    : snabbUtfall || (iKo && qTyp === 'uppfoljning')
      ? D.utfall.map((x) => ({ nyckel: `utfall:${x.nyckel}`, namn: `${x.bolag} efter ${x.horisontNamn}`, href: `${location.pathname}?typ=uppfoljning&utfall=${encodeURIComponent(x.nyckel)}&ko=1` }))
      : [];
const kvarIKo = koLista.filter((x) => !arKlar(x.nyckel));
const egenNyckel = snabbKomplettera
  ? `komplettera:${komp!.id}`
  : snabbOversyn
    ? `oversyn:${oversynBolagVal!.id}`
    : snabbMotivering
      ? `motivering:${affar!.id}`
      : snabbBedomning
        ? `bedomning:${bedValt!.id}:${bedValt!.portfolj}`
        : snabbUtfall
          ? `utfall:${utfallValt!.nyckel}`
          : '';
const plats = kvarIKo.findIndex((x) => x.nyckel === egenNyckel);
const nastaIKo = (): KoPost | undefined => kvarIKo.find((x, i) => x.nyckel !== egenNyckel && i > plats) ?? kvarIKo.find((x) => x.nyckel !== egenNyckel);
if (iKo && !egenNyckel && kvarIKo.length) {
  // Kön öppnad utan bolag: börja med det första som återstår.
  location.replace(kvarIKo[0].href);
}
if (snabbOversyn || snabbMotivering || snabbKomplettera || snabbBedomning || snabbUtfall) {
  form.classList.add('snabb');
  const huvud = $('snabb-huvud');
  huvud.hidden = false;
  // Bolaget är rubriken i kön, med portföljen bredvid; raden under säger vad som ska göras.
  const visaBolag = (namn: string, pf?: string) => {
    $('snabb-bolag').innerHTML = `${esc(namn)}${pf ? ` <span class="snabb-pf">${esc(pfNamnAv(pf))}</span>` : ''}`;
  };
  if (snabbBedomning) {
    const x = bedValt!;
    visaBolag(x.namn, x.portfolj);
    $('snabb-text').innerHTML = `Bedöm${x.vikt ? ` · vikt ${esc(x.vikt)}` : ''}${x.saknar ? ' · saknar övertygelse eller risk/reward' : ''}`;
  } else if (snabbKomplettera) {
    // Övertygelse och risk/reward visas alltid; av resten bara det som saknas – det som finns står i referensrutan.
    form.classList.add('komplettera');
    for (const el of form.querySelectorAll<HTMLElement>('[data-uppgift]'))
      if (
        !ALLTID.includes(el.dataset.uppgift!) &&
        !komp!.saknas.includes(el.dataset.uppgift!) &&
        !komp!.frivilliga.includes(el.dataset.uppgift!) &&
        !(el.dataset.uppgift === 'malkurs' && typ() === 'beslut' && !helaPosten(komp!.atgard, komp!.storlek)) &&
        // Varför nu krävs i varje beslut – också när motiveringen skrivs ur kön.
        !(el.dataset.uppgift === 'varfor' && typ() === 'beslut')
      )
        el.classList.add('snabb-dold');
    // En nyinvestering: texterna och värdedrivarna som när rutan Nyinvestering är ikryssad.
    if (komp!.ny && typ() === 'komplettering') {
      kompNy = true;
      visaNyinvestering();
    }
    if (typ() === 'komplettering' && komp!.overtygelse != null) {
      // Loggens övertygelse är affärsdagens och står kvar – det jag väljer här är min övertygelse nu.
      const rad = $('overtygelse-loggen');
      rad.textContent = `I Beslutsloggen står ${komp!.overtygelse} från affärens dag – den står kvar. Här väljer du den du har nu.`;
      rad.hidden = false;
    }
    visaBolag(komp!.bolag, komp!.portfolj);
    $('snabb-text').innerHTML = `Komplettera · ${esc(komp!.atgard.toLowerCase())} ${esc(komp!.datumText)}${komp!.ny ? ' · nyinvestering – fyll gärna i allt' : ''}`;
    for (const d of form.querySelectorAll<HTMLDetailsElement>('.frivilligt details.mer:not(.snabb-dold)')) d.open = true;
  } else if (snabbUtfall) {
    const x = utfallValt!;
    visaBolag(x.bolag, x.portfolj);
    $('snabb-text').innerHTML = `Följ upp · ${esc(x.atgard.toLowerCase())} ${esc(x.datumText)} · efter ${esc(x.horisontNamn)}: <strong>${esc(peUt(x.utfall))}</strong> mot index – ${x.ratt ? 'mycket rätt' : 'mycket fel'}`;
    avserSel.closest('.falt')?.classList.add('snabb-dold');
  } else if (snabbOversyn) {
    const o = D.oversyn[oversynBolagVal!.id];
    const anl = q.get('anledning');
    const pam = o.paminnelser.find((p) => p.typ === anl) ?? o.paminnelser[0];
    visaBolag(oversynBolagVal!.namn);
    $('snabb-text').innerHTML = `Översyn${pam ? ` · ${esc(pam.marke.toLowerCase())}: ${esc(pam.rubrik)}` : ''}`;
    if (anl) $('anledningval').classList.add('snabb-dold');
    const det = $<HTMLDetailsElement>('malkurs-detalj');
    det.open = false;
    $('malkurs-summering').textContent = o.malkurs ? `Målkurs ${o.malkurs} – ändra` : 'Sätt en målkurs';
  } else {
    visaBolag(affar!.bolag, affar!.portfolj);
    $('snabb-text').innerHTML = `Motivera · ${esc(affar!.atgard.toLowerCase())} ${esc(affar!.datumText)}${affar!.kalla === 'transaktion' ? ' · ur transaktionslistan' : ''}`;
  }
  if (iKo && kvarIKo.length) {
    const nasta = nastaIKo();
    const n = plats >= 0 ? plats + 1 : 0;
    $('ko-rad').hidden = false;
    $('ko-rad').innerHTML = `<span class="ko-tal">${n > 0 ? `${n} av ${kvarIKo.length}` : `${kvarIKo.length} kvar`}</span> <span>${snabbKomplettera ? 'att komplettera' : snabbOversyn ? 'att se över' : snabbBedomning ? 'att bedöma' : snabbUtfall ? 'stora utfall att följa upp' : 'att motivera'}</span>${
      nasta ? `<a href="${esc(nasta.href)}" id="hoppa" class="hoppa">Hoppa över →</a>` : ''
    }`;
  }
  $('visa-allt').addEventListener('click', (e) => {
    e.preventDefault();
    form.classList.remove('snabb');
    for (const el of form.querySelectorAll('.snabb-dold')) el.classList.remove('snabb-dold');
    $<HTMLDetailsElement>('malkurs-detalj').open = true;
    huvud.hidden = true;
  });
  window.setTimeout(() => {
    if (snabbKomplettera && typ() === 'komplettering') {
      form.querySelector<HTMLElement>('[data-uppgift]:not(.snabb-dold) input')?.focus({ preventScroll: true });
      return;
    }
    if (snabbBedomning) {
      $('overtygelseval').scrollIntoView({ block: 'start', behavior: 'smooth' });
      return;
    }
    if (snabbUtfall) return;
    $<HTMLTextAreaElement>(snabbOversyn ? 'oversyn-text' : 'beslut-text').focus({ preventScroll: true });
  }, 50);
}
if (qTyp === 'bedomning') visaBedomning();

if (!kontext && !qTyp) {
  try {
    const senaste = localStorage.getItem('noterat-dagbok-senaste-typ');
    if (senaste && senaste !== 'tillagg') satt('typ', senaste);
  } catch {
    /* ingen tidigare typ */
  }
}

// ---------- Utkast i webbläsaren ----------
const nyckel = () => `noterat-dagbok-utkast:${kontext || typ()}`;
function lasFalt(): Record<string, unknown> {
  // text = orden i rutan och bilderna under den, sist som ![…](/bilder/dagbok/…) (händelsen formdata, dagboksbilder.ts).
  const f = new FormData(form);
  const varden: Record<string, unknown> = { typ: typ() };
  for (const k of ['text', 'storlek', 'kurs', 'forvantan', 'forvantan_datum', 'fel_om', 'da', 'premortem', 'nyinvestering', 'risk_reward', 'varfor', 'trots', 'tema', 'ny_troskel', 'datum', 'portfolj', 'atgard', 'overtygelse', 'punkt', 'val', 'avser', 'bedomning', 'bolag', 'anledning', 'tesen', 'malkurs', 'valuta', 'steg', 'prioritet', 'tes', 'fraga', 'lutning', 'dom', 'vaknar', 'kalla_ide', 'vecka', 'mal_text', 'gora_text', 'vaknar_kurs', 'riktning', 'slapp', 'saljanalys', 'korg', 'lardom', 'vardetillvaxt']) {
    const v = f.get(k);
    if (typeof v === 'string' && v.trim()) varden[k] = v.trim();
  }
  varden.beslut_vardedrivare = f.getAll('beslut_vardedrivare');
  varden.markning = f.getAll('markning');
  varden.vardedrivare = f.getAll('vardedrivare');
  varden.faktorer = f.getAll('faktorer');
  return varden;
}
let timer: number | undefined;
function sparaUtkast() {
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    try {
      localStorage.setItem(nyckel(), JSON.stringify({ ...lasFalt(), valdaBolag, effekt }));
    } catch {
      /* privat läge: inget utkast */
    }
  }, 300);
}
function lasUtkast() {
  let u: Record<string, unknown> | null = null;
  try {
    u = JSON.parse(localStorage.getItem(nyckel()) ?? 'null');
  } catch {
    u = null;
  }
  if (!u) return;
  for (const [k, v] of Object.entries(u)) {
    if (k === 'typ' || k === 'valdaBolag' || k === 'effekt') continue;
    if (Array.isArray(v)) for (const x of v) satt(k, String(x));
    const falt = form.querySelectorAll<HTMLInputElement>(`[name="${k}"]`);
    for (const el of falt) {
      if (el.type === 'radio' || el.type === 'checkbox') {
        if (!Array.isArray(v)) el.checked = el.value === String(v);
      } else if (!el.disabled || el.closest('[data-for]')?.getAttribute('data-for')?.includes(typ())) {
        if (!(el as HTMLInputElement).value || k !== 'datum') (el as HTMLInputElement).value = String(v);
      }
    }
  }
  if (Array.isArray(u.valdaBolag)) valdaBolag = u.valdaBolag as string[];
  if (u.effekt && typeof u.effekt === 'object') Object.assign(effekt, u.effekt);
  visaNyinvestering();
  bilder.uppdatera();
  analyser.uppdatera();
  statusEl.textContent = 'Utkastet är återställt.';
}
form.addEventListener('input', sparaUtkast);
form.addEventListener('change', sparaUtkast);
$('rensa').addEventListener('click', () => {
  try {
    localStorage.removeItem(nyckel());
  } catch {
    /* inget att rensa */
  }
  location.href = location.pathname + location.search;
});

// ---------- Spara ----------
// Det som måste med, per typ: namnet i felbeskedet och fältet som markeras.
type Saknas = { namn: string; falt: string };
const TEXTFALT: Record<string, string> = { komplettering: 'komp-text', beslut: 'beslut-text', oversyn: 'oversyn-text', tanke: 'tanke-text', atgard: 'atgard-text', uppfoljning: 'uppf-text', tillagg: 'tillagg-text', pipeline: 'pipe-text', veckoplan: 'vp-text', salt: 'salt-text', bedomning: 'bed-text' };
function inlaggAttSkicka(): { varden: Record<string, unknown>; saknas: Saknas[] } {
  const v = lasFalt();
  const t = v.typ as string;
  const saknas: Saknas[] = [];
  const krav = (ok: unknown, namn: string, falt: string) => {
    if (!ok) saknas.push({ namn, falt });
  };
  krav(v.datum, 'datum', 'datum');
  if (t === 'beslut') {
    if (affar && avserBeslut) {
      // Affären finns redan i Beslutsloggen: dess uppgifter följer med, jag skriver bara motiveringen.
      v.avser_beslut = avserBeslut;
      v.bolag = [affar.bolagId];
      v.portfolj = affar.portfolj;
      v.atgard = affar.atgard;
      v.storlek = affar.storlek;
      v.kurs = affar.kurs;
      v.datum = affar.datum;
      saknas.length = 0;
    } else {
      krav(v.atgard, 'åtgärd', 'atgardval');
      krav(v.bolag, 'bolag', 'beslut-bolag');
      krav(v.portfolj, 'portfölj', 'portfoljval');
      v.bolag = v.bolag ? [bolagId(String(v.bolag))] : [];
      // Vikten och modellens målvikt när beslutet skrivs (Portföljkonstruktion) – en ögonblicksbild för sidan
      // Skicklighet. Bara när affären är högst en vecka gammal; annars säger dagens vikt inget om läget då.
      const viktRad = D.bedom.find((s) => s.id === (v.bolag as string[])[0] && s.portfolj === String(v.portfolj ?? ''));
      if (viktRad && viktRad.viktTal !== null && Math.abs(dagarMellan(String(v.datum || D.idag), D.idag)) <= 7)
        v.kontext = viktRad.malviktTal !== null ? { vikt: viktRad.viktTal, malvikt: viktRad.malviktTal } : { vikt: viktRad.viktTal };
    }
    // I formulärets ordning, så att det första som saknas är det som visas.
    // Den extra meningen när ett köp går mot briefens 🟡/🔴 eller saknar tes: krävs när jag skriver beslutet själv.
    if (trotsMot.length && v.trots) v.trots_mot = trotsMot;
    else delete v.trots;
    krav(v.text, 'motivering', TEXTFALT.beslut);
    krav(v.overtygelse, 'övertygelse', 'overtygelseval');
    if (v.overtygelse) v.overtygelse = Number(v.overtygelse);
    // Risk/reward är obligatorisk för affärer från 2026-10-29, och när jag motiverar en affär ur kön.
    if (String(v.datum ?? '') >= RISK_REWARD_FRAN || (affar && avserBeslut)) krav(v.risk_reward, 'risk/reward', 'riskrewardval');
    if (v.risk_reward) v.risk_reward = Number(v.risk_reward);
    // Obligatoriskt är bara motiveringen, övertygelsen och risk/reward. Varför nu, målkursen,
    // den extra meningen och allt under Fyll i allt är frivilligt – också vid en nyinvestering, där det är förvalt.
    // Värdedrivarna (1–3) blir bolagets bedömning i Portföljkonstruktion när de anges.
    const vd = v.beslut_vardedrivare as string[];
    if (vd.length > 3) saknas.push({ namn: 'högst tre värdedrivare', falt: 'beslut-vardedrivareval' });
    if (vd.length) v.vardedrivare = vd;
    v.nyinvestering = v.nyinvestering === 'true';
    if (!v.nyinvestering) delete v.nyinvestering;
  }
  if ((t === 'beslut' || t === 'komplettering') && v.malkurs) {
    const m = talUr(String(v.malkurs));
    if (!Number.isFinite(m) || m <= 0) saknas.push({ namn: 'en målkurs som är ett tal (t.ex. 210 eller 182,50)', falt: 'beslut-malkurs' });
    krav(v.valuta, 'valutan för målkursen', 'beslut-valuta');
  }
  if (t === 'komplettering') {
    v.avser_beslut = avserBeslut;
    v.bolag = komp ? [komp.bolagId] : [];
    v.portfolj = komp?.portfolj;
    v.datum = komp?.datum ?? v.datum;
    if (v.overtygelse) v.overtygelse = Number(v.overtygelse);
    if (v.risk_reward) v.risk_reward = Number(v.risk_reward);
    // Övertygelse och risk/reward måste alltid med; resten – det som saknas i beslutet – är frivilligt.
    krav(v.overtygelse, 'övertygelse', 'overtygelseval');
    krav(v.risk_reward, 'risk/reward', 'riskrewardval');
    const vdK = v.beslut_vardedrivare as string[];
    if (vdK.length > 3) saknas.push({ namn: 'högst tre värdedrivare', falt: 'beslut-vardedrivareval' });
    if (vdK.length) v.vardedrivare = vdK;
    delete v.trots;
    // Målkursen visas när affären saknar en, men är frivillig.
  }
  if (t === 'oversyn') {
    krav(v.bolag, 'bolag', 'oversyn-bolag');
    if (v.malkurs) {
      const m = Number(String(v.malkurs).replace(/\s/g, '').replace(',', '.'));
      if (!Number.isFinite(m) || m <= 0) saknas.push({ namn: 'en målkurs som är ett tal (t.ex. 210 eller 182,50)', falt: 'malkurs' });
      krav(v.valuta, 'valutan för målkursen', 'valuta');
    }
    krav(v.text, 'kommentaren', TEXTFALT.oversyn);
    v.bolag = v.bolag ? [bolagId(String(v.bolag))] : [];
    if (signalId) v.signal = signalId;
  }
  if (t === 'tanke') {
    krav(v.text, 'tanken', TEXTFALT.tanke);
    v.bolag = valdaBolag;
    v.tes_effekt = Object.fromEntries(Object.entries(effekt).filter(([k]) => valdaBolag.includes(k)));
  }
  if (t === 'atgard') {
    krav(v.punkt, 'punkten', 'punkt');
    krav(v.val, 'vad du gör', 'valval');
    krav(v.text, 'vad och varför', TEXTFALT.atgard);
    const p = D.punkter.find((x) => x.id === v.punkt);
    const b = p ? D.bolag.find((x) => x.tes === p.tes) : undefined;
    v.bolag = b ? [b.id] : [];
  }
  if (t === 'uppfoljning') {
    krav(v.avser, 'beslutet att följa upp', 'avser-beslut');
    krav(v.bedomning, 'en av rutorna', 'bedomningval');
    krav(v.text, 'vad du tar med dig', TEXTFALT.uppfoljning);
    const u = utfallAv(String(v.avser ?? ''));
    if (u) {
      // Ett stort utfall: beslutet i Beslutsloggen (första affären), horisonten och utfallet när jag skrev.
      v.avser_beslut = u.id;
      v.horisont = u.horisont;
      v.utfall = u.utfall;
      v.bolag = [u.bolagId];
      v.portfolj = u.portfolj;
      delete v.avser;
    } else v.bolag = D.inlagg.find((i) => i.id === v.avser)?.bolagIds ?? [];
  }
  if (t === 'tillagg') {
    v.avser = q.get('avser');
    krav(v.text, 'tillägget', TEXTFALT.tillagg);
    v.bolag = D.inlagg.find((i) => i.id === v.avser)?.bolagIds ?? [];
  }
  if (t === 'pipeline') {
    krav(v.bolag, 'bolaget', 'pipe-bolag');
    krav(v.steg, 'steget', 'stegval');
    if (v.steg === 'avfardad') krav(v.vaknar, 'vad som skulle väcka bolaget', 'pipe-vaknar');
    krav(v.text, 'en rad om varför', TEXTFALT.pipeline);
    v.bolag = v.bolag ? [bolagId(String(v.bolag))] : [];
    if (v.prioritet) v.prioritet = Number(v.prioritet);
    if (v.steg !== 'lista') delete v.prioritet;
    // Domen Gå vidare sparas med steget Min analys – det är den som startar analysutkastet.
    if (v.steg !== 'djup') delete v.lutning;
    if (v.steg !== 'djup' && !(v.steg === 'analys' && v.dom === 'investera')) delete v.dom;
    if (v.steg !== 'avfardad') delete v.vaknar;
    // Säljanalysen: bara när bolaget avfärdas och jag kryssat i den.
    if (v.steg === 'avfardad' && v.saljanalys) v.saljanalys = true;
    else delete v.saljanalys;
    if (v.steg !== 'lista' || !v.kalla_ide) delete v.kalla_ide;
    const tk = form.querySelector<HTMLInputElement>('#pipe-ticker')?.value.trim().toUpperCase().replace(/\s+/g, '-');
    if (tk) v.ticker = tk;
  }
  if (t === 'salt') {
    krav(v.bolag, 'bolaget', 'salt-bolag');
    krav(v.portfolj, 'portföljen', 'salt-portfoljval');
    v.bolag = v.bolag ? [bolagId(String(v.bolag))] : [];
    if (v.slapp) v.slapp = true;
    else delete v.slapp;
    if (v.vaknar_kurs) {
      const k = Number(String(v.vaknar_kurs).replace(/\s/g, '').replace(',', '.'));
      if (!Number.isFinite(k) || k <= 0) saknas.push({ namn: 'en kursnivå som är ett tal (t.ex. 240 eller 9,50)', falt: 'salt-kurs' });
      krav(v.riktning, 'om kursen ska under eller över nivån', 'salt-nivaval');
      krav(v.valuta, 'valutan för kursnivån', 'salt-valuta');
    } else {
      delete v.riktning;
      delete v.valuta;
    }
    if (!v.slapp && !v.vaknar && !v.vaknar_kurs) saknas.push({ namn: 'en händelse eller en kursnivå som väcker bolaget', falt: 'salt-vaknar' });
    krav(v.text, 'en kommentar', TEXTFALT.salt);
  }
  if (t === 'bedomning') {
    krav(v.bolag, 'bolaget', 'bed-bolag');
    krav(v.portfolj, 'portföljen', 'bed-portfoljval');
    krav(v.overtygelse, 'övertygelse', 'overtygelseval');
    krav(v.risk_reward, 'risk/reward', 'riskrewardval');
    v.bolag = v.bolag ? [bolagId(String(v.bolag))] : [];
    if (v.overtygelse) v.overtygelse = Number(v.overtygelse);
    if (v.risk_reward) v.risk_reward = Number(v.risk_reward);
    if ((v.vardedrivare as string[]).length > 3) saknas.push({ namn: 'högst tre värdedrivare', falt: 'vardedrivareval' });
    if ((v.faktorer as string[]).length > 3) saknas.push({ namn: 'högst tre faktorer', falt: 'faktorerval' });
    if (v.vardetillvaxt !== undefined) {
      const g = Number(String(v.vardetillvaxt).replace(/\s/g, '').replace('%', '').replace(',', '.').replace('−', '-'));
      if (!Number.isFinite(g) || g < -20 || g > 50) saknas.push({ namn: 'en värdetillväxt i procent per år mellan −20 och 50 (t.ex. 8 eller 6,5)', falt: 'bed-vardetillvaxt' });
      else v.vardetillvaxt = g;
    }
    if (v.malkurs) {
      const m = Number(String(v.malkurs).replace(/\s/g, '').replace(',', '.'));
      if (!Number.isFinite(m) || m <= 0) saknas.push({ namn: 'en målkurs som är ett tal (t.ex. 210 eller 182,50)', falt: 'bed-malkurs' });
      krav(v.valuta, 'valutan för målkursen', 'bed-valuta');
    } else delete v.valuta;
    delete v.markning;
  } else {
    delete v.vardetillvaxt;
    // Ett beslut eller en komplettering har sina värdedrivare ur nyinvesteringens fält (satta ovan, bara vid en
    // nyinvestering eller när kön frågar efter dem); bedömningens rutor är avstängda här och ger en tom lista.
    if ((t !== 'beslut' && t !== 'komplettering') || !(v.vardedrivare as string[] | undefined)?.length) delete v.vardedrivare;
    delete v.faktorer;
    delete v.korg;
  }
  delete v.beslut_vardedrivare;
  if (t !== 'beslut' && t !== 'komplettering') delete v.varfor;
  if (t !== 'uppfoljning') delete v.lardom;
  if (t !== 'beslut') {
    delete v.trots;
    delete v.trots_mot;
  }
  if (t === 'veckoplan') {
    krav(v.vecka, 'veckan', 'veckaval');
    const rader = (x: unknown) => String(x ?? '').split('\n').map((r) => r.replace(/^[-•*☐\s]+/, '').trim()).filter(Boolean);
    v.mal = rader(v.mal_text).slice(0, 3);
    v.gora = rader(v.gora_text);
    delete v.mal_text;
    delete v.gora_text;
    krav((v.mal as string[]).length || (v.gora as string[]).length, 'minst ett mål eller en sak att göra', 'vp-mal');
  }
  return { varden: v, saknas };
}

// Markera det som saknas och ta bort markeringen så snart fältet fylls i.
function markeraSaknade(saknas: Saknas[]) {
  for (const el of form.querySelectorAll('.falt--saknas')) el.classList.remove('falt--saknas');
  for (const x of saknas) document.getElementById(x.falt)?.closest('.falt')?.classList.add('falt--saknas');
  const forsta = saknas.length ? document.getElementById(saknas[0].falt) : null;
  if (forsta) {
    forsta.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const mal = forsta.matches('input, textarea, select') ? forsta : forsta.querySelector<HTMLElement>('input');
    mal?.focus({ preventScroll: true });
  }
}
form.addEventListener('input', (e) => (e.target as HTMLElement).closest('.falt--saknas')?.classList.remove('falt--saknas'));
form.addEventListener('change', (e) => (e.target as HTMLElement).closest('.falt--saknas')?.classList.remove('falt--saknas'));

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  // En bild eller analys som laddas upp ska med i inlägget: vänta in den innan texten läses.
  if (bilder.pagar() || analyser.pagar()) {
    sparaKnapp.disabled = true;
    statusEl.className = 'status sans';
    statusEl.textContent = analyser.pagar() ? 'Väntar på att analysen laddas upp …' : 'Väntar på att bilden laddas upp …';
    await Promise.all([bilder.klara(), analyser.klara()]);
    sparaKnapp.disabled = false;
    statusEl.textContent = '';
  }
  const { varden, saknas } = inlaggAttSkicka();
  if (saknas.length) {
    markeraSaknade(saknas);
    const namn = saknas.map((x) => x.namn);
    statusEl.className = 'status sans status--fel';
    statusEl.textContent = `Det här måste med: ${namn.length > 1 ? `${namn.slice(0, -1).join(', ')} och ${namn.at(-1)}` : namn[0]}.`;
    return;
  }
  markeraSaknade([]);
  sparaKnapp.disabled = true;
  statusEl.className = 'status sans';
  statusEl.textContent = 'Sparar …';
  try {
    const svar = await fetch('/api/dagbok', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(varden),
    });
    const j = await svar.json().catch(() => ({}));
    if (!svar.ok) throw new Error(j.fel || `Servern svarade ${svar.status}.`);
    try {
      localStorage.removeItem(nyckel());
    } catch {
      /* inget utkast */
    }
    // Kvittensen döljer bolaget i listorna tills sajten byggts om.
    const sparadTid = typeof j.skriven === 'string' ? j.skriven : undefined;
    if (varden.typ === 'oversyn') for (const b of varden.bolag as string[]) kvittera(`oversyn:${b}`, sparadTid);
    if (varden.typ === 'beslut' && varden.avser_beslut) {
      kvittera(`motivering:${varden.avser_beslut}`, sparadTid);
      kvittera(`komplettera:${varden.avser_beslut}`, sparadTid);
    }
    // Målkursen förifyller nästa affär i samma bolag, redan innan sajten byggts om.
    if ((varden.typ === 'beslut' || varden.typ === 'komplettering' || varden.typ === 'oversyn' || varden.typ === 'bedomning') && varden.malkurs && varden.valuta) {
      const datum = String(varden.datum ?? '');
      const kurs = talUr(String(varden.malkurs));
      if (Number.isFinite(kurs) && kurs > 0)
        sparaMalkurs({
          bolagId: (varden.bolag as string[])[0] ?? '',
          datum,
          datumText: `${kortDatum(datum)} ${datum.slice(0, 4)}`,
          skriven: new Date().toISOString(),
          kurs: Math.round(kurs * 100) / 100,
          valuta: String(varden.valuta).toUpperCase(),
          typ: String(varden.typ),
          inlagg: j.id ?? null,
        });
    }
    // Motiveringen kan användas igen i nästa affär i samma bolag, redan innan sajten byggts om.
    if (varden.typ === 'beslut' && varden.text) {
      const datum = String(varden.datum ?? '');
      sparaMotivering({
        affar: String(varden.avser_beslut ?? j.id ?? ''),
        inlagg: j.id ?? null,
        datum,
        datumText: kortDatum(datum),
        bolagId: (varden.bolag as string[])[0] ?? '',
        portfolj: String(varden.portfolj ?? ''),
        typ: affar && varden.avser_beslut ? affar.typ || riktning(affar.atgard) : riktning(String(varden.atgard ?? '')),
        atgard: String(varden.atgard ?? ''),
        text: String(varden.text),
        overtygelse: typeof varden.overtygelse === 'number' ? varden.overtygelse : null,
        riskReward: typeof varden.risk_reward === 'number' ? varden.risk_reward : null,
      });
    }
    if (varden.typ === 'komplettering' && varden.avser_beslut) kvittera(`komplettera:${varden.avser_beslut}`, sparadTid);
    if (varden.typ === 'atgard' && varden.punkt) kvittera(`punkt:${varden.punkt}`, sparadTid);
    if (varden.typ === 'uppfoljning' && varden.avser) kvittera(`uppfoljning:${varden.avser}`, sparadTid);
    if (varden.typ === 'uppfoljning' && varden.avser_beslut && varden.horisont) kvittera(`utfall:${varden.avser_beslut}:${varden.horisont}`, sparadTid);
    if (varden.typ === 'pipeline') for (const b of varden.bolag as string[]) kvittera(`pipeline:${b}`, sparadTid);
    if (varden.typ === 'tanke' && String(varden.tema ?? '').startsWith(FOKUS_TEMA)) kvittera(fokusNyckel(String(varden.tema)), sparadTid);
    if (varden.typ === 'salt') for (const b of varden.bolag as string[]) kvittera(`salt:${b}:${varden.portfolj}`, sparadTid);
    if (varden.typ === 'bedomning') for (const b of varden.bolag as string[]) kvittera(`bedomning:${b}:${varden.portfolj}`, sparadTid);
    statusEl.className = 'status sans status--ok';
    const nasta = iKo && egenNyckel ? nastaIKo() : undefined;
    if (nasta) {
      // Kön: vidare till nästa bolag.
      statusEl.textContent = `Sparat. Nästa: ${nasta.namn} …`;
      window.setTimeout(() => location.assign(nasta.href), 600);
      return;
    }
    form.reset();
    bilder.uppdatera();
    analyser.uppdatera();
    valdaBolag = [];
    valutaAuto = true;
    ritaValda();
    visaTyp();
    visaOversyn();
    if (iKo && egenNyckel) {
      $('snabb-huvud').hidden = true;
      form.hidden = true;
      statusEl.innerHTML = `Sparat kl. ${esc(j.klockslag ?? '')} – det var det sista i kön. Tillbaka till <a href="/folj-upp/">Att göra</a> eller <a href="/">startsidan</a>.`;
      return;
    }
    const dit =
      varden.typ === 'pipeline' && varden.steg === 'analys'
        ? `<a href="/analyslista/#min-analys">analyslistan under Min analys</a> (bolaget lämnar Djupanalys) – Claude skriver utkastet till analysen vid nästa körning av Analysutkastet, varje dag 16.37`
        : varden.typ === 'pipeline'
        ? `<a href="/analyslista/">analyslistan</a>`
        : varden.typ === 'salt'
          ? `<a href="/salda/">Sålda</a>`
        : varden.typ === 'bedomning'
          ? `<a href="/portfoljkonstruktion/">Portföljkonstruktion</a>`
        : varden.typ === 'veckoplan'
          ? `<a href="/dagbok/vecka/${esc(String(varden.vecka))}/">veckosidan</a>`
          : `<a href="/dagbok/#${esc(j.id)}">dagboken</a>`;
    // Ett helt sålt innehav: fråga direkt vad som skulle göra det aktuellt igen.
    const helaPosten = varden.typ === 'beslut' && String(varden.atgard ?? '').startsWith('Sälj, hela') && (varden.bolag as string[])[0];
    const vacks = helaPosten
      ? ` <a href="${location.pathname}?typ=salt&bolag=${encodeURIComponent((varden.bolag as string[])[0])}&portfolj=${encodeURIComponent(String(varden.portfolj ?? ''))}">Skriv vad som skulle göra ${esc(bolagNamn((varden.bolag as string[])[0]))} aktuellt igen →</a>`
      : '';
    statusEl.innerHTML = `Sparat kl. ${esc(j.klockslag ?? '')}. Inlägget syns på ${dit} om ungefär en minut, när sajten byggts om.${vacks} <a href="${location.pathname}">Skriv ett till</a>`;
  } catch (err) {
    statusEl.className = 'status sans status--fel';
    statusEl.textContent = `Det gick inte att spara: ${(err as Error).message} Utkastet finns kvar.`;
  } finally {
    sparaKnapp.disabled = false;
  }
});

// ---------- Behörighet ----------
(async () => {
  const ruta = $('behorighet');
  try {
    const svar = await fetch('/api/vem', { credentials: 'same-origin' });
    if (!svar.ok) throw new Error(String(svar.status));
    const j = await svar.json();
    if (!j.kanSkriva) {
      ruta.textContent = 'Bara sajtens ägare kan skriva i dagboken. Du kan läsa allt som skrivits under Dagbok.';
      ruta.hidden = false;
      sparaKnapp.disabled = true;
    } else if (!j.nyckel) {
      ruta.textContent = 'Skrivfunktionen saknar sin GitHub-nyckel – inlägg kan inte sparas ännu. Utkastet sparas i webbläsaren så länge.';
      ruta.hidden = false;
    }
  } catch {
    ruta.textContent = 'Skrivfunktionen svarar inte just nu. Utkastet sparas i webbläsaren, så du kan spara senare.';
    ruta.hidden = false;
  }
})();

visaTyp();
lasUtkast();
if (valutaInp.value) valutaAuto = false;
visaTyp();
ritaValda();
visaPunkt();
visaAvser();
visaOversyn();
visaPipeline();
visaSalt();
visaBedomning();
visaVeckoplan();
visaTidigare();
if (malInp.value) malAuto = false;
visaMalkurs();
visaFacit();
visaVarfor();
visaFordelning();
analyser.uppdatera();
