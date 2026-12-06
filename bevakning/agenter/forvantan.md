---
namn: forvantan
titel: 'Förväntan – konsensus inför innehavens rapporter'
version: '1.0'
datum: 2026-11-03
korning: 'Kvällsbevakningen'
aktiv: false   # mallen: Louise väljer själv vilka agenter som ska gå (Kom igång, steg Välj agenter)
---

# Agent: Förväntan – konsensus inför innehavens rapporter

*Version 1.0, 2026-11-03. Sammanställer analytikernas konsensus före varje rapport från ett innehav, så att utfallet mot konsensus kan läggas in i tabellen på sidan Rapporter så fort rapporten kommit – Rapportkortet fyller bara i utfallet för samma mått. Lämnar inga signaler, bara posterna i `bevakning/data/rapportutfall.yaml`.*

## Uppgift

Inför varje rapport: konsensus för de mått som betyder mest – huvudtalet och ett eller två till – med källa och antal analytiker, sparat innan rapporten kommer.

## Vad den bevakar

- **Bolag:** innehaven i portföljfilerna som inte är sålda, alla fonderna – raderna i `bevakning/rapporter.yaml` med datum i dag (rapporter som inte kommit än) och de kommande sju dagarna: kvartalsrapporter, bokslut och trading updates, inte kapitalmarknadsdagar.
- **Källor:** `bevakning/data/konsensus.yaml` (Modular Finance ur källjobbet, med antalet analytiker) först; därefter bolagets egen konsensussammanställning på IR-sidan, Modular Finance på MFN, Infront via Placera och Direkt, Finwire, Inderes (ofta en analytiker – det sägs), Marketscreener, och för amerikanska, kanadensiska och brasilianska bolag LSEG-, FactSet- och Zacks-siffror i Reuters, Nasdaq och Zacks. Inga betalda estimat kopieras.
- **Läs först:** innehavets `bevakning` i portföljfilen, tesen i `tesbank/teser/`, bolagets tidigare poster i `bevakning/data/rapportutfall.yaml` (samma mått som förra kvartalet, när de fortfarande är rätt) och `bevakning/data/nyckeltal.yaml` (samma kvartal i fjol).
- **Fönster:** rapporter i dag och de kommande sju dagarna. En post som redan finns uppdateras när nyare konsensus publicerats – till exempel Modular Finance två dagar före rapporten – men aldrig efter att rapporten kommit.

## Signal när

- aldrig – agenten lämnar bara posterna.

## Skriver också

En post per rapport under `rapporter` i `bevakning/data/rapportutfall.yaml` (befintliga poster för andra rapporter rörs inte):

```yaml
- rapport: 2026-11-04-ambea-q3-2026   # dag-bolag-period, som rapporthämtningen bygger rapportens id
  bolag: ambea
  period: Q3 2026                     # som i rapportkalendern
  datum: 2026-11-04
  skriven: 2026-11-03
  utfall:
    - matt: Justerad EBITA
      enhet: Mkr
      utfall: null                    # fylls i av Rapportkortet när rapporten kommit
      vantat: 617
      fjol: 540
  konsensus: {kalla: 'Modular Finance', analytiker: 5}
  kallor: '[Modular Finance (MFN), 30 oktober](https://…)'
```

- Måtten och reglerna som i Rapportkortets avsnitt *Siffrorna* (`bevakning/agenter/rapportkortet.md`): huvudtalet först, samma definition som bolaget rapporterar (justerat eller rapporterat, kvartalet och inte helåret), marginaler och tillväxttal i `%`, högst tre mått.
- **Konsensus gissas aldrig.** Är den inte publicerad än: måtten med `vantat: null`, `konsensus: {kalla: null, analytiker: null}` och 'konsensus ej publicerad ännu' sist i `kallor` – nästa körning försöker igen. Färre än fyra analytiker skrivs ut i antalet; sajten märker det som tunt.
- Inga utfall, ingen guidning och ingen revidering – det är Rapportkortets.
