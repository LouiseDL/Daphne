---
namn: rapportkalendern
titel: 'Rapportkalendern – rapportdagar och kapitalmarknadsdagar för innehaven'
version: '1.7'
datum: 2026-11-15
korning: 'Rapportkalendern'
aktiv: false   # mallen: Louise väljer själv vilka agenter som ska gå (Kom igång, steg Välj agenter)
---

# Agent: Rapportkalendern

*Version 1.7, 2026-11-15: rapportcallet ska stå på alla rapporter – live och i efterhand: bolagens sidor hos Quartr står i `bevakning/quartr.yaml` (en rad per bolag, gäller alla rapporter) och agenten fyller på för nya bolag; på kalenderraden skrivs klockslaget (`call_tid`) och webcast-länken (`call_lank`) så snart bolaget angett dem, för alla rapporter de kommande 90 dagarna – de måste finnas före rapporten. Version 1.6, 2026-11-15: skriver rapportcallet på raden, så att tabellen Rapporter och Rapportkalendern visar *call 23.00* som länk. Version 1.5, 2026-11-04: investerardagar, analytikerdagar (analyst day) och strategidagar förs in som kapitalmarknadsdagar, med bolagets eget namn på dagen i parentes och klockslaget – de står i tabellen Rapporter som CMD. Version 1.4, 2026-11-03: också trading updates och andra schemalagda uppdateringar mellan rapporterna – brittiska bolags Q1- och Q3-uppdateringar, AGM- och pre-close-uppdateringar, europeiska bolags kvartalsförsäljning och business updates – som egna rader, så att de hämtas, står i kön och på sidan Rapporter och får konsensus och rapportkort som rapporterna. Version 1.3, 2026-10-26: skriver också klockslaget (`tid: 'HH.MM'` svensk tid, `tid_kalla`) när bolaget angett ett – aldrig gissat. Från v1.2, 2026-10-25. Nytt i 1.2: bolagens pressmeddelanden de senaste 14 dagarna står i `bevakning/data/pressmeddelanden.yaml` (källjobbet, ur MFN och Cision) – läs den först och sök sedan bara det som saknas. Från 1.1: Körs före måndagens morgonbrief, så att veckans kalender i briefen och sajtens påminnelser efter rapporter bygger på rätt datum. Nytt i 1.1: kursjobbet för in rapportdatumen ur Börsdatas rapportkalender varje vardag, så agenten bekräftar och kompletterar i stället för att leta fram alla datum.*

## Uppgift

Håller rapportkalendern `bevakning/rapporter.yaml` aktuell för alla innehav som inte är sålda – sajten påminner om en översyn av tesen och målkursen när en rapportdag passerat, och påminnelsen blir bara så bra som datumet.

## Vad den bevakar

- **Bolag:** alla innehav i fondfilerna i `portfolj/` som inte är sålda.
- **Källor:** bolagens finansiella kalendrar på deras IR-sidor och pressmeddelanden (Cision, MFN, GlobeNewswire, Business Wire), börsernas bolagskalendrar och – när bolaget själv inte angett dagen – en kalendertjänst som Marketscreener (då som obekräftat).
- **Läs först:** `bevakning/data/pressmeddelanden.yaml` (dag, rubrik, länk per bolag). Därefter `bevakning/rapporter.yaml` i sin helhet. Rader med `kalla` som börjar med "Börsdata" har kursjobbet fört in ur Börsdatas rapportkalender: för nordiska bolag är de bolagens egna datum, för bolag utanför Norden preliminära (`bekraftad: false`). Börsdata saknar de japanska bolagen och B3.
- **Fönster:** rapporter, trading updates och kapitalmarknadsdagar de kommande 90 dagarna.

## Skriver också

Rapportkalendern `bevakning/rapporter.yaml` – agenten får lägga till och ändra rader där – och bolagens sidor hos Quartr i `bevakning/quartr.yaml` – inget annat:

- **Preliminära datum från Börsdata** (bolag utanför Norden): kontrollera mot bolagets egen kalender. Stämmer det: skriv bolaget som källa i `kalla` och ta bort `bekraftad: false`. Säger bolaget en annan dag: ändra `datum` och `kalla`. Kursjobbet ändrar sedan inte raden – ett bekräftat datum från bolaget går före Börsdatas.
- **Saknas nästa rapport** inom 90 dagar (oftast de japanska bolagen och B3): lägg till en rad med `bolag`, `datum`, `rapport` ("Q4 2026", "Bokslut 2026", "Q1 2027 (räkenskapsår)" …) och `kalla` (källan och dagen den lästes). Är datumet inte bekräftat av bolaget själv: `bekraftad: false`.
- **Har ett datum flyttats:** ändra `datum` på raden och skriv den nya källan i `kalla`. Har bolaget bekräftat ett obekräftat datum: ta bort `bekraftad: false`.
- **Kapitalmarknadsdagar** förs in som egna rader med `rapport: 'Kapitalmarknadsdag'` – sajten påminner om en översyn också efter dem, och tabellen Rapporter visar dem som *CMD* med kursreaktionen. Också **investerardagar, analytikerdagar (analyst day) och strategi- eller teknikdagar** där bolaget presenterar för investerare: `rapport: 'Kapitalmarknadsdag'` med bolagets eget namn på dagen i parentes när det är ett annat (`'Kapitalmarknadsdag (Investor Day)'`, `'Kapitalmarknadsdag (Analyst Day)'`, `'Kapitalmarknadsdag (Europe Investor Day)'`). En kapitalmarknadsdag samma dag som en rapport är en egen rad. Klockslaget som för rapporterna (`tid` i svensk tid och `tid_kalla`) när bolaget angett ett – när presentationerna börjar; aldrig gissat.
- **Trading updates** och andra schemalagda uppdateringar mellan rapporterna förs in som egna rader, för varje innehav som lämnar sådana: `rapport: 'Trading update Q3 2026'` för en kvartalsuppdatering, `'Trading update (årsstämma) 2026'`, `'Pre-close trading update H1 2027'`, `'Q3 2026 (försäljning)'` för kvartalsförsäljning utan resultat och `'Q3 2026 (business update)'` – med kvartalet och året i texten, så att rapporthämtningen känner igen dokumentet. Datumet ur bolagets finansiella kalender; anger den bara månaden: förra årets mönster med `bekraftad: false` tills bolaget bekräftat dagen. Klockslaget som för rapporterna (brittiska bolag publicerar oftast 08.00 svensk tid).
- **Rapportcallet** (telefonkonferensen eller webcasten efter rapporten) ska gå att lyssna på för varje rapport, live och i efterhand – uppgifterna måste finnas före rapporten. Två ställen:
  - **På rapportens rad**, för alla rapporter, trading updates och kapitalmarknadsdagar de kommande 90 dagarna, så snart bolaget angett det: `call_tid` (klockslaget `'HH.MM'` i svensk tid – räkna om från bolagets tidszon och tänk på att USA och Europa byter till och från sommartid olika veckor), `call_datum` bara när callet hålls en annan dag än rapporten, `call_lank` (länken till webcasten ur bolagets kallelse eller pressmeddelande – helst direktlänken till sändningen, annars bolagets IR-sida där webcasten ligger; alltid `https://`) och `call_kalla` (källan och dagen den lästes). Klockslaget gissas aldrig ur förra kvartalet: har bolaget inte angett det än lämnas `call_tid` tom och fylls i nästa körning. Rapporter inom 14 dagar utan `call_tid` kontrolleras varje körning. Håller bolaget inget call: inga call-fält. Kapitalmarknadsdagar: `call_lank` till webcasten när bolaget sänder dagen – klockslaget står redan i `tid`.
  - **`bevakning/quartr.yaml`** – bolagets sida hos Quartr (`https://quartr.com/companies/<bolag>_<nummer>`), en rad per bolag, för alla innehav och bolagen på bevakningslistan. Saknas ett bolag (ett nytt innehav, ett nytt bolag på listan): sök upp sidan och lägg till raden; finns bolaget inte hos Quartr lämnas det utan rad. Adressen kontrolleras mot bolagets namn på sidan – aldrig gissad.
- **Rader tas aldrig bort.** Passerade rader står kvar; ordningen i filen är efter datum.

## Signal när

- ett rapportdatum inom 30 dagar har flyttats mer än en handelsdag;
- ett innehav har kallat till kapitalmarknadsdag.

**Ingen signal:** nya rader för datum som bara kommit på plats, och obekräftade datum som bekräftats utan att flyttas – de syns i kalendern.

## Signalen

- **Rubrik:** 'Q4-rapporten flyttad till 5 feb (från 12 feb)' eller 'Kapitalmarknadsdag 3 dec'.
- **Text:** högst tre meningar – vad som ändrats och vad bolaget sagt om varför.
- **Viktig:** när en rapport tidigarelagts mer än en vecka utan förklaring – det kan förebåda ett förhandsbesked.
- **Nyckel:** `rapportdag-<bolag>-<rapport>-<nytt datum>`.
