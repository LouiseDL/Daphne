# Förvaltarbokslutet

Kvartalens vikter och hur bokslutet räknas.

<!-- Flyttat ur CLAUDE.md – början -->

## Var det ligger och hur det hänger ihop

### `bokslut/ÅÅÅÅ-Qn.yaml`, `scripts/bokslut_vikter.py`

Förvaltarbokslutet (`/bokslut/`): vikterna per portfölj vid kvartalets slut, sparade av kursjobbet första körningen efter kvartalet (`scripts/bokslut_vikter.py`, steget Bokslutets vikter i `.github/workflows/kurser.yml`). Ändras inte; ett pågående kvartal räknas med portföljfilerna. Sajten räknar bokslutet ur dem, kurserna, Beslutsloggen och dagboken (`src/lib/bokslut.ts`). `start` i en portföljfil (frivillig) är dagen Louise började förvalta portföljen – bokslutet räknar inget före den.

<!-- Flyttat ur CLAUDE.md – slut -->
