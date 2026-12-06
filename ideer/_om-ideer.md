# Idégenereringen – veckans idéer ur screenfilen

Så ofta jag vill – helst minst en gång i veckan – öppnar jag screenfilen **Screen_Idegenerering.xlsx** på en dator med Bloomberg och sparar den i Drive-mappen **Investering** (`G:\Min enhet\Investering`). Filen hämtar bolagen från mina sparade screens i Bloomberg (EQS, upp till sex) och från en HOLT-export, slår ihop dem till en lista utan dubbletter och lägger till nyckeltal, poäng (bolagets plats i sektorn, 0–100) och flaggor. **Sedan 4 december 2026 laddar jag upp filen i chatten** när idéerna behöver fyllas på och skriver "kör idégenereringen" – då läses den, sållas i fyra steg och körningen skrivs här (*När Louise skriver i chatten* nedan). Den schemalagda körningen **Idélistan** hämtar inte längre filen ur Drive (25 november–3 december 2026 läste den filen där varje morgon; den 4 december var filen över Drive-kopplingens gräns på 10 MB och gick inte att ladda ner): den omprövar varje morgon det som står på listan och läser fondernas och avknoppningarnas kandidater (*Den dagliga körningen* nedan). Sedan 5 december 2026 är filen delad i två: screeningen här och datakörningarna för mina bolag i `Mina_bolag_Bloomberg.xlsx` (`bevakning/data/bloomberg/_om-bloomberg.md`, *Två filer*) – vid "kör idégenereringen" behövs bara screenfilen. Sidorna är `/ideer/` (den senaste körningens idéer och tidigare körningar), `/ideer/<id>/` (en körning, med knapparna för min dom) och `/ideer/facit/` (idéerna mot index, per väg in), under `Bolag → Idégenerering`. Morgonbriefen pitchar två idéer om dagen (*Dagens idé* nedan).

Tanken: screenen sorterar, och Claude gör det en screen inte kan – förklarar varför talen ser ut som de gör och hittar bolagen där screenen har fel åt något håll (en falsk flagga, en falsk kvalitet, ett dolt värde).

## Urvalet

Reglerna är bestämda i förväg och redovisas i varje körning med antalet bolag per steg. Steg 1 och 2 gör `scripts/ideer.py urval <filen> <ut.json>`; steg 3 och 4 är Claudes.

1. **Grindar (mekaniskt).** Bort faller dubbletter, finans och fastigheter (ROIC och EV-multiplarna säger inget om dem), bolag med likviditetsflagga, bolag jag äger eller har ägt, bolag jag tagit ställning till de senaste tre månaderna (*Mina domar* nedan), bolag som inte klarar beständighetsprovet (*Finns bolaget om tio år?* nedan) och bolag utan fullständiga poäng – med undantag för avknoppningarna, där historiken saknas (*Vägen in Avknoppning* nedan). Bolag på bevakningslistan sållas inte bort – ett bolag jag väntar på läge i är en bra idé när läget kommer – men märks `bevakad`, och texten säger det.
2. **Vägarna in till långlistan (mekaniskt).** *Sammanfall*: bolaget finns i minst två screens. *Insider*: bolaget finns i en screen vars etikett i bladet Start innehåller ordet insider (insynspersoner som nyligen köpt). *Toppen per typ*: de fem bästa bland compounders, förbättrare, kvalitet efter fall och djupvärde. *Förändring*: nytt sedan förra körningens ögonblicksbild, eller en samlad poäng som stigit minst 15. *Kursfall utan operativ försämring*: kvalitet minst 60, kursen minst 25 % under 52 veckors högsta, och varken sänkta vinstprognoser tillsammans med fallande ROIC eller marginal – det jag gärna köper. *Avknoppning*: bolaget står i agentens fil över avknoppningar. *Avvikare*: motsägelsefull profil – hög kvalitet med flagga, billig kvalitet med svag trend, kvalitet med få analytiker, HOLT och Bloomberg oense.
3. **Läsningen (omdöme).** Fyra frågor mot senaste rapport, med källa: stämmer siffran mot bolagets egen, varför ser talen ut som de gör, finns en rimlig felprissättning – en mening av typen *marknaden tror X, jag tror Y* – och finns bolaget om tio år? Utan en sådan mening faller bolaget, oavsett poäng, och ett bolag som inte klarar tioårsfrågan föreslås inte. En flagga utesluter inte ett bolag, men en flagga som visar sig vara verklig gör det. Sedan 28 november 2026 svarar läsningen också på två saker till för varje bolag – hur stor del av intäkterna som kommer tillbaka, och varför avkastningen på kapitalet är hög (*Återkommande intäkter och varför ROIC är hög* nedan).
4. **Rangordning.** Efter poängkortet (nedan). Prio 1 (nu), 2 (snart) eller 3 (sen) är förslaget till analyslistan.

**Listan har tjugo idéer i prioritetsordning**. Färre är ett godkänt resultat – hellre femton lästa än tjugo där fem är utfyllnad. Högst fem per sektor. Trenden är aldrig ett köpskäl. Varje idé ska vara läst mot minst en rapport eller ett rapportreferat; de fem högst rangordnade får en längre genomgång med siffrorna kontrollerade mot bolagets egna.

## Vikterna

Bestämda 24 november 2026 (Eric). De ändras inte på utfall förrän facit har minst ett halvårs data – med ett tjugotal bolag och några veckor vore det att anpassa till brus.

**Den samlade poängen** (mekanisk; `VIKTER` i `scripts/ideer.py`, samma i screenfilens blad Start): Kvalitet 40 %, Värdering 40 %, Tillväxt 20 %. Kvalitet är platsen i sektorn för kassaflöde mot tillgångar, ROIC i snitt fem år och lägsta ROIC under fem år; Värdering för EBITA/EV och fritt kassaflöde/EV efter aktieersättning; Tillväxt för försäljningstillväxt fem år och återinvestering × ROIC. Skriptet räknar Tillväxt och Samlat självt, så att de gäller också en äldre screenfil.

**Trenden ingår inte i poängen.** Kursen är aldrig ett skäl för eller emot: jag köper gärna aktier som gått ned, så länge rörelsen inte försämras. Därför är Trend bara en kolumn, och varningen heter *Operativ försämring*: vinstprognoserna sänks **och** ROIC eller rörelsemarginalen faller (`forsamring` i urvalet; samma flagga i den nya screenfilen). Ett kursfall utan den är en väg in, inte en flagga. Läsningen ska för varje idé som fallit säga om rörelsen försämrats – orderingång, marginal, kundtapp – och ett bolag där den gjort det faller eller får lågt betyg på *Tillfälligt*.

**Poängkortet** (omdöme; `kort` i idéns huvud, `KORT` i `src/lib/ideer.ts`): 1–5 på fem saker, med vikterna inom parentes.

| | 1 | 3 | 5 |
| --- | --- | --- | --- |
| `kvalitet` – kvalitet och beständighet (30 %) | medelmåttig avkastning, eller oklart om affären finns om tio år | god avkastning, rimligt beständig – eller hög avkastning som inte går att förklara | hög och stabil avkastning på kapitalet som går att förklara, en bas av intäkter som kommer tillbaka, och affären finns med stor sannolikhet om tio år |
| `pris` – värdering (30 %) | dyrare än sektorn och den egna historien | i nivå med sektorn | bland de billigaste i sektorn efter aktieersättning, långt under eget snitt |
| `tillfalligt` – övergående problem (20 %) | orsaken ser bestående ut, eller rörelsen försämras | går inte att avgöra än | en tydlig, övergående orsak och ingen försämring i rörelsen |
| `provbar` – svar inom ett år (10 %) | går inte att pröva inom ett år | en datapunkt inom ett år | en bestämd händelse inom tre månader |
| `drivare` – nytt i portföljen (10 %) | samma drivare som ett innehav eller en annan idé | delvis ny | en drivare portföljerna saknar |

Idéerna rangordnas efter det viktade medlet (sidan visar det som poäng 0–100). Vid lika poäng avgör omdömet, och ett avsteg från ordningen skrivs ut med skälet. Facit mäter sedan högt mot lågt betyg på var och en av de fem. (Korten i den första körningen, 24 november 2026, sattes i efterhand ur läsningen.)

## Återkommande intäkter och varför ROIC är hög

Bestämt 28 november 2026 (Eric): idéerna ska premiera bolag med en stabil bas att stå på – intäkter som kommer tillbaka – och det ska gå att förstå varför ett bolag har hög ROIC, för att kunna lita på att det har det också framåt. Screenfilen har inget fält för någotdera, så båda är läsningens sak, mot källa, och de väger i betyget *Kvalitet*. Vikterna i poängkortet är desamma.

- **Intäkter som kommer tillbaka.** Eftermarknad (reservdelar, förbrukningsvaror, uppgraderingar), avtalad service, abonnemang och prenumerationer, licenser och royalty på en installerad bas, eller andra intäkter som återkommer. Det spelar mindre roll hur ofta de kommer – varje månad eller vart femte år – än hur säkert det är att de kommer: en installerad bas som måste underhållas, ett avtal, ett myndighetskrav, en förbrukningsvara utan ersättare. Läsningen anger andelen av försäljningen (eller av vinsten, när bolaget redovisar den) med källa, och vad som gör att den kommer tillbaka: förnyelsegrad, avtalslängd, den installerade basens storlek. Redovisar bolaget ingen andel står det som okänt – den gissas aldrig.
- **Varför ROIC är hög – Porters fem krafter.** För varje bolag med hög ROIC (över sektorns median i filen) går läsningen igenom de fem krafterna och säger vilken eller vilka som förklarar avkastningen: hotet från nya aktörer (inträdeshinder: skala, tillstånd, installerad bas, varumärke, byteskostnader), kundernas förhandlingsstyrka (många små kunder, eller en liten del av kundens kostnad), leverantörernas förhandlingsstyrka, hotet från substitut och rivaliteten i branschen (antal aktörer, kapacitet, prisdisciplin). Svaret ska vara konkret och gå att pröva – "höga byteskostnader: programmet sitter i kundens bokslutsprocess och förnyas till 95 %" – inte "stark marknadsposition". Det säger också vilken kraft som skulle kunna ändras, och vad som då händer med avkastningen.
- **I betyget.** *Kvalitet* 5 kräver båda: en belagd bas av intäkter som kommer tillbaka och en förklaring av ROIC som håller. Utan en sådan bas är betyget högst 4. Hög ROIC som inte går att förklara – eller som förklaras av något tillfälligt: en pristopp, en cykel, ett enda avtal – ger högst 3, hur hög siffran än är. Vid lika poäng går bolaget med den större och säkrare basen före.
- **I texten.** Varje idé får två rader, före *Om tio år*: **Intäkter som kommer tillbaka** (andelen, slaget och varför de kommer tillbaka) och **Varför ROIC är hög** (kraften eller krafterna, och vad som kan ändra dem). Bland de lästa men bortvalda sägs det när det var skälet.
- **Det som redan står på listan** betygsätts inte om i efterhand – en körning är låst. De nya kraven gäller idéer skrivna från 29 november 2026 och idéer som skrivs om vid omprövningen.

## Finns bolaget om tio år?

Idéerna ska vara bolag som med stor sannolikhet finns kvar om tio år. Säker går det inte att vara, så regeln är två prov, och båda ska klaras:

- **Det mekaniska** (`scripts/ideer.py`, steget *Klarar beständighetsprovet* i tratten): positiv ROIC varje år i de senaste fem (minst tre år med data), positivt fritt kassaflöde, nettoskuld högst 3 gånger EBITDA, räntetäckning minst 3 och Altman Z minst 1,8 där talen finns. Bolagen som föll står i urvalets `ej_bestandiga` med skälet.
- **Läsningens fråga**, fyra saker: har affären funnits i minst tjugo år eller gått igenom en hel konjunkturcykel; vilar vinsten på mer än ett patent, en produkt, en kund, ett kontrakt eller ett tillstånd; finns det en trovärdig teknik eller regeländring som tar bort behovet inom tio år; och tål balansräkningen två dåliga år. Svaret står i idéns avsnitt som en rad *Om tio år*.

Ett bolag som faller på frågan står under Lästa men bortvalda med skälet. Är det ett gränsfall som ändå är värt att visa står det sist i listan med `bestandig: false` och `bestandig_not` (skälet i en mening): sidan visar det, och morgonbriefen pitchar det aldrig.

## Mina domar

På körningens sida och under Dagens idé i morgonbriefen har varje idé knappar (`src/components/IdeDom.astro`):

- **Till analyslistan** – ett klick lägger bolaget överst i prioritet 1 på analyslistan (ett `pipeline`-inlägg i dagboken med `snabb`, `kalla_ide: screen`, tickern och Claudes mening som sajtens text); ordningen ändrar jag sedan själv på listan. *med egna ord* öppnar formuläret förifyllt i stället.
- **Bevaka** – rutan för bevakningslistan, med namnet och tickern ifyllda (inte i briefen).
- **Avfärda** – mitt nej; ett tryck på skälet sparar: värderingen lockar inte, kvaliteten håller inte, känner bolaget, utanför det jag vill äga, för cykliskt, för litet, annat – eller egna ord. Sparas i dagboken som `typ: ide` (`ide`, `ide_ticker`, `ide_namn`, `ide_dom: nej`, `ide_skal`); *ångra* sparar `ide_dom: angrat`. Det senaste per ticker gäller.

**Tre månader.** Ett bolag jag sagt nej till, avfärdat eller lagt på analyslistan föreslås inte igen på tre månader (92 dagar) – inte i en körning och inte i en brief. Undantaget är mekaniskt: kursen har fallit minst 15 procent sedan domen eller den samlade poängen har ändrats minst 15 enheter. Då kommer bolaget tillbaka märkt `min_dom` med vad som ändrats, och texten börjar med det. Efter tre månader får det komma tillbaka, också märkt. Bolagen spärren höll borta står i urvalets `sparrade`; har något väsentligt hänt ett av dem (en rapport som ändrar bilden, ett bud, en ny ledning) får körningen lyfta in det med skälet utskrivet – en brief får det inte.

**Lärandet.** Urvalets `domar` ger mina nej med skäl och mina ord, och bolagen jag tog vidare. Läs dem före rangordningen: ett skäl som återkommer (till exempel *för cykliskt*) sänker rangen på liknande bolag, och det jag tar vidare höjer den. Skriv i *Så gick urvalet till* vad domarna ändrade.

## Facit

Varje bolag som stått på en långlista följs från körningen mot index – de föreslagna, de lästa men bortvalda (därför har de `ticker` i huvudet) och de olästa. `scripts/ideer.py register` ger listan, kursjobbets del `ideer` hämtar kurserna varje handelsdag och skriver `bevakning/data/ideer.yaml` (som de avfärdade: kursen i kronor mot OMXSPI eller MSCI ACWI, nu och efter 1, 3, 6 och 12 månader), och `/ideer/facit/` (`src/lib/idefacit.ts`) grupperar dem: föreslagna mot bortvalda mot olästa, per prioritet, per väg in, per del av poängkortet, per typ och per min dom. Under åtta bolag står en grupp i grått. Tickern görs om från Bloombergs form till Yahoos (`yahoo()` i skriptet); en som blir fel rättas i `ideer/tickrar.yaml` (`'ADBE US': ADBE`). När det finns minst tre månaders facit redovisar körningen i *Så gick urvalet till* vilka vägar som gått bäst.

## Dagens idé i morgonbriefen

Morgonbriefen (`prompter/morgonbrief.md`, avsnittet Dagens idé) pitchar två bolag om dagen i körningens prioritetsordning: `python3 scripts/ideer.py dagens ÅÅÅÅ-MM-DD` ger de två högst rangordnade på listan som ingen brief pitchat de senaste tre månaderna. Briefen skriver `ide` i sitt huvud, och sajten sätter knapparna i blocket `::: ide`.

## Listan

Sidan `/ideer/` visar **listan**: de öppna idéerna i prioritetsordning, alltid tjugo efter morgonens påfyllning. `python3 scripts/ideer.py lista` ger den och hur många som saknas; `lista()` i `src/lib/idefacit.ts` gör samma urval på sajten.

- **På listan** står varje idé i körningarna de senaste tre månaderna – den senaste körningen där bolaget står gäller – som jag inte tagit ställning till. Ordningen är poängkortets poäng, sedan förslaget till prioritet. Fler än tjugo: de tjugo första står på listan och resten i reserv.
- **Av listan** går ett bolag jag avfärdar, lägger på analyslistan eller bevakningslistan – kortet fälls ihop direkt och är borta vid nästa bygge – och gränsfallen på tioårsfrågan står aldrig där.
- **När jag laddar upp screenfilen** i chatten ("kör idégenereringen"; sedan 4 december 2026) läses den från början. Tomma platser fylls på, och ett nytt bolag med högre poäng tar plats på listan – det lägsta går då till reserven. **Varje morgon** (körningen Idélistan, 03.23, före morgonbriefen) omprövas det som står, och fondernas och avknoppningarnas kandidater läses. Reglerna står under *Den dagliga körningen* och *När Louise skriver i chatten* nedan.
- **Reserven** är idéer som är lästa och betygsatta men inte ryms bland de tjugo. De kommer in när en plats blir ledig, utan ny läsning.

## Bolagssidan

`/ideer/bolag/<id>/` (id = tickern i gemener, t.ex. `adbe-us`) är idén på en sida: vad bolaget gör (`gor`), börsvärdet, caset i en mening (`mening`), nyckeltalen mot sektorn (`tal`: värdering, tillväxt och kvalitet, balans och kurs), betygen, knapparna för min dom och körningens avsnitt om bolaget med grafen. Sidan byggs ur körningen – inget skrivs för den – så avsnittet i körningen ska gå att läsa för sig, på högst en halv sida: vad läsningen visar, vad som är värt att vara vaksam på och vad som skulle visa att idén är fel. `sektor`, `land`, `borsvarde` och `tal` ges av `python3 scripts/ideer.py tal <screenfilen> <ticker …>`.

## Filen

En fil per körning: `ideer/ÅÅÅÅ/ÅÅÅÅ-MM-DD.md`, med graferna i `public/bilder/ideer/<id>/` (ritade med `scripts/ideer.py`: `tratten`, `kartan`, `vardering` och `bolagsgraf` – en per idé). Översiktsbilderna ritas med `python3 scripts/ideer.py oversikt <screenfilen> <körningens fil>` när huvudet är skrivet: `tillvaxt.png` (försäljningstillväxt mot EV/EBITA), `roic.png` (ROIC mot EV/EBITA), `fall.png` (kursfall mot kassaflöde) och `sektorer.png`, alla med idéerna numrerade i rangordning mot bolagen i filen. Sidan visar de fyra överst i ett rutnät – de behöver inte läggas in i texten; `kartan.png` och `vardering.png` står i texten. En översiktsbild ska säga något de andra inte säger: lägg inte till fler utan skäl.

| Fält | Vad |
| --- | --- |
| `titel` | Rubriken: vad körningen gav |
| `datum` | Dagen körningen gjordes – samma som i filnamnet |
| `ingress` | Två–tre meningar: kärnan |
| `underlag` | Filen, screenarna och antalet bolag |
| `tratt` | Stegen med antal: från bolagen i filen till idéerna |
| `ideer` | I rangordning. Per idé: `namn`, `ticker` (Bloombergs form, t.ex. `ADBE US`), `kort` (poängkortet: `kvalitet`, `pris`, `tillfalligt`, `provbar`, `drivare`, 1–5), `gor` (vad bolaget gör, i en mening utan jargong: vad det säljer, till vem och hur det tar betalt), `borsvarde` (börsvärdet i miljarder kronor ur screenfilen – ett tal; sidan och pitchen visar det), `sektor`, `land` och `tal` (nyckeltalen mot sektorn till bolagssidan), `vag` (vägen in), `typ`, `prio` (1–3) och `mening` (marknaden tror, jag tror); `bestandig: false` med `bestandig_not` för ett gränsfall på tioårsfrågan |
| `slag` | `pafyllning` för en morgon utan ny screenfil; utelämnas för en hel körning |
| `utgar` | Idéer som föll vid omprövningen: `namn`, `ticker`, `skal` – de försvinner från listan |
| `bortvalda` | De lästa men bortvalda: `namn`, `ticker` och `skal` |

Texten: Det viktigaste, Så gick urvalet till, kluster i listan när det finns några, tabellen med alla idéer, en rubrik per idé (först en–två meningar om vad bolaget gör – Eric 24 november 2026: förklara alltid det när ett bolag pitchas –, sedan meningen, grafen, varför den kom upp, vad läsningen visar, att vara vaksam på, raderna Intäkter som kommer tillbaka och Varför ROIC är hög, raden Om tio år, det som skulle visa att idén är fel), Lästa men bortvalda och Det jag inte vet. Källorna står som noter.

`ideer/data/ÅÅÅÅ-MM-DD.json` är körningens ögonblicksbild: poängen, screens, flaggor och vägarna in (`vagar`) per bolag efter grindarna. Nästa körning jämför med den, och facit läser vägarna ur den. Det är härledda tal, inte Bloombergs rådata.

## Regler

- **Claudes ord, aldrig mina.** Idéerna är förslag. Körningen skriver aldrig på analyslistan, i dagboken, Tes-banken, Beslutsloggen eller portföljfilerna – ett bolag kommer på analyslistan först när jag lägger dit det.
- **Låst när den sparats.** En körning ändras inte i efterhand; en rättelse blir en ny körning. (Den första, 24 november 2026, skrevs om samma dag från fem till tjugo idéer på min begäran.)
- **Screenfilen stannar utanför repot.** I repot står Claudes text, graferna, de nyckeltal texten nämner och ögonblicksbilden med poängen – aldrig filen själv eller Bloombergs rådata.
- **Inget i kön.** Idéerna väntar inte på mig; jag läser dem när jag vill, och en dom är frivillig. Körningens sida visar hur många som saknar dom.
- **Utfallet mäts.** Facit följer varje bolag på långlistan mot index, per väg in (*Facit* ovan).
- **Domarna är mina.** Körningen och briefen sparar aldrig en dom och lägger aldrig ett bolag på analyslistan – det gör knapparna när jag trycker.

## Söndagens körning (pausad)

Till och med 24 november 2026 gick körningen Idégenereringen söndagar 19.44 och skrev veckans körning. Den är pausad: den dagliga körningen nedan gör samma sak varje morgon.

## Den dagliga körningen

Körningen Idélistan (`bevakning/korningar.yaml`) går varje morgon 03.23 och ersätter sedan 25 november 2026 söndagens körning (Idégenereringen, pausad).

**Sedan 4 december 2026 utan screenfilen** (Eric: "från och med nu kommer jag istället att ladda in filen här manuellt när idéerna behöver fyllas på"). Den schemalagda körningen hämtar aldrig filen ur Drive och läser inte in Bloomberg-datan – båda görs när jag laddar upp filen i chatten och skriver "kör idégenereringen", och då gäller punkterna 1–3 nedan i sin helhet, med filen jag laddat upp. Morgonens körning gör bara det som går utan filen:

- **Omprövningen** (punkt 3). Rapporterat sedan idén skrevs: rapportdagen i idéns egen text, rapportkalendern eller en sökning. Kursen: kursjobbets tal i `bevakning/data/ideer.yaml` (`nu.utv`, minst 15 procent åt något håll) i stället för filens avkastning.
- **Fondernas och avknoppningarnas kandidater** (punkt 2, de två sista vägarna in) – högst två av varje om dagen, med talen ur senaste rapport som för bolag utanför screenfilen. Grindarna görs utan filen: inte på listan (`lista`), inte ägt eller tidigare ägt (`kanda()` i `scripts/ideer.py`), ingen dom de senaste 92 dagarna (`domar()`), inte läst och bortvalt de senaste 30 dagarna (`bortvalda` i körningarna), inte finans eller fastigheter. Mina domar läses först som alltid.
- **Inga nya idéer ur screenen**, också när listan är tunn – svepet för en tunn lista görs när jag laddar upp filen. Körningens sammanfattning säger då hur många platser som är lediga.
- **Filen** blir `ideer/ÅÅÅÅ/ÅÅÅÅ-MM-DD-pafyllning.md` när det finns något att skriva; `screenfil` i statusen står kvar på den senast lästa filen, och listans bilder ritas inte om.

I sin helhet gör körningen tre saker, i den här ordningen, och skriver dem i en fil: `ideer/ÅÅÅÅ/ÅÅÅÅ-MM-DD.md` när screenfilen är ny sedan förra körningen (en hel körning med tratt, lästa men bortvalda och översiktsbilder) och annars `ideer/ÅÅÅÅ/ÅÅÅÅ-MM-DD-pafyllning.md` (`slag: pafyllning`). Händer inget – listan är full, filen är densamma och inget ska omprövas – skrivs ingen fil, bara statusen.

1. **Läser filen.** Den `Screen_Idegenerering…xlsx` jag laddat upp i chatten, från början: `urval` ger långlistan, mina domar, spärrade och bolagen som redan står på listan (`pa_listan`). Körningen kan inte öppna Bloomberg – den ser läget jag senast sparade. Statusfilen bär filens ändringstid (`screenfil`), så att körningen vet om filen är ny. Äldre än 14 dagar: inga nya idéer ur den, bara omprövningen, och luckan i statusen.
2. **Nya idéer.** Kandidaterna är långlistans bolag som inte står på listan, inte är spärrade och inte lästs och valts bort de senaste 30 dagarna. De läses i ordning efter samlad poäng och antal vägar in.
   - *Tomma platser* fylls med de bästa som klarar läsningen.
   - *Är listan full* tar ett nytt bolag plats bara om dess poäng är minst 4 över listans lägsta (`grans_for_ny` i `lista`) – annars skulle listan byta bolag på brus. Det som trängs ut går till reserven.
   - *Högst åtta nya idéer per dag* (`NYA_PER_DAG`) och högst tolv lästa kandidater. Hellre tre ordentligt lästa än åtta ytliga; resten väntar till nästa morgon.
   - *Är listan tunn* – färre än femton idéer (`TUNN_LISTA`), till exempel dagen efter att jag tagit ställning till många – fylls den i ett svep: så många nya som saknas och dubbelt så många lästa kandidater (`nya_max` och `lasta_max` i `lista`), lästa av underagenter med högst fyra bolag var så att varje bolag läses lika noga som en vanlig morgon. Kraven sänks aldrig för att fylla listan – färre än tjugo är fortfarande ett godkänt resultat.
   - *Fondernas bolag* (vägen in Fonderna, nedan) läses som kandidater bredvid screenens – högst två per dag, inom de tolv.
   - *Avknoppningarna* (vägen in Avknoppning, nedan) likaså – högst två per dag, inom de tolv, också när bolaget ännu inte står i screenfilen.
   - Kraven är desamma som alltid: minst en källa per bolag, de fyra frågorna, intäkterna som kommer tillbaka och förklaringen av ROIC (*Återkommande intäkter och varför ROIC är hög*), betygen ur tabellen i *Vikterna*, och de lästa men bortvalda står i filen med ticker och skäl.
3. **Omprövar det som står.** En idé på listan läses om när bolaget rapporterat sedan idén skrevs (rapportdagen i screenfilen har passerat), när kursen rört sig minst 15 procent sedan dess, eller när den stått 30 dagar utan omläsning – högst fem per dag, de äldsta först. Håller idén och inget väsentligt ändrats: ingenting skrivs. Har något ändrats: idén skrivs om i dagens fil, med nya betyg och en mening först om vad som är nytt (den nya versionen gäller). Har caset fallit: bolaget står under `utgar` i dagens fil (`namn`, `ticker`, `skal`) och försvinner från listan.

**Kvaliteten.** Det dagliga tempot får inte göra läsningen tunnare, så:

- **En fristående granskning före publicering.** Dagens nya och omskrivna idéer granskas av en underagent som inte skrivit dem: varje tal mot screenfilen eller källan, om meningen *marknaden tror, jag tror* följer av det som står, och om andelen återkommande intäkter och förklaringen av ROIC har belägg. Det granskaren fäller rättas eller stryks.
- **Likadana betyg dag för dag.** Betygen sätts mot tabellen i *Vikterna*, och innan en ny idé får sitt betyg jämförs den med två idéer som redan står på listan med samma betyg – är den verkligen lika bra på kvalitet, lika billig? Annars glider skalan när tjugo bolag betygsätts på tjugo olika morgnar.
- **Mina domar läses först** varje morgon, och det som ändrats sedan i går skrivs ut i *Så gick urvalet till*.
- **Kluster.** Högst fem idéer per sektor på listan och högst fyra med samma drivare (till exempel datacenterbyggare): ett femte med samma drivare får betyget 1 på *Nytt i portföljen*.
- **En gång i veckan, på måndagar**, skriver körningen också en kort överblick sist i dagens fil: vad som kommit in och gått ut under veckan, hur facit ser ut per väg in, och vilka skäl som återkommer i mina nej.

Statusen i `bevakning/status/idelistan.yaml`: `korning`, `senast`, `screenfil` (filens ändringstid), `agenter: { nya, omprovade, utgangna, lista }` och `luckor`. Commit "Idélistan ÅÅÅÅ-MM-DD: N nya, K omprövade, M på listan".

## Vägen in Fonderna – förvaltarnas största innehav

Sedan 26 november 2026 (Eric) är också fondernas största innehav idéer. Agenten Fondbreven (`bevakning/agenter/fondbreven.md`, körningen Fondbevakningen den 5:e och 13:e) skriver efter varje körning `bevakning/data/fondideer.yaml`: bolagen som är nya bland en fonds tio största och alla bland de fem största, med fonderna, platsen, vikten och listans datum. Bolagen kommer inte in i screenfilen – den ändras bara på Bloomberg-datorn – utan läses av den dagliga körningen som en egen väg in.

- **Ordningen:** `nytt-topp-5` först, sedan `nytt-topp-10`, sedan `topp-5`; inom varje grupp de bolag som står i flest fonder och med störst vikt. Högst två fondbolag läses per dag, inom dagens tolv lästa kandidater, så att screenens kandidater inte trängs undan.
- **Samma grindar:** bort faller bolag jag äger eller har ägt, finans och fastigheter, bolag jag tagit ställning till de senaste tre månaderna, bolag lästa och bortvalda de senaste 30 dagarna och bolag som redan står på listan. Står bolaget också i screenfilen gäller filens poäng, flaggor och det mekaniska beständighetsprovet, och vägen Fonderna läggs till de andra. Står det inte där läses talen ur senaste rapport (ROIC, fritt kassaflöde, nettoskuld mot EBITDA) och beständighetsprovet görs i läsningen; `tal` utelämnas när talen inte går att få mot sektorn.
- **`vag`:** `Fonderna: nytt i topp 5`, `Fonderna: nytt i topp 10` eller `Fonderna: topp 5` – utan fondens namn, så att facit kan jämföra de tre. Avsnittet om bolaget säger vilka fonder som äger det, platsen och vikten med listans datum, och vad förvaltaren skrivit om bolaget (fondsignalen med länk).
- **Läsningen och betygen** är desamma som för screenens bolag: de fyra frågorna, meningen *marknaden tror, jag tror* och poängkortet. Att en förvaltare äger bolaget är aldrig ensamt ett skäl – utan en egen mening faller det.
- **Tickern** i filen är Bloombergs form när agenten varit säker; saknas den slår körningen upp den, så att facit kan följa bolaget.

## Vägen in Avknoppning – nyavknoppade bolag och moderbolag före avknoppningen

Sedan 29 november 2026 (Eric) är avknoppningar en egen väg in: sådana specialhändelser blir ofta felprissatta, eftersom indexfonder och moderbolagets ägare säljer det de inte bett om och det nya bolaget saknar historik. Agenten Avknoppningarna (`bevakning/agenter/avknoppningar.md`, i Veckobevakningen) skriver `bevakning/data/avknoppningar.yaml`: avknoppningar i **USA och Europa** där det avknoppade bolaget är värt **över 20 miljarder kronor** – de **genomförda** med första handelsdag de senaste **sex månaderna** (det nya bolaget) och de **aviserade** som väntas genomföras inom **tolv månader** (moderbolaget). `scripts/bloomberg.py lagg-till` skriver tickrarna i screenfilens blad Egna bolag (`bevakning/data/bloomberg/_om-bloomberg.md`), så att de får nyckeltal och poäng som alla andra när filen sparats.

- **`vag`:** `Avknoppning: genomförd` eller `Avknoppning: aviserad` – `urval` lägger till den för bolag i filen (`avknoppningar()` i `scripts/ideer.py`), bredvid de andra vägarna, och facit mäter de två var för sig.
- **Undantag från två grindar, bara där data saknas**: ett bolag i avknoppningsfilen faller inte på *för kort historik* i beständighetsprovet och inte på *fullständiga poäng*. Ett förlustår som finns, negativt fritt kassaflöde, skuld över 3 gånger EBITDA, räntetäckning under 3 och Altman Z under 1,8 gäller som för alla andra, liksom grindarna för finans och fastigheter, likviditet, innehav och mina domar. Beständigheten prövas i stället i läsningen, ur verksamhetens historia inom moderbolaget.
- **Högst två om dagen**, inom dagens lästa kandidater, i den här ordningen: genomförda före aviserade, de som ligger närmast i tid först (senaste första handelsdag; närmaste väntade dag), fall med `grans: over` före `nara` och `osaker`. Ett bolag som ännu inte står i screenfilen läses ändå, med talen ur registreringen, prospektet och senaste rapport – som fondbolagen – och `tal` utelämnas när talen inte går att få mot sektorn.
- **Läsningen** svarar, utöver de vanliga frågorna, på fem saker med källa (registreringen hos SEC – Form 10 –, prospektet eller informationsbroschyren, och senaste rapport): **vem som tvingas sälja** och om säljtrycket är över (indexbyten, moderns ägare, en andel modern behållit och ska avyttra); **vad modern lade i bolaget** (skuld, pensioner, tvister, avtal med modern); **vad ledningen får** (optioner och aktier, och när priset på dem sätts); **vilken del som är den bra** – det nya bolaget eller det som blir kvar; och **om proformatalen går att lita på** (kostnader som fristående, engångsposter). För ett aviserat fall: vad moderbolaget är värt i delar mot dagens kurs, med antagandena utskrivna, och nästa datum. Utan en mening *marknaden tror, jag tror* faller fallet, som alltid – att det är en avknoppning är aldrig ensamt ett skäl.
- **Betygen** sätts mot samma tabell. *Kvalitet* 5 kräver som för alla andra en belagd bas av intäkter som kommer tillbaka och en förklarad avkastning; saknas fem års tal är betyget högst 4. *Provbar* är ofta högt: första handelsdag, första rapporten som eget bolag och dagen då moderns kvarvarande andel får säljas är bestämda händelser.
- **Omläsning:** ett aviserat fall som stått på listan läses om när det nya bolaget börjar handlas, också inom 30 dagar – läget kommer ofta just då – och den gången gäller idén det bolag som då är mest intressant. Ett fall som lämnar agentens fil (äldre än sex månader, inställt eller sålt i stället) står kvar på listan som vilken idé som helst.
- **Avsnittet om bolaget** säger direkt efter vad bolaget gör att det är en avknoppning: moderbolaget, första handelsdag eller väntad dag, storleken och hur den är räknad.

## När Louise skriver i chatten

### "kör idégenereringen" (med screenfilen uppladdad i chatten)

Sedan 4 december 2026 är det här vägen för nya idéer ur screenen: hela arbetsgången i *Den dagliga körningen* (punkterna 1–3 – filen från början, nya idéer med svepet när listan är tunn, omprövningen, den fristående granskningen) på filen jag laddat upp, som en hel körning `ideer/ÅÅÅÅ/ÅÅÅÅ-MM-DD.md` (finns dagens påfyllning redan: `ÅÅÅÅ-MM-DD-2.md` – en sparad körning ändras inte). Bloomberg-datan läses in ur samma fil först (*Datakörningarna i samma fil*). Filens ändringstid – till `screenfil` i statusen och till `scripts/bloomberg.py import` – är tiden jag sparade den: filens egen stämpel (`docProps/core.xml`, `dcterms:modified`), och säger jag något annat i chatten gäller det. Är filen äldre än 14 dagar: säg det och fråga innan nya idéer skrivs ur den. Har jag inte bifogat någon fil: be om den – hämta den inte ur Drive. Statusen i `bevakning/status/idelistan.yaml` skrivs som efter en schemalagd körning. Svaret: idéerna med en rad var och länken till `/ideer/<id>/`.

## Datakörningarna i samma fil

Screenfilen bär sedan 25 november 2026 också datakörningarna för mina bolag (bladen Mina bolag, Bloombergfält och D …). De läses in direkt när filen kommit – sedan 4 december 2026 när jag laddar upp den i chatten ("kör idégenereringen" eller "läs in Bloomberg-filen"), inte av morgonens körning – med `python3 scripts/bloomberg.py import <filen> <filens ändringstid>`, och `bevakning/data/bloomberg/` och de kursfiler som fått poster ifyllda committas tillsammans med dagens idéer. Har filen inga datablad, eller är inget nytt sedan förra inläsningen (`fil_andrad` i `bevakning/data/bloomberg/status.yaml` är filens ändringstid): hoppa över steget. Bladen, filerna och reserven: `bevakning/data/bloomberg/_om-bloomberg.md`.

