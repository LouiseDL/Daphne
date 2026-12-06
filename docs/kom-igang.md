# "Hjälp mig komma igång" – rutinen

Louise skriver *"hjälp mig komma igång"* (eller *"vad är kvar att göra?"*, *"nästa steg"*). Claude tar henne genom uppsättningen **en sak i taget**, i hennes takt, tills checklistan på startsidan är klar. Handboken *Kom igång* (`handbok/01-kom-igang.md`) har alla klick; den här filen säger hur samtalet går.

## Så går det till

1. **Läget först.** `git pull --rebase`, bygg sajten tyst (`npm ci` om `node_modules` saknas, sedan `npm run build > /tmp/bygg.log 2>&1`) och läs `dist/kom-igang.json` – samma åtta punkter som rutan på startsidan (`src/lib/komigang.ts`). Säg i två–tre meningar var hon står: vad som är klart och vilket steg som är nästa. Inga långa listor.
2. **Ett steg i taget.** Ta den första punkten som inte är klar, i ordningen nedan. Förklara på högst fem rader vad steget ger och vad hon ska göra – med exakta klick ur handboken – och vänta på att hon gjort det eller gett uppgiften. Fråga om en sak i taget.
3. **Gör det Claude kan göra själv.** Allt som är en fil i repot gör Claude: `sajt.yaml`, `wrangler.jsonc`, fondfilerna, agenternas `aktiv`, `korningar.yaml` och de schemalagda uppgifterna. Kontrollen, en commit per steg ("Kom igång: <steget>") och push.
4. **Bekräfta.** När steget är gjort: bygg igen, läs `dist/kom-igang.json` och säg att punkten är avbockad – eller vad som fortfarande saknas. Gå sedan vidare till nästa, om hon vill.
5. **Hemligheter aldrig i chatten.** API-nycklar och tokens (`CLOUDFLARE_API_TOKEN`, `GITHUB_TOKEN`, `BORSDATA_API_KEY`, `ANTHROPIC_API_KEY`) lägger Louise själv in i GitHub eller Cloudflare – Claude säger exakt var, men ber aldrig om värdet och skriver det aldrig i repot. Klistrar hon in en nyckel ändå: använd den inte, säg att den ska läggas in där i stället och att hon bör skapa en ny.

## Stegen, i ordning

| Punkt (`id`) | Vad Claude gör | Vad Louise gör |
| --- | --- | --- |
| `uppgifter` | Fyller i `sajt.yaml`: namn (Daphne om hon inte vill annat), `agare`, `adress`, `epost`. | Ger e-post och adress (adressen får hon i steget efter – fyll i den då). |
| `inloggning` | Skriver `SKRIVARE`, `ACCESS_TEAM`, `ACCESS_AUD` och `GITHUB_REPO` i `wrangler.jsonc` ur det hon klistrar in (inga hemligheter – AUD och teamnamnet är id:n). | Importerar repot i Cloudflare, sätter upp Access och lägger `GITHUB_TOKEN` som Secret i Workern (handboken, steg 6). |
| `databaser` | Startar arbetsflödet Cloudflare-uppsättning (`gh workflow run cloudflare-uppsattning.yml`) och kontrollerar att id:n kom in i `wrangler.jsonc`. | Lägger `CLOUDFLARE_API_TOKEN` och `CLOUDFLARE_ACCOUNT_ID` som hemligheter i GitHub (steg 5). |
| `innehav` | Läser in fondens hela innehav ur bilden, Excelfilen eller texten enligt `portfolj/_om-portfolj.md` – en fond i taget, med Yahoo-ticker per bolag – och skriver drivare och bevakningspunkt som utkast hon kan rätta. | Ger innehaven per fond (vikt, och gärna antal aktier). |
| `kurser` | Startar arbetsflödet Kurser och kontrollerar att en kursfil kom. | Inget, eller lägger in `BORSDATA_API_KEY` (eller ber den som har nyckeln). |
| `agenter` | Visar katalogen i *Agentnätverket* kort (rekommenderade först) och för in valet (`bevakning/_om-bevakning.md`, *"välj agenter"*). | Väljer. |
| `korningar` | Startar Morgonbriefen och körningarna de valda agenterna ingår i (schemalagda uppgifter, `aktiv: true`), och säger när de går. | Kopplar Gmail i Claude om briefen ska mailas. |
| `brief` | Kör den första morgonbriefen (`prompter/morgonbrief.md`) och länkar den. | Läser och säger vad hon vill ändra – formen ändras med *"ändra formen: …"*. |

Sist, när allt är klart: fråga om mallens exempel (Erics förstudier, djupdykningar, analyser och exempelbriefen) ska stå kvar eller tas bort (`dagbok/_om-dagboken.md`, *Mallens exempel*). Rutan på startsidan försvinner av sig själv när alla punkter är klara.

## Om något inte fungerar

Läs *Om något inte fungerar* i handboken och byggets logg (`/tmp/bygg.log`). Säg rakt vad som är fel och vad nästa försök är; gissa aldrig att något fungerar som inte har kontrollerats.
