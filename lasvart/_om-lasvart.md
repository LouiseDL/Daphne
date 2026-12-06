# Annat läsvärt – sammanfattningarna av Drive-mappen

Det jag lägger i Drive-mappen **Annat läsvärt** (id `<drive.lasvart i sajt.yaml>`) – analyshusens rapporter, expertsamtal, sektorrapporter, artiklar – sammanfattas av körningen **Läsvärt** varje morgon 05.13, före morgonbriefen, enligt `prompter/lasvart.md`: allt som lagts dit sedan förra körningen. Sidorna är `/lasvart/` (en dag i taget, senaste först, med filtret *Rör mina innehav*) och `/lasvart/<id>/`, under `Läsning → Läsvärt`. Varje rad länkar både till sammanfattningen och direkt till dokumentet i Drive. Dokumentet stannar i Drive.

Det som rör mina innehav har en kort rad (`brief`) som morgonbriefen tar med i innehavets block, med länk hit (`prompter/morgonbrief.md`, avsnittet *Annat läsvärt*). Sedan 25 november 2026 sammanfattar briefen dessutom **alla** nya dokument i ett eget avsnitt, *Annat läsvärt* – en post per dokument med högst två meningar ur `ingress`, också de som inte rör ett innehav. Sammanfattningarna står också på bolagssidan (fliken *Läsvärt*), under fliken Allt och i sökningen, och går att markera och kommentera som förstudierna – en kommenterad markering får svar av Sparringpartnern.

## Filen

En fil per dokument: `lasvart/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<kortnamn>.md`, där dagen är när dokumentet lades i mappen (Drive-filens `createdTime` i svensk tid). YAML-huvud och Claudes sammanfattning i Markdown (`## Kärnan`, `## Det viktigaste`, `## För mina innehav` när innehav finns, `## Att ifrågasätta`; `<g>…</g>` och `<r>…</r>` färgar det som är direkt positivt eller negativt för ett innehav).

| Fält | Vad |
| --- | --- |
| `titel` | Svensk rubrik: vad dokumentet säger |
| `datum` | Dagen dokumentet lades i Drive (svensk tid) – samma som i filnamnet |
| `dokumentdatum` | Dokumentets egen dag, när den står i dokumentet |
| `slag` | `analys`, `expertsamtal`, `presentation`, `artikel` eller `ovrigt` |
| `utgivare` | Analyshuset, expertnätverket, tidningen eller bolaget |
| `bolag` | Bolagen dokumentet handlar om – id som på sajten (högst åtta) |
| `innehav` | Mina innehav (id i `portfolj/*.yaml`) det säger något om, direkt eller som read-across |
| `brief` | Bara med `innehav`: högst två meningar till morgonbriefen |
| `syn` | Utgivarens syn per bolag i `bolag`: `positiv`, `negativ` eller `neutral` – grönt eller rött bolagsnamn på sajten |
| `rekommendation` | Per bolag, när dokumentet anger det: "Köp, riktkurs 220 kr (höjd från 200)" |
| `ingress` | Två–tre meningar: kärnan |
| `sidor` | Dokumentets sidor, när det går att se |
| `drive` | `id` (Drive-filens id – ett dokument sammanfattas en gång), `namn`, `url`, `skapad` (`createdTime`), `storlek_mb` |
| `importerad` | När filen skrevs |

## Regler

- **Låst när den sparats.** En sammanfattning ändras eller tas aldrig bort; en ny version av dokumentet (ett nytt Drive-id) blir en ny fil. Kontrollen stoppar annat (`scripts/kontroll.py`).
- **Dokumentet stannar i Drive.** I repot står Claudes sammanfattning och länken – aldrig PDF:en, dess text eller sidor som bild. Tredjepartsmaterialet får refereras och citeras kort, alltid med källa (CLAUDE.md, regel 6).
- **Claudes ord, aldrig mina.** Utgivarens argument återges som utgivarens; min tes citeras ordagrant och prövas bara i texten – körningen skriver aldrig i Tes-banken, dagboken, Beslutsloggen, portföljfilerna eller briefer.

## Körningen och statusen

Körningen Läsvärt (`bevakning/korningar.yaml`, typ `analys`) läser filerna i mappen som skapats eller ändrats de senaste sju dygnen och saknar en fil här (samma `drive.id`), högst 15 per morgon, äldst först – så tas det igen som en utebliven körning missat. Dubbletter (samma dokument med " (1)" i namnet) och det som inte gick att läsa står i `bevakning/status/lasvart.yaml` (`luckor`), som körningen skriver varje morgon, också när inget var nytt; driften på startsidan läser den.

<!-- Flyttat ur CLAUDE.md – början -->

## När Louise skriver i chatten

### "kör läsvärt", "sammanfatta läsvärt"

Läs `prompter/lasvart.md` och följ den: det nya i Drive-mappen Annat läsvärt sammanfattas i `lasvart/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<kortnamn>.md`, statusen i `bevakning/status/lasvart.yaml`, kontrollen och bygget, commit "Läsvärt ÅÅÅÅ-MM-DD: N dokument, varav M rör innehaven" och push. Svaret: en rad per dokument med länken till `/lasvart/<id>/`. Körs också av sig själv varje morgon 05.13.

<!-- Flyttat ur CLAUDE.md – slut -->
