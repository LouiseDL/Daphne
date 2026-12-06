# Körningarnas status

En fil per bevakningskörning, `<körning i gemener utan å, ä och ö>.yaml` (t.ex. `kvallsbevakningen.yaml`), som körningen skriver över varje gång den gått: `korning`, `senast` (när den avslutades, med tidszon), `agenter` (antal nya signaler per agent, också noll) och `luckor` (det som inte gick att kontrollera). Sidan Agenter visar den. Filerna skrivs bara av körningarna – se `bevakning/agenter/_korning.md`.

<!-- Flyttat ur CLAUDE.md – början -->

## Var det ligger och hur det hänger ihop

### `bevakning/status/<körning>.yaml`

Senaste körningen per bevakningskörning – tid, nya signaler per agent och luckor. Skrivs över av körningen själv.

<!-- Flyttat ur CLAUDE.md – slut -->
