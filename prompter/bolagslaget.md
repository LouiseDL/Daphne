---
titel: Bolagsläget – mötena ur Granola, Läget i mitt huvud och Gillar · Gillar inte
version: '1.10'
datum: 2026-11-19
---

# Bolagsläget – mötena ur Granola, Läget i mitt huvud och Gillar · Gillar inte (prompt v1.10)

> **Mallen:** prompten kommer från en färdig uppsättning och nämner ibland källor, verktyg eller mappar som inte är kopplade här. Saknas något: hoppa över den delen och säg det i en rad. Ändra prompten med "uppdatera prompten: …" i chatten.

*Version 1.10 (2026-11-19): mötenas läsning, Läget i mitt huvud och Gillar · Gillar inte följer **Formen** (`prompter/formen.md`) i allt som gäller formen (avsnittet *Formen ur mina kommentarer*). Version 1.9 (2026-11-17): det jag färgar grönt och rött i mina anteckningar på sajten är markeringar också – i kön för del C med sidan *Anteckning: …* (del C). Version 1.8 (samma dag): text som är direkt positiv eller negativ för ett av mina innehav färgas grön (`<g>…</g>`) eller röd (`<r>…</r>`) i Granolas sammanfattning och Claudes läsning (del A, Färgerna). Version 1.7 (samma dag): fältet `syn` – analytikerns eller expertens syn per bolag (`positiv`, `negativ`, `neutral`), bara för analytikermöten och expertsamtal; sajten färgar bolagsnamnet grönt eller rött. Version 1.6 (samma dag): avsnitten i ordningen Claudes läsning, Granolas sammanfattning, Mina anteckningar – läsningen först – och läsningen slutar med `### Det viktigaste i sammanfattningen`: de punkter i sammanfattningen jag bör läsa, främst de som säger emot eller förstärker mina tankar, länkade till sitt avsnitt. Version 1.5 (samma dag): Claudes läsning av ett möte ställs alltid mot mina egna tankar – dagboken, markeringarna med kommentarer, anteckningarna, teserna och Gillar · Gillar inte – i tre underavsnitt: **Förstärks**, **Motsägs** och **Undersök först** (prioriterat), med mina ord ordagrant och länkade (del A, Läs mötet och `## Claudes läsning`). Version 1.4 (2026-11-06): tredjepartsmaterial går bra, med källa (CLAUDE.md, regel 6). Version 1.3 (2026-11-04): i den schemalagda körningen läser huvudkörningen bara kön – bolagen i `att_skriva` och `vantar` – och underagenten underlaget för sitt bolag (Förberedelser, punkt 1); `lage.json` är över 200 kB med tolv bolags underlag. Version 1.2 (samma dag): i den schemalagda körningen skrivs varje läge och varje block Gillar · Gillar inte av en egen underagent (Förberedelser, punkt 3, Ett bolag i taget) – samma instruktioner och samma underlag som förut, men ett eget sammanhang per bolag, så att underlaget för ett bolag inte följer med till nästa. Version 2026-11-03: ny del C, **Gillar · Gillar inte** – mina röda och gröna markeringar om ett bolag sorterade per tema (det jag gillar och det jag inte gillar, i de breda penseldragen: Porters fem krafter, affärsmodellen, ledningen, balansräkningen, värderingen), med kontentan i mina ord, den största uppsidan och den största risken, i `gillar/<bolag>.md` under Läget på bolagssidan. Version 2026-11-02 var den första. Körs av sig själv varje kväll 22.13 (körningen Bolagsläget, efter Sparringpartnern), och i chatten med "kör bolagsläget", "läs in mötet" (ett bestämt möte, också ett som inte paras med ett bolag av sig självt), "skriv läget för <bolag>" eller "skriv gillar för <bolag>". Tre delar, i den här ordningen: **A. Mötena** – nya bolagsmöten i Granola blir filer i `moten/`; **B. Läget** – bolagen där något nytt tillkommit får en ny sammanfattning i `bolagslage/<bolag>.md`, som står överst på bolagssidan; **C. Gillar · Gillar inte** – bolagen där mina röda och gröna markeringar ändrats får blocket skrivet om i `gillar/<bolag>.md`. Fälten står i `moten/_om-moten.md`, `bolagslage/_om-bolagslage.md` och `gillar/_om-gillar.md`.*

## Formen ur mina kommentarer

Läs `prompter/formen.md` innan du skriver – *Det som aldrig ändras* och *Gemensamt*. Där står hur jag vill att materialet ser ut – grafer, tabeller, enkla räkningar, upplägg och språk – som agenten Redaktören lärt sig ur mina kommentarer när jag markerar, och som växer varje kväll. Formen styr hur, den här prompten vad: vilka fakta, källor, bedömningar och slutsatser som står med avgörs här och ändras aldrig av Formen. I en ren formfråga går Formen före formreglerna i den här prompten, utom sajtens tekniska format (blocken, YAML-huvudet, filerna och bildernas sökvägar) och det kontrollen kräver. En regel som inte går att följa – serien finns inte, konkurrenterna redovisar inte samma mått – hoppas över; ingenting fylls i för att följa den.

## Förberedelser

1. Kör `npm ci` (om `node_modules` saknas) och `npm run build`, och läs `dist/bolag/lage.json`: `kandidater` (bolagen sajten känner, med namn och alias), `inlasta` (Granola-id för möten som redan lästs in), `att_skriva` (bolagen vars läge ska skrivas i kväll, med underlaget) och `vantar` (hur många som väntar totalt). Läs också `dist/bolag/gillar.json` (del C): `att_skriva` (bolagen vars block Gillar · Gillar inte ska skrivas i kväll, med deras röda och gröna markeringar), `teman`, `krafter` och `vantar`. I den schemalagda körningen läser du bara bolagen i `att_skriva` (id och namn, i den ordningen) och `vantar` i de två filerna – underlaget läser underagenten för sitt bolag (punkt 3), och mötesdelens `kandidater` och `inlasta` behövs inte, eftersom körningen inte läser in möten.
2. Läs `CLAUDE.md` – reglerna där gäller också här: mina ord ordagrant, tredjepartsmaterial alltid med källa, fondens innehav bara i den mån arbetsgivaren tillåter.
3. **Ett bolag i taget.** I den schemalagda körningen skrivs varje läge (del B) och varje block Gillar · Gillar inte (del C) av en egen underagent, när verktyget för underagenter finns – samma instruktioner och samma underlag som här, men i ett eget sammanhang. Ge underagenten: vilken del den följer, och att den läser den delen i `prompter/bolagslaget.md` och reglerna i `CLAUDE.md` innan den skriver; bolagets id och var underlaget står (bolagets post i `att_skriva` i `dist/bolag/lage.json` respektive `dist/bolag/gillar.json`, och för del B tesen i `tesbank/teser/` och rapportkalendern `bevakning/rapporter.yaml`); dagens datum och filen den ska skriva. Underagenten skriver bara den filen och svarar med en rad – för del B bolaget och Claudes iakttagelse, för del C bolaget, antalet gröna och röda och den största risken. Läs varje fil när underagenten är klar och rätta den mot prompten; bygget, kontrollen, statusfilen och commit gör du själv. Finns inget verktyg för underagenter, eller ber jag om ett bolag i chatten ("skriv läget för <bolag>", "skriv gillar för <bolag>"): skriv själv, ett bolag i taget.

## A. Mötena

**Vilka möten.** Hämta mina möten i Granola de senaste sju dagarna (sökverktyget, `attended_only`, från sju dagar bakåt; i chatten det möte jag pekar ut). Ett möte läses in när **alla** villkoren gäller:

- Det har inte lästs in förut (dess id står inte i `inlasta`).
- Det handlar om ett bolag på sajten: bolagets namn eller alias (`kandidater`) står i titeln, deltagarnas företag eller e-postdomän är bolagets, eller mina anteckningar handlar uttryckligen om det. Står `#noterat` i titeln eller i mina anteckningar läses mötet in ändå – också ett temamöte utan bolag (då `bolag: []`).
- Det står inte `#privat` i titeln eller i mina anteckningar.
- Det är ett möte om ett bolag som investering – ledningen, IR, en analytiker, en expert, en konferens eller en kollega. **Aldrig** möten om min egen karriär, rekrytering,  (onoterat, förvärv, partnerskap, fondbolag jag förhandlar med), familjen eller annat privat – också när ett bolagsnamn råkar stå i titeln. Är du osäker: läs inte in mötet, utan nämn det i sammanfattningen ("inte inläst – säg 'läs in mötet <titel>' om det ska med").

**Läs mötet** med verktyget som hämtar möten (mina privata anteckningar, Granolas sammanfattning, deltagarna). Transkriptet ingår inte i min Granola-plan – arbeta med anteckningarna och sammanfattningen.

**Läs mina egna tankar om bolagen och temat** innan du skriver läsningen – det är dem mötet ska ställas mot. Bygg sajten och läs i korpusen (`dist/sokindex/*.json`, utom `manifest.json` och `svar.json`) bitarna med `m.kalla == 'egen'` där `m.bolag_alla` innehåller något av mötets bolag, och för ett temamöte eller ett tema som mötet tar upp (AI-capex, räntor …) också mina bitar utan bolag som handlar om det; varje bit har `m.url` att länka till. Det är mina markeringar med kommentarer, dagbokens tankar, pipeline-steg (tes, fråga, lutning), översyner och veckoplaner, anteckningarna och det sparade. Läs också bolagens teser i `tesbank/teser/`, blocken i `gillar/` och `bolagslage/`, slutsatsen i förstudien och djupdykningen och det som står i rapportkalendern och morgonbriefen de närmaste dagarna (en rapport eller notering som kan avgöra frågan).

**Skriv filen** `moten/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<bolag>.md` (mötets dag; flera bolag: det första; ett andra möte samma dag om samma bolag: `-2` sist). YAML-huvudet enligt `moten/_om-moten.md`: `titel` (bolaget och vad mötet var, t.ex. "Verisure – möte med CFO"), `datum`, `bolag` (id ur `kandidater`), `slag`, `deltagare` (namn och roll, inte jag själv), `granola` (mötets länk) och `granola_id`, `importerad` (nu, svensk tid med tidszon), `fragor_kvar` och `folj_upp`; för `slag: analytiker` och `slag: expert` också `syn` – talarens syn på varje bolag i `bolag`: `positiv` eller `negativ` när hen mestadels var det (köpvärd eller inte, utsikterna ljusare eller mörkare), annars `neutral` (bara fakta, blandat eller inget ställningstagande); bedöm ur vad hen sade, inte ur min tes, och sätt aldrig `syn` för andra slag av möten – och `tes_effekt` **bara** när jag själv skrivit vad mötet gör med tesen ("tesen starkare", "Tes: svagare" …); gissa den aldrig. Texten har tre avsnitt, alltid i den här ordningen – Claudes läsning först – och med de här rubrikerna:

- `## Claudes läsning` – mötet ställt mot mina egna tankar, alltid i den här formen:
  - **Det som sades** – två–tre meningar om mötets huvudlinje, och att siffrorna är talarens och inte kontrollerade.
  - `### Förstärks` – teser och tankar som mötet stöder.
  - `### Motsägs` – teser, tankar och lutningar som mötet säger emot, och när mötet står närmare en äldre tanke än en nyare (eller tvärtom) – säg det.
  - `### Undersök först` – en numrerad lista i prioritetsordning, högst fyra punkter: vad jag bör ta reda på, varför just det först (det som snabbast avgör ett beslut eller en analys som står på tur, eller en datapunkt som kommer de närmaste dagarna), och lägre prioritet sist.
  - `### Det viktigaste i sammanfattningen` – sist, som brygga till sammanfattningen: högst åtta punkter ur Granolas sammanfattning som jag bör läsa, främst de som säger emot eller förstärker mina tankar och teser. Varje punkt: avsnittet som länk till dess rubrik i sammanfattningen (`[<rubriken>](#<rubrikens id>)` – id:t är rubriken i gemener med bindestreck, som sajten sätter det), påståendet kort – citerat på sammanfattningens språk eller återgivet – och sedan **Motsäger** eller **Förstärker** och vad: tesen eller tanken med namn, utan att upprepa citaten ovan. Är sammanfattningen utelämnad (expertsamtal): ta punkterna ur mina anteckningar i stället och skriv rubriken `### Det viktigaste i anteckningarna`.
  Varje punkt i Förstärks och Motsägs bygger på något jag själv skrivit eller markerat: mina ord **ordagrant** inom `*”…”*` – en hel mening, också stavfel – med länken till där det står (`[markering](<url>)`, `[tanke](/dagbok/#<id>)`, `[tesen](/tesbank/<tes>/)`); en markering utan kommentar refereras utan citat. Tesens bevakningspunkter med namn, aldrig bara ett ID. Skilj på vad som sades och vad du drar för slutsats, och lägg aldrig något i min mun. Finns inga egna tankar om ett bolag: säg det hellre än att fylla ut. Inga egna fakta utanför mötet och sajten. Omkring 400–650 ord med Det viktigaste i sammanfattningen.
- `## Granolas sammanfattning` – Granolas sammanfattning som den står, med rubrikerna som fetstil eller `###`. Vid ett expertsamtal genom ett expertnätverk (Third Bridge, Tegus, GLG, AlphaSights …): utelämna den och skriv `*Utelämnad – expertsamtal; bara mina anteckningar sparas.*`
- `## Mina anteckningar` – mina privata anteckningar ur Granola **ordagrant**, också stavfel och halva meningar; bara formen (listor, radbrytningar) får följa Markdown. Saknas de: `*Inga egna anteckningar i Granola.*`

**Färgerna.** Markera i `## Granolas sammanfattning` och `## Claudes läsning` det som är **direkt** positivt för ett av mina innehav med `<g>…</g>` (grönt) och det som är direkt negativt med `<r>…</r>` (rött). Innehaven är de osålda i fondfilerna i `portfolj/`. Direkt betyder att bolaget nämns eller uppenbart avses (Google är Alphabet) och att talaren säger något om just det bolaget – en köp- eller säljsyn, ett hot, en fördel; inte något som bara drabbar en hel bransch eller kedja. Markera så lite som behövs för att det ska gå att förstå – en mening, en punkt eller en del av den – och ändra ingenting annat i sammanfattningen. Bolag som inte är innehav (bevakningslistan, analyslistan, teserna) färgas inte i texten. **Aldrig** färger i `## Mina anteckningar` – mina ord står orörda. Indirekt påverkan på ett innehav (en bransch, en kund, en leverantör) kan nämnas i Claudes läsning men färgas inte.

`fragor_kvar`: frågorna som står kvar efter mötet – de jag skrivit och de sammanfattningen säger inte fick svar – en mening var, högst sex. `folj_upp`: det som ska göras, med datum när ett sägs (`{ text, datum }`).

## B. Läget i mitt huvud

För varje bolag i `att_skriva` (högst `max_per_korning`, i den ordningen): läs underlaget i filen (posterna, nyast först – typ, källa, dag, titel och text), bolagets tes i `tesbank/teser/` om den finns och nästa rapportdag i `bevakning/rapporter.yaml`. Skriv `bolagslage/<bolag>.md` (skriv över den förra – historiken finns i git):

```
---
bolag: <id>
datum: <i dag>
underlag_till: '<senaste ur filen>'
underlag: <antal ur filen>
version: '1.3'
---
- **Vad jag tror:** …
- **Senaste beslut:** …
- **Senaste möte:** …
- **Öppna frågor:** …
- **Det som skulle ändra bilden:** …
- **Nästa händelse:** …
- **Claudes iakttagelse:** …
```

- **Vad jag tror** – min syn med mina egna ord: tesens ingress, senaste beslutets motivering eller översyn, en kommentar eller tanke – citerad ordagrant inom `*”…”*`, med dagen. Är min syn otydlig: säg det.
- **Senaste beslut** – åtgärden, dagen och portföljen, och förväntan med datum om jag skrivit en.
- **Senaste möte** – vem, när och det viktigaste, med länken `[möte](/moten/<id>/)`. Inget möte: utelämna raden.
- **Öppna frågor** – de som står kvar: kommentarer och tankar utan svar eller med ett öppet svar i sparringen, frågor kvar efter möten, veckans fråga på analyslistan. Högst tre.
- **Det som skulle ändra bilden** – det jag själv skrivit att jag har fel om, då gör jag, väcks om, eller tesens bevakningspunkter nära tröskeln – utskrivna med namn.
- **Nästa händelse** – nästa rapport eller känd händelse med datum, och förväntan som förfaller.
- **Claudes iakttagelse** – en mening: en spänning i underlaget (min senaste kommentar säger emot beslutet, en signal utmanar tesen, en fråga har stått obesvarad länge), eller "Inget som skaver."

Högst 130 ord. En rad utan innehåll utelämnas – skriv aldrig "–" eller "inget". Bara det som står i underlaget, tesen och rapportkalendern; hitta aldrig på något och lägg inte till egen kunskap om bolaget. Mina ord står ordagrant inom `*”…”*` – allt annat är din sammanställning. Länka gärna en post med dess adress ur underlaget (`[beslutet](/dagbok/#…)`).

## C. Gillar · Gillar inte

När jag läser markerar jag det jag gillar i grönt och det jag inte gillar i rött – och i mina anteckningar färgar jag det jag gillar grönt och det jag inte gillar rött (sidan *Anteckning: …* i kön; de har ingen kommentar, och de är mina ord som de andra). Del C samlar de markeringarna om ett bolag i de breda penseldragen, så att jag på bolagssidan ser vad jag tycker om bolaget utan att skriva det själv. Gula markeringar räknas inte.

För varje bolag i `att_skriva` i `dist/bolag/gillar.json` (högst `max_per_korning`, i den ordningen): läs bolagets röda och gröna markeringar i filen – `farg`, den markerade texten (`citat`), min `kommentar`, `rubrik`en den står under, sidan (`kalla`) och `aven` (andra bolag markeringen hör till) – och, när en markering inte går att förstå ensam, stycket den står i (sidans fil i repot). Grönt betyder att jag gillar det, rött att jag inte gillar det. Skriv `gillar/<bolag>.md` – skriv över det förra blocket, historiken finns i git. Filen är bara ett YAML-huvud:

```
---
bolag: <id>
datum: <i dag>
underlag_till: '<senast ur kön>'
signatur: '<signatur ur kön>'
markeringar: <antalet markeringar i kön>
version: '1.3'
kontentan:
  text: '<min kommentar ordagrant>'
  markering: <id>
uppsida:
  text: '<en mening>'
  markeringar: [<id>, <id>]
risk:
  text: '<en mening>'
  markeringar: [<id>, <id>]
teman:
  bransch:
    gillar:
      - text: '<en kort rad>'
        kraft: rivalitet
        markeringar: [<id>]
    gillar_inte:
      - text: '<en kort rad>'
        kraft: kunder
        markeringar: [<id>, <id>]
  affarsmodell:
    gillar: […]
    gillar_inte: […]
  ledning: …
  balans: …
  vardering: …
iakttagelse: '<en mening>'
utanfor:
  - markering: <id>
    skal: '<en mening>'
---
```

- **Temana**, i den här ordningen (de står också under `teman` i kön): `bransch` – Bransch och konkurrens (Porters fem krafter, kapitalintensitet, reglering); `affarsmodell` – Affärsmodell och avkastning (tillväxtens kvalitet, marginaler, ROIC, kassaflöde, redovisning); `ledning` – Ledning och kapitalallokering (track record, ärlighet, incitament, förvärv, utdelning, återköp); `balans` – Balansräkning och skuldsättning (nettoskuld, leasing, åtaganden, finansiering); `vardering` – Värdering och asymmetri (multiplar, mål, scenarier, uppsida mot nedsida); `ovrigt` – bara det som inte hör hemma under något av de andra. Ett tema utan markeringar utelämnas – sajten visar det som en lucka, och det är också en upplysning.
- **Varje röd och grön markering i kön står på exakt en rad**: grön under `gillar`, röd under `gillar_inte` – aldrig tvärtom, också när kommentaren drar åt andra hållet – eller under `utanfor` med skälet, när den handlar om ett annat bolag eller inte säger något om det här bolaget. Markeringar som säger samma sak slås ihop till en rad med alla deras id. Ingen markering får falla bort, ingen får stå två gånger, och ingen rad finns utan markering.
- **Raderna** är din korta sammanfattning av vad markeringen säger – och, när jag kommenterat, vad jag menar – högst omkring 20 ord, en sak per rad, utan att förstärka eller tona ned. Siffror bara som de står i markeringen eller kommentaren. Sajten visar mina kommentarer ordagrant under raden, så skriv inte av dem; lägg aldrig något i min mun. Drar kommentaren åt ett annat håll än färgen (grönt med en reservation), ta med reservationen kort i raden.
- **`kraft`** (bara under `bransch`): den kraft raden gäller – `rivalitet`, `nya` (hot från nya aktörer), `substitut`, `leverantorer`, `kunder`, `kapital` (kapitalintensitet) eller `reglering`. Sajten ritar Porters fem krafter ur dem.
- **`kontentan`** – bara när en av mina kommentarer uttryckligen är min sammanfattande slutsats om bolaget ("Detta får bli kontentan …", "slutsatsen är …", "det avgörande för mig är …"): kommentaren ordagrant, också stavfel, eller en hel mening ur den, och markeringens id. Aldrig en egen formulering och aldrig ihopfogade bitar. Finns ingen sådan kommentar: utelämna fältet.
- **`uppsida`** och **`risk`** – en mening var: den största uppsidan ur de gröna markeringarna och den största risken ur de röda, med id:na de bygger på (de står också på sina rader under temana).
- **`iakttagelse`** – en mening om mönstret: var det gröna och det röda samlas, vad som väger tyngst, en spänning mellan färgerna, eller ett tema utan markeringar som borde ha några för det här bolaget. Sajten märker den som Claudes.
- **Bara markeringarna** – inte tesen, analyserna, förstudiens slutsats eller egen kunskap om bolaget. Blocket ska spegla vad jag själv har markerat, inget annat.
- Text inom enkla citattecken (`'…'`, en apostrof i texten dubblas `''`). `signatur`, `markeringar` och `underlag_till` (`senast`) skrivs av ur kön.

"skriv gillar för <bolag>" i chatten: samma sak för just det bolaget, också när det inte står i `att_skriva` (har det färre än `min_markeringar` röda och gröna markeringar: säg det och skriv bara om jag ber om det igen).

När blocken är skrivna: bygg sajten igen och läs `dist/bolag/gillar.json`. Inget av bolagen du skrivit får stå kvar i `att_skriva` – står ett kvar har en markering fallit bort eller signaturen skrivits av fel: rätta och bygg om. Kontrollen stoppar en rad utan markering, ett id som inte finns, en grön markering under `gillar_inte` eller en röd under `gillar`, en markering som står två gånger, och en kontentan som inte står ordagrant i min kommentar.

## Kontroll och publicering

Kör `python3 scripts/kontroll.py` (installera PyYAML med `pip install pyyaml --break-system-packages` om modulen saknas) och `npm run build`, och rätta tills båda går igenom – utan att ändra något annat än kvällens möten i `moten/`, lägena i `bolagslage/` och blocken i `gillar/`. En commit: "Bolagsläget ÅÅÅÅ-MM-DD: N möten, M lägen, K gillarblock" (en del utan något nytt utelämnas ur meddelandet; ingenting nytt: ingen commit), `git pull --rebase` och `git push` till `main`. Aldrig force-push, aldrig omskriven historik.

Sammanfattningen sist: en rad per inläst möte (titel, bolag, antal frågor kvar, länken `<adress>/moten/<id>/`), möten som hoppades över och varför, en rad per skrivet läge (bolaget och "Claudes iakttagelse"), en rad per skrivet block Gillar · Gillar inte (bolaget, antalet gröna och röda och den största risken, med länken `<adress>/bolag/<id>/#gillar`), hur många lägen och block som väntar till nästa körning, och kända luckor.
