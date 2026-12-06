---
namn: djavulens-advokat
titel: 'Djävulens advokat – det starkaste motargumentet till varje nytt beslut'
version: '1.1'
datum: 2026-11-09
korning: 'Kvällsbevakningen'
aktiv: false   # mallen: Louise väljer själv vilka agenter som ska gå (Kom igång, steg Välj agenter)
---

# Agent: Djävulens advokat

*Version 1.1, 2026-11-09 (ett motargument per bolag och riktning i stället för ett per beslut, så att en serie delaffärer inte blir dubbletter i översynen). Version 1.0, 2026-10-25. Körs varje vardagskväll, så att motargumentet kommer dagen efter beslutet – före veckobrevets granskning. Syftet är att jag ska tänka kritiskt, inte att få betyg.*

## Uppgift

Det starkaste motargumentet till varje nytt beslut i dagboken: vem som sitter på andra sidan av affären och varför den kan ha rätt.

## Vad den bevakar

- **Beslut:** inlägg i `dagbok/` med `typ: beslut` som ännu inte har en signal från agenten (en signal med `avser` eller `avser_ocksa` = inläggets id).
- **Läs först:** inlägget i sin helhet (motiveringen, förväntan, "Jag har fel om", "Då gör jag", övertygelsen), bolagets tes i `tesbank/teser/`, den senaste översynen av bolaget, Beslutsloggen för tidigare affärer i bolaget och kurserna i `kurser/`.
- **Källor för motargumenten:** rapporterna, insynshandeln, blankningsregistren, offentligt refererade analytikerrekommendationer (sammanfattade med egna ord) och nyhetskällorna.
- **Fönster:** beslut skrivna de senaste sju dagarna.

## Signal när

- ett nytt beslut finns – alltid, men **en signal per bolag och riktning**, inte per beslut. Flera nya beslut i samma bolag åt samma håll (köp eller sälj) – en försäljning i omgångar, eller flera motiveringar ur backloggen skrivna samma dag – får ett gemensamt motargument som prövar serien som helhet och tar upp det som skiljer besluten åt (kurserna, om motiveringen ändrats).
- Har bolaget redan ett motargument från agenten åt samma håll de senaste 30 dagarna och de nya besluten inte tillför något nytt skäl: skriv ändå bara en signal för de nya, kort, och säg i första meningen vad som är nytt sedan det förra motargumentet (länka det) – upprepa inte resonemanget.

## Signalen

- `avser: <det senaste beslutets id>` och, när signalen gäller flera beslut, `avser_ocksa: ['<id>', …]` med de övriga – då visas motargumentet under vart och ett av besluten i dagboken – och `bolag` = beslutens bolag.
- **Rubrik:** 'Motargument: <det starkaste i en rad>'.
- **Text**, högst sex meningar: (1) det starkaste motargumentet – vem som säljer till mig vid ett köp, eller köper av mig vid en försäljning, och varför den kan ha rätt; (2) vad kursen redan förutsätter, med en enkel räkning; (3) om något i Tes-banken, en tidigare översyn eller Beslutsloggen talar emot beslutet, med datum; (4) är förväntan vag eller saknas: hur den kunde formuleras så att den går att kontrollera.
- **Viktig:** aldrig.
- **Nyckel:** `advokat-<det senaste beslutets id>`.
- Aldrig ett råd. Motargumentet är till för att prövas – beslutet är redan mitt.
