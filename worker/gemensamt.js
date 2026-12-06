// Noterat – Workern: Det alla delar av Workern delar: inläggens typer, gränser och mönster (samma som i scripts/kontroll.py och
// src/content.config.ts), svaret som JSON, tiden i Stockholm och små hjälpare.
// Ingången och vägvalet står i worker/index.js.

import { text } from './inlaggsdelar.js';

export const TYPER = ['beslut', 'oversyn', 'tanke', 'atgard', 'uppfoljning', 'tillagg', 'pipeline', 'veckoplan', 'avbock', 'komplettering', 'salt', 'bedomning', 'forslag', 'dcf', 'markering', 'sparring', 'simulering', 'rapport', 'malkurs', 'sparat', 'text', 'bevakningslista', 'databank', 'anteckning', 'ide'];
// Anteckningar (typ anteckning, sidan /anteckningar/ och fliken Anteckningar på bolagssidan, sedan 16 november 2026):
// mina anteckningar om bolagen – det som förut stod i OneNote. Sorten är tanke, egen analys, bolagsmöte,
// kvartalsuppföljning eller spontan tanke. Varje anteckning har ett id (an-…); det senaste inlägget per id gäller –
// Ändra sparar ett nytt inlägg med samma id (en ny version; de gamla står kvar) och Ta bort ett inlägg med
// borttagen: true. prova: true = Sparringpartnern prövar just den versionen. Samma värden som scripts/kontroll.py,
// src/content.config.ts och src/lib/anteckningar.ts.
export const ANTECKNING_ID = /^an-[a-z0-9]{6,24}$/;
export const ANTECKNING_SORT = ['tanke', 'analys', 'mote', 'kvartal', 'spontan'];
export const ANTECKNING_SORT_NAMN = { tanke: 'Tanke', analys: 'Egen analys', mote: 'Bolagsmöte', kvartal: 'Kvartalsuppföljning', spontan: 'Spontan tanke' };
export const ANTECKNING_LANG = 60000; // tecken – en egen analys på några sidor ryms med marginal
// En DCF för ett bolag (sidan /dcf/<bolag>/): antagandena i procent, utgångsläget (senaste helåret, kursen) och värdet när
// den sparades. Antagandena är drivarna år 1–10 (version 2: ett tal eller null = som året före – Excel-modellens rader
// 9–37); den första formen – tillväxt och EBIT-marginal år 1–3 och resten som ett tal var – tas fortfarande emot.
// Förvärven och förvärvsavskrivningarna (PPA) är frivilliga rader (sedan 1 november 2026), liksom marginalradens drivare
// (EBIT eller EBITA), värderingsdagen och bryggan till aktievärdet. Gränserna är desamma som i src/lib/dcf.ts (GRANSER).
export const DCF_RADER = {
  tillvaxt: [-50, 100],
  ebitda: [-100, 100],
  marginal: [-100, 100],
  capex: [0, 100],
  rorelsekapital: [-100, 200],
  skatt: [0, 60],
  ovriga: [-50, 50],
  sbc: [0, 50],
  leasing: [0, 50],
  brutto: [-100, 100],
  ranta: [0, 30],
  utdelning: [0, 100],
  kortfristiga: [0, 1000],
  skuldandel: [0, 100],
};
/** Raderna som kan saknas – en DCF sparad före 1 november 2026 har dem inte (då är de noll). */
export const DCF_RADER_VALFRIA = { ppa: [0, 50], forvarv: [0, 100] };
/** Posterna mellan företagsvärdet och aktievärdet (miljoner): minoriteter, preferensaktier och pensioner dras av,
 *  intressebolag läggs till – alla positiva tal; övrigt med sitt tecken. */
export const DCF_BRYGGA = { minoritet: [0, 1e9], intressebolag: [0, 1e9], preferens: [0, 1e9], pension: [0, 1e9], ovrigt: [-1e9, 1e9] };
export const ISO_DAG = /^\d{4}-\d{2}-\d{2}$/;
export const MANADER = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];
export const DCF_RAD_NAMN = {
  ppa: 'förvärvsavskrivningarna',
  forvarv: 'förvärven',
  tillvaxt: 'tillväxten',
  ebitda: 'EBITDA-marginalen',
  marginal: 'EBIT-marginalen',
  capex: 'capex',
  rorelsekapital: 'rörelsekapitalet',
  skatt: 'skattesatsen',
  ovriga: 'de övriga rörelseposterna',
  sbc: 'de aktierelaterade ersättningarna',
  leasing: 'de nya leasingavtalen',
  brutto: 'bruttomarginalen',
  ranta: 'räntan på nettoskulden',
  utdelning: 'utdelningen',
  kortfristiga: 'de kortfristiga skulderna',
  skuldandel: 'de långfristiga skulderna',
};
export const DCF_KRAV = { avkastningskrav: [1, 30], laneranta: [0, 30], g: [-5, 10] };
/** Balansräkningen senaste helåret (miljoner) – prognosens utgångsläge. */
export const DCF_BALANS = ['kassa', 'ks', 'mat', 'fin', 'imm', 'ovriga', 'ta', 'ls', 'ek'];
export const DCF_AR = { tillvaxt: [-50, 100], marginal: [-100, 100] };
export const DCF_TAL = {
  tillvaxt_mellan: [-20, 50],
  marginal_mellan: [-50, 90],
  capex: [0, 100],
  avskrivningar: [0, 100],
  rorelsekapital: [-100, 200],
  skatt: [0, 60],
  avkastningskrav: [1, 30],
  laneranta: [0, 30],
  g: [-5, 10],
};
export const DCF_NAMN = {
  tillvaxt: 'tillväxten',
  marginal: 'EBIT-marginalen',
  tillvaxt_mellan: 'tillväxten år 4–10',
  marginal_mellan: 'EBIT-marginalen från år 4',
  capex: 'capex',
  avskrivningar: 'avskrivningarna',
  rorelsekapital: 'rörelsekapitalet',
  skatt: 'skattesatsen',
  avkastningskrav: 'avkastningskravet',
  laneranta: 'låneräntan',
  g: 'den eviga tillväxten',
};
// Yahoo-formen av tickern (KAR.ST, KSP.IR, MSFT) – kursjobbet letar upp ett bolag utanför portföljerna med den.
export const TICKER = /^[A-Z0-9][A-Z0-9.\-]{0,19}$/;
// Mitt besked om ett förslag i Tes-banken (F1, F2 … i tesbank/oversikt.md), lämnat med knapparna på sajten: godkänt,
// ändrat (godkänt med min lydelse, som är texten), avvisat (texten är skälet, frivilligt) eller ångrat, som tar
// tillbaka det förra beskedet. Det senaste beskedet per förslag gäller; veckokörningen för in det i Tes-banken.
export const BESKED = ['godkant', 'andrat', 'avvisat', 'angrat'];
export const BESKED_NAMN = { godkant: 'Godkänt', andrat: 'Ändrat', avvisat: 'Avvisat', angrat: 'Ångrat' };
export const FORSLAG_ID = /^F\d{1,4}$/;
// Min avbockning av ett svar i sparringen (knappen Läst på /sparring/): svarets id och beskedet – läst, eller oläst igen.
export const SPARRING_ID = /^[a-z0-9][a-z0-9-]{0,79}$/;
export const SPARRING_BESKED = ['last', 'olast'];
export const SPARRING_BESKED_NAMN = { last: 'Läst', olast: 'Oläst igen' };
// Min avbockning av en rapport (knappen Läst på /rapportlasning/<id>/ och under Att göra): rapportsidans id –
// dagen, bolaget och perioden, t.ex. 2026-11-03-verisure-q3-2026 – och samma besked som i sparringen.
// Min dom över en idé i idégenereringen (ideer/_om-ideer.md): körningens id, bolagets ticker som den står i körningen
// (Bloombergs form, t.ex. ADBE US), domen – nej eller ångrat – och skälet. Nästa körning läser nejen.
// (en påfyllning heter ÅÅÅÅ-MM-DD-pafyllning)
export const IDE_ID = /^\d{4}-\d{2}-\d{2}(-[a-z0-9-]{1,30})?$/;
export const IDE_TICKER = /^[A-Z0-9][A-Z0-9.\/-]{0,11} [A-Z]{2}$/;
export const IDE_DOM = ['nej', 'angrat'];
export const IDE_SKAL = ['dyr', 'kvalitet', 'kanner', 'utanfor', 'cyklisk', 'liten', 'annat'];
export const IDE_SKAL_NAMN = {
  dyr: 'värderingen lockar inte',
  kvalitet: 'kvaliteten håller inte',
  kanner: 'känner bolaget – inte intressant nu',
  utanfor: 'utanför det jag vill äga',
  cyklisk: 'för cykliskt – vinsten är på toppen',
  liten: 'för litet eller för illikvitt',
  annat: 'annat',
};
export const RAPPORT_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9][a-z0-9-]{0,79}$/;
// Bedömning av ett innehav (Portföljkonstruktion): korgen, och värdedrivare och faktorer som id:n ur konstruktion/regler.yaml
// (listorna finns inte här – formen kontrolleras, sajten slår upp namnen).
export const KORG = ['karna', 'tillvaxt', 'special'];
export const TAGG = /^[a-z0-9][a-z0-9-]{0,39}$/;
export const taggLista = (v) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string' && TAGG.test(x)))] : []);
// Sålda innehav: vad som skulle göra bolaget aktuellt igen – en kursnivå (under eller över) och/eller en händelse.
export const RIKTNING = ['under', 'over'];
// Analyslistan: ett bolags steg – på listan, i djupanalysen, avfärdat (med varför och vad som väcker det) eller investerat –
// eller raderat: borttaget från listan utan att avfärdas (knappen radera på sidan, t.ex. ett bolag inlagt två gånger).
export const STEG = ['lista', 'djup', 'analys', 'avfardad', 'investerad', 'raderad'];
export const DOM = ['investera', 'fortsatt', 'avfarda'];
// En flytt på analyslistan (flytt: true), sparad när jag drar ett kort på sidan: bara en ny plats – prioriteten
// (gruppen) och bolaget kortet lades ovanför (fore, bolagets id på listan; saknas när kortet lades sist i gruppen).
// En flytt i Djupanalys (steg: djup, sedan 6 november 2026): bara kortens ordning – fore, utan prioritet.
export const PRIORITET_NAMN = { 1: 'Nu', 2: 'Snart', 3: 'Sen' };
export const LIST_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
export const arFlytt = (in_) => in_.flytt === true || in_.flytt === 'true';
// Med ett klick (snabb: true, sedan 6 november 2026): knappen Djupanalys på analyslistan och i förstudien tar bolaget
// till Djupanalys utan formulär – sajtens text, inga egna ord. Djupdykningen utgår då från mina markeringar och frågor
// i förstudien. Ångra är samma sak tillbaka: steg lista med prioriteten och fore, raden den stod ovanför.
export const arSnabb = (in_) => in_.snabb === true || in_.snabb === 'true';
export const VECKA = /^\d{4}-V\d{2}$/;
// Varför nu – det som avgjorde att en affär görs just då. Obligatoriskt i varje beslut sedan 30 oktober 2026 och ersätter
// typ av skäl (skal), som står kvar i de äldre inläggen men inte tas emot längre.
export const VARFOR = ['bolaget', 'priset', 'analysen', 'portfoljen', 'byte'];
export const VARFOR_NAMN = { bolaget: 'bolaget', priset: 'priset', analysen: 'analysen eller planen', portfoljen: 'portföljen', byte: 'byte' };
// Ett köp mot briefens 🟡/🔴 eller i ett bolag utan tes: en mening om varför ändå (trots) och vad det gick emot.
export const TROTS_MOT = ['bevaka', 'atgard', 'utan-tes'];
// Uppföljning av ett stort utfall: horisonten efter beslutet.
export const HORISONT = ['3m', '6m', '12m'];
// En tanke kan märkas till måndagen, analyslistan, månadsbrevet – eller lärdomsbanken (sidan Lärdomar).
export const MARKNING = ['mote', 'pipeline', 'manadsbrev', 'lardom'];
export const EFFEKT = ['starkare', 'oforandrad', 'svagare'];
export const VAL = ['foljer', 'avviker', 'andrar', 'i-forvag', 'stanger'];
export const BEDOMNING = ['ratt-ratt', 'ratt-fel', 'fel-ratt', 'fel-fel'];
export const BEDOMNING_NAMN = { 'ratt-ratt': 'Rätt av rätt skäl', 'ratt-fel': 'Rätt men tur', 'fel-ratt': 'Fel men otur', 'fel-fel': 'Fel' };
// Lärdomen i en mening (uppföljningen) – det som visas i lärdomsbanken och i beslutsformuläret.
export const LARDOM_MAX = 300;
// Värdetillväxten per år i bedömningen (procent, Möjlighetstavlan): ett rimligt spann, inte en prognos.
export const VARDETILLVAXT_MIN = -20;
export const VARDETILLVAXT_MAX = 50;
export const ANLEDNING = ['rapport', 'handelse', 'kurs', 'malkurs', 'regelbunden', 'signal', 'annat'];
export const TESEN = ['haller', 'starkare', 'svagare', 'bruten'];
// En målkurs satt direkt (typ malkurs – rutan Sätt målkurs på bolagssidan, Innehav, Att göra och Möjligheter), utan
// översyn eller DCF: frivilligt hur den satts och ett spann, ett lågt och ett högt fall.
export const METOD = ['multipel', 'konsensus', 'delar', 'omdome'];
export const METOD_NAMN = { multipel: 'multipel', konsensus: 'analytikernas konsensus', delar: 'summan av delarna', omdome: 'eget omdöme' };
export const DATUM = /^\d{4}-\d{2}-\d{2}$/;
// Risk/reward är obligatorisk för affärer (typ beslut) med datum från och med den här dagen.
export const RISK_REWARD_FRAN = '2026-10-29';
export const PUNKT = /^[A-ZÅÄÖ0-9]+(-[A-Za-zÅÄÖåäö0-9]+)*-\d+$/;
export const INLAGG_ID = /^\d{4}-\d{2}-\d{2}-\d{4}(-[a-z0-9-]+)?$/;
export const BESLUT_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/;
export const SIGNAL_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/;
export const VALUTA = /^[A-Z]{3}$/;
export const BOLAG_ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
// Bevakningslistan (knappen Bevaka): rollen, nivån och kopplingen (till – innehavens id, indexet eller tesen). Samma ord
// som src/lib/bevakningslista.ts.
export const ROLL = ['peer', 'kund', 'leverantor', 'index', 'tema', 'mote', 'lage'];
export const ROLL_TILL = { peer: 'peer till', kund: 'kund till', leverantor: 'leverantör till', index: 'indextung i', tema: 'tema', mote: 'möte', lage: 'väntar på läge' };
export const NIVA = ['folj', 'noga'];
export const NIVA_NAMN = { folj: 'följ', noga: 'följ noga' };
export const KORT = 600; // tecken i korta fält
// Markeringar i en text på sajten – förstudierna, analyserna, briefer och brev, rapportsäsongen: överstrykningar i gult,
// grönt eller rött med en frivillig kommentar (mina ord). Sidan samlar dem och skickar dem som ett inlägg per sida och
// läsning (typ markering, listan markeringar). Varje markering har ett id och varje ändring ett eget (andring); det
// senaste inlägget per markering gäller – en ny färg eller kommentar blir ett nytt inlägg, en borttagen markering ett
// inlägg med borttagen: true. Texten (citat) och några tecken före och efter (fore, efter) hittar platsen i texten igen.
// Sedan 2 november 2026 har varje markering också sitt bolag (bolag, bolagens id) – gissat ur rubriken, ändrat av mig –
// så att bolagssidan kan samla frågorna och teserna om bolaget.
export const FARG = ['gul', 'gron', 'rod'];
export const FARG_NAMN = { gul: 'Gul', gron: 'Grön', rod: 'Röd' };
export const MARKERING_ID = /^mk-[a-z0-9]{6,24}$/;
export const ANDRING_ID = /^[a-z0-9]{6,24}$/;
export const SIDA = /^\/[A-Za-z0-9][A-Za-z0-9\-/]{0,160}\/$/;
export const MARKERINGAR_MAX = 60;
export const CITAT_MAX = 3000;
export const OMGIVNING_MAX = 64;
export const KOMMENTAR_MAX = 4000;
export const LANG = 20000; // tecken i texten
// Sparat (typ sparat, sidan /sparat/): något jag vill gå tillbaka till och kanske använda i månadsbrevet – ett svar i
// sparringen, en markerad text, en hel sida på sajten, en länk utanför sajten eller en egen anteckning – med varför
// (kommentar, mina ord), ett tema och om det ska med i månadsbrevet. Varje sparad post har ett id (sparat); det senaste
// inlägget per id gäller – en ändring blir ett nytt inlägg och Ta bort ett inlägg med borttagen: true.
export const SPARAT_ID = /^sp-[a-z0-9][a-z0-9-]{2,99}$/;
export const SPARAT_SLAG = ['sparring', 'markering', 'sida', 'lank', 'anteckning'];
export const SPARAT_SLAG_NAMN = { sparring: 'Sparringsvar', markering: 'Markerad text', sida: 'Sida', lank: 'Länk', anteckning: 'Anteckning' };
export const ANKARE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/;
export const UTDRAG_MAX = 3000; // den markerade texten eller början av sidan, sparad som den såg ut
export const LANK_CITAT_MAX = 600; // en länk utanför sajten: bara en kort mening ur texten – resten med egna ord
export const URL_MAX = 1000;
// En text i texter/ (ett mail till kollegorna, ett blogginlägg – Claudes utkast, sidan /texter/<id>/): mitt besked att den
// skickats eller publicerats (typ text, avser = textens id), med den slutliga versionen som texten när jag ändrat något –
// mina ord –, eller att den inte ska skickas (struken, med mitt skäl som texten). utkast tar tillbaka beskedet. Det
// senaste per text gäller.
export const TEXT_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9][a-z0-9-]{0,99}$/;
export const TEXT_BESKED = ['skickad', 'publicerad', 'struken', 'utkast'];
export const TEXT_BESKED_NAMN = { skickad: 'Skickat', publicerad: 'Publicerat', struken: 'Skickas inte', utkast: 'Tillbaka till utkast' };
// Min analys i Analysdatabanken (typ databank, sidan /analysdatabank/<bolag>/, analysdatabank/_om-analysdatabanken.md):
// avser = Claudes utkast i analysdatabank/utkast/ (ÅÅÅÅ-MM-DD-<bolag>). version = en sparad version (texten är hela
// analysen, mina ord), godkand = godkänd och publicerad i banken (texten är den godkända analysen; riktkursen som
// malkurs och valuta, köpintervallet kop_lag och kop_hog, övertygelse och risk/reward), struken = läggs inte i banken
// (texten är mitt skäl). uppfoljd = min uppföljning av ett nej på analyslistan som rört sig mycket (avser = avfärdandets
// inlägg i dagboken, horisont, utfall i procent och bedomning). Det senaste per utkast gäller; versionerna står kvar.
export const DATABANK_UTKAST = /^\d{4}-\d{2}-\d{2}-[a-z0-9][a-z0-9-]{0,59}$/;
export const DATABANK_BESKED = ['version', 'godkand', 'struken', 'uppfoljd'];
export const DATABANK_BESKED_NAMN = { version: 'Ny version', godkand: 'Godkänd', struken: 'Läggs inte i banken', uppfoljd: 'Nejet uppföljt' };
export const DATABANK_LANG = 60000; // tecken – en analys på 2–3 sidor med tabeller ryms med marginal
export const DAGBOK_ID = /^\d{4}-\d{2}-\d{2}-\d{4}-[a-z0-9][a-z0-9-]{0,99}$/;
// Idékällan när ett bolag läggs på analyslistan (sedan 9 november 2026) – trattens statistik på Analysdatabanken.
export const IDEKALLA = ['holt', 'screen', 'mote', 'innehav', 'rapport', 'sparring', 'analytiker', 'media', 'annat'];

export async function sha256Hex(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function svar(status, data) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

// ---------------------------------------------------------------- Tid i Stockholm

export function stockholm(d = new Date()) {
  const f = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Stockholm',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
    timeZoneName: 'longOffset',
  });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  const offset = (p.timeZoneName || 'GMT+01:00').replace('GMT', '') || '+00:00';
  const dag = `${p.year}-${p.month}-${p.day}`;
  return { dag, hhmm: `${p.hour}${p.minute}`, klockslag: `${p.hour}.${p.minute}`, iso: `${dag}T${p.hour}:${p.minute}:${p.second}${offset === '' ? '+00:00' : offset}` };
}

export function base64Bytes(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export const htmlEsc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
