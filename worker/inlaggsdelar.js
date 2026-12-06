// Noterat – Workern: Inläggets delar: målkursen och spannet, värdetillväxten, DCF:n, markeringarna, det sparade och simuleringen –
// det byggInlagg (worker/inlagg.js) sätter ihop.
// Ingången och vägvalet står i worker/index.js.

import {
  ANDRING_ID,
  ANKARE,
  BOLAG_ID,
  CITAT_MAX,
  DCF_AR,
  DCF_BALANS,
  DCF_BRYGGA,
  DCF_KRAV,
  DCF_NAMN,
  DCF_RADER,
  DCF_RADER_VALFRIA,
  DCF_RAD_NAMN,
  DCF_TAL,
  FARG,
  FARG_NAMN,
  ISO_DAG,
  KOMMENTAR_MAX,
  KORT,
  LANK_CITAT_MAX,
  MARKERINGAR_MAX,
  MARKERING_ID,
  METOD,
  METOD_NAMN,
  OMGIVNING_MAX,
  SIDA,
  SPARAT_ID,
  SPARAT_SLAG,
  SPARAT_SLAG_NAMN,
  TICKER,
  URL_MAX,
  UTDRAG_MAX,
  VALUTA,
  VARDETILLVAXT_MAX,
  VARDETILLVAXT_MIN,
} from './gemensamt.js';

// ---------------------------------------------------------------- Inlägget

export const text = (v, max = KORT) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim().slice(0, max) : '');

/** Målkursen ur formuläret – ett tal (gärna med komma och mellanslag) och en valuta: { malkurs, valuta },
 *  null när ingen angetts, eller { fel }. Samma regler för översyn, beslut och komplettering. */
export function malkursUr(in_) {
  if (in_.malkurs === undefined || in_.malkurs === null || in_.malkurs === '') return null;
  const m = typeof in_.malkurs === 'number' ? in_.malkurs : Number(String(in_.malkurs).replace(/\s/g, '').replace(',', '.'));
  if (!Number.isFinite(m) || m <= 0 || m > 1e7) return { fel: 'Målkursen ska vara ett tal, till exempel 210 eller 182,50.' };
  const valuta = text(in_.valuta, 3).toUpperCase();
  if (!VALUTA.test(valuta)) return { fel: 'Ange valutan för målkursen (SEK, EUR, USD …).' };
  return { malkurs: Math.round(m * 100) / 100, valuta };
}

/** Spannet kring en målkurs satt direkt – det låga och det höga fallet, båda frivilliga, i målkursens valuta:
 *  { malkurs_lag, malkurs_hog } (de som angetts) eller { fel }. Det låga ligger på eller under målkursen, det höga
 *  på eller över. */
export function spannUr(in_, mk) {
  const ut = {};
  for (const [k, namn] of [
    ['malkurs_lag', 'Det låga fallet'],
    ['malkurs_hog', 'Det höga fallet'],
  ]) {
    const v = in_[k];
    if (v === undefined || v === null || v === '') continue;
    const x = typeof v === 'number' ? v : Number(String(v).replace(/\s/g, '').replace(',', '.'));
    if (!Number.isFinite(x) || x <= 0 || x > 1e7) return { fel: `${namn} ska vara ett tal, till exempel 150 eller 182,50.` };
    ut[k] = Math.round(x * 100) / 100;
  }
  if (ut.malkurs_lag !== undefined && ut.malkurs_lag > mk.malkurs) return { fel: 'Det låga fallet ska ligga under målkursen.' };
  if (ut.malkurs_hog !== undefined && ut.malkurs_hog < mk.malkurs) return { fel: 'Det höga fallet ska ligga över målkursen.' };
  return ut;
}

/** Texten för en målkurs satt direkt när ingen kommentar skrivits: "Målkurs 225 SEK – multipel. Spann 180–260 SEK." */
export function malkursText(mk, sp, metod) {
  const forsta = `Målkurs ${svTal(mk.malkurs, 2)} ${mk.valuta}${METOD.includes(metod) ? ` – ${METOD_NAMN[metod]}` : ''}`;
  const { malkurs_lag: lag, malkurs_hog: hog } = sp;
  const spann =
    lag !== undefined && hog !== undefined
      ? `Spann ${svTal(lag, 2)}–${svTal(hog, 2)} ${mk.valuta}`
      : lag !== undefined
        ? `Lågt fall ${svTal(lag, 2)} ${mk.valuta}`
        : hog !== undefined
          ? `Högt fall ${svTal(hog, 2)} ${mk.valuta}`
          : '';
  return `${[forsta, spann].filter(Boolean).join('. ')}.`;
}

/** Värdetillväxten per år ur bedömningen – procent, gärna med komma: { vardetillvaxt } med en decimal, null när
 *  ingen angetts, eller { fel }. Möjlighetstavlan räknar den förväntade avkastningen ur den och målkursen. */
export function vardetillvaxtUr(in_) {
  const v = in_.vardetillvaxt;
  if (v === undefined || v === null || v === '') return null;
  const x = typeof v === 'number' ? v : Number(String(v).replace(/\s/g, '').replace('%', '').replace(',', '.').replace('−', '-'));
  if (!Number.isFinite(x) || x < VARDETILLVAXT_MIN || x > VARDETILLVAXT_MAX)
    return { fel: `Värdetillväxten ska vara procent per år mellan ${VARDETILLVAXT_MIN} och ${VARDETILLVAXT_MAX}, till exempel 8 eller 6,5.` };
  return { vardetillvaxt: Math.round(x * 10) / 10 };
}

export const arTal = (x) => typeof x === 'number' && Number.isFinite(x);
export const runda = (x, d) => Math.round(x * 10 ** d) / 10 ** d;
export const svTal = (x, d = 1) => (x < 0 ? '−' : '') + Math.abs(runda(x, d)).toLocaleString('sv-SE', { maximumFractionDigits: d });

/** Antagandena, utgångsläget och resultatet i en DCF: { antaganden, bas, resultat } eller { fel }. Talen kommer som tal
 *  från sidan /dcf/ (procent för antagandena, miljoner för beloppen); inget räknas om här. */
export function dcfUr(in_) {
  const a = in_.antaganden;
  if (!a || typeof a !== 'object' || Array.isArray(a)) return { fel: 'Antagandena saknas.' };
  const ant = {};
  if (a.version === 2) {
    // Drivarna år 1–10: tio rutor per drivare, ett tal eller tomt (null = som året före).
    ant.version = 2;
    for (const [k, [lo, hi]] of [...Object.entries(DCF_RADER), ...Object.entries(DCF_RADER_VALFRIA)]) {
      const v = a[k];
      if (v === undefined && k in DCF_RADER_VALFRIA) continue;
      if (!Array.isArray(v) || v.length !== 10 || !v.every((x) => x === null || (arTal(x) && x >= lo && x <= hi)))
        return { fel: `Ange ${DCF_RAD_NAMN[k]} år 1–10 som tal mellan ${lo} och ${hi} % – en tom ruta är som året före.` };
      ant[k] = v.map((x) => (x === null ? null : runda(x, 4)));
    }
    // Marginalraden: EBIT (som Excel-modellen) eller EBITA; förvärvsavskrivningarna avdragsgilla eller inte – utan
    // uppgift inte, som i ett aktieförvärv (standard sedan 1 november 2026).
    if (a.drivare !== undefined && a.drivare !== 'ebit' && a.drivare !== 'ebita') return { fel: 'Marginalraden är EBIT eller EBITA.' };
    ant.drivare = a.drivare === 'ebita' ? 'ebita' : 'ebit';
    ant.ppa_avdrag = a.ppa_avdrag === true;
    for (const [k, [lo, hi]] of Object.entries(DCF_KRAV)) {
      const v = a[k];
      if (!arTal(v) || v < lo || v > hi) return { fel: `Ange ${DCF_NAMN[k]} som ett tal mellan ${lo} och ${hi} %.` };
      ant[k] = runda(v, 4);
    }
  } else {
    for (const [k, [lo, hi]] of Object.entries(DCF_AR)) {
      const v = a[k];
      if (!Array.isArray(v) || v.length !== 3 || !v.every((x) => arTal(x) && x >= lo && x <= hi))
        return { fel: `Ange ${DCF_NAMN[k]} år 1–3 som tre tal mellan ${lo} och ${hi} %.` };
      ant[k] = v.map((x) => runda(x, 2));
    }
    for (const [k, [lo, hi]] of Object.entries(DCF_TAL)) {
      const v = a[k];
      if (!arTal(v) || v < lo || v > hi) return { fel: `Ange ${DCF_NAMN[k]} som ett tal mellan ${lo} och ${hi} %.` };
      ant[k] = runda(v, 2);
    }
  }
  if (ant.g >= ant.avkastningskrav) return { fel: 'Den eviga tillväxten ska vara lägre än avkastningskravet.' };
  const terminal = Number(a.terminal);
  if (terminal !== 1 && terminal !== 2) return { fel: 'Terminalvärdet räknas med metod 1 eller 2.' };
  ant.terminal = terminal;
  if (a.terminal_roic === undefined || a.terminal_roic === null || a.terminal_roic === '') ant.terminal_roic = null;
  else if (!arTal(a.terminal_roic) || a.terminal_roic < 1 || a.terminal_roic > 200) return { fel: 'ROIC i terminalperioden ska vara mellan 1 och 200 %.' };
  else ant.terminal_roic = runda(a.terminal_roic, 2);
  ant.mitt_ar = a.mitt_ar === true || a.mitt_ar === 'true';

  const b = in_.bas;
  if (!b || typeof b !== 'object' || Array.isArray(b)) return { fel: 'Utgångsläget saknas.' };
  const ar = Number(b.ar);
  if (!Number.isInteger(ar) || ar < 1990 || ar > 2100) return { fel: 'Ange senaste helåret (t.ex. 2025).' };
  const bas = { ar };
  for (const [k, villkor, namn] of [
    ['omsattning', (x) => x > 0 && x < 1e9, 'omsättningen'],
    ['rorelsekapital', (x) => Math.abs(x) < 1e9, 'rörelsekapitalet'],
    ['nettoskuld', (x) => Math.abs(x) < 1e9, 'nettoskulden'],
    ['aktier', (x) => x > 0 && x < 1e6, 'antalet aktier'],
    ['kurs', (x) => x > 0 && x < 1e7, 'kursen'],
    ['fx', (x) => x > 0 && x < 1e6, 'valutakvoten'],
  ]) {
    if (!arTal(b[k]) || !villkor(b[k])) return { fel: `Utgångsläget: ${namn} saknas eller är orimlig.` };
    bas[k] = runda(b[k], k === 'fx' ? 6 : 4);
  }
  if (b.investerat !== undefined && b.investerat !== null) {
    if (!arTal(b.investerat) || Math.abs(b.investerat) >= 1e9) return { fel: 'Utgångsläget: det investerade kapitalet är orimligt.' };
    bas.investerat = runda(b.investerat, 4);
  } else bas.investerat = null;
  for (const k of ['rapportvaluta', 'kursvaluta']) {
    const v = text(b[k], 3).toUpperCase();
    if (!VALUTA.test(v)) return { fel: 'Utgångsläget: valutan saknas (SEK, EUR, USD …).' };
    bas[k] = v;
  }
  bas.kalla = b.kalla === 'egen' ? 'egen' : 'borsdata';
  if (text(b.period, 20)) bas.period = text(b.period, 20);
  // Helårets slut och värderingsdagen – nettoskuldens balansdag, inom året efter helåret; null = helårets slut.
  if (b.slut !== undefined && b.slut !== null) {
    if (!ISO_DAG.test(String(b.slut))) return { fel: 'Utgångsläget: helårets slut skrivs ÅÅÅÅ-MM-DD.' };
    bas.slut = String(b.slut);
  }
  if (b.dag !== undefined) {
    if (b.dag === null || b.dag === '') bas.dag = null;
    else {
      const dag = String(b.dag);
      const dagar = bas.slut ? (Date.parse(`${dag}T00:00:00Z`) - Date.parse(`${bas.slut}T00:00:00Z`)) / 86400000 : 0;
      if (!ISO_DAG.test(dag) || !Number.isFinite(dagar) || dagar < 0 || dagar > 366) return { fel: 'Värderingsdagen ska ligga inom året efter helåret (ÅÅÅÅ-MM-DD).' };
      bas.dag = dag;
    }
  }
  for (const [k, villkor, namn] of [
    ['nettoskuld0', (x) => Math.abs(x) < 1e9, 'nettoskulden vid helåret'],
    ['ppa0', (x) => x >= 0 && x < 1e9, 'förvärvsavskrivningarna'],
  ]) {
    if (b[k] === undefined || b[k] === null) continue;
    if (!arTal(b[k]) || !villkor(b[k])) return { fel: `Utgångsläget: ${namn} är orimliga.` };
    bas[k] = runda(b[k], 4);
  }
  // Förvärvsavskrivningarna åren före senaste helåret (EBITA-historiken): { "2024": 98.2 }, högst tolv år bakåt.
  if (b.ppa_hist !== undefined && b.ppa_hist !== null) {
    if (typeof b.ppa_hist !== 'object' || Array.isArray(b.ppa_hist)) return { fel: 'Förvärvsavskrivningarna åren före ska vara belopp i miljoner per år.' };
    const ph = {};
    for (const [k, v] of Object.entries(b.ppa_hist)) {
      const a_ = Number(k);
      if (!/^\d{4}$/.test(k) || a_ >= ar || a_ < ar - 12) return { fel: 'Förvärvsavskrivningarna åren före gäller de tolv åren före senaste helåret.' };
      if (!arTal(v) || v < 0 || v >= 1e9) return { fel: 'Utgångsläget: förvärvsavskrivningarna åren före är orimliga.' };
      if (v > 0) ph[k] = runda(v, 4);
    }
    if (Object.keys(ph).length) bas.ppa_hist = ph;
  }
  if (b.brygga !== undefined && b.brygga !== null) {
    if (typeof b.brygga !== 'object' || Array.isArray(b.brygga)) return { fel: 'Bryggan till aktievärdet ska vara belopp i miljoner.' };
    const br = {};
    for (const [k, [lo, hi]] of Object.entries(DCF_BRYGGA)) {
      const v = b.brygga[k];
      if (v === undefined || v === null || v === 0) continue;
      if (!arTal(v) || v < lo || v > hi) return { fel: `Bryggan: ${k === 'ovrigt' ? 'övrigt' : k} ska vara ett belopp i miljoner${lo === 0 ? ' (positivt)' : ''}.` };
      br[k] = runda(v, 4);
    }
    if (Object.keys(br).length) bas.brygga = br;
  }
  // Utfallet senaste helåret (drivarna i procent, det år 1 fylls från) och balansräkningen – sparade så att DCF:n går att
  // räkna om likadant. Båda frivilliga; okända nycklar tas inte med.
  if (b.utfall !== undefined && b.utfall !== null) {
    if (typeof b.utfall !== 'object' || Array.isArray(b.utfall)) return { fel: 'Utgångsläget: utfallet ska vara drivarna i procent.' };
    const u = {};
    for (const k of [...Object.keys(DCF_RADER), ...Object.keys(DCF_RADER_VALFRIA)]) {
      const v = b.utfall[k];
      if (v === undefined || v === null) continue;
      if (!arTal(v) || Math.abs(v) >= 1e4) return { fel: `Utgångsläget: utfallet för ${DCF_RAD_NAMN[k]} är orimligt.` };
      u[k] = runda(v, 4);
    }
    if (Object.keys(u).length) bas.utfall = u;
  }
  if (b.balans !== undefined && b.balans !== null) {
    if (typeof b.balans !== 'object' || Array.isArray(b.balans) || !DCF_BALANS.every((k) => arTal(b.balans[k]) && Math.abs(b.balans[k]) < 1e9))
      return { fel: 'Utgångsläget: balansräkningen saknar ett tal (kassa, skulder, tillgångar, eget kapital).' };
    bas.balans = Object.fromEntries(DCF_BALANS.map((k) => [k, runda(b.balans[k], 4)]));
  }

  const r = in_.resultat && typeof in_.resultat === 'object' ? in_.resultat : {};
  if (!arTal(r.varde)) return { fel: 'Värdet saknas – räkna om modellen innan den sparas.' };
  const resultat = { varde: runda(r.varde, 2) };
  for (const [k, d] of [['uppsida', 1], ['wacc', 2], ['irr', 2], ['tv_andel', 1]]) if (arTal(r[k])) resultat[k] = runda(r[k], d);
  return { antaganden: ant, bas, resultat };
}

export const otillatenHtml = (s) => /<(script|style|iframe)|<[a-z][^>]*\son[a-z]+\s*=/i.test(s) || /\]\(\s*data:|src\s*=\s*["']?\s*data:/i.test(s);

/** Markeringarna från en sida: { sida, titel, markeringar } eller { fel }. Samma markering två gånger i ett inlägg –
 *  den sista gäller (sidan slår ihop dem innan den skickar). */
export function markeringarUr(in_) {
  const sida = typeof in_.sida === 'string' ? in_.sida.trim() : '';
  if (!SIDA.test(sida) || sida.includes('//')) return { fel: 'Sidan med markeringarna saknas eller är ogiltig.' };
  const titel = text(in_.titel, 200);
  if (!titel) return { fel: 'Sidans titel saknas.' };
  const lista = Array.isArray(in_.markeringar) ? in_.markeringar : [];
  if (!lista.length) return { fel: 'Inga markeringar att spara.' };
  if (lista.length > MARKERINGAR_MAX) return { fel: `Högst ${MARKERINGAR_MAX} markeringar åt gången.` };
  const omgivning = (v, slut) => {
    if (typeof v !== 'string') return '';
    const s = v.replace(/\s+/g, ' ');
    return (slut ? s.slice(-OMGIVNING_MAX) : s.slice(0, OMGIVNING_MAX)).trim();
  };
  const per = new Map();
  for (const m of lista) {
    if (!m || typeof m !== 'object' || Array.isArray(m)) return { fel: 'En markering gick inte att läsa.' };
    if (!MARKERING_ID.test(m.id || '')) return { fel: 'En markering saknar id.' };
    if (!ANDRING_ID.test(m.andring || '')) return { fel: 'En markering saknar ändringens id.' };
    const citat = typeof m.citat === 'string' ? m.citat.replace(/\s+/g, ' ').trim() : '';
    if (!citat) return { fel: 'En markering saknar den markerade texten.' };
    if (citat.length > CITAT_MAX) return { fel: `Markera högst ${CITAT_MAX} tecken åt gången.` };
    const x = { id: m.id, andring: m.andring };
    if (m.borttagen === true || m.borttagen === 'true') {
      x.borttagen = true;
      x.citat = citat;
    } else {
      if (!FARG.includes(m.farg)) return { fel: 'Färgen ska vara gul, grön eller röd.' };
      x.farg = m.farg;
      x.citat = citat;
      const fore = omgivning(m.fore, true);
      const efter = omgivning(m.efter, false);
      if (fore) x.fore = fore;
      if (efter) x.efter = efter;
      const rubrik = text(m.rubrik, 200);
      if (rubrik) x.rubrik = rubrik;
      const kommentar = text(m.kommentar, KOMMENTAR_MAX + 1);
      if (kommentar.length > KOMMENTAR_MAX) return { fel: `Kommentaren är för lång – högst ${KOMMENTAR_MAX} tecken.` };
      if (kommentar && otillatenHtml(kommentar)) return { fel: 'Kommentaren innehåller HTML som sajten inte visar (skript, stilar eller händelseattribut).' };
      if (kommentar) x.kommentar = kommentar;
      // Avgörande för caset (sedan 9 november 2026): ◆ i kommentarrutan, oberoende av färgen.
      if (m.avgorande === true || m.avgorande === 'true') x.avgorande = true;
      // Bolaget markeringen hör till (sidan gissar det ur rubriken; jag kan ändra det i kommentarrutan) – högst tre id:n.
      if (Array.isArray(m.bolag)) {
        const bolag = [...new Set(m.bolag.filter((b) => typeof b === 'string' && BOLAG_ID.test(b)))].slice(0, 3);
        if (bolag.length) x.bolag = bolag;
      }
    }
    per.set(x.id, x);
  }
  return { sida, titel, markeringar: [...per.values()] };
}

/** Inläggets text för markeringarna: en rad per markering – färgen, början av den markerade texten och kommentaren. */
export function markeringarText(titel, lista) {
  const kort = (s, n = 160) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
  const rader = lista.map((x) =>
    x.borttagen
      ? `- Tog bort markeringen ”${kort(x.citat)}”`
      : `- ${FARG_NAMN[x.farg]}${x.avgorande ? ', avgörande' : ''}${x.bolag ? ` (${x.bolag.join(', ')})` : ''}: ”${kort(x.citat)}”${x.kommentar ? ` – ${x.kommentar.replace(/\s*\n\s*/g, ' ')}` : ''}`,
  );
  return `Markeringar – ${titel}\n\n${rader.join('\n')}`;
}

/** Det jag sparar (typ sparat): { sparat, slag, sida, ankare, url, titel, rubrik, utdrag, kommentar, tema, manadsbrev },
 *  { sparat, borttagen: true } när posten tas bort, eller { fel }. Platsen på sajten är sidan och ankaret – svarets id i
 *  sparringen, markeringens id eller ingenting för en hel sida; en länk är adressen utanför sajten. */
export function sparatUr(in_) {
  const id = typeof in_.sparat === 'string' ? in_.sparat.trim() : '';
  if (!SPARAT_ID.test(id)) return { fel: 'Det sparades id saknas eller är ogiltigt.' };
  const titel0 = text(in_.titel, 200).replace(/\s*\n\s*/g, ' ');
  if (in_.borttagen === true || in_.borttagen === 'true') return { sparat: id, borttagen: true, ...(titel0 ? { titel: titel0 } : {}) };
  const slag = in_.slag;
  if (!SPARAT_SLAG.includes(slag)) return { fel: 'Ange vad som sparas: ett sparringsvar, en markerad text, en sida, en länk eller en anteckning.' };
  const x = { sparat: id, slag };
  if (slag === 'sparring' || slag === 'markering' || slag === 'sida') {
    const sida = typeof in_.sida === 'string' ? in_.sida.trim() : '';
    if (!SIDA.test(sida) || sida.includes('//')) return { fel: 'Sidan saknas eller är ogiltig.' };
    x.sida = sida;
    const ankare = typeof in_.ankare === 'string' ? in_.ankare.trim() : '';
    if (ankare && !ANKARE.test(ankare)) return { fel: 'Platsen på sidan är ogiltig.' };
    if (!ankare && slag !== 'sida') return { fel: slag === 'sparring' ? 'Ange svaret som sparas.' : 'Ange markeringen som sparas.' };
    if (ankare) x.ankare = ankare;
  }
  let adress = null;
  if (slag === 'lank') {
    const u = typeof in_.url === 'string' ? in_.url.trim() : '';
    try {
      adress = u.length <= URL_MAX ? new URL(u) : null;
    } catch {
      adress = null;
    }
    if (!adress || !/^https?:$/.test(adress.protocol) || !adress.hostname.includes('.')) return { fel: 'Länken ska vara en adress som börjar med https:// (eller http://).' };
    x.url = adress.href;
  }
  const kommentar = text(in_.kommentar, KOMMENTAR_MAX + 1);
  if (kommentar.length > KOMMENTAR_MAX) return { fel: `Kommentaren är för lång – högst ${KOMMENTAR_MAX} tecken.` };
  if (kommentar && otillatenHtml(kommentar)) return { fel: 'Kommentaren innehåller HTML som sajten inte visar (skript, stilar eller händelseattribut).' };
  if (slag === 'anteckning' && !kommentar) return { fel: 'Skriv anteckningen.' };
  // Titeln: den som skickas, annars – för en länk – adressens värd och – för en anteckning – dess första rad.
  let titel = titel0;
  if (!titel && adress) titel = adress.hostname.replace(/^www\./, '');
  if (!titel && slag === 'anteckning') {
    const forsta = kommentar.split('\n')[0].trim();
    titel = forsta.length > 120 ? `${forsta.slice(0, 119).trimEnd()}…` : forsta;
  }
  if (!titel) return { fel: 'Titeln saknas.' };
  x.titel = titel;
  const rubrik = text(in_.rubrik, 200).replace(/\s*\n\s*/g, ' ');
  if (rubrik) x.rubrik = rubrik;
  const utdrag = typeof in_.utdrag === 'string' ? in_.utdrag.replace(/\s+/g, ' ').trim() : '';
  const max = slag === 'lank' ? LANK_CITAT_MAX : UTDRAG_MAX;
  if (utdrag.length > max)
    return { fel: slag === 'lank' ? `Citatet ska vara kort – högst ${LANK_CITAT_MAX} tecken; resten skriver du med egna ord i kommentaren.` : `Utdraget är för långt – högst ${UTDRAG_MAX} tecken.` };
  if (utdrag && otillatenHtml(utdrag)) return { fel: 'Utdraget innehåller HTML som sajten inte visar (skript, stilar eller händelseattribut).' };
  if (utdrag) x.utdrag = utdrag;
  if (kommentar) x.kommentar = kommentar;
  const tema = text(in_.tema, 120).replace(/\s*\n\s*/g, ' ');
  if (tema) x.tema = tema;
  // Att skriva om: något jag vill skriva eller tänka vidare om – ett månadsbrev, ett mail eller ett blogginlägg. Det
  // gamla fältet manadsbrev (till och med 3 november 2026) tas emot och blir skriva.
  x.skriva = [in_.skriva, in_.manadsbrev].some((v) => v === true || v === 'true');
  return x;
}

/** Inläggets text för det sparade: vad och varifrån, och min kommentar – eller att posten togs bort. */
export function sparatText(x) {
  if (x.borttagen) return `Tog bort ur Sparat${x.titel ? `: ${x.titel}` : ''}`;
  const vad = `${SPARAT_SLAG_NAMN[x.slag]}: ${x.titel}${x.url ? ` (${x.url})` : ''}${x.skriva ? ' – att skriva om' : ''}`;
  return x.kommentar ? `${vad}\n\n${x.kommentar}` : vad;
}

/** Kontrollerar och bygger inlägget ur formulärets fält. Returnerar { data, kropp } eller { fel }. */
// En sparad simulering (typ simulering, sidan /portfoljsimulering/): scenariots namn, målvikterna per bolag (procent),
// dagens vikter när den sparades (nu – för skuggportföljen), resten (kassan), de nya bolagen som lagts in för hand,
// inställningarna och sammanfattningen. Allt kontrolleras här – sidan skickar bara tal och id:n.
export const SIM_BOLAG_MAX = 150;
export const SIM_NYA_MAX = 20;
export const SIM_ADV_BAS = ['20', '60', 'lagsta'];
export const SIM_ORDNING = ['salj-forst', 'parallellt'];
export const SIM_NYCKEL = /^[a-z0-9_]{1,30}$/;
export const arProcent = (x) => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 100;
export const arPositivt = (x, max = 1e12) => typeof x === 'number' && Number.isFinite(x) && x > 0 && x < max;

export function viktKarta(v, namn) {
  if (v === undefined || v === null) return { karta: null };
  if (typeof v !== 'object' || Array.isArray(v)) return { fel: `${namn} ska vara vikter per bolag.` };
  const ut = {};
  const poster = Object.entries(v);
  if (poster.length > SIM_BOLAG_MAX) return { fel: `${namn}: högst ${SIM_BOLAG_MAX} bolag.` };
  for (const [id, x] of poster) {
    if (!BOLAG_ID.test(id)) return { fel: `${namn}: okänt bolags-id (${String(id).slice(0, 40)}).` };
    if (!arProcent(x)) return { fel: `${namn}: vikten för ${id} ska vara procent (0–100).` };
    if (x > 0) ut[id] = runda(x, 2);
  }
  const summa = Object.values(ut).reduce((a, b) => a + b, 0);
  if (summa > 100.5) return { fel: `${namn} summerar till mer än 100 %.` };
  return { karta: ut };
}

export function simuleringUr(in_) {
  const namn = text(in_.namn, 121);
  if (!namn) return { fel: 'Ge simuleringen ett namn.' };
  if (namn.length > 120) return { fel: 'Namnet får vara högst 120 tecken.' };
  const v = viktKarta(in_.vikter, 'Målvikterna');
  if (v.fel) return { fel: v.fel };
  if (!v.karta || !Object.keys(v.karta).length) return { fel: 'Målvikterna saknas.' };
  const nu = viktKarta(in_.nu, 'Dagens vikter');
  if (nu.fel) return { fel: nu.fel };
  const ut = { namn, vikter: v.karta };
  if (nu.karta) ut.nu = nu.karta;
  if (in_.rest !== undefined && in_.rest !== null) {
    if (!arProcent(in_.rest)) return { fel: 'Kassan ska vara procent (0–100).' };
    ut.rest = runda(in_.rest, 2);
  }
  if (in_.nya !== undefined && in_.nya !== null) {
    if (!Array.isArray(in_.nya)) return { fel: 'De nya bolagen ska vara en lista.' };
    if (in_.nya.length > SIM_NYA_MAX) return { fel: `Högst ${SIM_NYA_MAX} nya bolag i en simulering.` };
    const nya = [];
    for (const n of in_.nya) {
      if (!n || typeof n !== 'object' || Array.isArray(n)) return { fel: 'Ett nytt bolag gick inte att läsa.' };
      if (!BOLAG_ID.test(n.id || '')) return { fel: 'Ett nytt bolag saknar id.' };
      const nn = text(n.namn, 120);
      if (!nn) return { fel: `Det nya bolaget ${n.id} saknar namn.` };
      const x = { id: n.id, namn: nn };
      if (n.ticker !== undefined && n.ticker !== null && n.ticker !== '') {
        const t = text(n.ticker, 20).toUpperCase().replace(/\s+/g, '-');
        if (!TICKER.test(t)) return { fel: `Tickern för ${nn} skrivs som på Yahoo Finance, till exempel KAR.ST eller MSFT.` };
        x.ticker = t;
      }
      for (const k of ['sektor', 'land']) if (text(n[k], 80)) x[k] = text(n[k], 80);
      if (n.valuta !== undefined && n.valuta !== null && n.valuta !== '') {
        if (!VALUTA.test(String(n.valuta).toUpperCase())) return { fel: `Valutan för ${nn} ska vara en valutakod (SEK, EUR, USD …).` };
        x.valuta = String(n.valuta).toUpperCase();
      }
      for (const k of ['kurs', 'malkurs', 'adv_msek', 'borsvarde_msek', 'vol']) {
        if (n[k] === undefined || n[k] === null || n[k] === '') continue;
        if (!arPositivt(n[k])) return { fel: `${nn}: ${k} ska vara ett positivt tal.` };
        x[k] = n[k];
      }
      for (const k of ['overtygelse', 'risk_reward']) {
        if (n[k] === undefined || n[k] === null || n[k] === '') continue;
        if (!Number.isInteger(n[k]) || n[k] < 1 || n[k] > 5) return { fel: `${nn}: ${k === 'overtygelse' ? 'övertygelsen' : 'risk/reward'} ska vara 1–5.` };
        x[k] = n[k];
      }
      nya.push(x);
    }
    if (nya.length) ut.nya = nya;
  }
  const i = in_.installningar;
  if (i !== undefined && i !== null) {
    if (typeof i !== 'object' || Array.isArray(i)) return { fel: 'Inställningarna gick inte att läsa.' };
    const x = {};
    if (i.storlek_msek !== undefined && i.storlek_msek !== null) {
      if (!arPositivt(i.storlek_msek, 1e7)) return { fel: 'Portföljens storlek ska vara miljoner kronor.' };
      x.storlek_msek = runda(i.storlek_msek, 1);
    }
    // Vilket värde storleken är: den faktiska portföljens (antal × kurs) eller ett eget, ifyllt på sidan.
    if (i.varde !== undefined && i.varde !== null) {
      if (!['faktiskt', 'eget'].includes(i.varde)) return { fel: 'Värdet ska vara faktiskt eller eget.' };
      x.varde = i.varde;
    }
    if (i.deltagande !== undefined && i.deltagande !== null) {
      if (!arPositivt(i.deltagande, 100.0001)) return { fel: 'Andelen av dagsvolymen ska vara procent (över 0, högst 100).' };
      x.deltagande = i.deltagande;
    }
    if (i.adv_bas !== undefined && i.adv_bas !== null) {
      if (!SIM_ADV_BAS.includes(String(i.adv_bas))) return { fel: 'Dagsvolymen ska vara 20, 60 eller lagsta.' };
      x.adv_bas = String(i.adv_bas);
    }
    if (i.ordning !== undefined && i.ordning !== null) {
      if (!SIM_ORDNING.includes(i.ordning)) return { fel: 'Ordningen ska vara salj-forst eller parallellt.' };
      x.ordning = i.ordning;
    }
    if (Object.keys(x).length) ut.installningar = x;
  }
  const sm = in_.sammanfattning;
  if (sm !== undefined && sm !== null) {
    if (typeof sm !== 'object' || Array.isArray(sm)) return { fel: 'Sammanfattningen gick inte att läsa.' };
    const x = {};
    for (const [k, val] of Object.entries(sm).slice(0, 20)) {
      if (!SIM_NYCKEL.test(k)) continue;
      if (val === null) x[k] = null;
      else if (typeof val === 'number' && Number.isFinite(val) && Math.abs(val) < 1e9) x[k] = runda(val, 2);
    }
    if (Object.keys(x).length) ut.sammanfattning = x;
  }
  return ut;
}
