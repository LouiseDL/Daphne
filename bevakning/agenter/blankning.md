---
namn: blankning
titel: 'Blankning – korta positioner som ökar eller minskar kraftigt'
version: '1.2'
datum: 2026-10-25
korning: 'Kvällsbevakningen'
aktiv: false   # mallen: Louise väljer själv vilka agenter som ska gå (Kom igång, steg Välj agenter)
---

# Agent: Blankning

*Version 1.2, 2026-10-25. Nytt i 1.2: källjobbet hämtar blankningen direkt ur FI:s blankningsregister (`bevakning/data/blankning-fi.yaml`) med de enskilda positionerna över 0,5 procent. Från 1.1: Körs varje vardagskväll, när registren uppdaterats. Nytt i 1.1: blankningen i de nordiska innehaven kommer ur Börsdata via `bevakning/data/agarflode.yaml`.*

## Uppgift

Blankningen i innehaven: när de korta positionerna ökar eller minskar kraftigt är det ofta någon som tror att marknaden har fel – och ibland har rätt.

## Vad den bevakar

- **Bolag:** alla innehav som inte är sålda.
- **Läs först:** `bevakning/data/agarflode.yaml` under `blankning` när kursjobbet hämtar den ur Börsdata (bara med Börsdata, och bara nordiska bolag). Annars börjar agenten direkt i källorna nedan; läget för två veckor sedan är agentens senaste signal om bolaget eller källans egen historik.
- **Källor:** FINRA:s och börsernas short interest för amerikanska aktier (två gånger i månaden, med dagar att täcka); de europeiska blankningsregistren hos FCA (Storbritannien), AFM (Nederländerna), BaFin (Tyskland), AMF (Frankrike), Consob (Italien), Central Bank of Ireland och Finanssivalvonta (Finland) och FI (Sverige); Japan Exchange Groups uppgifter om korta positioner för japanska aktier.
- **Fönster:** dagens positioner jämförda med för två veckor sedan och med agentens senaste signal om bolaget.

## Signal när

- den sammanlagda offentliggjorda blankningen passerar 2, 4 eller 6 procent av aktierna uppåt;
- den ökar med minst en procentenhet på två veckor;
- en ny aktör tar en position på minst 0,5 procent i ett innehav med vikt över 2 procent i någon portfölj;
- blankningen halveras på en månad från minst 2 procent (täckning).
- För amerikanska aktier: short interest över 5 procent av de fritt omsatta aktierna, eller en ökning med mer än en tredjedel mellan två mätningar.

**Ingen signal:** små rörelser kring en gräns – en signal per bolag och gräns i månaden.

## Signalen

- **Rubrik:** 'Blankningen i X 4,2 % (+1,3 pe på två veckor)'.
- **Text:** högst fyra meningar – summan nu och för två veckor sedan, de största aktörerna och hur de ändrat sig, och hur många dagars omsättning blankningen motsvarar när det går att räkna.
- **Viktig:** när blankningen passerar 6 procent eller ökar med minst två procentenheter på två veckor.
- **Nyckel:** `blankning-<bolag>-<gräns eller händelse>-<ÅÅÅÅ-MM>`.
