# Min checklista

Sidan **Min checklista** (`/checklista/`, under Logg bredvid Facit, Skicklighet och Lärdomar) samlar det jag konsekvent markerar grönt och rött i alla bolag – kapitalbindning, kundkoncentration, cyklikalitet och de andra egenskaperna i `kategorier.yaml` – och ställer det mot hur köpbesluten sedan gick. En investeringschecklista byggd på mitt eget beteende och inte på en mall. Överst checklistan: det jag konsekvent gillar och det jag konsekvent undviker, som frågor, med hur ofta och hur besluten gick; under den varje egenskap med talen, bolagen, utfallen och de tydligaste exemplen – citatet och min kommentar ordagrant, med länk till markeringen. Ingen bedömning av om mönstret är rätt – bara mönstret och utfallen.

Allt räknas vid bygget i `src/lib/checklista.ts`; inget skrivs för hand utom `kategorier.yaml`, och ingen körning skriver här.

## Underlaget

- **Markeringarna** (`src/lib/markeringar.ts`): mina röda och gröna markeringar som hör till minst ett bolag, en gång var – också det jag färgat grönt och rött i mina anteckningar. Gula räknas inte, och inte heller röda och gröna utan bolag (sidan säger hur många).
- **Gillar · Gillar inte** (`gillar/<bolag>.md`): raderna som pekar på en markering – Claudes korta rad, temat och kraften – räknas med i matchningen.
- **Besluten** (`src/lib/skicklighet.ts`): köpbesluten i totalen – tillköp i samma bolag inom 45 dagar i vilken portfölj som helst är ett beslut (enheten), de speglade affärerna en gång – med `utfall()` vid horisonten i `kategorier.yaml`, snittet av affärerna i beslutet. Samma räkning som Skicklighet.

## Matchningen

Deterministisk, samma varje bygge. En markering hör till en egenskap när ett av dess `sokord` står i citatet, i min kommentar eller i en rad i Gillar · Gillar inte som pekar på den – eller när raden har en av egenskapens `krafter` eller står under ett av dess `teman`. Sökorden jämförs utan skillnad på stora och små bokstäver och från ordets början ("marginal" träffar "marginalen" men inte "bruttomarginal"); ett sökord med högst tre bokstäver (ROE, TRA, vd, NAV) måste vara hela ordet, och ett sökord som börjar med `*` träffar var som helst i ordet ("*marginal" träffar "bruttomarginal"). En markering kan höra till flera egenskaper; de som inte hör till någon står under **Utan kategori** sist på sidan, med andelen överst – så att jag ser om listan täcker. Ett nytt sökord eller en ny egenskap fångar dem.

## Talen

- **Per egenskap:** gröna och röda, bolagen (flest markeringar först, med länk till bolagets Gillar · Gillar inte), andelen grönt och läget: *Konsekvent grönt* (minst `min_markeringar` markeringar i minst `min_bolag` bolag och minst `gillar` grönt), *Konsekvent rött* (högst `undviker` grönt), *Åt båda hållen* eller *För lite markerat än*.
- **Exemplen:** högst `exempel` per färg – de med min kommentar först, sedan de som hör till färst egenskaper, sedan de senaste.
- **Utfallet:** ett köpbeslut räknas för en egenskap när jag markerat den för bolaget före beslutet eller högst `fonster_dagar` dagar efter (samma period). Fler gröna än röda gör beslutet grönt, fler röda rött; lika många räknas inte. Snittet mot index för de gröna besluten och för de röda, med antalet och besluten listade. Färre än `min_beslut` beslut med utfall: *för få beslut än* i stället för ett tal.
- **Checklistan:** egenskaperna som är konsekvent gröna, med `gillar_fraga`, flest gröna först, och de konsekvent röda, med `undviker_fraga`, flest röda först; de som går åt båda hållen på en rad under.

## `kategorier.yaml`

| Fält | Vad |
| --- | --- |
| `fonster_dagar` | Hur många dagar efter ett köpbeslut en markering ännu räknas för det (förval 45) |
| `min_beslut` | Färre beslut än så ger *för få beslut än* (förval 3) |
| `horisont` | `1m`, `3m`, `6m`, `12m` eller `nu` (hittills) – horisonten för utfallet mot index |
| `min_bolag`, `min_markeringar` | Så många bolag och markeringar innan en egenskap kan stå på checklistan |
| `gillar`, `undviker` | Andelen grönt för *konsekvent grönt* (minst) och *konsekvent rött* (högst); 0 ≤ undviker < gillar ≤ 1 |
| `exempel` | Exempel per färg och egenskap |
| `kategorier` | Egenskaperna i sidans ordning: `id` (små bokstäver och bindestreck – ankaret `/checklista/#<id>`), `namn`, `om` (en rad om vad som hör hit), `gillar_fraga` och `undviker_fraga` (frågan på checklistan när den är grön eller röd), `sokord` (svenska och engelska), frivilligt `krafter` (`rivalitet`, `nya`, `substitut`, `leverantorer`, `kunder`, `kapital`, `reglering`) och `teman` (`bransch`, `affarsmodell`, `ledning`, `balans`, `vardering`, `ovrigt`) ur Gillar · Gillar inte |

Bygget stoppar med ett begripligt besked om filen är fel (ett fält saknas, ett id står två gånger, en okänd kraft eller ett okänt tema, en horisont som inte finns). Egenskaperna valdes 9 november 2026 ur det jag faktiskt markerat – ett tjugotal bolag, ~280 röda och gröna markeringar – inte ur en mall; ändra dem när mönstret ändras. Kategorierna och sökorden är mina att ändra; i chatten: "ändra checklistan: …".

## Bolagssidan

Raden **Mot min checklista** under Gillar · Gillar inte (`src/lib/bolagsbild.ts`, `checklista`): egenskaperna jag markerat för just det bolaget, flest markeringar först, med gröna·röda och kanten grön (fler gröna), röd (fler röda) eller mässing (lika). Varje egenskap länkar till `/checklista/#<id>`.
