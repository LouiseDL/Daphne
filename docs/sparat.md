# Sparat

Det Louise sparar på sajten och hur Claude hjälper honom att spara.

<!-- Flyttat ur CLAUDE.md – början -->

## När Louise skriver i chatten

### "spara: …" (en länk, en text eller ett svar i sparringen – "spara detta")

Skriv aldrig i dagboken – också det sparade är Louises inlägg (`typ: sparat`). Svara med en länk som låter Louise spara med ett tryck: för en länk eller en anteckning `/sparat/?url=<adress>&titel=<titel>&kommentar=<hans ord>&tema=<tema>` (formuläret står ifyllt; adressens delar URL-kodade), för ett svar i sparringen `/sparring/#<svarets id>` (☆ Spara bredvid Läst) och för en hel sida sidan själv (☆ Spara bredvid PDF). Det sparade och märkt Att skriva om och inte använt tar nästa månadsbrev med (`prompter/manadsbrev.md`, *Det jag sparat*), och temats tråd (`/sparat/tema/<slug>/`) är underlaget när Louise ber om ett mail eller ett blogginlägg (`prompter/text.md`).

## Var det ligger och hur det hänger ihop

### `src/lib/sparat.ts`, `src/lib/spara.ts`, `src/components/SparadKort.astro`, `/sparat/`, `/sparat/tema/<slug>/`, `dist/sparat.json`

Sparat: det Louise sparat för att gå tillbaka till, tänka vidare på och skriva om – inläggen `typ: sparat` i dagboken (det senaste per id gäller, `borttagen: true` tar bort) med innehållet hämtat ur källan vid bygget (svaret ur `sparring/`, markeringen ur dagboken; `utdrag`, texten som den såg ut, som reserv) – och tankarna märkta Att skriva om (`markning: manadsbrev`). Märket Att skriva om (`skriva`, förr `manadsbrev`) förbrukas inte: ett månadsbrev (huvudets `sparat`) och en text i `texter/` (`underlag`) använder posten, kortet visar var (Använt i), och det som väntar är det märkta som inte använts någonstans. Varje tema har en sida – tråden: det sparade och alla tankar med temat i tidsordning, och texterna på temat (`temaLista`, `temaTrad`; samma tema skrivet på olika sätt är ett, `temaSlug`). `spara.ts` är knappen ☆ Spara och rutan i webbläsaren (varför, tema, Att skriva om; kvittensen `noterat-sparat` gäller tills sajten byggts om): på `/sparring/` bredvid Läst, i `src/lib/markera.ts` (verktygsraden – texten blir en gul markering – och rutan för en överstrykning) och i `Markeringar.astro` (hela sidan, bredvid PDF; `spara={false}` på Sparring). `dist/sparat.json` – `vantar`, `alla`, `tankar`, `teman` (trådarna) och `texter` – läser månadsbrevet och textprompten. Det sparade om ett bolag står i korpusen (fliken Allt på bolagssidan, sökningen). Ingen kö: det sparade väntar på en text, inte på Louise.

<!-- Flyttat ur CLAUDE.md – slut -->
