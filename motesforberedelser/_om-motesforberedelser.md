# Mötesförberedelser – fälten

Knappen **Förbered möte** på bolagssidan skickar bolagets underlag på sajten – rollen på bevakningslistan och varför,
Läget i mitt huvud, Gillar · Gillar inte, frågorna kvar från förra mötet och mina öppna frågor (också frågorna i mina
anteckningar), mina fyra senaste anteckningar om bolaget, de senaste rapporternas
siffror mot konsensus och tesens punkter – till Claude genom Workern (`POST /api/motesforberedelse`), med prompten i
`prompter/motesforberedelse.md`. Svaret är en frågeguide i min struktur för ett möte på en timme (Intro → Operational &
competitive positioning → Financial → Capital allocation → Other; öppna frågor först i varje del, sedan uppföljningarna),
frågorna på engelska. Workern sparar den här, en fil per förberedelse:

`motesforberedelser/ÅÅÅÅ/ÅÅÅÅ-MM-DD-HHMM-<bolag>.md`

| Fält | Innehåll |
| --- | --- |
| `bolag` | Bolagets id. |
| `namn` | Bolagets namn. |
| `datum` | Dagen förberedelsen gjordes. |
| `skriven` | Tiden (ISO). |
| `titel` | "Inför mötet med <namn>". |
| `version`, `modell` | Promptens version och modellen. |
| `kostnad_usd`, `sokningar` | Vad anropet kostade och hur många webbsökningar det gjorde. |

Texten är Claudes, aldrig mina ord, och ändras inte – en ny förberedelse blir en ny fil. Bolagssidan visar den senaste
under Möten (Inför mötet); Granola-anteckningarna efter mötet läses in som förut (`prompter/bolagslaget.md`, del A).

<!-- Flyttat ur CLAUDE.md – början -->

## När Louise skriver i chatten

### "förbered mötet med <bolag>" (ev. "fokus: …")

Samma som knappen Förbered möte på bolagssidan: bygg sajten, läs underlaget i `dist/bolag/<id>/index.html` (`<script data-fm-underlag>`), följ `prompter/motesforberedelse.md` ({fokus} = det jag skrivit) och spara frågeguiden i `motesforberedelser/ÅÅÅÅ/ÅÅÅÅ-MM-DD-HHMM-<bolag>.md` med huvudet i `motesforberedelser/_om-motesforberedelser.md` (`modell`: den du är). Visa guiden i chatten. Kontrollen, commit "Mötesförberedelse <bolag>" och push. "uppdatera förberedelseprompten: …" ändras som de andra prompterna (1.0 → 1.1).

## Var det ligger och hur det hänger ihop

### `motesforberedelser/ÅÅÅÅ/ÅÅÅÅ-MM-DD-HHMM-<bolag>.md`, `prompter/motesforberedelse.md`

Förberedelserna inför möten: knappen **Förbered möte** på bolagssidan (`src/components/MotesForberedelse.astro`) skickar bolagets underlag till Workern (`POST /api/motesforberedelse`), som frågar Claude med prompten (sajten lägger den i `/motesforberedelse.json`) och sparar frågeguiden här – Claudes ord, aldrig mina, låsta när de sparats (kontrollen); en ny förberedelse blir en ny fil. Bolagssidan visar den senaste under Möten. Fälten i `motesforberedelser/_om-motesforberedelser.md`.

<!-- Flyttat ur CLAUDE.md – slut -->
