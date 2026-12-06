# Källorna – det jobben och agenterna skriver i bevakning/data/

Vad varje fil i mappen är, vem som skriver den och om den får ändras för hand. Källjobbet och kursjobbet skriver sina filer själva; agenterna bara de fält deras fil säger.

<!-- Flyttat ur CLAUDE.md – början -->

## När Louise skriver i chatten

### "kör källjobbet" (ev. "bara pressen", "provkör källjobbet")

Starta arbetsflödet Källor i GitHub (`gh workflow run kallor.yml`, med `-f delar=insyn,blankning,edgar,rantor,press,konsensus,indikatorer` eller `-f provkorning=true`), vänta och visa notisen "Källor". `-f sond=<adress>` hämtar en adress och visar svaret – för att hitta rätt adress när en källa ändrat form. Ändra aldrig jobbets filer för hand.

## Var det ligger och hur det hänger ihop

### `bevakning/data/insyn-fi.yaml`, `blankning-fi.yaml`, `edgar.yaml`, `rantor.yaml`, `pressmeddelanden.yaml`

Källjobbet (`scripts/kallor.py`, `.github/workflows/kallor.yml`, vardagar 16.20 och 05.30): FI:s insyns- och blankningsregister för innehaven med svensk notering, SEC EDGAR (Form 4, SC 13D/G) för de amerikanska, Riksbankens räntor och bolagens pressmeddelanden ur MFN och Cision (14 dagar; extra flöden per bolag i `bevakning/kallor/rss.yaml`). Inga nycklar – öppna källor; SEC får `EDGAR_KONTAKT` i arbetsflödet. Skrivs om av jobbet; agenterna och morgonbriefen läser dem först.

### `bevakning/data/indikatorer.yaml`, `tesvakt.yaml`

Ledande indikatorer: källjobbet (delen `indikatorer`) hämtar serierna i `bevakning/kallor/indikatorer.yaml` ur FRED, Eurostat, SEC XBRL, INE, Our World in Data, ClinicalTrials.gov, BLS och Platsbanken – nyckelfritt – och skriver om `indikatorer.yaml` (ändras inte för hand). Agenten Tesvakten (körningen Byggcykeln) läser dem mot kluster, mappning och trösklar i `tesvakt.yaml`; mappningen och trösklarna är Louises, agenten skriver bara status, avläsning och historik. Månadssiffror utan API (SEAJ, Koreas halvledarexport, JMTBA, containerindex, urexport, börsomsättning, EBA:s problemlån) står under `webbserier` och läses av agenten ur källans pressmeddelande, med länk. Platsannonserna visar bara läget i dag, så den serien byggs upp i filen månad för månad. En ny serie: en rad i `bevakning/kallor/indikatorer.yaml`, commit "Indikatorer: <serie>" och källjobbet med `-f delar=indikatorer`.

### `bevakning/data/nyckeltal.yaml`, `konsensus.yaml`, `estimatrevisioner.yaml`

Nyckeltalen på bolagssidan: rapporterade (bakåtblickande, kursjobbet ur Börsdatas rapportdata – inga estimat), Modular Finances konsensus inför rapporterna (framåtblickande, källjobbet ur MFN:s PDF, med antalet analytiker) och agenten Estimatrevisioners bedömning (Claudes – aldrig konsensus eller Louises ord; agenten skriver om hela filen vid Målkursrevisorn).

### `bevakning/data/rapportutfall.yaml`, `src/lib/rapportutfall.ts`

Siffrorna per rapport på sidan Rapporter och bolagssidan: utfallet (1–3 mått, huvudtalet först) och guidningen mot konsensus – bolagets siffror och analytikernas förväntan före rapporten, med källa och antal analytiker; `vantat: null` när konsensus inte gått att hitta, aldrig gissad – och `revision`, Claudes uppskattning av hur konsensus för vinst per aktie och omsättning de kommande tolv månaderna ändras efter rapporten (`grund: observerad` eller `egen`; aldrig konsensus eller Louises ord). En post per rapport (`rapport` = rapportsidans id): agenten Förväntan (Kvällsbevakningen) skriver konsensus för måtten före rapporten (`utfall: null`), och agenten Rapportkortet fyller i utfallet, guidningen och revideringen efter att rapporten lagts upp, och kompletterar efter hand; fälten i filens huvud. Sajten räknar avvikelsen, kursreaktionen ur `kurser/` (rapportdagen, dagen efter när rapporten kom efter stängning enligt rapportkalenderns klockslag; `kursdag` i posten styr annars) och utslaget som sidan sorterar på.

### `bevakning/data/tsmc-noder.yaml`

Agenten Processledningens minne (körningen Veckobevakningen): andel av waferintäkterna och belopp i NTD per skede för 5 nm, 3 nm och den nya noden (i dag 2 nm), TSMC:s besked om volymproduktion per nod i tidsordning (det första är måttstocken för en flytt) och när noden senast nämndes – och under `utmanare` Intel Foundrys externa intäkter per kvartal, Intels besked om 14A, namngivna kundåtaganden på Intel och Samsung och Samsungs yielduppgifter (rykten märkta). Beloppet är andelen gånger nettoomsättningen – en uppskattning med samma metod för alla noder. `troskar`, `utmanare.troskar` och `konvention` är Louises; agenten lägger bara till kvartal, besked, kundåtaganden och historik och sätter `senaste_avlasning`.

### `bevakning/data/vnv-substans.yaml`

Agenten Substansvärdets minne (körningen Kvällsbevakningen): utgångsläget ur VNV Globals senaste delårsrapport – substansvärdet, antalet stamaktier och per innehav värde, metod, multipel och känsligheten vid ±10 procent – och för peer-bolagen VNV själv namnger (Lime för Voi, Hims & Hers för Numan) kursen i utgångsläget, balansposterna och bolagets egen helårsprognos. Agenten räknar peerens multipel i dag mot utgångsläget, för den genom `elasticitet` (ur VNV:s känslighetstabell) och `peer_vikt` till kronor per VNV-aktie, och lägger en rad sist i `historik` när körningen gett en signal. En uppskattning med fast metod – VNV:s kvalitativa justering och prognoser för portföljbolagen är inte kända. `troskar`, `peer_vikt` och `elasticitet` är Louises (godkända 12 november 2026); BlaBlaCar, Bokadirekt, HousingAnywhere och Breadfast räknas inte om utan följs på nyheter.

### `bevakning/data/fonder.yaml`

Fonderna agenten Fondbreven följer och senaste innehavsbilden per fond (brev, största innehav med vikter, nya/sålda/ökat/minskat). Skrivs om av agenten (körningen Fondbevakningen, den 5:e och 13:e); signalerna har fondens id som `bolag`.

### `bevakning/data/arsrapporter.yaml`

Årsrapporterna för DCF:n ur Börsdata: de senaste tolv helåren per bolag i rapportvalutan (`original=1`) – resultat, balans, kassaflöde – med EBITDA, P/E och EV/EBIT ur nyckeltalshistoriken och senaste kvartalets nettoskuld och antal aktier; bolagen utanför portföljerna (`utanfor`) med senaste kursen. Skrivs om av kursjobbet (delen `arsrapporter`) för innehaven, de sålda som följs och bolagen under `dcf` i `scripts/kurser_borsdata.yaml`; ändras inte för hand.

### `bevakning/data/agarflode.yaml`

Ägarflödet för de nordiska innehaven ur Börsdata: insynshandel och återköp de senaste 60 dagarna och blankningen i dag. Skrivs om av kursjobbet; agenterna insynshandel, blankning och aterkop läser den först.

### `bevakning/data/bevakningslista.yaml`

Bevakningslistans siffror: kursjobbets del `bevakningslista` (`scripts/kurser_borsdata.py`) – per bolag på listan (`bolag` – sedan 6 november 2026 också bolagen på analyslistan och i Djupanalys som har en ticker, i ett `pipeline`-inlägg eller under `analyslista` i `scripts/kurser_borsdata.yaml`, för tabellen på sidan Analyslistan; `analyslistan()` i `scripts/bevakningslista.py`) och per innehav (`innehav`) kursen, dagen, utvecklingen 1 och 3 månader, i år och 12 månader (andelar), P/E, EV/EBIT, börsvärdet (miljoner i kursens valuta) och nästa rapport ur Börsdata, eller kursen ur Yahoo Finance för bolag Börsdata saknar (`kalla: yahoo`); `ej_hittade`. Hämtas om när siffrorna är äldre än elva timmar (nyckeltalen en gång per dag). Börsdatas id för bolagen står under `bevakningslista` i `scripts/kurser_borsdata.yaml` (`saknas: <ticker>` för dem som inte finns där). Skrivs om av kursjobbet; ändras inte för hand.

### `bevakning/data/ideer.yaml`

Idégenereringens facit: kursjobbets del `ideer` (`ideer_tal` i `scripts/kurser_borsdata.py`, sedan 24 november 2026 – samma räkning som de avfärdade, `avfardade_tal` med `slag`). Per bolag som stått på en långlista (`register()` i `scripts/ideer.py`): `foreslagen` (körningens dag), `slag` (`ide`, `bortvald` eller `olast`), `vagar`, `typ`, `prio`, `sektor`, `korning` och punkterna `da`, `1m`, `3m`, `6m`, `12m` och `nu` som i `avfardade.yaml`. Börsdatas id står under `ideer` i `scripts/kurser_borsdata.yaml`. Sidan `/ideer/facit/` räknar ur den. Skrivs om av kursjobbet; ändras inte för hand.

### `bevakning/data/avfardade.yaml`

De avfärdade på analyslistan: kursjobbets del `avfardade` (`avfardade_tal` i `scripts/kurser_borsdata.py`, sedan 16 november 2026 – Louise vill följa bolagen han avfärdat och mäta sin träffbild också på nejen). Per bolag som står som avfärdat (`avfardade()` i `scripts/bevakningslista.py` – dagen är inlägget som avfärdade det, samma som `sedan` på sajten): `avfardad`, `valuta`, `kalla` (borsdata eller yahoo), `index` (OMXSPI för bolag med kursen i kronor, annars MSCI ACWI – ETF:en ACWI i Yahoo Finance) och punkterna `da` (stängningen den dagen eller närmast före), `1m`, `3m`, `6m`, `12m` (när de passerat) och `nu`, var och en med `dag`, `kurs`, `utv` (procent i bolagets valuta), `utv_kr` och `index_kr` (bolaget och indexet i kronor, ECB:s kurser) och `mot_index` (procentenheter; minus = rätt nej); `ej_hittade`. Börsdatas id står under `bevakningslista` i `scripts/kurser_borsdata.yaml`, som för bolagen på listan. Hämtas en gång per handelsdag (hela serien sedan nejet, så punkterna räknas om varje gång); ett bolag som tas tillbaka till listan faller ur filen. Nejen i Analysdatabanken och på sidan Facit räknar ur den (`arkivet()` och `nejFacit()` i `src/lib/analysdatabank.ts`). Skrivs om av kursjobbet; ändras inte för hand.

### `bevakning/data/veckokurser.yaml`

Veckokurserna: kursjobbets del `bevakningslista` (`vk_veckor` och `vk_skriv` i `scripts/kurser_borsdata.py`, sedan 19 november 2026), ur samma stängningar som bevakningslistans siffror – per bolag på bevaknings- och analyslistan (`bolag`) och per innehav (`innehav`) valutan, källan (`borsdata` eller `yahoo`) och stängningen sista handelsdagen varje vecka de senaste sex åren som `[dag, kurs]`, äldst först, en rad per vecka. Historiken i risk/reward-grafen i förstudierna och djupdykningarna (`graf.riskreward` i `scripts/graf.py`, del 4 i `prompter/forstudie.md` och `prompter/djupdykning.md`). Skrivs om av kursjobbet; ändras inte för hand.

### `bevakning/data/bevakningsrapporter.yaml`

Bevakningslistans rapporter: kursjobbets del `bevakningslista` (`bev_rapporter` i `scripts/kurser_borsdata.py`, sedan 4 november 2026) – en rad per rapport för bolagen på listan ur Börsdatas rapportkalender, 120 dagar bakåt och framåt: `bolag`, `datum` (rapportdagen), `rapport` (Börsdatas rapporttyp med årtalet, *Q3 2026*) och stängningarna kring rapportdagen i bolagets valuta som `[dag, kurs]` – `fore` (sista handelsdagen före), `dag` (rapportdagen eller första handelsdagen efter) och `efter` (handelsdagen efter `dag`), högst en vecka bort. En rapport läggs till när Börsdata visar den och flyttas när Börsdata flyttar dagen (inom 25 dagar); en kommande rapport som försvunnit ur kalendern tas bort, en rapport vars dag kommit tas aldrig bort, och stängningarna räknas om varje körning. Bolag som bara finns i Yahoo Finance saknar rapportdagar. Sidan Rapporter och bolagssidan räknar kursreaktionen ur stängningarna (`src/lib/bevakningsrapporter.ts`). Skrivs av kursjobbet; ändras inte för hand.

<!-- Flyttat ur CLAUDE.md – slut -->

## Bloomberg-datan (`bloomberg/`)

Sedan 25 november 2026: konsensus, revideringar, rapportdatum, tio års fundamenta, värderingshistorik och kurshistorik för innehaven, analyslistan och bevakningslistan, lästa ur screenfilen av `scripts/bloomberg.py import` i körningen Idélistan. Filerna, bladen i screenfilen och reserven när filen inte uppdateras: `bloomberg/_om-bloomberg.md`.
