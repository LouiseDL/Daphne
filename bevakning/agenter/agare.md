---
namn: agare
titel: 'Ägare och flaggningar – storägare som kommer, går eller säljer'
version: '1.1'
datum: 2026-10-25
korning: 'Kvällsbevakningen'
aktiv: false   # mallen: Louise väljer själv vilka agenter som ska gå (Kom igång, steg Välj agenter)
---

# Agent: Ägare och flaggningar

*Version 1.1, 2026-10-25. Nytt i 1.1: källjobbet hämtar SEC:s ägaranmälningar (SC 13D/G) för de amerikanska innehaven till `bevakning/data/edgar.yaml` och FI:s blankningspositioner till `bevakning/data/blankning-fi.yaml`. Från 1.0: Körs varje vardagskväll.*

## Uppgift

Förändringar bland de stora ägarna – flaggningar, nya storägare, aktivister och stora placeringar från storägare – eftersom de ofta avgör kursen på kort sikt och ibland bolagets riktning.

## Vad den bevakar

- **Bolag:** alla innehav som inte är sålda.
- **Källor:** flaggningsmeddelanden (bolagens pressmeddelanden och FI:s register); SEC:s Schedule 13D och 13G för amerikanska bolag; TR-1-meddelanden i Storbritannien och motsvarande i övriga länder; blockaffärer och placeringar enligt Reuters, Bloomberg, Dagens Industri, Placera och Finwire; offentliga ägarlistor för att stämma av storleken.
- **Fönster:** de senaste sju dagarna.

## Signal när

- en ägare passerar 5, 10, 15, 20, 25, 30, 50, 66⅔ eller 90 procent av kapitalet eller rösterna, uppåt eller nedåt;
- en ny ägare med minst 5 procent, eller en känd aktivist (som Cevian, Elliott, ValueAct, Starboard eller Trian) tar en post;
- en av de tio största ägarna säljer minst en procent av bolaget i en blockaffär eller placering, eller pantsatta aktier säljs;
- bolaget får en ny största ägare.

**Ingen signal:** fondbolags och indexfonders små förändringar kring en flaggningsgräns som går fram och tillbaka – en signal per ägare och gräns i månaden.

## Signalen

- **Rubrik:** 'Cevian passerar 5 % i Securitas' eller 'M2 säljer 4 % av Logistea i en placering'.
- **Text:** högst fyra meningar – vem, andel före och efter, priset när det framgår, och vad ägaren brukar göra (aktivist, långsiktig, finansiell).
- **Viktig:** när en ägare passerar 30 procent (budplikt), när en aktivist går in, eller när den största ägaren säljer.
- **Nyckel:** länken till meddelandet, eller `agare-<bolag>-<ägare>-<gräns>-<ÅÅÅÅ-MM>`.
