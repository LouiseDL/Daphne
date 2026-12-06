# Bevakning

Här bor det som får sajten att påminna mig om att följa upp tesen och målkursen för ett innehav – och de agenter som över tid ska bevaka olika saker åt mig.

## Påminnelserna

Sajten räknar fram påminnelserna vid varje bygge, för varje innehav i portföljerna i `regler.yaml`:

| Påminnelse | När |
| --- | --- |
| **Rapport** | En rapportdag i `rapporter.yaml` – eller i en morgonbriefs `rapporter` – har passerat |
| **Händelse** | Morgonbriefen har satt en flagga av slaget i `regler.yaml` (som standard 🔴) på bolaget |
| **Kursrörelse** | Kursen har rört sig mer än gränsen i `regler.yaml` sedan senaste översynen, eller på en dag |
| **Målkurs** | Kursen har nått målkursen – den senaste från en översyn eller en affär – uppåt när målkursen låg över kursen när den sattes, nedåt när den låg under |
| **Översyn** | Det har gått för lång tid sedan senaste översynen |
| **Signal** | En agent har lagt en signal om bolaget i `signaler/` |

En påminnelse försvinner när jag skrivit en **översyn** av bolaget i dagboken (Skriv → Översyn) efter den: bolag, anledning, tesens läge, målkurs och en kommentar. Målkursen gäller tills en senare översyn eller affär ändrar den (en affär kan ange en målkurs – frivilligt, förifylld med den som gällde), och allt står kvar i dagboken. Påminnelsen om en nådd målkurs försvinner också när en senare affär sätter eller bekräftar målkursen.

**Rapporterna att läsa** är en egen kö på Att göra (*Läs rapporterna*) och i *Väntar på mig* på startsidan: varje kvartalsrapport för innehaven i portföljerna under `rapportlasning` i `regler.yaml` (i dag de tre fonderna), publicerad från och med `fran` – en portfölj under `fran_portfolj` från sin egen dag –, tills jag bockat av den med **Läst** – på rapportens sida eller i listan. Avbockningen sparas i dagboken (typ `rapport`). Rapporterna kommer från rapportsidorna och, för en rapport som kommit men inte gått att hämta, ur `rapporter.yaml` (bara bekräftade datum). En kapitalmarknadsdag i `rapporter.yaml` (också investerar- och analytikerdagar, `arKapitalmarknadsdag` i `src/lib/kalenderrad.ts` – samma test överallt där kalendern läses: tabellen Rapporter, Rapportkalendern, startsidan, bolagssidan, påminnelserna och kalender.ics; *Nästa rapport* är alltid en rapport) räknas inte i kön – den står i tabellen Rapporter som *CMD* med kursreaktionen och knappen Läst, men utan tal mot konsensus.

## Filerna

- `regler.yaml` – gränserna för påminnelserna och kön Läs rapporterna (`rapportlasning`).
- `rapporter.yaml` – rapportkalendern: `bolag`, `datum`, `rapport`, `kalla` och `bekraftad: false` för ett obekräftat datum. Kursjobbet för in datumen ur Börsdatas rapportkalender; morgonbriefen, veckobrevet och agenten Rapportkalendern fyller på och bekräftar.
- `utdelningar.yaml` – innehavens utdelningar ur Börsdata (ex-dag, belopp, valuta, typ), två år bakåt och framåt. Skrivs om av kursjobbet.
- `data/agarflode.yaml` – insynshandel, blankning och återköp ur Börsdata (bara när Börsdata är kopplat, och bara nordiska bolag). Skrivs om av kursjobbet; agenterna insynshandel, blankning och aterkop läser den först.
- `data/nyckeltal.yaml` – rapporterade nyckeltal (bakåtblickande: R12 och åtta kvartal ur Börsdatas rapportdata, inga estimat), kursjobbet. `data/konsensus.yaml` – Modular Finances konsensus inför rapporterna (framåtblickande, med antalet analytiker), källjobbet; rapportkortet läser den först. `data/estimatrevisioner.yaml` – agenten estimatrevisioners bedömning av hur konsensus för omsättning och EPS rör sig de kommande tolv månaderna (Claudes bedömning, skrivs om vid Målkursrevisorn). Alla tre visas på bolagssidan, märkta med sin bas.
- `data/insyn-fi.yaml`, `data/blankning-fi.yaml`, `data/edgar.yaml`, `data/rantor.yaml`, `data/pressmeddelanden.yaml` – källjobbet (`scripts/kallor.py`, vardagar 16.20 och 05.30): FI:s insyns- och blankningsregister, SEC EDGAR (Form 4, 13D/G) för de amerikanska innehaven, Riksbankens räntor och bolagens pressmeddelanden ur MFN och Cision. Öppna källor, inga nycklar. `kallor/rss.yaml`: extra flöden och MFN-sluggar per bolag.
Skrivs om av agenten vid varje körning; signalerna (`bolag` = fondens id) står på sidan Bevakning.
- `data/avknoppningar.yaml` – agenten Avknoppningarnas lista: avknoppningar i USA och Europa där det avknoppade bolaget är värt över 20 miljarder kronor, genomförda de senaste sex månaderna eller väntade inom tolv, med moderbolag, nytt bolag, tickrar, storlek, tidplan och källor. Skrivs om av agenten vid varje körning; Idélistan läser den som vägen in Avknoppning och `scripts/bloomberg.py lagg-till` för in tickrarna i screenfilens blad Egna bolag.
- `signaler/ÅÅÅÅ-MM-DD-<agent>-<bolag>.yaml` – en fil per signal från en agent: `agent`, `datum`, `bolag` (id i portföljfilerna; utanför portföljerna tesens id eller namnet i gemener med bindestreck), `rubrik`, `text`, `kalla`, `nyckel` (unik för händelsen), `viktig` (true när den ska stå först) och ibland `avser` (ett inlägg i dagboken – då visas signalen under inlägget) och `avser_ocksa` (fler inlägg den också gäller, t.ex. alla beslut i en serie delaffärer). En agent skriver högst en signal per bolag och anledning i samma körning, och översynen visar en påminnelse per agent och bolag (de övriga räknas: "och 4 till från Djävulens advokat"). En signal ändras eller tas aldrig bort; en rättelse blir en ny signal.
- `agenter/<namn>.md` – en prompt per agent, skriven ur `agenter/_mall.md`. Hur en körning går till – för alla agenter – står i `agenter/_korning.md`.
- `rapportsasong/ÅÅÅÅ-Qn.md` – agenten Rapportsäsongens syntes av kvartalets rapportsäsong (min prompt för rapportsäsongs-syntesen, kalibrerad mot innehaven och tesen i Tes-banken), en fil per kvartal med analysen per innehav i en bilaga (`### Namn {#bolag}`). Låst när den sparats; en ny körning samma kvartal blir `ÅÅÅÅ-Qn-2.md`. Visas under Briefer → Rapportsäsong (`/rapportsasong/`).

## Agenterna

En agent är en schemalagd uppgift i Claude som följer en sak – rapportdatum, insynshandel, ett tema, en motpart – och lämnar signaler här när något händer. Den läser sin prompt i `agenter/`, skriver bara i `signaler/` (och i `rapporter.yaml` om det är dess uppgift), kör kontrollen och pushar. Den ändrar aldrig dagboken, teserna, Beslutsloggen eller portföljfilerna. Signaler om innehav blir påminnelser om översyn; signaler om bolag utanför portföljerna står under Följ upp → Köplistan.

Agenter med samma schema körs i samma schemalagda uppgift – en **körning** (`korning` i agentens fil). Körningarna står i `korningar.yaml`: bevakningens (Rapportkalendern, Rapportdagen, Kvällsbevakningen, Veckobevakningen, Målkursrevisorn, Transaktionspåminnelsen, Fondbevakningen – den 5:e och 13:e varje månad, agenten Fondbreven – och Rapportsäsongen – den 15 mars, maj, augusti och november, agenten Rapportsäsongen) och tre för breven (Morgonbriefen, Veckoinförandet – fd Veckobrevet, inget brev sedan 9 november 2026 – och Månadsbrevet), med tid och om de är aktiva. Efter varje körning skriver bevakningen sin status i `status/`.

Varje signal har en **nivå** – agera, bevaka eller info – på samma skala för alla agenter, en **riktning** för tesen och ibland en **tespunkt** (`flode.yaml`, `agenter/_korning.md`). En bevakningskörning som lagt en signal på nivån agera mailar mig direkt efter pushen. Agenten **Sammanvägaren** körs sist i Kvällsbevakningen och väger ihop alla agenters signaler per innehav de senaste 30 dagarna.

- `flode.yaml` – nivåskalan och per agent vad den bevakar, källorna, regeln för agera, standardnivån och var signalen hamnar. Sidan Agenter ritar flödet ur den (`/agenter/#flodet`).

Sidan Agenter visar alla körningar och agenter och hur de ändras, pausas och tas bort. Säg "skapa en agent som följer …" så skriver Claude prompten, visar den och lägger upp den – i en befintlig körning eller en ny – när jag sagt ja.

<!-- Flyttat ur CLAUDE.md – början -->

## När Louise skriver i chatten

### "skapa en agent som följer …"

Skriv agentens prompt i `bevakning/agenter/<namn>.md` ur `bevakning/agenter/_mall.md`: vad den bevakar, källorna, exakt när den ger en signal, och vilken körning (`korning`) i `bevakning/korningar.yaml` den ingår i. Hur varje körning går till står i `bevakning/agenter/_korning.md` och skrivs inte om. Visa prompten i chatten och vänta på mitt ok. Kör sedan kontrollen, commit "Agent <namn> v1.0" och push – en befintlig körning tar med agenten av sig själv från nästa gång. En ny körning: en rad i `bevakning/korningar.yaml` (med `cron`, `lamnar` och `marginal` – filens huvud) och en schemalagd uppgift med samma namn och samma prompt som de andra bevakningskörningarna; säg i chatten hur uppgiften får godkännande. Lägg också agenten i `bevakning/flode.yaml` (bevakar, källor, regeln för agera, standardnivå, var den hamnar). Agenter skriver bara signaler i `bevakning/signaler/`, körningens status i `bevakning/status/` och det deras fil säger (t.ex. rapportkalendern) – aldrig i dagboken, Tes-banken, Beslutsloggen eller portföljfilerna. Undantagen är Sparringpartnern, som lägger förslag i `tesbank/oversikt.md` och, efter mitt besked i dagboken, för in mina teser i `tesbank/teser/`, och Redaktören, som föreslår regler till Formen ur mina kommentarer om formen (förslag i `tesbank/oversikt.md`) och för in dem jag godkänt i `prompter/formen.md` (`formen/_om-formen.md`).

### Uppgiften och repot ska säga samma sak

En schemalagd uppgift har sin egen instruktion, utanför repot. De flesta bevakningskörningars instruktion säger "kör varje agent med `korning: <namn>`" och följer därför med när en agent läggs till. **Sparringpartnerns räknar upp sina agenter vid namn** – Redaktören lades till i repot 19 november 2026 men inte i instruktionen, och kördes därför aldrig förrän 25 november. Därför: när en agent läggs till i, flyttas till eller tas bort ur en körning med `uppgiften_namnger` i `bevakning/korningar.yaml` – uppdatera först uppgiftens instruktion, sedan fältet (kontrollen stoppar annars). Och när en rutin ändras så att en uppgifts instruktion inte längre stämmer (ett brev som läggs ned, en fil som flyttas): uppdatera instruktionen i samma veva och säg det i chatten.

### Driftfelen – "rätta driftfelet …"

`bevakning/driftfel.yaml` är listan över fel i körningarna som står kvar (agenten Driftvakten, `bevakning/agenter/driftvakten.md`, varje vardagskväll i Kvällsbevakningen, ur körningarnas `luckor`); sajten visar de öppna på Att göra (`src/lib/driftfel.ts`, avsnittet *Driftfel som står kvar*). När Louise ber om att ett fel rättas: rätta orsaken (skriptet, arbetsflödet, den schemalagda uppgiften eller prompten), och sätt posten till `status: atgardad` med `atgardad` och vad som gjordes i `behovs` – Driftvakten öppnar den igen (`<id>-2`) om felet syns på nytt. Poster tas aldrig bort.

### "ändra agenten <namn>: …"

Ändra agentens fil, höj `version` och sätt `datum`, kör kontrollen, commit "Agent <namn> v<version>: <vad>" och push. Visa ändringen i chatten. Nästa körning använder den nya prompten. "Flytta agenten <namn> till <körning>": ändra `korning` (bara körningar av typen bevakning).

### "välj agenter: …", "jag tar de rekommenderade"

Mallen börjar med alla agenter pausade (`aktiv: false` i agentens huvud), så att Louise väljer själv. Katalogen med förslag står i handboken, *Agentnätverket* (`handbok/02-agentnatverket.md`, tabellen *Välj dina agenter*): visa den om hon inte redan sagt vilka. För de valda: ta bort raden `aktiv: false`. "De rekommenderade" är raderna märkta **Rekommenderas** i tabellen. Starta sedan varje körning som en vald agent ingår i och som inte redan går (som *"starta <körning>"* nedan – den schemalagda uppgiften och `aktiv` i `korningar.yaml`), och säg vilka körningar som startats och när de går. De agenter hon inte valt står kvar pausade. Kontrollen, commit "Agenter: valda (<namnen>)" och push.

### "pausa agenten <namn>", "starta agenten <namn> igen", "ta bort agenten <namn>"

Pausa: `aktiv: false` i agentens huvud. Starta igen: ta bort raden. Ta bort: `aktiv: false` och `borttagen: ÅÅÅÅ-MM-DD` – filen och signalerna står kvar för historiken. Kontrollen, commit "Agent <namn>: pausad" (startad, borttagen) och push.

### "pausa <körning>", "starta <körning> igen", "flytta <körning> till …", "kör <körning> nu", "ta bort <körning>"

**Pausa och starta går också med knapparna på sidan Agenter** (se nedan) – då behövs ingen chatt. I chatten: den schemalagda uppgiften med körningens namn (lista uppgifterna för att hitta den): stäng av eller sätt på, ändra schemat (`CRON_TZ=Europe/Stockholm …`, några minuter före hel- och halvtimme) eller starta en körning direkt; ta bort raderar uppgiften. Uppdatera raden i `bevakning/korningar.yaml` – `aktiv`, `schema` och `cron`, eller `aktiv: false` och `borttagen` – och committa, utom vid "kör nu". Berättar inte uppgiften och filen samma sak: rätta filen efter uppgiften.

### Knapparna på sidan Agenter: Pausa, Starta och modellvalet

I tabellen Körningarna har varje körning knappen **Pausa** (eller **Starta**), och de tunga – Djupdykningen, Förstudien, Analysutkastet, Veckoinförandet, Månadsbrevet och Rapportsäsongen, de med `arbetsmodell` i `korningar.yaml` – dessutom valet **Fable 5.1 · Opus 5.5**. Bara den som får skriva i dagboken ser knapparna. Ett klick går till Workern (`/api/korning`), som sparar beskedet som en ny fil i `bevakning/besked/ÅÅÅÅ/ÅÅÅÅ-MM-DD-HHMMSS-<körning>.yaml` (`korning`, `besked`: pausa, starta eller modell, `modell`: fable eller opus, `skriven`) – låst som allt Workern sparar. Arbetsflödet **Körningsbesked** (`.github/workflows/korningsbesked.yml`) startar när filen kommit och kör `scripts/korningsbesked.py`, som för in varje besked som är nyare än körningens `besked` i `korningar.yaml`: `aktiv`, eller `arbetsmodell` och `modell`, och `besked` (id:t). Det tar någon minut, sedan byggs sajten om. Den schemalagda uppgiften lämnas orörd – den läser `aktiv` när den startar och avslutar direkt när körningen är pausad, som förut.

**Modellvalet.** De tunga körningarnas schemalagda uppgifter startar alltid på Opus 5.5. Uppgiften läser `arbetsmodell` på sin rad och låter underagenter skriva med den: i Analysutkastet skrivaren och kollegan, medan sifferläsaren, bildmakaren och sifferkontrollanten alltid går på Opus; i Djupdykningen och Förstudien rollerna där omdömet avgör – i Förstudien skrivaren och granskaren, medan sifferläsaren alltid går på Opus (promptens Körningen, steg 3, Modellen per roll); i Rapportsäsongen researchen och syntesen (underagenter per region och peergrupp och en skrivare – sedan 15 november 2026, då Louise satte Fable); i Veckoinförandet och Månadsbrevet gör uppgiften jobbet själv när `arbetsmodell` är opus och lämnar hela jobbet (prompten och kontrollen) till en underagent på Fable när den är fable. Med Fable valt blir texten alltså densamma som förut; Opus drar mindre av användningen. Louise satte Fable bara på Djupdykningen när valet infördes, och på Analysutkastet 20 november 2026 (i chatten, tillsammans med prompt v2.0). "Byt Djupdykningen till Opus" i chatten: samma sak som knappen – sätt `arbetsmodell` och `modell` på raden och committa; uppgiften rörs inte.

## Var det ligger och hur det hänger ihop

### `bevakning/regler.yaml`

Portföljerna som följs upp (`portfoljer`: deras innehav ger påminnelser, översyner, målkurser och bedömningar i köerna – i dag de tre fonderna, `fond1`–`fond3`), gränserna för påminnelserna om att se över tes och målkurs (rapport, händelse, kursrörelse, målkurs, regelbundet), för kön Stora utfall (`stora_utfall`: procentenheter mot index efter 3, 6 och 12 månader, och hur många dagar ett beslut ligger kvar) och för kön Läs rapporterna (`rapportlasning`: portföljerna vars innehav jag ska läsa rapporterna för, dagen kön räknas från och `fran_portfolj` för en portfölj som räknas från en senare dag). Sajten räknar påminnelserna vid varje bygge; `bevakning/_om-bevakning.md` beskriver dem.

### `bevakning/rapporter.yaml`

Rapportkalendern för innehaven: `bolag`, `datum`, `rapport`, `tid` (klockslag HH.MM svensk tid när bolaget angett ett, med `tid_kalla`), rapportcallet – `call_tid` (HH.MM svensk tid), `call_datum` (bara när callet är en annan dag än rapporten), `call_lank` (bolagets webcast) och `call_kalla` –, `kalla`, `bekraftad: false` för obekräftade datum. Sidan `/rapporter/` visar den per dag med Google Kalender-länk per rapport och .ics för valda. **Rapportcallet** står på varje rapport – så att jag kan lyssna live och i efterhand: en telefonlur bland ikonerna i tabellen Rapporter (`/rapportlasning/`, till höger om rapporten och presentationen: kommande rader, hämtade rapporter och bevakningslistans) och på raden i Rapportkalendern är länken till bolagets egen webcast (`call_lank`) eller IR-sida (`bevakning/kallor/rapporter.yaml`) – och, när sajten inte känner någon av dem, till bolagets sida hos Quartr (`bevakning/quartr.yaml`, en rad per bolag). I Rapportkalendern står *Quartr* bredvid luren när båda finns. Klockslaget (svensk tid) står under luren när bolaget angett det, före rapporten och rapportdagen och tre dagar till. I Rapportkalendern är rapporten och rapportcallet **två rader och två händelser** när callets klockslag är känt: callet står på sitt eget klockslag (märkt *Call*), med egen ruta att bocka i och egen Google Kalender-länk, så att de kan läggas in var för sig – rapporten som en kvart från sitt klockslag (en heldag utan klockslag), callet som en timme med webcasten som plats och båda länkarna i beskrivningen; *Bara rapportcallen* bockar i dem. Rapportens händelse – också i `kalender.ics` – har callets klockslag och länkarna i beskrivningen. Allt läggs ihop i `src/lib/call.ts` och ritas av `src/components/CallTagg.astro`. Agenten Rapportkalendern fyller i klockslag och webcast för rapporterna 90 dagar framåt och håller `quartr.yaml` aktuell. Kursjobbet för in datumen ur Börsdatas rapportkalender (preliminärt för bolag utanför Norden); morgonbriefen, veckobrevet och agenten Rapportkalendern fyller på och bekräftar – ett datum från bolaget självt går före Börsdatas. Ett flyttat datum ändras på raden, rader tas aldrig bort.

### `bevakning/utdelningar.yaml`

Innehavens utdelningar ur Börsdata: `bolag`, `exdag`, `belopp`, `valuta`, `typ` – två år bakåt och de beslutade eller föreslagna framåt. Skrivs om av kursjobbet; ändras inte för hand.

### `bevakning/korningar.yaml`

Körningarna – en schemalagd uppgift i Claude per körning, med samma namn: breven (morgonbrief, månadsbrev och Veckoinförandet, som bara för in), bevakningen och Söndagsmailet (typ `mail`: läser repot och mailar Louise via Gmail-kopplingen; utöver det mailar bara bevakningskörningarna, vid signaler på nivån agera). Transaktionspåminnelsen (lördagar 08.56) är en bevakningskörning med agenten `transaktioner`, som lämnar en signal när `scripts/paminnelse_transaktioner.py --signal` säger att depåns transaktionslista inte laddats upp på en vecka eller att det finns affärer efter den senaste listan – och körningen mailar sedan signalen till Louise. `schema`, `aktiv`, `borttagen`, och för driften `cron` (samma uttryck som uppgiften), `lamnar`, `marginal`, `sedan` och `reserv_for`. Sidan Agenter visar dem.

### `bevakning/flode.yaml`

Signalflödet: nivåskalan (agera, bevaka, info) och per agent vad den bevakar, källorna, regeln för agera, standardnivån, om körningen mailar (`notis`) och var signalen hamnar. `_korning.md` sätter nivån ur den och sidan Agenter ritar flödet ur den (`/agenter/#flodet`). En ny agent får en rad här. "ändra flödet: …" → ändra här, kontrollen, commit "Flöde: <vad>" och push.

### `bevakning/agenter/<namn>.md`

En prompt per agent (mallen `_mall.md`), med körningen den ingår i och `aktiv: false` när den är pausad. `_korning.md`: hur en körning går till, för alla agenter.

### `bevakning/rapportsasong/ÅÅÅÅ-Qn.md`

Agenten Rapportsäsongens syntes av kvartalets rapportsäsong (Louises prompt i `bevakning/agenter/rapportsasongen.md`, körningen Rapportsäsongen den 15 mars, maj, augusti och november): avsnitt 0–7 och en bilaga med analysen per innehav (`### Namn {#bolag}`), med `period`, `datum`, `rubrik`, `ingress`, `universum` och `innehav` (bolagens id under `bekraftar`, `utmanar`, `neutral`, `kommande`) i huvudet. Claudes analys, aldrig Louises ord. Låst när den sparats – en ny körning samma kvartal blir `ÅÅÅÅ-Qn-2.md`.

<!-- Flyttat ur CLAUDE.md – slut -->
