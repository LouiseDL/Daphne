# Egna analyser

Analyserna ur Drive och de som bifogats på sajten, hur de läses in – och hur de skrivs om i anteckningsboken.

<!-- Flyttat ur CLAUDE.md – början -->

## När Louise skriver i chatten

### "läs in analysen" (med en bifogad fil, eller en fil i Drive-mappen Egna Analyser) – eller "läs in analysen <id>" / "läs in de uppladdade analyserna" (bifogade på sajten)

En analys som bifogats på sajten (`status: uppladdad` i `analyser/`, originalet i `public/analyser/uppladdade/`): kör `python3 scripts/analys_import.py --uppladdade` – samma id och samma fil, så att `/analyser/<id>/`, som dagboken länkar till, behåller adressen – och fortsätt med Tes-banken som nedan (veckoprompten, källa 5 b). Annars gör det veckokörningen gör med en ny eller ändrad analys, nu: hämta originalet (Drive-verktyget `download_file_content` sparar stora filer på disk – avkoda base64 till en fil) och kör `python3 scripts/analys_import.py <fil> <bolag_id> <kortnamn>` – Word blir Markdown med rubriker, tabeller och bilderna som filer i `public/bilder/analyser/<bolag>/<kortnamn>/`, PowerPoint en bild per sida, och originalet sparas som PDF i `public/analyser/<bolag>/` (YAML-huvudet i en befintlig fil behålls); spara texten i `analyser/<bolag>/`, skapa eller uppdatera tesen i `tesbank/teser/`, för in kursnivåerna i `tesbank/kursnivaer.yaml` och raden i källförteckningen i `tesbank/bilaga.md` – allt enligt `prompter/veckobrev.md` ("Tes-banken", "Egna analyser i repot"). Mina ord ordagrant; tolkningar och förslag märkta. Kontrollen, commit "Analys <bolag> ÅÅÅÅ-MM-DD" och push.

## Var det ligger och hur det hänger ihop

### `analyser/<bolag_id>/<kortnamn>.md`

Egna analyser som Markdown ur originalen i Drive ("Egna Analyser"), konverterade med `scripts/analys_import.py`: bilderna i `public/bilder/analyser/<bolag>/<kortnamn>/`, originalet som PDF i `public/analyser/<bolag>/<kortnamn>.pdf` (`pdf`, `bilder`, `konverterad` i huvudet).

### Grön och röd text

En analys kan ha det som talar för caset i grön text och det som talar emot i röd (`<span class="pos">…</span>`, `<span class="neg">…</span>`); sidan färgar dem utan fetstil. Pandoc tar inte med färgerna ur Word, så de sätts i Markdown-texten. Den första: `flatexdegiro/flatexdegiro-aktiecase`, min analys ur AI-analysen 11 november 2026.

### Omskrivna i anteckningsboken

En analys i Word eller Google Docs står i anteckningsboken, fliken Analyser (`/anteckningar/?bolag=flik-analyser`, under rubriken *Egna analyser* – de ersatta under *Ersatta*), och går att skriva om där i samma redigerare som analyserna i Analysdatabanken: grön och röd text, rubriker, listor, tabeller och bilder. Presentationerna (sidbilder), kalkylbladen och PDF:erna är filen själv och skrivs om i Drive. Knappen *Skriv om i anteckningsboken* på analysens sida leder dit.

- **Sparas som en ny version i dagboken**, som en anteckning (`typ: anteckning`, `sort: analys`, analysens rubrik som `titel`, `bolag: [<bolag>, flik-analyser]` och analysens Markdown som text) – Workern behöver inget nytt. Anteckningens id är analysens eget (`an-` + början av analysens id + sex tecken kontrollsumma, `versionsId` i `src/lib/egenanalys.ts`), så att versionerna hör ihop. En anteckning i fliken Analyser är alltså ingen anteckning: anteckningarna, bolagssidornas flik Anteckningar, korpusens anteckningar och markeringarna hoppar över den, och dagboken länkar den till analysens sida.
- **Analysens sida (`/analyser/<id>/`) visar den senaste versionen** – att läsa, markera och ladda ner som PDF med knappen PDF (med eller utan mina markeringar) – och originalet under den, ihopfällt, med versionerna i dagboken. *Originalet som PDF* är Word-filen. Listorna (Analyser, Alla analyser, bolagssidan) säger *omskriven* med dagen; korpusen söker i den senaste versionen och köerna till förstudien, djupdykningen och analysutkastet pekar på den (`src/lib/analysversioner.ts`).
- **Originalet ändras aldrig** – filen här och i Drive står kvar. Läser jag in analysen ur Drive igen en senare dag (`konverterad` efter den senaste versionen) gäller originalet igen; versionerna står kvar i dagboken.
- Färgerna skrivs som spannen ovan (`<span class="pos">`), och en tabell med flera stycken i en cell som en tabell med `<br>` (`src/lib/analysmd.ts`).
- Teserna förs inte in på nytt av en omskrivning – Tes-banken bygger på originalet tills jag läser in analysen igen eller ber om det.

### `public/analyser/uppladdade/ÅÅÅÅ/<id>.<ändelse>`

Analyser jag bifogat på skrivsidan när jag loggat eller kompletterat en affär (Word, PowerPoint, Excel, PDF; Workern `POST /api/analys`): originalet, låst – det ändras, flyttas eller tas aldrig bort. Sidan `analyser/<bolag>/<id>.md` skapas samtidigt med `status: uppladdad`, `kalla: sajten`, `uppladdad` och `original.url` hit; texten läses in med `scripts/analys_import.py --uppladdade`. Dagboken länkar till `/analyser/<id>/`, så sidan byter aldrig id (den får flyttas till rätt bolags mapp).

<!-- Flyttat ur CLAUDE.md – slut -->
