// Noterat – Workern: Inlägget: byggInlagg kontrollerar det som skickats och gör YAML-huvudet och texten för varje typ av inlägg i
// dagboken; filnamnet och filen.
// Ingången och vägvalet står i worker/index.js.

import YAML from 'yaml';
import {
  ANLEDNING,
  ANTECKNING_ID,
  ANTECKNING_LANG,
  ANTECKNING_SORT,
  ANTECKNING_SORT_NAMN,
  BEDOMNING,
  BEDOMNING_NAMN,
  BESKED,
  BESKED_NAMN,
  BESLUT_ID,
  BOLAG_ID,
  DAGBOK_ID,
  DATABANK_BESKED,
  DATABANK_BESKED_NAMN,
  DATABANK_LANG,
  DATABANK_UTKAST,
  DATUM,
  DOM,
  EFFEKT,
  FORSLAG_ID,
  HORISONT,
  IDEKALLA,
  IDE_DOM,
  IDE_ID,
  IDE_SKAL,
  IDE_SKAL_NAMN,
  IDE_TICKER,
  INLAGG_ID,
  KORG,
  LANG,
  LARDOM_MAX,
  LIST_ID,
  MANADER,
  MARKNING,
  METOD,
  NIVA,
  NIVA_NAMN,
  PRIORITET_NAMN,
  PUNKT,
  RAPPORT_ID,
  RIKTNING,
  RISK_REWARD_FRAN,
  ROLL,
  ROLL_TILL,
  SIGNAL_ID,
  SPARRING_BESKED,
  SPARRING_BESKED_NAMN,
  SPARRING_ID,
  STEG,
  TESEN,
  TEXT_BESKED,
  TEXT_BESKED_NAMN,
  TEXT_ID,
  TICKER,
  TROTS_MOT,
  TYPER,
  VAL,
  VALUTA,
  VARFOR,
  VARFOR_NAMN,
  VECKA,
  arFlytt,
  arSnabb,
  taggLista,
} from './gemensamt.js';
import {
  arTal,
  dcfUr,
  malkursText,
  malkursUr,
  markeringarText,
  markeringarUr,
  simuleringUr,
  spannUr,
  sparatText,
  sparatUr,
  svTal,
  text,
  vardetillvaxtUr,
} from './inlaggsdelar.js';

export function byggInlagg(in_, tid) {
  const typ = in_.typ;
  if (!TYPER.includes(typ)) return { fel: 'Okänd typ av inlägg.' };
  // En anteckning läses med ett tecken över gränsen, så att en för lång anteckning ger ett besked i stället för att kortas.
  let kropp = text(in_.text, typ === 'databank' ? DATABANK_LANG : typ === 'anteckning' ? ANTECKNING_LANG + 1 : LANG);
  // Veckoplanen och avbockningen får sin text ur punkterna när ingen skrivits.
  if (!kropp && typ === 'veckoplan') {
    const rader = (lista) => (Array.isArray(lista) ? lista.map((x) => text(x, 300)).filter(Boolean) : []);
    kropp = [...rader(in_.mal).map((x) => `- [ ] ${x}`), ...rader(in_.gora).map((x) => `- [ ] ${x}`)].join('\n');
  }
  if (!kropp && typ === 'avbock') kropp = text(in_.klart, 300) ? `${in_.angrad ? 'Ångrat' : 'Klart'}: ${text(in_.klart, 300)}` : '';
  // Kompletteringen får sin text ur fälten när ingen kommentar skrivits.
  if (!kropp && typ === 'komplettering') {
    const delar = [];
    if (in_.overtygelse) delar.push(`Övertygelse ${in_.overtygelse}`);
    if (in_.risk_reward) delar.push(`Risk/reward ${in_.risk_reward}`);
    if (VARFOR.includes(in_.varfor)) delar.push(`Varför nu: ${VARFOR_NAMN[in_.varfor]}`);
    if (taggLista(in_.vardedrivare).length) delar.push(`Värdedrivare: ${taggLista(in_.vardedrivare).join(', ')}`);
    if (text(in_.forvantan)) delar.push(`Det här ska hända: ${text(in_.forvantan)}${DATUM.test(in_.forvantan_datum || '') ? ` (senast ${in_.forvantan_datum})` : ''}`);
    if (text(in_.fel_om)) delar.push(`Jag har fel om: ${text(in_.fel_om)}`);
    if (text(in_.da)) delar.push(`Då gör jag: ${text(in_.da)}`);
    const mk = malkursUr(in_);
    if (mk && !mk.fel) delar.push(`Målkurs ${String(mk.malkurs).replace('.', ',')} ${mk.valuta}`);
    if (text(in_.premortem, 4000)) delar.push(`Pre-mortem: ${text(in_.premortem, 4000)}`);
    kropp = delar.join('\n');
  }
  // Bedömningen får sin text ur fälten när ingen kommentar skrivits.
  if (!kropp && typ === 'bedomning') {
    const delar = [];
    if (in_.overtygelse) delar.push(`Övertygelse ${in_.overtygelse}`);
    if (in_.risk_reward) delar.push(`Risk/reward ${in_.risk_reward}`);
    if (KORG.includes(in_.korg)) delar.push(`Korg: ${in_.korg}`);
    if (taggLista(in_.vardedrivare).length) delar.push(`Värdedrivare: ${taggLista(in_.vardedrivare).join(', ')}`);
    if (taggLista(in_.faktorer).length) delar.push(`Faktorer: ${taggLista(in_.faktorer).join(', ')}`);
    const vt = vardetillvaxtUr(in_);
    if (vt && !vt.fel) delar.push(`Värdetillväxt ${String(vt.vardetillvaxt).replace('.', ',')} % per år`);
    const mkB = malkursUr(in_);
    if (mkB && !mkB.fel) delar.push(`Målkurs ${String(mkB.malkurs).replace('.', ',')} ${mkB.valuta}`);
    kropp = delar.join(' · ');
  }
  // DCF:n får sin text ur värdet och antagandena när ingen kommentar skrivits.
  if (!kropp && typ === 'dcf') {
    const x = dcfUr(in_);
    if (x.fel) return { fel: x.fel };
    const { antaganden: a, bas: b, resultat: r } = x;
    const mk = malkursUr(in_);
    // Drivarna år 1–10 i korthet: en tom ruta är som året före, år 1 som utfallet.
    const fylld = (rad, start) => {
      let f = start;
      return rad.map((v) => (v === null ? f : (f = v)));
    };
    const snitt = (v) => v.reduce((s, y) => s + y, 0) / v.length;
    const t = a.version === 2 ? fylld(a.tillvaxt, b.utfall?.tillvaxt ?? 0) : null;
    // Med EBITA som drivare fylls år 1 från EBIT-marginalen plus förvärvsavskrivningarna senaste helåret.
    const ebita = a.drivare === 'ebita';
    const ppa0 = b.ppa0 && b.omsattning > 0 ? (b.ppa0 / b.omsattning) * 100 : (b.utfall?.ppa ?? 0);
    const m = a.version === 2 ? fylld(a.marginal, (b.utfall?.marginal ?? 0) + (ebita ? ppa0 : 0)) : null;
    const perDag = b.dag && b.slut && b.dag > b.slut ? ` per ${Number(b.dag.slice(8, 10))} ${MANADER[Number(b.dag.slice(5, 7)) - 1]} ${b.dag.slice(0, 4)}` : '';
    kropp =
      `DCF: ${svTal(r.varde, 2)} ${b.kursvaluta} per aktie${perDag} (kurs ${svTal(b.kurs, 2)}${arTal(r.uppsida) ? `, ${r.uppsida > 0 ? '+' : ''}${svTal(r.uppsida)} %` : ''}). ` +
      (t && m
        ? `Tillväxt i snitt ${svTal(snitt(t.slice(0, 5)))} % år 1–5 och ${svTal(snitt(t.slice(5)))} % år 6–10; ${ebita ? 'EBITA' : 'EBIT'}-marginal ${svTal(m[0])} % år 1 och ${svTal(m[9])} % år 10; `
        : `Tillväxt ${a.tillvaxt.map((v) => svTal(v)).join('/')} %, sedan ${svTal(a.tillvaxt_mellan)} %; EBIT-marginal ${a.marginal.map((v) => svTal(v)).join('/')} %, sedan ${svTal(a.marginal_mellan)} %; `) +
      `avkastningskrav ${svTal(a.avkastningskrav)} %, g ${svTal(a.g)} %.` +
      (mk && !mk.fel ? ` Målkurs ${svTal(mk.malkurs, 2)} ${mk.valuta}.` : '');
  }
  // Beskedet om ett förslag: ändrat kräver min lydelse; godkänt, avvisat och ångrat får sin text ur beskedet och
  // förslagets rubrik när ingen kommentar skrivits.
  if (!kropp && typ === 'forslag') {
    if (!FORSLAG_ID.test(in_.forslag || '')) return { fel: 'Ange förslaget (F1, F2 …).' };
    if (!BESKED.includes(in_.besked)) return { fel: 'Ange beskedet: godkänt, ändrat, avvisat eller ångrat.' };
    if (in_.besked === 'andrat') return { fel: 'Skriv din lydelse – den ersätter förslagets formulering.' };
    kropp = `${BESKED_NAMN[in_.besked]}: ${in_.forslag}${text(in_.titel, 200) ? ` – ${text(in_.titel, 200)}` : ''}`;
  }
  // Avbockningen av ett sparringsvar får sin text ur beskedet och svarets rubrik när ingen kommentar skrivits.
  if (!kropp && typ === 'sparring') {
    if (!SPARRING_ID.test(in_.svar || '')) return { fel: 'Ange svaret i sparringen.' };
    if (!SPARRING_BESKED.includes(in_.besked)) return { fel: 'Ange beskedet: läst eller oläst.' };
    kropp = `${SPARRING_BESKED_NAMN[in_.besked]}: ${in_.svar}${text(in_.titel, 200) ? ` – ${text(in_.titel, 200)}` : ''}`;
  }
  // Beskedet om en text: den slutliga versionen är texten (mina ord), och för en text som inte ska skickas mitt skäl;
  // utan text – och alltid för tillbaka till utkast – blir beskedet och titeln texten.
  let slutlig = false;
  if (typ === 'text') {
    if (!TEXT_ID.test(in_.avser || '')) return { fel: 'Ange texten (dess id i texter/).' };
    if (!TEXT_BESKED.includes(in_.besked)) return { fel: 'Ange beskedet: skickat, publicerat, skickas inte eller tillbaka till utkast.' };
    slutlig = Boolean(kropp) && (in_.besked === 'skickad' || in_.besked === 'publicerad');
    if (!kropp || in_.besked === 'utkast') kropp = `${TEXT_BESKED_NAMN[in_.besked]}: ${text(in_.titel, 200) || in_.avser}`;
  }
  // Analysdatabanken: en version och ett godkännande har alltid analysen som text; en strykning och en uppföljning får
  // beskedet som text när jag inte skrivit något.
  if (typ === 'databank') {
    if (!DATABANK_BESKED.includes(in_.besked)) return { fel: 'Ange beskedet: ny version, godkänd, läggs inte i banken eller uppföljt.' };
    if (in_.besked === 'uppfoljd' ? !DAGBOK_ID.test(in_.avser || '') : !DATABANK_UTKAST.test(in_.avser || '')) return { fel: in_.besked === 'uppfoljd' ? 'Ange avfärdandet som följs upp (inläggets id).' : 'Ange utkastet analysen bygger på (dess id i analysdatabank/utkast/).' };
    if ((in_.besked === 'version' || in_.besked === 'godkand') && !kropp) return { fel: 'Analysen saknas – texten är hela analysen.' };
    if (!kropp) kropp = `${DATABANK_BESKED_NAMN[in_.besked]}: ${text(in_.titel, 200) || in_.avser}`;
  }
  // Avbockningen av en rapport får sin text ur beskedet och rapportens namn när ingen kommentar skrivits.
  if (!kropp && typ === 'rapport') {
    if (!RAPPORT_ID.test(in_.rapport || '')) return { fel: 'Ange rapporten.' };
    if (!SPARRING_BESKED.includes(in_.besked)) return { fel: 'Ange beskedet: läst eller oläst.' };
    kropp = `${SPARRING_BESKED_NAMN[in_.besked]}: ${text(in_.titel, 200) || in_.rapport}`;
  }
  // Domen över en idé (idégenereringen): utan egna ord blir texten domen, bolaget och skälet – och utan_ord.
  let ideUtanOrd = false;
  if (typ === 'ide') {
    if (!IDE_ID.test(in_.ide || '')) return { fel: 'Ange körningen idén står i.' };
    if (!IDE_TICKER.test(in_.ide_ticker || '')) return { fel: 'Ange bolagets ticker som den står i körningen.' };
    if (!IDE_DOM.includes(in_.ide_dom)) return { fel: 'Domen över en idé är nej eller ångrat.' };
    if (in_.ide_skal !== undefined && in_.ide_skal !== null && in_.ide_skal !== '' && !IDE_SKAL.includes(in_.ide_skal)) return { fel: 'Okänt skäl.' };
    if (in_.ide_dom === 'nej' && !kropp && !IDE_SKAL.includes(in_.ide_skal)) return { fel: 'Ett nej behöver ett skäl – välj ett eller skriv varför.' };
    if (!kropp) {
      ideUtanOrd = true;
      const namn = text(in_.ide_namn, 120) || in_.ide_ticker;
      kropp = in_.ide_dom === 'nej' ? `Nej till idén ${namn}: ${IDE_SKAL_NAMN[in_.ide_skal]}.` : `Nejet till idén ${namn} ångrat.`;
    }
  }
  // En målkurs satt direkt får sin text ur talen när ingen kommentar skrivits.
  if (!kropp && typ === 'malkurs') {
    const mk = malkursUr(in_);
    if (!mk) return { fel: 'Ange målkursen.' };
    if (mk.fel) return { fel: mk.fel };
    const sp = spannUr(in_, mk);
    if (sp.fel) return { fel: sp.fel };
    kropp = malkursText(mk, sp, in_.metod);
  }
  // Simuleringen får sin text ur namnet och vikterna när ingen kommentar skrivits.
  let sim = null;
  if (typ === 'simulering') {
    sim = simuleringUr(in_);
    if (sim.fel) return { fel: sim.fel };
    if (!kropp) {
      const n = Object.keys(sim.vikter).length;
      const o = sim.sammanfattning && typeof sim.sammanfattning.omsattning === 'number' ? `, omsättning ${svTal(sim.sammanfattning.omsattning)} %` : '';
      kropp = `Simulering: ${sim.namn} – ${n} innehav${typeof sim.rest === 'number' ? `, ${svTal(sim.rest, 2)} % i resten` : ''}${o}.`;
    }
  }
  // Markeringarna: texten byggs alltid ur listan – kommentarerna (mina ord) står i varje markering.
  let mk = null;
  if (typ === 'markering') {
    mk = markeringarUr(in_);
    if (mk.fel) return { fel: mk.fel };
    kropp = markeringarText(mk.titel, mk.markeringar);
  }
  // Det sparade: texten byggs alltid ur fälten – min kommentar står i fältet kommentar och sist i texten.
  let sp = null;
  if (typ === 'sparat') {
    sp = sparatUr(in_);
    if (sp.fel) return { fel: sp.fel };
    kropp = sparatText(sp);
  }
  // En flytt på analyslistan får sin text ur platsen när sidan inte skickat någon.
  if (!kropp && typ === 'pipeline' && arFlytt(in_) && in_.steg === 'djup') {
    kropp = `Ny plats i Djupanalys: ${LIST_ID.test(in_.fore || '') ? `före ${in_.fore}` : 'sist'}.`;
  }
  if (!kropp && typ === 'pipeline' && arFlytt(in_)) {
    const n = Number(in_.prioritet);
    kropp = `Ny plats på analyslistan: prioritet ${PRIORITET_NAMN[n] ? `${n} – ${PRIORITET_NAMN[n]}` : in_.prioritet}${LIST_ID.test(in_.fore || '') ? `, före ${in_.fore}` : ', sist'}.`;
  }
  // Djupanalys med ett klick, och Ångra, får sajtens text när sidan inte skickat någon.
  if (!kropp && typ === 'pipeline' && arSnabb(in_) && in_.steg === 'djup') {
    kropp = 'Till Djupanalys med ett klick – djupdykningen utgår från mina markeringar och frågor i förstudien.';
  }
  if (!kropp && typ === 'pipeline' && arSnabb(in_) && in_.steg === 'lista') {
    const n = Number(in_.prioritet);
    kropp = `Tillbaka på analyslistan (Djupanalys ångrad): prioritet ${PRIORITET_NAMN[n] ? `${n} – ${PRIORITET_NAMN[n]}` : in_.prioritet}${LIST_ID.test(in_.fore || '') ? `, före ${in_.fore}` : ', sist'}.`;
  }
  // En radering på analyslistan (knappen radera) får sajtens text när sidan inte skickat någon.
  if (!kropp && typ === 'pipeline' && in_.steg === 'raderad') kropp = 'Raderat från analyslistan – inte avfärdat.';
  // Bevakningslistan: utan egna ord får inlägget sajtens text ur fälten, och utan_ord – varför står då kvar från förra
  // inlägget med mina ord (src/lib/bevakningslista.ts).
  let utanOrd = false;
  if (!kropp && typ === 'bevakningslista') {
    utanOrd = true;
    const tillLista = Array.isArray(in_.till) ? in_.till.map((x) => text(x, 60)).filter(Boolean).slice(0, 12) : [];
    if (in_.borttagen === true || in_.borttagen === 'true') kropp = 'Borttagen från bevakningslistan.';
    else
      kropp = `Bevakningslistan: ${ROLL.includes(in_.roll) ? ROLL_TILL[in_.roll] : 'bolag'}${tillLista.length ? `${in_.roll === 'tema' || in_.roll === 'mote' || in_.roll === 'lage' ? ':' : ''} ${tillLista.join(', ')}` : ''}${NIVA.includes(in_.niva) ? ` · ${NIVA_NAMN[in_.niva]}` : ''}.`;
  }
  // Uppföljningen med ett klick (kön Följ upp): utan egna ord blir lärdomen texten, annars bedömningen och utfallet –
  // och utan_ord, så att sidan Lärdomar inte tar Workerns rad för min lärdom.
  let uppfUtanOrd = false;
  if (!kropp && typ === 'uppfoljning' && in_.snabb === true) {
    if (!BEDOMNING.includes(in_.bedomning)) return { fel: 'Ange om du hade rätt, och av rätt skäl.' };
    const l = text(in_.lardom, LARDOM_MAX + 1).replace(/\s*\n\s*/g, ' ');
    if (l) kropp = l;
    else {
      uppfUtanOrd = true;
      const u = Number(in_.utfall);
      const utf = in_.utfall !== undefined && in_.utfall !== null && in_.utfall !== '' && Number.isFinite(u) ? ` Utfallet ${u > 0 ? '+' : u < 0 ? '−' : ''}${String(Math.abs(Math.round(u * 10) / 10)).replace('.', ',')} procentenheter mot index.` : '';
      kropp = `${BEDOMNING_NAMN[in_.bedomning]}.${utf}`;
    }
  }
  // Anteckningen (sidan /anteckningar/, fliken Anteckningar på bolagssidan): id:t, sorten och titeln – texten är mina
  // ord. Titeln är den jag skrivit, annars första raden. Ta bort sparar ett inlägg med borttagen: true och sajtens text.
  let an = null;
  if (typ === 'anteckning') {
    const id = typeof in_.anteckning === 'string' ? in_.anteckning.trim() : '';
    if (!ANTECKNING_ID.test(id)) return { fel: 'Anteckningens id saknas eller är ogiltigt.' };
    const titel = text(in_.titel, 200).replace(/\s*\n\s*/g, ' ');
    if (in_.borttagen === true || in_.borttagen === 'true') {
      an = { anteckning: id, borttagen: true, ...(titel ? { titel } : {}) };
      kropp = `Tog bort anteckningen${titel ? `: ${titel.replace(/[.!?…:;,]+$/, '')}` : ''}.`;
    } else {
      if (kropp.length > ANTECKNING_LANG) return { fel: `Anteckningen är för lång – högst ${ANTECKNING_LANG.toLocaleString('sv-SE')} tecken. Dela upp den i två.` };
      if (!kropp) return { fel: 'Skriv anteckningen.' };
      if (!ANTECKNING_SORT.includes(in_.sort)) return { fel: 'Välj vad det är för anteckning: tanke, egen analys, bolagsmöte, kvartalsuppföljning eller spontan tanke.' };
      let t = titel;
      if (!t) {
        const forsta =
          kropp
            .split('\n')
            .map((r) => r.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/^\s*(#+|[-*]|\d+\.)\s+/, '').replace(/[*_`]/g, '').trim())
            .find(Boolean) || '';
        t = forsta.length > 120 ? `${forsta.slice(0, 119).trimEnd()}…` : forsta;
      }
      an = { anteckning: id, sort: in_.sort, titel: t || ANTECKNING_SORT_NAMN[in_.sort] };
      if (in_.prova === true || in_.prova === 'true') an.prova = true;
    }
    const b = Array.isArray(in_.bolag) ? in_.bolag : [];
    if (b.some((x) => typeof x !== 'string' || !BOLAG_ID.test(x))) return { fel: 'Bolagen anges med sitt id (små bokstäver och bindestreck).' };
    // Namnen på bolag som sajten inte känner (skrivna för hand i rutan): id → namnet, bara för anteckningens bolag –
    // bolagssidan visar namnet i stället för id:t.
    if (!an.borttagen && in_.bolagsnamn && typeof in_.bolagsnamn === 'object' && !Array.isArray(in_.bolagsnamn)) {
      const bn = {};
      for (const [id, n] of Object.entries(in_.bolagsnamn)) {
        const namn = text(n, 120).replace(/\s*\n\s*/g, ' ');
        if (b.includes(id) && namn) bn[id] = namn;
      }
      if (Object.keys(bn).length) an.bolagsnamn = bn;
    }
  }
  if (!kropp) return { fel: 'Texten saknas.' };
  if (/<(script|style|iframe)|<[a-z][^>]*\son[a-z]+\s*=/i.test(kropp)) return { fel: 'Texten innehåller HTML som sajten inte visar (skript, stilar eller händelseattribut).' };
  // Bilder sparas som filer (POST /api/bild) och länkas – aldrig inbäddade i texten.
  if (/\]\(\s*data:|src\s*=\s*["']?\s*data:/i.test(kropp)) return { fel: 'Texten innehåller en inbäddad bild – klistra in bilden i textrutan i stället, så sparas den som en fil.' };
  if (!DATUM.test(in_.datum || '')) return { fel: 'Datum saknas eller är ogiltigt.' };

  const bolag = Array.isArray(in_.bolag) ? [...new Set(in_.bolag.map((b) => text(b, 80)).filter(Boolean))].slice(0, 12) : [];
  const d = { typ, skriven: tid.iso, datum: in_.datum };
  if (bolag.length) d.bolag = bolag;
  if (in_.portfolj) {
    if (!/^[a-z0-9-]{1,40}$/.test(in_.portfolj)) return { fel: 'Okänd portfölj.' };
    d.portfolj = in_.portfolj;
  }

  if (typ === 'beslut') {
    if (!bolag.length) return { fel: 'Bolag saknas.' };
    if (!d.portfolj) return { fel: 'Ange portföljen – PA (privat) eller Globalfond (fonden).' };
    const atgard = text(in_.atgard, 80);
    if (!atgard) return { fel: 'Åtgärd saknas.' };
    d.atgard = atgard;
    for (const k of ['storlek', 'kurs', 'forvantan', 'fel_om', 'da']) if (text(in_[k])) d[k] = text(in_[k]);
    if (text(in_.premortem, 4000)) d.premortem = text(in_.premortem, 4000);
    if (in_.forvantan_datum) {
      if (!DATUM.test(in_.forvantan_datum)) return { fel: 'Datumet för förväntan är ogiltigt.' };
      d.forvantan_datum = in_.forvantan_datum;
    }
    // Övertygelsen är obligatorisk för varje affär (också motiveringen till en affär som redan står i loggen).
    if (in_.overtygelse === undefined || in_.overtygelse === null || in_.overtygelse === '') return { fel: 'Ange övertygelsen (1–5) – den är obligatorisk för en affär.' };
    const n = Number(in_.overtygelse);
    if (!Number.isInteger(n) || n < 1 || n > 5) return { fel: 'Övertygelse ska vara 1–5.' };
    d.overtygelse = n;
    // Risk/reward (1–5), skild från övertygelsen: obligatorisk för affärer från RISK_REWARD_FRAN.
    const rr = in_.risk_reward;
    if (rr !== undefined && rr !== null && rr !== '') {
      const m = Number(rr);
      if (!Number.isInteger(m) || m < 1 || m > 5) return { fel: 'Risk/reward ska vara 1–5.' };
      d.risk_reward = m;
    } else if (in_.datum >= RISK_REWARD_FRAN || in_.avser_beslut) return { fel: 'Ange risk/reward (1–5) – den är obligatorisk för affärer från 29 oktober 2026 och när en affär i kön motiveras.' };
    // Målkursen: frivillig (sedan 30 oktober 2026). Anges den ska den vara ett tal med valuta; sajten påminner när kursen når den.
    const mk = malkursUr(in_);
    if (mk && mk.fel) return { fel: mk.fel };
    if (mk) {
      d.malkurs = mk.malkurs;
      d.valuta = mk.valuta;
    }
    // Varför nu: frivilligt sedan 9 november 2026 – obligatoriskt är bara motiveringen, övertygelsen och risk/reward.
    if (in_.varfor !== undefined && in_.varfor !== null && in_.varfor !== '') {
      if (!VARFOR.includes(in_.varfor)) return { fel: 'Okänt svar på varför nu.' };
      d.varfor = in_.varfor;
    }
    // Värdedrivarna (tesen vid en nyinvestering), id:n ur konstruktion/regler.yaml – högst tre.
    const vd = taggLista(in_.vardedrivare);
    if (vd.length > 3) return { fel: 'Högst tre värdedrivare.' };
    if (vd.length) d.vardedrivare = vd;
    // Köp mot briefens 🟡/🔴 eller utan tes: meningen och vad den gick emot.
    if (text(in_.trots)) {
      d.trots = text(in_.trots);
      const mot = Array.isArray(in_.trots_mot) ? [...new Set(in_.trots_mot.filter((x) => TROTS_MOT.includes(x)))] : [];
      if (mot.length) d.trots_mot = mot;
    }
    // Vikten och modellens målvikt när beslutet skrevs (en ögonblicksbild ur formuläret, sedan 30 oktober 2026) – för
    // sidan Skicklighet. Bara i ett nytt beslut, inte när en affär i kön motiveras; procent 0–100 med två decimaler.
    // Ett tal utanför det följer inte med – ögonblicksbilden stoppar aldrig ett beslut.
    if (in_.kontext && typeof in_.kontext === 'object' && !Array.isArray(in_.kontext) && !in_.avser_beslut) {
      const k = {};
      for (const f of ['vikt', 'malvikt']) {
        const x = in_.kontext[f];
        if (typeof x !== 'number' || !Number.isFinite(x) || x < 0 || x > 100) continue;
        k[f] = Math.round(x * 100) / 100;
      }
      if (Object.keys(k).length) d.kontext = k;
    }
    if (in_.avser_beslut) {
      if (!BESLUT_ID.test(in_.avser_beslut)) return { fel: 'Okänd post i Beslutsloggen.' };
      d.avser_beslut = in_.avser_beslut;
    }
    // Nyinvestering (rutan i formuläret): Fyll i allt är förvalt, men inget av det är ett måste (sedan 9 november 2026).
    if (in_.nyinvestering === true || in_.nyinvestering === 'true') d.nyinvestering = true;
  }

  if (typ === 'oversyn') {
    // Översyn av tesen och målkursen för ett innehav. Målkursen gäller tills en senare översyn eller affär ändrar den.
    if (bolag.length !== 1) return { fel: 'Välj ett bolag – en översyn gäller ett innehav.' };
    const satt = (v) => v !== undefined && v !== null && v !== '';
    if (satt(in_.anledning)) {
      if (!ANLEDNING.includes(in_.anledning)) return { fel: 'Okänd anledning till översynen.' };
      d.anledning = in_.anledning;
    }
    if (satt(in_.tesen)) {
      if (!TESEN.includes(in_.tesen)) return { fel: 'Ange om tesen håller, är starkare, svagare eller bruten.' };
      d.tesen = in_.tesen;
    }
    const mk = malkursUr(in_);
    if (mk && mk.fel) return { fel: mk.fel };
    if (mk) {
      d.malkurs = mk.malkurs;
      d.valuta = mk.valuta;
    }
    if (satt(in_.signal)) {
      if (!SIGNAL_ID.test(in_.signal)) return { fel: 'Okänd signal.' };
      d.signal = in_.signal;
    }
  }

  if (typ === 'malkurs') {
    // En målkurs satt direkt – utan översyn eller DCF. Den gäller tills en senare målkurs (en ny, en översyn, en affär,
    // en bedömning eller en DCF) ersätter den; tesens läge och påminnelserna om översyn rör den inte.
    if (bolag.length !== 1) return { fel: 'Välj ett bolag – en målkurs gäller ett bolag.' };
    if (!BOLAG_ID.test(bolag[0])) return { fel: 'Okänt bolag.' };
    const mk = malkursUr(in_);
    if (!mk) return { fel: 'Ange målkursen.' };
    if (mk.fel) return { fel: mk.fel };
    d.malkurs = mk.malkurs;
    d.valuta = mk.valuta;
    const sp = spannUr(in_, mk);
    if (sp.fel) return { fel: sp.fel };
    Object.assign(d, sp);
    if (in_.metod !== undefined && in_.metod !== null && in_.metod !== '') {
      if (!METOD.includes(in_.metod)) return { fel: 'Okänt sätt att sätta målkursen (multipel, konsensus, summan av delarna eller eget omdöme).' };
      d.metod = in_.metod;
    }
  }

  if (typ === 'tanke') {
    if (text(in_.tema, 120)) d.tema = text(in_.tema, 120);
    const m = Array.isArray(in_.markning) ? [...new Set(in_.markning.filter((x) => MARKNING.includes(x)))] : [];
    if (m.length) d.markning = m;
    if (in_.tes_effekt && typeof in_.tes_effekt === 'object') {
      const e = Object.fromEntries(Object.entries(in_.tes_effekt).filter(([k, v]) => bolag.includes(k) && EFFEKT.includes(v)));
      if (Object.keys(e).length) d.tes_effekt = e;
    }
  }

  if (typ === 'atgard') {
    if (!PUNKT.test(in_.punkt || '')) return { fel: 'Välj punkten i Tes-banken.' };
    if (!VAL.includes(in_.val)) return { fel: 'Ange vad du gör: följer, avviker, ändrar, bestämmer i förväg eller stänger.' };
    d.punkt = in_.punkt;
    d.val = in_.val;
    if (in_.val === 'andrar' && text(in_.ny_troskel)) d.ny_troskel = text(in_.ny_troskel);
  }

  if (typ === 'komplettering') {
    // Uppgifter som saknades i ett beslut i Beslutsloggen (eller en uppladdad affär): varför nu, värdedrivare (vid en
    // nyinvestering), förväntan, "jag har fel om", "då gör jag", pre-mortem, målkurs – och alltid övertygelse och
    // risk/reward, också när loggen redan har dem.
    // Motiveringen lämnas som ett beslut med avser_beslut – aldrig här.
    if (!BESLUT_ID.test(in_.avser_beslut || '')) return { fel: 'Ange affären i Beslutsloggen som kompletteringen gäller.' };
    d.avser_beslut = in_.avser_beslut;
    for (const k of ['forvantan', 'fel_om', 'da']) if (text(in_[k])) d[k] = text(in_[k]);
    if (in_.forvantan_datum) {
      if (!DATUM.test(in_.forvantan_datum)) return { fel: 'Datumet för förväntan är ogiltigt.' };
      d.forvantan_datum = in_.forvantan_datum;
    }
    if (in_.overtygelse === undefined || in_.overtygelse === null || in_.overtygelse === '') return { fel: 'Ange övertygelsen (1–5) – den är obligatorisk, också när ett beslut kompletteras.' };
    const n = Number(in_.overtygelse);
    if (!Number.isInteger(n) || n < 1 || n > 5) return { fel: 'Övertygelse ska vara 1–5.' };
    d.overtygelse = n;
    if (in_.risk_reward === undefined || in_.risk_reward === null || in_.risk_reward === '') return { fel: 'Ange risk/reward (1–5) – den är obligatorisk, också när ett beslut kompletteras.' };
    const m = Number(in_.risk_reward);
    if (!Number.isInteger(m) || m < 1 || m > 5) return { fel: 'Risk/reward ska vara 1–5.' };
    d.risk_reward = m;
    if (in_.varfor !== undefined && in_.varfor !== null && in_.varfor !== '') {
      if (!VARFOR.includes(in_.varfor)) return { fel: 'Okänt svar på varför nu.' };
      d.varfor = in_.varfor;
    }
    const vdK = taggLista(in_.vardedrivare);
    if (vdK.length > 3) return { fel: 'Högst tre värdedrivare.' };
    if (vdK.length) d.vardedrivare = vdK;
    const mk = malkursUr(in_);
    if (mk && mk.fel) return { fel: mk.fel };
    if (mk) {
      d.malkurs = mk.malkurs;
      d.valuta = mk.valuta;
    }
    if (text(in_.premortem, 4000)) d.premortem = text(in_.premortem, 4000);
  }

  if (typ === 'uppfoljning' && in_.avser_beslut) {
    // Uppföljning av ett stort utfall: beslutet i Beslutsloggen (första affären), horisonten och utfallet mot index i
    // procentenheter (plus = rätt) när uppföljningen skrevs. Från kön Följ upp (sedan 9 november 2026) också en förväntan
    // som passerat sitt datum: beslutets inlägg (avser) och posten i Beslutsloggen – då utan horisont.
    if (!BESLUT_ID.test(in_.avser_beslut)) return { fel: 'Okänd post i Beslutsloggen.' };
    const medInlagg = in_.avser !== undefined && in_.avser !== null && in_.avser !== '';
    if (medInlagg && !INLAGG_ID.test(in_.avser)) return { fel: 'Ange inlägget som det gäller.' };
    const utanHorisont = medInlagg && (in_.horisont === undefined || in_.horisont === null || in_.horisont === '');
    if (!utanHorisont && !HORISONT.includes(in_.horisont)) return { fel: 'Ange horisonten: 3m, 6m eller 12m.' };
    if (medInlagg) d.avser = in_.avser;
    d.avser_beslut = in_.avser_beslut;
    if (!utanHorisont) d.horisont = in_.horisont;
    if (in_.utfall !== undefined && in_.utfall !== null && in_.utfall !== '') {
      const u = Number(in_.utfall);
      if (!Number.isFinite(u) || Math.abs(u) > 1000) return { fel: 'Utfallet ska vara ett tal i procentenheter.' };
      d.utfall = Math.round(u * 10) / 10;
    }
  } else if (typ === 'uppfoljning' || typ === 'tillagg' || typ === 'avbock') {
    if (!INLAGG_ID.test(in_.avser || '')) return { fel: 'Ange inlägget som det gäller.' };
    d.avser = in_.avser;
    // Uppföljningen av en förväntan: utfallet mot index som sajten räknat fram (kön Följ upp), plus = rätt.
    if (typ === 'uppfoljning' && in_.utfall !== undefined && in_.utfall !== null && in_.utfall !== '') {
      const u = Number(in_.utfall);
      if (!Number.isFinite(u) || Math.abs(u) > 1000) return { fel: 'Utfallet ska vara ett tal i procentenheter.' };
      d.utfall = Math.round(u * 10) / 10;
    }
  }

  if (typ === 'pipeline') {
    // Analyslistan: ett bolag, dess steg och det som hör till steget. Senaste inlägget per bolag gäller.
    if (bolag.length !== 1) return { fel: 'Välj ett bolag – ett inlägg på analyslistan gäller ett bolag.' };
    if (!STEG.includes(in_.steg)) return { fel: 'Ange steget: på listan, djupanalys, min analys, avfärdad eller investerad.' };
    d.steg = in_.steg;
    if (in_.prioritet !== undefined && in_.prioritet !== null && in_.prioritet !== '') {
      const n = Number(in_.prioritet);
      if (!Number.isInteger(n) || n < 1 || n > 3) return { fel: 'Prioritet ska vara 1–3.' };
      d.prioritet = n;
    }
    if (arFlytt(in_)) {
      // Bara en ny plats: gruppen (prioriteten) och kortet den lades ovanför. Tes, fråga och dom följer inte med.
      // I Djupanalys finns inga grupper – bara kortet den lades ovanför.
      if (in_.steg !== 'lista' && in_.steg !== 'djup') return { fel: 'Bara bolag på listan och i Djupanalys kan flyttas.' };
      if (in_.steg === 'djup') delete d.prioritet;
      else if (d.prioritet === undefined) return { fel: 'Ange prioriteten (1–3) för den nya platsen.' };
      d.flytt = true;
      if (in_.fore !== undefined && in_.fore !== null && in_.fore !== '') {
        if (!LIST_ID.test(in_.fore)) return { fel: 'Okänt bolag att lägga kortet ovanför.' };
        d.fore = in_.fore;
      }
      for (const k of ['tes', 'fraga', 'lutning', 'vaknar', 'dom']) delete in_[k];
    }
    if (arSnabb(in_) && !arFlytt(in_)) {
      // Med ett klick: till Djupanalys (utan plats – sist bland korten) eller, som Ångra, tillbaka på listan med
      // prioriteten och fore. Inget av det som hör till formuläret – tes, fråga, lutning, dom – följer med.
      if (in_.steg !== 'djup' && in_.steg !== 'lista') return { fel: 'Med ett klick går ett bolag bara till Djupanalys eller tillbaka på listan.' };
      if (in_.steg === 'djup') delete d.prioritet;
      else {
        if (d.prioritet === undefined) return { fel: 'Ange prioriteten (1–3) för platsen på listan.' };
        if (in_.fore !== undefined && in_.fore !== null && in_.fore !== '') {
          if (!LIST_ID.test(in_.fore)) return { fel: 'Okänt bolag att lägga raden ovanför.' };
          d.fore = in_.fore;
        }
      }
      d.snabb = true;
      for (const k of ['tes', 'fraga', 'lutning', 'vaknar', 'dom']) delete in_[k];
    }
    if (in_.steg === 'raderad') {
      // Raderat från listan: bara bolaget – ingen plats, och inget av det som hör till ett avfärdande eller djupanalysen.
      delete d.prioritet;
      for (const k of ['tes', 'fraga', 'lutning', 'vaknar', 'dom']) delete in_[k];
    }
    for (const k of ['tes', 'fraga', 'lutning', 'vaknar']) if (text(in_[k])) d[k] = text(in_[k]);
    if (in_.dom) {
      if (!DOM.includes(in_.dom)) return { fel: 'Domen är gå vidare (investera), fortsätt eller avfärda.' };
      d.dom = in_.dom;
    }
    if (in_.steg === 'avfardad' && !d.vaknar) return { fel: 'Skriv vad som skulle göra bolaget intressant igen (väcks om …), så att agenten kan bevaka det.' };
    // Säljanalysen (sedan 19 november 2026): när jag avfärdar kan jag be om ett analysutkast – en säljanalys. Bara om jag kryssat i.
    if (in_.saljanalys === true || in_.saljanalys === 'true' || in_.saljanalys === 'on') {
      if (in_.steg !== 'avfardad') return { fel: 'Säljanalysen väljs när bolaget avfärdas.' };
      d.saljanalys = true;
    }
    // Idékällan (sedan 9 november 2026): var idén kom ifrån – frivillig, bara när bolaget läggs på listan.
    // Med ett klick från en idé i idégenereringen (IdeDom.astro) följer källan med – Ångra på listan skickar ingen.
    if (!arFlytt(in_) && in_.kalla_ide !== undefined && in_.kalla_ide !== null && in_.kalla_ide !== '') {
      if (!IDEKALLA.includes(in_.kalla_ide)) return { fel: 'Okänd idékälla.' };
      if (in_.steg === 'lista') d.kalla_ide = in_.kalla_ide;
    }
    // Tickern (sedan 6 november 2026): kursjobbet hämtar nyckeltalen till tabellen på sidan Analyslistan med den.
    if (!arFlytt(in_) && in_.ticker !== undefined && in_.ticker !== null && in_.ticker !== '') {
      const tk = text(in_.ticker, 20).toUpperCase().replace(/\s+/g, '-');
      if (!TICKER.test(tk)) return { fel: 'Tickern skrivs som på Yahoo Finance, till exempel HEBA-B.ST, ADT eller SIE.DE.' };
      d.ticker = tk;
    }
  }

  if (typ === 'bevakningslista') {
    // Bevakningslistan: ett bolag, dess roll, kopplingen (innehaven, indexet eller tesen) och nivån – eller en borttagning.
    // Det senaste inlägget per bolag gäller, före startlistan (bevakningslista/lista.yaml). Texten är varför, med mina ord.
    if (bolag.length !== 1 || !BOLAG_ID.test(bolag[0])) return { fel: 'Välj ett bolag – ett inlägg på bevakningslistan gäller ett bolag.' };
    if (in_.borttagen === true || in_.borttagen === 'true') d.borttagen = true;
    else {
      if (!ROLL.includes(in_.roll)) return { fel: 'Ange rollen: peer, kund, leverantör, indextung, tema, möte eller väntar på läge.' };
      d.roll = in_.roll;
      const till = Array.isArray(in_.till) ? [...new Set(in_.till.map((x) => text(x, 60)).filter((x) => BOLAG_ID.test(x)))].slice(0, 12) : [];
      if (till.length) d.till = till;
      if (!NIVA.includes(in_.niva)) return { fel: 'Ange nivån: följ eller följ noga.' };
      d.niva = in_.niva;
    }
    const namn = text(in_.namn, 120);
    if (namn) d.namn = namn;
    if (in_.ticker !== undefined && in_.ticker !== null && in_.ticker !== '') {
      const tk = text(in_.ticker, 20).toUpperCase().replace(/\s+/g, '-');
      if (!TICKER.test(tk)) return { fel: 'Tickern skrivs som på Yahoo Finance, till exempel HEBA-B.ST, ADT eller SIE.DE.' };
      d.ticker = tk;
    }
    if (utanOrd) d.utan_ord = true;
  }

  if (typ === 'salt') {
    // Ett helt sålt innehav: vad som skulle göra det aktuellt igen. Senaste inlägget per bolag och portfölj gäller;
    // sidan Sålda räknar kursnivån ur kurserna och agenten Sålda bevakar händelsen.
    if (bolag.length !== 1) return { fel: 'Välj ett bolag – inlägget gäller ett sålt innehav.' };
    if (!d.portfolj) return { fel: 'Ange portföljen bolaget såldes ur – PA (privat) eller Globalfond (fonden).' };
    if (in_.slapp === true || in_.slapp === 'true' || in_.slapp === 'on') d.slapp = true;
    if (text(in_.vaknar)) d.vaknar = text(in_.vaknar);
    const satt = (v) => v !== undefined && v !== null && v !== '';
    if (satt(in_.vaknar_kurs)) {
      const k = typeof in_.vaknar_kurs === 'number' ? in_.vaknar_kurs : Number(String(in_.vaknar_kurs).replace(/\s/g, '').replace(',', '.'));
      if (!Number.isFinite(k) || k <= 0 || k > 1e7) return { fel: 'Kursnivån ska vara ett tal, till exempel 240 eller 9,50.' };
      const valuta = text(in_.valuta, 3).toUpperCase();
      if (!VALUTA.test(valuta)) return { fel: 'Ange valutan för kursnivån (SEK, EUR, USD …).' };
      if (!RIKTNING.includes(in_.riktning)) return { fel: 'Ange om kursen ska under eller över nivån.' };
      d.vaknar_kurs = Math.round(k * 1000) / 1000;
      d.valuta = valuta;
      d.riktning = in_.riktning;
    }
    if (!d.slapp && !d.vaknar && d.vaknar_kurs === undefined) return { fel: 'Skriv vad som skulle göra bolaget aktuellt igen – en kursnivå, en händelse eller båda.' };
  }

  if (typ === 'bedomning') {
    // Min bedömning av ett innehav för Portföljkonstruktion: övertygelse och risk/reward (båda krävs), korgen,
    // värdedrivarna och faktorerna. Senaste inlägget per bolag och portfölj gäller.
    if (bolag.length !== 1) return { fel: 'Välj ett bolag – en bedömning gäller ett innehav.' };
    if (!d.portfolj) return { fel: 'Ange portföljen – PA (privat) eller Globalfond (fonden).' };
    const n = Number(in_.overtygelse);
    if (in_.overtygelse === undefined || in_.overtygelse === null || in_.overtygelse === '' || !Number.isInteger(n) || n < 1 || n > 5) return { fel: 'Ange övertygelsen (1–5).' };
    const m = Number(in_.risk_reward);
    if (in_.risk_reward === undefined || in_.risk_reward === null || in_.risk_reward === '' || !Number.isInteger(m) || m < 1 || m > 5) return { fel: 'Ange risk/reward (1–5).' };
    d.overtygelse = n;
    d.risk_reward = m;
    if (in_.korg !== undefined && in_.korg !== null && in_.korg !== '') {
      if (!KORG.includes(in_.korg)) return { fel: 'Okänd korg.' };
      d.korg = in_.korg;
    }
    const vd = taggLista(in_.vardedrivare);
    const fk = taggLista(in_.faktorer);
    if (vd.length > 3) return { fel: 'Högst tre värdedrivare.' };
    if (fk.length > 3) return { fel: 'Högst tre faktorer.' };
    if (vd.length) d.vardedrivare = vd;
    if (fk.length) d.faktorer = fk;
    // Möjlighetstavlan: värdetillväxten per år och målkursen (värdet per aktie) – båda frivilliga. Målkursen räknas
    // som bolagets senaste, som när den sätts i en översyn, ett beslut eller en komplettering.
    const vt = vardetillvaxtUr(in_);
    if (vt && vt.fel) return { fel: vt.fel };
    if (vt) d.vardetillvaxt = vt.vardetillvaxt;
    const mk = malkursUr(in_);
    if (mk && mk.fel) return { fel: mk.fel };
    if (mk) {
      d.malkurs = mk.malkurs;
      d.valuta = mk.valuta;
    }
  }

  if (typ === 'dcf') {
    // En DCF för ett bolag: antagandena, utgångsläget och värdet när den sparades. Det senaste inlägget per bolag är
    // bolagets DCF; målkursen (frivillig) räknas som bolagets senaste, som när den sätts i en översyn eller ett beslut.
    if (bolag.length !== 1 || !BOLAG_ID.test(bolag[0])) return { fel: 'En DCF gäller ett bolag.' };
    const x = dcfUr(in_);
    if (x.fel) return { fel: x.fel };
    d.antaganden = x.antaganden;
    d.bas = x.bas;
    d.resultat = x.resultat;
    const namn = text(in_.namn, 120);
    if (namn) d.namn = namn;
    if (in_.ticker !== undefined && in_.ticker !== null && in_.ticker !== '') {
      const t = text(in_.ticker, 20).toUpperCase().replace(/\s+/g, '-');
      if (!TICKER.test(t)) return { fel: 'Tickern skrivs som på Yahoo Finance, till exempel KAR.ST eller MSFT.' };
      d.ticker = t;
    }
    const mk = malkursUr(in_);
    if (mk && mk.fel) return { fel: mk.fel };
    if (mk) {
      d.malkurs = mk.malkurs;
      d.valuta = mk.valuta;
    }
  }

  if (typ === 'veckoplan') {
    // Veckans mål (högst tre) och att-göra, satta på måndagen.
    if (!VECKA.test(in_.vecka || '')) return { fel: 'Ange veckan (ÅÅÅÅ-Vxx).' };
    d.vecka = in_.vecka;
    const rader = (lista, max) => (Array.isArray(lista) ? [...new Set(lista.map((x) => text(x, 300)).filter(Boolean))].slice(0, max) : []);
    d.mal = rader(in_.mal, 3);
    d.gora = rader(in_.gora, 20);
    if (!d.mal.length && !d.gora.length) return { fel: 'Skriv minst ett mål eller en sak att göra.' };
  }

  if (typ === 'avbock') {
    // En punkt i veckoplanen bockad av – punktens text ordagrant.
    const klart = text(in_.klart, 300);
    if (!klart) return { fel: 'Ange punkten som är klar.' };
    d.klart = klart;
    // Ångrad avbockning: ett nytt inlägg som tar tillbaka den förra – det senaste för punkten gäller.
    if (in_.angrad === true || in_.angrad === 'true') d.angrad = true;
  }
  if (typ === 'uppfoljning') {
    if (!BEDOMNING.includes(in_.bedomning)) return { fel: 'Ange om du hade rätt, och av rätt skäl.' };
    d.bedomning = in_.bedomning;
    // Lärdomen i en mening – frivillig; den visas i lärdomsbanken och i beslutsformuläret vid liknande beslut.
    const l = text(in_.lardom, LARDOM_MAX + 1);
    if (l.length > LARDOM_MAX) return { fel: `Lärdomen ska vara en mening – högst ${LARDOM_MAX} tecken.` };
    if (l) d.lardom = l.replace(/\s*\n\s*/g, ' ');
    if (uppfUtanOrd) d.utan_ord = true;
  }
  if (typ === 'markering') {
    d.sida = mk.sida;
    d.titel = mk.titel;
    d.markeringar = mk.markeringar;
  }
  if (typ === 'sparat') Object.assign(d, sp);
  if (typ === 'anteckning') Object.assign(d, an);
  if (typ === 'databank') {
    // Min analys i Analysdatabanken: ett bolag, utkastet (eller avfärdandet) och beskedet. Godkänd: riktkursen,
    // köpintervallet, övertygelsen och risk/reward – riktkursen och intervallet i samma valuta.
    if (bolag.length !== 1 || !BOLAG_ID.test(bolag[0])) return { fel: 'Analysen gäller ett bolag.' };
    d.avser = in_.avser;
    d.besked = in_.besked;
    const t = text(in_.titel, 200).replace(/\s*\n\s*/g, ' ');
    if (t) d.titel = t;
    const tal = (v, namn) => {
      if (v === undefined || v === null || v === '') return null;
      const x = typeof v === 'number' ? v : Number(String(v).replace(/\s/g, '').replace(',', '.'));
      if (!Number.isFinite(x) || x <= 0 || x > 1e7) return { fel: `${namn} ska vara ett tal, till exempel 52 eller 48,50.` };
      return x;
    };
    if (in_.besked === 'godkand') {
      const mk = malkursUr(in_);
      if (!mk) return { fel: 'Ange riktkursen och valutan – den godkända analysens värde per aktie.' };
      if (mk.fel) return { fel: mk.fel };
      d.malkurs = mk.malkurs;
      d.valuta = mk.valuta;
      const lag = tal(in_.kop_lag, 'Köpintervallets låga kurs');
      const hog = tal(in_.kop_hog, 'Köpintervallets höga kurs');
      for (const x of [lag, hog]) if (x && x.fel) return { fel: x.fel };
      if (lag && hog && lag > hog) return { fel: 'Köpintervallet: den låga kursen ska vara lägre än den höga.' };
      if (hog && hog > d.malkurs) return { fel: 'Köpintervallet ska ligga under riktkursen.' };
      if (lag) d.kop_lag = lag;
      if (hog) d.kop_hog = hog;
      for (const [k, namn] of [['overtygelse', 'Övertygelsen'], ['risk_reward', 'Risk/reward']]) {
        if (in_[k] === undefined || in_[k] === null || in_[k] === '') return { fel: `${namn} (1–5) saknas – den godkända analysen har båda mätarna.` };
        const n = Number(in_[k]);
        if (!Number.isInteger(n) || n < 1 || n > 5) return { fel: `${namn} ska vara 1–5.` };
        d[k] = n;
      }
    }
    if (in_.besked === 'uppfoljd') {
      if (!HORISONT.includes(in_.horisont)) return { fel: 'Ange horisonten: 3, 6 eller 12 månader.' };
      d.horisont = in_.horisont;
      if (in_.utfall !== undefined && in_.utfall !== null && in_.utfall !== '') {
        const u = Number(in_.utfall);
        if (!Number.isFinite(u) || Math.abs(u) > 10000) return { fel: 'Utfallet ska vara ett tal i procent.' };
        d.utfall = Math.round(u * 10) / 10;
      }
      if (in_.bedomning !== undefined && in_.bedomning !== null && in_.bedomning !== '') {
        if (!BEDOMNING.includes(in_.bedomning)) return { fel: 'Bedömningen är rätt-rätt, rätt-fel, fel-rätt eller fel-fel.' };
        d.bedomning = in_.bedomning;
      }
    }
  }
  if (typ === 'text') {
    // Mitt besked om en text i texter/: skickad, publicerad, struken (skickas inte) eller tillbaka till utkast; slutlig
    // när texten är den slutliga versionen (mina ord) och inte bara beskedet. Det senaste per text gäller.
    d.avser = in_.avser;
    d.besked = in_.besked;
    const t = text(in_.titel, 200).replace(/\s*\n\s*/g, ' ');
    if (t) d.titel = t;
    if (slutlig) d.slutlig = true;
  }
  if (typ === 'forslag') {
    // Besked om ett förslag i Tes-banken: förslagets id och beskedet. Texten är min lydelse (ändrat), skälet (avvisat)
    // eller en kommentar; veckokörningen för in det senaste beskedet per förslag.
    if (!FORSLAG_ID.test(in_.forslag || '')) return { fel: 'Ange förslaget (F1, F2 …).' };
    if (!BESKED.includes(in_.besked)) return { fel: 'Ange beskedet: godkänt, ändrat, avvisat eller ångrat.' };
    d.forslag = in_.forslag;
    d.besked = in_.besked;
  }
  if (typ === 'simulering') {
    // En sparad simulering gäller en portfölj; vikterna och resten är procent av portföljen.
    if (!d.portfolj) return { fel: 'Ange portföljen – PA (privat) eller Globalfond (fonden).' };
    Object.assign(d, sim);
  }
  if (typ === 'sparring') {
    // Min avbockning av ett svar i sparringen: svarets id och beskedet (last eller olast); det senaste per svar gäller.
    if (!SPARRING_ID.test(in_.svar || '')) return { fel: 'Ange svaret i sparringen.' };
    if (!SPARRING_BESKED.includes(in_.besked)) return { fel: 'Ange beskedet: läst eller oläst.' };
    d.svar = in_.svar;
    d.besked = in_.besked;
  }
  if (typ === 'ide') {
    // Min dom över en idé: körningen, tickern och namnet som de står där, domen och skälet; det senaste per ticker gäller.
    d.ide = in_.ide;
    d.ide_ticker = in_.ide_ticker;
    const namn = text(in_.ide_namn, 120);
    if (namn) d.ide_namn = namn;
    d.ide_dom = in_.ide_dom;
    if (in_.ide_dom === 'nej' && IDE_SKAL.includes(in_.ide_skal)) d.ide_skal = in_.ide_skal;
    if (ideUtanOrd) d.utan_ord = true;
  }
  if (typ === 'rapport') {
    // Min avbockning av en rapport: rapportsidans id och beskedet (last eller olast); det senaste per rapport gäller.
    if (!RAPPORT_ID.test(in_.rapport || '')) return { fel: 'Ange rapporten.' };
    if (!SPARRING_BESKED.includes(in_.besked)) return { fel: 'Ange beskedet: läst eller oläst.' };
    d.rapport = in_.rapport;
    d.besked = in_.besked;
  }
  return { data: d, kropp };
}

export const SVENSKA = { å: 'a', ä: 'a', ö: 'o', é: 'e', ü: 'u' };
export function slug(s) {
  return String(s)
    .toLowerCase()
    .replace(/[åäöéü]/g, (c) => SVENSKA[c])
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

export function filnamn(d, tid) {
  const delar = [d.typ];
  if (d.typ === 'atgard' && d.punkt) delar.push(d.punkt);
  else if (d.typ === 'veckoplan' && d.vecka) delar.push(d.vecka);
  else if (d.typ === 'komplettering' && d.avser_beslut) delar.push(d.avser_beslut.slice(11));
  else if (d.typ === 'forslag' && d.forslag) delar.push(d.forslag);
  else if (d.typ === 'sparring' && d.svar) delar.push(d.svar);
  else if (d.typ === 'rapport' && d.rapport) delar.push(d.rapport.slice(11));
  else if (d.typ === 'ide' && d.ide_ticker) delar.push(d.ide_ticker);
  else if (d.typ === 'bedomning' && d.bolag && d.bolag.length && BOLAG_ID.test(slug(d.bolag[0]))) delar.push(d.bolag[0], d.portfolj);
  else if (d.typ === 'markering' && d.sida) delar.push(d.sida.split('/').filter(Boolean).join('-'));
  else if (d.typ === 'sparat' && d.sparat) delar.push(d.sparat.slice(3));
  else if (d.typ === 'text' && d.avser) delar.push(d.avser.slice(11));
  else if (d.typ === 'databank' && d.bolag && d.bolag.length) delar.push(d.bolag[0], d.besked === 'version' ? '' : d.besked);
  else if (d.typ === 'simulering' && d.portfolj) delar.push(d.portfolj);
  else if (d.bolag && d.bolag.length && BOLAG_ID.test(slug(d.bolag[0]))) delar.push(d.bolag[0]);
  const id = `${tid.dag}-${tid.hhmm}-${slug(delar.join('-'))}`;
  return { id, sokvag: `dagbok/${tid.dag.slice(0, 4)}/${id}.md` };
}

export function fil(d, kropp) {
  const doc = new YAML.Document(d);
  // En DCF:s drivare år för år på en rad var (tillvaxt: [8.4, null, …]), och utfallet och balansräkningen på en rad.
  const ant = doc.get('antaganden', true);
  if (YAML.isMap(ant)) for (const par of ant.items) if (YAML.isSeq(par.value)) par.value.flow = true;
  // En simulerings vikter, inställningar och sammanfattning på en rad var; de nya bolagen ett per rad.
  for (const k of ['vikter', 'nu', 'installningar', 'sammanfattning']) {
    const n = doc.get(k, true);
    if (YAML.isMap(n)) n.flow = true;
  }
  const nyaSeq = doc.get('nya', true);
  if (YAML.isSeq(nyaSeq)) for (const n of nyaSeq.items) if (YAML.isMap(n)) n.flow = true;
  const bas = doc.get('bas', true);
  if (YAML.isMap(bas)) {
    for (const k of ['utfall', 'balans', 'brygga', 'ppa_hist']) {
      const n = bas.get(k, true);
      if (YAML.isMap(n)) n.flow = true;
    }
    // Helårets slut och värderingsdagen som text ('2026-09-30') – inte som datum.
    for (const k of ['slut', 'dag']) {
      const n = bas.get(k, true);
      if (YAML.isScalar(n) && typeof n.value === 'string') n.type = 'QUOTE_SINGLE';
    }
  }
  return `---\n${doc.toString({ lineWidth: 0, flowCollectionPadding: false })}---\n${kropp}\n`;
}
