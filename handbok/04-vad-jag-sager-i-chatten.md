---
titel: 'Vad jag säger i chatten'
ordning: 4
---

Öppna **claude.ai/code**, välj repot och skriv. Claude läser `CLAUDE.md`, hittar rätt rutin och gör jobbet. Formuleringarna behöver inte vara exakta – de här är de som rutinerna känner igen. Det som är dina egna ord – dagboken, motiveringarna, bolag du lägger på analyslistan – skriver du på sajten (Skriv, och + Nytt bolag på Analyslistan).

## Varje dag

| Jag skriver | Det händer |
| --- | --- |
| *kör morgonbriefen* (ev. med dagens justeringar) | Dagens brief skrivs och publiceras. Går också av sig själv när körningen är startad. |
| *affär: köpte 2 % Exempelbolaget i Fond 1 på 180, därför att …* | Affären förs in i Beslutsloggen med din motivering ordagrant. |
| *köpt/sålt X i Fond 2*, *ny vikt för Y i Fond 3*, *här är innehaven i Fond 1* | Fondens fil uppdateras. |
| *läs in transaktionerna* (med filen) | Depåns transaktionslista läses in och stäms av mot Beslutsloggen. |
| *spara: …* | Claude ger dig en länk som sparar det på sidan Sparat – dagboken och det sparade är dina, så Claude skriver aldrig där själv. |
| *ställ in delningen med Eric, hans repo är …* | Claude fyller i `delning.yaml`; nyckeln lägger du själv in på GitHub (kapitlet *Dela med varandra*). |

## Bolagen och analysen

| Jag skriver | Det händer |
| --- | --- |
| *gör en förstudie av Exempelbolaget* | En kort förstudie: affärsmodell, siffror, de tre fallen och en slutsats. |
| *gör en djupdykning av Exempelbolaget* | Hela genomgången med ett förslag till dom. |
| *skriv analysutkastet för Exempelbolaget* | Ett utkast till din egen analys, som du skriver om och godkänner. |
| *skriv en one-pager på Exempelbolaget* | Caset på en A4-sida, som PDF. |
| *bevaka Exempelbolaget – peer till …* | Bolaget hamnar på bevakningslistan. |
| *förbered mötet med Exempelbolaget* | En frågeguide inför bolagsmötet. |
| *läs rapporterna*, *läs rapporten …* | Claudes läsning av rapporten mot förväntan och din tes. |
| *läs in mötet* | Ett möte ur Granola (om du använder det) läses in på bolagets sida. |
| *godkänn F3*, *avvisa F3* | Ett förslag till Tes-banken godkänns eller avvisas. |

## Agenterna och sajten

| Jag skriver | Det händer |
| --- | --- |
| *starta körningen Morgonbriefen*, *pausa Kvällsbevakningen* | Den schemalagda uppgiften startas eller pausas. |
| *skapa en agent som följer …* | En ny agent skrivs och läggs i en körning. |
| *uppdatera prompten: …* | En prompt i `prompter/` ändras, med en rad om vad som ändrats. |
| *ändra formen: …* | Hur materialet visas ändras – aldrig vilka fakta som står med. |
| *gör tabellen bredare*, *lägg till en sida som …* | Sajten ändras; Claude bygger och provar innan det publiceras. |
| *ta bort Idégenereringen från sajten* | En del du inte använder tas bort. |
| *varför gick inte Morgonbriefen i dag?* | Claude letar i statusfilerna och loggarna. |

Hela listan står i `CLAUDE.md` under *Rutinerna*.
