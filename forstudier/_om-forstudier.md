# Förstudierna

Claudes korta sållning av bolagen på analyslistan – högst cirka fem A4-sidor med det som avgör om bolaget är värt
Louises timmar – högst två om dagen i listans ordning (`per_dag` i promptens huvud): körningen Förstudien
(`bevakning/korningar.yaml`, varje dag 13.49) med prompten `prompter/forstudie.md`. Sedan prompt v2.5
bara bolag med prioritet 1 (Nu) – aldrig 2 Snart eller 3 Sen (`prioritet` i promptens huvud) – och utan paus:
förstudierna görs så länge det finns bolag med prioritet 1 utan förstudie, en per bolag, oavsett hur många som väntar
på Louises beslut (v2.4, 13–16 november 2026, pausade kön när tio väntade; v2.0–v2.3 hade inget tak). Sedan prompt v2.6
 görs varje förstudie av tre underagenter i kedja – en sifferläsare (sifferfilen och graferna ur
historiken), en skrivare och en fristående granskare, med en rättningsrunda – var och en med en rollfil i
`prompter/forstudie/` och `gemensamt.md` för alla (samarbetet, bevisreglerna, sifferfilens form); arbetsfilerna ligger
utanför repot och committas aldrig. Granskarens del står ordagrant i förstudien: avsnittet *Granskarens invändningar*
direkt efter Slutsatsen och `granskarens_dom` i huvudet. Förstudierna gjorda
med v1.0–v1.6 (31 oktober–4 november 2026) är fullständiga genomgångar på 10–15 sidor och står kvar som de är. Den
fullständiga genomgången görs sedan v2.0 av djupdykningen, på bolagen Louise tagit till Djupanalys, med förstudiens
frågor som utgångspunkt (`djupdykningar/_om-djupdykningar.md`). En fil per bolag och dag:
`forstudier/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<bolag>.md`, där `<bolag>` är bolagets id på analyslistan (innehavets id för ett innehav,
annars namnet i gemener med bindestreck).

Fälten i YAML-huvudet står i promptens avsnitt "Filen": `bolag`, `namn`, `datum`, `prompt`, `slutsats`
(`djupanalys`, `bevaka` eller `avfarda`), `sammanfattning`, och frivilligt `kurs`, `forvantad`, `uppsida`, `nedsida`,
`vaknar`, `fragor`, `sakerhet` (`hog`, `medel`, `lag`), `underlag` och `luckor`, sedan prompt v2.6 `granskarens_dom`
(granskarens egen dom, samma tre ord som `slutsats`; skiljer den sig från slutsatsen slutar `sammanfattning` med
”Granskaren: …”, så att det syns i rutan på analyslistan och överst på förstudiens sida) – och frivilligt `dcf`, basfallet som
DCF-scenario i samma form som djupdykningens (`djupdykningar/_om-djupdykningar.md`, `dcf/_om-dcf.md`); knappen
*DCF med basfallet* på `/forstudie/<id>/` fyller i DCF:n med det, annars öppnar *Öppna DCF:n* bolagets DCF utan
förifyllda antaganden. `scripts/kontroll.py` prövar fälten.

Bilderna – graferna (`.png`, `scripts/graf.py`) och bilderna ur källorna, som står löpande i texten där de hör hemma
(`.jpg`, arbetsflödet Presentationsbilder eller `scripts/presentationsbilder.py --fil` för en PDF i Drive) – ligger i
`public/bilder/forstudie/<filens id>/` och länkas som `![…](/bilder/forstudie/<filens id>/…)`. En sida ur bolagets eget
material har sedan prompt v1.4 originalsidan bredvid (`.pdf`, samma namn), och sajten visar den i stället för bilden,
med texten att markera och kommentera. Sidor ur analyshusens rapporter går också bra, med källa (sajten är privat), och
sparas på samma sätt. Foton av personer går bra. Kontrollen stoppar en länk till en bild som inte finns.

Tabellerna får samma behandling som briefernas (`src/lib/loader.ts`, `tabeller`, sedan 5 november 2026): en siffertabell
rullar i sidled i stället för att trycka ihop kolumnerna, och en tabell med mycket text i cellerna visas som ett kort per
rad med kolumnrubriken som etikett – prompten (avsnittet Läsflyt, tabeller och bilder) vill ändå ha tabeller bara för
siffror och prosa för det som behöver en mening.

Källhänvisningarna står som noter – fotnoter i Markdown, `[^n]` efter påståendet och `[^n]: …` efter stycket – och
inte i parentes i löptexten. På sajten är markören en liten asterisk som visar noten under musen eller vid ett tryck;
noterna står också samlade sist, under Noter. Kontrollen stoppar en not utan definition. Förstudierna före v1.4 har
källorna i parentes och sidorna ur bolagets presentation i ett eget avsnitt, Bolaget med egna ord.

Det här är Claudes analyser, aldrig mina ord. De ändras inte i efterhand – en ny förstudie av samma bolag blir en ny
fil. Beslutet tar jag på analyslistan: kortet visar den senaste förstudien, och `/forstudie/<id>/` har knapparna
Djupanalys och Avfärda. Djupanalys tar bolaget dit med ett klick, utan formulär (sedan 6 november 2026 – ett
pipeline-inlägg med `snabb: true`, med Ångra), och djupdykningen utgår då från mina markeringar och kommentarer i
förstudien och från `fragor`, som därför står i viktighetsordning med den avgörande först (prompt v2.3). Kön har
också mina frågor och teser om bolaget från sajtens andra sidor (`fragor_och_teser`) och, sedan 17 november 2026, mina anteckningar om bolaget (`anteckningar` – texten, det jag färgat grönt och rött och mina öppna frågor, `src/lib/anteckningskopplingar.ts`). Kön som körningen läser byggs av sajten: `dist/forstudie/ko.json` efter `npm run build`
(`nasta` är högst `per_dag` bolag med prioritet 1 utan förstudie; `kvar_prioritet` hur många sådana som återstår och `vantande` antalet förstudier som väntar på mitt beslut).

<!-- Flyttat ur CLAUDE.md – början -->

## När Louise skriver i chatten

### "kör förstudien" (ev. "gör en förstudie av <bolag>")

Läs `prompter/forstudie.md` och följ den: bygg sajten, läs kön i `dist/forstudie/ko.json` och gör en kort förstudie (högst cirka fem A4-sidor) av bolagen i `nasta` – eller det bolag jag nämner – en fil per bolag i `forstudier/`. Körs också av sig själv varje dag 13.49 (körningen Förstudien), `per_dag` bolag med prioritet 1 i analyslistans ordning (antalet står i promptens huvud; högst två) – bara bolag med prioritet 1 som ännu inte har en förstudie, så länge det finns några (är `nasta` tom: avsluta utan commit och säg det); en ny görs bara när jag ber om den. Varje bolag görs av tre underagenter i kedja – sifferläsaren, skrivaren och den fristående granskaren, med rollfilerna i `prompter/forstudie/` (promptens Körningen, steg 3) – och granskarens invändningar står ordagrant efter Slutsatsen. Förstudien har två till fyra grafer (`scripts/graf.py`, sajtens stil) och tre till fem bilder direkt ur källorna löpande i texten – sidor ur bolagets presentation eller årsredovisning, som arbetsflödet Presentationsbilder i GitHub hämtar (`python3 scripts/presentationsbilder_kor.py <pdf-adress> <filens id> [sidor]`), eftersom härifrån går det inte att nå bolagens webbplatser, och sidor ur analyshusens rapporter i Drive; källhänvisningarna står i noter (fotnoter i Markdown), inte i parentes i löptexten, och texten handlar om bolaget, aldrig om arbetet bakom den. Förstudien skriver bara i `forstudier/` och sina bilder i `public/bilder/forstudie/<filens id>/` – aldrig i dagboken eller på analyslistan; beslutet tar jag på listan. "uppdatera förstudieprompten: …" ändras som de andra prompterna (förstudie 2.0 → 2.1).

## Var det ligger och hur det hänger ihop

### `forstudier/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<bolag>.md`

Förstudierna: Claudes korta sållning av bolagen på analyslistan (`prompter/forstudie.md`, körningen Förstudien; den fullständiga genomgången av bolagen i Djupanalys är djupdykningen, `djupdykningar/`) med slutsatsen – `djupanalys`, `bevaka` eller `avfarda` – i YAML-huvudet; fälten i `forstudier/_om-forstudier.md`. Claudes ord, aldrig mina, och de ändras inte i efterhand – en ny förstudie blir en ny fil. Källhänvisningarna står som noter (fotnoter i Markdown: `[^n]` efter påståendet, `[^n]: …` efter stycket – sedan prompt v1.4); sajten visar markören som en liten asterisk som visar noten under musen eller vid ett tryck och samlar noterna sist under Noter (`src/lib/loader.ts`, `noter`; `src/lib/noter.ts`, som gäller alla sidor med Markdown-noter), och kontrollen stoppar en not utan definition. Kortet på analyslistan visar den senaste; sidorna är `/forstudie/` och `/forstudie/<id>/`.

### `public/bilder/forstudie/<filens id>/`

Förstudiens bilder: graferna (`.png`, ritade med `scripts/graf.py`) och bilderna ur källorna – sidor ur bolagets eget material (arbetsflödet Presentationsbilder – `scripts/presentationsbilder.py`, `.github/workflows/presentationsbilder.yml` – som committar dem, eller lokalt ur en PDF i Drive med `python3 scripts/presentationsbilder.py --fil <pdf> <filens id> [sidor]`) och ur analyshusens rapporter (sajten är privat; alltid med källa). Varje sida – ur bolagets material och, sedan 6 november 2026, ur analyshusens – sparas två gånger: `<kortnamn>-s<sida>.jpg`, bilden som förstudien länkar (`![…](/bilder/forstudie/<filens id>/…)`), och `<kortnamn>-s<sida>.pdf`, originalsidan med texten. Bygget märker en bild med originalsida bredvid (`data-original`, `src/lib/loader.ts`), och förstudiesidan visar då originalet ritat med PDF.js och textlagret ovanpå, så att texten i bilden går att markera och kommentera som all annan text (`src/lib/kallbilder.ts`; bilden står kvar under, för PDF:en och utskriften). Vattenstämpeln i analyshusens sidor (mottagarens namn, e-post och tid) tas alltid bort, i bilden och originalsidan; står något kvar listar skriptet det, och `--beskar x0,y0,x1,y1` (andelar av sidan) skär bort det – eller tar med bara en graf. `--analyshus` sparar bara bilden; det behövs inte längre (äldre förstudier har analyshusens sidor bara som bild). Foton av personer går bra. Kontrollen stoppar en länk till en bild som saknas och en länk direkt till en `.pdf`.

<!-- Flyttat ur CLAUDE.md – slut -->
