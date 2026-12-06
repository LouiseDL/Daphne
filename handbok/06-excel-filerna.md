---
titel: 'Excel-filerna – screeningen, mina bolag och DCF-mallen'
ordning: 6
---

Tre Excel-filer hör till sajten. Alla tre räknas på en dator med **Bloomberg** (Excel-tillägget inloggat). Sajten läser bara de värden som är sparade i filerna, aldrig formlerna eller makrona. Filerna ligger i min Drive-mapp **Investering** och aldrig i repot.

| Fil | Vad den gör | Hur ofta | Vad jag skriver i chatten |
| --- | --- | --- | --- |
| `Screen_Idegenerering.xlsx` – **screeningen** | Hämtar bolagen ur mina sparade screens i Bloomberg och en HOLT-export, slår ihop dem och poängsätter dem. Den ger veckans idéer. | Minst en gång i veckan | *kör idégenereringen* – och ladda upp filen |
| `Mina_bolag_Bloomberg.xlsx` – **datafilen** | Hämtar siffrorna för bolagen på sajten (innehaven, analyslistan och bevakningslistan): nuläge, konsensus, tio års räkenskaper, värderingshistorik, kurser och rapportutfall. | När jag vill ha färska siffror, gärna varje vecka | *läs in Bloomberg-filen* – och ladda upp filen |
| **DCF-mallen** (`.xlsm`) | Min värderingsmodell för ett bolag, fylld från Bloomberg: konsensus, multiplar över tid, peers, tjugo års data och min egen DCF. Djupdykningen läser den. | Per bolag, när jag tar det till Djupanalys | Ladda upp den på Analyslistan (Djupanalys-kortet) |

## Gemensamt för alla tre

1. **Öppna filen på en dator med Bloomberg** och låt den räkna. Bloomberg-formlerna (BDP, BDH, BDS) hämtar i omgångar, och en stor fil kan ta flera minuter.
2. **Vänta på klartecknet.** Screeningen och datafilen har raden **KLAR ATT SPARA** överst i bladet *Start*, och DCF-mallen har *Klar att spara: Ja* på fliken *Läs mig*. Sparar jag för tidigt saknas värden, och sajten säger då vilka.
3. **Spara som vanligt** i Drive-mappen Investering, med samma namn.
4. **Ladda upp filen i chatten** (screeningen och datafilen) eller på sajten (DCF-mallen) och skriv raden i tabellen. Claude läser filen och säger hur gamla siffrorna är.

De gula cellerna är mina att ändra. Allt annat byggs av sajten (`scripts/bloomberg.py`), och det jag skrivit i gula celler står kvar när filen byggs om.

## Screeningen – `Screen_Idegenerering.xlsx`

- **Start:** de sparade screens filen hämtar (upp till sex, med namnet på varje screen i Bloomberg EQS), vikterna i poängen (Kvalitet 40 %, Värdering 40 %, Tillväxt 20 %) och KLAR ATT SPARA. En screen vars etikett innehåller ordet *insider* räknas som insynsköp.
- **Screen 1–6:** bolagen ur varje screen.
- **HOLT:** klistra in den senaste HOLT-exporten här. Utan den räknas poängen ändå, men utan HOLT-måtten.
- **Lista och Översikt:** alla bolag utan dubbletter, med nyckeltal, poäng, typ (compounder, förbättrare, kvalitet efter fall, djupvärde) och flaggor (likviditet, *Operativ försämring*). Kolumnen *Portfölj* sist i Översikt visar vilka bolag jag redan äger.
- **Egna bolag:** bolag jag vill ha med oavsett screen, till exempel avknoppningar.
- **Beräkning, Data, Fält och Definitioner:** maskinrummet. De gula fälten i *Fält* kan bytas om ett Bloomberg-fält inte ger svar.

**Vad som händer sedan:** *kör idégenereringen* sållar listan (bort faller finans utan egna mått, likviditetsflaggor, bolag jag äger och bolag jag nyss tagit ställning till), läser de som går vidare mot senaste rapport och lägger upp till tjugo idéer på analyslistan, i prioritetsordning. Hela regelverket finns i kapitlet *Idégenereringen* och i `ideer/_om-ideer.md`.

## Datafilen – `Mina_bolag_Bloomberg.xlsx`

- **Mina bolag:** bolagen filen hämtar för, en rad per bolag med Bloomberg-ticker (gul) och id på sajten. Raderna 6–165 är *nivå 1* (innehav och analyslistan), som får allt. Raderna 166–665 är *nivå 2* (bevakningslistan, index och valutor), som får nuläge och kurser.
  - **Nytt bolag på sajten?** Claude lägger till det på en tom rad (*bygg om screenfilen*). Annars skriver jag hela tickern själv i en gul rad, till exempel `NVDA US Equity`.
  - **Ger en ticker inget svar** (kolumnen Status) rättar jag den i den gula cellen.
- **Bloombergfält:** fälten som hämtas, provade mot ett testbolag. Ett fält som ger *Inget svar* byts i den gula cellen.
- **D Nuläge, D Fundamenta, D Värdering, D Kurshistorik, D Rapportutfall:** datan. Den rörs aldrig för hand.
- **Start, avsnittet Datakörningar:** tioårshistoriken av eller på, antal dagar kurshistorik, och år och period för värderingshistoriken.

**Vad som händer sedan:** *läs in Bloomberg-filen* skriver siffrorna till `bevakning/data/bloomberg/`. Därifrån läser morgonbriefen, bolagssidorna, DCF:n, förstudierna och djupdykningarna dem, med källan *Bloomberg per <dag>*. Kurser som Börsdata saknar fylls också i. Sajten skriver ingenting över som Börsdata redan lämnat.

## DCF-mallen

- **Läs mig:** hur mallen fylls i, och *Klar att spara*.
- **DCF-värdering och Motor:** min DCF, med antagandena år för år och känsligheten. Samma räkning som DCF-sidan på sajten.
- **Bloomberg-flikarna:** konsensus tre år framåt med spridning och revideringar, multiplar vecka för vecka sedan 2010 mot eget snitt, index och peers, kursen mot estimaten, peers sida vid sida, tjugo års årsdata, ägare och skuld.
- **Till Claude:** samlar allt sajten läser – nyckeltalen, en förteckning över serierna och graferna. Den ska inte ändras.

**Så används den:** spara en kopia per bolag (helst i bolagets mapp i Drive) och skriv in Bloomberg-tickern. Låt den räkna och spara när *Klar att spara* står på Ja. Ladda sedan upp den på **Analyslistan**: på raden när bolaget just tagits till Djupanalys (*Ladda upp Excelmodellen*) eller på Djupanalys-kortet. Djupdykningen bygger då värderingen mot historiken och marknadens bild på den och jämför mina antaganden med sitt basfall. Den är frivillig – djupdykningen görs också utan.

## Om något krånglar

- **Filen hakar upp sig:** stäng andra Excel-filer, och låt Bloomberg hämta klart innan du bläddrar. Screeningen och datafilen är delade i två just för att de blev för stora tillsammans.
- **Claude säger att bolag saknas i Mina bolag:** skriv *bygg om screenfilen*. Du får tillbaka en ny datafil med bolagen tillagda, eller listan `/filer/screenfilen-saknade-bolag.xlsx` att klistra in i kolumn B–E på tomma gula rader.
- **Siffrorna är gamla:** sajten säger alltid vilken dag filen sparades. Är den äldre än en vecka står det i texten.
