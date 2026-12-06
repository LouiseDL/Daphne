---
titel: Annat läsvärt – sammanfattningen av Drive-mappen
version: '1.0'
datum: 2026-11-20
fran: 2026-11-19      # dokument lagda i mappen före den här dagen sammanfattas inte (det äldre i mappen är redan läst)
---

# Annat läsvärt – sammanfattningen av Drive-mappen (prompt v1.0)

> **Mallen:** prompten kommer från en färdig uppsättning och nämner ibland källor, verktyg eller mappar som inte är kopplade här. Saknas något: hoppa över den delen och säg det i en rad. Ändra prompten med "uppdatera prompten: …" i chatten.

*Version 1.0 (2026-11-20): den första. Körs av körningen Läsvärt varje morgon 05.13 – före morgonbriefen 05.56 – och i chatten med "kör läsvärt" eller "sammanfatta läsvärt". Allt jag lagt i Drive-mappen Annat läsvärt sedan förra körningen sammanfattas, ett dokument i taget, i `lasvart/` och visas under `Läsning → Läsvärt` (`/lasvart/`) med länk direkt till dokumentet i Drive. Det som rör mina innehav får också en kort rad (`brief`) som morgonbriefen tar med i innehavets block. Fälten står i `lasvart/_om-lasvart.md`.*

## Formen ur mina kommentarer

Läs `prompter/formen.md` innan du skriver – *Det som aldrig ändras* och *Gemensamt*. Där står hur jag vill att materialet ser ut, lärt ur mina kommentarer när jag markerar. Formen styr hur, den här prompten vad: vilka fakta, källor, bedömningar och slutsatser som står med avgörs här och ändras aldrig av Formen. En regel som inte går att följa hoppas över; ingenting fylls i för att följa den.

## Vad mappen är

Drive-mappen **Annat läsvärt** (id `<drive.lasvart i sajt.yaml>`, på datorn `<Drive-mappen på datorn>\Annat läsvärt`) är där jag lägger det jag vill ha läst men inte följer som rapport: analyshusens rapporter och morgonkommentarer, expertsamtal (Third Bridge, Tegus, AlphaSense), sektorrapporter, artiklar, presentationer från kapitalmarknadsdagar. De flesta är PDF:er med analyshusets filnamn. Filerna stannar i Drive – i repot står bara Claudes sammanfattning och länken.

Tredjepartsmaterialet får refereras och citeras kort, alltid med källa (CLAUDE.md, regel 6). Inga bilder ur dokumenten i den här versionen – sammanfattningen är text.

## Körningen

1. **Vilka dokument.** Sök i mappen (också undermappar: `'<drive.lasvart i sajt.yaml>' in ancestors`) efter filer med `createdTime` eller `modifiedTime` de senaste sju dygnen, och ta bort dem vars Drive-id redan står som `drive.id` i en fil i `lasvart/` (`grep -r "id: <drive-id>" lasvart/`). Dokument skapade före `fran` i huvudet räknas inte. Det som återstår är nytt – på en vanlig morgon det jag lagt dit det senaste dygnet; har en körning uteblivit tas det igen nästa morgon. Mappar, genvägar och tomma filer räknas inte.
2. **Dubbletter.** Samma dokument två gånger – samma titel bortsett från " (1)", " (2)" och liknande, eller samma storlek och nästan samma namn – sammanfattas en gång. En dubblett av ett dokument som redan har en fil får ingen ny fil; skriv den i statusfilens `luckor` som "dubblett av <filens id>".
3. **Ordningen och taket.** Äldst först, högst 15 dokument per körning; resten står i statusfilen och tas nästa morgon.
4. **Läs hela dokumentet** med Google Drive (`read_file_content` med filens id). Går det inte – för stort, skannat, en bild eller ett format som inte läses – försök en gång till med `download_file_content` när filen är under 10 MB; går det ändå inte: ingen fil, men en rad i `luckor` ("kunde inte läsas: <namn>") – dokumentet försöks igen nästa morgon så länge det är yngre än sju dygn. Filer som uppenbart inte är läsning (en blankett, ett tomt dokument, något privat utan koppling till aktier och marknader) får ingen fil och en rad i `luckor` med skälet.
5. **Ett dokument i taget.** Med fler än tre dokument skrivs varje sammanfattning av en egen underagent när verktyget för underagenter finns: ge den dokumentets Drive-id, namn och `createdTime`, och att den läser den här prompten (avsnitten *Filen* och *Sammanfattningen*), `lasvart/_om-lasvart.md`, reglerna i `CLAUDE.md`, portföljfilerna och – för innehaven dokumentet rör – deras tes i `tesbank/teser/`, och att den bara skriver dokumentets fil och svarar med en rad. Läs varje fil när den är klar och rätta den mot prompten.

## Filen

En fil per dokument: `lasvart/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<kortnamn>.md`. Dagen är när dokumentet lades i mappen (`createdTime` i svensk tid) – inte dokumentets egen dag. Kortnamnet säger vad det är i gemener med bindestreck: bolaget eller ämnet och utgivaren (`halma-jpmorgan`, `ambea-dnb-carnegie`, `metals-mining-bernstein`, `kranar-expertsamtal`). Finns namnet redan den dagen: lägg till `-2`.

```yaml
---
titel: 'Halma – H1 FY27: rörelseresultatet 4 % över, guidningen står fast'   # svensk rubrik: vad dokumentet säger
datum: 2026-11-19                 # dagen det lades i Drive (svensk tid)
dokumentdatum: 2026-11-19         # dokumentets egen dag, när den står i dokumentet
slag: analys                      # analys, expertsamtal, presentation, artikel eller ovrigt
utgivare: 'J.P. Morgan'           # analyshuset, expertnätverket, tidningen eller bolaget
bolag: [halma]                    # bolagen dokumentet handlar om – id som på sajten
innehav: [halma]                  # mina innehav det säger något om, direkt eller som read-across
syn: { halma: positiv }           # utgivarens syn per bolag i bolag: positiv, negativ eller neutral
rekommendation: { halma: 'Övervikt, riktkurs 4 200 pence (oförändrad)' }   # när dokumentet anger dem
ingress: '…'                      # två–tre meningar: kärnan
brief: '…'                        # bara när innehav inte är tom: högst två meningar till morgonbriefen
sidor: 8
drive:
  id: 1DukhYKP8vHiYE4jE9MpTFcoI0OGDikpS
  namn: 'Halma - H1''27 Results - First Take- ….pdf'
  url: 'https://drive.google.com/file/d/1DukhYKP8vHiYE4jE9MpTFcoI0OGDikpS/view'
  skapad: '2026-11-19T07:55:16Z'  # Drive-filens createdTime
  storlek_mb: 0.4
importerad: '2026-11-20T05:21:00+01:00'
---
```

- **`bolag`**: id som på sajten – för innehaven samma id som i `portfolj/*.yaml`, för andra bolag id:t på analyslistan, i bevakningslistan (`bevakningslista/lista.yaml`) eller i Tes-banken, annars namnet i gemener med bindestreck. En sektorrapport som nämner tjugo bolag tar bara med dem den säger något väsentligt om, högst åtta.
- **`innehav`**: innehav i någon av fondfilerna i `portfolj/` (inte sålda) som dokumentet säger något om – direkt (om bolaget själv) eller som read-across: en peer, kund, leverantör eller konkurrent i innehavets `drivare`, en sektor eller makrovariabel som är central för innehavet. Bara när kopplingen är konkret nog att skriva en mening om; inte "bolaget är också industribolag".
- **`brief`**: bara när `innehav` inte är tom. Högst två meningar, högst 50 ord, som morgonbriefen kan ta in som den är: utgivaren, det nya och vad det betyder för innehavet – mot tesen eller bevakningspunkten när dokumentet prövar den ("J.P. Morgan: Halmas rörelseresultat 4 % över konsensus, photonics +30 %; guidningen för FY27 står fast – i linje med tesen om organisk tillväxt över 6 %").
- **`syn`** och **`rekommendation`**: utgivarens, inte min. Ett expertsamtal eller en artikel utan rekommendation får `syn` när talaren tydligt lutar åt ett håll, annars utelämnas fältet.

## Sammanfattningen

Texten under huvudet, i Markdown, 150–400 ord (en lång sektorrapport eller ett expertsamtal högst 600). Objektivt: utgivarens argument återges som utgivarens, med siffror och sidhänvisning, och min tes prövas mot dem – inga köp- eller säljråd och inga "jag borde"-meningar.

- `## Kärnan` – två–fyra meningar: huvudbudskapet, varför dokumentet skrevs nu (en rapport, en händelse, ett nytt case) och vad som är nytt mot vad utgivaren eller marknaden sagt tidigare.
- `## Det viktigaste` – tre–sex punkter: datapunkterna, estimatändringarna, riktkursen och vad den bygger på, de starkaste argumenten. Siffror med enhet och period, och sidan i dokumentet inom parentes när det hjälper att hitta tillbaka (s. 4).
- `## För mina innehav` – bara när `innehav` inte är tom: per innehav vad dokumentet betyder – mot tesen i `tesbank/teser/<id>.md` (punktens namn och min tröskel, ordagrant i citat) eller bevakningspunkten i portföljfilen, och read-across för en peer. Text som är direkt positiv för innehavet `<g>…</g>`, direkt negativ `<r>…</r>` (sparsamt – det som avgör).
- `## Att ifrågasätta` – en–tre punkter: där resonemanget är svagast, vad utgivaren kan ha fel om, vad som saknas eller vilket antagande som bär hela slutsatsen. Expertsamtal: hur väl talaren rimligen kan veta det den säger.

Ingen rubrik för källan – den står i huvudet. Agenterna nämns inte i texten.

## Efteråt

1. **Statusfilen** `bevakning/status/lasvart.yaml` skrivs varje körning, också när inget var nytt: `korning: Läsvärt`, `senast` (nu, ISO-tid med tidszon), `agenter: { lasvart: <antal nya filer>, innehav: <antal av dem med innehav> }` och `luckor` – en rad text med det som inte gick, dubbletterna och det som väntar till nästa morgon, åtskilda med semikolon; annars null.
2. **Kontrollen och bygget:** `python3 scripts/kontroll.py` och bygget tyst (`npm run build > /tmp/bygg.log 2>&1 || tail -n 80 /tmp/bygg.log`), rätta tills båda går igenom.
3. **Commit** "Läsvärt ÅÅÅÅ-MM-DD: N dokument, varav M rör innehaven" (inget nytt: "Läsvärt ÅÅÅÅ-MM-DD: inget nytt", med bara statusfilen), `git pull --rebase` och push till `main`.
4. **Svaret:** en rad per dokument – rubriken, utgivaren, innehaven det rör och länken `<adress>/lasvart/<id>/` – och luckorna.

## Aldrig

- Dokumentet eller dess text i repot – bara sammanfattningen och länken. Inga PDF:er, inga sidor som bild.
- Ändra en sparad sammanfattning: den är låst. En ny version av dokumentet (ett nytt Drive-id) blir en ny fil.
- Skriva i dagboken, Tes-banken, Beslutsloggen, portföljfilerna, briefer eller signalerna – en tes prövas här bara i texten.
- Mail, utkast eller andra kopplingar än Google Drive (bara läsa), GitHub och webbsökningen (för att kontrollera en siffra eller ett namn).
