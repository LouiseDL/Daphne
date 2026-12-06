# DCF:n – reglerna

Reglerna för DCF:n och hur ett bolag läggs till. Claudes granskningar: `dcf/granskning/_om-granskning.md`. Mina uppladdade Excelmodeller (DCF-mallen med Bloomberg-data, som djupdykningen läser): `dcf/modeller/_om-modeller.md`.

<!-- Flyttat ur CLAUDE.md – början -->

## När Louise skriver i chatten

### "lägg till <bolag> i DCF:n" (ett bolag utanför portföljerna)

Lägg bolaget under `dcf` i `scripts/kurser_borsdata.yaml` med Yahoo-tickern (`karnov: {yahoo: 'KAR.ST'}` – osäker på tickern: kör kursjobbets diagnos `-f diagnos='sok:<namn>'`), kontrollen, commit "DCF: <bolag>" och push, och kör kursjobbet med `-f delar=arsrapporter`. Jobbet letar upp Börsdatas id och sparar det; sidan `/dcf/<bolag>/` får årsrapporterna vid nästa bygge. Ett bolag som sparats med en ticker på `/dcf/ny/` kommer med av sig självt.

### Ett bolag som inte finns på sajten

`/dcf/ny/` – formuläret *Nytt bolag* överst på `/dcf/` (namn och Yahoo-ticker, `?namn=&ticker=` förifyller sidan): utgångsläget skrivs in för hand – senaste helåret, omsättning, rörelsekapital, nettoskuld, antal aktier, kurs och valutorna – och DCF:n räknas som för alla andra. Sparad blir den bolagets sida `/dcf/<id>/` (id ur namnet), och med en ticker hämtar kursjobbet Börsdatas årsrapporter vid nästa körning, så att sidan får historiken. Louise behöver inte be om något i chatten.

### Basfallet ur en djupdykning eller förstudie (`?scenario=`)

Knappen **DCF med basfallet** på `/djupdykning/<id>/` och `/forstudie/<id>/` öppnar DCF:n – bolagets sida, eller `/dcf/ny/` när Börsdatas siffror saknas – med `?scenario=<kalla>:<studiens id>` (`djupdykning:2026-11-06-tsmc`). Sidan hämtar `/dcf/scenarier.json` (bygget, `src/pages/dcf/scenarier.json.ts`) och fyller i antagandena – och för ett nytt bolag namnet, tickern och utgångsläget – som ett utkast, märkt *Basfallet ur djupdykningen* i lägesraden tills Louise sparar eller slänger; adressen rensas så att en omladdning inte skriver över det han ändrat. Scenariot läses ur fältet `dcf` i studiens YAML-huvud (djupdykningsprompten v1.4: utgångsläget och antagandena som tal), och för äldre djupdykningar ur tabellen *Förslag till DCF-antaganden* i texten – då utan utgångsläge, och med EBITDA = EBIT + avskrivningarna (`src/lib/dcfscenario.ts`). `/dcf/` listar basfallen under Nytt bolag. Claudes förslag, aldrig Louises ord; studien ändras aldrig – DCF:n sparas av Louise som vanligt.

## Var det ligger och hur det hänger ihop

### `dcf/regler.yaml`

Reglerna för DCF:n (`/dcf/`, `/dcf/<bolag>/`): standardvärdena för ett bolag utan sparad DCF (avkastningskrav, låneränta, g, skatt, terminalmetod – metod 2 –, mitt i året), tornadons chocker och känslighetens steg. Räkningen står i `src/lib/dcf.ts` – samma som Louises Excel-modell (DCF-värdering och Motor): drivarna år 1–10 (sidan visar ankaråren 1, 2, 5 och 10 med åren emellan som en rak linje, eller alla år; `ANKAR`, `interpolera`) och räkenskaperna rad för rad; därtill förvärv, förvärvsavskrivningar (PPA) och EBITA som drivare, nya leasingavtal som capex, värderingsdagen (nettoskuldens balansdag) och bryggan till aktievärdet (minoriteter, intressebolag, preferensaktier, pensioner), som Excel-modellen saknar – och sidorna i `src/lib/dcfdata.ts`, `src/lib/dcfvy.ts` och `src/lib/dcfgraf.ts` (graferna). "ändra reglerna för DCF:n: …" → ändra här, kontrollen, commit "DCF: <vad>" och push.

<!-- Flyttat ur CLAUDE.md – slut -->
