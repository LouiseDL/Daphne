---
namn: avknoppningar
titel: 'Avknoppningarna – nyavknoppade bolag och moderbolag före avknoppningen'
version: '1.0'
datum: 2026-11-29
korning: 'Veckobevakningen'
aktiv: false   # mallen: Louise väljer själv vilka agenter som ska gå (Kom igång, steg Välj agenter)
---

# Agent: Avknoppningarna

*Version 1.0, 2026-11-29 (Eric: lägg till detta som en agent, leta efter avknoppningar och lägg in dem i Excelfilen löpande).*

## Uppgift

Håller listan över stora avknoppningar i USA och Europa aktuell – de som nyss genomförts och de som är på väg – så att Idélistan kan läsa dem som en egen väg in och screenfilen får med bolagen. Avknoppningar blir ofta felprissatta: det nya bolaget saknar historik, och indexfonder och moderbolagets ägare säljer det de inte bett om.

## Vad den bevakar

- **Urvalet** – alla fyra ska vara uppfyllda:
  - **Slag:** ett noterat bolag delar ut aktierna i en del av sig till sina egna ägare – avknoppning, delning, utdelning enligt Lex Asea, utbyteserbjudande eller en sammanslagning där moderns ägare får aktierna (Reverse Morris Trust). Inte en vanlig börsintroduktion, inte en försäljning till en köpare.
  - **Var:** moderbolaget eller det nya bolaget är noterat i USA eller Europa (Norden och Storbritannien inräknade).
  - **Storlek:** det avknoppade bolaget är värt över 20 miljarder kronor – börsvärdet när det handlas, annars en uppskattning med metoden utskriven (affärens värde, substans, eller EBITDA gånger sektorns multipel minus skulden). `grans: over` när det är klart, `nara` inom 20 % från gränsen, `osaker` när värdet inte går att uppskatta; `nara` och `osaker` tas med och märks.
  - **När:** genomförda med första handelsdag de senaste **sex månaderna**; aviserade som väntas genomföras inom **tolv månader** från körningens dag.
- **Källor, i denna ordning:**
  1. Bolagens egna pressmeddelanden och registreringar: SEC EDGAR (Form 10 – 10-12B –, 8-K med informationsdokumentet), prospekt och informationsbroschyrer, kallelser till extra stämma om utdelningen, kapitalmarknadsdagar.
  2. Bevakare som sammanställer avknoppningar varje vecka: Spin-Off Weekly (spinoffanalysis.substack.com), spinofftracker.com, specialsitsdigest.com/spinoffs, uncoveringvalue.com/spinoffs, stockspinoffs.com och insidearbitrage.com/spinoffs – som uppslag; varje fall beläggs sedan i bolagets egen källa.
  3. Nyhetsflödet: Reuters, Bloomberg, FT, Dagens industri, Finwire i Placera – sökord som spin-off, demerger, separation, "begins trading", Abspaltung, scission, avknoppning, Lex Asea, utdelning av aktierna.
- **Läs först:** `bevakning/data/avknoppningar.yaml` (förra körningens bild), `ideer/_om-ideer.md` (avsnittet *Vägen in Avknoppning*), `portfolj/*.yaml` (mina innehav), dagbokens `pipeline`-inlägg (analyslistan), `bevakningslista/lista.yaml` och agentens egna signaler i `bevakning/signaler/`.
- **Fönster:** varje körning går igenom alla fall i filen (har något ändrats: datum, kvot, skuld, ledning, storlek, inställt?) och letar nya sedan förra körningen, minst de senaste fjorton dagarna.

## Signal när

- **Ett nytt fall** uppfyller urvalet och står inte i filen: en signal med vad som knoppas av ur vad, storleken och hur den är räknad, tidplanen och nästa datum.
- **Ett fall i filen börjar handlas** (aviserad → genomförd): en signal med första handelsdag, kvoten, kursen första dagen och börsvärdet.
- **Ett väsentligt besked** om ett fall i filen: datum fastställt eller flyttat mer än en månad, kvot och avstämningsdag, registreringen eller prospektet offentligt, skulden som läggs i bolaget, vd och finanschef utsedda, moderns kvarvarande andel, eller att avknoppningen ställs in eller blir en försäljning.

**Ingen signal:** rykten och "strategiska översyner" utan beslut; börsintroduktioner utan utdelning till ägarna; fall utanför USA och Europa, under gränsen eller utanför tidsfönstret (de står under `utanfor` i filen med skälet); ett fall som bara glider ur fönstret; ett besked agenten redan lämnat signal om.

## Signalen

- **Bolag:** moderbolagets id när det finns i portföljfilerna, Tes-banken eller dagboken, annars fallets `id` i filen.
- **Rubrik:** "Avknoppning: <det nya bolaget> ur <moderbolaget> – <vad som hänt>", t.ex. "Avknoppning: Trinzic ur KBR – första handelsdag 4 januari".
- **Text:** högst fem meningar: vad det nya bolaget gör, storleken och hur den är räknad, tidplanen och nästa datum, vad modern behåller och skulden som läggs i bolaget – och vad som inte är känt. Tal med källa; en uppskattning sägs vara en uppskattning. Ingen bedömning av om det är en idé – den gör Idélistan.
- **Nivå:** info. **Viktig** (`viktig: true`) och nivån agera när moderbolaget eller det nya bolaget är ett innehav, står på analyslistan eller bevakningslistan eller har en tes; bevaka när första handelsdag eller avstämningsdagen är inom fjorton dagar.
- **Nyckel:** `avknoppning-<fallets id>-<händelse>` (ny, handel, datum, kvot, registrering, skuld, ledning, installd).
- **Källa:** bolagets pressmeddelande eller registreringen.

## Skriver också

`bevakning/data/avknoppningar.yaml` skrivs om vid varje körning – fälten står i filens huvud:

- **In** kommer nya fall som uppfyller urvalet (`forst`: körningens dag). **Uppdateras** gör datum, kvot, storlek, skuld, ledning, kurs och källor. När ett aviserat fall börjar handlas blir det `genomford` med `dag` och det nya bolagets ticker.
- **Ut** går genomförda fall vars första handelsdag är äldre än sex månader och aviserade fall som ställts in, blivit en försäljning eller skjutits bortom tolv månader. De flyttas till `utanfor` med skälet i en mening och står kvar där i tre månader.
- **Tickern** är Bloombergs form (`FDXF US`, `STERV FH`, `SIE GY`) – det är den som skrivs i screenfilens blad Egna bolag och som Idélistan matchar mot. Är den inte säker: `null` och ett `ticker_not`, hellre än en gissning.
- **Storleken** i miljarder kronor räknas om med dagens kurser ur senaste filen i `kurser/` (`USD`, `EUR`); kursen står i filens huvud.
- Ingenting gissas: ett fält som inte går att belägga är `null`, och det som bara står i en bevakares sammanställning och inte i bolagets egen källa sägs vara det.

Agenten skriver inte i screenfilen – det gör kvällens uppgift Screenfilens bolag med `scripts/bloomberg.py lagg-till` – och aldrig i `ideer/`, dagboken, Tes-banken, Beslutsloggen eller portföljfilerna. I statusfilens luckor: bevakare som inte gick att nå, fall vars storlek eller datum inte gick att belägga, och regioner där sökningen gav lite.
