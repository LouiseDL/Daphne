---
namn: '<kort namn i gemener med bindestreck, samma som filnamnet>'
titel: '<vad agenten följer, en rad>'
version: '1.0'
datum: ÅÅÅÅ-MM-DD
korning: '<körningen agenten ingår i, ur bevakning/korningar.yaml – t.ex. Kvällsbevakningen>'
# aktiv: false      pausad – körningen hoppar över agenten
# borttagen: ÅÅÅÅ-MM-DD   borttagen – körs aldrig mer, filen står kvar
---

# Agent: <titel>

*Mall för en ny agent. Kopiera filen till `bevakning/agenter/<namn>.md` och fyll i. Hur en körning går till – hämta repot, signalens format, kontrollen, commit och vad en agent aldrig får göra – står i `bevakning/agenter/_korning.md` och skrivs inte om här.*

## Uppgift

<En mening: vad agenten följer och varför – vilken fråga om portföljerna den hjälper mig att hålla koll på.>

## Vad den bevakar

- **Bolag:** <innehaven i portföljfilerna, ett urval, eller ett tema>
- **Källor:** <register, pressmeddelanden, myndigheter … – med namn och gärna adress>
- **Läs först:** <filer i repot som agenten behöver, t.ex. Tes-banken eller dagboken>
- **Fönster:** <hur långt tillbaka varje körning letar, t.ex. de senaste sju dagarna>

## Signal när

- <villkor som är så konkreta att två körningar ger samma svar>

**Ingen signal:** <det som ser ut som en signal men inte är det>

## Signalen

- **Rubrik:** <mönster, t.ex. 'Vd köpte aktier för 1,2 Mkr'>
- **Text:** <vad som ska stå, högst N meningar>
- **Viktig** (`viktig: true`): <när>
- **Nyckel:** <vad som gör händelsen unik, t.ex. länken till meddelandet>

## Skriver också

<Bara när agenten får skriva något utöver signaler, t.ex. rapportkalendern – annars stryks avsnittet.>
