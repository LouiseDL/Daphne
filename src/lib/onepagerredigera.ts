// One-pagerns redigerare (sedan 1 december 2026, sidan /onepager/<bolag>/): jag skriver om one-pagern på sajten – i
// samma redigerare som anteckningarna (src/lib/redigerare.ts) – ser sidan som den blir i PDF:en medan jag skriver, med
// en mätare för hur full A4-sidan är, och publicerar en revidering eller en ny version med en rad om vad som ändrats.
// Utkastet ligger i webbläsaren (noterat-onepager-utkast:<bolag>) tills jag publicerar; publiceringen sparas som en
// anteckning i dagboken i fliken flik-onepager (POST /api/dagbok – Workern behöver inget nytt), och sajten bygger PDF:en,
// tidslinjen och delningslänken ur den. Raderna bryts med samma räkning som bygget (src/lib/onepagerlayout.ts).
import { komponera, lagg, svg, type Matt } from './onepagerlayout';
import { NAMN, ONEPAGER_FLIK, andringarHtml, metaUr, namnlista, rensaNamn, tillInlagg, type Meta } from './onepagertext';
import type { Redigerare } from './redigerare';

type Data = {
  bolag: string;
  namn: string;
  anteckning: string;
  byggd: string;
  kurs: { kurs: number; kursdag: string; valuta: string } | null;
  senaste: { meta: Meta; text: string; nr: string; dag: string; av: 'eric' | 'claude' } | null;
  mall: { meta: Meta; text: string };
  nasta: { revidering: string; version: string };
};
type Utkast = { meta: Meta; text: string; slag: 'revidering' | 'version'; tid: string };

const idag = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const klockslag = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit' }).format(new Date()).replace(':', '.');
const las = <T,>(k: string): T | null => {
  try {
    return JSON.parse(localStorage.getItem(k) ?? 'null') as T | null;
  } catch {
    return null;
  }
};
const skriv = (k: string, v: unknown) => {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* privat läge – utkastet finns bara så länge sidan är öppen */
  }
};
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const talUr = (s: string): number | null => {
  const t = s.replace(/\s/g, '').replace(',', '.');
  return t && Number.isFinite(Number(t)) ? Number(t) : null;
};

export function starta(): void {
  const rot = document.querySelector<HTMLElement>('[data-op]');
  const dataEl = document.querySelector('script[data-op-data]');
  if (!rot || !dataEl) return;
  const d = JSON.parse(dataEl.textContent ?? '{}') as Data;
  const q = <T extends HTMLElement>(s: string) => rot.querySelector<T>(s)!;
  const red = q<HTMLElement>('[data-op-red]');
  const lasvy = q<HTMLElement>('[data-op-las]');
  const ta = q<HTMLTextAreaElement>('[data-op-text]');
  const yta = q<HTMLElement>('[data-op-yta]');
  const status = q<HTMLElement>('[data-op-status]');
  const blad = red.querySelector<HTMLElement>('[data-op-blad]')!;
  const andringar = q<HTMLElement>('[data-op-andringar]');
  const matare = q<HTMLElement>('[data-op-matare]');
  const varning = q<HTMLElement>('[data-op-varning]');
  const vardenEl = q<HTMLElement>('[data-op-varden]');
  const kvitto = q<HTMLElement>('[data-op-kvitto]');
  const publicera = q<HTMLButtonElement>('[data-op-publicera]');
  const UTKAST = `noterat-onepager-utkast:${d.bolag}`;
  const SPARAD = `noterat-onepager-sparad:${d.bolag}`;

  // Kvittot: det jag publicerat syns på sajten först när den byggts om.
  const sparad = las<{ tid: string; nr: string; klockslag: string }>(SPARAD);
  if (sparad && sparad.tid > d.byggd) {
    kvitto.textContent = `v${sparad.nr} publicerad kl. ${sparad.klockslag} – PDF:en, länken och tidslinjen uppdateras när sajten byggts om (ett par minuter).`;
    kvitto.hidden = false;
  } else if (sparad) skriv(SPARAD, null);

  // Delningslänken: ett tryck kopierar hela adressen.
  rot.querySelectorAll<HTMLAnchorElement>('a[data-dela]').forEach((a) =>
    a.addEventListener('click', async (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || !navigator.clipboard) return;
      e.preventDefault();
      try {
        await navigator.clipboard.writeText(a.href);
        const t = a.textContent;
        a.textContent = 'Länken kopierad';
        setTimeout(() => (a.textContent = t), 1800);
      } catch {
        window.open(a.href, '_blank', 'noopener');
      }
    }),
  );

  const grund = d.senaste ?? d.mall;
  let meta: Meta = metaUr(grund.meta as unknown as Record<string, unknown>);
  let text = grund.text;
  let slag: 'revidering' | 'version' = d.senaste ? 'revidering' : 'version';
  let matt: Matt | null = null;
  let redigerare: Redigerare | null = null;
  let ryms = true;
  let okanda: string[] = [];
  let oppen = false;
  const kurs = d.kurs?.kurs ?? d.senaste?.meta.kurs ?? 0;
  const kursdag = d.kurs?.kursdag ?? d.senaste?.meta.kursdag ?? idag();

  const visaStatus = (t: string, fel = false) => {
    status.textContent = t;
    status.dataset.slag = fel ? 'fel' : '';
  };
  // Texten som den jämförs: redigeraren skriver hårda mellanslag som vanliga och | inom {…} med ett \\ framför.
  const norm = (t: string) => rensaNamn(t).replace(/\u00a0/g, ' ').replace(/[ \t]+$/gm, '').trim();
  // Ändrat mot den publicerade versionen? Ändringsraden, slaget och kursen hör till publiceringen, inte till innehållet.
  const karna = (m: Meta) => JSON.stringify({ ...m, andring: '', slag: 'version', kurs: null, kursdag: null });
  const andrad = () => karna(meta) !== karna(metaUr(grund.meta as unknown as Record<string, unknown>)) || norm(text) !== norm(grund.text);
  const nr = () => (d.senaste ? d.nasta[slag] : '1.0');

  // ---------------------------------------------------------------- Fälten
  const falt = (n: string) => q<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(`[data-op-f="${n}"]`);
  function fyllFalt() {
    falt('typ').value = meta.typ;
    falt('underrad').value = meta.underrad;
    falt('nyckelrad').value = meta.nyckelrad;
    falt('kalla').value = meta.kalla;
    falt('overtygelse').value = meta.overtygelse ? String(meta.overtygelse) : '';
    falt('kop0').value = meta.kopintervall ? String(meta.kopintervall[0]).replace('.', ',') : '';
    falt('kop1').value = meta.kopintervall ? String(meta.kopintervall[1]).replace('.', ',') : '';
    falt('andring').value = meta.andring;
    vardenEl.innerHTML = '';
    for (const [k, v] of Object.entries(meta.varden)) vardeRad(k, String(v).replace('.', ','), k === meta.riktkurs);
    rot!.querySelectorAll<HTMLInputElement>('input[name="op-slag"]').forEach((r) => (r.checked = r.value === slag));
    q<HTMLElement>('[data-op-slagval]').hidden = !d.senaste;
    q<HTMLElement>('[data-op-nr-revidering]').textContent = d.senaste ? `→ v${d.nasta.revidering}` : '';
    q<HTMLElement>('[data-op-nr-version]').textContent = d.senaste ? `→ v${d.nasta.version}` : '';
  }
  function vardeRad(namn: string, varde: string, rikt: boolean) {
    const tr = document.createElement('tr');
    tr.innerHTML =
      `<td><input type="text" data-vn value="${esc(namn)}" maxlength="30" autocapitalize="off" spellcheck="false" aria-label="Namn" /></td>` +
      `<td><input type="text" data-vv inputmode="decimal" value="${esc(varde)}" aria-label="Värde" /></td>` +
      `<td><input type="radio" name="op-rikt" ${rikt ? 'checked' : ''} aria-label="Riktkurs" /></td>` +
      `<td><button type="button" data-vbort aria-label="Ta bort värdet" title="Ta bort">×</button></td>`;
    vardenEl.append(tr);
  }
  function lasFalt() {
    meta.typ = falt('typ').value === 'salj' ? 'salj' : 'kop';
    meta.underrad = falt('underrad').value.trim();
    meta.nyckelrad = falt('nyckelrad').value.trim();
    meta.kalla = falt('kalla').value.trim();
    const o = Number(falt('overtygelse').value);
    meta.overtygelse = o >= 1 && o <= 5 ? o : null;
    const [a, b] = [talUr(falt('kop0').value), talUr(falt('kop1').value)];
    meta.kopintervall = a !== null && b !== null && a < b ? [a, b] : null;
    meta.andring = falt('andring').value.replace(/\s+/g, ' ').trim();
    const varden: Record<string, number> = {};
    let rikt: string | null = null;
    for (const tr of vardenEl.querySelectorAll('tr')) {
      const n = tr.querySelector<HTMLInputElement>('[data-vn]')!.value.trim().toLowerCase();
      const v = talUr(tr.querySelector<HTMLInputElement>('[data-vv]')!.value);
      const okNamn = NAMN.test(n) && !['kurs', 'kursdag', 'valuta'].includes(n);
      tr.querySelector<HTMLInputElement>('[data-vn]')!.style.borderColor = n && !okNamn ? 'var(--red)' : '';
      if (!okNamn || v === null) continue;
      varden[n] = v;
      if (tr.querySelector<HTMLInputElement>('input[type="radio"]')!.checked) rikt = n;
    }
    meta.varden = varden;
    meta.riktkurs = rikt;
    slag = rot!.querySelector<HTMLInputElement>('input[name="op-slag"]:checked')?.value === 'version' || !d.senaste ? 'version' : 'revidering';
  }

  // ---------------------------------------------------------------- Sidan och mätaren
  let vantar = 0;
  function rita() {
    vantar = 0;
    if (!matt || !oppen) return;
    const l = { kurs, kursdag, meta };
    const ok = new Set<string>();
    const sida = komponera(meta, text, l, nr(), idag(), 'eric', ok);
    const r = lagg(sida, matt);
    blad.innerHTML = svg(r, `${meta.namn} – one-pager`);
    ryms = r.ryms;
    okanda = [...ok];
    const fylld = Math.round(r.fyllnad * 100);
    matare.dataset.lage = !r.ryms ? 'over' : r.fyllnad > 0.93 ? 'nara' : 'ok';
    q<HTMLElement>('[data-op-matare-fyllt]').style.width = `${Math.min(100, fylld)}%`;
    q<HTMLElement>('[data-op-matare-text]').textContent = r.ryms ? (r.fyllnad > 0.93 ? 'Sidan är nästan full' : 'Ryms på en A4-sida') : `För lång – korta texten ungefär ${Math.max(1, Math.round((1 - 1 / r.fyllnad) * 100))} %`;
    q<HTMLElement>('[data-op-matare-tal]').textContent = `${fylld} % · brödtext ${String(r.storlek).replace('.', ',')} pt`;
    const v: string[] = [];
    if (okanda.length) v.push(`Går inte att räkna: ${okanda.join(', ')} – kontrollera namnet under Värden.`);
    if (sida.dok.utelamnat.length) v.push(`${sida.dok.utelamnat.join(' och ')} ryms inte på one-pagern och tas inte med.`.replace(/^./, (c) => c.toUpperCase()));
    if (!sida.dok.ingress.length && !sida.dok.avsnitt.length) v.push('Texten är tom.');
    varning.textContent = v.join(' ');
    varning.hidden = !v.length;
    q<HTMLElement>('[data-op-namn]').innerHTML = namnlista(l)
      .map((n) => `<li><code title="Klicka för att kopiera">${esc(n.kod)}</code><span>${esc(n.blir)}</span></li>`)
      .join('');
    if (!andringar.hidden) ritaAndringar();
    publicera.textContent = d.senaste ? `Publicera v${nr()}` : 'Publicera v1.0';
  }
  const snart = () => {
    if (!vantar) vantar = window.setTimeout(rita, 140);
  };
  function ritaAndringar() {
    andringar.innerHTML = d.senaste ? andringarHtml(d.senaste, { meta, text }, kurs, kursdag) : '<p class="op-inga">Det här blir den första versionen – det finns inget att jämföra med.</p>';
  }

  // ---------------------------------------------------------------- Utkastet
  let sparaSnart = 0;
  function andring() {
    lasFalt();
    snart();
    clearTimeout(sparaSnart);
    sparaSnart = window.setTimeout(() => {
      if (andrad()) {
        skriv(UTKAST, { meta, text, slag, tid: new Date().toISOString() } satisfies Utkast);
        visaStatus(`Utkast sparat ${klockslag()}`);
      } else {
        skriv(UTKAST, null);
        visaStatus('Inga ändringar');
      }
    }, 600);
  }
  function ladda(m: Meta, t: string, s: 'revidering' | 'version') {
    meta = metaUr(m as unknown as Record<string, unknown>);
    text = t;
    slag = s;
    ta.value = t;
    redigerare?.satt(t);
    fyllFalt();
    snart();
  }

  // ---------------------------------------------------------------- Öppna och stänga
  async function oppna() {
    if (oppen) return;
    // Det jag just publicerat finns inte på sidan förrän sajten byggts om – att skriva om nu vore att utgå från den äldre.
    const nyss = las<{ tid: string }>(SPARAD);
    if (nyss && nyss.tid > d.byggd && !confirm('Sajten har inte byggts om sedan du publicerade – sidan visar fortfarande den äldre versionen. Ladda om sidan om ett par minuter.\n\nÖppna redigeraren ändå, med den äldre versionen som grund?')) return;
    oppen = true;
    red.hidden = false;
    lasvy.hidden = true;
    const u = las<Utkast>(UTKAST);
    if (u && u.text) {
      ladda(u.meta, u.text, d.senaste ? u.slag : 'version');
      visaStatus('Utkastet från förra gången');
    } else {
      ladda(grund.meta, grund.text, slag);
      meta.andring = '';
      falt('andring').value = '';
      visaStatus('');
    }
    if (!matt) {
      try {
        matt = (await (await fetch('/onepager/matt.json', { credentials: 'same-origin' })).json()) as Matt;
      } catch {
        visaStatus('Förhandsvisningen gick inte att ladda – texten går att skriva ändå.', true);
      }
    }
    rita();
    if (!redigerare)
      import('./redigerare')
        .then(({ skapaRedigerare }) => {
          redigerare = skapaRedigerare({
            yta,
            verktyg: q<HTMLElement>('[data-op-verktyg]'),
            md: ta.value,
            platshallare: 'Caset i en mening först, sedan avsnitten …',
            andrad: (md) => {
              ta.value = md;
              text = md;
              andring();
            },
            fokuserad: () => {},
            laddaUpp: () => Promise.reject(new Error('Bilder ryms inte på one-pagern.')),
            fel: (t) => visaStatus(t, true),
            etikett: 'One-pagerns text',
          });
          ta.hidden = true;
          yta.hidden = false;
        })
        .catch(() => {
          q<HTMLElement>('[data-op-verktyg]').hidden = true;
        });
    red.scrollIntoView({ block: 'start' });
  }
  function stang() {
    oppen = false;
    red.hidden = true;
    lasvy.hidden = false;
    if (location.hash === '#redigera') history.replaceState(null, '', location.pathname);
  }

  q('[data-op-oppna]').addEventListener('click', oppna);
  q('[data-op-stang]').addEventListener('click', stang);
  ta.addEventListener('input', () => {
    text = ta.value;
    andring();
  });
  red.addEventListener('input', (e) => {
    if (e.target !== ta && !(e.target as HTMLElement).closest('[data-op-yta]')) andring();
  });
  red.addEventListener('change', (e) => {
    if (e.target !== ta && !(e.target as HTMLElement).closest('[data-op-yta]')) andring();
  });
  q('[data-op-nytt-varde]').addEventListener('click', () => {
    vardeRad('', '', false);
    (vardenEl.lastElementChild!.querySelector('[data-vn]') as HTMLInputElement).focus();
  });
  vardenEl.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('[data-vbort]');
    if (!b) return;
    b.closest('tr')!.remove();
    andring();
  });
  q('[data-op-namn]').addEventListener('click', (e) => {
    const c = (e.target as HTMLElement).closest('code');
    if (c && navigator.clipboard) navigator.clipboard.writeText(c.textContent ?? '').then(() => visaStatus(`${c.textContent} kopierat – klistra in i texten`));
  });
  const vy = (v: string) => {
    rot.querySelectorAll<HTMLElement>('[data-op-vy]').forEach((k) => k.setAttribute('aria-selected', String(k.dataset.opVy === v)));
    blad.hidden = v !== 'sida';
    andringar.hidden = v !== 'andringar';
    if (v === 'andringar') ritaAndringar();
  };
  rot.querySelectorAll<HTMLElement>('[data-op-vy]').forEach((k) => k.addEventListener('click', () => vy(k.dataset.opVy!)));
  q('[data-op-visa-andringar]').addEventListener('click', () => {
    vy('andringar');
    andringar.scrollIntoView({ block: 'nearest' });
  });
  q('[data-op-slang]').addEventListener('click', () => {
    if (andrad() && !confirm('Släng utkastet och börja om från den publicerade versionen?')) return;
    skriv(UTKAST, null);
    ladda(grund.meta, grund.text, d.senaste ? 'revidering' : 'version');
    meta.andring = '';
    falt('andring').value = '';
    visaStatus('Utkastet slängt');
  });

  // ---------------------------------------------------------------- Publicera
  publicera.addEventListener('click', async () => {
    lasFalt();
    rita();
    if (!text.trim()) return visaStatus('Skriv texten först.', true);
    if (d.senaste && !andrad()) return visaStatus('Inget är ändrat mot den publicerade versionen.', true);
    if (!ryms) return visaStatus('Texten ryms inte på en A4-sida – korta den först.', true);
    if (okanda.length) return visaStatus(`Går inte att räkna: ${okanda.join(', ')}.`, true);
    if (d.senaste && slag === 'version' && !meta.andring) {
      falt('andring').focus();
      return visaStatus('Skriv en rad om vad som ändrats i tesen – den står i tidslinjen.', true);
    }
    const ut: Meta = { ...meta, slag: d.senaste ? slag : 'version', andring: meta.andring || (d.senaste ? '' : 'Första versionen.'), kurs: kurs || null, kursdag };
    const versionen = nr();
    publicera.disabled = true;
    visaStatus('Publicerar …');
    try {
      const r = await fetch('/api/dagbok', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          typ: 'anteckning',
          datum: idag(),
          anteckning: d.anteckning,
          sort: 'analys',
          titel: `One-pager ${d.namn} v${versionen}`,
          bolag: [d.bolag, ONEPAGER_FLIK],
          bolagsnamn: { [ONEPAGER_FLIK]: 'One-pagers' },
          text: tillInlagg(ut, rensaNamn(text)),
        }),
      });
      const j = (await r.json().catch(() => ({}))) as { fel?: string; klockslag?: string };
      if (!r.ok) throw new Error(j.fel || `Servern svarade ${r.status}.`);
      skriv(UTKAST, null);
      skriv(SPARAD, { tid: new Date().toISOString(), nr: versionen, klockslag: j.klockslag ?? klockslag() });
      kvitto.textContent = `v${versionen} publicerad kl. ${j.klockslag ?? klockslag()} – PDF:en, länken och tidslinjen uppdateras när sajten byggts om (ett par minuter).`;
      kvitto.hidden = false;
      stang();
      rot.scrollIntoView({ block: 'start' });
    } catch (e) {
      visaStatus(`Gick inte att publicera: ${e instanceof Error ? e.message : String(e)}`, true);
    } finally {
      publicera.disabled = false;
    }
  });

  if (location.hash === '#redigera') void oppna();
  window.addEventListener('beforeunload', () => {
    if (oppen && andrad()) skriv(UTKAST, { meta, text, slag, tid: new Date().toISOString() } satisfies Utkast);
  });
}
