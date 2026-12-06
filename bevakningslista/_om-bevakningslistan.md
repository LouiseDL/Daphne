# Bevakningslistan – fälten

Bolag jag följer utan att äga dem: peers, kunder och leverantörer till innehaven, de indextunga bolagen i
jämförelseindexen, bolag jag träffar och bolag som väntar på ett läge. Sidan är `/bevakningslista/` (menyn Bolag);
logiken står i `src/lib/bevakningslista.ts` och kursjobbets siffror i `bevakning/data/bevakningslista.yaml`.

## Var listan kommer ifrån

1. **Startlistan** – `bevakningslista/lista.yaml`, Claudes utkast 4 november 2026: peerna i portföljfilernas `drivare`
   (bara noterade bolag som inte själva är innehav) och de indextunga bolagen som inte ägs. En rad per bolag.
   Utökad 5 december 2026 (`kalla: kluster`, med `datum` och en `not`): peers till de ägda innehaven som saknade
   bevakade bolag, datacenteroperatörerna som kunder och en nyckelpeer (`niva: noga`) per innehav.
2. **Chatten** – "bevaka Bufab – möte: …": Claude skriver aldrig i dagboken, så bolaget blir en rad i startlistan med
   `kalla: chatten`, `datum` och `varfor` – mina ord ordagrant.
3. **Dagboken** – det jag sparar med knappen **Bevaka** (bolagssidan, Bevakningslistan, förstudierna): ett inlägg av
   typen `bevakningslista` per ändring. Det senaste inlägget per bolag gäller, före startlistan. En borttagning är ett
   inlägg med `borttagen: true` – raden i startlistan står kvar men bolaget visas under Borttagna.

Ett bolag som köps till en portfölj står kvar som koppling men räknas som innehav (det följs redan).

## Fälten (startlistan och inläggen)

| Fält | Innehåll |
| --- | --- |
| `id` / `bolag` | Bolagets id – samma som på bolagssidan (`/bolag/<id>/`); för ett nytt bolag namnet i gemener med bindestreck. |
| `namn` | Namnet som det visas. |
| `ticker` | Yahoo Finance-tickern (`HEBA-B.ST`, `ADT`, `SIE.DE`) – kursjobbet letar upp bolaget i Börsdata med den. |
| `roll` | `peer`, `kund`, `leverantor`, `index` (indextung), `tema` (tes eller indikator), `mote` (bolag jag träffar utan annan koppling) eller `lage` (väntar på ett läge). |
| `till` | Vad rollen pekar på: innehavens id (peer, kund, leverantör), indexet (`msci-acwi`, `omxspi`) eller tesen. Ett bolag kan peka på flera och står då under vart och ett på sidan. |
| `niva` | `folj` (förval: kursen, rapportdagen och kursreaktionen – inga att-göra; rapporterna hämtas och står i tabellen Rapporter, märkta bevakning) eller `noga` (dessutom nyckelpeer ◆ i morgonbriefen, där rapporter, vinstvarningar och bud alltid tas upp med read-across mot innehavet). |
| texten / `varfor` / `not` | Varför – mina ord i inlägget (eller `varfor` på en rad jag lagt till i chatten). Annars står bara varifrån raden kommer (`kalla: drivare` eller `index`) och ibland en `not` ur drivare. |
| `utan_ord` | Workern skrev texten (bara rollen eller nivån ändrad, eller en borttagning utan kommentar) – varför står då kvar från förra inlägget med mina ord. |

## Klustren (`kluster.yaml`, sedan 5 december 2026)

Grupper av bolag med samma ekonomi – innehaven och bolagen på listan – att jämföra på värdering, tillväxt och ROIC.
Sidan visar dem under **Visa som: Kluster** (`/bevakningslista/?visa=kluster`, ett kluster `#k-<id>`), och bolagssidan
visar vilka kluster bolaget står i. Logiken i `src/lib/kluster.ts` (`klusterfil()`, `klusterFor()`).

| Fält | Innehåll |
| --- | --- |
| `grupper` | Rubrikerna på sidan: `id` och `namn`. |
| `kluster.<id>.namn` / `grupp` | Klustrets namn och gruppen det står under. |
| `faktor` | Faktorn i Portföljkonstruktion (`konstruktion/regler.yaml`) klustret hänger på – så att klustret och faktorn inte blir två system som säger samma sak. |
| `fraga` / `indikator` | Frågan som avgör klustret och vad den följs med (Tesvaktens serier där de finns). |
| `graf` | `false` där P/E och ROIC inte säger något (banker, kredit, fastigheter, investmentbolag) – då ritas ingen graf. |
| `bolag` | Bolagens id – innehaven och bolagen på listan. Ett bolag står i högst två kluster; ett bolag som varken ägs eller står på listan visas inte (sålt eller borttaget). |

Exponeringen per portfölj är summan av innehavens vikter i klustret – ett innehav i två kluster räknas i båda.
**Tillväxten** i klustren och tabellen är vinst per aktie, tillväxt per år de kommande två åren, bara på konsensus
(Bloombergs estimat för räkenskapsår 3 mot räkenskapsår 1, `epsTvaAr()` i `src/lib/kluster.ts`) – aldrig ett estimat mot ett
utfall, eftersom konsensus ofta är justerade siffror och Bloombergs historik rapporterade. Grafen
kvalitet + tillväxt använder försäljningen på samma sätt. **Kluster med fler än åtta bolag** har dessutom grafen
FCF-yield mot vinsttillväxten två år framåt, öppen under tabellen (`FCF_GRAF_FRAN`); finansbolag ritas inte i den.
Medianerna är Bloombergs tal (`src/lib/bloomberg.ts`): P/E tolv månader fram, P/E mot bolagets egen tioårsmedian,
FCF-yield efter aktieersättning, ROIC i snitt och väntad försäljningstillväxt. Kontrollen prövar att varje id finns,
att faktorn och gruppen finns och att inget bolag står i fler än två kluster.

### "lägg <bolag> i klustret <kluster>", "flytta …", "nytt kluster: …"

Ändra `bevakningslista/kluster.yaml`. Ett bolag som inte står på listan och inte ägs läggs först på listan (som
"bevaka …" ovan). Kontrollen, commit "Bevakningslistan: kluster <vad>" och push.

## Visa som

Sidan visar samma bolag på tre sätt (knapparna överst, `?visa=` i adressen; webbläsaren minns valet): **Innehav**
(per innehav, index och roll – som förut), **Kluster** (översikten och ett kort per kluster) och **Tabell** (alla
bolag, innehaven och listan, sorterbar). Sökrutan gäller alla tre. Allt räknas vid bygget; ingenting sparas.

## Indexen

`index` i startlistan: per jämförelseindex namnet, portföljen det gäller, dagen och källan för vikterna och `vikter`
(procent) för de största bolagen – MSCI ACWI ur MSCI:s faktablad (de tio största, uppdateras för hand: "uppdatera
indexvikterna"). OMXSPI saknar vikter; sidan ordnar bolagen efter börsvärdet.

## Kön

Bolag utan aktivitet på ett halvår – inget inlägg om listan, inget möte, ingen markering, tanke eller förberedelse – får
frågan **behåll eller ta bort** (kön Bevakningslistan på Att göra, en backlogg som inte räknas i Väntar på mig).

<!-- Flyttat ur CLAUDE.md – början -->

## När Louise skriver i chatten

### "uppdatera indexvikterna"

Hämta MSCI:s senaste faktablad för MSCI ACWI (net) – msci.com, "msci-acwi-net.pdf" – och skriv de tio största bolagens vikter under `index.msci-acwi.vikter` i `bevakningslista/lista.yaml` (bolagens id på sajten; Alphabet A och C ihop under `alphabet`), `per` (faktabladets dag) och `kalla`. Ett nytt bolag bland de tio största som inte ägs och inte står på listan läggs till som en rad med `roll: index`, `till: [msci-acwi]`, `kalla: index`. Kontrollen, commit "Bevakningslistan: indexvikter <per>" och push.

## Var det ligger och hur det hänger ihop

### `bevakningslista/lista.yaml`, `src/lib/bevakningslista.ts`, `scripts/bevakningslista.py`, `/bevakningslista/`

Bevakningslistan: bolag jag följer utan att äga dem. Startlistan (`lista.yaml`, Claudes utkast 4 november 2026: peerna ur portföljfilernas drivare och de indextunga bolagen; rader jag lagt till i chatten har `kalla: chatten` och `varfor` med mina ord) med mina inlägg i dagboken ovanpå (typ `bevakningslista`, det senaste per bolag gäller). `roll` (peer, kund, leverantor, index, tema, mote, lage), `till` (innehaven, `msci-acwi`/`omxspi` eller tesen), `niva` (`folj`, `noga` = nyckelpeer ◆ i morgonbriefen) och `index` med MSCI ACWI:s största vikter. Ett bolag som ägs står inte på listan. Varje bolag på listan har en bolagssida (`bolagsidor()`), är med bland bolagen sajten känner (`bolagskandidater()` – utom i gissningen vid bygget för äldre markeringar och korpusens rubriker, så att de inte byter bolag) och därmed i Granola-matchningen; kön Bevakningslistan (bolag utan aktivitet på ett halvår, en backlogg) står i `src/lib/koer.ts`. `scripts/bevakningslista.py` skriver ut listan för morgonbriefen och kursjobbet – samma regler som `bevakningslista.ts`. Fälten i `bevakningslista/_om-bevakningslistan.md`.

### `bevakning/data/bevakningsrapporter.yaml`, `src/lib/bevakningsrapporter.ts`

Rapporterna för bolagen på listan i tabellen Rapporter (`/rapportlasning/`, märkta *bevakning*, filtret `?portfolj=bevakning`) och den senaste på bolagssidan: rapportdagen ur Börsdatas rapportkalender och kursreaktionen ur stängningarna som kursjobbet sparar (`bevakning/data/_om-data.md`); nästa rapport tas ur `bevakningslista.yaml` tills jobbet sparat den. Klockslaget saknas, så fönstret väljs efter tickerns börs: rapportdagen i Norden och London (före stängning), dagen efter i Tokyo, Hongkong och Seoul (efter stängning) och annars två handelsdagar, från stängningen före rapportdagen till stängningen dagen efter; svenska bolag jämförs med OMXSPI ur `kurser/`. **Dokumenten hämtas**: arbetsflödet Rapporter (`scripts/rapporter_hamta.py`) tar bevakningslistans bolag efter innehaven, med rapportdagarna ur `bevakningsrapporter.yaml` – nordiska ur MFN/Cision, amerikanska ur SEC, övriga bara med en IR-sida i `bevakning/kallor/rapporter.yaml` (de utan står i en samlad notis). En hämtad rapport blir en vanlig rad i tabellen med rapporten, presentationen och knappen Läst, märkt bevakning, och bevakningsraden står inte en gång till; kursreaktionen tas ur bevakningsraden. Ingen konsensus, ingen läsning av Claude (bolagen har ingen tes) – och raderna räknas inte i kön; bland de olästa står de bara på rapportdagen och nästa rapportdag (alla olästa under Bevakning). Sökrutan på tabellen matchar också kopplingen (*peer till Ambea*), så ett innehavs namn visar dess peers; bolagssidans *deras rapporter* under Peers länkar dit. **De indextunga** (rollen `index`, sedan 17 november 2026) står som innehaven: märkta *indextung*, rapporterna de kommande två veckorna i tabellen och under Kommande rapporter, bland de olästa tills de bockats av (de som inte hämtats en vecka från rapportdagen), filtret `?portfolj=indextung` – men aldrig i kön. De står också i Rapportkalendern (`/rapporter/`, `src/pages/rapporter.astro`) med dagen ur `bevakningsrapporter.yaml`, utan klockslag och med callets länk (`indextungaRader()` i `src/lib/bevakningsrapporter.ts`).

<!-- Flyttat ur CLAUDE.md – slut -->
