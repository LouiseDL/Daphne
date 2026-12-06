# AI-analyser

Analyser som Claude gjort när Louise bett om det i chatten – en värdering, en genomgång av ett bolag, ett svar på en fråga om ett innehav – och publicerat på sajten under Läsning → Analyser → AI-analyser. Claudes ord och bedömningar, aldrig Louises: de står inte bland hans egna analyser (`analyser/`, sidan Analyser) och läses aldrig in i Tes-banken som hans analys.

## När Louise skriver i chatten

### "publicera analysen under AI-analyser" (eller "lägg upp analysen på sajten") – om en analys Claude gjort i chatten

1. Hämta repot (`git pull --rebase`).
2. Spara analysen som Markdown i `ai-analyser/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<bolag>-<kortnamn>.md`: dagen analysen skrevs, bolagets id som i portföljfilerna (`kinnevik`) och ett kort namn i gemener med bindestreck (`sotp`). Filnamnet utan `.md` är sidans id – `/ai-analyser/<id>/`.
3. Texten är analysen som den levererades i chatten, ordagrant – Word-filen konverterad (`pandoc -t gfm --wrap=none`) och städad: rubrikerna `##` och `###` (sidans rubrik är `titel`), tabellerna som Markdown-tabeller, källorna som länkar som i originalet, och inga `<img>`, `<div>`, stilar eller skript.
4. Graferna som filer i `public/bilder/ai-analyser/<id>/` (PNG eller JPG, under 2 MB), på en egen rad – `![Grafens rubrik](/bilder/ai-analyser/<id>/<namn>.png)` – med källan kursiv på raden under, i samma stycke.
5. Originalen – Word-filen, Excel-modellen – i `public/ai-analyser/<id>/`, länkade i huvudet (`original`). Se först efter att filerna inte har något som inte hör hemma i repot: inga hemligheter eller kontonummer, inga personuppgifter i filens egenskaper, och inga hela PDF-filer ur analyshusen (CLAUDE.md, regel 6 och 7) – analyshusens rapporter och expertsamtal får refereras, citeras och visas som bild, med källa, men alltid utan vattenstämpeln (mottagarens namn, e-post och tid – `scripts/vattenstampel.py` eller beskuren bild).
6. Huvudet med fälten nedan. Kontrollen, commit "AI-analys <bolag> ÅÅÅÅ-MM-DD", push, och svara med länken `<adress>/ai-analyser/<id>/`.

En ny version av en analys blir en ny fil med en ny dag – den gamla står kvar, som förstudierna.

### När Claude skriver en analys i chatten – Formen

En analys Louise ber om i chatten skrivs efter `prompter/formen.md` – *Det som aldrig ändras*, *Gemensamt* och *Analysutkast och AI-analyser* – hur han vill att materialet ser ut, lärt ur hans kommentarer (`formen/_om-formen.md`). Formen styr hur; vad analysen tar med och kommer fram till avgörs av underlaget och Louises fråga. Ber han om ändringar i formen medan analysen skrivs gäller de den analysen; vill han att de ska gälla framöver säger han "ändra formen: …", och hans kommentarer på sajten när analysen publicerats blir förslag till Formen av Redaktören.

### Grön och röd text – när Louise ber om det

Det som talar för caset kan stå i grön text och det som talar emot i röd: `<span class="pos">…</span>` och `<span class="neg">…</span>` i Markdown-texten, med raden *Grön text talar för caset, röd text talar emot.* under nyckeltalen. Det är briefernas riktningsklasser (`global.css`); på analyssidan står de i `--green` och `--red` utan fetstil, eftersom hela meningar står i färg. Bara de två klasserna, aldrig stilar eller andra element; markeringarna fungerar som vanligt över färgad text. I Word-originalet har texten samma färger. Den första: `2026-11-11-flatexdegiro-aktiecase`.

### Den interaktiva versionen – när analysen levererades som en artefakt (en sida med reglage) i chatten

Texten (steg 2–6) görs alltid: sökningen, fliken Allt, markeringarna, Sparringpartnern och PDF:en läser den. Den interaktiva sidan läggs till bredvid, aldrig i stället.

1. Spara artefakten som `public/ai-analyser/<id>/interaktiv.html` – en hel sida (`<!doctype html>`, `<head>` med `charset`, `viewport`, `<title>` och samma `Content-Security-Policy` som regeln i `public/_headers`, utom `sandbox` och `frame-ancestors` som bara går som header), med artefaktens innehåll oförändrat.
2. Se efter att den klarar spärren: bara inbäddade skript och stilar, typsnitt från Google Fonts och bilder som `data:` – inga externa skript, inga anrop ut (`fetch`, XHR), ingen `localStorage` och ingen `window.open`. Det som behöver mer gör om sidan i stället för att lätta på spärren.
3. Sajten hittar filen på namnet; huvudet ändras inte. En sparad analys kan därför få sin interaktiva version i efterhand – en ny fil i mappen, den låsta texten rörs inte.
4. Bygg sajten och öppna `/ai-analyser/<id>/interaktiv/`: talen ska stämma med texten och reglagen räkna om.

### De interaktiva delarna i texten – när artefakten räknar med en modell

Graferna och tabellerna i texten som bygger på artefaktens modell görs till delar som räknar om på analysens egen sida – en sida och en rullning, i sajtens stil, i stället för en artefakt i en egen ruta. Texten med bilderna och tabellerna står kvar under; en del visas i stället för dem först när den laddat.

1. Skriv delarna i en fil, `public/ai-analyser/<id>/delar.html`: modellen ur artefakten och en del per graf eller tabell, vald med `#namnet` i adressen (utan namn visar filen alla delar). En del visar samma sak som blocken den ersätter – samma rader, rubriker, avrundning och källa – och räknar om när kursen eller antagandena ändras. Sajtens färger och typsnitt, och samma spärr som den interaktiva versionen: bara inbäddat, typsnitten från datorn, inga anrop ut och ingen lagring. Stämmer en färg i texten ("blå staplar") behåller grafen den.
2. Delen talar med sidan med `postMessage` (`{ noterat: 1, typ, del }`): `redo` med höjden när den ritat första gången, `hojd` när höjden ändras, `andra` med scenariot och antagandena när man drar i den och `resultat` med DCF-värdet till raden överst. Sidan skickar `lage` – kursen, scenariot och antagandena – till alla delar. Delen ritar om direkt när den får ett meddelande, inte i nästa bildruta, så att också en del utanför skärmen har rätt höjd.
3. Lista delarna i `public/ai-analyser/<id>/delar.json`: `fil`, `kurs` (kursen analysen räknar med), `scenarier` (`id` och `namn`; det första är analysens eget fall) och `delar` – per del `id`, `rubrik` (rubrikens id på sajten, som `känslighet-wacc--terminaltillväxt`), `ersatter` (blocken under rubriken som delen visar i stället för: `bild`, `tabell` och `etikett`, ett stycke med bara fetstil) och `titel` (ramens namn för skärmläsare).
4. Bygg sajten och öppna analysen: med analysens kurs och fall ska varje del visa samma tal som texten (jämför tabell för tabell), och kursen, scenariot och reglagen ska slå igenom i alla delar. Kontrollen prövar listan, att rubrikerna finns och spärren.

## Var det ligger och hur det hänger ihop

### `ai-analyser/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<bolag>-<kortnamn>.md`

| Fält | Vad |
| --- | --- |
| `titel` | Analysens titel – sidans rubrik. |
| `bolag`, `namn` | Bolagets id (samma som i portföljfilerna och på `/bolag/<id>/`) och namn. |
| `datum` | Dagen analysen skrevs – samma som i filnamnet. |
| `av`, `modell` | Vem som skrev den (Claude) och modellen. |
| `fraga` | Frågan analysen svarar på, med Claudes ord – inte ett citat. |
| `sammanfattning` | Slutsatsen i en eller två meningar: överst på sidan, i listan och i sökningen. |
| `kurs`, `varde`, `scenarier` | Kursen analysen utgår från, det motiverade värdet och scenarierna på en rad (frivilliga). |
| `per`, `underlag` | Vilken dag underlaget gäller och vad analysen bygger på (frivilliga). |
| `original` | Originalen att ladda ner: en lista med `namn` och `url` (`/ai-analyser/<id>/<fil>`). |

Sajten (`src/pages/ai-analyser/`, `src/lib/aianalyser.ts`): listan `/ai-analyser/`, senaste först, och sidan `/ai-analyser/<id>/` med slutsatsen och talen överst, knapparna för originalen, Markeringar och PDF som på förstudierna och sedan hela texten, med innehållsförteckningen i marginalen. Bolagssidan har den senaste AI-analysen i faktaspalten. Korpusen (`src/lib/korpus.ts`) tar med analyserna som Claudes ord, så att de står i fliken Allt på bolagssidan och i sökningen på betydelse. Markeringarna och kommentarerna på sidan är vanliga markeringar i dagboken: de blir frågor och teser om bolaget, och Sparringpartnern svarar på kommentarerna.

### `public/bilder/ai-analyser/<id>/`, `public/ai-analyser/<id>/`

Graferna och originalen till analysen.

### `public/ai-analyser/<id>/interaktiv.html`, `/ai-analyser/<id>/interaktiv/`

Den interaktiva versionen: Claudes artefakt från chatten, sparad som den var (`interaktivFil` i `src/lib/aianalyser.ts` hittar den). Sidan `/ai-analyser/<id>/interaktiv/` (`src/pages/ai-analyser/[id]/interaktiv.astro`) visar den i en iframe med `sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"` – utan `allow-same-origin`, så att skriptet får en egen, tom origin och aldrig når inloggningen, dagboken eller `/api/`. Regeln i `public/_headers` sätter samma spärr (CSP `sandbox`, `connect-src 'none'`, `frame-ancestors 'self'`) när filen öppnas direkt. Knappen *Interaktiv version* står överst på analysen, märket *Interaktiv* i listan och länken *interaktiv* i faktaspalten på bolagssidan. Inget i den går in i korpusen, sökningen eller markeringarna. Den första: `2026-11-04-ambea-vardering`.

### `public/ai-analyser/<id>/delar.html`, `delar.json`

De interaktiva delarna i texten (`interaktivaDelar` i `src/lib/aianalyser.ts`). Analyssidan sätter in varje del vid sin rubrik i en iframe med samma spärr som den interaktiva versionen – sandbox utan allow-same-origin, regeln för `delar.html` i `public/_headers` – låter den bli så hög som sitt innehåll, så att den aldrig rullar för sig själv, och döljer blocken den ersätter först när den laddat. Raden överst i texten (`#interaktiv`) – kursen, DCF-värdet, scenariot och *Återställ* – följer med när man läser på bred skärm och styr alla delar, och drar man i ett antagande under Scenarier räknar resten av analysen om. *Som skrivet* bland knapparna överst visar analysen som den publicerades, med bilderna och tabellerna; där syns också en markering i en tabell som en del visar. Texten står kvar under delarna, så PDF:en, utskriften, sökningen och markeringarna läser den som förut, och laddar en del inte står bilden eller tabellen kvar. Inget sparas: nästa gång börjar sidan på analysens kurs och fall. Märket *Interaktiv* i listan och länken *interaktiv* på bolagssidan går till delarna, och *Artefakten* överst öppnar den interaktiva versionen. De första: Ambea efter Humana (16 delar).

### Låst när det sparats

Kontrollen (`scripts/kontroll.py`) stoppar en commit som ändrar eller tar bort en sparad AI-analys, dess grafer eller dess original – också den interaktiva versionen och delarna. Bara när Louise uttryckligen bett om just den ändringen: `--tillat <id>` (för en graf, ett original eller delarna: filnamnet utan ändelse, som `delar`) och raden `Tillåtet: <id>` i commit-meddelandet.

## Aldrig

- En AI-analys står aldrig under Analyser och läses aldrig in i Tes-banken som Louises analys: teser, bevakningspunkter och kursnivåer kommer bara ur hans egna ord. Vill han ta in något ur en AI-analys i Tes-banken säger han det, och det förs in som *förslag* (`docs/tesbank.md`).
- En sparad AI-analys skrivs aldrig om – en ny version blir en ny fil.
- Den interaktiva versionen och delarna körs aldrig utan spärren: aldrig `allow-same-origin` (eller `allow-top-navigation`) i iframen, aldrig utan regeln i `public/_headers`, och aldrig skript som hämtar något utifrån. De ersätter aldrig texten – delarna döljer bara blocken på skärmen, och texten är det som sparas, markeras och skrivs ut.
