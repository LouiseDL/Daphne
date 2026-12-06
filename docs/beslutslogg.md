# Beslutsloggen

Beslutsloggen, Claudes kommentarer till Facit och Skicklighet, och affärerna som lämnas i chatten.

<!-- Flyttat ur CLAUDE.md – början -->

## När Louise skriver i chatten

### "affär: köpte 2 % Hoist privat på 180, därför att …" (eller "… i fonden")

Lägg in affären i `beslutslogg/beslut.yaml` direkt, med fälten i veckoprompten (2 f): `id` (ÅÅÅÅ-MM-DD-bolag; fondens id sist, t.ex. `-fond2`, när samma bolag handlas i flera fonder samma dag), `datum` (i dag om inget annat sägs), `portfolj` (fondens id: `fond1`, `fond2` eller `fond3` – fråga om det inte framgår), `typ`, `atgard`, `storlek`, `kurs`, `overtygelse` om jag angett den (annars null), `motivering` – mina ord ordagrant, `flagga` – dagens morgonbrief för bolaget (⚪/🟡/🔴 och dag, eller "Ej i innehavstabellen – ingen flagga"), `datapunkt` – den jag angett, annars "Tolkning: …", `malkurs` och `valuta` – målkursen jag angett (frivillig: har jag inte angett någon står fälten inte med – gissa aldrig), och facit null. Uppdatera vikten i portföljfilen om jag angett den, och ett helt sålt innehav får `salt`. Kör kontrollen, commit "Affär ÅÅÅÅ-MM-DD <bolag>" och push. Veckokörningen lägger inte in samma affär igen.

### "motivering <id>: …" (eller Skriv motivering på sajten)

Fyll i motiveringen för en affär som står med `'–'`: mina ord ordagrant, en gång (kontrollen släpper igenom just det). `motivering_not` står kvar, med tillägget "Motiveringen lämnad ÅÅÅÅ-MM-DD." Commit "Motivering <id>" och push.

## Var det ligger och hur det hänger ihop

### `beslutslogg/kommentar-facit.md`, `kommentar-skicklighet.md`

Claudes kommentar till sidorna Facit och Skicklighet – läsning av utfallen och mönstren med rekommendationer, daterad; skrivs om av månadsbrevet (prompten, "Sparande i repot"). Aldrig Louises ord – Louises motiveringar citeras, bedöms och skrivs inte om.

### `beslutslogg/beslut.yaml`

`hedge: true` = en motvikt (indexterminen) som inte räknas i Skicklighet. `speglar: <id>` = en affär i en annan fond gjord samma vecka, i samma bolag och riktning som en affär i den första fonden: motiveringen är den affärens ordagrant, övertygelse, risk/reward, varför nu, målkurs och värdedrivare hämtas ur den första affärens dagboksinlägg, den kompletteras i den affären och räknas en gång i Skicklighet – där. `ingen_motivering: true` = en äldre affär (från tiden innan fonden kom in på sajten) där ingen motivering begärs: den står med `'–'` men inte i köerna Skriv motiveringarna och Komplettera besluten. De affärerna räknas inte heller i Facit och Skicklighet – portföljens `facit_fran` (före den dagen fick Louise inte handla som han ville) – och har facit "Mäts inte" vid alla horisonter, så att veckokörningen inte fyller i dem. `malkurs` och `valuta` står bara på affärer lämnade i chatten – annars står målkursen i dagboken (beslutet eller en komplettering); sajten tar den senaste ur båda. `noteringar.md`: en notering per vecka.

<!-- Flyttat ur CLAUDE.md – slut -->

## Bolaget som enhet över portföljerna

Ett bolag är en enhet över alla portföljer. Har jag redan investerat i bolaget i en portfölj är ett köp i en annan portfölj ingen nyinvestering utan ett tillköp i samma investering – också när posten är ny i den portföljen (`Köp, ny post`, `0 → …` står kvar i loggen; det är sant för portföljen). Utfallen mäts ändå per portfölj, mot portföljens index, och totalt.

- **Vem ägde bolaget:** `agareIAndraPortfoljer()` i `src/lib/data.ts`, ur Beslutsloggen och portföljfilerna. En portfölj äger bolaget efter ett köp tills hela posten sålts; ett innehav som fanns när loggen började från loggens första dag (en portfölj utan affärer från `per` i portföljfilen). I en portfölj med `facit_fran` räknas bara poster köpta därefter. En avslutad portfölj äger inget efter `avslutad`; motvikter räknas inte. Samma dag går fond1 före fond2 före fond3.
- **Nyinvestering** (`arNyinvestering`): falsk när en annan portfölj ägde bolaget, också om rutan kryssats i – Fyll i allt är då inte förvalt i formuläret. Formuläret kryssar inte i rutan och säger vem som äger bolaget (dagens innehav; för en affär ur kön ägandet på affärens dag, `agsI` i skrivdata).
- **Skicklighet** (`src/lib/skicklighet.ts`): kategorin blir `okning` (märkt *ny i portföljen*, `nyIPortfoljen`); `enhet` är episoden över alla portföljer (samma 45-dagarsregel som `episod`), tranchen räknas i enheten och de stora utfallen följs upp en gång per enhet. De speglade affärerna (`speglar`) räknas på den andra fondens sida men inte i totalen (`speglade`).
- **Sidorna:** `/facit/` och `/skicklighet/` är totalen, `/facit/<portfölj>/` och `/skicklighet/<portfölj>/` portföljens egna affärer (också de speglade) mot dess index – `src/pages/facit/[...portfolj].astro`, `src/pages/skicklighet/[...portfolj].astro` och raden `src/components/VyVal.astro`. En portfölj får en sida när den har affärer i loggen.

