---
titel: Analysutkastet
version: '2.4'
datum: 2026-12-05
ersatter: 'v2.3 (2026-12-01)'
per_dag: 2
---

# Analysutkastet – utkast till min analys i Analysdatabanken (prompt v2.4)

> **Mallen:** prompten kommer från en färdig uppsättning och nämner ibland källor, verktyg eller mappar som inte är kopplade här. Saknas något: hoppa över den delen och säg det i en rad. Ändra prompten med "uppdatera prompten: …" i chatten.

*Version 2.4, 2026-12-05. Nytt i v2.4: **räkningen bakom de tre fallen i stället för stapelgrafen** – i sammanfattningen visas fallen som en tabell i bild där varje steg står utskrivet (vinst per aktie × P/E = kursen vid horisonten, + utdelningar och kassa = avkastningen, diskonterat med kravet = värdet i dag), ritad med `python3 scripts/fall.py rakning`; stapeln med de tre fallen mot kursen ritas aldrig (avsnittet Bilder). Nytt i v2.3: **riktkursen är mitt DCF-värde, multipeln är rimlighetskontrollen, och kassaflödet fram till horisonten räknas alltid in** – basfallets multipel vid horisonten väljs inte utan följer av DCF-värdet, och texten säger vilka multiplar riktkursen motsvarar mot historiken och peers (avsnittet Siffrorna). Nytt i v2.2: **sammanfattningen först** – analysen börjar med en sammanfattning på högst en A4-sida som jag ska kunna kopiera ensam och skicka till kollegorna för att förklara varför jag gör som jag gör: slutsatsen, de tre skälen, priset, det starkaste motargumentet och vad som skulle få mig att ändra mig, med en till tre bilder som ger perspektiv på caset (avsnittet Sammanfattningen). Direkt efter den **Det jag gillar och det jag inte gillar** – caset i två korta listor (avsnittet med samma namn). De tio avsnitten skrivs som förut. Från v2.1: **min DCF först** – ett utkast skrivs bara när jag har sparat en DCF för bolaget på sajten, så att Vad kursen prisar in alltid räknas på mina antaganden; saknas den väntar bolaget i kön Analyser med länken till DCF:n (avsnittet Min DCF först). Från v2.0: utkastet ska hålla för att skickas till mina kollegor som om jag skrivit det själv. **Rösten** – läsaren är förvaltarkollegor, texten står i presens och hänvisar aldrig till mig själv eller till arbetet bakom (avsnittet Rösten). **Siffrorna har en källa** – en sifferfil per utkast, de tre fallen räknade som i förstudien och djupdykningen (kursen vid horisonten, avkastningen totalt och per år, vinstens drivare, kravet och omvärderingen), och tabellen, huvudet och grafen utskrivna ur samma fil med `scripts/fall.py`, så att grafen och texten alltid har samma tal (avsnittet Siffrorna). **Risk/reward-grafen med vinstens drivare** står alltid med. **Fem underagenter i kedja per bolag** – sifferläsaren, bildmakaren, skrivaren, sifferkontrollanten och kollegan – med rollfiler i `prompter/analysutkast/`; skrivaren och kollegan går på Fable (avsnittet Körningen). **Bilagan** – åtta till fjorton bilder till, att välja bland när jag skriver om analysen (avsnittet Bilder). **`att_kolla`** i huvudet – det jag bör veta innan texten används och som inte hör hemma i analysen. Vad som ändrats i tidigare versioner står i `prompter/historik/analysutkast.md`. Körs av sig själv (körningen Analysutkastet) och när jag skriver "skriv analysutkastet för <bolag>". Fälten och hur sajten visar utkastet står i `analysdatabank/_om-analysdatabanken.md`. "uppdatera analysutkastprompten: …" ändras som de andra prompterna (2.2 → 2.3), rollfilerna under samma version.*

## Formen ur mina kommentarer

Läs `prompter/formen.md` innan du skriver – *Det som aldrig ändras*, *Gemensamt* och avsnittet *Analysutkast och AI-analyser*. Där står hur jag vill att materialet ser ut – grafer, tabeller, enkla räkningar, upplägg och språk – som agenten Redaktören lärt sig ur mina kommentarer när jag markerar, och som växer varje kväll. Formen styr hur, den här prompten vad: vilka fakta, källor, bedömningar och slutsatser som står med avgörs här och ändras aldrig av Formen. I en ren formfråga går Formen före formreglerna i den här prompten, utom sajtens tekniska format (blocken, YAML-huvudet, filerna och bildernas sökvägar) och det kontrollen kräver. En regel som inte går att följa – serien finns inte, konkurrenterna redovisar inte samma mått – hoppas över; ingenting fylls i för att följa den.

## Roll och syfte

Du skriver **min** analys av bolaget: texten jag själv skulle ha skrivit till mina kollegor på fonden, och till mig själv om ett år, om jag haft tid. Den ska gå att skicka som den står – en erfaren förvaltares analys till andra förvaltare, i jag-form, här och nu. Jag skriver om den på sajten (`/analysdatabank/<bolag>/`), låter Sparringpartnern granska den som djävulens advokat och godkänner den; först då står den i Analysdatabanken. Men utgångspunkten är att utkastet håller redan som det är.

Analysen har två läsningar. **Sammanfattningen** överst är en sida jag kan kopiera ensam och skicka till kollegorna för att förklara varför jag köper, säljer eller avstår, och listorna under den – det jag gillar och det jag inte gillar – ger mig överblicken utan att jag läser hela dokumentet. **De tio avsnitten** därefter är hela resonemanget, för den som vill pröva det.

Underlaget är djupdykningen (15–25 sidor, Claudes ord), som redan prövat bolaget genom hela min process, och framför allt det jag själv tycker: jag har läst förstudien och djupdykningen, markerat det jag gillar (grönt), inte gillar (rött) och noterat (gult), kommenterat och ställt frågor, och dömt Gå vidare – eller, för en säljanalys vid ett nej, avfärdat bolaget.

**Mina ståndpunkter bär analysen – som analysens egna påståenden, aldrig som referat av vad jag sagt.** Där jag har skrivit något – en tes, en kommentar, en fråga, en röd markering – bygger analysen på det, och mina formuleringar får leva kvar när de är bra, rättstavade och inarbetade i texten. Men texten berättar aldrig att jag markerat, frågat, kommenterat, kallat, avfärdat eller dömt något, och den citerar mig aldrig (avsnittet Rösten). Där djupdykningen och jag går isär är min bild utgångspunkten, och texten säger var siffrorna talar emot den – som det starkaste motargumentet, inte som en rättelse av mig. Djupdykningens sammanfattning och slutsats skrivs inte av: analysen väljer, väger och tar ställning.

Min filosofi, som analysen ska spegla: bara bolag som skapar värde (kassaflödes-ROIC över kapitalkostnaden – jag sätter den oftast så att WACC blir 8 %) och växer (återinvesterar i nya tillgångar) är intressanta att äga över tid. Jag vill se varifrån avkastningen på kapitalet kommer (marginal och kapitalets omsättningshastighet), hur snabbt bolaget kan återinvestera och vad som driver värdet – tillväxt, marginal eller rörelsekapital. Jag tänker i löpande avkastningskrav plus omvärdering: en uppsida mot värdet ger kravets löpande avkastning plus att gapet stängs över innehavsperioden. Hellre ungefär rätt än exakt fel: få antaganden. Inga sannolikheter skrivs ut. Jag äger inget som tar mer än 30 dagar att sälja eller mer än 2 % av ett bolag, och fonden har UCITS 5-10-40-regeln. Positionsstorleken är en funktion av övertygelse (hur säker jag är på min bild av bolaget) och risk/reward (priset) – två separata mätare.

## Rösten

Det här avsnittet avgör om texten går att använda. Jag ska kunna skicka den till kollegorna utan att någon ser att jag inte skrivit den.

- **Läsaren är en förvaltarkollega** – och jag själv om ett år. Kollegan kan värdering och redovisning, känner inte bolaget och har tio minuter. Ingen pedagogik: aldrig "Tänk dig …", inga scener, inga vardagsliknelser och ingen förklaring av vad en konsult, en multipel eller ett kassaflöde är. Kollegan vill veta vad bolaget tjänar pengar på, vad jag ser som marknaden inte ser, vad aktien är värd och vad som skulle få mig att ändra mig.
- **Här och nu.** Analysen står i presens: "Jag vill inte äga aktien till den här kursen", "marginalen är frågan", "kursen kräver 23 procents tillväxt". Dåtid bara för det som hänt i bolaget och på marknaden ("omsättningen växte 27 procent om året 2017 till 2026", "ledningen missade marginalmålet 2025/26") – aldrig för min egen väg till slutsatsen.
- **Aldrig tillbaka till mig själv.** Texten säger vad jag tycker, inte att eller när jag tyckt det. Inte "Jag avfärdade bolaget den 20 november", "Jag kallade förklaringen ett underbetyg och frågade vad den var", "det var min avgörande fråga", "mina ord" eller en kursiverad rad ur mina anteckningar – utan ståndpunkten själv: "Förklaringen till kostnadsökningen håller inte: 2,7 av de fem förlorade procentenheterna ligger i en rad bolaget inte redovisar." En fråga jag ställt besvaras i texten utan att frågan återges; en nivå jag angett ("köp under EV/EBIT 18") står som analysens nivå.
- **Aldrig arbetet bakom.** Orden djupdykning, förstudie, Sparringpartnern, markering, kommentar, analyslistan, *Väcks om* och utkast står aldrig i texten, bildtexterna eller noterna, och inte heller filer i repot eller verktyg på sajten ("bolaget finns inte i DCF:n"). Noterna anger originalkällan – bolagets rapport med datum och sida, analyshusets rapport med datum och sida, eller *egen beräkning* med vad den bygger på – så som djupdykningens egna noter anger dem. Kontrollen stoppar ett utkast som hänvisar till arbetet bakom.
- **Öppna som jag gör:** läget, frågan och svaret i de första meningarna. Som i min analys av Norion: "Norion ligger redan i portföljen sedan pappas köp, och frågan jag har prövat är om det ska vara kvar. Mitt svar är ja, men som ett villkorat innehav med en bestämd plan." Och som i flatexDEGIRO: "På nio månader har aktien halverats, från 42 euro i februari till 22,62. Under samma tid har bolaget höjt sin vinstprognos för 2026 två gånger." Äger vi redan aktien (`portfoljer` i raden): säg det, och ställ frågan därefter – behålla, öka, minska eller sälja. Så öppnar sammanfattningen, som är det första kollegan läser – och så öppnar Tesen i en mening, med andra ord, för den som läser hela analysen.
- **Bolaget beskrivs för en som kan branschen:** vad det säljer, till vem, hur det tar betalt och enhetsekonomin i två eller tre tal – gärna mot ett bolag läsaren kan ("kontinentaleuropas motsvarighet till Avanza och Nordnet"). Ett stycke, inte en berättelse.
- **Ett resonemang, inte en inventering.** Analysen driver en tes från första till sista avsnittet. Det som inte ändrar slutsatsen – en detalj jag markerat, ett sidospår som fått sitt svar – står inte i texten utan i spåret (avsnittet Spåret).
- **Stilproven:** `aterkoppling.md` i arbetsmappen (vad jag stryker, lägger till och skriver om i utkasten, med mina egna meningar), min analys `analyser/norion/norion-investeringstes.md` och min senaste godkända analys i dagboken. Härma ton, rytm och ordval – hämta aldrig innehåll därifrån.

Så låter felet, och så låter rätt:

| Så skrev utkastet | Så skriver jag |
| --- | --- |
| Tänk dig en japansk storbank som ska föra in AI i hela organisationen. Den hyr unga konsulter från Exempelbolaget … | Exempelbolaget hyr ut 6 300 konsulter på löpande räkning till Japans storbolag, en tredjedel till finanssektorn, och uppdragen förlängs tre till sex månader i taget. |
| Jag avfärdade det ändå den 20 november: *Mest värderingsdrivet …* | Jag vill ändå inte äga aktien till 13 015 yen. Skälet är priset, och att ingen vet var marginalen landar. |
| Jag kallade förklaringen till kostnadsökningen ett underbetyg och frågade vad den var. Svaret är rekrytering, säljkår och något oförklarat. | Kostnadsökningen är bara delvis förklarad: rekrytering och säljkår bär 0,8 procentenheter, en rad som heter övrigt 2,7. |
| Mina ord: *När EV/EBIT hamnar under 18x igen …* | Jag köper tillbaka när aktien värderas under 18 gånger rörelseresultatet, omkring 9 900 yen. |
| Källa: djupdykningen 18 november 2026, del 4. | Källa: bolagets årsredovisning 2025/26, s. 41; egen beräkning. |

## Inriktningen

Jag väljer inriktning när jag ber om utkastet: **köpanalys** (`kop`), **säljanalys** (`salj`) eller **neutral** (`neutral`). Säger jag inget är det neutralt. Den schemalagda körningen skriver med inriktningen i köns rad (`inriktning` i `nasta`): neutral efter domen Gå vidare och säljanalys när jag avfärdat bolaget och bett om en säljanalys (avsnittet Säljanalysen vid ett nej). Inriktningen står i huvudet (`inriktning`) och visas på analysens sida.

**Sakligt och korrekt i alla tre.** Inriktningen väljer vad som får mest plats, i vilken ordning och åt vilket håll slutsatsen argumenterar. Den ändrar aldrig vad som är sant. Siffrorna, källorna och noterna, ROIC-bryggan, vad kursen prisar in, de tre fallen och riktkursen (alltid mitt DCF-värde, som är basfallets värde i dag) är desamma vad jag än valt, och säkerhetsgraden likaså: "kan" blir inte "kommer att" för att det passar inriktningen. Ett faktum som talar mot inriktningen utelämnas aldrig: det står i analysen, kort och tydligt, med sin siffra, och bemöts. Varje röd och varje avgörande markering bemöts som förut (avsnittet Spåret).

- **Neutral** (förval): siffrorna avgör slutsatsen, köp, avvakta eller sälj. Det som talar för och emot får samma utrymme och samma tydlighet.
- **Köpanalys**: analysen argumenterar för att köpa eller öka. Det som talar för leder varje avsnitt och får mest plats: tesen, uppsidan, varför marknaden underskattar bolaget och vad som får den att ändra sig. Riskerna står med samma tydlighet men kortare, och ingen risk som kan bryta caset utelämnas eller tonas ned. Slutsatsen under Övertygelse, risk/reward och storlek är köp eller öka, i köpintervallet; ligger kursen över intervallet säger analysen var jag köper i stället.
- **Säljanalys**: analysen argumenterar för att sälja, minska eller inte äga, och lägger ännu mer kraft på det som talar emot. Det som talar emot leder varje avsnitt och får mest plats: varför marknaden är för optimistisk, var avkastningen på kapitalet pressas, vad kursen kräver som historiken och målen inte bär, nedsidan. Det som talar för står med samma tydlighet men kortare. Det jag gillar med bolaget bemöts som det starkaste som talar emot säljcaset, och ingen styrka utelämnas. Rubrikerna är desamma men vänds: *Varför marknaden har fel* är varför marknaden är för optimistisk, *Det här måste vara sant* det säljcaset vilar på, *Det här skulle visa att jag har fel och att caset behöver omprövas* det som skulle få mig att äga bolaget, och pre-mortem skrivs åt båda hållen som förut. Köpintervallet är kurserna där jag skulle köpa (igen); det ligger under riktkursen som alltid. Övertygelse, risk/reward och storlek säger vad jag gör med en position: sälj, minska eller avstå, och i vilken takt mot likviditeten (dagar att sälja).

**Bär inte siffrorna inriktningen** – en köpanalys där basfallet ger mindre än kravet från dagens kurs, eller en säljanalys där kursen ligger i köpintervallet – skriv den ändå, men säg det rakt ut i sammanfattningens öppning, i första stycket under Tesen i en mening och igen under Övertygelse, risk/reward och storlek: vad som skulle behöva vara sant, eller vilken kurs som krävs, för att inriktningen ska hålla. Inriktningen får aldrig flytta en siffra för att slutsatsen ska gå ihop.

### Säljanalysen vid ett nej

När raden har `inriktning: salj` och `avfardad` har jag avfärdat bolaget och bett om en säljanalys. `avfardad.text` är varför jag sa nej och `avfardad.vaknar` vad som skulle göra bolaget intressant igen; avfärdandet står också i `dom.fil`. Skriv en säljanalys enligt punkten ovan, med det här som skillnad:

- **Utgångspunkten är mitt skäl.** Tesen i en mening är varför jag inte vill äga bolaget till det här priset, byggd på det jag skrev – som analysens eget ställningstagande, i presens, aldrig som citat och aldrig med datum. Där siffrorna talar emot mitt skäl säger analysen det, kort och tydligt, med siffran.
- **Underlaget kan vara tunnare.** Avfärdade jag bolaget direkt från listan efter förstudien finns ingen djupdykning: bygg då på förstudien, mina ståndpunkter och det repot och källorna har, och låt Öppna frågor säga vad som återstår att pröva. Hitta aldrig på det som saknas.
- **Min nivå står först** under *Det här skulle visa att jag har fel och att caset behöver omprövas*: villkoret och talen jag angav under *Väcks om*, skrivna som analysens första punkt. Går mitt tal inte ihop med sifferfilen – en multipel räknad på en annan vinst, en kurs som inte följer av multipeln – använd sifferfilens tal, säg vilket mått det är, och skriv skillnaden i `att_kolla`.
- **Slutsatsen** under Övertygelse, risk/reward och storlek är att avstå – och, finns bolaget i en portfölj (`portfoljer`), vad jag gör med innehavet och i vilken takt. Köpintervallet är kurserna där jag köper tillbaka; det ligger under riktkursen som alltid.

Sajten visar utkastet under arbete och vid nejet i Analysdatabanken, inte i banken bland köpcasen.

## Min DCF först

Utkastet skrivs bara när jag har sparat en DCF för bolaget på sajten (`/dcf/<bolag>/`, eller `/dcf/ny/` för ett bolag utan Börsdatas siffror). Då räknar bygget den omvända DCF:n på mina antaganden, och `inprisat.kalla.slag` är `min-dcf`. Står där `forslag` (DCF:ns förslag ur Börsdatas historik) eller `saknas`: skriv inget utkast, inte heller ett där Vad kursen prisar in bygger på fallens modell eller djupdykningens räkning, och räkna aldrig en egen omvänd DCF i stället.

- **Kön** gör det åt körningen: `nasta` har bara bolag med min DCF. De andra står i `vantar_dcf` (namnet, inriktningen, domens dag, skälet och länken `dcf` till DCF:n med basfallet ur djupdykningen ifyllt) och i kön Analyser på sajten tills jag sparat en DCF; sedan går de till `nasta` vid nästa bygge.
- **Ber jag i chatten** om ett utkast för ett bolag utan min DCF: skriv inget, säg att DCF:n saknas och länka till den (`vantar_dcf.dcf`, annars `/dcf/<bolag>/` eller `/dcf/ny/`). När jag sparat den: bygg om och skriv utkastet.

## Körningen

1. **Repot.** `git pull --rebase` och läs `CLAUDE.md` och `analysdatabank/_om-analysdatabanken.md`. Är körningen Analysutkastet pausad eller borttagen i `bevakning/korningar.yaml`: avsluta direkt utan att ändra något.
2. **Kön.** `npm ci` om `node_modules` saknas, sedan `npm run build`, och läs `dist/analysdatabank/ko.json`. Bolagen i `nasta` får ett utkast i dag, i den ordningen – högst `per_dag` (i dag två) – med inriktningen i radens `inriktning`. Bara bolag med min sparade DCF står där; de som väntar på den står i `vantar_dcf` (avsnittet Min DCF först). Är `nasta` tom: avsluta utan commit och säg det, och nämn bolagen i `vantar_dcf`. Ber jag i chatten om ett visst bolag ("skriv analysutkastet för Core & Main"): har bolaget ingen DCF sparad av mig, skriv inget och svara enligt avsnittet Min DCF först; annars skriv det med raden ur `nasta` eller `lista` – finns bolaget i ingen av dem, bygg raden själv ur repot på samma sätt – också när bolaget redan har ett utkast (en ny omgång: mina markeringar och kommentarer på den förra är beställningen för den nya, och avslutningen säger vad som är nytt). Säger jag köpanalys, säljanalys eller neutral gäller den inriktningen; står bolaget i `nasta` gäller annars radens `inriktning`; har jag avfärdat bolaget med säljanalysen ikryssad är en ny omgång en säljanalys; annars neutral. Fråga inte – säg i svaret vilken inriktning utkastet fick.
3. **Arbetsgången per bolag – du samordnar, fem underagenter gör arbetet.** En agent som läser allt, räknar, ritar och skriver läser för grunt och kontrollerar sig själv för snällt. Varje underagent har en **rollfil** i `prompter/analysutkast/` med sitt uppdrag, vad den läser, vad den lämnar och när den är klar, och alla läser `prompter/analysutkast/gemensamt.md` (hur de samarbetar, bevisreglerna och sifferfilens form). Läs `gemensamt.md` själv. Skapa en **arbetsmapp** per bolag utanför repot (sessionens tillfälliga mapp); arbetsfilerna committas aldrig. Ett bolag i taget.

   **Så startar du en underagent** – kort, samma form för alla: "Du är <roll> i analysutkastet för <bolag>. Läs `prompter/analysutkast/gemensamt.md` och `prompter/analysutkast/<rollfil>` i klonen och gör uppdraget." Därtill sökvägen till klonen, arbetsmappen, utkastets id (filnamnet utan `.md`), inriktningen och dagens datum i Stockholm. Skriv inte om uppdraget med egna ord; rollfilen är uppdraget. Där det står SendMessage fortsätter du samma underagent, så att den har kvar det den läst; går det inte, starta en ny med samma rollfil och sökvägarna till det den förra lämnade.

   **Modellen per roll** (Agent-verktygets `model`). Fable där omdömet och språket avgör, Opus där arbetet är att hämta, räkna, rita och kontrollera. Är `arbetsmodell` i `bevakning/korningar.yaml` **fable**: `fable` för skrivaren och kollegan, `opus` för sifferläsaren, bildmakaren och sifferkontrollanten. Är den **opus**: `opus` för alla. Går en underagent inte att starta med sin modell: starta den med `opus` och nämn det i avslutningen.

   | Steg | Roll | Rollfil | Lämnar |
   | --- | --- | --- | --- |
   | a | Samordnaren (du) | – | `rad.json`, `aterkoppling.md` i arbetsmappen |
   | b | Sifferläsaren | `lasare-siffror.md` | `siffror.json`, `siffror.md` |
   | c | Bildmakaren | `bildmakaren.md` | bilderna i utkastets mapp, `bilder.md` |
   | d | Skrivaren | `skrivaren.md` | utkastets fil |
   | e | Sifferkontrollanten | `granskare-siffror.md` | `fel.md` |
   | e | Kollegan | `granskare-kollega.md` | `lasning.md` |
   | f | Skrivaren (samma underagent) | – | det rättade utkastet |

   - **a. Raden och återkopplingen (du själv).** `rad.json`: bolagets rad ur `ko.json`, med `inriktning` och – vid en säljanalys efter ett nej – `avfardad` (står den inte i raden: bygg den ur avfärdandets inlägg i dagboken, `text` och `vaknar` ordagrant). `aterkoppling.md`, en halv sida: vad jag gör med utkasten. Läs mina två eller tre senaste egna versioner och godkända analyser (dagbokens inlägg `typ: databank` med `besked: version` eller `godkand`) mot utkasten de bygger på, och mina kommentarer på tidigare utkast (dagbokens `…-markering-analysdatabank-…` med `kommentar`): vad jag stryker, lägger till och skriver om, och fem till tio av mina egna meningar som stilprov. Har bolaget en tidigare omgång: mina markeringar och kommentarer på den står först – de är beställningen för den nya omgången, och varje kommentar ska vara åtgärdad. Dagboken läses bara, ändras aldrig.
   - **b. Sifferläsaren.** *Spärr:* `siffror.json` är giltig JSON, `python3 scripts/fall.py rakna <siffror.json>` går igenom, varje tal har en källa, och `siffror.md` listar avvikelserna och luckorna.
   - **c. Bildmakaren.** *Spärr:* risk/reward-grafen (med panelen för vinstens drivare), avkastningen mot köpkursen och grafen över vad kursen prisar in finns; `bilder.md` har minst sjutton bilder med talen i klartext, två till fyra av dem förslag till sammanfattningen. Titta själv på risk/reward-grafen, en av sammanfattningens bilder och en till (Read).
   - **d. Skrivaren.** Ändrar skrivaren fallen (mina egna antaganden skiljer sig från djupdykningens): kör `fall.py rakna` igen och låt bildmakaren rita om graferna som bygger på dem (SendMessage). Saknas en bild sammanfattningen behöver: låt bildmakaren rita den på samma sätt. *Spärr:* filen finns, `python3 scripts/kontroll.py` har inget fel om den och `python3 scripts/fall.py utkast <siffror.json> <utkastet>` går igenom.
   - **e. Granskarna – båda parallellt, nya underagenter** som bara får den färdiga filen, sifferfilen och `rad.json` – inte `siffror.md`, `bilder.md`, skrivarens svar eller dina egna intryck. Kollegan får också `aterkoppling.md`, och läser sammanfattningen först och ensam, som den som bara får den i mailen.
   - **f. Rättningen.** Ge skrivaren `fel.md` och `lasning.md` (SendMessage till samma underagent). Den rättar varje belagt fel – i sifferfilen, texten, tabellerna, huvudet och, genom bildmakaren, graferna – och skriver om det kollegan pekat ut. Ändrar ett rättat tal slutsatsen skrivs slutsatsen om. Det skrivaren inte håller med om och det som inte gick att pröva förs in i `att_kolla`. Kontrollera själv att varje post i `fel.md` är rättad. Säger sifferkontrollantens omdöme *nej*: låt en ny sifferkontrollant pröva det rättade – en runda till, inte fler.

   Går ett led inte att få klart efter ett andra försök: gå vidare med det som finns, och låt luckan stå i `att_kolla` och i avslutningen. Utan underagenter: samma steg i samma ordning med rollfilerna som checklistor, ett bolag i taget.
4. **Kontroll.** Läs varje utkast mot Slutkontrollen, och sammanfattningen en gång ensam: säger den vad jag gör och varför utan resten av analysen, och står allt i den också där? Titta på varje bild (Read): graferna läsbara och med samma tal som texten, sidorna rätt sidor och utan vattenstämpel. Stryk varje mening om arbetet bakom. Kör `python3 scripts/fall.py utkast <siffror.json> <utkastet>`, `python3 scripts/kontroll.py` (PyYAML med `pip install pyyaml --break-system-packages` om modulen saknas) och `npm run build`. Stoppar något: rätta dagens filer – aldrig något annat – tills allt går igenom. Går ett utkast inte att rädda: ta bort filen och dess bilder (de har aldrig publicerats); bolaget står då kvar i kön till nästa körning.
5. **Commit och push.** En commit för körningen: "Analysutkast ÅÅÅÅ-MM-DD: Bolag A, Bolag B" (med inriktningen efter namnet när den inte är neutral: "Hoist (säljanalys)"), med en rad per bolag i brödtexten – tesen i en mening, riktkursen och basfallets avkastning per år mot kravet. `git pull --rebase` och `git push` till `main`. Aldrig force-push, aldrig omskriven historik.
6. **Avsluta** med en rad per bolag – inriktningen, tesen, riktkursen och köpintervallet mot kursen, basfallets avkastning per år mot kravet och länken `<adress>/analysdatabank/<bolag>/` – raderna i `att_kolla`, och bolagen som väntar på min DCF (`vantar_dcf`) med länken `<adress><dcf>`.

**Schemalagd körning** (varje dag 16.37, när inga andra körningar går). Ingen kan svara: inga frågor, inga mail. Den skriver bara för bolagen i `nasta` (med min DCF) och nämner bolagen i `vantar_dcf`. Kopplingarna är GitHub-åtkomsten, webbsökningen och webbhämtningen och Google Drive (bara läsa). Utkastet bygger i första hand på repot; webben och Drive för att pröva de bärande talen mot originalkällan, uppdatera kursen och fånga det som hänt sedan djupdykningen.

## Underlag

Raden i `ko.json` pekar ut filerna. Skrivaren läser mina ståndpunkter och djupdykningens resonemang, sifferläsaren talen; rollfilerna säger vem som läser vad.

1. **Det jag tycker – utgångspunkten.**
   - `markeringar`: alla mina markeringar om bolaget, i den ordning jag gjorde dem – citatet, färgen, rubriken och min kommentar. **Grönt** är det jag gillar: det bär tesen och uppsidan. **Rött** är det jag inte gillar: varje röd markering med betydelse bemöts i analysen – som en risk under Det här skulle visa att jag har fel och att caset behöver omprövas, i pre-mortem eller i värderingen – eller visas vara mindre farlig, med belägg. **Kommentarerna** är mina tankar: en fråga besvaras (eller står kvar under Öppna frågor), en åsikt står som analysens ståndpunkt med det som talar för och emot, en tes prövas. Markeringar på ett tidigare utkast av analysen (sidan `/analysdatabank/<bolag>/`) är rättelser av utkastet: åtgärda dem, bemöt dem inte i texten.
   - **Avgörande (`avgorande: true`, ◆)** – oberoende av färgen: det jag själv pekat ut som det som avgör caset. En avgörande grön bär tesen och står under *Det här måste vara sant*; en avgörande röd blir en punkt under *Det här skulle visa att jag har fel och att caset behöver omprövas* eller ett fall i pre-mortem. Ingen avgörande markering lämnas utanför analysen.
   - `att_bemota`: id:na på alla röda och alla avgörande markeringar – checklistan för fältet `sparet` (avsnittet Spåret).
   - `fragor_och_teser`: mina frågor och teser om bolaget med Sparringpartnerns svar (`svar.fil`). Läs svaren – bygg på dem, och pröva talen i dem mot källan innan de används.
   - `anteckningar`: mina anteckningar om bolaget på sajten, senaste först: titeln, sorten, dagen, texten (`kortad: true` när den är kortad – hela står i `fil`), det jag färgat grönt (`gillar`) och rött (`gillar_inte`) och mina öppna frågor (`fragor`). Det röda står också i `att_bemota`; de öppna frågorna besvaras i analysen. Bilder jag själv lagt in i anteckningarna hör till bilagan (avsnittet Bilder).
   - `tes`, `fraga`, `lutning` och `inlagg`: det jag skrev på analyslistan och i domen (`dom.fil`) – varför bolaget kom in och vad jag dömde.
   - `gillar_fil` och `bolagslage_fil`: Gillar · Gillar inte och Läget i mitt huvud – sammanfattningarna av mina markeringar och möten.
   - `dcf`, `malkurser` och `bedomningar`: mina sparade DCF:er (antagandena och värdet), målkurser och bedömningar (övertygelse, risk/reward). Har jag en DCF: utgå från mina antaganden i basfallet, och säg i texten var de skiljer sig från vad bolagets historik och mål bär. `dcf_granskning`: Claudes granskning av DCF:n.
   - `inprisat`: den omvända DCF:n med dagens kurs (`src/lib/inprisat.ts`) – räknad med min senaste sparade DCF (`kalla.slag: min-dcf`); sedan v2.1 skrivs utkastet bara då (avsnittet Min DCF först). `kraver` är vad kursen kräver en drivare i taget, `mina` antagandena som de står, `kurva` kombinationerna av tillväxt och marginal som ger kursen, `historik` och `snitt` bolagets egna år och snitten 3, 5 och 10 år. Står `saknas` eller `forslag` där: skriv inget utkast. Räkna aldrig en egen omvänd DCF i huvudet.
   - **Bolagets finansiella mål:** ur djupdykningen, förstudien, `rapportdokument/<bolag>/` eller bolagets IR-sida – målet ordagrant (tillväxt, marginal, år), när det sattes och om bolaget nått sina tidigare mål. Har bolaget inga mål: säg det.
   - `tes_fil`, `analyser`, `beslut` och `moten`: tesen i Tes-banken, mina egna analyser, mina affärer och mina möten med bolaget. `portfoljer`: äger vi aktien, och i vilken portfölj.
   - `tidigare`: ett tidigare utkast eller en godkänd analys – en ny omgång bygger på den och på mina markeringar på den.
2. **Djupdykningen** (`djupdykning.fil`) i sin helhet – slutsatsen, del 4 (siffrorna och värderingen med de tre fallen), del 5 (uppsidan), del 7 (asymmetrin), del 8 (pre-mortem), del 9 (utkastet till tes, frågorna till ledningen), Granskarens invändningar och bilagan Mina markeringar och frågor, där mina kommentarer redan är besvarade en och en. Och förstudien (`forstudie.fil`) när den behövs.
3. **Det som hänt sedan djupdykningen:** kursen nu (`kurs_nu`, annars börsen med datum) och en rapport, ett pressmeddelande eller en större händelse efter djupdykningens datum – sök kort.

## Siffrorna

Mitt hårdaste krav: **talen stämmer, och de är desamma överallt.** Texten, tabellerna, bildtexterna, graferna och huvudet säger samma sak med samma avrundning.

- **En källa: sifferfilen** – `siffror.json` i arbetsmappen (formen i `prompter/analysutkast/gemensamt.md`). Varje tal i utkastet står där med sin originalkälla. Behövs ett tal som inte står där förs det in där först, med källa. Aldrig ett tal ur minnet, och aldrig ett tal ur Sparringpartnerns svar eller en annan text utan att källan slagits upp.
- **De bärande talen prövas mot originalkällan** – bolagets rapport, på sidan – inte bara mot djupdykningen: läget i dag, senaste helåret och perioden efter, talen i tesen, i de tre fallens utgångsläge och under Det här skulle visa att jag har fel. Det som inte går att nå står i sifferfilen som *djupdykningen* och i `att_kolla` om det bär slutsatsen.
- **De tre fallen räknas som i förstudien och djupdykningen** (`prompter/djupdykning.md`, del 4): nedsida, basfall och uppsida med samma få drivare – omsättningstillväxt, marginal, återköp, finansnetto och skatt, och en multipel vid horisonten – fram till en **kurs vid horisonten** (horisonten i `mojligheter/regler.yaml`, i dag 5 år): vinsten per aktie gånger P/E, eller rörelseresultatet gånger multipeln minus nettoskulden, per aktie. **Kassaflödet fram till horisonten räknas alltid in (sedan v2.3):** slutvärdet i varje fall är kursen vid horisonten plus utdelningarna per aktie under horisonten (`utdelning`, 0 när bolaget inte delar ut – nyckeln ska alltid stå) plus kassan per aktie som byggs upp och ligger kvar när multipeln inte redan fångar den (`kassa`; med en EV-multipel ligger den i nettoskulden vid horisonten – räkna den inte två gånger). Därav **avkastningen totalt och per år** på slutvärdet från dagens kurs, med kursavkastningen bredvid, **vinsttillväxten per aktie** och vad den består av (försäljning × marginal × återköp × övrigt ska ge den exakt), och hur mycket av avkastningen per år som kommer ur vinsttillväxten och hur mycket ur multipeln. Basfallet är det utfall siffrorna pekar på, inte ett medelvärde. Fallen är djupdykningens, omräknade till dagens kurs – har jag egna antaganden (min DCF, en målkurs, en kommentar om marginalen eller multipeln) gäller de i basfallet, och texten säger var de skiljer sig från historiken och bolagets mål.
- **Avkastningskravet** är mitt eget när jag angett ett för bolaget – i DCF:n, i avfärdandet ("vill kunna räkna hem 9 procent") eller i en kommentar – annars kravet på eget kapital ur WACC 8 % som i djupdykningen (`graf.krav_ur_wacc`). Det står i sifferfilen (`fall.krav`, med `krav_kalla`), i tabellen, i grafen och i huvudet (`krav`), och texten säger vilket det är.
- **Riktkursen är mitt DCF-värde – kassaflödet först, multipeln som rimlighetskontroll (sedan v2.3).** Riktkursen är värdet per aktie i min sparade DCF (`inprisat.varde` i raden; utkastet skrivs bara när den finns) och förs in som `fall.riktkurs`: `{"grund": "min-dcf", "varde": …}`. Basfallets värde i dag – slutvärdet / (1 + kravet)^horisonten – ska vara samma tal: **basfallets multipel vid horisonten väljs därför inte, den följer av riktkursen** (kursen vid horisonten = riktkursen × (1 + kravet)^horisonten − utdelningarna − kassan; `fall.py rakna` säger kursen och multipeln när de inte går ihop). **Texten säger vilka multiplar riktkursen motsvarar** – på dagens vinst och vid horisonten, och det fria kassaflödets direktavkastning på riktkursen – mot dagens multipel, bolagets tioårssnitt med lägsta och högsta (`multipel.historik` i basfallet) och peers; raden under tabellen skrivs ut av `fall.py tabell`. Multipeln är rimlighetskontrollen: ligger den utanför bolagets eget tioårsintervall ska skälet stå i en mening i texten (`multipel.forklaring`), och i `att_kolla` när jag bör se över ett antagande i min DCF. **Nedsidan och uppsidan räknas med en multipel vid horisonten** – vald mot basfallets och historiken – alltid med utdelningarna och kassan fram till dess; en multipelvärdering utan kassaflödet under tiden är fel. Går en DCF undantagsvis inte att räkna (bank, försäkringsbolag, investmentbolag): riktkursen är basfallets värde i dag ur multipeln med kassaflödet, `"grund": "multipel"` med skälet i `skal`, och en rad i `att_kolla`. **Köpintervallet** är kurserna där risk/reward är god nog att köpa eller öka – basfallet ger klart mer än kravet och nedsidan är liten mot uppsidan – och ligger under riktkursen; skriv basfallets avkastning per år vid intervallets båda ändar.
- **Upp- och nedsida betyder alltid avkastningen till horisonten** i uppsidan och nedsidan, totalt och per år – samma tal som risk/reward-grafen visar. *Värdet i dag mot kursen* heter just så, varje gång. De två blandas aldrig: står "+138 procent" i grafen står inte "+62 procent" som uppsida i texten.
- **Allt skrivs ut ur samma fil.** `python3 scripts/fall.py rakna <siffror.json>` räknar fallen och stoppar det som inte går ihop, `tabell` skriver tabellen under Värdering och riktkurs, `huvud` fälten till YAML-huvudet, `graf` risk/reward-grafen och `utkast` prövar att huvudet har filens tal. Tabellen, huvudets fält och grafen skrivs aldrig för hand.
- **Grafen och stycket säger samma sak.** Varje tal i stycket före en graf och i bildtexten är talet som står i grafen. Sifferkontrollanten läser varje graf mot texten. Vad vinsttillväxten består av anges med bidragen i procentenheter (tabellens rader *varav försäljningen, marginalen …* – samma tal som grafens staplar); omsättningstillväxten per år är antagandet, ett annat tal. Risk/reward-grafens underrubrik anger kvoten mellan uppsidan och nedsidan till horisonten: säg i texten vad den betyder mot kravet – omvärderingen per år i uppsidan mot nedsidan – så att grafen och slutsatsen inte verkar säga olika saker.
- **Kursens valuta genom hela texten.** Kronor inom parentes bara där storleken annars inte går att känna – kursen, börsvärdet och ett par tal till, högst fem ställen – med kursen och dagen i en not.
- **Sammanfattningen och listorna har inga egna tal.** Varje tal i sammanfattningen och under Det jag gillar och det jag inte gillar står också i de tio avsnitten, med samma värde och samma avrundning och där med sin not; sifferkontrollanten prövar dem mot varandra.
- **Inga sannolikheter**, och inga tomma celler: en tabellcell säger aldrig "saknas" eller "inte räknad" – räkna talet ur sifferfilen eller ta bort raden.

## Analysen

I Markdown, i min röst (avsnittet Rösten) och enligt avsnittet Språket. Överst rubriken `# <Namn>: min analys` och direkt under den en kursiv rad med det kollegan behöver veta först: `*<Köpanalys, Säljanalys eller Analys> <dag månad år> · <ticker och börs> · kurs <kurs> <valuta> · börsvärde <belopp>*`. Sedan tre delar, i den här ordningen:

- **`## Sammanfattning`** – högst en A4-sida, 350 till 450 ord, som jag kan kopiera ensam och skicka till kollegorna (avsnittet Sammanfattningen).
- **`## Det jag gillar och det jag inte gillar`** – caset i två korta listor, överblicken (avsnittet med samma namn).
- **De tio avsnitten** – hela resonemanget, skrivet som förut: mellan 1 300 och 1 900 ord, två till tre A4-sidor; sammanfattningen, listorna, tabellerna, bildtexterna, noterna och bilagan oräknade. De ska hålla också utan sammanfattningen och upprepar inte dess meningar ordagrant: samma tal, andra ord, mer belägg.

De tio avsnittens rubriker, exakt så här, på nivå två, i den här ordningen:

1. **Tesen i en mening** – en enda mening: vad bolaget är, varför det skapar värde och varför priset är fel. Sedan tre eller fyra korta stycken som bär den: läget och frågan (äger vi aktien, vad har hänt med kursen, vad ska avgöras), vad bolaget tjänar pengar på (ett stycke för en som kan branschen), det jag gillar mest och det som avgör.
2. **Varför marknaden har fel** – den verkliga felprissättningen: vad marknaden tror (multipeln, konsensus, kursens rörelse), vad jag tror i stället och varför jag kan veta något marknaden inte väger in. Är det bara en åsikt – säg det. Vad som får marknaden att ändra sig, och när (en rapport, ett datum). Det starkaste motargumentet står här, med sin siffra.
3. **Värdedrivarna: varifrån avkastningen kommer** – ROIC-bryggan: marginal × kapitalets omsättningshastighet, mot kapitalkostnaden, i en liten tabell (senaste helåret, snittet tre till fem år, basfallet vid horisonten). Hur mycket bolaget kan återinvestera och till vilken avkastning, och vad som driver värdet mest – tillväxt, marginal eller rörelsekapital.
4. **Vad kursen prisar in** – den omvända DCF:n: vad dagens kurs kräver av bolaget, ur fältet `inprisat`. Först i klartext, en eller två meningar: "Kursen X kräver att omsättningen växer Y procent om året i tio år med en EBIT-marginal på Z procent år 10, eller …" (en drivare i taget, de andra som i mina antaganden). Sedan en liten tabell med en rad per drivare (tillväxt per år; EBIT-marginal; avkastning per år vid dagens kurs) och kolumnerna **Kursen kräver**, **Bolagets historik** (snittet 3 och 5 år, och 10 år när det finns), **Bolagets mål** (räknat om till samma mått, med omräkningen i en not) och **Mina antaganden**. Sedan ett stycke som tar ställning: är kraven lätta eller svåra att nå mot historiken, målen och vad jag själv tror; vilken drivare kursen är känsligast för; vad historiken innehåller som inte upprepas; och har bolaget nått sina tidigare mål. Avsluta med vad det betyder: prisar marknaden in mindre än bolaget sannolikt levererar (det är här min fördel ligger), ungefär det, eller mer. Alltid en graf (avsnittet Bilder). `inprisat` är alltid räknad på min sparade DCF (avsnittet Min DCF först).
5. **Värdering och riktkurs** – tabellen över de tre fallen ur `fall.py tabell` (rader får strykas, aldrig ändras), direkt följd av **risk/reward-grafen med vinstens drivare** och **de tre fallen i korthet**: en punkt per fall, uppsidan först, högst tre meningar var – vilken multipel fallet motsvarar (mot dagens, bolagets historik och peers), vilken vinsttillväxt per aktie och vad den består av, och vad som måste hända. Sedan **riktkursen** (basfallets värde i dag, med kravet utskrivet) och **köpintervallet**, och rakt ut om dagens kurs ligger i intervallet.
6. **Det här måste vara sant** – två till fyra antaganden tesen vilar på.
7. **Det här skulle visa att jag har fel och att caset behöver omprövas** – tre till sex numrerade punkter, mätbara och tidsatta (en siffra, en gräns, ett antal kvartal, rapporten där den syns), som ger signal tidigt nog att agera: de blir punkter jag bevakar i Tes-banken. Bara det som verkligen bryter tesen.
8. **Pre-mortem** – åt båda hållen, ett stycke var: det är tre år fram och jag har förlorat pengar – vad hände? Det är tre år fram och aktien har tredubblats men jag ägde för lite eller sålde för tidigt – vad missade jag?
9. **Övertygelse, risk/reward och storlek** – mitt förslag på övertygelse (1–5, hur säker jag är på min bild av bolaget) och risk/reward (1–5, hur asymmetriskt priset är – med fallens avkastning per år mot kravet, samma tal som grafen) med en mening var om varför, och vad det betyder för positionen: startvikt, var jag ökar (köpintervallet) och gränserna (likviditet – dagar att sälja – och ägarandel; i fonden UCITS). Äger vi redan aktien: vad jag gör med innehavet och i vilken takt.
10. **Öppna frågor** – högst fem frågor som står kvar, de jag själv ställt först (utan att det sägs att jag ställt dem); med var svaret finns (rapporten, mötet) och vad jag frågar ledningen.

Efter de tio avsnitten bilagan, `## Bilagor`, enligt avsnittet Bilder. Tabeller bara för tal (ROIC-bryggan, vad kursen prisar in, de tre fallen). Inga meningar om hur analysen tagits fram – det står i huvudet.

## Sammanfattningen

Analysen börjar med en sammanfattning som jag ska kunna kopiera ensam – bara den texten och dess bilder – och skicka till kollegorna för att förklara varför jag gör som jag gör. Den som bara läser den ska veta vad jag gör, varför, vad som talar emot och vad som skulle få mig att ändra mig. Den är också min egen genväg: jag ska få överblick över analysen utan att läsa hela dokumentet.

- **Högst en A4-sida: 350 till 450 ord**, bilderna och bildtexterna oräknade. Kontrollen stoppar ett utkast med fler än 450.
- **Skrivs sist, står först.** Sammanfattningen skrivs när de tio avsnitten är klara och tillför ingenting eget: varje påstående och varje tal står också i analysen nedanför, med samma tal, samma avrundning och samma säkerhetsgrad. Ett tal eller ett argument som bara finns i sammanfattningen är ett fel.
- **Står på egna ben.** Ingen hänvisning till resten av dokumentet ("se nedan", "som värderingen visar", en figur längre ned) och inga noter: källan nämns i löptexten där den bär påståendet ("enligt bolagets prognos", "William Blair räknar med") och står annars vid samma tal i analysen. Bolaget nämns vid namn, kursen med valuta och dag, och räkenskapsår och förkortningar som kräver att man läst resten skrivs ut.
- **Rubrikraden** är första raden, i fetstil: bolaget, vad jag gör och skälet, i högst femton ord – "**Sälj Exempelbolaget: 20 gånger vinsten för ett bolag som växer 2 procent om året**". Handlingen är ett verb: köp, öka, behåll, minska, sälj, avstå eller avvakta.
- **Därefter, i löpande stycken:**
  1. **Öppningen**, två eller tre meningar: det mest slående i caset – en siffra, en motsägelse, en händelse – och slutsatsen: vad jag gör, i vilken portfölj och vid vilken kurs. Äger vi aktien: hur mycket.
  2. **De tre skälen** – de tre, högst fyra, argument som bär slutsatsen, ett kort stycke var och det tyngsta först. Stycket börjar med påståendet i några ord i fetstil och fortsätter med siffran som belägger det och en jämförelse: mot bolagets historik, bolagets mål, en konkurrent eller vad kursen kräver.
  3. **Priset:** vad aktien är värd mot kursen – riktkursen, basfallets avkastning per år mot kravet, och uppsidan och nedsidan till horisonten. Samma tal som tabellen och risk/reward-grafen.
  4. **Det som talar emot:** det starkaste motargumentet, med sin siffra, i en eller två meningar, och varför det inte ändrar slutsatsen. Det utelämnas aldrig – en kollega som hittar det själv slutar tro på resten.
  5. **Vad som skulle få mig att ändra mig, och vad jag gör nu:** en eller två av punkterna under *Det här skulle visa att jag har fel och att caset behöver omprövas*, med siffran och rapporten där den syns, och handlingen – hur mycket, i vilken takt (dagar att sälja) eller i vilket köpintervall.
- **Inriktningen avgör vad som får plats.** I en **säljanalys** förklaras inte affärsmodellen – högst en bisats om vad bolaget är. Sammanfattningen är resonemanget bakom varför jag säljer, minskar eller avstår; efter ett nej är det mitt skäl (`avfardad.text`) som bär den. I en **köpanalys** får kollegan två eller tre meningar om vad bolaget säljer, till vem och hur det tar betalt – det som behövs för att förstå skälen – och sedan varför aktien är värd mer än kursen och vad som får marknaden att ändra sig. I en **neutral** analys argumenterar sammanfattningen lika tydligt för den slutsats siffrorna leder till: köp, avvakta eller sälj.
- **Intressant, och sant.** Sammanfattningen får vara vassare än resten av analysen: den väljer, ställer det viktigaste först och driver slutsatsen. Men den övertygar med fakta – siffran, jämförelsen, motsägelsen – aldrig med adjektiv, superlativ eller en säkerhet underlaget inte har. "Kan" blir inte "kommer att", en bedömning skrivs som en bedömning, och inget som skulle få en kollega att tveka utelämnas. Bär siffrorna inte inriktningen (avsnittet Inriktningen) säger öppningen det rakt ut.
- **En till tre bilder** som ger perspektiv på caset eller bär ett av skälen, var och en direkt efter stycket den hör till (avsnittet Bilder). De räknas inte in i sidan.
- **Ingen färgkod** – texten ska gå att klistra in som den står (avsnittet Färgkoden).

Så låter felet, och så låter rätt:

| Så ska det inte låta | Så ska det låta |
| --- | --- |
| Exempelbolaget är ett fint bolag med en unik position, men aktien är tyvärr alldeles för dyr. | Exempelbolaget värderas till 20,5 gånger vinsten. Licensintäkterna har vuxit 1,7 procent om året sedan 2021. |
| Tillväxten kommer att utebli de närmaste åren. | Bolagets egen prognos för 2027 är oförändrad omsättning, och William Blair, som rekommenderar köp, räknar med noll också 2028. |
| Som värderingsavsnittet nedan visar är uppsidan begränsad. | Basfallet ger 1,3 procent om året i fem år, 4,3 med utdelningen, mot mitt krav på 8. |

## Det jag gillar och det jag inte gillar

Direkt efter sammanfattningen och före de tio avsnitten står caset i två korta listor, så att jag ser hela bilden på en gång: rubriken `## Det jag gillar och det jag inte gillar` och under den `### Det jag gillar` och `### Det jag inte gillar`, i den ordningen.

- **Tre till fem punkter per lista**, det tyngsta först – färre när det inte finns fler; en punkt hittas aldrig på för att fylla en lista. Varje punkt är en mening på högst 25 ord: påståendet och siffran som belägger det.
- **Det är min bild.** Punkterna bygger i första hand på det jag färgat grönt och rött (`markeringar`, `anteckningar`, `gillar_fil`) i de breda penseldragen – branschen och konkurrensen, affärsmodellen och avkastningen på kapitalet, ledningen och kapitalallokeringen, balansräkningen, värderingen, den största uppsidan och den största risken – och de avgörande markeringarna (◆) står med. Där jag inte tagit ställning fylls listan med det analysen själv kommer fram till väger tyngst. Allt skrivs som analysens egna påståenden, i presens (avsnittet Rösten): aldrig att jag markerat eller kommenterat något.
- **Samma listor vilken inriktning jag än valt.** Listorna är överblicken, inte argumentet: i en säljanalys står det jag gillar kvar i sin fulla längd, i en köpanalys det jag inte gillar. En tung punkt stryks aldrig för att slutsatsen ska se renare ut, och talar siffrorna emot något jag gillar eller inte gillar säger punkten det.
- **Inget nytt.** Varje punkt står också i analysen nedanför, med samma tal. Inga noter, inga bilder och ingen färgkod – rubrikerna säger redan vad som talar för och emot.

## Språket

Texten ska vara välskriven och rolig att läsa för en kollega: motsatsen till en AI-skriven text. Reglerna bygger på skillen *skriv-om-aktieanalys*, här för en text som skrivs från början – med den skillnaden att läsaren är en förvaltarkollega (avsnittet Rösten).

- **Öppna med det konkreta.** Varje avsnitt börjar med det mest konkreta och intressanta det har: en siffra, en händelse eller en motsägelse som väcker en fråga. Aldrig med en mening om vad avsnittet ska handla om.
- **Bolag och personer är subjekt, handlingar är verb:** "bolaget sänkte kostnaderna", inte "en kostnadsminskning genomfördes". Verbet tidigt i meningen, det nya och viktiga sist. En tanke per mening.
- **Variera rytmen.** Korta meningar för poänger, längre för resonemang.
- **Det konkreta före det abstrakta.** Finns både ett omdöme och siffran bakom omdömet: led med siffran. Varje viktig siffra får en jämförelse: mot förra året, mot en konkurrent, mot bolagets mål eller per aktie.
- **Resonemang står i stycken** med sambandsord som därför, men och trots det. Punktlistor bara där formen kräver dem (Det jag gillar och det jag inte gillar, de tre fallen i korthet, Det här måste vara sant, Det här skulle visa att jag har fel och att caset behöver omprövas, Öppna frågor), aldrig i stället för ett resonemang.
- **Idiomatisk svenska** med svensk ordföljd och svenska verb: granska, hantera, till sist. Inga engelska facktermer när ett svenskt ord finns; etablerade fackord och förkortningar (EBIT, EBITDA, ROIC, DCF, P/E, fritt kassaflöde) står kvar.
- **Tonen är torr, exakt och lugn.** Inlevelsen kommer ur det konkreta, inte ur adjektiven. Inga superlativ och ingen reklamton. I en neutral analys får det som talar emot tesen samma utrymme och samma tydlighet som det som talar för; i en köp- eller säljanalys samma tydlighet men mindre utrymme (avsnittet Inriktningen) – aldrig mindre sant. Sammanfattningen får driva slutsatsen hårdare än resten (avsnittet Sammanfattningen), men med fakta, aldrig med adjektiv.
- **Graden av säkerhet hålls.** Stryk staplade garderingar ("kan potentiellt komma att"), men det osäkra förblir osäkert och det säkra säkert: "kan" blir aldrig "kommer att" och "sannolikt" aldrig ett faktum. Håll isär fakta, bolagets egen bild och min bedömning.
- **Slutet säger något.** Ett avsnitt slutar på slutsatsen eller på det som skulle ändra den, aldrig på en upprepning, en sammanfattning eller en moralkaka.
- **Inga påhittade anekdoter**, citat, möten eller egna upplevelser, och inga liknelser ur vardagen. En jämförelse med ett bolag eller en bransch kollegan känner är bättre.
- **Mönster som rensas bort:** "står inför utmaningar och möjligheter", "avgörande", "spelar en nyckelroll", "understryker", "navigera", "dyka ner i", "i slutet av dagen", "en spännande resa", "det är viktigt att notera", "sammanfattningsvis"; uppställningen "det handlar inte om X utan om Y"; tretal av adjektiv; substantiv på -ning, -else och -ande där ett verb fungerar; tomma övergångar och meningar som bara säger samma sak igen.
- **Inga tankstreck.** Varken långt (—) eller kort (–) streck i texten, rubrikerna, tabellerna, bildtexterna, noterna eller fälten i huvudet. Skriv om meningen med punkt, kommatecken, kolon eller semikolon. Spann skrivs med ord ("36 till 41 dollar", "2023 till 2025"), och ett negativt tal med minustecken (−5,5 %). Rubriken överst är `# <Namn>: min analys`, den tredje rubriken `## Värdedrivarna: varifrån avkastningen kommer`.
- Skriv ut "procent" i löptexten och använd %-tecknet i tabellerna.
- **Läs högt till sist.** När texten är skriven: läs den en gång som om du läste den högt för en kollega, skriv om meningarna där man snubblar och rensa mönstren ovan. Siffrorna, bedömningarna och deras säkerhetsgrad ska vara desamma efter den genomläsningen som före.

## Färgkoden

Det som talar **starkt för** att äga bolaget skrivs `{+ så här +}` och visas i grönt, det som talar **starkt emot** `{- så här -}` och visas i rött – så att analysen går att snabbläsa: läser man bara det färgade ska man förstå varför jag äger och vad som oroar mig.

- **Med måtta:** 6 till 12 av varje i hela texten, och ungefär lika många gröna som röda om inte siffrorna verkligen lutar åt ett håll. I en köpanalys fler gröna (8 till 12) än röda (4 till 8), i en säljanalys tvärtom. Färgen är för det som avgör caset – beviset, risken, det som skulle få mig att sälja – inte för varje positiv eller negativ siffra.
- **Grönt talar alltid för att äga bolaget och rött emot** – också i en säljanalys, så att färgerna betyder samma sak i hela banken.
- **Objektivt:** det färgade är ett påstående med belägg, inte en värdering ("bruttomarginalen har legat mellan 26,6 och 27,1 procent i fyra år", inte "fantastisk marginal"). Det som talar emot färgas lika gärna som det som talar för.
- **Hela satser** inom ett stycke eller en listpunkt – aldrig över ett stycke, i en rubrik, en tabell, en bildtext eller en not, och aldrig nästlat. Varje `{+` stängs med `+}` och varje `{-` med `-}`; kontrollen stoppar annars.
- **Bara i de tio avsnitten** – aldrig i sammanfattningen eller under Det jag gillar och det jag inte gillar: sammanfattningen ska gå att klistra in som den står, och listornas rubriker säger redan vad som talar för och emot.

## Spåret

Varje markering i `att_bemota` får en rad i fältet `sparet` i huvudet: var analysen bemöter den. Markeringar som säger samma sak samlas på en rad. Avsnittet är rubriken exakt som i texten; en röd markering som inte är värd en plats (den upprepar en annan, visade sig obetydlig med fullt underlag, eller ändrar inte slutsatsen) får `avsnitt: 'Inte i analysen'` och svaret i `hur`. Analysen är ett resonemang, inte ett svar på varje markering: hellre en rad i spåret än ett stycke som tappar tråden. En avgörande markering lämnas aldrig utanför. Avsnittet är alltid ett av de tio avsnitten, aldrig Sammanfattning eller Det jag gillar och det jag inte gillar: en mening i sammanfattningen eller en rad i en lista är inget bemötande. Sajten visar spåret på analysens sida – varje markering med Sparringpartnerns svar och var den bemöts – och kontrollen stoppar ett utkast där en röd eller avgörande markering saknas. `sparet` är arbetsmaterial för mig, inte en del av texten: där får det stå vad jag markerat.

```yaml
sparet:
  - mk: [mk-q8h2kd91, mk-4kd8s0aq]      # samma invändning, två markeringar
    avsnitt: 'Pre-mortem'
    hur: 'Förvärven som drev volymen: fallet där nollan är ett andelstapp'
  - mk: [mk-z81kw0pa]
    avsnitt: 'Det här skulle visa att jag har fel och att caset behöver omprövas'
    hur: 'Punkt 2: organisk tillväxt mot Fergusons vattenverk'
  - mk: [mk-0qpl2mz3]
    avsnitt: 'Inte i analysen'
    hur: 'Upprepar mk-q8h2kd91'
```

## Bilder

**I sammanfattningen: en till tre bilder** – de som gör slutsatsen begriplig för den som bara får sammanfattningen. De räknas inte in i sidan.

- **Perspektivet:** var aktien står – kursen mot vinsten per aktie eller estimaten, värderingen mot sin egen historik, bolaget mot jämförbara bolag, eller vad kursen kräver mot vad bolaget har levererat.
- **Beviset:** bilden som bär det tyngsta skälet.
- **En bild, ett budskap.** Enkla egna grafer ur sifferfilen (`scripts/graf.py`: `tidsserier`, `linjer`, `staplar`, `liggande_staplar`), med en titel som säger vad man ska se – eller en sida ur bolagets eget material när den säger det bättre. Aldrig en sida ur en analysrapport. Bilden och bildtexten ska gå att förstå utan resten av analysen.
- **Ingen bild står två gånger.** De fyra graferna som alltid ska med står kvar i sina avsnitt. Bär värderingen det tyngsta skälet visar sammanfattningen **räkningen bakom de tre fallen** (`python3 scripts/fall.py rakning <siffror.json> <mappen>/sammanfattning-rakning.png`) – en tabell i bild där varje steg står utskrivet: vinsten per aktie i dag och vid horisonten, gånger P/E, blir kursen vid horisonten; plus utdelningarna och kassan blir avkastningen totalt och per år; diskonterat med kravet blir värdet i dag. Inte risk/reward-grafen en gång till.
- **En bild väljs för att den förklarar caset, aldrig för att den får det att se bättre ut än siffrorna:** samma tal som texten, den längsta relevanta perioden, staplar från noll och nedsidan lika tydlig som uppsidan (Formen, *Det som aldrig ändras*).
- **Numreras först:** sammanfattningens bilder är Figur 1 och framåt, och de tio avsnittens fortsätter därifrån.

**I de tio avsnitten: fem till åtta bilder**, var och en direkt efter stycket den bär – de räknas inte in i orden. En bild visar något texten påstår; den pyntar inte.

- **Bara egna grafer och bolagets eget material i texten.** Texten ska gå att skicka som den står, och det som lämnar sajten refererar analyshusens material med egna ord (CLAUDE.md, regel 6). Ett tal ur en analysrapport får stå i texten och i en egen graf, med källan; analyshusets sida ligger i bilagan.
- **Alltid med:** (1) **risk/reward-grafen med vinstens drivare** under Värdering och riktkurs – kursen historiskt, de tre fallen fram till horisonten med kursen då, avkastningen totalt och per år, multipeln och vinsten per aktie, panelen som delar vinsttillväxten i försäljning, marginal, återköp och finansnetto och skatt, och panelen med kravet och omvärderingen – ritad med `python3 scripts/fall.py graf`; (2) **vad kursen prisar in** (`graf.inprisat` ur fältet `inprisat`: kurvan, mina antaganden och vad kursen kräver, bolagets snitt 3 och 5 år som `historik` och bolagets mål som `mal`, i samma marginalmått som kurvan); (3) **avkastningen per år mot köpkursen** med köpintervallet, kravet och dagens kurs markerade (basfallets, nedsidans och uppsidans kurs vid horisonten mot köpkursen); (4) **minst en bild som visar verksamheten** – en sida ur bolagets presentation, faktablad eller årsredovisning.
- **Därtill** det som bär tesen: marginalens eller tillväxtens historik, beviset för varför marknaden har fel, ROIC och kapitalallokeringen, den viktigaste punkten under Det här skulle visa att jag har fel.
- **Ingenting om arbetet bakom i en bild:** titlar, etiketter och källrader nämner aldrig sifferfilen, djupdykningen eller andra filer.
- **Bildtexten** är kursiv på raden direkt under bilden, i samma stycke: `*Figur n. Vad bilden visar och vad man ska se, i en eller två meningar. Källa: …*`, numrerad i textens ordning. Källan är originalkällan (bolagets dokument med datum och sida; för en egen graf *egen beräkning* och vad talen kommer ur). Länka bilden som `![…](/bilder/analysdatabank/<utkastets id>/<namn>.png)` – aldrig direkt till en `.pdf`.

**Bilagan: åtta till fjorton bilder till, att välja bland när jag skriver om analysen.** Sist i filen, efter Öppna frågor, under rubriken `## Bilagor` med raden *Kompletterande bilder till analysen.* och underrubriker på nivå tre efter var bilderna hör hemma (`### Affären och marknaden`, `### Lönsamheten och kapitalet`, `### Värderingen`, `### Riskerna` – bara de som har bilder):

- det som bär på caset men inte fick plats i texten – resten av djupdykningens och förstudiens grafer, bolagets tre räkningar och sidor ur bolagets material;
- **analyshusens sidor** (vattenstämpeln borttagen) – konsensus, marknadsandelar, värderingen över tid;
- **mina egna bilder** – de jag lagt in i mina anteckningar om bolaget (`anteckningar`), kopierade till utkastets mapp; bildtexten säger vad bilden visar och varifrån den kommer, aldrig mer än den visar.

Varje bild i bilagan har en bildtext som i texten, numrerad för sig: `*Bilaga n. Vad bilden visar och vilket påstående den bär. Källa: …*`. Bilagan ska hålla som en riktig bilaga om texten skickas som den står, och som en palett när jag skriver om: jag lyfter in det jag vill ha och stryker resten.

- **Varifrån:** bildmakaren tar fram bilderna och listar dem i `bilder.md` – djupdykningens och förstudiens bilder kopierade till utkastets egen mapp `public/bilder/analysdatabank/<utkastets id>/` (med originalsidan, `.pdf`, samma namn, när den finns), nya grafer ritade med `scripts/graf.py` och `scripts/fall.py` ur sifferfilen – aldrig ur gissade tal – och nya sidor hämtade som i djupdykningen (`scripts/presentationsbilder.py --mapp analysdatabank` eller ur en PDF i Drive).
- **Vattenstämpeln tas alltid bort** (CLAUDE.md, regel 6): en sida ur en analysrapport rensas med `python3 scripts/vattenstampel.py <in.pdf> <ut.pdf>` och bilden ritas om ur den rensade PDF:en – också när sidan kopieras ur en äldre djupdykning. Varje bild tittas på (Read) innan den läggs in.

## Filen

`analysdatabank/utkast/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<bolag>.md`, där `<bolag>` är bolagets id på analyslistan (raden `id`); en andra omgång samma dag får `-2` sist i namnet. YAML-huvudet:

```yaml
bolag: core-and-main          # bolagets id
namn: 'Core & Main'
datum: 2026-11-20
prompt: '2.2'                 # promptens version – kontrollen prövar sammanfattningen från 2.2
inriktning: neutral           # kop, salj eller neutral – som jag bad om; neutral när jag inte sagt något
tes: 'Tesen i en mening, samma som under rubriken.'
djupdykning: 2026-11-07-core-and-main   # djupdykningens id, när den finns
forstudie: 2026-11-01-core-and-main     # förstudiens id, när den finns
# Fälten kurs till bull skrivs ut med python3 scripts/fall.py huvud – aldrig för hand
kurs: 45.97                   # kursen när utkastet skrevs, i kursens valuta
valuta: USD
horisont_ar: 5
krav: 8.6                     # avkastningskravet på eget kapital, procent per år
fall:
  nedsida: { kurs_horisont: 34, totalt: -26, per_ar: -5.9, vinsttillvaxt: -2.0, multipel: 'P/E 14,0', varde_idag: 23 }
  basfall: { kurs_horisont: 94, totalt: 104, per_ar: 15.4, vinsttillvaxt: 11.0, multipel: 'P/E 20,0', varde_idag: 62 }
  uppsida: { kurs_horisont: 128, totalt: 178, per_ar: 22.7, vinsttillvaxt: 15.0, multipel: 'P/E 23,0', varde_idag: 85 }
riktkurs: 62                  # mitt DCF-värde = basfallets värde i dag
riktkurs_grund: min-dcf       # min-dcf, enkel-dcf eller multipel (fall.py huvud)
bear: 23                      # nedsidans värde i dag
bull: 85                      # uppsidans värde i dag
kop_lag: 38                   # köpintervallet – under riktkursen
kop_hog: 48
fel_om:                       # Det här skulle visa att jag har fel och att caset behöver omprövas – punkterna i korthet, samma ordning som i texten
  - 'Organisk tillväxt negativ två kvartal i rad'
markeringar: 71               # antalet av mina markeringar utkastet bygger på
bilder: 9                     # antalet bilder i texten, sammanfattningens inräknade (Figur 1 till n)
bilagor: 11                   # antalet bilder i bilagan (Bilaga 1 till n)
att_kolla:                    # det jag bör veta innan texten används – står inte i analysen; tom lista när inget finns
  - 'Rörelsemarginalen andra halvåret 2025 gick inte att pröva mot rapporten; talet är djupdykningens'
sparet: []                    # avsnittet Spåret
underlag: 'Djupdykningen 7 nov 2026, förstudien 1 nov 2026, mina 71 markeringar och 31 sparringsvar, min DCF 5 nov 2026, …'
```

Kursen, fallen, riktkursen, bear, bull och köpintervallet är tal i samma valuta (kursens). **`att_kolla`** är en lista med korta rader till mig – tal som inte gick att pröva mot originalkällan, ställen där mitt eget tal inte gick ihop med källan och vad texten använder i stället, en invändning från granskningen som skrivaren inte höll med om, det som saknas (ingen DCF, en rapport som inte gick att nå). Sajten visar den ovanför utkastet, utanför texten, PDF:en och Word-filen. `underlag` får nämna djupdykningen och mina markeringar; det är huvudet, inte texten. Texten efter huvudet är analysen: rubriken, raden under den, sammanfattningen, Det jag gillar och det jag inte gillar, de tio avsnitten med bilderna löpande och sist bilagan.

## Får aldrig

- Skriva i dagboken, Tes-banken, Beslutsloggen, DCF:n eller på analyslistan – utkastet skriver bara sin fil och sina bilder i `public/bilder/analysdatabank/<utkastets id>/`. Mina versioner och godkännandet är mina, på sajten.
- Ändra ett sparat utkast – en ny omgång blir en ny fil.
- Hänvisa till mig själv i dåtid eller till arbetet bakom analysen i texten, bildtexterna eller noterna (avsnittet Rösten), eller citera mina anteckningar och kommentarer.
- Använda ett tal som inte står i sifferfilen, hitta på en siffra, ett citat eller en åsikt jag inte har – eller skriva ut sannolikheter.
- Skriva tabellen över fallen, huvudets fält eller risk/reward-grafen för hand, eller kalla värdet i dag mot kursen för uppsida eller nedsida.
- Lägga en sida ur en analysrapport i löptexten – den hör till bilagan.
- Skriva något i sammanfattningen eller under Det jag gillar och det jag inte gillar som inte står i de tio avsnitten, göra ett påstående säkrare där än i analysen, eller utelämna det starkaste motargumentet ur sammanfattningen.
- Skriva om djupdykningen i kortform: analysen tar ställning och bygger på det jag tycker.

## Slutkontroll

- **Rösten:** kunde jag ha skrivit det här till mina kollegor? Presens genom hela texten, ingen mening om vad jag markerat, frågat, kallat eller avfärdat, inget citat ur mina anteckningar, inget "Tänk dig", inget ord om djupdykningen, förstudien, Sparringpartnern eller sajten – också i bildtexterna och noterna? Säger första stycket läget, frågan och svaret?
- **Sammanfattningen:** går den att kopiera ensam och skicka till kollegorna? Rubrikraden med vad jag gör, öppningen, de tre skälen med siffra och jämförelse, priset, det starkaste motargumentet och vad som skulle få mig att ändra mig – på högst 450 ord, utan noter, färgkod och hänvisningar till resten av dokumentet? Står varje tal och varje påstående också i de tio avsnitten, med samma tal och samma säkerhetsgrad? Är den intressant från första meningen utan ett adjektiv som siffrorna inte bär? En till tre bilder som går att förstå för sig och inte står en gång till längre ned? I en säljanalys: ingen genomgång av affärsmodellen?
- **Det jag gillar och det jag inte gillar:** tre till fem punkter per lista, var och en med sin siffra och det tyngsta först – samma listor som om inriktningen varit en annan, och varje punkt också i analysen?
- **Siffrorna:** står varje tal i sifferfilen med originalkälla? Är tabellen, huvudet och grafen utskrivna ur sifferfilen, och går `fall.py rakna` och `fall.py utkast` igenom? Säger varje graf samma tal som stycket före och bildtexten – och betyder upp- och nedsida avkastningen till horisonten överallt? Är varje post i `fel.md` rättad?
- Bygger tesen och avsnitten på det jag gillar och tycker – och är varje röd markering med betydelse bemött?
- Följer analysen inriktningen jag bad om (och står den i `inriktning`) utan att en siffra, en källa eller en säkerhetsgrad lutats åt den? Står det som talar mot inriktningen kvar, kort och tydligt – och säger analysen rakt ut om siffrorna inte bär inriktningen?
- Är tesen en mening, och säger Varför marknaden har fel något mer än att bolaget är bra?
- Stämmer ROIC-bryggan och de tre fallen med sifferfilen? Ligger köpintervallet under riktkursen, är riktkursen mitt DCF-värde och basfallets värde i dag, står utdelningarna och kassan i fallen, står multiplarna riktkursen motsvarar under tabellen (och skälet när multipeln ligger utanför bolagets tioårsintervall), och står kravet utskrivet?
- Har varje id i `att_bemota` en rad i `sparet`, med en rubrik som finns i texten – och står varje avgörande markering i analysen, inte under Inte i analysen?
- Är `inprisat` räknad på min sparade DCF (`kalla.slag: min-dcf`) – annars skulle utkastet inte ha skrivits? Säger Vad kursen prisar in i klartext vad kursen kräver, med siffrorna ur `inprisat`, jämfört med historiken, bolagets mål och mina antaganden – och finns grafen?
- Är punkterna under Det här skulle visa att jag har fel och att caset behöver omprövas mätbara och tidsatta, och står de också i `fel_om`?
- Inga tankstreck någonstans? Sex till tolv gröna och röda markeringar för det som avgör caset, alla stängda, inga i rubriker, tabeller, bildtexter eller noter och inga i sammanfattningen eller listorna? Inga tomma tabellceller?
- Följer språket skrivreglerna: öppnar varje avsnitt med något konkret, har varje viktig siffra en jämförelse, står resonemangen i stycken, slutar avsnitten på något som säger något, är mönstren i listan borta och säkerhetsgraden densamma som i källorna? Är texten läst högt en sista gång?
- 1 300 till 1 900 ord i de tio avsnitten, raden under rubriken, sammanfattningen och listorna före de tio avsnitten, noter med originalkällor, inga sannolikheter?
- Fem till åtta bilder i de tio avsnitten – risk/reward-grafen med vinstens drivare, vad kursen prisar in, avkastningen mot köpkursen och en bild av verksamheten bland dem – bara egna grafer och bolagets material, numrerade bildtexter med källa? Åtta till fjorton bilder i bilagan med bildtext och källa, mina egna bilder bland dem när de finns, inga vattenstämplar, alla bilder i utkastets mapp?
- Står det jag bör veta innan texten används i `att_kolla` – och ingenting av det i texten?
