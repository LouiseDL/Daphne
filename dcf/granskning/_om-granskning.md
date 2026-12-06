# Claudes granskningar av DCF:erna

En fil per granskning: `dcf/granskning/<bolag>/ÅÅÅÅ-MM-DD-HHMM.yaml`. Knappen **Granska med Claude** på sidan `/dcf/<bolag>/` skickar sidans underlag till Claude genom Workern (`POST /api/dcf-granskning`, prompten i `prompter/dcf-granskning.md`), och Workern sparar svaret här. Den senaste granskningen per bolag visas som infoknappar vid antagandena. Claudes ord – aldrig mina – och de ändras eller tas aldrig bort (kontrollen): en ny granskning blir en ny fil.

| Fält | Innehåll |
| --- | --- |
| `bolag`, `namn` | Bolagets id (samma som mappen) och namn. |
| `skriven` | När granskningen sparades (ISO-tid med tidszon). |
| `prompt`, `modell` | Promptens version och Claude-modellen. |
| `nyckel` | Antagandenas fingeravtryck när granskningen gjordes – sidan säger till när antagandena ändrats sedan dess. |
| `varde`, `kurs`, `valuta` | Värdet per aktie och kursen när granskningen gjordes. |
| `antaganden` | Drivarna år 1–10 och avkastningskravet, g, terminalmetoden och ROIC i terminalen som granskades. |
| `sammanfattning`, `maste_tro` | Huvudbudskapet och det man måste tro på för att köpa vid dagens kurs. |
| `mal` | Bolagets kommunicerade mål: Claudes sammanfattning (`text`, `kalla`, `datum`), när de söktes (`sokt`), sökningens källor (`kallor`: `url`, `titel`) och hela sökningens svar (`sokning`) – det skickas med igen när målen återanvänds. |
| `punkter` | En punkt per antagande: `id` (`data`, `tillvaxt`, `ebitda`, `marginal`, `ppa`, `capex`, `leasing` (nya leasingavtal, sedan 1 november 2026), `forvarv`, `rorelsekapital`, `skatt`, `avskrivningar`, `roic`, `aterinvestering`, `avkastningskrav`, `g`, `terminal`, `terminal_roic`), `bedomning` (`rimligt`, `overvag`, `andra`), `kommentar`, `forslag`, `nya_varden` (de föreslagna talen i procent) och `historik` (anmärkningen på de historiska siffrorna). |
| `kostnad` | Vad anropen kostade i API:t: `usd` och antalet webbsökningar. |

<!-- Flyttat ur CLAUDE.md – början -->

## Var det ligger och hur det hänger ihop

### `dcf/granskning/<bolag>/ÅÅÅÅ-MM-DD-HHMM.yaml`

Claudes granskningar av DCF:erna: knappen **Granska med Claude** på `/dcf/<bolag>/` skickar sidans underlag till Workern (`POST /api/dcf-granskning`), som frågar Claude i två steg – bolagets kommunicerade mål med webbsökning och sedan granskningen av antagandena och historiken (`prompter/dcf-granskning.md`) – och sparar svaret här; underlaget har också raderna om nettoskuld och leasing ur bolagets senaste kvartalsrapport i `rapportdokument/` (`leasing_i_rapporten`, `leasingUtdrag` i `src/lib/dcfgranskning.ts`), så att granskningen kan avgöra om Börsdatas nettoskuld har leasingskulderna med – det skiljer sig mellan bolagen –, och en sökning gjord med en äldre prompt görs om; den senaste per bolag visas som infoknappar vid antagandena (grön ✓ rimligt, gul ? överväg, röd ! ändra). Fälten i `dcf/granskning/_om-granskning.md`. Claudes ord, aldrig mina; låsta när de sparats – en ny granskning blir en ny fil. Nyckeln `ANTHROPIC_API_KEY` är en hemlighet i Cloudflare, som `GITHUB_TOKEN`.

<!-- Flyttat ur CLAUDE.md – slut -->
