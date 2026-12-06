# Möjligheter – reglerna

Reglerna för Möjlighetstavlan.

<!-- Flyttat ur CLAUDE.md – början -->

## Var det ligger och hur det hänger ihop

### `mojligheter/regler.yaml`

Reglerna för sidan Möjligheter (`/mojligheter/`, Möjlighetstavlan): horisonten, WACC, låneräntan och skatten som kravet på eget kapital räknas med per bolag (D/V ur `bevakning/data/nyckeltal.yaml`), kravet när det sätts direkt (`krav_direkt`, `dv_granser`, `krav_bolag`) och vad målkursen betyder (`idag` eller `om-ett-ar`). Förväntad avkastning = avkastningskravet + omvärderingen, rangordnat efter omvärderingen. Sajten räknar allt ur den, målkurserna, kurserna, nyckeltalen och Portföljkonstruktion (`src/lib/mojligheter.ts`). "ändra reglerna för möjlighetstavlan: …" → ändra här, kontrollen, commit "Möjligheter: <vad>" och push.

<!-- Flyttat ur CLAUDE.md – slut -->
