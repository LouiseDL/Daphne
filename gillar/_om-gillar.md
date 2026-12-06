# Gillar · Gillar inte

När jag läser markerar jag det jag gillar i grönt och det jag inte gillar i rött – i förstudierna, analyserna, briefer och brev, rapportsäsongen, sparringen, mötena, rapporterna på sajten och i PDF:erna i Drive-mappen Rapporter – och i mina anteckningar färgar jag det grönt och rött. Blocket **Gillar · Gillar inte** på bolagssidan (`/bolag/<bolag>/#gillar`, under Läget i mitt huvud) samlar de markeringarna om ett bolag i de breda penseldragen: kontentan med mina egna ord, den största uppsidan och den största risken, och per tema det jag gillar och det jag inte gillar – med Porters fem krafter under Bransch och konkurrens och de teman jag inte markerat något i som luckor. Gula markeringar räknas inte.

En fil per bolag, `gillar/<bolag>.md`, skriven av körningen Bolagsläget varje kväll 22.13 (`prompter/bolagslaget.md`, del C) för bolagen i kön `dist/bolag/gillar.json`: bolag med minst tre röda och gröna markeringar som saknar blocket, och bolag där markeringarna ändrats sedan det skrevs (en ny markering, en borttagen, en ny färg eller kommentar, ett annat bolag) – signaturen i kön stämmer då inte längre. Högst tolv bolag per körning. I chatten: "skriv gillar för <bolag>".

Raderna är Claudes sortering och korta sammanfattning av markeringarna – bara markeringarna, inte tesen eller analyserna. Varje rad pekar på markeringarna den bygger på; sajten lägger till länkarna till dem, mina kommentarer ordagrant under raden och talen per tema (`src/lib/gillar.ts`, `src/components/GillarBlock.astro`). Filen skrivs över varje gång; de tidigare versionerna finns i git. Kontrollen (`scripts/kontroll.py`, `kontrollera_gillar`) stoppar ett block där en rad saknar markering, ett id inte finns, en grön markering står under Gillar inte eller en röd under Gillar, en markering står två gånger eller kontentan inte står ordagrant i min kommentar.


## Fälten

Allt står i YAML-huvudet; texten under det visas inte.

| Fält | Vad |
| --- | --- |
| `bolag` | Bolagets id |
| `datum` | Dagen blocket skrevs |
| `underlag_till` | Den senast ändrade markeringen som räknades med (`senast` i kön, ISO-tid) |
| `signatur` | Signaturen för bolagets röda och gröna markeringar ur kön – stämmer den inte längre skrivs blocket om |
| `markeringar` | Antalet röda och gröna markeringar när blocket skrevs |
| `version` | Bolagslägespromptens version |
| `kontentan` | Bara när jag själv skrivit en sammanfattande slutsats i en kommentar: `text` (min kommentar ordagrant, eller en hel mening ur den) och `markering` (dess id) |
| `uppsida`, `risk` | Den största uppsidan (ur de gröna) och den största risken (ur de röda): `text` – en mening – och `markeringar` (id) |
| `teman` | Per tema – `bransch`, `affarsmodell`, `ledning`, `balans`, `vardering`, `ovrigt` – listorna `gillar` (gröna) och `gillar_inte` (röda): rader med `text`, `markeringar` (id, minst ett) och under `bransch` frivilligt `kraft` (`rivalitet`, `nya`, `substitut`, `leverantorer`, `kunder`, `kapital`, `reglering`). Ett tema utan markeringar utelämnas och visas som en lucka |
| `iakttagelse` | Claudes iakttagelse om mönstret, en mening |
| `utanfor` | Röda och gröna markeringar som inte hör hit (om ett annat bolag): `markering` och `skal` |

Varje röd och grön markering om bolaget står på exakt en rad – eller under `utanfor`. En markering som tillkommit sedan blocket skrevs visas under blocket tills det skrivits om.

<!-- Flyttat ur CLAUDE.md – början -->

## Var det ligger och hur det hänger ihop

### `gillar/<bolag>.md`, `src/lib/gillar.ts`, `src/components/GillarBlock.astro`

Gillar · Gillar inte – mina röda (gillar inte) och gröna (gillar) markeringar om ett bolag sorterade per tema, under Läget på bolagssidan (`prompter/bolagslaget.md` del C, kön `dist/bolag/gillar.json`): bara ett YAML-huvud med `bolag`, `datum`, `underlag_till`, `signatur` (signaturen för bolagets röda och gröna markeringar ur kön – stämmer den inte längre skrivs blocket om), `markeringar`, `version`, `kontentan` (bara min egen kommentar ordagrant, med markeringens id), `uppsida` och `risk` (en mening var), `teman` (`bransch`, `affarsmodell`, `ledning`, `balans`, `vardering`, `ovrigt` – listorna `gillar` och `gillar_inte` med raderna: `text`, `markeringar` och under `bransch` frivilligt `kraft` för Porters fem krafter), `iakttagelse` och `utanfor`. Claudes sortering och korta rader – bara markeringarna, gula räknas inte; sajten lägger till länkarna, mina kommentarer ordagrant och talen. Varje röd och grön markering står på exakt en rad (grön under `gillar`, röd under `gillar_inte`) eller under `utanfor`; kontrollen (`kontrollera_gillar`) stoppar annat och en kontentan som inte står ordagrant i min kommentar. Skrivs över av körningen; historiken finns i git. `gillar/_om-gillar.md`.

<!-- Flyttat ur CLAUDE.md – slut -->
