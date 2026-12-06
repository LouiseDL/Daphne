---
titel: 'Agentnätverket'
ordning: 2
---

Sajten har ett nätverk av agenter som följer portföljerna åt dig – nyheter, rapporter, insynshandel, målkurser, dina egna teser – och lämnar det de hittar som **signaler** på sajten och i morgonbriefen. Nätverket har tre lager.

## De tre lagren

| Lager | Vad | Var | Går av sig själv |
| --- | --- | --- | --- |
| **1. Datajobben** | Hämtar data utan AI: kurser, pressmeddelanden, insyns- och blankningsregister, bolagens rapporter. Skriver filer i repot. | `.github/workflows/`, `scripts/` | Ja – GitHub Actions på schema |
| **2. Körningarna** | En schemalagd uppgift i Claude per körning. En körning kör antingen en **prompt** (morgonbriefen, månadsbrevet, förstudien …) eller en **grupp agenter** (Kvällsbevakningen, Veckobevakningen …). | `bevakning/korningar.yaml` | Ja – när du startat den (Kom igång, steg 8) |
| **3. Agenterna** | En instruktionsfil per agent: vad den bevakar, vilka källor, när den lämnar en signal och hur signalen ser ut. | `bevakning/agenter/` | Körs av sin körning |

Signalerna hamnar i `bevakning/signaler/`, en fil per signal, och har en av tre nivåer (`bevakning/flode.yaml`):

- **Agera** – en tröskel du själv satt har passerats, en tes utmanas, eller flera agenter pekar åt samma håll. Mailas direkt och står överst på *Att göra*.
- **Bevaka** – något har hänt i ett innehav som kan röra tesen, men ingen tröskel är passerad. Syns på sajten och i nästa morgonbrief.
- **Info** – underlag och läsningar som inte i sig säger att något hänt.

Sist i Kvällsbevakningen väger **Sammanvägaren** ihop alla agenters signaler per innehav, så att du ser när flera pekar åt samma håll eller säger emot varandra. Sidan **Agenter** (under ⋯ i menyn) ritar hela flödet, visar körningarnas schema och när de senast gick, och har knappar för att pausa och starta.

## Välj dina agenter

Alla agenter står som **pausade** (`aktiv: false` i agentens fil) tills du valt. Ingen agent går förrän du sagt vilka du vill ha – och körningen den ingår i är startad. Säg till Claude:

> Välj agenter: Rapportkortet, Förväntan, Insynshandel, Djävulens advokat och Sammanvägaren.

eller *"Jag tar de rekommenderade"*. Claude tar bort `aktiv: false` i de agenterna, startar körningarna de ingår i (en schemalagd uppgift per körning, se nedan) och kör kontrollen. Du kan ändra dig när som helst: *"starta agenten Bud"*, *"pausa agenten Blankning"*. En pausad agent ligger kvar med sina signaler – den gör bara inget.

| Agent | Körning | Följer | Förslag |
| --- | --- | --- | --- |
| Rapportkalendern | Rapportkalendern | rapportdagar och kapitalmarknadsdagar för innehaven | **Rekommenderas** |
| Rapportkortet | Rapportdagen | innehavens rapporter mot tesen samma dag | **Rekommenderas** |
| Peer-rapporterna | Rapportdagen | vad nyckelpeers rapporter säger om innehaven | **Rekommenderas** |
| Förväntan | Kvällsbevakningen | konsensus inför innehavens rapporter | **Rekommenderas** |
| Insynshandel | Kvällsbevakningen | ledningens köp och försäljningar (SEC Form 4, MAR) | **Rekommenderas** |
| Djävulens advokat | Kvällsbevakningen | det starkaste motargumentet till varje nytt beslut | **Rekommenderas** |
| Sammanvägaren | Kvällsbevakningen | alla signaler per innehav, vägda ihop | **Rekommenderas** |
| Driftvakten | Kvällsbevakningen | fel i körningarna som står kvar dag efter dag | **Rekommenderas** |
| Bud | Veckobevakningen | bud och strukturaffärer i innehaven och hos peers | **Rekommenderas** |
| Målkursrevisorn | Målkursrevisorn | vad varje målkurs förutsätter | **Rekommenderas** |
| Sparringpartnern | Sparringpartnern | svarar på dina frågor och prövar dina teser i markeringarna | **Rekommenderas** |
| Redaktören | Sparringpartnern | lär sig av dina kommentarer hur du vill att materialet ser ut | **Rekommenderas** |
| Ägare | Kvällsbevakningen | storägare som kommer, går eller säljer (13D/G, flaggningar) | Valfri |
| Blankning | Kvällsbevakningen | korta positioner som ökar kraftigt (FINRA, EU-registren) | Valfri – mest för mindre bolag |
| Ledning | Veckobevakningen | vem som kommer och går i ledning och styrelse | Valfri |
| Återköp | Veckobevakningen | utdelningar och återköp | Valfri |
| Köplistan | Veckobevakningen | bolag du vill äga men inte äger | Valfri |
| Avfärdade | Veckobevakningen | bolag du släppt, och det som skulle väcka dem | Valfri – när analyslistan används |
| Avknoppningar | Veckobevakningen | nyavknoppade bolag och moderbolag före avknoppningen | Valfri |
| Estimatrevisioner | Målkursrevisorn | åt vilket håll konsensus väntas gå | Valfri |
| Rapportsäsongen | Rapportsäsongen | kvartalets rapporter som mönster, en gång per kvartal – tung | Valfri |
| Hållbarhet | Veckobevakningen | uteslutningar, sanktioner och kontroverser i fondernas innehav – också fondbolagets egen lista (adressen i `sajt.yaml`, `hallbarhet_lista`) | **Rekommenderas** – stäm först av vad arbetsgivaren tillåter |
| Processledningen | Veckobevakningen | om TSMC håller processledningen: den nya nodens intäkter, nodplanen, Intel och Samsung som utmanare | Valfri – passar när TSMC är ett stort innehav |
| Datacenterledet | Veckobevakningen | order och leveranstider i datacenterbyggets tidiga led, före innehavens egna siffror (Amphenol, Arista, Emerson, elnäten) | Valfri |
| Fondbreven | Fondbevakningen | vad förvaltarna du följer skriver och köper; deras största innehav blir idéer | Valfri – byt fonderna i listan först |

Agenterna är skrivna för globala aktiefonder och läser fondfilerna i `portfolj/`. Fungerar en agent inte för dig: be Claude ändra den.

## Så gör du en egen agent

Beskriv vad du vill följa – Claude skriver agenten:

> Skapa en agent som följer orderingången hos innehavens största kunder och säger till när den vänder. Lägg den i Veckobevakningen.

Claude kopierar mallen `bevakning/agenter/_mall.md`, fyller i uppgiften, källorna, villkoren för en signal och signalens form, lägger in agenten i signalflödet (`bevakning/flode.yaml`) och kör kontrollen. Agenten följer med nästa gång körningen går. Bra agenter har **konkreta villkor** – "när orderingången faller två kvartal i rad", inte "när något viktigt händer" – så att två körningar ger samma svar.

Andra saker du kan säga:

- *"Pausa agenten Blankning."* / *"Starta agenten Blankning igen."*
- *"Flytta Kvällsbevakningen till 19.00."*
- *"Gör en ny körning, Fredagsläget, som kör agenterna X och Y varje fredag 14.00."*
- *"Ändra flödet: Insynshandel ska bara bli Agera när vd köper för mer än en miljon."*

## En ny körning

En körning är en rad i `bevakning/korningar.yaml` och en schemalagd uppgift i Claude med samma namn. Instruktionen i uppgiften är kort – den säger bara vilken körning det är; resten läser Claude ur repot:

> Kör körningen Kvällsbevakningen enligt bevakning/korningar.yaml och bevakning/agenter/_korning.md i repot. Följ CLAUDE.md.

Tänk på takten: varje körning drar av din Claude-plans användning, och de tunga (djupdykningen, förstudien, månadsbrevet) mest. Starta några, se vad du faktiskt läser, och lägg till fler sedan.
