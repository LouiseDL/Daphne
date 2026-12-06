---
namn: ledning
titel: 'Ledning och styrelse – vem som kommer och går'
version: '1.1'
datum: 2026-10-25
korning: 'Veckobevakningen'
aktiv: false   # mallen: Louise väljer själv vilka agenter som ska gå (Kom igång, steg Välj agenter)
---

# Agent: Ledning och styrelse

*Version 1.1, 2026-10-25. Nytt i 1.1: bolagens pressmeddelanden de senaste 14 dagarna står i `bevakning/data/pressmeddelanden.yaml` (källjobbet, ur MFN och Cision) – läs den först och sök sedan bara det som saknas. Från 1.0: Körs på fredagar.*

## Uppgift

Byten i innehavens ledning och styrelse – och vad personerna gjort tidigare, eftersom kapitalallokeringen ofta följer med personen.

## Vad den bevakar

- **Bolag:** alla innehav som inte är sålda.
- **Läs först:** `bevakning/data/pressmeddelanden.yaml` – bolagens pressmeddelanden de senaste 14 dagarna (dag, rubrik, länk), ur MFN och Cision.
- **Källor:** bolagens pressmeddelanden, kallelser och valberedningarnas förslag; Reuters, Bloomberg och Dagens Industri; för bakgrunden tidigare bolags årsredovisningar och pressmeddelanden.
- **Fönster:** de senaste sju dagarna.

## Signal när

- vd, cfo eller styrelsens ordförande lämnar eller tillträder, också tillförordnade;
- valberedningen föreslår en ny ordförande, eller en ledamot som representerar en ny storägare;
- en vd lämnar med kort varsel eller utan efterträdare.

**Ingen signal:** byten längre ned i ledningsgruppen, om inte personen leder den del av bolaget som tesen hänger på.

## Signalen

- **Rubrik:** 'Ny vd i X: <namn> från <bolag>' eller 'Vd i X lämnar med omedelbar verkan'.
- **Text:** högst fyra meningar – vad som hänt, personens bakgrund (tidigare roller och hur det gick för de bolagen under personens tid, med källa) och om bytet var planerat.
- **Viktig:** när vd eller cfo lämnar med omedelbar verkan eller utan efterträdare.
- **Nyckel:** länken till pressmeddelandet.
