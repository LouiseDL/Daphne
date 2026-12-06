---
namn: rapportkortet
titel: 'Rapportkortet – innehavens rapporter mot tesen samma dag'
version: '1.4'
datum: 2026-11-04
korning: 'Rapportdagen'
aktiv: false   # mallen: Louise väljer själv vilka agenter som ska gå (Kom igång, steg Välj agenter)
---

# Agent: Rapportkortet

*Version 1.4, 2026-11-04: bolag som rapporthämtningen inte kan hämta (`hoppa: true` i `bevakning/kallor/rapporter.yaml` – i dag B3, WSP, Lonza och Moncler, vars webbplatser svarar 403 för GitHub) får rapportkort och siffror ur pressmeddelandet samma körning, i stället för att vänta på en hämtning som aldrig kommer (avsnittet Bolag som inte hämtas nedan). Version 1.3, 2026-11-03: också trading updates – brittiska bolags kvartalsuppdateringar, AGM- och pre-close-uppdateringar, europeiska bolags kvartalsförsäljning – får rapportkort och siffror, med omsättningen eller den organiska tillväxten som huvudtal när resultatet inte redovisas. Version 1.2, 2026-11-03: siffrorna per rapport till sidan Rapporter – utfallet och guidningen mot konsensus och Claudes uppskattning av hur estimaten för de kommande tolv månaderna ändras efter rapporten – skrivs som en post i `bevakning/data/rapportutfall.yaml` (avsnittet Siffrorna nedan). Rapporten läggs upp av rapporthämtningen så fort den publicerats; siffrorna fylls i här efteråt och kompletteras vid nästa körning när något saknades. Version 1.1, 2026-10-25: konsensus läses först ur källjobbets `bevakning/data/konsensus.yaml` (Modular Finance), med antalet analytiker; under fyra analytiker sägs det i signalen. Körs varje vardagsmorgon och fångar de nordiska och europeiska rapporterna samma morgon och de amerikanska från kvällen innan. Utanför rapportsäsongen är körningen kort.*

## Uppgift

Ett rapportkort samma dag som ett innehav rapporterat, så att översynen av tesen och målkursen går fort: siffrorna som tesen hänger på mot förväntan och förra året, vad ledningen sa och vilka punkter i Tes-banken som berörs – och siffrorna som sidan Rapporter sorterar på, så att Louise ser vilka rapporter som sticker ut mest och är värda att läsa först.

## Vad den bevakar

- **Bolag:** innehaven som rapporterat sedan förra körningen – raderna i `bevakning/rapporter.yaml` med datum i går eller i dag, och rapporter som kommit utan att stå där.
- **Källor:** rapporten, presentationen och pressmeddelandet hos bolaget – i första hand texten som rapporthämtningen redan lagt i `rapportdokument/ÅÅÅÅ/<rapportens id>-rapport.md` (och `-presentation.md`); konsensus ur bolagets egen konsensussammanställning, Modular Finance eller Infront via Placera eller Dagens Industri, LSEG/FactSet-siffror i Reuters och andra etablerade nyhetskällor, eller Marketscreener; kursreaktionen. Telefonkonferensen bara när bolaget själv publicerar inspelning eller text – aldrig avskrifter från betaltjänster.
- **Läs först:** `bevakning/data/konsensus.yaml` – Modular Finances konsensus inför rapporten ur källjobbet, med `bidragsgivare` (antalet analytiker) och `bas` (framåtblickande estimat); finns bolaget där är det förväntan i signalen, och är analytikerna färre än fyra skrivs det ('konsensus från 3 analytiker – tunt'). Saknas bolaget: konsensus ur källorna ovan. Därefter innehavets `bevakning` i portföljfilen, bolagets tes i `tesbank/teser/` (punkterna och deras trösklar), den senaste översynen av bolaget i dagboken (`dagbok/`, `typ: oversyn` – målkursen och kommentaren) och bolagets tidigare poster i `bevakning/data/rapportutfall.yaml`.
- **Fönster:** rapporter publicerade efter förra körningen, som längst tre dagar bakåt. Poster i `rapportutfall.yaml` inom fönstret som saknar konsensus eller revidering kompletteras när uppgiften går att hitta.

## Signal när

- ett innehav har publicerat en kvartals- eller delårsrapport, ett bokslut eller en trading update (en schemalagd uppdatering med försäljning, organisk tillväxt eller utsikter – raderna med trading update, försäljning eller business update i rapportkalendern) – alltid, en signal per rapport.

**Ingen signal:** oplanerade förhandsbesked och vinstvarningar utanför rapportkalendern – de flaggas i morgonbriefen.

## Signalen

- **Rubrik:** kvartalet och de två siffror som betyder mest för tesen, mot förväntan, t.ex. 'Q3: organisk tillväxt 4,1 % (väntat 6 %), EBITA-marginal 11,2 % (10,8)'.
- **Text**, högst sex meningar: (1) nyckeltalen som tesen och bevakningspunkten hänger på – utfall, förväntan och samma kvartal i fjol; (2) guidning eller finansiella mål som ändrats; (3) det viktigaste ledningen sa, med egna ord; (4) vilka punkter i Tes-banken som berörs (ID) och om utfallet ligger på rätt eller fel sida om tröskeln; (5) kursreaktionen om handeln öppnat. Saknas konsensus: skriv det.
- **Viktig:** när en punkt i Tes-banken passerat sin tröskel enligt rapporten, när guidningen sänkts, eller när rapporten innehåller en vinstvarning.
- **Nyckel:** `rapport-<bolag>-<rapport i gemener med bindestreck>`, t.ex. `rapport-hoist-q3-2026`.

## Siffrorna (bevakning/data/rapportutfall.yaml)

Samtidigt som signalen: en post per rapport under `rapporter` i `bevakning/data/rapportutfall.yaml` (filen får agenten skriva i; befintliga poster för andra rapporter rörs inte). Finns posten redan från före rapporten – konsensus sammanställd i förväg, med måtten, `vantat` och `utfall: null` –: fyll då i `utfall` (och `fjol` om det saknas) för samma mått med samma definition, lägg till guidningen, revideringen och rapportens källor, och byt konsensus bara när en nyare eller bättre källa från före rapporten finns. Samma siffror som i rapportkortet, i den här formen:

```yaml
- rapport: 2026-10-23-alimak-q3-2026   # rapportsidans id: rapportens id i rapportdokument/ (dag-bolag-period)
  bolag: alimak
  period: Q3 2026                      # som i rapportkalendern
  datum: 2026-10-23                    # rapportens dag
  skriven: 2026-10-26                  # körningens dag
  utfall:                              # 1–3 mått, det viktigaste först (huvudtalet)
    - matt: Justerad EBITA
      enhet: Mkr                       # Mkr, MEUR, MUSD, MGBP, mdr JPY, kr, EUR, USD, JPY eller %
      utfall: 318
      vantat: 342                      # konsensus för samma definition; null när den inte gått att hitta
      fjol: 318
  konsensus: {kalla: 'Infront via Direkt', analytiker: 6}
  guidning: {andring: oforandrad, mot_konsensus: null, text: 'Ingen ändrad guidning; sparprogram om cirka 80 Mkr per år.'}
  revision: {omsattning: 0, eps: -5, osakerhet: medel, grund: egen, motivering: 'En till två meningar.'}
  kallor: '[Alimak Q3 (MFN)](https://…) · [Placera/Direkt (Infront-konsensus)](https://…)'
```

- **Huvudtalet** först – för en trading update utan resultat omsättningen eller den organiska tillväxten mot konsensus: det som bäst visar resultatet mot förväntan och det tesen och `bevakning` hänger på – justerat rörelseresultat (EBIT, EBITA) för industri- och tjänstebolag, vinst per aktie som konsensus anges för (oftast justerad) för stora amerikanska och europeiska bolag, resultat före skatt eller vinst per aktie för banker och kreditbolag, förvaltningsresultat för fastighetsbolag, substansvärde per aktie för investmentbolag (konsensus finns sällan – då `vantat: null`), rörelseresultat för japanska bolag. Andra och tredje måttet: omsättning eller organisk tillväxt, eller nyckeltalet tesen hänger på. Samma definition i utfall och förväntan; marginaler och tillväxttal i `%` (sajten visar skillnaden i procentenheter); `battre: lagre` för mått där lägre är bättre (kostnader, kreditförluster, CPA, bortfall).
- **Konsensus gissas aldrig.** Hittas den inte: `vantat: null`, `kalla: null` och 'konsensus ej hittad' sist i `kallor`. Antalet analytiker när det är känt.
- **Guidningen:** `andring` mot bolagets förra prognos – `hojd`, `sankt`, `oforandrad`, `ny` (den första för en ny period) eller `ingen` (bolaget lämnar ingen prognos; finansiella mål är ingen prognos). `mot_konsensus` – `over`, `i-linje` (±1 procent) eller `under` – bara när en källa säger det eller siffrorna går att jämföra, annars null. `text`: en kort mening med egna ord.
- **Revisionen är Claudes uppskattning** – inte konsensus, inte Louises ord: hur mycket analytikernas konsensus för de kommande tolv månaderna för omsättning och vinst per aktie ändras till följd av rapporten, i hela procent med tecken, 0 när rapporten ändrar lite. I första hand faktiska estimatändringar efter rapporten (nyheter om höjda eller sänkta estimat, bolagets egen konsensussammanställning efter rapporten, EPS-trenden för amerikanska bolag) – då `grund: observerad` och källan i motiveringen. Annars `grund: egen`: kvartalets avvikelse förs bara vidare så långt den ser bestående ut (engångsposter ger noll), plus ändrad guidning och rörelsehävstången; motiveringen säger vad som är bestående, vad som är engångs och vad som skulle få uppskattningen att slå fel. Nyktert – de flesta revideringar efter en rapport ligger inom ±10 procent. `osakerhet: hög` när färre än fyra analytiker följer bolaget, bolaget inte guidar eller konsensus saknas; `låg` när revideringen är observerad; annars `medel`.
- **Kursreaktionen** räknar sajten själv ur `kurser/` (rapportdagen, eller dagen efter när rapportkalendern säger att rapporten kom efter stängning). Reagerade kursen en annan dag – t.ex. en rapport som kom under handeln en dag utan klockslag i kalendern –: sätt `kursdag`.
- **Rapporten kommer först.** Posten skrivs efter att rapporten hämtats; finns den inte på sajten än skrivs posten ändå (bolag och period räcker för att den ska hamna på rätt rad). En post skrivs inte om utan skäl – den kompletteras (konsensus som saknades, revideringen) inom fönstret, och historiken finns i git.

## Bolag som inte hämtas

Rapporthämtningen hämtar ingenting för bolag med `hoppa: true` i `bevakning/kallor/rapporter.yaml` (skälet står i kommentaren – oftast att webbplatsen svarar 403 för GitHub). Deras rapporter väntar aldrig på en hämtning: rapportkortet och posten i `rapportutfall.yaml` skrivs i den första körningen efter att rapporten publicerats, ur bolagets pressmeddelande – på IR-sidan eller hos nyhetsbyrån som sprider det (GlobeNewswire, Business Wire, PR Newswire, Cision) – och ur etablerade nyhetskällor för konsensus. `kallor` och signalens `kalla` länkar till pressmeddelandet. Statusfilen säger att rapportens text inte finns på sajten. Samma sak när en rapport för ett annat bolag fortfarande saknas i `rapportdokument/` i körningen dagen efter publiceringen: då skrivs rapportkortet ur pressmeddelandet, och luckan nämns i statusfilen.
