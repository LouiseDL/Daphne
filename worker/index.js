// Noterat – Worker framför den statiska sajten.
//
// Allt utom /api/* serveras direkt ur dist/ (wrangler.jsonc: assets.run_worker_first = ["/api/*"]).
//   GET  /api/vem     vem som är inloggad via Cloudflare Access, och om den får skriva i dagboken
//   POST /api/dagbok  sparar ett dagboksinlägg som en egen fil i dagbok/ÅÅÅÅ/ i GitHub-repot – också avbockningar
//                     i veckoplanen och beskeden om Tes-bankens förslag, som sparas med ett klick på sidorna,
//                     DCF:erna från sidan /dcf/<bolag>/ (typ dcf), markeringarna i texterna (typ markering) och det
//                     jag sparar med Spara – ett sparringsvar, en markerad text, en sida, en länk, en anteckning (typ
//                     sparat, sidan /sparat/) – och att en text i texter/ skickats eller publicerats, med den slutliga
//                     versionen, eller inte ska skickas (typ text, knapparna på /texter/<id>/) – och mina anteckningar
//                     om bolagen (typ anteckning, sidan /anteckningar/ och fliken Anteckningar på bolagssidan: en ny
//                     version per ändring, med samma id)
//   POST /api/bild    sparar en bild som klistrats in eller valts på skrivsidan i public/bilder/dagbok/ÅÅÅÅ/;
//                     inlägget länkar den med ![…](/bilder/dagbok/ÅÅÅÅ/…)
//   POST /api/transaktioner  sparar en uppladdad transaktionslista som en fil i transaktioner/ (sidan /transaktioner/)
//   POST /api/analys  sparar en egen analys (Word, PowerPoint, Excel eller PDF) som bifogats när en affär loggas eller
//                     kompletteras: originalet i public/analyser/uppladdade/ÅÅÅÅ/ och analysens sida analyser/<bolag>/<id>.md;
//                     inlägget länkar den med [Analys: …](/analyser/<id>/)
//   POST /api/modell  sparar Excelmodellen (DCF-mallen med Bloomberg-data, .xlsm eller .xlsx) som jag laddar upp på
//                     analyslistan när ett bolag tas till Djupanalys, eller på Djupanalys-kortet: filen i grenen filer
//                     (modeller/<bolag>/ÅÅÅÅ-MM-DD-HHMM.xlsm) och posten dcf/modeller/<bolag>/ÅÅÅÅ-MM-DD-HHMM.yaml, som
//                     sajten och djupdykningens kö läser. Frivilligt – djupdykningen görs också utan modell
//   POST /api/dcf-granskning  knappen Granska med Claude på /dcf/<bolag>/: frågar Claude (nyckeln ANTHROPIC_API_KEY, en
//                     hemlighet i Cloudflare) om bolagets mål och om antagandena, och sparar granskningen i
//                     dcf/granskning/<bolag>/ÅÅÅÅ-MM-DD-HHMM.yaml (prompter/dcf-granskning.md)
//   POST /api/motesforberedelse  knappen Förbered möte på bolagssidan: Claude skriver en frågeguide inför ett möte ur
//                     bolagets underlag på sajten (prompter/motesforberedelse.md) och Workern sparar den i
//                     motesforberedelser/ÅÅÅÅ/ÅÅÅÅ-MM-DD-HHMM-<bolag>.md
//   POST /api/analysgranskning  knappen Granska på /analysdatabank/<bolag>/: Sparringpartnern som djävulens advokat
//                     granskar analysen jag har framför mig (prompter/analysgranskning.md) och Workern sparar granskningen i
//                     analysdatabank/granskning/ÅÅÅÅ/ÅÅÅÅ-MM-DD-HHMM-<bolag>.md
//   POST /api/pdf     knappen PDF ovanför en förstudie, analys, brief eller rapportsäsong (src/lib/pdf.ts): sidan som den
//                     ser ut i webbläsaren – med eller utan markeringarna och kommentarerna inskrivna – kommer som
//                     självförsörjande HTML (gzip-packad när webbläsaren kan, X-Innehall: gzip) och görs till en A4-PDF
//                     av Cloudflares huvudlösa webbläsare (Browser Run, bindningen BROWSER i wrangler.jsonc). Ingenting
//                     sparas; filen laddas ner direkt. Den som är inloggad via Access får göra PDF:er, inte bara SKRIVARE.
//   POST /api/dela     knappen Dela med … och tankarna på sidan Delat: ett utskick i delat/ut/ÅÅÅÅ/ (worker/delning.js);
//                     arbetsflödet Dela kopierar saken till mottagarens repo.
//   POST /api/korning  knapparna på sidan Agenter: Pausa, Starta och modellvalet (Fable 5.1 · Opus 5.5) för en körning.
//                     Varje klick sparas som ett nytt besked i bevakning/besked/ÅÅÅÅ/ÅÅÅÅ-MM-DD-HHMMSS-<körning>.yaml;
//                     arbetsflödet Körningsbesked (.github/workflows/korningsbesked.yml) för in det i
//                     bevakning/korningar.yaml (aktiv, arbetsmodell, modell) – Workern ändrar aldrig filen själv
//   GET  /api/buffert  hur många markeringar och kvittenser som väntar i bufferten på att läggas i repot, och sedan när
//   GET  /api/sok     sökning på betydelse (worker/sok.js): frågan embeddas med Workers AI och de närmaste bitarna ur
//                     Vectorize-indexet daphne-sok visas; /api/sok/status visar hur långt indexeringen kommit och
//                     POST /api/sok/svar låter Claude svara ur utdragen (prompter/sok-svar.md, bara SKRIVARE).
//                     Indexet fylls av den schemalagda delen (scheduled, varje minut) ur sajtens /sokindex/*.json.
//   GET  /api/simulering   utkastet på /portfoljsimulering/ (målvikterna och inställningarna per portfölj) ur KV
//   POST /api/simulering   sparar utkastet i KV medan jag arbetar (nyckeln simulering:<portfölj>, bara SKRIVARE) – det
//                     skrivs över varje gång och står aldrig i repot; finns kvar tills jag ändrar det, på alla enheter
//   GET  /api/originalet?dok=<rapportens id>-<rapport|presentation>  bolagets rapport eller presentation som PDF, för
//                     rapportsidan /rapportlasning/<id>/ (src/lib/originalet.ts) – bara dokumenten i sajtens förteckning
//                     /rapportdokument/originalen.json, hämtade en gång och sparade i Cloudflares cache; inget i repot.
//                     SEC:s HTML-dokument (de amerikanska bolagens pressmeddelanden) görs till PDF av Browser Run – i
//                     förväg av den schemalagda delen (forladda, en per minut) eller första gången de öppnas – och sparas
//                     i KV (nycklarna original:<dok>:…), så att de görs en gång och öppnas direkt
//
// Säkerhet: hela domänen ligger bakom Cloudflare Access. Workern kontrollerar ändå Access-tokenet
// (signatur, aud, iss, giltighetstid) och släpper bara igenom e-postadressen i SKRIVARE. Den kan
// bara skapa nya filer i dagbok/, public/bilder/dagbok/, transaktioner/, analyser/,
// public/analyser/uppladdade/, dcf/granskning/, dcf/modeller/, motesforberedelser/, analysdatabank/granskning/ och bevakning/besked/ – aldrig ändra eller ta bort något – och nyckeln (GITHUB_TOKEN, en
// hemlighet i Cloudflare) når bara repot noterat. Det som sparats ändras aldrig; ändringar blir
// tillägg. scripts/kontroll.py stoppar bygget om ett sparat inlägg ändrats.
//
// Workern är uppdelad i en fil per uppgift; den här filen är bara ingången – vägvalet för
// /api/* och den schemalagda delen. Delarna:
//   worker/gemensamt.js – Det alla delar av Workern delar: inläggens typer, gränser och mönster (samma som i scripts/kontroll.py och src/content.config.ts), svaret som JSON, tiden i Stockholm och små hjälpare.
//   worker/rapportvakt.js – Rapportvakten (schemalagd, varje minut): startar arbetsflödet Rapporter när en väntad rapport bör ha kommit.
//   worker/original.js – Grenen filer (/filer/…) och originalen (/api/originalet): bolagens rapporter och presentationer som PDF, SEC:s HTML-dokument gjorda till PDF av Browser Run och förladdningen av dem.
//   worker/sokapi.js – Sökningen på betydelse (/api/sok, /api/sok/status, /api/sok/svar) – själva sökningen står i worker/sok.js.
//   worker/simulering.js – Portföljsimuleringens utkast i KV (GET/POST /api/simulering).
//   worker/access.js – Inloggningen: Cloudflare Access-tokenet kontrolleras (signatur, aud, iss, giltighetstid) och bara SKRIVARE får skriva.
//   worker/inlaggsdelar.js – Inläggets delar: målkursen och spannet, värdetillväxten, DCF:n, markeringarna, det sparade och simuleringen – det byggInlagg (worker/inlagg.js) sätter ihop.
//   worker/inlagg.js – Inlägget: byggInlagg kontrollerar det som skickats och gör YAML-huvudet och texten för varje typ av inlägg i dagboken; filnamnet och filen.
//   worker/github.js – GitHub: läsa och lägga filer i repot (bara nya filer), och kontrollen av en skrivbegäran (inloggning, ursprung, storlek).
//   worker/dagbok.js – POST /api/dagbok: sparar ett inlägg som en ny fil i dagbok/ÅÅÅÅ/.
//   worker/korningar.js – POST /api/korning: knapparna på sidan Agenter – ett besked per klick i bevakning/besked/ÅÅÅÅ/.
//   worker/bilder.js – POST /api/bild: bilderna i dagboken (public/bilder/dagbok/ÅÅÅÅ/).
//   worker/transaktioner.js – POST /api/transaktioner: depåns uppladdade transaktionslistor (transaktioner/).
//   worker/analyser.js – POST /api/analys: egna analyser bifogade på skrivsidan – originalet och analysens sida.
//   worker/rapportdokument.js – POST /api/rapportdokument: PDF:er jag laddar upp till rapporter som rapporthämtningen inte kan hämta (grenen filer).
//   worker/modell.js – POST /api/modell: Excelmodellen jag laddar upp till ett bolag i Djupanalys (filen i grenen filer, posten i dcf/modeller/).
//   worker/claude.js – Claude-API:t: anropet, strömmen till webbläsaren medan Claude arbetar och kostnaden – delat av granskningarna.
//   worker/dcfgranskning.js – POST /api/dcf-granskning: Claudes granskning av en DCF (prompter/dcf-granskning.md).
//   worker/motesforberedelse.js – POST /api/motesforberedelse: frågeguiden inför ett möte (prompter/motesforberedelse.md).
//   worker/analysgranskning.js – POST /api/analysgranskning: Sparringpartnerns granskning av analysen i Analysdatabanken (prompter/analysgranskning.md).
//   worker/pdf.js – POST /api/pdf: PDF:en av en sida, gjord av Browser Run.
//   worker/buffert.js – bufferten: markeringar och kvittenser sparas i D1 och läggs i repot samlade, i en commit
//   worker/sok.js – sökningen på betydelse (Workers AI, Vectorize, KV)

import * as sok from './sok.js';
import { vem } from './access.js';
import { sparaAnalys } from './analyser.js';
import { granskaAnalys } from './analysgranskning.js';
import { sparaBild } from './bilder.js';
import { buffertStatus, buffertvakt } from './buffert.js';
import { spara } from './dagbok.js';
import { granskaDcf } from './dcfgranskning.js';
import { svar } from './gemensamt.js';
import { sparaKorningsbesked } from './korningar.js';
import { dela } from './delning.js';
import { sparaModell } from './modell.js';
import { forberedMote } from './motesforberedelse.js';
import { filerFil, forladda, originalet } from './original.js';
import { gorPdf } from './pdf.js';
import { sparaRapportdokument } from './rapportdokument.js';
import { rapportvakt } from './rapportvakt.js';
import { lasSimulering, sparaSimulering } from './simulering.js';
import { sokApi, sokStatus, sokSvar } from './sokapi.js';
import { sparaTransaktioner } from './transaktioner.js';

// Det testerna (scripts/test-dagbok.mjs) och andra läser härifrån, som förut.
export { inloggad } from './access.js';
export { analysId, analysMagi, analysSida, analysUppgifter, osakraTecken } from './analyser.js';
export { analysgranskningFil, domUr } from './analysgranskning.js';
export { BILD_MAX, bildTyp, byggBild } from './bilder.js';
export { buffertvakt, buffertLage, tomBufferten, laggIBufferten, korningSnart, BUFFRADE } from './buffert.js';
export { stockholm } from './gemensamt.js';
export { byggInlagg, fil, filnamn, slug } from './inlagg.js';
export { dcfUr, malkursUr, markeringarUr, simuleringUr, spannUr, sparatUr, vardetillvaxtUr } from './inlaggsdelar.js';
export { ARBETSMODELLER, KORNINGSBESKED, byggKorningsbesked, korningSlug } from './korningar.js';
export { DELNINGSTYPER, byggUtskick } from './delning.js';
export { lagraModell, modellPost, modellSokvagar, modellUppgifter } from './modell.js';
export { forberedelseFil } from './motesforberedelse.js';
export { forladda } from './original.js';
export { pdfStil } from './pdf.js';
export { rapportvakt, vaktenNu } from './rapportvakt.js';
export { byggTransaktioner, transaktionsfil } from './transaktioner.js';

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/filer/')) {
      try {
        return await filerFil(req, env, ctx, url);
      } catch (e) {
        return new Response(`Filen gick inte att hämta: ${e && e.message ? e.message : e}`, { status: 502 });
      }
    }
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try {
      if (url.pathname === '/api/vem' && req.method === 'GET') return await vem(req, env);
      if (url.pathname === '/api/dagbok' && req.method === 'POST') return await spara(req, env, url, ctx);
      if (url.pathname === '/api/buffert' && req.method === 'GET') return await buffertStatus(req, env);
      if (url.pathname === '/api/bild' && req.method === 'POST') return await sparaBild(req, env, url);
      if (url.pathname === '/api/transaktioner' && req.method === 'POST') return await sparaTransaktioner(req, env, url);
      if (url.pathname === '/api/analys' && req.method === 'POST') return await sparaAnalys(req, env, url);
      if (url.pathname === '/api/rapportdokument' && req.method === 'POST') return await sparaRapportdokument(req, env, url);
      if (url.pathname === '/api/modell' && req.method === 'POST') return await sparaModell(req, env, url);
      if (url.pathname === '/api/dcf-granskning' && req.method === 'POST') return await granskaDcf(req, env, url, ctx);
      if (url.pathname === '/api/motesforberedelse' && req.method === 'POST') return await forberedMote(req, env, url, ctx);
      if (url.pathname === '/api/analysgranskning' && req.method === 'POST') return await granskaAnalys(req, env, url, ctx);
      if (url.pathname === '/api/pdf' && req.method === 'POST') return await gorPdf(req, env, url);
      if (url.pathname === '/api/korning' && req.method === 'POST') return await sparaKorningsbesked(req, env, url);
      if (url.pathname === '/api/dela' && req.method === 'POST') return await dela(req, env, url);
      if (url.pathname === '/api/sok' && req.method === 'GET') return await sokApi(req, env, url);
      if (url.pathname === '/api/sok/status' && req.method === 'GET') return await sokStatus(req, env);
      if (url.pathname === '/api/sok/svar' && req.method === 'POST') return await sokSvar(req, env, url, ctx);
      if (url.pathname === '/api/simulering' && req.method === 'GET') return await lasSimulering(req, env, url);
      if (url.pathname === '/api/simulering' && req.method === 'POST') return await sparaSimulering(req, env, url);
      if (url.pathname === '/api/originalet' && (req.method === 'GET' || req.method === 'HEAD')) return await originalet(req, env, ctx, url);
      return svar(404, { fel: 'Okänd adress.' });
    } catch (e) {
      return svar(500, { fel: `Något gick fel i Workern: ${e && e.message ? e.message : e}` });
    }
  },
  // Sökindexet: varje minut en omgång – nya bitar embeddas och läggs i Vectorize, borttagna tas bort (worker/sok.js).
  // Är indexet redan i takt med sajten gör omgången ingenting utöver en läsning i KV.
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(sok.schemalagd(env));
    ctx.waitUntil(rapportvakt(env).catch((e) => console.log(`Rapportvakten: ${e && e.message}`)));
    ctx.waitUntil(forladda(env).catch((e) => console.log(`Förladdningen: ${e && e.message}`)));
    // Bufferten: markeringar och kvittenser läggs i repot samlade när läsningen är slut (worker/buffert.js).
    ctx.waitUntil(buffertvakt(env).catch((e) => console.log(`Bufferten: ${e && e.message}`)));
  },
};
