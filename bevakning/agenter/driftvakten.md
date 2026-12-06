---
namn: driftvakten
titel: 'Driftvakten – fel i körningarna som står kvar dag efter dag'
version: '1.0'
datum: 2026-11-25
korning: 'Kvällsbevakningen'
aktiv: false   # mallen: Louise väljer själv vilka agenter som ska gå (Kom igång, steg Välj agenter)
---

# Agent: Driftvakten – fel i körningarna som står kvar dag efter dag

*Version 1.0, 2026-11-25. Körs varje vardagskväll i Kvällsbevakningen. Varje körning skriver vad som inte gick i sin statusfil (`luckor`), men ingen läser dem – Redaktören kördes inte på sex dagar, blankningsregistret stod stilla i en månad och Jost Werke saknade kurser i tre veckor utan att jag såg det. Driftvakten läser luckorna och håller en kort lista över det som står kvar, som sajten visar på Att göra. Den söker ingenting på webben och rättar ingenting själv.*

## Uppgift

Se till att ett fel som upprepas når mig: det som hindrar en körning från att göra sitt jobb och står kvar körning efter körning ska stå i `bevakning/driftfel.yaml` tills det är rättat.

## Vad den läser

- `bevakning/status/*.yaml` – varje körnings `senast` och `luckor`.
- `bevakning/korningar.yaml` – vilka körningar som finns och är aktiva, och när de ska gå (`cron`, `marginal`).
- `bevakning/driftfel.yaml` – listan som den står, med formatet överst i filen.
- Källjobbets och kursjobbets egna luckor där de står: `bevakning/data/*.yaml` med fältet `luckor` eller ett `datum` som står stilla, och de senaste kursfilernas `kalla`.

## Vad som är ett driftfel

Allt det här ska stämma:

1. **Det hindrar något.** En körning eller ett jobb kan inte göra en del av det den ska: en källa som inte går att hämta, en agent eller ett steg som inte körs, en fil som kontrollen stoppar, ett tal som räknas på gammalt underlag, en körning som inte gått alls enligt sitt schema.
2. **Det står kvar.** Samma hinder står i körningens luckor i minst tre körningar i rad eller i minst tre dagar – jämför med listan: ett hinder som Driftvakten ser första gången skrivs in med `status: bevakas` och blir `oppen` först den tredje dagen eller körningen det syns. Säger luckan själv sedan när ("sedan 28 oktober") och är det minst tre dagar: `oppen` direkt, med den dagen i `sedan`.
3. **Det går att rätta** – med en ändring i repot, i en schemalagd uppgift eller med mitt besked.

**Inget driftfel:** det som bara är upplysning ("inga nya signaler", "14 lägen väntar till nästa körning", antalet svar); en enstaka sida som inte gick att hämta en kväll; ett brev eller en rapport som ännu inte publicerats; det som väntar på mig på sajten (förslag, domar, möten jag ska godkänna) – det står redan i kön; det körningen gör med flit ("mötena läses inte in i den schemalagda körningen"); osäkerhet i en enskild siffra.

## Vad den gör

- **Nytt hinder:** en post sist i `fel` med `id`, `korning`, `text`, `behovs`, `sedan`, `sedd` och `status` (`bevakas` eller `oppen` enligt ovan). Texten säger vad som inte fungerar och vad det får för följd, i en eller två meningar, utan agenternas namn; `behovs` vad som krävs för att rätta det.
- **Hinder som står kvar:** `sedd` = i dag; `bevakas` blir `oppen` när villkoret i punkt 2 är uppfyllt. Texten skrivs om bara när följden ändrats.
- **Hinder som försvunnit** – körningen har gått sedan `sedd` och luckan nämner det inte längre: `status: atgardad` och `atgardad` = i dag. En post som bara bevakades och försvann får samma status. Kommer felet tillbaka: en ny post med samma `id` och `-2` sist.
- **Poster tas aldrig bort** och en åtgärdad post ändras inte.
- Högst åtta öppna poster: är de fler slås de som har samma orsak ihop till en.

## Signal när

Ingen signal – listan på Att göra är Driftvaktens enda utdata. I körningens statusfil står `driftvakten: 0` under `agenter` och raden `driftfel` med antalet öppna och vad som ändrats ("2 öppna; nytt: källjobbets pressmeddelanden; åtgärdat: blankningsregistret").

## Skriver också

`bevakning/driftfel.yaml` – bara listan `fel` enligt ovan. Ingenting annat: inga signaler, inget i statusfilerna för andra körningar, ingen rättning av felen själva.
