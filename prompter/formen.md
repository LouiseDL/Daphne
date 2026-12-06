---
titel: 'Formen – hur materialet presenteras'
version: '2.0'
datum: 2026-12-06
---

# Formen – hur materialet presenteras (v2.0)

> **Mallen:** prompten kommer från en färdig uppsättning och nämner ibland källor, verktyg eller mappar som inte är kopplade här. Saknas något: hoppa över den delen och säg det i en rad. Ändra prompten med "uppdatera prompten: …" i chatten.

*Version 2.0 – startpunkten. Reglerna nedan kommer ur Erics uppsättning (hans version 1.7, 4 december 2026); beläggen som länkar till markeringar och förslag pekar på hans sajt och finns inte här. Från och med nu är Formen min: jag ändrar, tar bort och lägger till som jag vill – i chatten ("ändra formen: …", "ta bort formregeln om …") eller genom mina kommentarer, som Redaktören läser. Formen samlar hur jag vill att materialet på sajten ser ut – grafer, tabeller, enkla räkningar, upplägg och språk – lärt ur mina kommentarer när jag markerar. Agenten Redaktören (`bevakning/agenter/redaktoren.md`, i körningen Sparringpartnern varje kväll) läser kommentarerna. Det jag uttryckligen ber om i en kommentar förs in här direkt samma kväll; det Redaktören själv sluter sig till – ur gillanden, återkommande beställningar och uppföljningen – kommer hit först när jag godkänt förslaget (Att göra → Förslag), och förslaget säger vad som förväntas hända. Varje vecka följer Redaktören upp om reglerna följs och gör nytta, och varje månad om formen fortfarande är lika åt båda hållen. Vad som ändrats i varje version står i `prompter/historik/formen.md`. Formen ändrar aldrig vilka fakta, risker och slutsatser som står i en text – bara hur de visas.*

## Så används Formen

- **Vem läser den.** Varje körning som skriver något jag läser: morgonbriefen, månadsbrevet, förstudien, djupdykningen, analysutkastet, rapportläsningen, bolagsläget och mötena, texterna, Sparringpartnern och Rapportsäsongen – och Claude när en AI-analys skrivs i chatten. Läs *Det som aldrig ändras*, *Gemensamt* och avsnittet för texten du skriver.
- **Formen styr hur, prompten styr vad.** Prompten avgör vilka fakta, källor, bedömningar, flaggor och slutsatser som står med, vad färgerna betyder och sajtens tekniska format (blocken, YAML-huvudet, filerna och bildernas sökvägar) som kontrollen kräver. Formen avgör hur det visas.
- **Vid konflikt.** I en ren formfråga – graf eller tabell, vilken sorts graf, ordningen inom ett avsnitt, hur något förklaras – går Formen före promptens egna formregler. I allt annat går prompten före, och promptens tekniska krav går alltid före.
- **När en regel inte går att följa** – serien finns inte, konkurrenterna rapporterar inte samma mått – hoppa över den och säg det i bildtexten eller texten om det behövs. Fyll aldrig i en siffra för att regeln ska gå att följa.
- **Belägget** efter varje regel länkar till markeringarna regeln bygger på, så att jag kan se varför den finns, och sist står hur den kom in ("godkänt förslag F112" eller "infört direkt ur min kommentar").
- **Exemplet** efter en regel länkar till en graf eller ett stycke på sajten där regeln är följd som jag vill ha den: härma det.
- **Bara det som står här gäller** – det jag bett om och det jag godkänt. Ett förslag som väntar på mitt besked styr inte texterna.

## Det som aldrig ändras

Det här avsnittet är mitt. Redaktören ändrar det aldrig, och ingen regel nedan får gå emot det.

1. **Formen ändrar aldrig innehållet.** Vilka fakta, siffror, risker, motargument och osäkerheter som tas med, och vilken slutsats eller dom en text kommer fram till, avgörs av prompten och underlaget – aldrig av en formregel.
2. **Samma form åt båda hållen.** En regel om längd, plats, grafer eller betoning gäller lika för det som talar för och det som talar emot. Det som talar emot får aldrig mindre plats, en sämre placering eller färre grafer på grund av en formregel.
3. **Grafer som inte vilseleder.** Staplar börjar på noll. Jämförelser står på samma mått, skala och period. En axel som inte börjar på noll märks. En period väljs aldrig för att den ger en bättre bild – den längsta relevanta perioden, eller samma period för alla i en jämförelse. Nedsidan syns lika tydligt som uppsidan.
4. **En räkning läggs till, aldrig i stället.** En egen räkning står bredvid de rapporterade siffrorna, aldrig i stället för dem, med antagandena utskrivna och märkt som räkning eller bedömning.
5. **Jag gillar formen, inte riktningen.** Gillar jag en graf som visar något positivt är det graftypen och upplägget jag gillar, inte att den är positiv. En regel skrivs alltid om formen, aldrig om vad som ska visas för att caset ska se bättre eller sämre ut.
6. **Källkraven, säkerhetsgraden, färgkodens betydelse och promptens regler om objektivitet** ändras aldrig av Formen.
7. **Det jag ber om som ändrar innehållet är ingen formregel.** "Ta bort detta ur caset", "skriv mer om uppsidan", "stryk risken" – det ändrar jag själv med "uppdatera prompten: …" i chatten. Redaktören skriver det aldrig hit.

## Gemensamt

### Grafer

- **Hellre graf än tabell för det som bär slutsatsen.** De viktigaste talen i en värdering eller en jämförelse visas som en graf; en tabell står kvar för detaljerna och där läsaren slår upp siffror. *Belägg: [flatexDEGIRO, värderingen i tre delar](/ai-analyser/2026-11-11-flatexdegiro-vardering-tre-delar/#mk-i6vhvaw0ec).* *Godkänt förslag F111.* <!-- form-01 -->

- **Lång historik där trenden syns.** En nyckelserie – omsättning, marginal, orderbok, segmentens mix, kundtillväxt – visas över så många år som underlaget räcker till, gärna åtta till tio år eller kvartal för kvartal, så att cykeln och var bolaget står i den syns. Finns en prognos eller ett mål står den i samma graf, tydligt skild från utfallet. *Belägg: [Valmont, orderboken](/djupdykning/2026-11-09-valmont-industries/#mk-5s8qq3oxeo), [Valmont, segmenten](/djupdykning/2026-11-09-valmont-industries/#mk-gqfkxrlhau), [Exempelbolaget, omsättningen](/djupdykning/2026-11-18-baycurrent/#mk-vkjmxhhmwy), [TSMC, bruttomarginalen per kvartal](/djupdykning/2026-11-06-tsmc/#mk-ceb6zjfpxb), [Core & Main, marginalerna åtta år](/forstudie/2026-11-01-core-and-main/#mk-ykqnrvs0ek), [flatexDEGIRO, marknadsföringen fem år och framåt](/djupdykning/2026-11-10-flatexdegiro/#mk-rmk6dvqbgz), [Valmont, utnyttjandet tio år och fem framåt](/djupdykning/2026-11-09-valmont-industries/#mk-0dqyk1lq69).* *Exempel: [Valmont, orderboken 2018–2026](/djupdykning/2026-11-09-valmont-industries/#mk-5s8qq3oxeo).* *Godkänt förslag F112.* <!-- form-02 -->

- **Bolaget mot konkurrenterna i samma bild.** Tillväxt, marknadsandelar, marginaler och värdering ställs mot de närmaste noterade konkurrenterna, på samma mått och samma period; för värderingen helst EV/EBITA eller P/E, mot både konkurrenterna och bolagets egen historik. *Belägg: [flatexDEGIRO, kundtillväxten mot peers](/djupdykning/2026-11-10-flatexdegiro/#mk-ynio83c49p), [flatexDEGIRO, P/E mot plattformarna](/djupdykning/2026-11-10-flatexdegiro/#mk-5sjx9xtep2), [Exempelbolaget, marknadsandelarna](/djupdykning/2026-11-18-baycurrent/#mk-6ta97ofcn7), [TSMC, kundernas premie](/djupdykning/2026-11-06-tsmc/#mk-89i9sdvjmo), [Hill & Smith, konkurrenterna på EV/EBITA](/forstudie/2026-11-08-hill-smith-plc/#mk-lgh8vflo03), [Nvidia, forskningen mot konkurrenterna](/djupdykning/2026-11-12-nvidia/#mk-jo108vc7e6).* *Exempel: [flatexDEGIRO, P/E mot plattformarna](/djupdykning/2026-11-10-flatexdegiro/#mk-5sjx9xtep2).* *Godkänt förslag F113.* <!-- form-03 -->

- **Marginalen mot det som driver den.** När ett råvarupris, ett annat pris eller ett utnyttjande styr marginalen ritas marginalen och drivaren i samma graf över många år, så att sambandet – eller frånvaron av det – syns. *Belägg: [Core & Main, PVC-priset](/forstudie/2026-11-01-core-and-main/#mk-lfgw2end8u), [Core & Main i sparringen](/sparring/#mk-6k93mhbvok), [Valmont, stålpriset](/djupdykning/2026-11-09-valmont-industries/#mk-o7vmpyu896), [TSMC, utnyttjandet per nod](/djupdykning/2026-11-06-tsmc/#mk-vsnjz1h2z3).* *Exempel: [Mueller Industries, kopparpriset och rörelsemarginalen 2016–2025](/forstudie/2026-11-29-mueller-industries/).* *Godkänt förslag F114; exemplet godkänt förslag F146.* <!-- form-04 -->

- **Värderingsgrafer med dagens kurs.** En graf över värdet i olika fall eller delar har dagens aktiekurs inritad och avståndet till varje fall i procent – nedsidan lika tydligt som uppsidan. *Belägg: [flatexDEGIRO, figur 2](/ai-analyser/2026-11-11-flatexdegiro-vardering-tre-delar/#mk-v8hyqc8tug), [flatexDEGIRO, de befintliga kunderna](/ai-analyser/2026-11-11-flatexdegiro-vardering-tre-delar/#mk-423uczwidf).* *Godkänt förslag F115.* <!-- form-05 -->

- **Antagandena i bilden.** En graf som bygger på en egen räkning har de viktigaste antagandena i bilden eller bildtexten, så att den går att läsa utan texten runt omkring. *Belägg: [Nvidia, den stabila delen](/sparring/#mk-hbid76ciby).* *Godkänt förslag F116.* <!-- form-06 -->

- **Vattenfall för det som byggs upp av delar.** När ett värde, ett resultat eller en tillväxt byggs upp av delar – det befintliga och tillväxten, rörelseresultatet till ägarvinsten, intäkten per kund – visas det som en vattenfallsgraf. *Belägg: [flatexDEGIRO, intäkten per kund](/ai-analyser/2026-11-11-flatexdegiro-vardering-tre-delar/#mk-9wy5cnngf9), [flatexDEGIRO, de befintliga kunderna](/ai-analyser/2026-11-11-flatexdegiro-vardering-tre-delar/#mk-423uczwidf), [Core & Main, bryggan](/forstudie/2026-11-01-core-and-main/#mk-k1vhk0kfej).* *Godkänt förslag F117.* <!-- form-07 -->

### Räkningar

- **Snabba räkningar framför tunga modeller.** "Vad priset förutsätter" – vilken tillväxt eller marginal dagens kurs kräver – i några rader med antagandena utskrivna, gärna med två eller tre multiplar bredvid varandra. Förenklade räkningar är lätta att ta till sig; de står bredvid modellen, inte i stället för den. *Belägg: [Exempelbolaget, vad priset förutsätter](/djupdykning/2026-11-18-baycurrent/#mk-9rafm1yiza).* *Exempel: [Exempelbolaget, vad priset förutsätter](/djupdykning/2026-11-18-baycurrent/#mk-9rafm1yiza).* *Godkänt förslag F118.* <!-- form-08 -->

- **Procent och absoluta tal.** En effekt, en tillväxt eller en andel skrivs både i procent och i kronor, euro eller stycken, så att storleken går att bedöma. *Belägg: [Exempelbolaget, orderingången](/sparring/#mk-nh31yuvuoe), [Nvidia, garantierna](/djupdykning/2026-11-12-nvidia/#mk-owcac5ol3x), [flatexDEGIRO, marknadsföringen 2027](/djupdykning/2026-11-10-flatexdegiro/#mk-kh1jbnwqhd).* *Godkänt förslag F119.* <!-- form-09 -->

- **Antaganden i stycken översatta till procent.** Ett antagande i absoluta tal – 300 000 nya konton om året – översätts till den tillväxt i procent det motsvarar år för år, så att det syns om det är försiktigt eller djärvt. *Belägg: [flatexDEGIRO, tillväxtvärdet](/ai-analyser/2026-11-11-flatexdegiro-vardering-tre-delar/#mk-rnxxox70ca).* *Godkänt förslag F120.* <!-- form-10 -->

- **Per aktie när antalet aktier ändras.** När antalet aktier vuxit – nyemissioner, förvärv betalda med aktier – visas vinsten och värdet per aktie, inte bara totalen. *Belägg: [Hanza, utspädningen](/forstudie/2026-11-09-hanza/#mk-fv2n1azj2w), [flatexDEGIRO, tillväxten per aktie](/ai-analyser/2026-11-11-flatexdegiro-vardering-tre-delar/#mk-1brcx6rnm3).* *Godkänt förslag F121.* <!-- form-11 -->

- **Yen med kronor inom parentes.** När ett belopp står i yen står motsvarande belopp i kronor inom parentes. *Belägg: [Exempelbolaget i sparringen, rekryteringen](/sparring/#mk-lt51ncs1ca).* *Infört direkt ur min kommentar 19 november 2026.* <!-- form-21 -->

### Språket och upplägget

- **En utomstående ska förstå.** Ett begrepp, en förkortning eller ett finansiellt mål som inte är allmänt känt förklaras enkelt första gången det står, med ett konkret exempel när det hjälper; en mening som går att läsa på två sätt skrivs om. *Belägg: [Core & Main, TRA](/forstudie/2026-11-01-core-and-main/#mk-0l5672ricd), [Core & Main, Kanada](/forstudie/2026-11-01-core-and-main/#mk-1cgmvc1xj2), [Exempelbolaget, orderstocksmålet](/forstudie/2026-11-17-baycurrent/#mk-kwp7ebppwd), [Nvidia, vallgraven](/djupdykning/2026-11-12-nvidia/#mk-n2e3yji61u), [flatexDEGIRO, bortfallet](/ai-analyser/2026-11-11-flatexdegiro-vardering-tre-delar/#mk-v6rjr343c3), [flatexDEGIRO, orderflödena](/ai-analyser/2026-11-11-flatexdegiro-vardering-tre-delar/#mk-53w37yw6uh).* *Godkänt förslag F122.* <!-- form-12 -->

- **Värdet och antagandet på platsen, inte en etikett.** Skriv inte "basfallet", "scenario B" eller liknande där ett värde används – skriv värdet och det det bygger på, så att läsaren inte behöver bläddra tillbaka. Konkreta ord framför bildord. *Belägg: [flatexDEGIRO, basfallet](/ai-analyser/2026-11-11-flatexdegiro-vardering-tre-delar/#mk-dy4qop1x2y), [flatexDEGIRO, grundscenariot](/ai-analyser/2026-11-11-flatexdegiro-vardering-tre-delar/#mk-sl38jgbrox).* *Godkänt förslag F123.* <!-- form-13 -->

- **Metoden kort, antagandet tydligt.** Metodresonemang – CAPM, beta – står inte i löptexten; skriv antagandet och varför det är rimligt i en mening, och metoden i en not när den behövs. Hur känsligt värdet är för antagandet står kvar. *Belägg: [flatexDEGIRO, avkastningskravet](/ai-analyser/2026-11-11-flatexdegiro-vardering-tre-delar/#mk-0sapc0tkpd).* *Godkänt förslag F124.* <!-- form-14 -->

- **Förstahandskällan.** Har ledningen själv sagt något hänvisas till ledningen, inte till en mäklares referat av det. *Belägg: [flatexDEGIRO, Goldman Sachs](/ai-analyser/2026-11-11-flatexdegiro-vardering-tre-delar/#mk-fyl9wzv7oy).* *Godkänt förslag F125.* <!-- form-15 -->

- **Stryk det som inte bär resonemanget.** Bisaker och utvikningar som inte tillför något stryks – men aldrig ett motargument, en risk eller en osäkerhet (*Det som aldrig ändras*, punkt 1 och 2). *Belägg: [flatexDEGIRO](/ai-analyser/2026-11-11-flatexdegiro-vardering-tre-delar/#mk-oe1gmqyft2), [flatexDEGIRO](/ai-analyser/2026-11-11-flatexdegiro-vardering-tre-delar/#mk-q790nvqjef).* *Godkänt förslag F126.* <!-- form-16 -->

## Förstudie och djupdykning

- **Mina frågor besvaras i texten, inte återgivna.** Skriv inte "Louise frågar …" och skriv inte ut vad jag frågat – baka in svaret där det hör hemma i resonemanget och skriv ut det snyggt. *Belägg: [Exempelbolaget, nätverkseffekten och barriären](/djupdykning/2026-11-20-dolby/#mk-7ojjg7yixy).* *Infört direkt ur min kommentar 20 november 2026.* <!-- form-22 -->

- **Bilder på de faktiska produkterna.** Djupdykningen försöker som vana ha med bilder på bolagets faktiska produkter, så att läsaren får en bättre känsla för vad det faktiskt är. *Belägg: [Kingspan, panelerna](/djupdykning/2026-11-26-kingspan/#mk-kbwxkdaili).* *Infört direkt ur min kommentar 27 november 2026.* <!-- form-28 -->

- **Bryggan från resultat till kassaflöde också i snitt över fem år.** Djupdykningen visar, bredvid bryggan från resultat till fritt kassaflöde för det senaste året, samma brygga med varje post i genomsnitt över de senaste fem åren, så att man får en känsla för vad som är ett normaliserat mönster. *Belägg: [SPIE, figur 31](/djupdykning/2026-12-02-spie/#mk-dmezfb46ol).* *Infört direkt ur min kommentar 2 december 2026.* <!-- form-29 -->

## Analysutkast och AI-analyser

- **Berättelse, inte uppräkning.** Inled snabbt med vad bolaget gör, i ett par meningar, och låt texten följa resonemanget: vad som hänt – oftast kronologiskt – och sedan vad det betyder och vad aktien prisar in. *Belägg: [flatexDEGIRO](/ai-analyser/2026-11-11-flatexdegiro-vardering-tre-delar/#mk-ltwupiw23j), [flatexDEGIRO, återigen](/ai-analyser/2026-11-11-flatexdegiro-vardering-tre-delar/#mk-7djowh7hcp).* *Godkänt förslag F127.* <!-- form-17 -->

- **Jämförelsen invävd och tidig.** En jämförelse med bolag en svensk läsare känner – Avanza och Nordnet för en nätmäklare – står tidigt där den ger perspektiv, inte som ett eget avsnitt sist. *Belägg: [flatexDEGIRO, Avanza och Nordnet](/ai-analyser/2026-11-11-flatexdegiro-vardering-tre-delar/#mk-r8cczs0aqe).* *Godkänt förslag F128.* <!-- form-18 -->

- **Det befintliga först, tillväxten sedan.** När värdet går att dela: först vad den befintliga verksamheten är värd utan tillväxt, sedan vad tillväxten är värd per aktie, och sist en gemensam vattenfallsgraf som binder ihop dem mot dagens kurs. *Belägg: [flatexDEGIRO, två avsnitt](/ai-analyser/2026-11-11-flatexdegiro-vardering-tre-delar/#mk-ua646ethr9), [flatexDEGIRO, de befintliga kunderna](/ai-analyser/2026-11-11-flatexdegiro-vardering-tre-delar/#mk-423uczwidf), [flatexDEGIRO, tillväxten per aktie](/ai-analyser/2026-11-11-flatexdegiro-vardering-tre-delar/#mk-1brcx6rnm3).* *Godkänt förslag F129.* <!-- form-19 -->

- **Skrivet som mitt eget, till kompetenta förvaltare.** Analyserna skrivs som om jag skrivit dem själv till mina kollegor och mig själv: utan hänvisningar tillbaka till mig och i presens – analysen gäller här och nu. Inga inledningar som "Tänk dig …"; läsarna är mestadels kompetenta förvaltare. *Belägg: [Exempelbolaget, inledningen](/analysdatabank/baycurrent/#mk-406l449wft), [Exempelbolaget, hänvisningen till mig](/analysdatabank/baycurrent/#mk-77b46v4vqt), [Exempelbolaget, dåtiden](/analysdatabank/baycurrent/#mk-bjed68u2n9).* *Infört direkt ur min kommentar 20 november 2026.* <!-- form-23 -->

- **Avkastningens källor i en graf.** Varje analys har grafen som visar hur mycket av avkastningen som kommer från vinsttillväxten och hur mycket från multipeln och det övriga, med samma tal som i texten. *Belägg: [Exempelbolaget, värderingen och riktkursen](/analysdatabank/baycurrent/#mk-5uh51r8t61).* *Infört direkt ur min kommentar 20 november 2026.* <!-- form-24 -->

## Morgonbrief och månadsbrev

- **Sparringen som bilaga sist i morgonbriefen.** Raderna om kvällens svar från sparringen står inte i den löpande texten utan sist i briefen, efter allt annat, under rubriken `## Bilaga: Sparring` – samma rader och länkar som förut, och raden om Formen sist i bilagan. Det går före promptens placering av avsnittet (Innehåll 4). *Belägg: [morgonbriefen 24 november, Sparring](/dag/2026-11-24/#mk-grsfjfqt5l), [morgonbriefen 25 november, Sparring](/dag/2026-11-25/#mk-yhhmbfsbnu).* *Infört direkt ur min kommentar 25 november 2026.* <!-- form-20 -->

- **En graf när något sticker ut.** När något i briefen sticker ut – som Tysklands inköpschefsindex på den högsta nivån sedan 2022 samtidigt som Frankrikes faller – visas det i en graf i briefen, utan att jag behöver be om det. *Belägg: [morgonbriefen 24 november, diskussionsämnena](/dag/2026-11-24/#mk-u285tdyyon).* *Infört direkt ur min kommentar 24 november 2026.* <!-- form-25 -->

- **Värderingen syns direkt för varje idé.** Varje idé under Dagens idéer har sin värdering – multipeln mot sektorn, samma tal som i Siffrorna – i rubrikraden bredvid börsvärdet, så att den syns innan jag läst vidare. *Belägg: [morgonbriefen 25 november, Dagens idéer](/dag/2026-11-25/#mk-zupk4lkbc7).* *Godkänt förslag F134.* <!-- form-26 -->

- **Avvikelsen från konsensus i tal.** När ett utfall jämförs med vad som väntades står också hur mycket det avviker – i procent för ett belopp, i procentenheter när måttet självt är en procentsats – inte bara båda talen. *Belägg: [morgonbriefen 4 december, Exempelbolaget](/dag/2026-12-04/#mk-htpr6gb0em).* *Infört direkt ur min kommentar 4 december 2026.* <!-- form-30 -->

- **Annat läsvärt som bilaga, med huvudpoängerna.** Avsnittet Annat läsvärt står som bilaga sist i briefen, under rubriken `## Bilaga: Annat läsvärt` före Bilaga: Sparring, i stället för i den löpande texten (Innehåll 4). Varje dokument får upp till tio meningar – i stället för två – så att huvudpoängerna går att förstå, och gärna ett urval av grafer som visar dokumentets poänger där de finns; graferna räknas inte in i de tio meningarna. *Belägg: [morgonbriefen 26 november, Annat läsvärt](/dag/2026-11-26/#mk-7rsk8atlox).* *Infört direkt ur min kommentar 26 november 2026.* <!-- form-27 -->

## Sparringpartnerns svar och rapportläsningen

*Inga egna regler ännu – Gemensamt gäller.*
