# Mötena

Möten ur Granola – bolagsmöten, analytikermöten, expertsamtal och övriga – en fil per möte: `moten/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<bolag>.md` (ett andra möte samma dag om samma bolag: `-2` sist). Läses in av körningen Bolagsläget varje kväll 22.13 och i chatten med "läs in mötet" (`prompter/bolagslaget.md`, del A). Sidorna är `/moten/` – i kategorier efter `slag`: Bolagsmöten (`ledning`, `ir`), Analytikermöten (`analytiker`), Expertsamtal (`expert`) och Övriga möten (`konferens`, `kollega`, `annat`), med ankarna `#bolagsmoten`, `#analytikermoten`, `#expertsamtal` och `#ovriga` (`KATEGORIER` i `src/lib/moten.ts`) – och `/moten/<id>/`; mötet står också på bolagssidan under fliken Allt, frågorna som står kvar under Mina frågor och teser, och texten finns i sökningen på betydelse.

**Vilka möten.** Möten om ett bolag på sajten – namnet i titeln, deltagarnas företag eller mina anteckningar – och möten där jag skrivit `#noterat`. Aldrig möten märkta `#privat`, och aldrig möten om min karriär, , familjen eller annat privat. (Mappar i Granola kräver en betald plan; därför paras mötena med bolagen i stället.)

**Det som sparats ändras aldrig.** Mina anteckningar står ordagrant, och `scripts/kontroll.py` stoppar bygget om en sparad fil ändrats eller tagits bort. Ett möte som ska läsas in på nytt blir en ny fil (`-2`).

## Fälten

| Fält | Vad |
| --- | --- |
| `titel` | Bolaget och vad mötet var, t.ex. "Verisure – möte med CFO" |
| `datum` | Mötets dag (ÅÅÅÅ-MM-DD) |
| `bolag` | Lista med bolagens id (som i portföljfilerna, teserna och analyslistan); tom för ett temamöte. Ett analytikermöte om en hel sektor får de bolag som diskuterades i sak, det viktigaste först (det ger filnamnet) |
| `slag` | `ledning`, `ir`, `analytiker`, `expert`, `konferens`, `kollega` eller `annat` – avgör kategorin på `/moten/` (`analytiker` = Analytikermöten, t.ex. en sälj-sidesanalytiker på ett analyshus) |
| `deltagare` | Namn och roll, inte jag själv |
| `granola`, `granola_id` | Länken till mötet i Granola och dess id – så att samma möte aldrig läses in två gånger |
| `importerad` | När filen skrevs (ISO-tid med tidszon) |
| `syn` | Bara analytikermöten och expertsamtal: talarens syn per bolag – `positiv`, `negativ` eller `neutral` (prompten v1.7). Bolagsnamnet blir grönt eller rött på `/moten/` och mötessidan; neutral får vanlig färg |
| `tes_effekt` | Bara när jag själv skrivit det: per bolag `starkare`, `oforandrad` eller `svagare` |
| `fragor_kvar` | Frågorna som står kvar efter mötet, en mening var |
| `folj_upp` | Det som ska göras: `{ text, datum }` (datum frivilligt) |

## Texten

Tre avsnitt, i den här ordningen – Claudes läsning först – och med de här rubrikerna:

- `## Claudes läsning` – mötet ställt mot mina egna tankar (dagboken, markeringarna med kommentarer, anteckningarna, teserna, Gillar · Gillar inte): **Det som sades**, sedan `### Förstärks`, `### Motsägs` och `### Undersök först` (prioriterat) och sist `### Det viktigaste i sammanfattningen` – punkterna i sammanfattningen jag bör läsa, främst de som säger emot eller förstärker mina tankar, länkade till sitt avsnitt (v1.6) – mina ord ordagrant och länkade, sedan 17 november 2026 (`prompter/bolagslaget.md` v1.5). Claudes ord, aldrig mina.
- `## Granolas sammanfattning` – Granolas sammanfattning som den står (utelämnad för expertsamtal genom ett expertnätverk).
- `## Mina anteckningar` – mina privata anteckningar ur Granola, ordagrant.

**Färgerna**: i Granolas sammanfattning och Claudes läsning står det som är direkt positivt för ett av fondernas innehav inom `<g>…</g>` och det som är direkt negativt inom `<r>…</r>` – sajten visar det grönt och rött (`fargMarkering` i `src/lib/loader.ts`) och förklarar färgerna ovanför texten. Aldrig i mina anteckningar.

Sökningen och fliken Allt märker avsnitten efter vems ord de är: mina anteckningar som mina ord, sammanfattningen som möte och läsningen som Claudes.

<!-- Flyttat ur CLAUDE.md – början -->

## Var det ligger och hur det hänger ihop

### `moten/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<bolag>.md`

Bolagsmötena ur Granola (körningen Bolagsläget, `prompter/bolagslaget.md` del A): `titel`, `datum`, `bolag`, `slag`, `deltagare`, `granola`/`granola_id`, `importerad`, `fragor_kvar`, `folj_upp` och – bara när jag skrivit det – `tes_effekt`; texten i tre avsnitt: `## Claudes läsning`, `## Granolas sammanfattning` och `## Mina anteckningar` (ordagrant). Fälten i `moten/_om-moten.md`. Låsta när de sparats – ett möte som läses in på nytt blir en ny fil (`-2`). Sidorna `/moten/` och `/moten/<id>/` (markeringar som i förstudierna); frågorna kvar står under Mina frågor och teser på bolagssidan (`src/lib/fragor.ts`).

<!-- Flyttat ur CLAUDE.md – slut -->
