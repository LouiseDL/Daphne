---
titel: 'Idégenerering – veckans idéer ur screenfilen'
ordning: 48
---

Under **Bolag → Idégenerering** står veckans idéer: bolag som kan vara värda en plats på analyslistan, med hur de togs fram.

**Vad jag gör, när idéerna behöver fyllas på:**

1. Öppnar screenfilen `Screen_Idegenerering.xlsx` på en dator med Bloomberg och väntar tills talen är hämtade. Sedan 5 december 2026 ligger datakörningarna för mina bolag (Mina bolag och D-bladen) i en egen fil, `Mina_bolag_Bloomberg.xlsx`, som jag öppnar för sig och laddar upp med "läs in Bloomberg-filen" – screenfilen var för stor och hakade upp sig. Filen hämtar bolagen från mina sparade screens i EQS (upp till sex, namnen står i bladet Start) och från bladet HOLT, där jag klistrar in en HOLT-export.
2. Sparar filen och laddar upp den i chatten med orden "kör idégenereringen". Då läses filen från början, listan fylls på och Bloomberg-datan för mina bolag läses in ur samma fil. Körningen Idélistan (03.23) hämtar inte längre filen ur Drive – den blev för stor för Drive-kopplingen (över 10 MB) – utan omprövar varje morgon det som står på listan och läser fondernas och avknoppningarnas kandidater. Filen sparar jag fortfarande i Drive-mappen Investering, så att uppgiften *Screenfilens bolag* kan lägga till nya bolag i den.

**Vad jag får:** en sida per körning med

- **tratten** – hur många bolag som föll i varje steg, från alla bolag i filen till idéerna,
- **idéerna**, upp till tjugo i prioritetsordning, var och en med vägen in (sammanfall mellan screens, toppen per typ, förändring eller avvikare), en mening om vad marknaden tror och vad Claude tror, om siffrorna stämmer mot bolagets egna, vad som är värt att vara vaksam på och vad som skulle visa att idén är fel,
- **de lästa men bortvalda**, med skälet,
- **översikten i bilder**, överst: tillväxt mot värdering, kursfall mot kassaflöde, avkastning på kapitalet mot värdering och idéerna per sektor – idéerna numrerade i rangordning mot alla bolag i filen; ett tryck visar bilden stor,
- **graferna i texten**: per idé avkastningen på kapitalet och platsen i sektorn.

**Listan** (`/ideer/`): tjugo bolag i prioritetsordning. Ett tryck på bolaget ger en sida om vad det gör, börsvärdet, nyckeltalen mot sektorn (värdering, tillväxt, kvalitet), betygen och caset. Det jag avfärdar eller lägger på analyslistan försvinner från listan, och när jag laddar upp screenfilen i chatten läses den om: tomma platser fylls på, ett nytt bolag med minst fyra poäng mer än listans lägsta tar plats (det lägsta går till reserven), och idéer som rapporterat, rört sig minst 15 % eller stått i trettio dagar omprövas. Högst åtta nya om dagen, och varje ny idé granskas av en fristående läsare innan den publiceras. Körningen ser bara det läge jag senast sparade i filen. Ett avfärdat bolag kommer inte tillbaka på tre månader om inte kursen fallit minst 15 %.

**Vad jag gör med en idé:** under varje idé finns tre knappar. **Till analyslistan** lägger bolaget överst i prioritet 1 med ett klick (ordningen ändrar jag sedan på listan; *med egna ord* öppnar formuläret i stället). **Bevaka** lägger det på bevakningslistan. **Avfärda** sparar mitt nej med ett tryck på skälet, och nästa körning läser skälen.

**Dagens idéer i morgonbriefen:** varje morgon pitchar briefen två idéer, i prioritetsordning – var och en högst en A4-sida: vad bolaget gör, börsvärdet, varför det kan vara intressant, två grafer och knapparna **Till analyslistan** och **Avfärda**.

**Bolag som finns om tio år:** en idé ska klara två prov. Det mekaniska: vinst varje år i fem år, positivt kassaflöde och en balansräkning som tål två dåliga år. Och läsningens fråga: hur länge affären funnits, om vinsten vilar på mer än en produkt eller ett patent, och om något kan ta bort behovet inom tio år. Gränsfall står sist i listan, märkta, och pitchas inte i briefen.

**Intäkter som kommer tillbaka, och varför ROIC är hög**: läsningen premierar bolag med en stabil bas – eftermarknad, avtalad service, abonnemang eller andra intäkter som återkommer, där det viktiga är hur säkert de kommer tillbaka och inte hur ofta – och förklarar för varje bolag med hög ROIC varför den är hög, med Porters fem krafter. Högsta betyg på kvalitet kräver båda; hög ROIC som inte går att förklara ger högst 3. Varje ny idé har två rader om det.

**Hur det viktas:** den samlade poängen i filen är kvalitet 40 %, värdering 40 % och tillväxt 20 %. Trenden ingår inte – kursen är aldrig ett skäl för eller emot, och varningen gäller bara när rörelsen försämras (sänkta vinstprognoser och fallande ROIC eller marginal). Rangordningen följer ett **poängkort** på varje idé: 1–5 på kvalitet och beständighet (30 %), pris (30 %), tillfällig orsak (20 %), prövbarhet (10 %) och ny värdedrivare (10 %). Vikterna ändras inte förrän facit har ett halvårs data.

**Fondernas innehav som idéer:** efter varje fondbevakning (den 5:e och 13:e) blir bolagen som är nya bland en fonds tio största, och alla bland de fem största, kandidater till listan – vägen in *Fonderna*. Idélistan läser högst två av dem om dagen, med samma krav som screenens bolag; att en förvaltare äger bolaget räcker aldrig ensamt. Screenfilen rörs inte – bladet Egna bolag är fortfarande mitt.

**Facit** (`/ideer/facit/`): varje bolag som stått på en långlista följs mot index från körningen – de föreslagna, de bortvalda och de olästa – per väg in, per prioritet och per min dom. Det tar ett halvår innan talen säger något.

Idéerna är Claudes förslag. Ett bolag kommer på analyslistan först när jag lägger dit det, och förstudien körs som vanligt på bolagen med prio 1. Jag kan markera och kommentera i texten som i förstudierna.

Reglerna för urvalet står i `ideer/_om-ideer.md`. Poängen i filen är bolagets plats i sin sektor bland bolagen i listan, så de ändras när en screen läggs till.

## Datakörningarna – samma fil, mina egna bolag

Sedan 25 november 2026 hämtar screenfilen också data för bolagen jag äger och följer, så att jag bara har en fil att uppdatera. Bladet **Mina bolag** listar innehaven, analyslistan och bevakningslistan med Bloomberg-ticker; databladen (namnen börjar på D) hämtar:

- **D Nuläge** – kurs, konsensus för tre år, revideringar, multiplar på estimat, riktkurs, rekommendationer, nästa rapport och rapportcall.
- **D Fundamenta** och **D Värdering** – tio år bakåt för innehaven och analyslistan.
- **D Kurshistorik** – stängningskurser 60 dagar bakåt, också index och valutor.
- **D Rapportutfall** – utfall mot estimat i de senaste rapporterna.

**Så gör jag:** öppna filen på en dator med Bloomberg, vänta tills *KLAR ATT SPARA* i Start visar Klar, spara i Drive och ladda upp filen i chatten ("kör idégenereringen", eller "läs in Bloomberg-filen" när bara datan ska in). Första gången: titta i kolumn H i Mina bolag och i Bloombergfält; en ticker eller ett fält med *Inget svar* rättas i den gula cellen. Säger Bloomberg att datagränsen är nådd: sätt *Hämta tioårshistorik* till Nej i Start.

**Uppdaterar jag inte varje dag** gör det inget: kurserna hämtas ändå av kursjobbet varje vardag, filens kurshistorik fyller i det som saknas nästa gång jag sparar, och övriga tal står kvar med sin dag. **Nya bolag läggs till av sig själva:** när jag köper något nytt eller lägger ett bolag på analyslistan eller bevakningslistan skriver uppgiften *Screenfilens bolag* in det på en tom rad i Mina bolag samma kväll (20.07) – i samma fil, med samma namn, utan att något annat i filen rörs. Det kräver att min dator är på med Claude-appen öppen; annars sker det nästa kväll den är det. Nästa gång jag öppnar filen i Bloomberg hämtas datan för de nya raderna. Jag kan också skriva tickern själv på en tom gul rad. **Reservlistan:** är datorn av finns bolagen som saknas ändå som en Excel-lista på sajten – <adress>/filer/screenfilen-saknade-bolag.xlsx – som skrivs om varje morgon filen lästs in. Kolumnerna står i samma ordning som i Mina bolag, så jag kopierar raderna och klistrar in dem som värden i kolumn B–E på tomma gula rader när jag har tid.

**Bloombergs estimat på sajten**: när screenfilen lästs in visar Analyslistan P/E och EV/EBIT på analytikernas estimat för de kommande tolv månaderna, FCF-yield och ROIC i snitt, och längst ned åtta grafer som ställer talen mot varandra – FCF-yield mot tillväxt, P/E mot vinsttillväxt, kvalitet mot pris, estimatrevideringar mot pris och P/E i dag mot bolagets egen median över tio år – under linjen handlas bolaget lägre än sin historik –, ROIC + tillväxt mot P/E, poängen Kvalitet mot Värdering (som screenfilens, räknade bland listans bolag) och riktkursens uppsida mot kursfallet – med det attraktiva hörnet skuggat, som stöd för vilka bolag jag bör analysera först. FCF-yield är efter aktiebaserad ersättning, som räknas som en kostnad; ett tal märkt ° är ojusterat eftersom Bloomberg saknar bolagets ersättning. Romberna är referenspunkter: index i svart (MSCI ACWI, och MSCI World när screenfilen med den raden lästs in) och fonden i rött som en enda punkt, viktad med innehavens vikter. Bevakningslistan visar samma multiplar och bolagssidan blocket Analytikernas estimat under Nyckeltal. Ett tal i grå kursiv är Börsdatas för de senaste tolv månaderna – det visas när Bloombergs estimat saknas. En gång i veckan, i veckans första morgonbrief, står avsnittet Portföljen i grafer: en portfölj i taget (fonderna turas om), de tre till fem innehav som sticker ut i värdering mot tillväxt, egen historik och estimat, en eller två av graferna och en bedömning per innehav – Agera, Bevaka eller Inget.
