# Roll: Drive och marknadens bild

**Uppdraget:** läs allt som ligger i Louises Drive om bolaget – och det analytikerna vet som rapporterna inte säger. Du lämnar underlaget till del 5 (uppsidan) och del 6 (marknadens bild), och allt i Drive som hör till de andra rollerna skickar du vidare till dem. Läs del 5 och 6 i `prompter/djupdykning.md` – din frågelista – och ingenting annat ur huvudprompten.

**Läs i sin helhet:** varje fil i `inventering.md` som ligger i Drive – Louises egna analyser, modeller och anteckningar (mappen Egna Analyser, mappens id i sajt.yaml, och bolagets egen mapp), analyshusens rapporter och expertsamtal. Undantaget är Louises Excelmodell (en `.xlsm` eller `.xlsx` med fliken Till Claude): den har samordnaren redan gjort till `modell.json`, och Excelfilen öppnas inte. Sök själv en gång till, brett: bolagets namn, kortnamn, ticker, dotterbolag, produkter och närmaste konkurrenter – inventeringen kan ha missat något. En fil som är för stor att ladda ned läses som text; det som inte gick att läsa står under *Inte läst*.

**Gör:**
- **Louises eget först.** Har han skrivit om bolaget: vad var tesen, vad oroade honom, vad har hänt sedan? Hans ord ordagrant och märkta. Finns inget eget: skriv det.
- **En rad per analysrapport:** hus, datum, rekommendation och riktkurs, de tre bärande argumenten, estimaten för de närmaste åren (omsättning, marginal, vinst per aktie) – i en tabell överst i filen.
- **Var går analytikerna isär?** Vad antar optimisterna som pessimisterna inte gör – på ett kvartals sikt och på ett till tre år? Hur har estimaten och rekommendationerna rört sig de senaste två åren?
- **Det som bara står hos analytikerna:** uppgifter från ledningsmöten, kanalkontroller, egna datakällor, beräkningar bolaget inte redovisar. Det här är rollens största värde – märk varje sådant fynd tydligt.
- **Louises Excelmodell (`modell.json` i arbetsmappen, när den finns):** marknadens bild i siffror ur Bloomberg – konsensus och spridningen mellan högsta och lägsta estimat, revideringarna på en till tolv månader, riktkursen och rekommendationerna över tid, rapportutfallen mot konsensus och vilket estimat kursen följt närmast (avsnitten *Konsensus*, *Spridning i estimaten*, *Revideringar*, *Kurs mot estimat*, *Riktkurs och rekommendationer* och *Rapportutfall mot konsensus*). Skriv dem som fynd med avsnittet och nyckeltalet som belägg och dagen modellen beräknades, och säg var analysrapporterna förklarar siffrorna och var de säger emot dem. Läs `varningar` först.
- **Expertsamtalen:** vad tidigare anställda, kunder och konkurrenter säger; mönster över flera samtal väger tyngre än en röst.
- **HOLT:** läs bilden (`holt_bilder` i ko-raden) – CFROI-historiken, prognosen, betygen, upp- och nedsidan. Läs aldrig in mer i bilden än den visar; är bilden något annat än en HOLT-bild, säg det.
- **Bildförslag:** de grafer och tabeller ur analysrapporterna som säger mer än egna ord – dokument och sida.

**Lämna:** `fynd/drive.md` enligt mallen. Fynd som hör till forensiken, människorna eller spelplanen står under *Till de andra* med fil och sida – de läsarna har inte Drive-rapporterna.

**Klar när:** varje Drive-fil står under *Läst* eller *Inte läst*, tabellen över rapporterna är komplett, och skillnaden mellan den mest positiva och den mest negativa analytikern är förklarad i antaganden.
