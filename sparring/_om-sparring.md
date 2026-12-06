# Sparringen – Claudes svar på mina markeringar och tankar

Agenten Sparringpartnern (`bevakning/agenter/sparringpartnern.md`, körningen Sparringpartnern) läser det jag skrivit på sajten – kommentarerna till mina markeringar i förstudierna, analyserna, briefer, brev och rapportsäsongen (`typ: markering` i dagboken) och mina fristående tankar (`typ: tanke`) och de anteckningar om bolagen jag bett den pröva (`typ: anteckning` med `prova: true`, sedan 16 november 2026) – och mina kommentarer i PDF:erna i Drive-mappen Rapporter (inlästa i `rapportlasning/`, sedan 3 november 2026) – och svarar: en fråga undersöks, en tes prövas, en åsikt utmanas. Svaren är Claudes ord, aldrig mina, och ändras inte i efterhand – en ny körning blir en ny fil. Sidan `/sparring/` visar dem, och varje svar visas också under den markering eller tanke det gäller.

Kommentarer som bara handlar om hur materialet är gjort – "Bra graf", "visa det i en graf i stället för en tabell" – besvaras inte: agenten Redaktören, som körs före i samma körning, föreslår regler till Formen ur dem (`prompter/formen.md`, `formen/_om-formen.md`) och loggar dem med `bara_form: true` i `formen/logg.yaml`. Under en sådan markering står Formen i stället för ett svar.

## Filen

En fil per körning: `sparring/ÅÅÅÅ/ÅÅÅÅ-MM-DD.md` (en andra körning samma dag: `ÅÅÅÅ-MM-DD-2.md`). YAML-huvud och texten i Markdown.

```yaml
---
datum: 2026-11-01                 # körningens dag i Stockholm
agent: sparringpartnern
version: '1.0'                    # agentens version
antal: 3                          # antal svar i filen
svar:
  - id: 2026-11-01-amazon-1       # unikt: datum-bolag-löpnummer (utan bolag: datum-tanke-löpnummer)
    avser: mk-1ltbzufdaf          # markeringens id (mk-… på sajten, pdf-… i en rapport i rapportlasning/), dagboksinläggets id (…-tanke)
                                  # eller anteckningens id (an-…)
    avser_typ: markering          # markering, tanke, anteckning eller sida (en syntes – avser är då sidans adress)
    andring: u8co7on9c2ry         # markeringens ändrings-id när svaret skrevs (för markeringar) – för en anteckning versionens
                                  # inlägg i dagboken (filnamnet utan .md), den version jag bad den pröva
    sida: /forstudie/2026-10-31-amazon/   # sidan markeringen står på (bara för markeringar)
    titel: 'Förstudie: AMAZON'    # sidans titel (bara för markeringar)
    bolag: [amazon]               # bolagens id, eller tom lista
    slag: fraga                   # fraga (en fråga), tes (ett påstående som går att pröva), asikt (en bedömning) eller
                                  # syntes (vad mina markeringar i en text säger tillsammans – sedan agentens version 1.7)
    status: besvarad              # se Status
    rubrik: 'När lönar det sig för hyperscalerkunderna att bygga eget?'
    viktig: true                  # frivilligt: ett av kvällens högst tre viktigaste svar – morgonbriefen lyfter dem
    forslag: F28                  # frivilligt: förslaget i tesbank/oversikt.md som svaret ledde till
    svar_pa: 2026-10-29-amazon-2  # frivilligt: det tidigare svar den här raden följer upp (när jag reagerat på det,
                                  # eller vid ett återbesök)
    aterbesok: true               # frivilligt: ett återbesök – datapunkten som avgör har kommit; svar_pa är det gamla svaret
    ocksa:                        # frivilligt: ett samlat svar (sedan agentens version 1.6) – fler markeringar eller tankar
      - avser: mk-7hd2kq0s1a      # med samma eller nästan samma fråga, som svaret också besvarar; samma fält som ovan
        avser_typ: markering
        andring: p3x9wq2m7d1c
        sida: /djupdykning/2026-11-06-amazon/
        titel: 'Djupdykning: AMAZON'
---
```

Texten: en del per svar, `## <rubrik> {#<svarets id>}`, i samma ordning som i huvudet. Varje del börjar med min text som citat (`> …`, ordagrant) och sedan svaret. Ett **samlat svar** – när jag ställt samma fråga flera gånger – börjar med alla mina texter, en efter en, och visas under var och en av markeringarna och tankarna (agentens *Samlade svar*). Inga underrubriker inne i en del – svarets delar (För, Emot, Räkning, Domen …) skrivs som fetstil först i stycket – så att en markering på `/sparring/` får svarets rubrik som `rubrik`. Sajten visar delen under svaret på `/sparring/` och i kortform under markeringen på dess sida.

**Syntesen** (sedan agentens version 1.7): har jag gjort fem eller fler markeringar med kommentar i en text sedan förra körningen börjar kvällens svar om texten med ett svar `slag: syntes`, `avser_typ: sida`, `avser` = sidans adress – vad markeringarna säger tillsammans, frågorna som avgör caset och vad som går vidare till djupanalysen eller tesen. Den besvarar ingen markering och visas på `/sparring/`. **Ordningen:** per text syntesen först och sedan svaren efter vikt, det som avgör caset först. **Siffrorna:** ingenting ur minnet – varje siffra med källa och dag, en egen räkning märkt (räkning) eller (bedömning) (agentens *Siffrorna*).

**Grafer** (sedan agentens version 1.2): när en poäng syns bättre i en bild ritar agenten den med `scripts/graf.py` i sajtens stil och sparar den som `public/bilder/sparring/<svarets id>/<namn>.png`, länkad i svarets del som `![…](/bilder/sparring/<svarets id>/<namn>.png)` på en egen rad med bildtexten kursiv på raden under (som i förstudierna) – högst två per svar, bara verkliga siffror med källan i bilden, och texten står på egna ben utan bilden (kortformen visar inga grafer). Bilderna är låsta som svaren: de ändras eller tas aldrig bort.

## Status

| Status | Betyder |
| --- | --- |
| `besvarad` | Frågan har ett svar med källor. |
| `haller` | Tesen prövades och håller – det som talar för väger tyngre, med vad som skulle fälla den. |
| `haller-inte` | Tesen prövades och håller inte – det som talar emot väger tyngre. |
| `oavgjort` | Tesen prövades men går inte att avgöra med öppet underlag; svaret säger vilken datapunkt som avgör. |
| `utmanad` | Åsikten är utmanad: det starkaste motargumentet och Claudes egen bedömning. |
| `oppen` | Går inte att svara på utan underlag Claude inte har (t.ex. frågan hör till djupanalysen) – svaret säger vad som krävs. |

Status `oppen` bärs vidare: nästa körning svarar bara om något nytt tillkommit (ett nytt dokument på sajten, en ny rapport, min reaktion). En markering eller tanke i ett samlat svars `ocksa` räknas som besvarad på samma sätt som den i `avser`. Övriga svar är klara; samma markering besvaras inte igen om jag inte ändrat kommentaren (ny `andring`) eller reagerat på svaret – utom vid ett **återbesök**: när datapunkten som avgör en tes eller en öppen fråga har kommit (bolagets rapport, en ny förstudie eller analys) skriver agenten ett nytt svar med `aterbesok: true` och `svar_pa` = det gamla svarets id, som börjar med *Så blev det.* och sätter ny status. Sajten visar återbesöket under det gamla svaret och på bolagssidan (Mina frågor och teser).

## Bolaget

Svarets `bolag` är markeringens eget `bolag`, för en tanke inläggets `bolag` och för en anteckning anteckningens. Svaret på en anteckning visas på anteckningens sida (`/anteckningar/<id>/#sparring`) och i dess kort. Bolagssidan `/bolag/<id>/` samlar kommentarerna och tankarna om bolaget med svarens status under **Mina frågor och teser**; `/sparring/?bolag=<id>` och `/markeringar/?bolag=<id>` filtrerar på bolaget (Sparring öppnas med de olästa svaren; `&visa=alla` visar alla, som länken från bolagssidan).

## Mina reaktioner

Jag svarar på ett svar genom att markera dess text på `/sparring/` – grönt (håller med), rött (håller inte med) eller gult – med en kommentar, som på alla andra sidor. Nästa körning läser reaktionen och svarar på den i sin tur (`svar_pa` pekar på svaret jag reagerade på). Så blir det ett samtal, och allt står kvar.

## Vad som förs in någon annanstans

- **Varje tes** (`slag: tes`, sedan agentens version 1.3 – oavsett dom) blir ett **förslag** i `tesbank/oversikt.md`: nästa lediga F-nummer, `status: vantar`, `slag: tes`, `citat` (mina ord ordagrant), `datapunkt`, `dom`, `agent: sparringpartnern` och `sparring: <svarets id>` – med `tes` när bolaget eller temat redan har en tes, annars `ny_tes` (filnamnet för tesen som skapas) med `bolag` och `namn`, eller `tema: true` och `namn` för en tes utan bolag. Också en fråga som visar sig vara en bevakningspunkt för ett innehav blir ett förslag, som förut. Återbesök ger inga nya förslag; ett äldre tes-svar utan förslag får ett vid nästa körning (förslaget pekar på svaret med `sparring`, svarsfilen rörs inte). Jag godkänner, ändrar eller avvisar med knapparna under svaret på `/sparring/` (också under Att göra och på tesens sida); beskedet sparas i dagboken (`typ: forslag`) och **Sparringpartnern för in det vid nästa körning** – en punkt i tesen eller en ny tes i `tesbank/teser/` (agentens prompt, *Mina besked*). Veckokörningen för in det den hinner före.
- **Det jag ber om** (sedan agentens version 1.7): ber jag i en kommentar om en agent ("sätt upp en agent och följ detta") blir den ett förslag i `tesbank/oversikt.md` med `slag: atgard`, `atgard: agent`, `sparring` = svarets id och agentens förslag i `text` (vad den bevakar, källorna, när den signalerar, körningen); något annat som görs i chatten kan bli `atgard: annat`. Knapparna är desamma som för teserna. Ett godkänt agentförslag skapar Sparringpartnern vid nästa körning (`bevakning/agenter/<namn>.md` och raden i `bevakning/flode.yaml`); `annat` gör jag i chatten.
- Ingenting annat: aldrig dagboken, Beslutsloggen, portföljfilerna eller förstudierna, och aldrig något i en tes utan mitt besked.

<!-- Flyttat ur CLAUDE.md – början -->

## När Louise skriver i chatten

### "kör sparringen" (ev. "bara Amazon")

Kör körningen Sparringpartnern nu: agenten `bevakning/agenter/sparringpartnern.md` enligt `_korning.md` – först läses nya rapporter och mina markeringar i PDF:erna i Drive-mappen Rapporter in (`prompter/rapportlasning.md`, agentens *Rapporterna i Drive*), sedan förs mina besked om agentens egna förslag in (avsnittet *Mina besked*: godkänt blir en punkt i tesen eller en ny tes `tesbank/teser/<ny_tes>.md`, avvisat får status), sedan skrivs svaren på de markeringar med kommentar och de tankar som ännu inte fått svar till `sparring/ÅÅÅÅ/ÅÅÅÅ-MM-DD.md` (formatet i `sparring/_om-sparring.md`), med grafer ritade med `scripts/graf.py` i `public/bilder/sparring/<svarets id>/` när en poäng syns bättre i en bild. Varje tes jag skrivit blir ett förslag under `forslag` i `tesbank/oversikt.md` (`slag: tes`, `citat` = mina ord, `datapunkt`, `dom`, `agent: sparringpartnern`, `sparring`; `tes` när tesen finns, annars `ny_tes` med `bolag` och `namn`, eller `tema: true` och `namn` för en tes utan bolag) – oavsett bolag; äldre tes-svar utan förslag får ett. Kontrollen, commit "Sparring ÅÅÅÅ-MM-DD: N svar" (med införda besked: "…, M förslag införda") och push. Körs också av sig själv varje kväll 21.43.

## Var det ligger och hur det hänger ihop

### `sparring/ÅÅÅÅ/ÅÅÅÅ-MM-DD.md`

Sparringen: agenten Sparringpartnerns svar på kommentarerna till mina markeringar (`typ: markering` med `kommentar`) och mina tankar (`typ: tanke`) – en fråga besvarad, en tes prövad, en åsikt utmanad – en fil per körning med listan `svar` i huvudet (`id`, `avser` = markeringens eller inläggets id, `avser_typ`, `andring`, `sida`, `slag`, `status`, `rubrik`, ev. `forslag`, `svar_pa`) och en del per svar i texten (`## Rubrik {#id}`); fälten i `sparring/_om-sparring.md`. Claudes ord, aldrig mina, låsta när de sparats – också graferna i `public/bilder/sparring/<svarets id>/` (`scripts/graf.py`), länkade som `![…](/bilder/sparring/<svarets id>/…)`. Sidan `/sparring/` (öppnas med de olästa svaren – `?visa=alla` visar alla, och en länk till ett svar visar det också när det är läst; filter på slag, status, lästa/olästa och bolag; knappen Läst är min egen avbockning, sparad i dagboken som `typ: sparring`; ☆ Spara bredvid sparar hela svaret på `/sparat/`, `typ: sparat`); svaret visas också under markeringen (`src/lib/sparring.ts`, Markeringar.astro) och under tanken (DagbokPost.astro). Mina markeringar på `/sparring/` är reaktioner som nästa körning svarar på. Varje svar med `slag: tes` har sitt förslag till Tes-banken under sig (ForslagKort; matchat via `sparring: <svarets id>` i `tesbank/oversikt.md`), med knapparna Godkänn, Ändra och Avvisa och filtret *Att godkänna*; Sparringpartnern för in beskedet vid nästa körning (agentens *Mina besked*).

<!-- Flyttat ur CLAUDE.md – slut -->
