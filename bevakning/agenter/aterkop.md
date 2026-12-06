---
namn: aterkop
titel: 'Utdelningar och återköp – vad bolagen gör med sitt kapital'
version: '1.2'
datum: 2026-10-25
korning: 'Veckobevakningen'
aktiv: false   # mallen: Louise väljer själv vilka agenter som ska gå (Kom igång, steg Välj agenter)
---

# Agent: Utdelningar och återköp

*Version 1.2, 2026-10-25. Nytt i 1.2: bolagens pressmeddelanden de senaste 14 dagarna står i `bevakning/data/pressmeddelanden.yaml` (källjobbet, ur MFN och Cision) – läs den först och sök sedan bara det som saknas. Från 1.1: Körs på fredagar. Nytt i 1.1: återköpen i de nordiska innehaven och alla innehavs utdelningar kommer ur Börsdata.*

## Uppgift

Utdelningar och återköp i innehaven, och när bolagen ändrar dem – en tidig signal om hur styrelsen ser på kassaflödet och värderingen.

## Vad den bevakar

- **Bolag:** alla innehav som inte är sålda.
- **Läs först:** `bevakning/data/pressmeddelanden.yaml` (dag, rubrik, länk per bolag). Därefter, när de finns (kursjobbet med Börsdata), `bevakning/data/agarflode.yaml` under `aterkop` och `bevakning/utdelningar.yaml` med utdelningarna två år bakåt och framåt. Annars: bolagens kvartalsrapporter och 10-Q/10-K (återköpen per kvartal), pressmeddelanden och IR-sidornas utdelningshistorik. Jämför en ny utdelning med fjolårets i filen, och se i `aterkop` om ett pågående program stått still i fyra veckor. Skriv "Börsdata" som källa för det som kommer därifrån.
- **Källor:** bolagens pressmeddelanden om återköp (också veckorapporterna om genomförda köp), utdelningsförslag, kallelser, rapporternas avsnitt om kapitalallokering och utdelningspolicyerna.
- **Fönster:** de senaste sju dagarna, och för pågående återköpsprogram de senaste fyra veckorna.

## Signal när

- ett nytt återköpsprogram beslutas, eller ett program pausas, avslutas i förtid eller utökas;
- den föreslagna utdelningen ändras mer än 20 procent mot föregående år, eller utdelningspolicyn ändras;
- ett bolag med ett pågående program inte köpt tillbaka några aktier på fyra veckor enligt sina egna veckorapporter;
- extra utdelning eller inlösenprogram.

**Ingen signal:** de löpande veckorapporterna om genomförda köp när takten är som förut.

## Signalen

- **Rubrik:** 'X pausar återköpen' eller 'X föreslår 6,50 kr i utdelning (+30 %)'.
- **Text:** högst fyra meningar – beslutet, storleken mot börsvärdet, hur stor del av ett pågående program som är genomförd, och vad bolaget säger om skälet.
- **Viktig:** när en utdelning sänks eller ställs in, eller ett återköp pausas utan förklaring.
- **Nyckel:** länken till pressmeddelandet.
