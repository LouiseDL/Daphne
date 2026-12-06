# Uppladdade transaktioner

En fil per uppladdning, `ÅÅÅÅ-MM-DD-HHMM.yaml`, sparad av sajten när Louise laddar upp depåns transaktionslista på `/transaktioner/` (Workern, `POST /api/transaktioner`). Filerna ändras aldrig – en rättelse laddas upp på nytt, och står samma affär (samma `id`) i en senare uppladdning gäller den senaste.

Fält: `uppladdad`, `kalla` (filnamnet eller "inklistrat"), `antal`, `period` (`fran` och `till` – perioden listan täcker: datumen i filnamnet när det har två, annars listans första och sista rad; Transaktionspåminnelsen räknar depån som avstämd till `till`, så en lista utan nya affärer sparas också, med `antal: 0`), och `affarer` – varje affär med `id` (`ÅÅÅÅ-MM-DD-bolag`, andra portföljer med portföljen sist: `ÅÅÅÅ-MM-DD-bolag-fond2`, `ÅÅÅÅ-MM-DD-bolag-fond3`; samma id som posten får i Beslutsloggen), `datum`, `bolag` (bolagets id i portföljfilerna), `namn`, `portfolj` (`fond1`, `fond2` eller `fond3`), `typ` (`kop`/`salj`), `antal`, `kurs`, `valuta`, och ibland `belopp`, `konto` (kontots namn, aldrig ett kontonummer – Workern sparar inte ett värde med fyra siffror i rad), `not` ("2 avslut sammanslagna till en affär").

Flödet: sajten läser listan i webbläsaren, gissar kolumnerna (Avanza, Nordnet, celler ur Excel), matchar bolagen mot innehaven och visar en förhandsgranskning. Hela listan sparas – också affärer som redan står i Beslutsloggen, så att sidan Transaktioner visar depåns historik – men bara de nya hamnar i kön. De sparade affärerna hamnar i kön "Skriv motiveringarna" (`/dagbok/skriv/?beslut=<id>&ko=1`) – direkt, utan att vänta på bygget – där Louise skriver varför, en i taget; inlägget får `avser_beslut: <id>`. Veckokörningen för in affärerna i Beslutsloggen: med dagbokens text som motivering när den finns, annars med `motivering: '–'` och en `motivering_not` om uppladdningen (prompter/veckobrev.md, källa 3 b och 2 f).

<!-- Flyttat ur CLAUDE.md – början -->

## När Louise skriver i chatten

### "läs in transaktionerna" (med en bifogad transaktionslista)

Samma sak som uppladdningen på sajten, fast i chatten: läs filen, matcha bolagen mot portföljfilerna (fråga om ett bolag inte hittas eller om portföljen inte framgår), slå ihop avslut samma dag till en affär med snittkurs, hoppa över det som redan står i `transaktioner/` (det som redan står i Beslutsloggen sparas också – sidan Transaktioner visar depåns historik – men förs inte in igen), och spara en fil `transaktioner/ÅÅÅÅ-MM-DD-HHMM.yaml` med fälten i `transaktioner/_om-transaktioner.md`. Visa tabellen i chatten. Kontrollen, commit "Transaktioner ÅÅÅÅ-MM-DD: N affärer" och push – sedan skriver Louise motiveringarna på sajten (`/dagbok/skriv/?beslut=<id>&ko=1`).

## Var det ligger och hur det hänger ihop

### `transaktioner/ÅÅÅÅ-MM-DD-HHMM.yaml`

Uppladdade transaktionslistor, sparade av sajten (`/transaktioner/`, Workern `POST /api/transaktioner`): `affarer` med `id` (ÅÅÅÅ-MM-DD-bolag, fondens id sist när det behövs), datum, bolag, portfölj, typ, antal, kurs, och `period` (`fran`/`till` – hur långt listan täcker; en lista utan nya affärer sparas med `antal: 0`). Ändras aldrig. Hela listan sparas, också affärer som redan står i Beslutsloggen; sajten ber om motiveringen bara för dem som inte gör det (`?beslut=<id>&ko=1`); veckokörningen för in dem i loggen – med dagbokens text när den finns, annars `motivering: '–'` (`prompter/veckobrev.md`, 3 b). `_om-transaktioner.md` beskriver fälten.

<!-- Flyttat ur CLAUDE.md – slut -->
