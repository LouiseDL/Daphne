---
titel: 'Cloudflare och databaserna'
ordning: 3
---

Cloudflare gör tre saker för sajten: **bygger och visar den**, **låser den** så att bara du (och de du väljer) kommer in, och **håller de små databaserna** som sajten behöver för det som inte är filer i repot. Allt ställs in en gång (Kom igång, steg 5–6); sedan sköter det sig självt.

## Delarna

| Del | Vad den gör för sajten | Var i Cloudflare | I `wrangler.jsonc` |
| --- | --- | --- | --- |
| **Workers** | Sajten själv: Cloudflare bygger den ur repot vid varje ändring (Workers Builds) och visar sidorna. En liten server, *Workern* (`worker/`), tar emot det du sparar på sajten – dagboken, markeringar, uppladdade filer – och skriver det till GitHub. | Workers & Pages → daphne | `main`, `assets` |
| **Access** | Inloggningen. Ingen kommer åt sajten utan att logga in med en e-post du godkänt. | Zero Trust → Access → Applications | `ACCESS_TEAM`, `ACCESS_AUD`, `SKRIVARE` |
| **D1** | En liten SQL-databas – *bufferten*. Markeringar och kvittenser (Läst, avbockningar, besked) sparas där först och läggs i repot samlade, så att inte varje klick blir ett nytt bygge. | Storage & Databases → D1 | `d1_databases` (BUFFERT) |
| **KV** | Ett nyckel–värde-lager: förteckningen över det som sökindexerats, utkasten i portföljsimuleringen och PDF:er som gjorts en gång. | Storage & Databases → KV | `kv_namespaces` (SOK_KV) |
| **Vectorize** | En vektordatabas för sökningen på *betydelse*: "vad har jag tänkt om prissättningsmakt?" hittar rätt även när orden skiljer sig. | AI → Vectorize | `vectorize` (SOK_INDEX) |
| **Workers AI** | Gör om texterna till vektorer åt Vectorize. | AI → Workers AI | `ai` |
| **Browser Run** | En webbläsare i molnet som gör PDF:er av sidorna (knappen PDF). | – | `browser` |
| **Hemligheter** | Nycklar som aldrig står i repot: `GITHUB_TOKEN` (och valfritt `ANTHROPIC_API_KEY`). | Workers & Pages → daphne → Settings → Variables and Secrets | – |

Arbetsflödet **Cloudflare-uppsättning** (repot → Actions) skapar D1, KV och Vectorize och skriver in deras id:n. Det går att köra igen – det som redan finns skapas inte en gång till.

## Vad kostar det?

Till att börja med ingenting utöver domänen. Gratisnivåerna räcker långt för en person:

- **Workers:** 100 000 anrop om dagen.
- **D1:** 5 GB lagring, 5 miljoner lästa och 100 000 skrivna rader om dagen.
- **KV:** 1 GB, 100 000 läsningar och 1 000 skrivningar om dagen.
- **Vectorize:** 5 miljoner lagrade och 30 miljoner sökta dimensioner i månaden – sökindexet för ett par års briefer och analyser.
- **Access:** gratis för upp till 50 användare.

Slår sajten i taket på något (det syns som fel i *Workers & Pages → daphne → Logs*) går det att byta till Workers betalplan, från 5 dollar i månaden. Gränserna ändras ibland – Cloudflares prissida har de aktuella.

## Lägga till en egen databas

Vill du att sajten ska komma ihåg något nytt som inte passar som fil i repot – t.ex. röster, en logg som skrivs ofta eller stora tabeller – beskriv det för Claude:

> Jag vill kunna bocka av bolag på bevakningslistan direkt på sajten och se vem som bockade när. Var ska det sparas?

Claude föreslår rätt sort och gör ändringarna i koden och i `wrangler.jsonc`. Du behöver bara skapa själva databasen i Cloudflare – i panelen eller genom att lägga till den i arbetsflödet Cloudflare-uppsättning och köra det. Tumregler:

- **Filer i repot** (det vanliga): allt du vill kunna läsa, söka i och ha historik på – dagbok, analyser, teser, beslut. Gratis och syns i GitHub.
- **D1:** många små skrivningar, eller data du vill fråga i med SQL.
- **KV:** enkla uppslag på en nyckel, som en cache.
- **Vectorize:** sökning på betydelse.
- **R2** (finns också): stora filer som PDF:er och bilder, om repot blir för stort.

## Om säkerheten

- Repot är privat, och sajten bakom Access. Det enda som går att läsa utan inloggning är delningslänkar du själv skapar för one-pagers (`/delat/…`) – och de måste släppas igenom i Access (en egen Access-applikation för `/delat/` med policyn *Bypass*), annars fungerar de inte utanför inloggningen.
- Nycklar läggs aldrig i repot eller i chatten: de läggs i Cloudflare (Variables and Secrets) eller i GitHub (Secrets and variables → Actions). Claude ber aldrig om en nyckel i chatten – står det någon gång en nyckel i repot: byt ut den direkt där den skapades.
- `SKRIVARE` är den enda adress som får spara. Andra du släpper in i Access kan läsa men inte skriva.
- Förvaltar du fonder åt en arbetsgivare: kontrollera vilka regler som gäller för att lägga fondens innehav och affärer på ett privat system innan du gör det.
