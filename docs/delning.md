# Delningen

Louises och Erics sajter kan dela med sig av saker till varandra (sedan 6 december 2026): en egen analys, en förstudie, en djupdykning, en one-pager eller en fri tanke. Den andra får en egen kopia på sin sajt, läsbar men aldrig sin egen, och en rad i morgonbriefen.

## Så går det till

1. **Knappen.** *Dela med Eric* står under rubriken på analysens, förstudiens, djupdykningens och one-pagerns sida (`src/components/DelaKnapp.astro`), och *Skicka en tanke till Eric* på sidan **Delat** (`/delat-med-mig/`, i menyn under Övrigt). Man kan skriva en rad till den andra ("Kolla grafen över marginalen"). Knappen syns bara när delningen är inställd (`delning.yaml`) och aldrig på det som själv kommit från den andra.
2. **Utskicket.** Workern (`POST /api/dela`, `worker/delning.js`) skriver en fil i `delat/ut/ÅÅÅÅ/` – `typ`, `id`, `till`, `titel`, `text`, `skriven` – och gör en commit, "Delat med Eric: …". Inget annat ändras.
3. **Kopian.** Arbetsflödet **Dela** (`.github/workflows/dela.yml`, `scripts/dela.py`) startar av pushen och kopierar till mottagarens repo:
   - **analys, förstudie, djupdykning:** filen till samma sorts mapp med id:t `<id>-fran-<avsändaren>` (t.ex. `forstudier/2026/2026-11-08-nvidia-fran-louise.md`), med bilderna och PDF:en och med `fran`, `delat` och `delat_text` i huvudet. Sajten visar den som vanligt, under en rad "Delat av Louise …".
   - **one-pager:** inte filen utan delningslänken ur `onepager/delat.yaml` – PDF:en som går att läsa utan inloggning (`adress` i `delning.yaml` + `/delat/<lank>/<id>-one-pager.pdf`). Saknar one-pagern delningslänk säger knappen det.
   - **tanke:** bara texten.
   Varje sak får dessutom en rad i mottagarens `delat/in/ÅÅÅÅ/` – `typ`, `fran`, `titel`, `text`, `lank`, `delat` – som sidan **Delat** och morgonbriefen (avsnittet *Delat med mig*) läser. Mottagarens egen kontroll (`scripts/kontroll.py`) körs före push; går den inte igenom skickas inget.
4. **Status.** Vad som hände med varje utskick – `skickat`, `stoppat` (ett stoppord) eller `fel` med orsaken – står i `delat/skickat.yaml` och på sidan Delat. Ett utskick som fastnat skickas igen med Actions → Dela → Run workflow (t.ex. efter en ny nyckel) – bara de som inte står som skickade.

## Inställningen – `delning.yaml`

| Fält | Vad |
| --- | --- |
| `med` | Namnet på den jag delar med – på knappen och i briefen. |
| `repo` | Mottagarens repo på GitHub, `ägare/namn`. Tomt = delningen är avstängd och knapparna syns inte. |
| `fran` | Mitt namn, som mottagaren ser det. |
| `adress` | Min sajts adress – one-pagerns delningslänk bygger på den. |
| `ta_emot` | Frivilligt. `separat`: det som delas med mig hamnar i `delat/kopior/` och syns bara under Delat (Erics sajt har det, så att det aldrig hamnar hos hans medförvaltare). Kräver samlingen `mottaget` och sidan `/delat-med-mig/<id>/`, som finns på Erics sajt. Utan fältet: bland de egna. |
| `stoppord` | Ord som aldrig får lämna sajten (t.ex. fondens interna namn). Ett utskick vars text innehåller något av dem stoppas, och sidan Delat säger vilket ord. |

**Nyckeln** är hemligheten `DELA_TOKEN` i repots inställningar på GitHub (Settings → Secrets and variables → Actions): en *fine-grained personal access token* som bara får skriva i mottagarens repo (Repository access: bara det repot; Repository permissions: Contents – Read and write). Den skapas av den som äger mottagarens repo och lämnas direkt, aldrig i chatten, i ett mail eller i repot. Den går ut efter den tid man valt; då står utskicken som `fel` ("nyckeln …") tills en ny lagts in. Handboken, kapitlet *Dela med varandra*, har stegen.

## Regler

- **Det delade är avsändarens.** En sak med `fran` i huvudet (och allt i `delat/in/`) är aldrig mina ord: den läses aldrig in i Tes-banken, Beslutsloggen eller som min analys, och ingen rutin skriver om den. Mottagaren kan läsa, kommentera i dagboken och spara den som vanligt.
- **Låst.** `delat/ut/`, `delat/in/` och kopiorna ändras aldrig för hand; `delat/skickat.yaml` skrivs bara av `scripts/dela.py`. Att ta bort en delad kopia hos sig är mottagarens sak – avsändaren kan inte dra tillbaka något som skickats.
- **Fonderna.** Det som delas lämnar min sajt. Det som rör fondernas innehav och affärer delas bara i den mån arbetsgivaren tillåter det – stopporden är ett skydd, inte en prövning.
- **Access** påverkas inte: den andra loggar aldrig in på min sajt, utan läser sin kopia på sin egen.
