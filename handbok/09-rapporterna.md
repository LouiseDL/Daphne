---
titel: 'Rapporterna – kalendern, att läsa och markera i PDF:en'
ordning: 9
---

Allt om bolagens rapporter samlas under **Läsning → Rapporter**: *Att läsa*, *Kalendern*, *Rapportsäsongen* och *Transkript*.

## Kalendern

**Läsning → Rapporter → Kalendern** visar när innehaven och bevakningslistan rapporterar härnäst. Den finns också på varje bolagssida och i morgonbriefen.

- De flesta rapportdagarna i januari–mars 2027 är **uppskattade** ur förra årets dag och märkta som obekräftade. Agenten **Rapportkalendern** bekräftar dem när bolagen meddelar dagen, och lägger in kapitalmarknadsdagar.
- Efter rapportdagen påminner sajten om att se över tesen och målkursen (*Att göra*).
- Rapportdagens agenter, **Rapportkortet** och **Peer-rapporterna**, läser rapporten samma dag mot tesen. **Förväntan** visar konsensus före.

## Bolagens egna rapporter

Arbetsflödet **Rapporter** hämtar varje rapport och presentation samma dag som de publiceras och gör dem till text som går att läsa och markera på sajten.

- Amerikanska bolag hämtas ur SEC. TSMC, ASML, HSBC, Shell och National Grid hämtas också därifrån, eftersom de lämnar sina rapporter dit.
- Roche, Iberdrola, Sompo, Samsung, SK Hynix och Tencent behöver bolagets IR-sida. När arbetsflödet säger att en rapport saknas, skriv till Claude: *lägg till IR-sidan för Roche: <adressen>*.

## Läsa och markera i PDF:en – som på Erics sajt

Det här är rapportläsningen:

1. **Lägg PDF:en** i Drive-mappen *Investering/Rapporter*. Det gäller bolagets rapport, en presentation, en årsredovisning eller en analys från ett analyshus. Mappens id står i `sajt.yaml` (`drive: rapporter:`).
2. **Läs och stryk under i PDF-läsaren** (Acrobat, Edge eller Förhandsvisning) med samma färger som på sajten: **grönt** för det som talar för, **rött** för det som talar emot och **gult** för det du vill komma ihåg. Skriv en kommentar till en överstrykning när du har en fråga eller en invändning.
3. **Säg *läs rapporterna*** till Claude, eller vänta på kvällens körning *Sparringpartnern*, som gör det först. Claude för in dina överstrykningar och kommentarer ordagrant och skriver en läsning av rapporten mot din tes: en sammanfattning på en sida, kvartalet i en bild, det som var bra och dåligt, siffrorna mot förväntningarna och utsikterna – och, när transkriptet finns, callet och vad ledningen sagt tidigare.
4. **Läsning → Rapporter → Att läsa** visar rapporten med Claudes läsning och dina markeringar. Ingressen kommer med i nästa morgonbrief. Sparringpartnern svarar på kommentarerna, precis som på markeringarna på sajten.

Markerar du mer senare läses bara det nya in. Själva PDF:en stannar i Drive och läggs aldrig i repot.

**Exemplet** *Verisure – delårsrapport Q3 2026* är Erics läsning med hans egna markeringar. Den visar hur det ser ut, men PDF:en ligger i hans Drive och går inte att öppna härifrån. Den försvinner med *ta bort mallens exempel*.

## Transkript och rapportsäsongen

- **Transkript:** rapportcallen ur Quartr, när ett Quartr-konto är kopplat. Läsningen får då ett avsnitt om callet.
- **Rapportsäsongen:** en gång per kvartal en syntes av alla innehavens rapporter: mönstren, överraskningarna och vad de säger om teserna. Agenten *Rapportsäsongen* är valfri.
