# Djupdykningarna

Claudes fullständiga genomgång av bolagen i Djupanalys på analyslistan – hela Humble Kelly-processen, del 0–9 med
bilagor, ofta 18–30 sidor, och sedan prompt v1.7 avsnittet Forensisk analys efter del 4 (bolagets tre
räkningar inklippta, bryggan från resultat till kassaflöde, justeringarna och ett betyg A–E för redovisningen); sedan v1.8 görs den av flera underagenter – i v1.9 fem läsare per område,
en bildmakare, två skrivare (resonemanget har en författare) och två fristående granskare; sedan v2.0 med modellen per roll
(arbetsmodellen Fable: Fable för de två skrivarna, den forensiska läsaren, människorna och djävulens advokat, Opus för resten – v2.1) och, sedan v2.2,
en rollfil per underagent i `prompter/djupdykning/` (`gemensamt.md` för alla: samarbetet, fyndfilens mall, sifferfilens form), med avsnitten Mot förstudien och Granskarens invändningar efter Slutsatsen – ett om dagen, det första Djupanalys-kortet först – den ordning
Louise satt på analyslistan (`per_dag` i promptens huvud):
körningen Djupdykningen (`bevakning/korningar.yaml`, varje dag 10.49) med prompten `prompter/djupdykning.md`. Inget tak:
djupdykningarna görs så länge det finns bolag i Djupanalys utan djupdykning – en per bolag och varv i Djupanalys; en ny
bara när Louise ber om den. Utgångspunkten är, sedan prompt v1.5, Louises markeringar och kommentarer i
förstudien och förstudiens frågor (`forstudier/`) – han tar bolag till Djupanalys med ett klick, utan formulär
(`snabb: true` i dagbokens pipeline-inlägg, `med_ett_klick` i kön) – och hans tes och fråga från Djupanalys-kortet när
han skrivit dem: markeringarna prövas, kommentarerna besvaras en och en (bilagan Mina markeringar och frågor), tesen
prövas påstående för påstående, frågan – eller den avgörande frågan – besvaras, och slutsatsen är ett förslag till Louises dom –
`investera`, `fortsatt` eller `avfarda` – med ett utkast till tes, förslag till DCF-antaganden och frågorna till
ledningen. Sållningen av bolagen på listan gör förstudien (`forstudier/_om-forstudier.md`).

En fil per bolag och dag: `djupdykningar/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<bolag>.md`, där `<bolag>` är bolagets id på analyslistan.

Fälten i YAML-huvudet står i promptens avsnitt "Filen": `bolag`, `namn`, `datum`, `prompt`, `slutsats` (`investera`,
`fortsatt` eller `avfarda`), `sammanfattning`, och frivilligt `svar` (svaret på Louises fråga), `forstudie` (förstudiens
id), `kurs`, `forvantad`, `uppsida`, `nedsida`, `storlek` (vid Investera), `nasta_fraga` (vid Fortsätt), `vaknar` (vid
Avfärda), `avbrott` (avbrottsvillkoren, en lista), `sakerhet` (`hog`, `medel`, `lag`), `underlag` och `luckor`.
Sedan prompt v1.4 också `dcf`: basfallet som DCF-scenario – utgångsläget senaste helåret och antagandena i DCF:ns egna
rader, samma tal som tabellen i del 4 – som knappen *DCF med basfallet* på sidan fyller i DCF:n med (`dcf/_om-dcf.md`,
`src/lib/dcfscenario.ts`; äldre djupdykningar läses ur tabellen i texten). `scripts/kontroll.py` prövar fälten (samma
kontroll som förstudierna, `kontrollera_studier`).

Bilderna – graferna (`.png`, `scripts/graf.py`) och bilderna ur källorna, som står löpande i texten där de hör hemma
(`.jpg`, arbetsflödet Presentationsbilder med `--mapp djupdykning`, eller `scripts/presentationsbilder.py --fil … --mapp
djupdykning` för en PDF i Drive) – ligger i `public/bilder/djupdykning/<filens id>/` och länkas som
`![…](/bilder/djupdykning/<filens id>/…)`. En sida ur bolagets eget material har originalsidan bredvid (`.pdf`, samma
namn), och sajten visar den i stället för bilden, med texten att markera och kommentera. Sidor ur analyshusens rapporter
går också bra, med källa (sajten är privat), och sparas på samma sätt. Kontrollen stoppar en länk till en bild som inte finns.

Tabellerna får samma behandling som förstudiernas och briefernas (`src/lib/loader.ts`, `tabeller`): en siffertabell
rullar i sidled, och en tabell med mycket text i cellerna visas som ett kort per rad med kolumnrubriken som etikett.

Källhänvisningarna står som noter – fotnoter i Markdown, `[^n]` efter påståendet och `[^n]: …` efter stycket – och
inte i parentes i löptexten; kontrollen stoppar en not utan definition.

Det här är Claudes analyser, aldrig Louises ord – Louises tes och fråga citeras ordagrant och märkta. De ändras inte i
efterhand – en ny djupdykning av samma bolag blir en ny fil. Domen tar Louise på Djupanalys-kortet: kortet visar den
senaste djupdykningen, och `/djupdykning/<id>/` har knapparna Lutning / ny fråga och Dom – och *DCF med basfallet*, som
överför förslaget till DCF-antaganden till DCF:n som ett utkast. Utkastet till tes och
DCF-antagandena är förslag – Louise för in dem själv i Tes-banken och DCF:n. Kön som körningen läser byggs av sajten:
`dist/djupdykning/ko.json` efter `npm run build` (`src/pages/djupdykning/ko.json.ts`, `src/lib/djupdykning.ts`). Varje
rad har sedan 6 november 2026 också `med_ett_klick`, Louises markeringar ordagrant – `markeringar_forstudie` (alla i
förstudierna av bolaget: färgen, citatet, rubriken och kommentaren) och `markeringar_ovrigt` (på andra sidor, med
kommentar eller grön/röd, högst 60 – också det jag färgat i mina anteckningar) – och `fragor_och_teser` (`src/lib/fragor.ts`) med Sparringpartnerns svar,
och sedan 17 november 2026 `anteckningar`: mina anteckningar om bolaget, ordagrant (`src/lib/anteckningskopplingar.ts`).

Sedan prompt v2.8 läser djupdykningen också **min Excelmodell med Bloomberg-data** när jag lämnat den – det är
frivilligt. Jag laddar upp den på analyslistan när jag tar bolaget till Djupanalys, eller på Djupanalys-kortet (`modell` i
`ko.json`; Excelfilen ligger i grenen `filer`, posten i `dcf/modeller/` – `dcf/modeller/_om-modeller.md`), eller lägger den i
bolagets mapp i Drive. Körningen gör den till `modell.json` i arbetsmappen med `scripts/modell_las.py`, som bara läser de
sparade värdena: nyckeltalen, tidsserierna, peers sida vid sida och mina DCF-antaganden. Värderingen mot historiken och
marknadens bild byggs på den (källan *Bloomberg per <datum> (min modell)*), och graferna ritas på nytt i sajtens form med
`graf.tidsserier` – Excelgraferna klipps aldrig in. Excelfilen och `modell.json` läggs aldrig i repot.

## När Louise skriver i chatten

### "kör djupdykningen" (ev. "gör en djupdykning av <bolag>")

Läs `prompter/djupdykning.md` och följ den: bygg sajten, läs kön i `dist/djupdykning/ko.json` och gör en fullständig
djupdykning av bolagen i `nasta` – eller det bolag Louise nämner, också när det inte ligger i Djupanalys (då utan tes och
fråga från kortet) – en fil per bolag i `djupdykningar/`. Körs också av sig själv varje dag 10.49 (körningen
Djupdykningen), `per_dag` bolag (i dag ett) i Djupanalys utan djupdykning, i kortens ordning; är `nasta` tom
avslutar körningen utan commit. Djupdykningen skriver bara i `djupdykningar/` och sina bilder i
`public/bilder/djupdykning/<filens id>/` – aldrig i dagboken, på analyslistan, i Tes-banken eller DCF:n; domen tar Louise
på kortet. "uppdatera djupdykningsprompten: …" ändras som de andra prompterna (djupdykning 1.0 → 1.1), med historiken i
`prompter/historik/djupdykning.md`.

## Var det ligger och hur det hänger ihop

### `djupdykningar/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<bolag>.md`

Djupdykningarna (`prompter/djupdykning.md`, körningen Djupdykningen) med slutsatsen – `investera`, `fortsatt` eller
`avfarda` – och svaret på Louises fråga i YAML-huvudet. Claudes ord, aldrig Louises, och de ändras inte i efterhand.
Sajten: samlingen `djupdykningar` (`src/content.config.ts`), kön och den senaste per bolag i `src/lib/djupdykning.ts`,
sidorna `src/pages/djupdykning/` (`/djupdykning/` med kön och `/djupdykning/<id>/` med Louises tes och fråga, knapparna
och hela analysen), Djupanalys-kortet på `/analyslista/` och bolagssidan visar den senaste, kön på startsidan
(`src/lib/koer.ts`, `djupdykningar`: djupdykningar i Djupanalys utan dom), sökningen och korpusen (`src/lib/korpus.ts`,
typen `djupdykning`), markeringarna (`/djupdykning/<id>/` som sida) och driften (`lamnar: djupdykning`,
`src/lib/drift.ts`).

### `public/bilder/djupdykning/<filens id>/`

Djupdykningens bilder: graferna (`.png`, `scripts/graf.py`) och bilderna ur källorna – sidor ur bolagets eget material
(arbetsflödet Presentationsbilder med `mapp: djupdykning` – `scripts/presentationsbilder_kor.py … --mapp djupdykning` –
som committar dem, eller lokalt ur en PDF i Drive med `scripts/presentationsbilder.py --fil … --mapp djupdykning`) och
ur analyshusens rapporter (med källa). Varje sida – ur bolagets material och ur analyshusens – sparas två gånger: `.jpg`, bilden
som djupdykningen länkar, och `.pdf`, originalsidan med texten, som sajten visar i stället (`src/lib/loader.ts`,
`src/lib/kallbilder.ts`). Vattenstämpeln i analyshusens sidor tas alltid bort (sedan 8 november 2026,
`scripts/vattenstampel.py` via `presentationsbilder.py`; `--beskar x0,y0,x1,y1` när något står kvar). Kontrollen stoppar en länk till en bild som saknas och en länk direkt till en `.pdf`.
