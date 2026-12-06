# Portföljerna – de tre fonderna

En fil per fond i `portfolj/`; filnamnet är fondens id. Från början finns tre:

- `fond1.yaml` – id `fond1`
- `fond2.yaml` – id `fond2`
- `fond3.yaml` – id `fond3`

Namnet som visas på sajten står i filens `namn` och går att ändra fritt – filnamnen (id:na) behåller man, eftersom Beslutsloggen och dagboken pekar på dem. Det finns ingen privat portfölj. Kommer det till en fond: lägg till `fond4.yaml` med samma fält och lägg till id:t i `bevakning/regler.yaml` (`portfoljer` och `rapportlasning.portfoljer`) och i `scripts/kurser_borsdata.yaml` (`portfoljer`). En fond som läggs ned får `avslutad: ÅÅÅÅ-MM-DD` – filen tas inte bort.

## När jag skriver i chatten

### "köpt/sålt X i Fond 2", "ny vikt för Y i Fond 1"

Uppdatera rätt fonds fil. Framgår det inte vilken fond: fråga. Sålda innehav får `salt: ÅÅÅÅ-MM-DD`, de tas inte bort – de visas på sidan Sålda, och kursjobbet och källjobbet följer dem ett år till. Är det en affär jag gjort: lägg också in den som med "affär: …" (`docs/beslutslogg.md`).

### "här är innehaven i Fond 1" (en bild, en Excelfil eller inklistrat)

En ny bild ersätter `antal`, `antal_per`, `kassa`, vikterna och `per` i fondens fil. Kontonummer och interna kodnamn står aldrig i filen.

## Fälten

```yaml
namn: 'Fond 1'               # det som visas på sajten
beskrivning: Global aktiefond som jag förvaltar tillsammans med kollegor.
index: MSCI ACWI             # jämförelseindex för facit i Beslutsloggen
per: 2026-12-06              # dagen vikterna gäller
antal_per: 2026-12-06        # dagen antalet aktier gäller
kassa: 0                     # likvider i kronor på dagen per (valfritt)
not: >-
  Fri text om bilden – varifrån vikterna kommer.
innehav:
  - id: exempelbolaget       # gemener och bindestreck; samma id i alla fonder
    bolag: Exempelbolaget AB
    ticker: EXEMPEL
    bors: Nasdaq Stockholm
    vikt: 5.0                # procent av fonden
    vikt_text: "5,0 %"
    antal: 1000
    sektor: Industri – exempel
    drivare: "Vad som driver bolaget. Peers: Bolag A, Bolag B"
    bevakning: "Det jag bevakar just nu"
    alias: [Exempelbolaget]
    tes: exempelbolaget      # id:t på tesen i tesbank/teser/, när det finns en
```

Ett bolag som finns i flera fonder har samma `id` i alla, och sajten räknar det som en investering över fonderna (en affär i en fond i ett bolag som redan ägs i en annan är ingen nyinvestering), men facit och skicklighet mäts också per fond.

Portföljsimulering räknar postens värde, fondens värde och vikterna i dag ur antal × senaste kursen plus kassan, så att vikterna är andelen av hela fondens värde (UCITS 5/10/40 mäts mot den).

Vilka fonders innehav som ger något att göra (översyner, påminnelser, målkurser, rapporter att läsa) står i `bevakning/regler.yaml` under `portfoljer` och `rapportlasning.portfoljer`.
