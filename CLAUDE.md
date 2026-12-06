# Instruktioner för Claude i det här repot

Repot är Louises privata arkiv för noterade aktier: morgonbriefer, månadsbrev, egna analyser, Tes-banken och Beslutsloggen. Portföljerna står i `portfolj/` – tre globala fonder som Louise förvaltar tillsammans med kollegor (`fond1.yaml`, `fond2.yaml`, `fond3.yaml`); namnen som visas står i filernas `namn`. Det finns ingen privat portfölj. Allt är vanliga filer; varje push bygger om sajten (adressen står i `sajt.yaml`), som bara de som finns i Access-policyn når (Cloudflare Access). Dagboken skriver Louise på sajten; varje inlägg blir en fil i `dagbok/`. Sajtens namn, ägare, adress och e-post står i `sajt.yaml` – läs den när en prompt säger "adressen" eller "min e-post".

**Mallen.** Repot började som en tom mall av en färdig uppsättning. Prompterna och handboken nämner ibland källor och verktyg som inte är kopplade (Börsdata, Bloomberg, HOLT, Quartr, Granola, Third Bridge, Google Drive-mappar): saknas en källa eller en mapp hoppar du över den delen och säger det i en rad – fråga aldrig efter nycklar. Vill Louise ta bort eller förenkla en del: gör det helt, i koden, prompten, handboken och här.

**Den här filen är kärnan:** reglerna som alltid gäller, det som aldrig får hända och var allt står. Detaljerna står där de används – i mappens `_om-…`-fil, i prompten eller i `docs/` – och tabellerna nedan säger vilken fil. **Läs den filen innan du börjar:** rutinens fil när Louise ber om något i Rutinerna, mappens fil innan du skriver i en mapp, `docs/sajten.md` innan du ändrar sajten och `docs/adresser.md` när du länkar till en sida på sajten.

Läs alltid hela prompten innan du börjar. Prompten är facit för innehåll, format och leverans; den här filen är facit för var saker ligger och vad som aldrig får hända, och detaljfilerna för fälten och hur det hänger ihop.

## Regler som alltid gäller

1. **Louises ord står ordagrant.** Citat i Tes-banken (`citat`, `ingress`, `grundplan`, `nivaer`, `atgard` och allt i `*”…”*`), motiveringar i Beslutsloggen och inläggen i dagboken ändras aldrig – inte ens stavfel.
2. **Ingenting raderas.** Punkter, teser, förslag och beslutsposter stängs eller får status; historikrader läggs bara till. Agenternas signaler ändras eller tas aldrig bort, och rader i rapportkalendern tas inte bort. Dagbokens bilder i `public/bilder/dagbok/` och originalen till bifogade analyser i `public/analyser/uppladdade/` ändras eller tas aldrig bort, och en bifogad analys sida byter aldrig id.
3. **Varje affär hör till en portfölj.** Nya poster i Beslutsloggen får fondens id – `portfolj: fond1`, `fond2` eller `fond3` (filnamnen i `portfolj/`) – enligt dagboken eller vad Louise säger – gissa aldrig, fråga. Portföljen ändras inte i efterhand utan att Louise bett om det. En affär som finns i transaktionslistan (uppladdad i `transaktioner/` eller lämnad i chatten) men inte i dagboken förs in med `motivering: '–'` och en `motivering_not` om varifrån den kommer; motiveringen fylls i en gång när dagboken lämnas (kontrollen släpper igenom just det), aldrig med egna ord.
4. **Kör `python3 scripts/kontroll.py` före varje commit.** Den stoppar om något skyddat ändrats eller försvunnit. Bara när Louise uttryckligen bett om en ändring av skyddad text: `--tillat <ID>`, och skriv raden `Tillåtet: <ID>` i commit-meddelandet – Cloudflare-bygget kör samma kontroll mot föregående commit och släpper bara igenom det som står där.
5. **En commit per körning, push till `main`.** Meddelanden på svenska enligt prompten ("Morgonbrief 2026-10-25"). Aldrig force-push, aldrig omskriven historik.
6. **Tredjepartsmaterial går bra – sajten är privat**: externa analyser och expertsamtal får refereras, citeras och tas med som bilder, alltid med källa; hela PDF-filerna stannar i Drive. **Vattenstämpeln tas alltid bort** (`scripts/vattenstampel.py`, annars beskärs bilden) – titta på bilden innan den läggs upp. Det som lämnar sajten (mail till kollegorna, blogginlägg) refererar med egna ord. Hela regeln: `docs/tredjepartsmaterial.md`.
7. **Inga hemligheter i repot** – inga API-nycklar, lösenord, kontonummer eller personnummer. Dagbokens nyckel och Claudes (`ANTHROPIC_API_KEY`, för knappen Granska med Claude) ligger i Cloudflare och Börsdatas i GitHub; be aldrig om en nyckel i chatten.
8. **Briefer och brev är Markdown:** YAML-huvud och text med blocken i prompten (`::: innehav`, `::: rakna` …); sajten sätter layouten. Inga `<style>`, skript, händelseattribut eller `<div>` med stilar; bilder som filer under `public/bilder/`, aldrig inbäddade.
9. **Fonderna:** fondernas innehav och affärer finns här bara i den mån Louises arbetsgivare tillåter det på privata system, och de står aldrig i det som är tänkt som bloggtext.

## Det som aldrig får hända i en rutin

- **Dagboken är Louises.** Skriv aldrig i dagboken och ändra aldrig ett inlägg – inte heller en målkurs. Också det sparade är Louises inlägg (`typ: sparat`): svara med en länk som låter henne spara (`docs/sparat.md`). Dagbokens bilder: läs aldrig in mer i en bild än den visar.
- **Jobbens filer ändras aldrig för hand:** kurserna och kursjobbets värden (`kurser/` – morgonbriefen fyller bara i det Börsdata saknar), utdelningarna, ägarflödet, årsrapporterna, likviditeten, indikatorerna, bevakningslistans siffror och källjobbets filer i `bevakning/data/`, rapportdokumenten och arbetsflödenas filer.
- **Agenterna** skriver bara signaler i `bevakning/signaler/`, körningens status i `bevakning/status/` och det deras fil säger – aldrig i dagboken, Tes-banken, Beslutsloggen eller portföljfilerna. Undantagen: Sparringpartnern och Redaktören lägger förslag i `tesbank/oversikt.md`, och Sparringpartnern för, efter Louises besked i dagboken, in hennes teser och godkända åtgärder i förväg i `tesbank/teser/` och skapar agenter hon bett om.
- **AI-analyserna** (Claudes analyser på Louises begäran i chatten) står aldrig bland hennes egna analyser i `analyser/` och läses aldrig in i Tes-banken som hennes analys.
- **Låst när det sparats** – en ändring blir en ny fil eller ett tillägg: dagboken, one-pagerns versioner, signalerna, sparringen, förstudierna, djupdykningarna, analysutkasten och analysgranskningarna, AI-analyserna med grafer och original, rapportsäsongens synteser, mötena, Annat läsvärt, texterna, mötesförberedelserna, DCF-granskningarna, Excelmodellerna, transkripten och transaktionslistorna; rapportläsningens läsning och huvud (bara listan `markeringar` skrivs om, av `scripts/pdf_markeringar.py`, aldrig för hand – en markering tas aldrig ur listan); bifogade analysers original.
- **Claudes ord, aldrig Louises:** analysutkasten och analysgranskningarna, förstudierna, djupdykningarna, AI-analyserna, sparringen, rapportsäsongen, texterna, mötesförberedelserna, DCF-granskningarna, estimatrevisionerna och kommentarerna till Facit och Skicklighet – Louises motiveringar citeras, bedöms och skrivs inte om.
- **Förstudien** skriver bara i `forstudier/` och sina bilder i `public/bilder/forstudie/<filens id>/`, och **Djupdykningen** bara i `djupdykningar/` och `public/bilder/djupdykning/<filens id>/` – aldrig i dagboken, på analyslistan, i Tes-banken eller DCF:n; beslutet och domen tar Louise på listan.
- **Analysdatabanken:** analysutkastet skriver bara i `analysdatabank/utkast/` och sina bilder i `public/bilder/analysdatabank/<utkastets id>/` – aldrig en version, ett godkännande eller en strykning; de är mina, sparade på sajten.
- **One-pagern:** en version Claude skrivit pushas aldrig utan Louises ja i chatten – hon ser PDF:en först (`onepager/_om-onepager.md`).
- **Rapporterna i Drive:** PDF:en och rapportens text läggs aldrig i repot.
- **Mötena:** aldrig `#privat` eller privata möten; mötena läses bara in när Louise ber om det.
- **Inget tas bort:** en kursnivå tas aldrig bort – den får `stangd`; i rapportkalendern ändras ett flyttat datum på raden, och rader tas aldrig bort.
- **Formen** (regler bara ur Louises ord) styr bara hur materialet visas – aldrig vilka fakta, risker eller slutsatser som står med (`formen/_om-formen.md`).
- **Sajten** (`src/`, `worker/`, `astro.config.mjs`, `wrangler.jsonc`) ändras inte i en rutinkörning.

## Arbeta i repot

- Hämta repot med `git clone` (eller `git pull` om det redan finns) innan du läser något – Louise kan ha ändrat filer direkt på GitHub.
- Sajten byggs av Cloudflare vid push. Ett fel i ett YAML-huvud stoppar bygget och den senaste fungerande versionen ligger kvar. Vid ändringar i `src/`: kör `npm ci && npm run build` lokalt först; vid ändringar i `worker/`: kör också `npx wrangler deploy --dry-run --outdir /tmp/w` så att Workern går att bygga. Kör bygget tyst – `npm run build > /tmp/bygg.log 2>&1 || tail -n 80 /tmp/bygg.log`.
- Workern skapar commits på `main` när Louise sparar i dagboken, och kursjobbet tre gånger varje vardag. Hämta därför alltid med `git pull --rebase` före push.
- Portföljernas utveckling skrivs inte in i briefer eller brev om Louise inte lämnat siffrorna (`kurser/_om-kurser.md`).

## Rutinerna

| Louise skriver | Läs och följ |
| --- | --- |
| "hjälp mig komma igång", "nästa steg" | `docs/kom-igang.md` |
| "kör morgonbriefen" (ev. med dagens justeringar), "kör månadsbrevet" | Prompten – `prompter/morgonbrief.md` eller `prompter/manadsbrev.md` – och `briefer/_om-briefer.md`. Dagens justeringar gäller bara den körningen. Schemat: `bevakning/korningar.yaml`. |
| "starta/pausa körningen <namn>", "välj agenter: …" | `bevakning/_om-bevakning.md` och handbokens *Agentnätverket*. |
| "kör idégenereringen" | `ideer/_om-ideer.md` |
| "skriv en one-pager på <bolag>", "uppdatera one-pagern för <bolag>: …" | `onepager/_om-onepager.md` |
| "bygg om screenfilen", "läs in Bloomberg-filen" | `bevakning/data/bloomberg/_om-bloomberg.md` |
| "kör förstudien", "gör en förstudie av <bolag>" | `prompter/forstudie.md` och `forstudier/_om-forstudier.md` |
| "kör djupdykningen", "gör en djupdykning av <bolag>" | `prompter/djupdykning.md` och `djupdykningar/_om-djupdykningar.md` |
| "skriv analysutkastet för <bolag>" (ev. "– köpanalys", "– säljanalys", "– neutral"), "kör analysutkastet" | `prompter/analysutkast.md` och `analysdatabank/_om-analysdatabanken.md` |
| "kör läsvärt" | `prompter/lasvart.md` och `lasvart/_om-lasvart.md` |
| "kör källjobbet" | `bevakning/data/_om-data.md` |
| "kör kursjobbet", "kör kurshistoriken" | `kurser/_om-kurser.md` |
| "kör rapporthämtningen", "lägg till IR-sidan för <bolag>: …" | `rapportdokument/_om-rapportdokument.md` |
| "hämta callet för <bolag>", "hämta transkripten", "bygg callhistoriken för <bolag>" | `transkript/_om-transkript.md`, `callhistorik/_om-callhistorik.md` |
| "läs rapporterna", "läs rapporten <namn>" | `prompter/rapportlasning.md` och `rapportlasning/_om-rapportlasning.md` |
| "kör sparringen" | `sparring/_om-sparring.md`, agenten `bevakning/agenter/sparringpartnern.md` och `bevakning/agenter/_korning.md` |
| "kör bolagsläget", "läs in mötet", "skriv läget för <bolag>", "skriv gillar för <bolag>" | `prompter/bolagslaget.md` och `bolagslage/_om-bolagslage.md` |
| "affär: köpte 2 % Exempelbolaget i Fond 1 på 180, därför att …", "motivering <id>: …" | `docs/beslutslogg.md` |
| "köpt/sålt X i Fond 2", "ny vikt för Y i Fond 1", "här är fondens innehav" | `portfolj/_om-portfolj.md` |
| "läs in transaktionerna" | `transaktioner/_om-transaktioner.md` |
| "läs in analysen" | `analyser/_om-analyser.md` |
| "publicera analysen under AI-analyser", "lägg upp analysen på sajten" (en analys Claude gjort i chatten) | `ai-analyser/_om-ai-analyser.md` |
| "godkänn F3", "avvisa F3", "ändra F3: …", "för in förslagen" | `docs/tesbank.md` |
| "uppdatera prompten: …" (alla prompterna), "ändra formen: …" | `docs/prompter.md`, `formen/_om-formen.md` |
| "skapa en agent som följer …", "ändra agenten …", "pausa/starta/ta bort agenten …", "pausa/starta/flytta/kör/ta bort <körning>", "ändra flödet: …" | `bevakning/_om-bevakning.md` |
| "ändra reglerna för portföljsimuleringen: …", "portföljens storlek är …" | `simulering/_om-simulering.md` |
| "lägg till <bolag> i DCF:n", "ändra reglerna för DCF:n: …" | `dcf/_om-dcf.md` |
| "ändra reglerna för portföljkonstruktionen: …", "… för möjlighetstavlan: …" | `konstruktion/_om-konstruktion.md`, `mojligheter/_om-mojligheter.md` |
| "ändra checklistan: …" | `checklista/_om-checklistan.md` |
| "spara: …" | `docs/sparat.md` |
| "ställ in delningen med …" | `docs/delning.md` |
| "skriv ett mail till kollegorna om …", "skriv ett blogginlägg om …" | `prompter/text.md` och `texter/_om-texter.md` |
| "förbered mötet med <bolag>" | `prompter/motesforberedelse.md` och `motesforberedelser/_om-motesforberedelser.md` |
| "bevaka <bolag> – …", "lägg <bolag> i klustret …", "uppdatera indexvikterna" | `bevakningslista/_om-bevakningslistan.md` |

## Var saker ligger

| Mapp / fil | Vad | Detaljerna |
| --- | --- | --- |
| `dagbok/`, `public/bilder/dagbok/` | Dagboken: Louises inlägg från sajten, ett per fil, och bilderna hon klistrat in – låsta. | `dagbok/_om-dagboken.md` |
| `briefer/dag/`, `briefer/vecka/`, `briefer/manad/`, `public/bilder/dag/` | Morgonbriefer och månadsbrev för portföljerna, och briefernas grafer. | `briefer/_om-briefer.md` |
| `kurser/`, kursjobbet | Stängningskurser per handelsdag ur Börsdata och ECB; jobbet i GitHub. | `kurser/_om-kurser.md` |
| `portfolj/fond1.yaml`, `fond2.yaml`, `fond3.yaml` | De tre fonderna (index MSCI ACWI tills Louise säger annat); ett bolag har samma `id` i alla. | `portfolj/_om-portfolj.md` |
| `tesbank/` | Teserna, översikten med förslagen, kursnivåerna och källförteckningen. | `docs/tesbank.md` |
| `beslutslogg/` | Beslutsloggen och Claudes kommentarer till Facit och Skicklighet. | `docs/beslutslogg.md` |
| `checklista/` | Min checklista: egenskaperna mina röda och gröna markeringar sorteras under, mot hur besluten gick. | `checklista/_om-checklistan.md` |
| `transaktioner/` | Depåns uppladdade transaktionslistor – ändras aldrig. | `transaktioner/_om-transaktioner.md` |
| `analyser/`, `public/analyser/` | Egna analyser ur Drive och bifogade original; omskrivna i anteckningsboken som versioner i dagboken. | `analyser/_om-analyser.md` |
| `ai-analyser/`, `public/ai-analyser/`, `public/bilder/ai-analyser/` | AI-analyserna: Claudes analyser på Louises begäran i chatten, med grafer, original och interaktiva delar – spärrade och låsta. | `ai-analyser/_om-ai-analyser.md` |
| `onepager/`, `onepager/delat.yaml` | One-pagern: caset för ett bolag på en A4-sida, som text med versioner – Claudes här, mina i dagboken (fliken `flik-onepager`); sajten gör PDF:en. Delningslänkarna (`/delat/…`) är det enda som går att läsa utan inloggning. | `onepager/_om-onepager.md` |
| `ideer/` | Idégenereringen: veckans idéer ur screenfilen. | `ideer/_om-ideer.md` |
| `forstudier/`, `public/bilder/forstudie/` | Förstudierna – den korta sållningen av bolagen på analyslistan – och deras bilder. | `forstudier/_om-forstudier.md` |
| `djupdykningar/`, `public/bilder/djupdykning/` | Djupdykningarna – den fullständiga genomgången av bolagen i Djupanalys – och deras bilder. | `djupdykningar/_om-djupdykningar.md` |
| `bevakning/korningar.yaml`, `besked/`, `flode.yaml`, `agenter/`, `regler.yaml`, `rapporter.yaml`, `utdelningar.yaml`, `rapportsasong/` | Körningarna (och knapparnas besked från sidan Agenter), signalflödet, agenterna, påminnelsernas gränser, rapportkalendern, utdelningarna och rapportsäsongens synteser. | `bevakning/_om-bevakning.md`; hur en bevakningskörning går till: `bevakning/agenter/_korning.md` |
| `bevakning/data/` | Det källjobbet, kursjobbet och agenterna hämtar: register, pressmeddelanden, räntor, nyckeltal, konsensus, fondbrev, årsrapporter, ägarflöde, likviditet. | `bevakning/data/_om-data.md` |
| `bevakning/signaler/`, `scripts/signaler_brief.py`, `scripts/signaler_korning.py` | Agenternas signaler, en per fil, vilka morgonbriefen ska ta med och vad en bevakningskörning läser av dem. | `bevakning/signaler/_om-signaler.md` |
| `bevakning/status/` | Senaste körningen per körning – driften på startsidan läser den. | `bevakning/status/_om-status.md` |
| `analysdatabank/` | Analysdatabanken: Claudes utkast till min analys efter domen Investera och Sparringpartnerns granskningar – låsta; mina versioner och godkännandet står i dagboken (`typ: databank`). | `analysdatabank/_om-analysdatabanken.md` |
| `sparring/` | Sparringpartnerns svar på markeringar och tankar. | `sparring/_om-sparring.md` |
| `rapportdokument/`, grenen `filer` | Innehavens och bevakningslistans egna rapporter och presentationer som text och bilder – hämtas en gång. | `rapportdokument/_om-rapportdokument.md` |
| `transkript/`, `callhistorik/` | Rapportcallens transkript ur Quartr – låsta – och Claudes minne av callen per bolag. | `transkript/_om-transkript.md`, `callhistorik/_om-callhistorik.md` |
| `rapportlasning/` | Rapporterna Louise följer i Drive-mappen Rapporter, med hennes PDF-markeringar och Claudes läsning. | `rapportlasning/_om-rapportlasning.md` |
| `moten/` | Bolagsmötena ur Granola. | `moten/_om-moten.md` |
| `lasvart/` | Annat läsvärt: Claudes sammanfattning per dokument i Drive-mappen – låst. | `lasvart/_om-lasvart.md` |
| `bolagslage/`, `gillar/` | Läget i mitt huvud och Gillar · Gillar inte överst på bolagssidan. | `bolagslage/_om-bolagslage.md`, `gillar/_om-gillar.md` |
| `bevakningslista/` | Bolagen Louise följer utan att äga dem. | `bevakningslista/_om-bevakningslistan.md` |
| `texter/` | Claudes utkast till mail till kollegorna och blogginlägg. | `texter/_om-texter.md` |
| `motesforberedelser/` | Frågeguiderna inför möten. | `motesforberedelser/_om-motesforberedelser.md` |
| `dcf/` | DCF:ns regler, Claudes granskningar och mina Excelmodeller. | mappens `_om-…`-filer |
| `simulering/`, `konstruktion/`, `mojligheter/`, `bokslut/` | Reglerna för Portföljsimulering, Portföljkonstruktion och Möjligheter, och kvartalens vikter för bokslutet. | mappens `_om-…`-fil |
| `delat/`, `delning.yaml` | Delningen med Eric: det jag skickat, det som kommit (hans, aldrig mitt) och inställningen. | `docs/delning.md` |
| Sparat (`/sparat/`) | Det Louise sparar på sajten för att tänka vidare på och skriva om. | `docs/sparat.md` |
| `prompter/`, `formen/` | Prompterna (vad som ändrats i varje version: `prompter/historik/<prompt>.md`, skapas vid första ändringen); Formen (`prompter/formen.md`) – hur materialet visas, ur mina kommentarer. | `docs/prompter.md`, `formen/_om-formen.md` |
| `src/`, `worker/`, `astro.config.mjs`, `wrangler.jsonc` | Sajten och Workern: kön, bolagsbilden, skrivsidan, korpusen, driften, portföljväljaren. | `docs/sajten.md` |
| `handbok/` | Handboken (`/handbok/`), en fil per kapitel – kapitlet uppdateras när en rutin ändras. *Kom igång*, *Agentnätverket* och *Cloudflare och databaserna* förklarar uppsättningen. | |
| `scripts/kontroll.py` | Kontrollen som körs före varje commit – och i Cloudflare-bygget (`scripts/kontroll-bygge.sh`) mot föregående commit. | |

## En ny funktion på sajten

Det nya ska samverka med det som finns: det som väntar på Louise i kön, det som gäller ett bolag i bolagsbilden, en plats i menyn efter vad Louise gör, detaljerna i mappens `_om-…`-fil eller `docs/sajten.md` (här bara **en rad** i tabellerna – filen hålls under 20 kB, kontrollen stoppar annars), handboken i samma commit och talen jämförda före och efter. Hela regeln: `docs/sajten.md`, *En ny funktion på sajten – hela regeln*.
