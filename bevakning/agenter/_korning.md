# Så körs agenterna

Gäller varje agent i `bevakning/agenter/`. Agentens egen fil säger vad den bevakar, var och när den lämnar en signal; den här filen säger hur en körning går till. En schemalagd uppgift kör alla agenter med samma `korning` i tur och ordning, och gör en gemensam commit. Körningarna står i `bevakning/korningar.yaml`.

## Före

1. Hämta repot (`git pull --rebase`) och läs `CLAUDE.md`, `bevakning/_om-bevakning.md` och den här filen. Är körningen pausad eller borttagen i `bevakning/korningar.yaml` (`aktiv: false` eller `borttagen`): avsluta direkt, utan commit.
2. Kör agenterna i `bevakning/agenter/` som har körningens namn i `korning`, en i taget i filnamnens ordning – utom de som har `aktiv: false` eller `borttagen` i huvudet. Läs agentens fil innan den körs.
3. Läs portföljfilerna i `portfolj/` – innehaven som inte är sålda, med `bors`, `drivare` (där också peers står efter "Peers:") och `bevakning` – och det agentens fil säger att den ska läsa. **Signalerna:** kör `python3 scripts/signaler_korning.py "<körningens namn>"` en gång och läs utskriften i stället för alla filer i `bevakning/signaler/` – förteckningen över signalerna de senaste 60 dagarna och, i sin helhet, varje agents senaste signal per bolag och de signaler agentens fil säger att den läser. Samma händelse signaleras aldrig två gånger: innan en signal skrivs, kontrollera nyckeln med `python3 scripts/signaler_korning.py --finns <nyckel>`. Behöver agenten en signal som inte står i sin helhet – en äldre, eller alla om ett bolag (`--bolag <id>`) – läs den: agentens fil går före utskriften. Signaler som körningens tidigare agenter just lagt står inte i utskriften – dem har du redan.

## Under

4. Bevaka enligt agentens fil, inom dess fönster. Fönstret överlappar förra körningen med flit, så att inget faller bort en dag körningen uteblivit; dubbletter sorteras bort med `nyckel`.
5. Bara verifierade uppgifter: en signal bygger på ett register, ett pressmeddelande, en rapport eller en etablerad nyhetskälla (Reuters, Bloomberg, FT, WSJ, Dagens Industri, Placera, Börsvärlden/Finwire). Rykten bara när agentens fil tillåter det, och då med ordet "rykte" i rubriken. Gissa aldrig en siffra – utelämna den hellre.
6. Hellre ingen signal än en tunn. Varje signal svarar på två frågor: vad hände, och varför kan det röra tesen eller målkursen?

## Signalen

7. En fil per signal, `bevakning/signaler/ÅÅÅÅ-MM-DD-<agent>-<bolag>.yaml`, där datumet är körningens dag i Stockholm (finns filen redan: `-2`, `-3` sist i namnet):

   ```yaml
   agent: insynshandel                      # agentens namn (filnamnet utan .md)
   datum: 2026-10-27                        # körningens dag
   bolag: hoist                             # bolagets id i portföljfilerna; utanför portföljerna tesens id, annars namnet i gemener med bindestreck
   rubrik: 'Vd köpte aktier för 1,2 Mkr'    # en rad, högst cirka 90 tecken – det som syns i påminnelsen
   text: 'Två–sex meningar enligt agentens fil: vad som hänt, siffrorna och varför det kan röra tesen eller målkursen.'
   kalla: '[FI:s insynsregister](https://…), 27 oktober'
   nyckel: 'fi-insyn-12345'                 # unik för händelsen
   niva: bevaka                             # info, bevaka eller agera – se Nivån nedan
   riktning: negativ                        # positiv, negativ, blandad eller neutral – för tesen
   tespunkt: 'HOFI-2'                       # frivillig: punkten i Tes-banken som signalen rör
   viktig: false                            # true när och bara när niva är agera
   ```

   **Nivån** följer `bevakning/flode.yaml`, samma skala för alla agenter: `agera` när agentens egen regel för en viktig signal slår in (regeln står i agentens fil och under `agera` i flödesfilen) – annars agentens `standard` där. `viktig` sätts till true när och bara när nivån är `agera`, så att sajten och söndagsmailet fortsätter att fungera. **Riktningen** säger åt vilket håll signalen pekar för tesen: `positiv` stöder den, `negativ` talar emot, `blandad` både och, `neutral` varken eller (en kalenderändring). Sätt `tespunkt` när signalen rör en namngiven punkt i Tes-banken – punktens id, t.ex. `HOFI-2`.

   Lägg till `avser: <dagboksinläggets id>` när signalen gäller ett visst inlägg i dagboken – då visas den under inlägget. Gäller den flera inlägg: `avser` = det senaste och `avser_ocksa: ['<id>', …]` = de övriga.

   **Inga dubbletter:** en agent skriver högst en signal per bolag och anledning i samma körning – flera händelser av samma slag i samma bolag (t.ex. flera beslut i en serie) blir en signal. Översynen visar ändå bara en påminnelse per agent och bolag; de övriga räknas. Strängar inom enkla citattecken (en apostrof skrivs som två). Händelsens egen dag står i texten.
8. Egna ord, med källa. Analyshusens rapporter, expertsamtal och betalda tjänster får refereras, citeras kort och tas med som bild, alltid med källa (CLAUDE.md, regel 6). fondens innehav bevakas bara i den mån Louises arbetsgivare tillåter det på privata system.

## Efter

9. Skriv körningens status i `bevakning/status/<körningens namn i gemener, å och ä som a, ö som o>.yaml` – t.ex. `kvallsbevakningen.yaml` – och skriv över filen om den finns:

   ```yaml
   korning: Kvällsbevakningen
   senast: 2026-10-27T18:31:05+01:00     # när körningen avslutades, svensk tid med tidszon
   agenter:                              # antal nya signaler per agent som kördes, också noll
     insynshandel: 1
     agare: 0
   luckor: 'FCA:s blankningsregister gick inte att nå.'   # bara när något inte gick att kontrollera
   ```

10. Kör `python3 scripts/kontroll.py` (installera PyYAML med `pip install pyyaml --break-system-packages` om modulen saknas) och rätta tills den går igenom.
11. En commit för hela körningen – alltid, också utan nya signaler, så att sajten visar att körningen gått: "Agenter <körning> ÅÅÅÅ-MM-DD", med en rad per signal i brödtexten. `git pull --rebase` och `git push` till `main`. Aldrig force-push, aldrig omskriven historik.
12. **Notis vid nivån agera.** När pushen gått igenom: har körningen lagt nya signaler med `niva: agera` från agenter som inte har `notis: false` i `bevakning/flode.yaml` – skicka **ett** mail med Gmail-kopplingen (send_message) till adressen `epost` i `sajt.yaml` (tom: skicka inget mail och säg det i sammanfattningen). Ämne: `Agera: <bolagets namn> – <rubriken>` (flera signaler: `Agera: <antal> signaler – <bolagen>`). Text, vanlig text: en rad per signal – bolaget, rubriken, en mening ur texten och länken `<adress>/bevakning/#<signalens id>` – och sist `Följ upp: <adress>/folj-upp/`. Inga egna bedömningar, inga råd, inga fondvikter. Inga signaler på nivån agera: inget mail. Misslyckas sändningen: säg det i sammanfattningen – försök inte igen och skapa inget utkast (statusfilen är redan pushad). Bara det här mailet; inga andra mail och inga andra kopplingar.
13. Avsluta med en rad per agent – antal nya signaler och för vilka bolag – och kända luckor (källor som inte gick att nå, bolag som inte gick att kontrollera).

## Får aldrig

- Skriva i dagboken, Tes-banken, Beslutsloggen, portföljfilerna, prompterna, agenternas filer eller briefer – utom Redaktören, som skriver i Formen (`prompter/formen.md`, dess historik och `formen/logg.yaml`) och sina förslag i `tesbank/oversikt.md`, och ingen annan prompt. En körning skriver bara i `bevakning/signaler/`, sin statusfil i `bevakning/status/` och det agentens fil uttryckligen tillåter (t.ex. rapportkalendern, eller `bevakning/data/estimatrevisioner.yaml` för agenten Estimatrevisioner).
- Ändra eller ta bort en signal som redan finns – en rättelse blir en ny signal.
- Ge råd om att köpa eller sälja, eller föreslå en målkurs. En signal beskriver vad som hänt och vad det kan betyda; beslutet är Louises.
- Skicka mail – utom notismailet i punkt 12, som körningen (inte agenten) skickar – använda andra kopplingar än GitHub-åtkomsten, webbsökningen och Gmail för notismailet, eller ställa frågor. Vid oklarhet: ingen signal, och luckan nämns i sammanfattningen.
