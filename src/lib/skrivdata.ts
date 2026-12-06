// Skrivsidans underlag (/dagbok/skriv/): allt formuläret behöver, räknat vid bygget och skickat till webbläsaren som
// JSON (dagbok-data). Flyttat hit ur src/pages/dagbok/skriv.astro utan att något räknas annorlunda, så att sidan bara
// är formuläret och skriptet. Avsnitten följer inläggstyperna: bolagen och punkterna (alla typer, åtgärd), affärerna
// (beslut, motivering, komplettering – köerna, tidigare motiveringar, målkurserna, facit, Varför nu och lärdomarna),
// uppföljning och tillägg, översyn, sålt, analyslistan, veckoplanen och bedömningen.
import { getCollection } from 'astro:content';
import { data, kort, kortAr, iso, idag, dagStart, plusDagar, rentText, affarerUtanMotivering, affarerAttKomplettera, agareIAndraPortfoljer, tidigareMotiveringar, saknarMotivering, beslutsUppgifter, BESLUT_UPPGIFTER, SKAL, VARFOR, VARFOR_HJALP, VARFOR_INFO, OVERTYGELSE_ANKARE, RISK_REWARD_ANKARE, TROTS, VAL, BEDOMNING, MARKNING, DAGBOK_TYP, STATUS_NAMN, ANLEDNING, TESEN, TESEN_FRAS, STEG, DOM, PRIORITET } from './data';
import { analyslista, dennaVecka, veckoplan } from './analyslista';
import { oversynLagen, attFoljaUpp, allaMalkurser, MARKE, regler } from './oversyn';
import { kursText, procent, tal, senasteKurs, kursfiler } from './kurser';
import { salda as saldaLista } from './salda';
import { konstruktion, pe } from './konstruktion';
import { skicklighet, storaUtfall, facitGrupper, relativSenaste, UPPF_HORISONTER, KATEGORI } from './skicklighet';
import { lardomar as allaLardomar, somKort } from './lardomar';
import { bransch } from './lardomsmatch';
import { regler as mojRegler } from './mojligheter';

export async function skrivdata() {
  const d = await data();
  const nu = idag();

  // Bolagen jag kan skriva om: innehaven i båda portföljerna och bolagen med tes i Tes-banken.
  const bolag = new Map<string, { id: string; namn: string; alias: string[]; portfoljer: string[]; tes: string | null }>();
  for (const i of d.innehav) {
    const b = bolag.get(i.data.bolag_id) ?? { id: i.data.bolag_id, namn: i.data.bolag, alias: [], portfoljer: [], tes: null };
    if (!i.data.salt) b.portfoljer.push(i.data.portfolj);
    b.alias.push(...i.data.alias);
    bolag.set(i.data.bolag_id, b);
  }
  for (const t of d.teser) {
    const id = t.data.innehav_id ?? t.id;
    const b = bolag.get(id) ?? { id, namn: t.data.bolag, alias: [], portfoljer: [], tes: null };
    b.tes = t.id;
    bolag.set(id, b);
  }

  // Punkterna i Tes-banken: utlösta och nära först, sedan de som saknar en åtgärd bestämd i förväg.
  const svarade = new Set(d.dagbok.filter((p) => p.data.typ === 'atgard' && p.data.val === 'i-forvag').map((p) => p.data.punkt));
  const rang = (s: string) => ({ utlost: 0, nara: 1 })[s as 'utlost' | 'nara'] ?? 2;
  const punkter = d.allaPunkter
    .filter((p) => p.status !== 'stangd')
    .map((p) => ({
      id: p.id,
      namn: p.namn,
      status: p.status,
      statusNamn: STATUS_NAMN[p.status],
      citat: p.citat ?? '',
      atgard: p.atgard ?? '',
      bolag: p.tes.data.bolag,
      tes: p.tes.id,
      saknarAtgard: p.atgard_angiven === false && !p.atgard && !svarade.has(p.id),
    }))
    .sort((a, b) => rang(a.status) - rang(b.status) || Number(b.saknarAtgard) - Number(a.saknarAtgard) || a.id.localeCompare(b.id));

  // Portföljerna som redan ägde bolaget på affärens dag – ett köp där är ett tillköp i enheten, ingen nyinvestering.
  const agare = await agareIAndraPortfoljer();
  const agsI = (a: { id: string; bolagId: string; portfolj: string; datum: Date; typ: string }) => (a.typ === 'kop' ? agare(a) : []);
  // Affärer som saknar motivering: Beslutsloggens '–'-poster och uppladdade transaktioner som inte står i loggen än.
  const utanMotivering = (await affarerUtanMotivering()).map((a) => ({
    id: a.id,
    datum: iso(a.datum),
    datumText: kort(a.datum),
    bolag: a.bolag,
    bolagId: a.bolagId,
    portfolj: a.portfolj,
    atgard: a.atgard,
    storlek: a.storlek,
    kurs: a.kurs,
    typ: a.typ,
    kalla: a.kalla,
    agsI: agsI(a),
  }));

  // Kön "Komplettera besluten": affärer där motivering eller övertygelse saknas (resten är frivilligt).
  const komplettera = (await affarerAttKomplettera()).map((a) => ({
    id: a.id,
    datum: iso(a.datum),
    datumText: kort(a.datum),
    bolag: a.bolag,
    bolagId: a.bolagId,
    portfolj: a.portfolj,
    atgard: a.atgard,
    storlek: a.storlek,
    kurs: a.kurs,
    typ: a.typ,
    kalla: a.kalla,
    agsI: agsI(a),
    saknas: a.saknas,
    frivilliga: a.frivilliga,
    ny: a.ny,
    motivering: a.motiveringText ? rentText(a.motiveringText).replace(/\s+/g, ' ').slice(0, 400) + (rentText(a.motiveringText).length > 400 ? ' …' : '') : null,
    overtygelse: a.overtygelse,
    skal: a.skal,
    varfor: a.varfor,
    vardedrivare: a.vardedrivare,
    forvantan: a.forvantan,
  }));

  // Motiveringar jag redan skrivit (dagboken och Beslutsloggen), för valet "använd samma motivering" när jag motiverar
  // en affär i samma bolag och riktning inom en månad. Det senaste året räcker – köerna är inte äldre än så.
  const motiveringar = (await tidigareMotiveringar())
    .filter((m) => m.datum >= plusDagar(nu, -400))
    .map((m) => ({
      affar: m.affar,
      inlagg: m.inlagg,
      datum: iso(m.datum),
      datumText: kort(m.datum),
      bolagId: m.bolagId,
      portfolj: m.portfolj,
      typ: m.typ,
      atgard: m.atgard,
      text: m.text,
      overtygelse: m.overtygelse,
      riskReward: m.riskReward,
    }));

  // Målkurserna (översyner, beslut och kompletteringar): beslutet förifylls med den som gällde dagen för affären.
  const malkurser = (await allaMalkurser()).map((m) => ({
    bolagId: m.bolag,
    datum: iso(m.datum),
    datumText: kortAr(m.datum),
    skriven: m.skriven.toISOString(),
    kurs: m.kurs,
    valuta: m.valuta,
    typ: m.kalla as string,
    inlagg: m.post ? m.id : (null as string | null),
  }));
  // Senaste kursen per bolag: uppsidan mot målkursen visas medan jag skriver.
  const senast = Object.fromEntries(
    (await Promise.all([...bolag.keys()].map(async (id) => [id, await senasteKurs(id)] as const)))
      .filter(([, k]) => k)
      .map(([id, k]) => [id, { kurs: k!.kurs.kurs, valuta: k!.kurs.valuta, text: kursText(k!.kurs), dag: kort(k!.fil.data.datum) }]),
  );

  // Inlägg att följa upp eller skriva tillägg till.
  const utdrag = (html?: string) => {
    const t = rentText(html ?? '').replace(/\s+/g, ' ');
    return t.length > 220 ? t.slice(0, 210).replace(/\s+\S*$/, '') + ' …' : t;
  };
  const uppfoljda = new Set(d.dagbok.filter((p) => p.data.typ === 'uppfoljning').map((p) => p.data.avser));
  const inlagg = d.dagbok
    .filter((p) => p.data.typ !== 'tillagg')
    .map((p) => ({
      id: p.id,
      typ: p.data.typ,
      typNamn: DAGBOK_TYP[p.data.typ],
      datumText: kortAr(p.data.datum),
      bolag: p.data.bolag.map((x) => bolag.get(x)?.namn ?? x),
      bolagIds: p.data.bolag,
      utdrag: utdrag(p.rendered?.html),
      forvantan: p.data.forvantan ?? '',
      forvantanDatum: p.data.forvantan_datum ? kortAr(p.data.forvantan_datum) : '',
      forfallen: Boolean(p.data.forvantan_datum && dagStart(p.data.forvantan_datum) <= nu),
      felOm: p.data.fel_om ?? '',
      uppfoljd: uppfoljda.has(p.id),
    }));

  // Översynen: det som gäller för varje innehav just nu – målkurs, kurs, senaste översyn och påminnelser.
  const lagen = await oversynLagen();
  // Kön: innehaven att se över i Följ upp-ordning, för att beta av dem ett i taget (?ko=1).
  const ko = attFoljaUpp(lagen).map((x) => ({ id: x.id, namn: x.namn, anledning: x.paminnelser[0].typ, signal: x.paminnelser[0].signal ?? '' }));
  const oversyn = Object.fromEntries(
    lagen.map((x) => [
      x.id,
      {
        malkurs: x.malkurs ? kursText(x.malkurs) : '',
        malkursDag: x.malkurs ? kortAr(x.malkurs.datum) : '',
        valuta: x.malkurs?.valuta ?? x.kurs?.kurs.valuta ?? '',
        kurs: x.kurs ? kursText(x.kurs.kurs) : '',
        kursDag: x.kurs ? kort(x.kurs.fil.data.datum) : '',
        kvar: x.kvar !== null ? procent(x.kvar) : '',
        sist: x.sist ? kortAr(x.sist) : '',
        tesen: x.tesen ? TESEN_FRAS[x.tesen] : '',
        nastaRapport: x.nastaRapport ? `${x.nastaRapport.data.rapport} ${kort(x.nastaRapport.data.datum)}` : '',
        paminnelser: x.paminnelser.map((p) => ({ typ: p.typ, marke: MARKE[p.typ].text, rubrik: p.rubrik, signal: p.signal ?? '' })),
      },
    ]),
  );
  const valutor = [...new Set(['SEK', 'EUR', 'USD', 'GBP', 'GBX', 'CHF', 'DKK', 'NOK', 'JPY', 'CAD', 'BRL', ...Object.values(oversyn).map((x) => x.valuta).filter(Boolean)])];

  const portfoljer = d.portfoljer.map((p) => ({ id: p.id, namn: p.data.namn }));
  const portfoljerAktiva = d.portfoljer.filter((p) => !p.data.avslutad).map((p) => ({ id: p.id, namn: p.data.namn }));
  // Sålda innehav: det som gäller nu – när de såldes, kursen sedan och villkoret för att bli aktuella igen.
  const salda = (await saldaLista()).map((x) => ({
    id: x.id,
    namn: x.namn,
    portfolj: x.portfolj,
    salt: kortAr(x.salt),
    saljkurs: x.saljkurs ? kursText(x.saljkurs) : '',
    kurs: x.senast ? kursText(x.senast.kurs) : '',
    kursDag: x.senast ? kort(x.senast.fil.data.datum) : '',
    sedan: x.sedan != null ? procent(x.sedan) : '',
    valuta: x.senast?.kurs.valuta ?? x.saljkurs?.valuta ?? '',
    vaknar: x.villkor?.vaknar ?? '',
    niva: x.villkor?.niva ? { kurs: tal(x.villkor.niva.kurs), valuta: x.villkor.niva.valuta, riktning: x.villkor.niva.riktning } : null,
    slapp: Boolean(x.villkor?.slapp),
    villkorDag: x.villkor ? kortAr(x.villkor.post.data.datum) : '',
  }));
  // Analyslistan: läget per bolag, för att förifylla tes och fråga och visa var bolaget står.
  const listan = (await analyslista()).map((x) => ({ id: x.id, namn: x.namn, steg: x.steg, prioritet: x.prioritet, tes: x.tes, fraga: x.fraga, lutning: x.lutning, vaknar: x.vaknar, dom: x.dom, sedan: kortAr(x.sedan) }));
  // Veckoplanen: innevarande vecka och nästa, och den plan som redan finns – i den gamla formen (inlägget veckoplan).
  // Sedan 18 november 2026 skrivs planen i anteckningsboken (fliken Veckoplanering); formuläret fylls inte med den.
  const veckaNu = dennaVecka(nu);
  const veckaNasta = dennaVecka(new Date(nu.getTime() + 7 * 86400000));
  const planer = Object.fromEntries(
    (await Promise.all([veckaNu, veckaNasta].map(async (v) => [v, await veckoplan(v)] as const))).map(([v, p]) => [
      v,
      p && p.kalla === 'veckoplan' ? { mal: p.mal.map((x) => x.text), gora: p.gora.map((x) => x.text) } : null,
    ]),
  );
  // Bedömningen (Portföljkonstruktion): läget per innehav och portfölj – vikten, senaste övertygelse och risk/reward med
  // källa, korg, värdedrivare och faktorer (mina eller Claudes utkast) – för referensrutan, förifyllningen och kön.
  const K = await konstruktion();
  const foljsUpp = new Set((await regler()).portfoljer);
  const bedom = K.portfoljer.flatMap((p) =>
    p.rader.map((r) => ({
      id: r.id,
      namn: r.namn,
      portfolj: p.portfolj.id,
      vikt: r.vikt != null ? pe(r.vikt) : '',
      // Talen för sammanhanget ovanför Varför nu och ögonblicksbilden som sparas med ett nytt beslut (kontext).
      viktTal: r.vikt != null ? Math.round(r.vikt * 100) / 100 : null,
      malviktTal: r.malvikt != null ? Math.round(r.malvikt * 100) / 100 : null,
      overtygelse: r.overtygelse,
      overtygelseKalla: r.overtygelseKalla?.text ?? '',
      riskReward: r.riskReward,
      riskRewardKalla: r.riskRewardKalla?.text ?? '',
      poang: r.poang,
      malvikt: r.malvikt != null ? pe(r.malvikt) : '',
      korg: r.korg,
      vardedrivare: r.vardedrivare,
      faktorer: r.faktorer,
      taggKalla: r.taggKalla,
      bedomningDag: r.bedomning ? kortAr(r.bedomning.data.datum) : '',
      // Saknas bedömningen för ett bolag som ärvs från en annan portfölj (PA-Mini från PA) skrivs den där – inte här –,
      // och en portfölj som inte följs upp (bevakning/regler.yaml) står inte i kön.
      saknar: r.poang == null && r.bedomsI === p.portfolj.id && foljsUpp.has(p.portfolj.id),
    })),
  );
  const konstr = {
    vardedrivare: K.konfig.vardedrivare.map((x) => ({ id: x.id, namn: x.namn })),
    faktorer: K.konfig.faktorer.map((x) => ({ id: x.id, namn: x.namn })),
    korgar: K.konfig.korgar.map((x) => ({ id: x.id, namn: x.namn })),
  };

  const runda = (x: number | null | undefined) => (x === null || x === undefined ? null : Math.round(x * 10) / 10);
  const kortText = (s: string, max: number) => {
    const t = rentText(s).replace(/\s+/g, ' ').trim();
    return t.length > max ? t.slice(0, max - 10).replace(/\s+\S*$/, '') + ' …' : t;
  };

  // Stora utfall: beslut som gått mycket bättre eller sämre än index vid 3, 6 eller 12 månader (gränserna i
  // bevakning/regler.yaml) och väntar på min uppföljning – med motiveringen och det jag skrev vid tidigare horisonter.
  const H_NAMN: Record<string, string> = Object.fromEntries(UPPF_HORISONTER.map((h) => [h.k, h.namn]));
  const utfallKo = (await storaUtfall(nu)).map((x) => {
    const post = d.beslut.find((b) => b.id === x.id);
    const u = post ? beslutsUppgifter(x.id, d.dagbok, post.data) : beslutsUppgifter(x.id, d.dagbok);
    const motivering = post && !saknarMotivering(post.data.motivering) ? post.data.motivering : (u.inlagg.find((p) => p.data.typ === 'beslut')?.body ?? '');
    return {
      nyckel: x.nyckel,
      id: x.id,
      bolag: x.bolag,
      bolagId: x.bolagId,
      portfolj: x.portfolj,
      typ: x.typ,
      atgard: post?.data.atgard ?? KATEGORI[x.kategori],
      antal: x.affarer.length,
      datum: iso(x.datum),
      datumText: kortAr(x.datum),
      horisont: x.horisont,
      horisontNamn: H_NAMN[x.horisont],
      utfall: runda(x.utfall)!,
      ratt: x.ratt,
      abs: runda(x.abs),
      index: runda(x.index),
      motivering: motivering ? kortText(motivering, 500) : '',
      overtygelse: u.overtygelse,
      riskReward: u.riskReward,
      varfor: u.varfor ? VARFOR[u.varfor] : '',
      forvantan: u.forvantan ?? '',
      felOm: u.felOm ?? '',
      tidigare: d.dagbok
        .filter((p) => p.data.typ === 'uppfoljning' && p.data.avser_beslut === x.id)
        .map((p) => ({ horisont: H_NAMN[p.data.horisont ?? ''] ?? '', bedomning: BEDOMNING[p.data.bedomning ?? ''] ?? '', text: kortText(p.body ?? '', 300), datumText: kortAr(p.data.datum) })),
    };
  });
  const utfallGrans = (await regler()).stora_utfall.grans;

  // Facit i beslutsformuläret: träffbilden per sorts beslut (Skicklighet), briefens flaggor de senaste 120 dagarna
  // (för flaggan på affärens dag), och aktiens utveckling mot index de senaste tre månaderna.
  const facit = await facitGrupper();
  const ALLVAR: Record<string, number> = { atgard: 3, bevaka: 2, ljuspunkt: 1 };
  const briefFlaggor = d.dagar
    .filter((b) => b.data.datum >= plusDagar(nu, -120))
    .map((b) => {
      const f: Record<string, string> = {};
      for (const fl of b.data.flaggor ?? []) for (const id of fl.bolag ?? []) if (!f[id] || (ALLVAR[fl.typ] ?? 0) > (ALLVAR[f[id]] ?? 0)) f[id] = fl.typ;
      return { datum: iso(b.data.datum), f };
    })
    .sort((a, b) => b.datum.localeCompare(a.datum));
  const fore1: Record<string, number> = {};
  const fore3: Record<string, number> = {};
  for (const b of bolag.values())
    for (const p of portfoljerAktiva) {
      const r1 = runda(await relativSenaste(b.id, p.id, 30));
      if (r1 !== null) fore1[`${b.id}:${p.id}`] = r1;
      const r = runda(await relativSenaste(b.id, p.id));
      if (r !== null) fore3[`${b.id}:${p.id}`] = r;
    }
  // Sammanhanget ovanför Varför nu – det som avgjorde tidpunkten, räknat ur repot och visat innan jag svarar, utan förval:
  // rapportkalendern och översynerna per bolag (analyserna står i `analyser`), för en ny affär räknade mot affärens dag
  // i formuläret. Kursfilernas senaste dag avgör hur gammal utvecklingen mot index är.
  const rapportDagar: Record<string, { d: string; r: string }[]> = {};
  for (const r of await getCollection('rapporter')) (rapportDagar[r.data.bolag] ??= []).push({ d: iso(r.data.datum), r: r.data.rapport });
  for (const v of Object.values(rapportDagar)) v.sort((a, b) => a.d.localeCompare(b.d));
  const oversynDagar: Record<string, string[]> = {};
  for (const p of d.dagbok) if (p.data.typ === 'oversyn' && p.data.bolag[0]) (oversynDagar[p.data.bolag[0]] ??= []).push(iso(p.data.datum));
  for (const v of Object.values(oversynDagar)) v.sort();
  const kursDag = iso((await kursfiler()).at(-1)?.data.datum ?? nu);
  // För affärer i köerna som redan står i Beslutsloggen: sammanhanget som sidan Skicklighet räknade det, på affärens dag.
  const iKoerna = new Set([...utanMotivering.map((a) => a.id), ...komplettera.map((a) => a.id)]);
  const S = await skicklighet();
  const skPerId = new Map(S.affarer.map((a) => [a.id, a]));
  const affarKontext = Object.fromEntries(
    S.affarer
      .filter((a) => iKoerna.has(a.id))
      .map((a) => [
        a.id,
        {
          rapportSedan: a.rapportSedan,
          rapportTill: a.rapportTill,
          m1: runda(a.fore['1m']),
          m3: runda(a.fore['3m']),
          analysDagar: a.analysDagar,
          oversynDagar: a.oversynDagar,
          byte: a.par
            .map((id) => skPerId.get(id))
            .filter((x) => x !== undefined)
            .map((x) => ({ bolag: x.bolag, typ: x.typ, datum: iso(x.datum) })),
        },
      ]),
  );
  // Analyserna på sajten (utom de ersatta), att hänvisa till när en affär loggas eller kompletteras.
  const analyser = d.analyser
    .filter((a) => a.data.status !== 'ersatt')
    .map((a) => ({
      id: a.id,
      titel: a.data.titel,
      bolagId: a.data.bolag_id,
      datum: a.data.datum ? iso(a.data.datum) : '',
      datumText: a.data.datum ? kortAr(a.data.datum) : (a.data.datum_text ?? ''),
      format: a.data.typ ?? '',
      status: a.data.status ?? '',
    }));
  // Lärdomsbanken: lärdomarna som kort, och bolagens korg, värdedrivare och bransch – för rutan "Lärdomar från liknande
  // lägen" i beslutsformuläret (src/lib/lardomsmatch.ts räknar likheten i webbläsaren).
  const lardomar = (await allaLardomar()).map(somKort);
  const lardomBolag: Record<string, { korg: string | null; vardedrivare: string[]; sektor: string | null }> = {};
  for (const i of d.innehav) {
    const r = K.portfoljer.flatMap((p) => p.rader).find((x) => x.id === i.data.bolag_id);
    const u = K.konfig.utkast[i.data.bolag_id];
    lardomBolag[i.data.bolag_id] ??= { korg: r?.korg ?? u?.korg ?? null, vardedrivare: r?.vardedrivare ?? u?.vardedrivare ?? [], sektor: bransch(i.data.sektor) };
  }
  const lardomNamn = {
    varfor: VARFOR,
    kategori: KATEGORI,
    korg: Object.fromEntries(K.konfig.korgar.map((k) => [k.id, k.namn])),
    vardedrivare: Object.fromEntries(K.konfig.vardedrivare.map((v) => [v.id, v.namn])),
  };
  // Möjlighetstavlan: min senaste värdetillväxt per bolag (bedömningarna) och standarden per korg – för bedömningen.
  const egenTillvaxt: Record<string, { varde: number; datumText: string }> = {};
  for (const p of [...d.dagbok].sort((a, b) => b.data.datum.getTime() - a.data.datum.getTime() || b.data.skriven.getTime() - a.data.skriven.getTime()))
    if (p.data.typ === 'bedomning' && typeof p.data.vardetillvaxt === 'number')
      for (const b of p.data.bolag) egenTillvaxt[b] ??= { varde: p.data.vardetillvaxt, datumText: kortAr(p.data.datum) };
  const mojStandard = (await mojRegler()).standard;
  // Formen på underlaget är SkrivData i src/lib/skrivtyper.ts – skriptet på sidan läser det som den typen.
  const payload = {
    lardomar,
    lardomBolag,
    lardomNamn,
    egenTillvaxt,
    mojStandard,
    bolag: [...bolag.values()].sort((a, b) => a.namn.localeCompare(b.namn, 'sv')),
    analyser,
    bedom,
    konstr,
    punkter,
    utanMotivering,
    komplettera,
    motiveringar,
    malkurser,
    senast,
    uppgifter: BESLUT_UPPGIFTER,
    skalNamn: SKAL,
    varforNamn: VARFOR,
    varforHjalp: VARFOR_HJALP,
    varforInfo: VARFOR_INFO,
    trotsNamn: TROTS,
    utfall: utfallKo,
    utfallGrans,
    facit,
    briefFlaggor,
    fore1,
    fore3,
    affarKontext,
    rapportDagar,
    oversynDagar,
    kursDag,
    inlagg,
    portfoljer,
    salda,
    oversyn,
    ko,
    listan,
    veckor: [veckaNu, veckaNasta],
    planer,
    idag: iso(nu),
  };
  // Det formulärets markup använder direkt (portföljvalen, bedömningens listor, bolagen, sålda och valutorna).
  return { payload, bolag, portfoljer, portfoljerAktiva, konstr, salda, valutor };
}
