# Kurserna

Stängningskurserna per handelsdag, kursjobbet och kurshistoriken.

<!-- Flyttat ur CLAUDE.md – början -->

## När Louise skriver i chatten

### "kör kursjobbet" (ev. "för ÅÅÅÅ-MM-DD", "provkör kursjobbet", "bara kalendern", "bara årsrapporterna", "kurshistorik från ÅÅÅÅ-MM-DD")

Starta arbetsflödet Kurser i GitHub (`gh workflow run kurser.yml`, med `-f datum=ÅÅÅÅ-MM-DD`, `-f provkorning=true`, `-f delar=kurser,kalender,agarflode,nyckeltal,arsrapporter,likviditet,bevakningslista,avfardade,ideer` eller `-f historik_fran=ÅÅÅÅ-MM-DD` – utan fält: senaste handelsdagen och alla delar), vänta tills körningen är klar och visa dess sammanfattning – notiserna "Kursjobbet" (`gh api repos/{owner}/{repo}/check-runs/<jobbets id>/annotations`; loggarna går inte att hämta härifrån). Ändra aldrig jobbets kurser, utdelningar eller ägarflöde för hand.

### "kör kurshistoriken" (ev. "från ÅÅÅÅ-MM-DD", "bara <id>", "provkör")

Starta arbetsflödet Kurshistorik (`gh api -X POST repos/{owner}/{repo}/actions/workflows/kurshistorik.yml/dispatches -f ref=main`, med `-f 'inputs[fran]=…'`, `inputs[till]`, `inputs[bara]` eller `-F 'inputs[provkorning]=true'`) och visa notisen "Kurshistorik". Den fyller i saknade poster i befintliga kursfiler ur Yahoo Finance för bolagen och indexen i `scripts/kurser_komplettera.yaml` och skriver aldrig över något. Nya bolag läggs till i den filen.

## Var det ligger och hur det hänger ihop

### `kurser/ÅÅÅÅ-MM-DD.yaml`

Stängningskurser per handelsdag (lokal valuta), valutor i kronor och jämförelseindexen. Kursjobbet skriver innehavens kurser (alla portföljerna) ur Börsdata – eller, utan Börsdata, ur Yahoo Finance (nedan) – och valutorna ur ECB; morgonbriefen fyller i det som saknas och ändrar aldrig jobbets värden. Sajten räknar portföljerna mot index, avståndet till kursnivåerna och kursgraferna ur dem.

### `scripts/kurser_borsdata.py`, `.github/workflows/kurser.yml`

Kursjobbet: körs i GitHub vardagar 16.35, 22.50 och 05.40 (sommartid en timme senare) och committar själv kurserna, rapportkalendern, utdelningarna, ägarflödet, nyckeltalen, årsrapporterna för DCF:n, likviditeten för Portföljsimulering, bevakningslistans siffror och rapporter (rapportdagarna och stängningarna kring dem, `bevakning/data/bevakningsrapporter.yaml`) och de avfärdade bolagens kurser sedan nejet mot index (`bevakning/data/avfardade.yaml`, delen `avfardade`, sedan 16 november 2026) och idégenereringens bolag sedan körningen (`bevakning/data/ideer.yaml`, delen `ideer`, sedan 24 november 2026) ur Börsdata. `scripts/kurser_borsdata.yaml`: portföljerna som hämtas (de tre fonderna), Börsdatas id för varje innehav, bolagen utanför portföljerna som DCF:n följer (`dcf`) och tickrarna för bolagen på analyslistan (`analyslista`, sedan 6 november 2026 – deras siffror hamnar med bevakningslistans). Nyckeln är hemligheten `BORSDATA_API_KEY` i repots inställningar på GitHub.

<!-- Flyttat ur CLAUDE.md – slut -->

## Kursnivåer och utveckling (ur CLAUDE.md)

Kursnivåer och utveckling: sajten räknar dem ur `kurser/` och `tesbank/kursnivaer.yaml`. Portföljernas utveckling är en uppskattning (vikterna räknade bakåt med kurserna) och skrivs inte in i briefer eller brev – där gäller fortfarande att ingen portföljutveckling anges om Louise inte lämnat siffrorna.

## Börsdata först, Yahoo Finance för resten (sedan 6 december 2026)

Med hemligheten `BORSDATA_API_KEY` i GitHub hämtar kursjobbet allt ur Börsdata, och efteråt fyller `scripts/kurser_gratis.py` i det Börsdata saknar (Tokyo, Taiwan, Sydkorea, MSCI ACWI) – bara poster som saknas, inget skrivs över. Utan nyckeln hämtar kursjobbet kurserna gratis: `scripts/kurser_gratis.py` tar stängningskursen för varje innehav i portföljfilerna ur Yahoo Finance (fältet `ticker` är Yahoo-tickern, t.ex. `TSM`, `IBE.MC`, `8630.T`, `NG.L`), valutorna ur ECB och MSCI ACWI som `MSCI ACWI USD` med ETF:en ACWI som närmevärde (MSCI:s egen serie finns inte gratis). Jobbet skapar kursfilen om den saknas och skriver aldrig över en befintlig post. Det som Börsdata-jobbet dessutom gör – rapportkalendern, utdelningarna, ägarflödet, nyckeltalen, årsrapporterna, likviditeten och bevakningslistans siffror – görs inte utan Börsdata; sidorna som bygger på dem visar då inga tal, och morgonbriefen söker fram rapportdagar och konsensus på webben.

Börsdata kopplas in genom att nyckeln läggs som hemligheten `BORSDATA_API_KEY` i repots inställningar på GitHub (Settings → Secrets and variables → Actions) – arbetsflödet byter då av sig självt. Nyckeln skrivs aldrig i chatten eller i repot.
