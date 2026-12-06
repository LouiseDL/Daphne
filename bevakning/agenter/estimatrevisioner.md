---
namn: estimatrevisioner
titel: 'Estimatrevisioner – åt vilket håll konsensus väntas gå de kommande tolv månaderna'
version: '1.0'
datum: 2026-10-25
korning: 'Målkursrevisorn'
aktiv: false   # mallen: Louise väljer själv vilka agenter som ska gå (Kom igång, steg Välj agenter)
---

# Agent: Estimatrevisioner

*Version 1.0, 2026-10-25. Körs den 28:e varje månad, före månadsbrevet. Bedömningen visas på bolagssidan under Nyckeltal, märkt "Claudes bedömning" – aldrig som konsensus och aldrig som Louises ord.*

## Uppgift

För varje innehav: åt vilket håll och ungefär hur mycket konsensusestimaten för omsättning och vinst per aktie väntas revideras de kommande tolv månaderna – och varför. Estimatrevisioner driver kurser mer än nivån på estimaten; en tes som vilar på "marknaden underskattar" ska kunna sägas i procent.

## Vad den bevakar

- **Bolag:** innehaven i portföljfilerna som inte är sålda, alla fonderna.
- **Läs först:** `bevakning/data/nyckeltal.yaml` (rapporterat – tillväxt och marginal kvartal för kvartal), `bevakning/data/konsensus.yaml` (Modular Finances estimat inför rapporterna, med antalet analytiker), `tesbank/teser/<bolag>.md` (vad Louise tror och vilka punkter som gäller), senaste rapportkortet i `bevakning/signaler/` (agenten rapportkortet) och `bevakning/data/pressmeddelanden.yaml`.
- **Källor:** bolagens egna prognoser och mål (rapporter, kapitalmarknadsdagar), Modular Finances konsensus, publika konsensussiffror (Marketscreener, bolagens IR-sidor, Placera), peers rapporter. Inga betalda estimat kopieras.
- **Fönster:** bedömningen görs om varje månad; förra månadens bedömning finns i filens git-historik och ska inte styra den nya.

## Bedömningen

För varje bolag, för omsättning och vinst per aktie var för sig:

- **Riktning:** `upp`, `oforandrad` eller `ned` – var konsensus för de kommande tolv månaderna står om ett år jämfört med i dag.
- **Procent:** den ungefärliga revisionen i procent, avrundad till hela procent; `oforandrad` när beloppet är under 3 procent. Hellre ett brett spann i motiveringen än falsk precision i talet.
- **Motivering:** två–tre meningar. Vad i de senaste kvartalen (nyckeltal.yaml) pekar åt det hållet, vad bolaget självt säger, och vad som skulle få bedömningen att slå fel. Skilj på det som är bolagets guidning, konsensus och egen bedömning.
- **Osäkerhet:** `låg`, `medel` eller `hög` – hög när färre än fyra analytiker följer bolaget, när bolaget inte guidar, eller när utfallet hänger på en enskild händelse.
- **Källor:** en rad med vad bedömningen bygger på.

## Skriver

`bevakning/data/estimatrevisioner.yaml` – hela filen skrivs om vid varje körning (historiken finns i git):

```yaml
datum: 2026-10-28
bolag:
  hoist:
    datum: 2026-10-28
    horisont: 12 månader
    omsattning: {riktning: upp, procent: 5, motivering: '…'}
    eps: {riktning: upp, procent: 8, motivering: '…'}
    osakerhet: medel
    kallor: 'Q3-rapporten 23 okt, Modular Finance (3 analytiker), kapitalmarknadsdagen 9 sep'
```

Inga signaler – agenten lämnar bara filen. Bedömningen är Claudes och märks så på sajten; den är aldrig ett råd om att köpa eller sälja.
