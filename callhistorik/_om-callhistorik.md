# Callhistoriken – vad ledningen sagt, call för call

En fil per bolag, `callhistorik/<bolag>.md`: Claudes minne av bolagets rapportcall, så att varje nytt call kan ställas mot de tidigare utan att åtta transkript läses om. Louise bad om det 4 december 2026 (förändringar mot föregående call och en forensisk läsning av callen). Rapportläsningen (`prompter/rapportlasning.md`, avsnitten *Mot tidigare call* och *Frågestunden under lupp*) läser filen före läsningen och lägger till det nya callet efter den.

## Vilka bolag

**Alla innehav** i PA och fonden (inte sålda), med eller utan egen analys – historiken byggs första gången bolaget rapporterar, bolagen där han har en godkänd analys, en one-pager eller en tes först. Bevakningslistan bara när han ber om det ("bygg callhistoriken för <bolag>").

## Filen

```yaml
---
bolag: veeva
namn: Exempelbolaget Systems
uppdaterad: 2026-12-04
call: 9                      # antal call i filen
---
```

Sedan en del per call, **nyaste först**, med rubriken `## <period> – <dag>` (`## Q3 2026 – 2026-12-03`) och under den:

- **Källa:** länken till callet hos Quartr, och till det sparade transkriptet (`/rapportlasning/<id>/#callet`) när det finns.
- **Måtten:** raden som `scripts/callmatt.py` skriver ut – `svarslangd`, `forbehall`, `konkret`, `svar`, `fragestallare` – ordagrant, eller skriptets skäl när de inte gick att räkna. Aldrig uppskattade.
- **Prognoser och löften** – varje utsaga om framtiden som går att pröva: vad som sades, av vem, kort citat på originalspråket, länken till stället, och när det går att se om det höll. När utfallet är känt läggs en rad till under utsagan: `Utfall <dag>: höll / höll inte / delvis – <siffran och källan>`. Utsagan själv ändras aldrig.
- **Återkommande ämnen** – de fem till åtta ämnen ledningen och analytikerna återkommer till (tillväxten nästa år, en konkurrent, en marginal), med ledningens formulering i ett kort citat. Det är formuleringarna som jämförs mellan callen.
- **Nyckeltal ledningen lämnade** – tal som inte står i rapporten (antal kunder, takt i en produkt), så att det syns när ett tal slutar lämnas eller byter definition.
- **Vad analytikerna tryckte på** – ämnena med flest frågor, och vilka hus.

Andra händelser än rapportcall – kapitalmarknadsdagar, konferenser, förvärvscall – läggs till på samma sätt med händelsens namn i rubriken, utan mått. Högst cirka 350 ord per call. Claudes ord; ledningens ord bara som korta citat med länk.

## Regler

- **Belagt, inte tolkat.** I filen står vad som sades, med citat och länk. Tolkningen – vad en ändrad formulering betyder – hör hemma i läsningen, och där märkt som tolkning.
- **Bara tillägg.** Ett nytt call läggs överst och utfall läggs till under gamla utsagor; inget stryks och inget skrivs om.
- **Historiken byggs en gång:** de åtta senaste callen före det första som läses, ur Quartr (`list_events` → `read_transcript`, hela och `section: "qna"`, sparade i `/tmp`; måtten med `scripts/callmatt.py --json`). Äldre transkript sparas inte i repot – bara det här minnet. Högst tre bolag per körning, så att läsningarna inte blir sena; bolag utan historik får läsningen utan avsnittet *Mot tidigare call* tills den är byggd, och läsningens sista rad säger det. Ett bolag utan call hos Quartr (eller med färre än två) får ingen historik – det står i filen i stället för att gissas.
- **Måtten är flaggor, inte signaler.** Ledningar låter nästan alltid positiva; ett enskilt tal säger lite. Läsningen jämför bara med bolagets eget snitt och säger aldrig mer än att något avviker.

## När Louise skriver i chatten

### "bygg callhistoriken för <bolag>"

Bygg filen enligt *Historiken byggs en gång* ovan – också i förväg, innan bolaget rapporterat, och för ett bolag på bevakningslistan. Kontrollen, commit "Callhistorik: <bolag> (N call)", push.
