# Formen – hur materialet presenteras

Formen är det jag lärt Claude om hur jag vill att materialet på sajten ser ut (startpunkten, v2.0, är Erics regler – sedan dess är den min och ändras fritt): vilka grafer, tabeller och enkla räkningar jag har nytta av, hur texterna läggs upp och vilket språk jag vill ha. Den bor i `prompter/formen.md` (på sajten `/prompter/formen/`), och varje körning som skriver något jag läser läser den. Den växer ur mina kommentarer när jag markerar – agenten Redaktören (`bevakning/agenter/redaktoren.md`) läser dem varje kväll i körningen Sparringpartnern. **Det jag uttryckligen ber om i en kommentar förs in direkt** samma kväll, utan förslag – raden slutar "*Infört direkt ur min kommentar …*", morgonbriefen nämner den nya versionen och "ta bort formregeln om …" i chatten ångrar. **Det Redaktören själv sluter sig till kommer inte in utan mitt ok** – ett gillande som återkommer, en beställning jag gjort flera gånger, uppföljningens skärpningar, exempel och borttagningar: det är först ett förslag i Tes-banken (`slag: form`, `agent: redaktoren` i `tesbank/oversikt.md`) som jag godkänner, ändrar eller avvisar med knapparna under Att göra → Förslag, och Redaktören för in det godkända vid nästa körning. Varje förslag säger vad som förväntas hända (`forvantas`). Noteringarna – sådant jag gillat en gång – står bara i Redaktörens logg, aldrig i Formen.

**Loopen** (Redaktören version 1.2): det jag ber om förs in direkt, resten blir förslag och det jag godkänner förs in, och varje söndag följer Redaktören upp om reglerna följs i texterna och gör nytta (färre beställningar av samma sak, mer beröm än kritik) – det som inte fungerar blir förslag om exempel, skärpning eller borttagning. Den första söndagen i månaden prövar Balansen att formen är lika för det som talar för och emot. Uppföljningen sammanfattas i en rad i historiken; det jag bör ta ställning till börjar med "Att se över:" och nämns i morgonbriefen.

**Formen styr bara hur, aldrig vad.** Vilka fakta, risker, motargument och slutsatser som står med avgörs av prompterna och underlaget. Avsnittet *Det som aldrig ändras* överst i Formen säger hur, och Redaktören prövar varje regel mot det innan den skrivs. Det avsnittet ändrar bara jag.

## När Louise skriver i chatten

### "ändra formen: …", "lägg till i formen: …", "ta bort formregeln om …"

Ändra `prompter/formen.md` som Louise säger – en regel under rätt avsnitt i samma form som de andra, belägget "*Belägg: mitt besked i chatten <dag>.*" – höj versionen med 0.1, skriv raden överst i `prompter/historik/formen.md`, kontrollen, commit "Formen v<version>: <vad>" och push. En borttagen regel tas bort ur Formen (historiken säger vilken och varför); en notering likaså. Visa ändringen i chatten. Ber Louise om något som ändrar innehållet – vilka fakta, risker eller slutsatser som står med – är det ingen formregel: säg det och erbjud "uppdatera prompten: …" för rätt prompt i stället.

### "ändra det som aldrig ändras i formen: …"

Bara på Louises uttryckliga besked: avsnittet *Det som aldrig ändras* ändras som hon säger, historiken får raden och commit-meddelandet säger det.

## Var det ligger och hur det hänger ihop

### `prompter/formen.md`

Avsnitten: *Så används Formen* och *Det som aldrig ändras* (Louises, rörs inte av Redaktören), *Gemensamt* (grafer, räkningar, språket och upplägget – gäller alla texter) och ett avsnitt per sorts text (förstudie och djupdykning, analysutkast och AI-analyser, morgonbrief och månadsbrev, Sparringpartnerns svar och rapportläsningen). Varje regel har ett osynligt nummer i en HTML-kommentar sist på raden (`<!-- form-07 -->`) som loggen, uppföljningen och förslagen hänvisar till; numren återanvänds aldrig och syns inte på sajten. Efter regeln står belägget (länkar till markeringarna den bygger på), ibland ett exempel att härma och förslaget den kom in med.

Prompterna som läser Formen: morgonbriefen, månadsbrevet, förstudien och djupdykningen (och deras rollfiler, `gemensamt.md`), analysutkastet, rapportläsningen, bolagsläget, texterna, agenterna Sparringpartnern och Rapportsäsongen, och AI-analyserna i chatten (`ai-analyser/_om-ai-analyser.md`). Varje prompt har ett kort avsnitt *Formen* som säger det. Prompterna som Workern skickar till Claude direkt – DCF-granskningen, analysgranskningen, sökningen och mötesförberedelsen – läser den inte (de kan inte läsa en fil).

### `formen/logg.yaml`

Redaktörens logg: en post per kommentar den sorterat, sist i listan `poster`, aldrig ändrad eller borttagen. `genomgangen_till` överst säger att allt i dagboksinlägg skrivna till och med den tiden redan är genomgånget (den första genomgången, Formen v1.0) – Redaktören läser bara det som skrivits eller ändrats senare.

```yaml
  - markering: mk-dy4qop1x2y      # markeringens id – för en tanke i stället  tanke: <inläggets id>
    andring: …                    # markeringens andring när den lästes (en ändrad kommentar läses igen)
    sida: /ai-analyser/…/          # sidan markeringen står på
    datum: 2026-11-19             # dagen Redaktören läste den
    utfall: regel                 # regel (ny, skärpt eller belägg till en regel), notering, bestallning eller inte-form
    bara_form: true               # bara om formen – Sparringpartnern svarar inte på den
    direkt: true                  # regeln fördes in direkt ur kommentaren, utan förslag (sedan Redaktören v1.2)
    regler: [form-13]             # reglerna eller noteringarna den bidrog till
    monster: 'marginalen mot ett råvarupris'   # för en beställning: vad den är ett exempel på
    vad: '…'                      # för en notering: vad jag gillade, i en mening (noteringarna står bara här, sedan Formen v1.1)
    om_regel: plus                # när kommentaren gäller en regel som redan gäller: plus (beröm) eller minus (kritik) – underlaget för effektuppföljningen
    inte_form: '…'                # för inte-form, eller den del av kommentaren som inte är form: skälet i en mening
```

Sparringpartnern läser loggen: en kommentar med `bara_form: true` för samma `andring` besvaras inte. Sajten läser den också (`src/lib/formen.ts`): under en sådan markering står *Formen* med regelns namn – eller förslaget som väntar på mitt besked – i stället för ett svar, och den räknas inte bland Mina frågor och teser på bolagssidan.

### Förslagen i `tesbank/oversikt.md`

Redaktörens förslag står bland Tes-bankens förslag (F-numren delas) men gäller Formen: `slag: form`, `agent: redaktoren`, `forandring` (ny, skarpt, exempel, sammanslagning eller borttagning), `regel` (raden som den ska stå i Formen; inte vid borttagning), `avsnitt`, `form` (numret), `forvantas` (vad som förväntas hända – kortet visar det, och kontrollen stoppar ett förslag utan) och vid skärpning och sammanslagning `ersatter`. Kortet har taggen Formen. Mitt besked sparas i dagboken som för alla förslag; Redaktören för in det (godkänt: regeln i Formen med "Godkänt förslag F…" efter belägget, ändrat: min lydelse) – inte veckokörningen. Formatet i `bevakning/agenter/redaktoren.md`, *Hur förslaget skrivs*. Den första omgången, F111–F129 den 19 november 2026, är reglerna ur mina kommentarer 1–19 november.

### `formen/uppfoljning.yaml`

Redaktörens uppföljning (söndagar), bara tillägg:

```yaml
regler:
  - form: form-05
    inford: 2026-11-20            # dagen regeln fördes in (förslaget godkänt)
    foljsamhet:                   # varje söndag: texterna regeln gällde
      - datum: 2026-11-23
        texter: [{sida: /forstudie/…/, bedomning: foljd}, {sida: /djupdykning/…/, bedomning: inte, skal: 'figur 3 saknar dagens kurs'}]
    effekt:                       # var sjätte vecka från inford
      - datum: 2027-01-04
        bestallningar: {fore: 4, efter: 1}
        om_regel: {plus: 2, minus: 0}
        foljd: '7 av 9 texter'
        utfall: fungerar          # fungerar, foljs-inte, ingen-effekt eller samre
        text: 'En mening.'
balans:
  - datum: 2026-12-07
    texter: [/forstudie/…/, /djupdykning/…/]
    utfall: lika                  # lika eller skevt
    text: 'Två meningar: vad som räknades och vad som var skevt.'
```

### `prompter/historik/formen.md`

En rad per version, nyast först, med vad som ändrats och länken till markeringen, och varje söndag en rad "Uppföljning <dag>: …" ("**Att se över:** …" när något behöver mitt ställningstagande). Sajten visar den under Formen.

## Aldrig

- En regel om vad som ska stå i en text – vilka fakta, risker eller slutsatser – eller om att något ska framstå som bättre eller sämre.
- Ändra *Det som aldrig ändras* utan Louises uttryckliga besked.
- Ändra eller ta bort en post i loggen.
