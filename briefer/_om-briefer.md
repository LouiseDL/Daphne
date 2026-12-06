# Breven – morgonbriefer, veckobrev och månadsbrev

Var breven ligger och hur de körs. Innehållet, formatet och leveransen står i prompterna (`prompter/morgonbrief.md`, `veckobrev.md`, `manadsbrev.md`).

<!-- Flyttat ur CLAUDE.md – början -->

## När Louise skriver i chatten

### "kör morgonbriefen" (ev. med dagens justeringar)

Läs `prompter/morgonbrief.md` och följ den. Dagens justeringar gäller för just den körningen och ändrar inte prompten. Briefen körs också av sig själv vardagar 05.56 (körningen Morgonbriefen), utom när dagens brief redan finns. Saknas den 07.44 skriver körningen Morgonbriefens reserv den med samma prompt – reserven kollar först om briefen finns och gör annars ingenting.

### "kör veckoinförandet" (fd "kör veckobrevet")

Inget veckobrev sedan 9 november 2026. Läs `prompter/veckobrev.md` och följ avsnittet *Utan brev – Veckoinförandet*: veckans beslut och facit i Beslutsloggen, dagbokens besked, svar, översyner och nya analyser i Tes-banken och rapportkalendern – ingen fil i `briefer/vecka/`. Körs också av sig självt söndagar 16.48 (körningen Veckoinförandet). "Kör veckobrevet ändå" skriver ett brev som förut.

### "kör månadsbrevet"

Läs `prompter/manadsbrev.md` och följ den. Brevet körs också av sig självt den 1:a varje månad 07.47 (körningen Månadsbrevet), utom när månadens brev redan finns.

### "kör morgonbriefen för Global" (fungerar också för månadsbrevet)

Samma prompt, men briefen eller brevet skrivs bara om den fonden och sparas med fondens id sist i filnamnet och i YAML-huvudet (`briefer/dag/ÅÅÅÅ/ÅÅÅÅ-MM-DD-fond1.md`, `portfolj: fond1`). Den vanliga briefen, om alla fonderna, skrivs inte om.

## Var det ligger och hur det hänger ihop

### `briefer/dag/ÅÅÅÅ/ÅÅÅÅ-MM-DD.md`

Dagsbriefer (kväll: `…-kvall.md`). YAML-huvud (fönster, ingress, flaggor, fem saker) + briefens text i Markdown med blocken `:::` ur prompten. En brief per dag, för fonderna. Briefer före 26 oktober 2026 är `.html`.

### `briefer/vecka/ÅÅÅÅ-Vxx.md`

Veckobrev, för fonderna, till och med 2026-V45 – arkivet; inga nya skrivs sedan 9 november 2026. Startsidan hämtar `fem_saker` och `fragor` ur det senaste.

### `briefer/manad/ÅÅÅÅ-MM.md`

Månadsbrev, för fonderna. Ett brev för bara en portfölj: `ÅÅÅÅ-MM-<portfölj>.md` med `portfolj:` i YAML-huvudet (samma sak för vecko- och dagsbriefer).

### `public/bilder/dag/<id>/`

Briefernas grafer (PNG), länkade som `![…](/bilder/dag/<id>/<namn>.png)`. Här ligger också graferna till veckans portföljläge (`portfolj-1.png` till `portfolj-3.png`, sedan 26 november 2026): `scripts/portfoljlage.py` väljer veckans fond – fonderna i tur och ordning –, räknar vilka innehav som sticker ut med fasta regler och ritar graferna ur `dist/bolag/vardering.json` (`src/pages/bolag/vardering.json.ts`, samma tal som graferna på Innehav), och veckans första morgonbrief skriver avsnittet *Portföljen i grafer* (prompten, v2.50).

<!-- Flyttat ur CLAUDE.md – slut -->
