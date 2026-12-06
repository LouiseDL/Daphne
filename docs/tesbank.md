# Tes-banken

Filerna i `tesbank/` och hur förslagen får besked. Hur teserna skrivs, prövas och uppdateras står i `prompter/veckobrev.md` ("Tes-banken").

<!-- Flyttat ur CLAUDE.md – början -->

## När Louise skriver i chatten

### "godkänn F3", "avvisa F3", "ändra F3: …" – eller knapparna Godkänn, Ändra och Avvisa på sajten

I chatten: förslaget i `tesbank/oversikt.md` får status; godkänt förs in som punkt i tesen enligt veckoprompten – utom Formens förslag (`slag: form`, `agent: redaktoren`), där godkänt förs in som en regel i `prompter/formen.md` enligt `bevakning/agenter/redaktoren.md` (*Mina besked*). Kontrollen, commit "Förslag F3: godkänt" (avvisat, ändrat) och push. På sajten (Att göra → Förslag, de brådskande också på startsidan, tesens sida – och under svaret på `/sparring/` för mina teser ur sparringen) blir mitt besked ett inlägg i dagboken (`typ: forslag`, med `forslag` och `besked`: `godkant`, `andrat` – min lydelse är texten –, `avvisat` med skälet som text, eller `angrat`, som tar tillbaka det förra; det senaste per förslag gäller). Veckokörningen för in beskeden ("Ur dagboken", *Besked om ett förslag*) – utom förslagen till åtgärd i förväg, som kvällskörningen Sparringpartnern för in samma kväll sedan 25 november 2026 (agentens *Mina besked*), och Formens, som Redaktören för in; beskeden om Sparringpartnerns egna förslag (`agent: sparringpartnern`) för agenten själv in vid sin nästa körning. "för in förslagen" gör det direkt: samma sak för alla besked som inte förts in, kontrollen, commit "Förslag F3, F16: godkända" (avvisade, ändrade) och push.

## Var det ligger och hur det hänger ihop

### `tesbank/oversikt.md`

Kalender, förslag, läget just nu, tvärgående variabler. Förslagen (`forslag`): veckokörningens skärpningar och Sparringpartnerns – mina teser ur kommentarerna och tankarna (`slag: tes`, `citat`, `datapunkt`, `dom`, `sparring`; `tes`, eller `ny_tes` för tesen som skapas när jag godkänner – ett bolag utanför portföljfilerna med `bolag` och `namn`, eller ett tema med `tema: true` och `namn`).

Förslag till **åtgärd i förväg** (`slag: iforvag`, `punkt`, `agent: claude`; sedan 13 november 2026): en punkt som saknar åtgärd får ett förslag – åtgärden efter "Förslag:" i `text`, skälet i `notering` – så att Louise godkänner, ändrar eller avvisar med ett klick i stället för att skriva åtgärden själv. Godkänt blir åtgärden punktens `atgard` (`atgard_forslag: <id>` – Claudes ord, godkända av Louise), ändrat gäller hans lydelse ordagrant (`atgard_dagbok`), avvisat lämnar punkten utan åtgärd och utan ny påminnelse. Veckoinförandet lägger förslagen för nya punkter och för in beskeden (`prompter/veckobrev.md`, *Utan brev* 3 och *Besked om ett förslag*). På sajten står punkten i kön Förslag i stället för i Punkter utan åtgärd (`src/lib/koer.ts`), kortet är `ForslagKort.astro` (märkt Åtgärd i förväg) och punkten på tesens sida länkar till förslaget (`PunktKort.astro`). Skriver Louise hellre åtgärden själv går det som förut på punkten (dagboken, `typ: atgard`, `val: i-forvag`).

### `tesbank/teser/<bolag>.md`

En tes per fil; bevakningspunkterna i YAML-huvudet. Teserna gäller bolaget, oavsett portfölj. Sajten skriver ut punkterna: där en text säger "VSURE-1" visas punktens `namn`, och ett tryck visar bolaget, läget och tröskeln (`src/lib/md.ts`, `src/middleware.ts`) – så `namn` ska säga vad punkten gäller och gå att läsa i löptext. ID:n står kvar i filerna.

### `tesbank/kursnivaer.yaml`

Kursnivåerna ur analyserna som tal (säljnivå, golv, basvärde …), med tes och punkt. En nivå tas aldrig bort – den får `stangd`.

### `tesbank/bilaga.md`

Källförteckning och ändringslogg.

<!-- Flyttat ur CLAUDE.md – slut -->
