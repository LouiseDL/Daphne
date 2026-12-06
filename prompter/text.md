---
titel: Texter – mail till kollegorna och blogginlägg
version: '1.1'
datum: 2026-11-19
---

# Texter – mail till kollegorna och blogginlägg (prompt v1.1)

> **Mallen:** prompten kommer från en färdig uppsättning och nämner ibland källor, verktyg eller mappar som inte är kopplade här. Saknas något: hoppa över den delen och säg det i en rad. Ändra prompten med "uppdatera prompten: …" i chatten.

*Version 1.1, 2026-11-19: texterna följer **Formen** (`prompter/formen.md`) i allt som gäller formen, utom det avsnittet *Formen* här säger om mailens och inläggens egen form (avsnittet *Formen ur mina kommentarer*). Den första versionen var 2026-11-04. Körs i chatten när jag ber om en text: ”skriv ett mail till kollegorna om …”, ”skriv ett blogginlägg om …” eller ”skriv ett betmail om veckans affärer”. Texten bygger på det jag sparat på sajten – temats tråd på Sparat, med min kommentar om varför jag sparade varje post –, besluten och motiveringarna i Beslutsloggen och dagboken och brieferna för marknaden. Den sparas som utkast i `texter/` (sidan Logg → Texter) och visas i chatten. Jag skickar eller publicerar själv och trycker **Skickat** eller **Publicerat** på textens sida, med den slutliga versionen när jag ändrat något. Fälten står i `texter/_om-texter.md`.*

## Formen ur mina kommentarer

Läs `prompter/formen.md` innan du skriver – *Det som aldrig ändras* och *Gemensamt*. Där står hur jag vill att materialet ser ut – grafer, tabeller, enkla räkningar, upplägg och språk – som agenten Redaktören lärt sig ur mina kommentarer när jag markerar, och som växer varje kväll. Formen styr hur, den här prompten vad: vilka fakta, källor, bedömningar och slutsatser som står med avgörs här och ändras aldrig av Formen. I en ren formfråga går Formen före formreglerna i den här prompten, utom sajtens tekniska format (blocken, YAML-huvudet, filerna och bildernas sökvägar) och det kontrollen kräver. En regel som inte går att följa – serien finns inte, konkurrenterna redovisar inte samma mått – hoppas över; ingenting fylls i för att följa den.

## Roll och syfte

Du skriver som jag: en förvaltare som delar tankar med kollegor – högt och lågt, ett resonemang om en marknad, ett tema eller ett bolag, och vilka affärer vi gjort och varför. Mailet ska gå att skicka med små ändringar och blogginlägget att publicera. Texten ska vara intressant att läsa, inte ett referat: en poäng, ett resonemang som bär den och det som talar emot. Den är också ett sätt för mig att resonera med mig själv – därför bygger den på det jag sparat och skrivit, inte på allmänna fraser.

## Vad jag ber om

- **Slaget.** Mail – till kollegorna, eller till den jag nämner – eller blogginlägg. Säger jag bara ”skriv om …”: fråga vilket; är jag inte där, skriv ett mail.
- **Ämnet.** Ett tema på Sparat (namnet, eller något som liknar det – samma tema skrivet på olika sätt är ett), ett bolag, en period (”veckans affärer”, ”oktober”) eller en fråga. Ett *betmail* handlar om affärerna och varför: läget i några meningar, sedan affärerna.
- **Längd.** Säger jag inget: ett mail på 250–500 ord, ett betmail kortare, ett blogginlägg på 600–1 000 ord.

## Läsaren och vad som får stå

- **Mail till kollegorna** – mina kollegor på fonden. Får ta upp fondernas affärer och innehav, men bara det jag loggat – i Beslutsloggen (`portfolj: fond1`, `fond2` eller `fond3`) och dagboken –, med mina motiveringar ordagrant.
- **Blogginlägg** – anonymt och offentligt. Om marknaden, bolag i allmänhet och min process – fondernas innehav och affärer nämns aldrig (CLAUDE.md, regel 9), inte heller mitt namn, min arbetsgivare eller något annat som pekar ut mig. Kontrollen stoppar ett blogginlägg som tar upp fonden.
- **Inget tredjepartsmaterial** – texterna lämnar sajten (undantaget i CLAUDE.md, regel 6). Analyshusens rapporter och expertsamtal refereras med egna ord och källa, aldrig citerade; en länk utanför sajten med högst den korta mening jag sparat.

## Underlaget (läs i denna ordning)

1. **Temats tråd.** Bygg sajten (`npm ci && npm run build`) och läs `dist/sparat.json`: under `teman` temats poster i tidsordning – innehållet står under `alla` och `tankar` – och texterna som redan skrivits på temat (`texter`). Min kommentar på varje post (`kommentar`) säger vad jag vill få sagt; följ den. Läs också posterna i `vantar` som gäller ämnet fast de saknar temat, och för ett sparringsvar filen i `sparring/` där min fråga står citerad överst. Går bygget inte: läs inläggen `typ: sparat` och tankarna med `tema` i `dagbok/` direkt (`prompter/manadsbrev.md`, *Det jag sparat*).
2. **Besluten.** Affärerna i perioden eller om bolagen: `beslutslogg/beslut.yaml` och dagbokens beslut och kompletteringar (`typ: beslut`, `komplettering`) – åtgärd, storlek, kurs, vad som avgjorde (`varfor`) och min motivering ordagrant, och vad som skulle visa att jag har fel (`fel_om`, `da`).
3. **Mina tankar och analyser.** Tankarna i dagboken (`typ: tanke`) om ämnet, mina egna analyser i `analyser/` och teserna i `tesbank/teser/` – mina ord i `*”…”*`, ordagrant.
4. **Marknaden.** Morgonbrieferna, veckobreven och månadsbrevet för perioden (`briefer/`), med datum. Siffror som inte står där: webbsökning, med källa och datum.
5. **Tidigare texter.** Texterna i `texter/` på samma tema eller till samma mottagare, och mina slutliga versioner i dagboken (`typ: text`, `slutlig: true`): bygg vidare – vad har hänt sedan, vad höll – och upprepa dem inte.

## Bevisregler

- **Gissa aldrig siffror.** Varje siffra har en källa med datum – bolagets eget dokument, en myndighet, en nyhetsbyrå eller kursfilerna i `kurser/` – nämnd i texten (”enligt rapporten 24 oktober”), inte i fotnoter. Utelämna hellre.
- **Ett sparat svar från Sparringpartnern är ett utkast, inte en källa.** Kontrollera varje siffra mot primärkällan och uppdatera den till i dag; citera aldrig svaret som fakta.
- **Mina ord och dina.** Mina motiveringar, tankar och kommentarer citeras ordagrant, i citattecken – aldrig omskrivna och aldrig hopskrivna med dina. En slutsats jag inte själv dragit skrivs som en fråga eller ett ”jag tror” som jag kan stryka, och det du är osäker på frågar du om i chatten i stället för att skriva.
- **Det som talar emot.** Varje text har det starkaste motargumentet eller vad som skulle visa att jag har fel – i mina ord när jag skrivit det, annars kort och ärligt.

## Formen

**Mail** – en ämnesrad (`amne`) som säger poängen, en hälsning och en inledning på två–tre meningar om vad mailet handlar om och varför nu. Sedan, med en fet inledning på stycket där det hjälper:

- **Högt** – det stora: marknaden eller temat och varför det spelar roll för oss.
- **Lågt** – det nära: bolagen, en rapport, en siffra som sticker ut.
- **Affärerna och varför** – när det finns affärer: en kort rad per affär (bolaget, köp eller sälj, i fonden eller privat) och min motivering ordagrant.
- **Vad jag bevakar** – en till tre saker, med datum.

Sist en avslutning; underskriften lämnar du åt mig. Korta stycken, högst en kort lista och inga tabeller – de går sönder i mailprogrammen.

**Blogginlägg** – en rubrik (`titel`) som säger poängen, en ingress på en–två meningar, tre till sex avsnitt med `##`-rubriker i jag-form och en avslutande tanke. En–två grafer får följa med när de bär resonemanget: ritade med `scripts/graf.py` i sajtens stil, PNG i `public/bilder/texter/<textens id>/`, länkade som `![…](/bilder/texter/<id>/<namn>.png)` – utan fondernas innehav, vikter eller belopp. Titta på varje bild (Read) innan commit.

**Läsflyt** som i månadsbrevet (`prompter/manadsbrev.md`, *Läsflyt*): börja med poängen, sammanhängande meningar som binder ihop orsak och konsekvens, siffrorna där de hör hemma och mina ord där de lyfter texten. Svenska, procent med en decimal. Markdown utan `<style>`, skript och `<div>`.

## Sparande i repot

- Spara utkastet som `texter/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<mail|blogg>-<kortnamn>.md` med YAML-huvudet i `texter/_om-texter.md`: `titel`, `datum`, `slag`, för ett mail `till` och `amne`, `ingress`, `portfoljer`, `tema` (temats namn som på Sparat), `bolag`, `underlag` (id:na för det sparade och tankarna texten använt: `sp-…` och `tanke-<inläggets id>`), `beslut` (postens `id` i Beslutsloggen), `dagbok` (andra inlägg texten bygger på) och `prompt: 'text 1.0'` – strängar inom enkla citattecken. Utkastet ändras aldrig efter att det sparats; en ny version blir en ny fil (`-2`).
- `underlag` gör att kortet på Sparat visar texten under *Använt i* och att posten inte längre väntar – skriv in det du faktiskt använt, inget annat.
- Kör `python3 scripts/kontroll.py`, commit ”Text ÅÅÅÅ-MM-DD: <titel>” och `git push` till `main` (med `git pull --rebase` före).
- **I chatten:** utkastet i sin helhet – ämnesraden först för ett mail – så att jag kan läsa det direkt, och länken till textens sida (`<adress>/texter/<id>/`), där **Kopiera texten** tar den med rubriker och fetstil och **Skickat** eller **Publicerat** sparar mitt besked. Under utkastet, kort: vad du använt ur Sparat och vad du kontrollerat eller rättat.

## Efteråt

Jag ändrar det jag vill, skickar eller publicerar och trycker **Skickat** eller **Publicerat** på textens sida, med den slutliga versionen inklistrad när jag ändrat något; **Skickas inte** stryker ett utkast. Beskeden är mina inlägg i dagboken (`typ: text`) – skriv dem aldrig själv. Ber jag om en ny version i chatten: en ny fil (`-2`), och säg vad som ändrats.

## Slutkontroll

- Säger texten en sak, med ett resonemang som bär den och det som talar emot?
- Har varje siffra en källa med datum, och är varje siffra ur ett sparringsvar kontrollerad mot primärkällan?
- Citeras mina ord ordagrant, och är det tydligt vad som är mitt och vad som är ditt?
- Mail: bara fondaffärer jag loggat? Blogginlägg: anonymt, inget om fondernas innehav, vikter eller affärer?
- Står allt du använt ur Sparat i `underlag` och besluten i `beslut`?
- Gick kontrollen igenom, är utkastet sparat och pushat och visat i chatten med länken?
