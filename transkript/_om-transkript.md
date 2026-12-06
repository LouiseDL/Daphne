# Transkripten – rapportcallen som text

Rapportcallens transkript ur Quartr, ett per call, att läsa och markera på rapportens sida (`/rapportlasning/<id>/`, avsnittet **Rapportcallet**, sist på sidan). Louise bad om det 3 december 2026: alla transkript sparade på sajten efter callet, med markeringar och kommentarer som i rapporterna.

## Filen

En fil per call: `transkript/ÅÅÅÅ/<rapportens id>.md` – **samma id som rapportsidan** (`2026-12-03-veeva-q3-2026`, som i `rapportdokument/` och `rapportlasning/`), så att callet hamnar på rapportens sida. Finns ingen rapportsida får callet en egen sida med det id:t.

```yaml
---
rapport: 2026-12-03-veeva-q3-2026   # rapportsidans id, samma som filnamnet
bolag: veeva
period: Q3 2026                      # som i rapportkalendern
titel: 'Exempelbolaget Systems – rapportcallet Q3 2026'
datum: 2026-12-03                    # callets dag
kalla: Quartr
url: https://web.quartr.com/m/events/739398
quartr_event: 739398
hamtad: '2026-12-04T00:20:00+01:00'
minuter: 47
stycken: 112
fragestund: true                     # texten är delad i Anföranden och Frågestund
talare:
  - { namn: 'Peter Gassner', roll: 'Founder and CEO' }
---
```

Texten: `## Anföranden` och `## Frågestund` (eller bara `## Callet`), en rad per talarbyte – **namn**, roll och tiden in i callet som länk till stället i Quartrs inspelning – och det sagda som stycken under. Filen skrivs av `scripts/transkript.py`, aldrig för hand.

## Regler

- **Bara Quartrs färdiga transkript.** Texten medan callet pågår (`isLive`, talarna heter 1, 2, 3) sparas aldrig – skriptet och kontrollen stoppar den. Den färdiga versionen brukar finnas någon timme efter callet.
- **Sparas en gång, låst.** Ett transkript som finns skrivs inte om och tas inte bort – markeringarna i texten ska hitta tillbaka (`scripts/kontroll.py`; `--tillat <id>` bara när Louise bett om det).
- **Ordagrant.** Inget stryks, rättas eller sammanfattas i filen; texten är maskinskriven ur ljudet och sidan säger det. Claudes läsning av callet hör hemma i rapportens läsning (`rapportlasning/`), inte här.
- **Vilka call:** rapportcallen för innehaven i fonderna och för bevakningslistan – samma bolag som rapporthämtningen – från och med 3 december 2026. Äldre call bara när Louise ber om dem.
- **Ingen egen rad i kön.** Callet följer med rapportens rad i Rapporter att läsa; i tabellen Rapporter går telefonluren (fylld) till transkriptet när det finns.
- **Markeringarna** görs på rapportens sida och sparas i dagboken som alla andra – de når bolagssidan, Gillar · Gillar inte och Sparringpartnern utan något eget.

## Andra händelser hos Quartr

Louise 4 december 2026: också de andra callen Quartr har – kapitalmarknadsdagar, konferenser, förvärvscall, uppdateringar. De sparas, läses och markeras som rapportcallen.

- **Vilka:** innehavens händelser (inte bevakningslistans) av slagen kapitalmarknadsdag och investerardag (`capital_markets_day`, `cmd`, `investor_day`, `analyst_day`, `r_and_d_day`), konferens (`conference`, `fireside_chat`), förvärv (`m_and_a`, `business_combination`) och uppdatering (`guidance`, `trading_update`, `update_and_briefing`, `investor_update`, `status_update`, `kol_event`, `pre_close_silent_call`) – när Quartr har ett transkript. Inte bolagsstämmor.
- **Var de hittas:** Quartr-listan **Noterat – innehav** (watchlist `43882`, skapad 4 december 2026 med innehaven som har en sida i `bevakning/quartr.yaml`) – `list_events` med `watchlistId: 43882`, `expand: ["transcript"]`, slagen ovan och de senaste sju dagarna ger alla i ett anrop. Listan ändras bara i chatten ("uppdatera Quartr-listan": lägg till nya innehav, låt sålda stå kvar); en körning skriver aldrig i Quartr, och saknas ett innehav i listan frågar den Quartr om just det bolaget och säger det i sammanfattningen.
- **Filen:** samma mapp och samma fält, med `slag` (`kapitalmarknadsdag`, `konferens`, `forvarv`, `uppdatering`, `ovrigt`; rapportcallen har `rapportcall`) och händelsens namn som `period`. Id:t: finns en rad i `bevakning/rapporter.yaml` eller en sida för händelsen (en kapitalmarknadsdag, en guidning) används dess id; annars `<dag>-<bolag>-<händelsens namn som slug, högst sex ord>` (`2026-12-01-everpure-ubs-global-technology-and-ai-conference`). Skriptet: `--slag <slag> --period '<händelsens namn>'`.
- **På sajten:** en egen sida per händelse (`/rapportlasning/<id>/`) med transkriptet att markera, på bolagssidan under Rapporter och i listan på `/transkript/` (`Läsning → Rapporter → Transkript`). Konferenser och förvärvscall är inga rader i tabellen Rapporter och står inte i kön att läsa; kapitalmarknadsdagarna står där som förut.
- **Läsningen:** `prompter/rapportlasning.md`, avsnittet *Händelser utanför rapporterna*.

## När Louise skriver i chatten

### "hämta callet för <bolag>", "hämta transkripten", "uppdatera Quartr-listan"

1. Rapportens id: raden i `bevakning/rapporter.yaml` (bolag, dag, period) och filerna i `rapportdokument/ÅÅÅÅ/` – id:t är `<rapportdag>-<bolag>-<periodkod>`. "hämta transkripten" tar alla rapporter de senaste sju dagarna (innehav och bevakningslista) som saknar fil i `transkript/`.
2. Quartr (MCP): `search_companies` → `list_events` för bolaget → callets `eventId`. `read_transcript` med `eventId` (hela) och en gång till med `section: "qna"`; spara svaren som JSON utanför repot (`/tmp`). Ett långt transkript kommer i delar (`nextFromTimestamp`) – lägg ihop styckena i en fil.
3. `python3 scripts/transkript.py --rapport <id> --bolag <bolag> --period '<period>' --namn '<bolagets namn>' --hela /tmp/hela.json --fragor /tmp/fragor.json`. Stoppar skriptet för att callet pågår eller talarna saknar namn: försök igen senare, spara inget.
4. `python3 scripts/kontroll.py`, en commit ("Transkript: Exempelbolaget Q3 2026"), push till `main`.

## Var det ligger och hur det hänger ihop

`transkript/` är samlingen `transkript` i `src/content.config.ts`. Workern, rapportvakten och rapporthämtningen rör inte mappen.

## Spara de färdiga transkripten (del B)

Morgonkörningen **Rapportläsningen** (04.22 varje dag, `prompter/rapportlasning.md`) sparar transkripten före läsningarna – dess instruktion kallar det här avsnittet *Körningen Rapportcallen, del B*, efter timkörningen som fanns 4 december 2026. "hämta transkripten" enligt *När Louise skriver i chatten* ovan: varje rapport de senaste sju dagarna, för innehaven och bevakningslistan, som saknar fil i `transkript/` – och innehavens andra händelser hos Quartr med transkript (*Andra händelser hos Quartr*) – högst åtta rapportcall och åtta andra händelser per körning, nyaste först. Finns Quartrs färdiga version inte än (skriptet stoppar) prövas callet igen nästa morgon. Kontrollen före, och transkripten i samma commit som morgonens läsningar. Körningen skriver ingen sammanfattning här – den står i läsningen.

**Ingen livetext.** Livesidan (`/live/`), Workerns `GET /api/live`, `scripts/live_transkript.py` och timkörningen Rapportcallen byggdes 3–4 december 2026 och togs bort samma natt (Eric: "Vi struntar i live callen på hemsidan … spara dock alla transcript efter samtalen"). Provfilerna i grenen `filer` (`live/`) ligger kvar och läses inte av något.
