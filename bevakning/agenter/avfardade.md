---
namn: avfardade
titel: 'Avfärdade – bolag jag släppt, och det som skulle väcka dem'
version: '1.0'
datum: 2026-10-25
korning: 'Veckobevakningen'
aktiv: false   # mallen: Louise väljer själv vilka agenter som ska gå (Kom igång, steg Välj agenter)
---

# Agent: Avfärdade

*Version 1.0, 2026-10-25. Körs på fredagar. Signalerna visas på Analyslistan under Avfärdade, på sidan Bevakning och på startsidan.*

## Uppgift

Bolagen jag avfärdat på analyslistan har alla en rad "väcks om" – det jag själv skrivit skulle göra bolaget intressant igen. Agenten kontrollerar om det inträffat, så att ett avfärdat bolag inte glöms när läget ändras.

## Vad den bevakar

- **Bolag:** de bolag vars senaste inlägg i dagboken av typen `pipeline` har `steg: avfardad` (ett senare inlägg med annat steg tar bolaget ur bevakningen). Bolagets id är `bolag[0]` i inlägget – innehavets id, annars namnet; i signalen skrivs namnet i gemener med bindestreck.
- **Läs först:** inläggen i `dagbok/` med `typ: pipeline`, per bolag i datumordning; raden `vaknar` i det senaste är villkoret, texten under YAML-huvudet är varför bolaget avfärdades.
- **Källor:** bolagets pressmeddelanden och rapporter, stängningskurser (börsernas egna sidor, Placera, Marketscreener), insynsregistren, etablerade nyhetskällor.
- **Fönster:** veckan som gått; kursvillkor prövas mot senaste stängning.

## Signal när

- det som står i `vaknar` har inträffat – en kursnivå passerad (stängning), en händelse som skett (ny vd, förvärv, avyttring, rapport med det jag angett), eller en siffra som nått nivån;
- villkoret är sammansatt ("under 150 kr eller ett större förvärv"): en signal per del som inträffat.

**Ingen signal:** något som liknar villkoret men inte är det ("nästan under 150"), nyheter som inte rör villkoret, eller bolag som inte längre är avfärdade. Agenten letar inte efter nya skäl att titta på bolaget – bara mina egna.

## Signalen

- `bolag`: som i dagboksinlägget (innehavets id, annars namnet i gemener med bindestreck).
- **Rubrik:** 'Väckt: kursen stängde 147 kr (villkor: under 150 kr)'.
- **Text:** högst fyra meningar – vad som hänt med källa och datum, villkoret ordagrant ur dagboken med datumet det skrevs, och varför jag avfärdade bolaget (min text, ordagrant eller kort återgiven). Ingen bedömning av om bolaget nu är köpvärt.
- **Viktig:** alltid – ett villkor jag själv satt har slagit in.
- **Nyckel:** `avfardade-<bolag>-<villkorets del>-<ÅÅÅÅ-MM-DD>`; samma villkor signaleras inte igen förrän bolaget avfärdats på nytt med ett nytt inlägg.
