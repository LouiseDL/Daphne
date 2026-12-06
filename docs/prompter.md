# Prompterna

Vad som finns i `prompter/` och hur en prompt ändras.

<!-- Flyttat ur CLAUDE.md – början -->

## När Louise skriver i chatten

### "uppdatera prompten: …", "uppdatera månadsprompten: …"

Ändra rätt prompt i `prompter/`, höj versionen i YAML-huvudet och rubriken (morgonbrief 2.27 → 2.28, veckobrev 1.31 → 1.32, månadsbrev 1.8 → 1.9, förstudie 2.15 → 2.16, djupdykning 2.13 → 2.14), skriv det nya i prompten och överst i promptens historik när den har en (`prompter/historik/<prompt>.md` – i dag morgonbriefen, månadsbrevet, förstudien, djupdykningen och analysutkastet; där står bara version och dag i den kursiva raden överst), annars i den kursiva inledningen och commit "<Prompt>-prompt v<version>: <vad>". Visa ändringen i chatten.

### "uppdatera DCF-granskningsprompten: …"

Samma sak för `prompter/dcf-granskning.md` – det knappen **Granska med Claude** på `/dcf/<bolag>/` frågar Claude (1.3 → 1.4): avsnitten `## Bolagets mål` och `## Granskningen` och modellen, insatsen och gränserna i huvudet. Rubrikerna och svarets form (`src/lib/dcfgranskning.ts`, punkterna och JSON-schemat) står kvar – sidan och Workern bygger på dem. Gäller från nästa bygge. Commit "DCF-granskningsprompt v<version>: <vad>".

### "uppdatera analysutkastprompten: …", "uppdatera analysgranskningsprompten: …"

Samma sak för `prompter/analysutkast.md` (utkastet till min analys i Analysdatabanken, körningen Analysutkastet; sedan v2.0 med underagenternas uppdrag i rollfilerna i `prompter/analysutkast/` – sifferläsaren, bildmakaren, skrivaren, sifferkontrollanten, kollegan och `gemensamt.md` för alla – som ändras tillsammans med huvudprompten och under dess version, och med historiken i `prompter/historik/analysutkast.md`) och `prompter/analysgranskning.md` (det knappen Granska på `/analysdatabank/<bolag>/` frågar – modellen, insatsen, sökningarna och `max_tokens` i huvudet, texten i avsnittet `## Granskningen` med {bolag}, {idag}, {fokus}, {analys} och {underlag}; inga rubriker på nivå två inne i avsnittet). I dag analysutkast 2.3 och analysgranskning 1.4 (analysutkastet 2.3 → 2.4, analysgranskningen 1.4 → 1.5); granskningen gäller från nästa bygge.

### "uppdatera sökprompten: …"

Ändra `prompter/sok-svar.md` – det knappen **Fråga Claude** på `/sok/` frågar (modellen, `max_tokens`, `bitar` och texten med {fraga}, {bolag}, {idag}, {utdrag}) – höj versionen (1.1 → 1.2), commit "Sökprompt v<version>: <vad>". Gäller från nästa bygge.

### "ändra formen: …", "ta bort formregeln om …"

Formen (`prompter/formen.md`) är hur jag vill att materialet ser ut – grafer, tabeller, enkla räkningar, upplägg och språk – och läses av alla prompter som skriver till mig (avsnittet *Formen ur mina kommentarer* i varje prompt). Agenten Redaktören för varje kväll in det jag uttryckligen ber om i mina kommentarer, föreslår det den själv sluter sig till och för in de förslag jag godkänt (Att göra → Förslag); jag ändrar den också direkt enligt `formen/_om-formen.md`. Formen ändrar aldrig vad som står i texterna – en ändring av innehållet är "uppdatera prompten: …".

## Var det ligger och hur det hänger ihop

### `prompter/`

Morgonbrief, veckobrev och månadsbrev, förstudien (sållningen av analyslistan, `per_dag` och `prioritet` i huvudet; underagenternas uppdrag i rollfilerna i `prompter/forstudie/` – sifferläsaren, skrivaren, granskaren och `gemensamt.md` för alla) och djupdykningen (den fullständiga genomgången av bolagen i Djupanalys, `per_dag` i huvudet; underagenternas uppdrag i rollfilerna i `prompter/djupdykning/` – en per roll och `gemensamt.md` för alla). Analysutkastet (utkastet till min analys efter domen, `per_dag` i huvudet; rollfilerna i `prompter/analysutkast/` – sifferläsaren, bildmakaren, skrivaren, sifferkontrollanten, kollegan och `gemensamt.md`) – och `scripts/fall.py`, som räknar de tre fallen ur utkastets sifferfil och skriver ut tabellen, huvudets fält och risk/reward-grafen ur samma tal. **Riktkursen i alla tre**: först ur kassaflödet – min DCF när den finns, annars en enkel DCF på basfallets antaganden, preliminär – och multipeln som rimlighetskontroll: basfallets multipel vid horisonten följer av riktkursen, multiplarna den motsvarar skrivs ut mot bolagets tioårsintervall och peers, och en multipelvärdering (nedsidan, uppsidan, eller när ingen DCF går att räkna) har alltid utdelningarna och kassan fram till horisonten med. Rollfilerna ändras tillsammans med huvudprompten och under dess version, och visas inte på sajten. Formen (`prompter/formen.md`, historiken i `prompter/historik/formen.md`) – hur materialet presenteras, som de andra prompterna läser; prompterna som Workern skickar direkt (DCF-granskningen, analysgranskningen, sökningen och mötesförberedelsen) läser den inte. Därtill DCF-granskningen (knappen Granska med Claude), bolagsläget (mötena, Läget i mitt huvud och Gillar · Gillar inte), rapportläsningen (rapporterna i Drive-mappen Rapporter), texterna (mail till kollegorna och blogginlägg) och sökningens svar (knappen Fråga Claude).

<!-- Flyttat ur CLAUDE.md – slut -->
