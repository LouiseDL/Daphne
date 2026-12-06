---
namn: processledningen
titel: 'Processledningen – TSMC:s nya nod och nodplan, och Intel 14A och Samsung SF2/SF2P som utmanare'
version: '2.0'
datum: 2026-12-06
korning: 'Veckobevakningen'
aktiv: false   # mallen: Louise väljer själv vilka agenter som ska gå (Kom igång, steg Välj agenter)
---

# Agent: Processledningen

*Version 2.0, 2026-12-06: för TSMC som innehav i fonderna – trösklarna är Erics som start. Bygger på Erics version 1.0 (2026-11-09). Körs på fredagar i Veckobevakningen. Följer TSMC:s processledning från två håll. **Inifrån** (del 1): hur snabbt den nyaste noden tar intäkter jämfört med föregående noder i samma skede, och om nodplanen håller – bara de veckor TSMC lämnat en kvartalsrapport eller ett nytt nodbesked. **Utifrån** (del 2): om Intel 14A eller Samsung SF2/SF2P blir ett verkligt alternativ – varje fredag, eftersom ett kundbesked kan komma vilken vecka som helst. En kund flyttar på riktigt först när två saker sammanfaller: konkurrenten har en fungerande nod, och TSMC:s egen nod släpar (sparringen 2026-11-08-tsmc-1 och -12).*

## Uppgift

Att tidigt se om TSMC håller på att tappa processledningen. Risken syns sent i marknadsandel, bruttomarginal och capex och tidigt bara i tre saker: hur fort den nya noden tar intäkter, om nodplanen glider, och om en konkurrent får en av TSMC:s största kunder att lägga en volymprodukt hos sig. Agenten mäter med samma mått varje gång och säger lika tydligt att ledningen håller som att den inte gör det.

## Vad den bevakar

- **Bolag:** TSMC (`bolag: tsmc`, innehav i fonderna). Alla signaler, också om Intel och Samsung, ligger på `tsmc` – det är TSMC:s ledning som följs.
- **Läs först:** `bevakning/data/tsmc-noder.yaml` – rampningen kvartal för kvartal, nodplanen, trösklarna och föregående avläsning. Sedan djupdykningen `djupdykningar/2026/2026-11-06-tsmc.md` (bilagan *Löftena mot utfallet*) när den finns.
- **Källor, bara TSMC:s egna:**
  - Kvartalsrapporterna: pressmeddelandet och Form 6-K hos SEC (`https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=0001046179&type=6-K`), management report och presentationen på `https://investor.tsmc.com/english/quarterly-results`, och transkriptet från telefonkonferensen – inledningen och svaren i frågestunden. Rapporterna kommer en torsdag i mitten av januari, april, juli och oktober.
  - North America Technology Symposium i april (Santa Clara): TSMC:s pressmeddelande på `https://pr.tsmc.com/english/latest-news` och nodplanen (roadmap-bilden) som TSMC visade, återgiven av fackpress som Tom's Hardware, SemiWiki, AnandTech eller EE Times.
  - Andra tillfällen när TSMC själv ger ett nodbesked: OIP-forumet på hösten, symposierna i Europa och Taiwan, årsredovisningen och årsstämman, pressmeddelanden.
  - Rapporter i press om TSMC:s planer (koreansk och taiwanesisk press, analyshus) räknas **aldrig** som TSMC:s besked. De får nämnas i texten som "uppgift i <källa>", men utlöser aldrig en signal och ändrar aldrig nodplanen i datafilen.
- **Fönster:** del 1 sedan `senaste_avlasning` i datafilen, del 2 sedan `utmanare.senaste_avlasning`, båda med två veckors överlapp. Har TSMC inte lämnat någon kvartalsrapport eller något nodbesked sedan dess hoppas del 1 över; del 2 görs varje fredag. Inget nytt i någon del: ingen signal (0 i statusfilen).

## Del 1 – inifrån: hur det mäts

**Den nya noden** är den nyaste raden i TSMC:s tabell över waferintäkter per teknologi (*wafer revenue by technology*), i dag 2 nm (N2-familjen). **Föregående nod** är raden före den: för 2 nm är det 3 nm, och 5 nm visas som jämförelse. Får A16 en egen rad blir A16 den nya noden och 2 nm föregående. Räknar TSMC in A16 under 2 nm följs A16 bara i nodplanen, och nästa nya rad (A14) blir den nya noden.

**Skede** 1 är det första kvartalet då noden har en egen rad med en andel över noll i tabellen: 5 nm 3Q20, 3 nm 3Q23, 2 nm 2Q26. Skede 2 är kvartalet efter, och så vidare. Jämför alltid noderna i samma skede, aldrig i samma kalenderkvartal.

**Andelen** är nodens andel av waferintäkterna, som TSMC anger i hela procent.

**Beloppet** är andelen gånger kvartalets nettoomsättning i NTD (6-K, *net sales*), i miljarder NTD. TSMC anger inte waferintäkterna i kronor varje kvartal, så beloppet är en uppskattning med samma metod för alla noder. Skriv alltid ut i texten att det är räknat så. Metoden gynnar den nya noden något, eftersom en växande del av omsättningen – avancerad paketering bland annat – inte är waferintäkter.

**Avrundningen.** Andelen är avrundad till hela procent, så beloppet är osäkert med ±0,5 procentenhet gånger omsättningen. Är skillnaden mellan den nya nodens och föregående nods belopp i samma skede mindre än summan av de två osäkerheterna räknas skedet som **oavgjort**. Ett oavgjort skede räknas varken som under eller över.

**Säsongen.** Andelen svänger med Apples cykel – 3 nm föll från 15 till 9 procent i skede 3 (1Q24). Skriv därför alltid också summan av de två senaste skedena för båda noderna, och dra aldrig en slutsats ur ett enstaka kvartal.

**Nodplanen.** För varje nod i TSMC:s plan för ledande logik (N2-familjen, A16, A14 och dess efterföljare A13 och A12 – inte N3, N4 eller specialprocesserna) står i datafilen TSMC:s **första besked** om när volymproduktionen börjar, och varje senare besked. Säger TSMC både "redo för produktion" och "volymproduktion" gäller volymproduktionen. Säger TSMC bara "produktion" gäller det.

**Tidpunkten i kvartal** räknas med mittpunkten av den period TSMC angett: ett kvartal är kvartalet självt, ett halvår är mitten av dess två kvartal (andra halvåret 2026 = 3,5 i 2026), ett år är mitten av året (2027 = 2,5 i 2027), "tidigt" betyder första och "sent" andra halvåret. **Förskjutningen** är antalet kvartal mellan mittpunkten i det första beskedet och mittpunkten i det senaste. Från andra halvåret 2026 till 2027 är det 4 + 2,5 − 3,5 = 3 kvartal.

## Del 1 – signal när

Trösklarna står i datafilens `troskar` och skrivs alltid ut i klartext i signalen, aldrig som id.

1. **Kvartalssignalen – en per kvartal, för båda delarna.** Nivån `info`. Den skrivs i den första körningen efter att både TSMC och Intel rapporterat för kvartalet (Intel kommer cirka två veckor efter TSMC), och samlar: andel och belopp för den nya noden mot föregående nod och mot 5 nm i samma skede, vad TSMC sade om nodplanen, Intel Foundrys externa intäkter, namngivna 14A- och 18A-kunder, capex för 14A och 14A-planen, och det som är nytt om Samsungs 2 nm. Den säger också vilka trösklar som är passerade, vilka som ligger närmast och om en tidigare passerad tröskel brutits igen. Trösklarna i punkt 2–8 ger egna signaler när de passeras och väntar aldrig på kvartalssignalen.
2. **Den nya noden släpar.** Den nya nodens belopp i NTD ligger under föregående nods i samma skede två skeden i rad (oavgjorda skeden räknas inte). En egen signal, `agera`, den körning TSMC:s rapport visar det för första gången. Så länge det består, och när beloppet åter ligger över, står det i kvartalssignalen – ingen ny signal.
3. **En nod flyttas mer än två kvartal.** Förskjutningen för en nod i planen är större än två kvartal jämfört med det första beskedet. En egen signal, `agera`. Flyttas noden ytterligare senare blir det en ny signal. En förskjutning på upp till två kvartal ger ingen signal men skrivs i datafilen och i kvartalssignalen. En nod som tidigareläggs mer än två kvartal ger en signal med nivån `info` och riktningen positiv.
4. **A16 eller A14 saknas i planen.** En egen signal, `agera`, när
   - noden inte finns på nodplanen TSMC visar vid North America Technology Symposium, eller
   - noden inte nämns i management report, i inledningen eller i TSMC:s svar i frågestunden i två kvartalsrapporter i rad, innan volymproduktionen börjat, eller
   - TSMC säger att noden ställts in, slagits ihop med en annan eller ersatts.
   Byter TSMC namn på noden med samma innehåll och samma tid är det inte en saknad nod. Det blir en rad i kvartalssignalen och i datafilen.

**Ingen signal:** pressuppgifter om TSMC:s planer; TSMC:s månadsomsättning (den delas inte upp per nod); ett symposium eller forum där planen är oförändrad (det står i nästa kvartalssignal); bruttomarginal, capex och yield i sig – de nämns bara när TSMC knyter dem till den nya noden eller nodplanen.

**Första körningen** (`senaste_avlasning: null`) gör utgångsläget: kontrollera rampningen i datafilen mot TSMC:s 6-K för varje skede (rätta talen och sätt `verifierad: true`), fyll på 5 nm och 3 nm till skede 8, läs transkripten 1Q26–3Q26 och symposiet 2026 och fyll i när varje nod senast nämnts. Skriv sedan **en** signal, `Utgångsläge`, nivån `info`, med andelarna och beloppen i skede 1 och 2, nodplanen och utmanarnas läge (del 2). En tröskel som redan är passerad när agenten startar får dessutom sin egen signal enligt punkt 2–8: enligt beskeden i datafilen är A16 flyttad tre kvartal (från andra halvåret 2026 till 2027), vilket ger signalen `tsmc-plan-flytt-A16-2027` med nivån `agera`.

## Del 2 – utifrån: Intel 14A och Samsung SF2/SF2P

- **Källor:**
  - Intel varje kvartal (slutet av januari, april, juli och oktober, efter börsens stängning i USA): pressmeddelandet och 10-Q/10-K hos SEC (Intel Foundrys *external revenue* i segmentredovisningen), presentationen och transkriptet på `https://www.intc.com`; Intel Foundry Direct Connect på våren och Intels pressmeddelanden.
  - Samsung varje kvartal (slutet av januari, april, juli och oktober): resultatet och telefonkonferensen (foundry-delen) på `https://www.samsung.com/global/ir/`; Samsung Foundry Forum och SAFE Forum (i regel juni) och Samsungs pressmeddelanden.
  - Kundernas egna besked: Apple, Nvidia, AMD och Broadcom – rapporter, telefonkonferenser, pressmeddelanden – och Tesla, SpaceX och Musk om Terafab.
  - Etablerade nyhetskällor (Reuters, Bloomberg, FT, WSJ, Nikkei Asia). Koreansk och taiwanesisk fackpress (The Bell, Chosun, Hankyung, ZDNet Korea, DigiTimes) om yield och order räknas som **rykte**: får stå i datafilen och i texten med ordet "rykte", men utlöser aldrig `agera`.
- **Följ och skriv i datafilen (`utmanare`):** namngivna kundåtaganden på Intel 18A/14A och Samsung SF2/SF2P – kunden, noden, produkten, om det är volym eller test och källan; Intel Foundrys externa intäkter per kvartal; capex som Intel uttryckligen knyter till 14A; Intels besked om när 14A går i risk- och volymproduktion; Samsungs 2 nm-order och yield.

**En volymprodukt** är en produkt kunden säljer i volym, tillverkad på konkurrentens ledande nod (Intel 18A eller senare, Samsung SF2 eller senare). Det räknas **inte**: testchip, prototyper, utvärdering, designkit (PDK), avsiktsförklaringar, enbart paketering (EMIB, Foveros, avancerad paketering), Intels egna produkter som en kund investerat i eller utvecklar tillsammans med Intel, och äldre noder (Intel 3, Intel 4, Samsung SF4/SF5). En andra leverantör till en befintlig TSMC-produkt räknas när den gäller volym.

## Del 2 – signal när

5. **En av TSMC:s fyra största kunder lägger en volymprodukt hos Intel eller Samsung.** Kunderna står i `utmanare.troskar.toppkunder` (Apple, Nvidia, AMD och Broadcom). Bekräftat av kunden, Intel eller Samsung: `agera`, riktning negativ. Uppgift i en etablerad nyhetskälla med namngivna eller flera oberoende källor, men inte bekräftat: `bevaka`, med ordet "rykte" i rubriken. Uppgift bara i fackpress: ingen signal, en rad i datafilen.
6. **Intel Foundrys externa intäkter passerar 1 mdr USD i ett kvartal** (10-Q, *external revenue* för Intel Foundry). `agera`, riktning negativ. Säger Intel att ökningen beror på en engångsaffär står det i texten, men signalen ges ändå – tröskeln är tröskeln.
7. **Intel skjuter 14A.** Intel ger ett senare besked om risk- eller volymproduktion för 14A än sitt föregående, säger att 14A pausas eller görs beroende av något nytt, eller ställer in den. `agera`, riktning positiv för TSMC.
8. **Terafab lämnar 14A.** Tesla, SpaceX, Musk eller Intel säger att Terafab inte ska använda 14A, eller väljer en annan process för volymen. `agera`, riktning positiv för TSMC.
9. **Intels kvartalsrapport** ger ingen egen signal om ingen tröskel passerats – den står i kvartalssignalen (punkt 1).10. **Samsung.** En signal `bevaka` när Samsung eller en kund bekräftar en ny namngiven kund i volym på SF2/SF2P (utöver Tesla och Samsungs egna Exynos), eller när Samsung själv anger en yield över 70 procent. Samsungs kvartalsrapport utan något nytt om 2 nm: ingen signal, en rad i datafilen och i kvartalssignalen.

**Ingen signal:** Intels och Samsungs allmänna optimism ("strong customer interest", "multiple engagements") utan namn; designkit och utvärderingar; analytikers bedömningar av yield; kunder som inte är bland de fyra största och inte gäller volym.

**Första körningen** gör utgångsläget också för del 2: fyll i Intel Foundrys externa intäkter för de fyra senaste kvartalen ur 10-Q (sätt `verifierad: true`), Intels senaste besked om 14A och de namngivna kundåtagandena, och ta med dem i signalen `Utgångsläge` (se del 1) – ingen egen signal.

## Signalen

- **Bolag:** `tsmc`.
- **Rubrik:** för kvartalssignalen `'4Q26: 2 nm i skede 3 ca 210 mdr NTD, före 3 nm (53 mdr); Intel Foundry externt 0,4 mdr USD'`, för en flytt `'A16 flyttad till 2027 – tre kvartal efter första beskedet'`, för en saknad nod `'A16 nämns inte i andra kvartalsrapporten i rad'`, för utmanarna `'Nvidia bekräftar volymprodukt på Intel 14A'`, `'Rykte: Apple lägger M-chip på Intel 18A-P'`, `'Intel Foundry: externa intäkter 1,2 mdr USD i 4Q26'`, `'Intel skjuter 14A till 2029'`.
- **Text:** fyra till sex meningar. Talen för den nya noden, föregående nod och 5 nm i samma skede (andel och belopp, och summan av de två senaste skedena), med kvartalen utskrivna. Vad TSMC sagt om nodplanen, med TSMC:s egna ord kort citerade när ordvalet spelar roll ("ready for production" mot "volume production"). Vilken tröskel som passerats eller ligger närmast, i klartext. I del 1 att beloppet är räknat på nettoomsättningen. I del 2 om uppgiften är bekräftad eller ett rykte, och vad den betyder för TSMC – inte för Intel eller Samsung.
- **Riktning:** `positiv` när den nya noden ligger före och planen håller, `negativ` när en tröskel passerats, `blandad` när talen och planen pekar åt olika håll, `neutral` när inget ändrats.
- **Viktig** (`viktig: true`): när och bara när nivån är `agera`.
- **Nyckel:** `tsmc-kvartal-<kvartalet, t.ex. 2026Q4>` för kvartalssignalen, `tsmc-nod-slapar-<kvartalet>`, `tsmc-plan-flytt-<nod>-<nya beskedet, t.ex. 2027>`, `tsmc-plan-saknas-<nod>-<tillfället, t.ex. 2026Q4 eller symposiet-2027>`, `tsmc-kund-<kund>-<konkurrent>-<nod>-<rykte|bekraftad>`, `tsmc-intel-extern-<kvartalet>`, `tsmc-intel-14a-<nya beskedet>`, `tsmc-terafab-14a-<datum>`, `tsmc-samsung-<vad>-<datum>`, och `tsmc-utgangslage` för första körningen.

Signalen beskriver vad som hänt och vad det kan betyda för processledningen. Aldrig ett råd om att köpa eller sälja, aldrig en målkurs och aldrig en sannolikhet.

## Skriver också

`bevakning/data/tsmc-noder.yaml`. Agenten uppdaterar **bara** `senaste_avlasning`, lägger till kvartal i `rampning`, lägger till besked och `senast_namnd` i `nodplan` (ett nytt besked läggs sist i nodens `besked` – inget tidigare besked ändras eller tas bort) lägger till under `utmanare` (kvartal, besked, kundåtaganden, yielduppgifter – inget tidigare tas bort) och sätter `utmanare.senaste_avlasning`, och lägger till en post sist i `historik`. Vid första körningen får den dessutom rätta och verifiera talen i `rampning` mot TSMC:s 6-K.

**`troskar`, `utmanare.troskar` och `konvention` ändras aldrig av agenten.** De är Louises (från början Erics) och ändras i en egen commit, före nästa körning. En tröskel får aldrig flyttas i samma körning som den prövas.
