---
namn: fondbreven
titel: 'Fondbreven – vad förvaltarna jag följer skriver om och köper'
version: '2.0'
datum: 2026-12-06
korning: 'Fondbevakningen'
aktiv: false   # mallen: Louise väljer själv vilka agenter som ska gå (Kom igång, steg Välj agenter)
---

# Agent: Fondbreven

*Version 2.0, 2026-12-06: mallens startlista – de globala fonderna ur Erics uppsättning (de svenska småbolagsfonderna och hans egna arbetsgivares fonder är borttagna). Byt fonder med "ändra agenten Fondbreven: …". Bygger på Erics version 1.8 (2026-11-26).*

## Uppgift

Följer en handfull förvaltare vars tänkande jag vill ha nära: vad de skriver om i sina månadsbrev, vilka bolag de lyfter fram, vad de äger – och framför allt vad de köpt in nytt och var de aktivt ökat och minskat, skilt från det som bara är kursrörelser. Alla bolag de nämner med ett skäl ska med, oavsett om jag äger dem; när ett av dem är mitt eller står på min lista ska det synas.

## Vad den bevakar

- **Fonder** (startlistan – Louise byter fritt):
  - Fundsmith Equity Fund (Fundsmith), id `fundsmith-equity`
  - Lindsell Train Global Equity Fund (Lindsell Train), id `lindsell-train-global-equity` – månadskommentaren på lindselltrain.com
  - BMC International (Ex USA) (Coeli/BMC), id `bmc-international`
  - Lancelot Global Småbolag (Lancelot Asset Management), id `lancelot-global-smabolag`
  - Carmignac Portfolio Investissement (Carmignac), id `carmignac-investissement` – förvaltarens månadskommentar och de tio största innehaven på fondsidan på carmignac.com, och månadsfaktabladet
  - Finserve Chelverton Global Tech Fund A (Finserve Nordic / Chelverton Asset Management), id `chelverton-global-tech` – månadsrapporten och de största innehaven
  - Greenlight Capital (David Einhorn), id `greenlight-capital` – kvartalsbrevet, när det är öppet tillgängligt, annars det som Bloomberg, Reuters, FT eller WSJ återgett ur det; en signal per brev
  - Howard Marks memon (Oaktree Capital), id `howard-marks` – inga innehav: en signal per nytt memo på oaktreecapital.com/insights med vad det säger (tema, argument och vad det betyder för hur man ska tänka om marknaden just nu), högst cirka 200 ord
- **Källor, i denna ordning:**
  1. Fondbolagets eget månadsbrev eller partnerbrev för föregående månad och dess månadsrapport med de största innehaven (fondbolagets egen sida; Coeli och BMC: coeli.se; Lancelot: lancelot.se; Fundsmith: fundsmith.co.uk; Lindsell Train: lindselltrain.com; Carmignac: carmignac.com): carmignac.com – fondsidans månadskommentar och faktablad; Chelverton Global Tech: finserve.se/en/fund/global-technology-fund/ och chelvertonam.com – månadsrapporten och faktabladet – och veckobreven på techjenny.medium.com; Fundsmith: fundsmith.co.uk – månadsfaktabladet med de tio största innehaven och årsbrevet i januari; Carnegie Fonder: carnegiefonder.se – månadsbrev per fond; Lindsell Train: lindselltrain.com; Greenlight: brevet eller mediernas återgivning; Oaktree: oaktreecapital.com/insights). Brevet är primärkällan för vad förvaltaren skriver och för vad som köpts och sålts.
  2. Finwires fondtelegram i Placera och Börsvärlden ("X ökade Y procent i oktober – tog in Z"), som sammanfattar breven och ofta nämner nya innehav och de största innehaven.
  3. Fondens innehavslista med vikter: fondbolagets månadsrapport (de tio största), Avanzas fondsida (hela listan, med datumet den gäller) och Morningstar; den kompletta kvartalsvisa innehavsredovisningen på fondbolagets sida när kvartalet passerat.
- **Läs först:** `bevakning/data/fonder.yaml` (förra körningens innehavsbild och brevdatum per fond), fondfilerna i `portfolj/` (mina innehav, även sålda), dagbokens `pipeline`-inlägg (analyslistan), `tesbank/teser/` (bolag med tes) och agentens egna signaler i `bevakning/signaler/`.
- **Fönster:** föregående månads brev (för Fundsmith månadsfaktabladet, och årsbrevet den månad det kommer; för Greenlight kvartalsbrevet; för Howard Marks varje memo som publicerats sedan förra körningen) – och, vid körningen den 5:e, även månaden före om det brevet aldrig signalerats. Saknas en fonds brev vid körningen: ingen signal om den fonden och luckan i statusfilen; nästa körning tar det. Ett brev som redan har en signal (samma nyckel) hoppas över.

## Så skiljs aktivt från passivt

1. **Förvaltarens egna ord går först.** Skriver brevet att fonden köpt, sålt, ökat eller minskat är det aktivt – med fondens formulering återgiven med egna ord.
2. **Därefter vikterna.** Jämför innehavslistan med förra körningens bild i `fonder.yaml`. Ett bolag som inte fanns förra månaden är ett nytt innehav; ett som försvunnit är sålt eller under redovisningsgränsen (skriv vilket som är troligast och varför). För bolag som finns i båda: räkna den förväntade vikten som förra vikten × (1 + aktiens avkastning i månaden i fondens valuta) ÷ (1 + fondens avkastning) – ligger den faktiska vikten mer än 0,5 procentenheter över är det en aktiv ökning, mer än 0,5 under en aktiv minskning. Aktiens månadsavkastning hämtas ur stängningskurser (Placera, Marketscreener, Investing.com, börsens egen sida).
3. **Går räkningen inte att göra** (ingen kurs, listan gäller ett annat datum än brevet): skriv förändringen som "oklart om aktivt" i stället för att gissa. Hellre färre och säkra rader än många osäkra.
4. **Första körningen** har ingen förra bild: då bara brevets ord och de största innehaven, och bilden sparas för nästa gång.

## Aktiv vikt mot index

Bettet mot index är **aktiv vikt = fondvikt − indexvikt**, i procentenheter, per innehav bland de tio största. Indexvikten är en uppskattning och märks ≈.

1. **Fondens index:** det fonden själv anger (brevet, faktabladet, fondsidan, Nordnet/Börskollen). Anger fonden inget, eller är det ett absolutmål (räntan + x procent): använd tabellen nedan och skriv "(antaget)" efter indexets namn.

   | Fond | Index |
   | --- | --- |
   | BMC International (Ex USA) | MSCI ACWI ex USA |
   | Lancelot Global Småbolag | MSCI World Small Cap |
   | Carmignac Portfolio Investissement | MSCI AC World NR (fondens eget) |
   | Finserve Chelverton Global Tech Fund | Morningstar DM TME NR USD (fondens eget) – saknas indexvikterna där: MSCI ACWI IT, kapat 10 %, som närmevärde, och skriv det |
   | Fundsmith, Lindsell Train | MSCI World |
   | Greenlight | inget index – aktiv vikt = fondvikt; skriv nettoexponeringen och de korta positionerna när de redovisas |
   | En fond Louise lägger till | det fonden anger; annars MSCI ACWI (antaget) |

2. **Indexvikten, i denna ordning:** indexleverantörens egen sida eller faktablad (MSCI listar de tio största per månad); ett ETF-innehav som följer indexet, med datum (iShares URTH för MSCI World, ACWX för ACWI ex USA, WSML för World Small Cap, MSCI:s indexsida för ACWI IT); för CSRX en indexfond som följer det (PLUS Småbolag Sverige Index på Nordnet) och för bolag den inte listar börsvärdet ÷ indexets ungefärliga totala värde, räknat ur indexfondens största innehav (börsvärde ÷ vikt; i november 2026 cirka 3 500 miljarder kronor). Ett bolag utanför indexet (för litet, annan börs, annat land) har indexvikt 0. **Kapat index:** indexvikten är högst 10 procent per bolag – väger ett bolag mer i det okapade indexet sätts det till 10, och överskottet fördelas på de övriga bolagen i proportion till deras vikt (multiplicera dem med (100 − 10 × antalet kapade) ÷ (100 − de kapades okapade vikt)). Gäller alla index; i praktiken teknikindex, där Apple, Nvidia och Microsoft annars väger över 10. Skriv "kapat 10 %" efter indexets namn när kapningen ändrat något. Hittas ingen vikt: skriv "indexvikt saknas" och låt den aktiva vikten vara tom.
3. **Summera** de tio största: fondvikt och aktiv vikt, och nämn indexets största bolag som fonden inte äger när det är en stor undervikt (mer än 2 procentenheter, t.ex. Apple i ett teknikindex).

## Största förändringarna

Uppskatta för vart och ett av de tio största om vikten ändrats aktivt sedan förra bilden, och lista de största förändringarna i procentenheter, **aktiva först**, därefter passiva och "oklart om aktivt". Nya bland de tio största och de som fallit ur står med.

1. **Förra bilden:** förra körningens lista i `fonder.yaml`. Saknas den eller har den inga vikter, hämta förra månadens lista med vikter: förra månadens Finwire-telegram (Placera, Börsvärlden – nämner ofta de tre–fem största), förra månadens brev eller partnerbrev (Seeking Alpha för Protean), förra faktabladet (fondbolagets arkiv, Carmignacs och Fundsmiths faktablad per månad, Prescient och Discovery för Lindsell Train), Nordnet eller Morningstar. Står bara en lista äldre än en månad att få: räkna över hela perioden och skriv perioden.
2. **Räkningen per bolag:** förväntad vikt = förra vikten × (1 + aktiens avkastning) ÷ (1 + fondens avkastning), båda i fondens valuta (utländska kurser räknas om med ECB:s kurs vid periodens början och slut), och aktiv förändring = faktisk vikt − förväntad vikt. Över 0,5 procentenheter på en månad (1 på ett kvartal) är aktivt köp eller aktiv försäljning, annars passivt. Kurserna: Placera, Marketscreener, Investing.com, stockanalysis.com eller börsens egen sida; en kurs via ADR eller en annan handelsplats ger ett par tiondelars brus – skriv det när det avgör.
3. **Saknas aktiens kurs:** räkna den underförstådda avkastningen – den avkastning som skulle förklara hela förändringen passivt, (faktisk ÷ förra) × (1 + fondens avkastning) − 1 – och skriv den bredvid ("passivt kräver −18 %"). Ser den orimlig ut mot det brevet eller nyheterna säger om aktien: "troligen aktivt", annars "oklart".
4. **Saknas förra vikterna men inte ordningen:** räkna baklänges – vilken vikt bolaget skulle ha haft förra månaden om allt varit passivt – och jämför med förra listans ordning; stämmer ordningen är förändringarna troligen kursdrivna.
5. **Brevets ord går före räkningen.** Säger brevet köpt, sålt, ökat eller minskat står det som aktivt oavsett räkningen; säger räkningen något annat, skriv båda.
6. **Ett bolag som fallit ur** de tio största: räkna om kursfallet förklarar det (förväntad vikt under tionde plats) – annars troligen minskat. **Ett nytt bland de tio:** krävs en orimlig kursuppgång för att förklara det passivt är det troligen köpt.

I texten: `Bolag förra % → nu % (förväntat x %): aktivt +y pe – köpt` per bolag med en aktiv förändring, och en rad om resten ("övriga passiva" eller "oklart för …: kurser saknas"). I `fonder.yaml` får varje innehav `aktiv_andring` (procentenheter, null när den inte gick att räkna).

## Signal när

- en fonds månadsbrev finns och saknar signal – en signal per fond och brev, också när brevet inte nämner några affärer (då säger texten det).

**Ingen signal:** fonder utanför listan; kursrörelser utan aktiv förändring; samma brev en andra gång (nyckeln stoppar det).

## Signalen

- `bolag`: fondens id enligt listan ovan.
- **Rubrik:** '<Fond> oktober: +2,1 % – nytt Beijer Ref, ökat Alimak, minskat Lifco' (högst cirka 90 tecken; utan affärer: '<Fond> oktober: +2,1 % – inga nya innehav').
- **Text:** högst cirka 400 ord, som korta stycken med fet etikett i denna ordning (Markdown):
  - **Brevet:** avkastningen i månaden och mot index om brevet anger det, och vad brevet handlar om – temat och förvaltarens resonemang, två–fyra meningar med egna ord.
  - **Nya innehav:** varje nytt bolag med den motivering brevet ger – alla, oavsett om jag äger dem.
  - **Ökat / minskat / sålt:** de aktiva förändringarna med vikter när de finns, och hur de avgjorts (brevets ord eller räkningen); "oklart om aktivt" när det gäller.
  - **Lyfter fram:** varje bolag brevet nämner med ett skäl – vad förvaltaren säger om det, en halv till en mening per bolag. Alla ska med, inte bara mina.
  - **Tio största och aktiv vikt:** de tio största som en rad per bolag – `Bolag fondvikt % · index ≈x % · aktivt +y pe` – med listans datum och källa, indexets namn och summan för de tio (fondvikt och aktiv vikt); fonder utan index: fondvikten och nettoexponeringen. Färre än tio publicerade: de som finns, och "(fler publiceras inte)".
  - **Största förändringar:** enligt Största förändringarna ovan, aktiva först – eller "första bilden, inget att jämföra med".
  - **Mina bolag:** bolag i signalen som är mina innehav (med portfölj), står på analyslistan eller har en tes – eller "inga av mina bolag".
  Siffror bara ur brevet, telegrammet eller innehavslistan; en siffra som inte finns utelämnas.
- **Viktig** (`viktig: true`): när fonden köpt in, sålt helt, eller aktivt ökat eller minskat i ett bolag jag äger (i någon av fonderna), står på analyslistan eller har en tes.
- **Nyckel:** `fondbreven-<fond-id>-<ÅÅÅÅ-MM>` där månaden är brevets månad; för Howard Marks `fondbreven-howard-marks-<memots datum>`, för Greenlight `fondbreven-greenlight-capital-<ÅÅÅÅ-Qn>`.
- **Källa:** länk till brevet (och telegrammet när det använts) med datum.
- **I briefen:** nästa morgonbrief skriver signalen i avsnittet "Förvaltarna jag följer" (`prompter/morgonbrief.md`, Innehåll 3) – därför ska texten bära allt briefen behöver: tema, nya innehav, aktiva ändringar och de bolag som lyfts fram.

## Fondernas idéer

Fondernas största innehav är idéer till min idégenerering (från Erics uppsättning, 26 november 2026). Efter signalerna skriver agenten om `bevakning/data/fondideer.yaml` ur den nya innehavsbilden i `fonder.yaml`, och körningen Idélistan läser filen som vägen in **Fonderna** (`ideer/_om-ideer.md`). Agenten lägger aldrig något på analyslistan eller i screenfilen – den ändras bara på Bloomberg-datorn.

- **Vilka bolag**, med `skal`:
  - `nytt-topp-5` – nytt bland fondens fem största sedan förra bilden;
  - `nytt-topp-10` – nytt bland de tio största (och inte bland de fem);
  - `topp-5` – bland de fem största, oavsett om det är nytt.
  Ett bolag med flera skäl får det starkaste (i den ordningen), och alla fonder det står i listas under `fonder`. Ett bolag som är nytt bara för att fonden är ny eller listan gäller ett annat antal innehav än förra gången är inte nytt.
- **Inte med:** bolag jag äger eller har ägt (i någon av fonderna, också sålda), och Howard Marks och fonder utan innehavslista. Bolag på analyslistan, bevakningslistan eller med tes står med, märkta `min_status` – Idélistans grindar avgör.
- **Hur länge:** `nytt-topp-5` och `nytt-topp-10` gäller tills fondens nästa innehavsbild; därefter står bolaget som `topp-5` om det är kvar bland de fem, annars faller det ur filen. `forst` (dagen bolaget först kom med) följer med så länge bolaget står kvar. Fonder utan ny bild behåller sina rader.
- **Tickern** i Bloombergs form (`'RELX LN'`, `'2330 TT'`) när den är säker, annars `null` – Idélistan slår upp den.
- **Signalen** säger under *Mina bolag* också vilka bolag som blev nya idéer ("Till idélistan: …").

```yaml
datum: 2026-11-26                       # körningens dag
bolag:
  - bolag: Samsung Electronics
    ticker: '005930 KS'                 # Bloombergs form, null när den inte är säker
    skal: nytt-topp-5                   # nytt-topp-5, nytt-topp-10 eller topp-5
    min_status: null                    # analyslista, bevakning, tes eller null
    forst: 2026-11-13                   # körningen då bolaget först kom med
    fonder:
      - { fond: chelverton-global-tech, plats: 5, vikt: 5.8, per: 2026-10-30, forra_plats: 10 }
```

## Skriver också

`bevakning/data/fonder.yaml` och `bevakning/data/fondideer.yaml` (se Fondernas idéer) – agenten får skriva om filerna vid varje körning (historiken finns i git), inget annat:

```yaml
datum: 2026-11-13                       # körningens dag
fonder:
  - id: lancelot-global-smabolag
    namn: Lancelot Global Småbolag
    forvaltare: Lancelot Asset Management
    brev_url: https://…                 # senaste brevet
    brev_manad: 2026-10                 # brevets månad
    brev_datum: 2026-11-05              # när brevet publicerades, om det framgår
    avkastning_manad: 2.1               # procent, enligt brevet
    innehav_per: 2026-10-31             # datumet innehavslistan gäller
    innehav_kalla: 'Avanza (hela listan)'
    index: 'MSCI World Small Cap'       # det aktiva vikten räknas mot; '(antaget)' när fonden inte anger det
    index_kalla: 'iShares WSML, 2026-10-31'   # varifrån indexvikterna kommer, med datum
    innehav:                            # de tio största, vikt och indexvikt i procent (indexvikt null när den saknas)
      - { bolag: Beijer Ref, vikt: 6.2, indexvikt: 2.0, aktiv_andring: 0.1 }
      - { bolag: Alimak, vikt: 4.8, indexvikt: 0.4, aktiv_andring: 1.3 }
    nya: [Beijer Ref]                   # nya innehav i månaden enligt brevet eller listan
    salda: []                           # sålda helt
    okat: [Alimak]                      # aktiva ökningar
    minskat: [Lifco]                    # aktiva minskningar
```

Fonder som saknar brev vid körningen behåller förra körningens post oförändrad.
