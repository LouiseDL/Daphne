# One-pagern – versionerna

One-pagern är caset för ett bolag på en A4-sida. Sedan 1 december 2026 är den **text med versioner**: sajten gör PDF:en själv när den byggs, och varje version står kvar. Hur sidorna och redigeraren är byggda står i `docs/sajten.md`, avsnittet *One-pagern*.

## Var en version står

- **Claudes versioner** – när Louise ber om en one-pager i chatten ("skriv en one-pager på Verisure") – är filer här: `onepager/<bolagets id>/ÅÅÅÅ-MM-DD-HHMM.md` (svensk tid; de första tre heter bara `ÅÅÅÅ-MM-DD.md`).
- **Louises versioner** – när han skriver om one-pagern på `/onepager/<bolag>/` – är anteckningar i dagboken i fliken `flik-onepager` (`dagbok/ÅÅÅÅ/…-anteckning-<bolag>.md`). Texten börjar med blocket `::: onepager … :::` med samma uppgifter som YAML-huvudet nedan, ett värde per rad.

Sajten lägger ihop dem i tidsordning. Den första är v1.0; `slag: revidering` höjer andra siffran (1.1) och `slag: version` den första (2.0). **En version är låst när den sparats** – en ändring är en ny fil, aldrig en ändrad. Louises versioner är hans ord och ändras aldrig (regel 1).

## Filen

```
---
bolag: verisure
av: claude
slag: version            # version = tesen, slutsatsen eller det som följs upp har ändrats · revidering = siffror och formuleringar
andring: Vad som ändrades och varför – en rad, den står i tidslinjen.
typ: kop                 # kop eller salj
namn: Verisure
underrad: VSURE · Nasdaq Stockholm · Louise 
valuta: EUR
kurs: 10.915             # stängningskursen och dagen när versionen skrevs – det en äldre version visas med
kursdag: '2026-11-27'
varden: {bjorn: 7.18, golv: 8.63, bas: 14.22, tjur: 21.63}
riktkurs: bas            # namnet på det värde som är riktkursen
overtygelse: 3           # 1–5, bara när Louise sagt den
kopintervall: [290, 340] # frivilligt
horisont: 5              # år till värdena som {…|per år} räknas mot
kurvor: {krav: [[7, 18.07], [8, 14.22]]}   # frivilligt: läge → värde, för {kurva:krav}
nyckelrad: Kurs {kurs} EUR ({kursdag|kort}) · Värde i basfallet {bas} EUR ({bas|uppsida})
kalla: Källa: Louise s investeringscase för Verisure (Q3 2026) och Verisures rapporter
---
**Caset i en mening:** …

## Bolaget

Ett stycke per rad. **Fet** och *kursiv* går; inga tabeller, bilder eller listor.
```

Första stycket är caset i en mening, sedan avsnitten under `## Rubrik`. Sidfoten skriver sajten: källraden, vilken kurs uppsidorna är räknade mot, "Sammanfattad av Claude" på Claudes versioner och "Ingen investeringsrekommendation".

## Talen som räknas om

Allt som beror på kursen skrivs som ett namn inom klamrar, aldrig som ett färdigt tal – sajten räknar om det mot senaste stängningen vid varje bygge (innehav ur `kurser/`, övriga ur `bevakning/data/bevakningslista.yaml`):

| Skriv | Blir |
| --- | --- |
| `{kurs}`, `{kursdag}`, `{kursdag\|kort}` | 10,92 · 27 november 2026 · 27 nov |
| `{bas}` | värdet med namnet bas: 14,2 |
| `{bas\|uppsida}` | värdet mot kursen: +30 % |
| `{bas5\|per år}` | årlig avkastning från kursen till värdet på horisonten: 2,3 % |
| `{koptak\|fall}` | hur många procent kursen måste falla till värdet: 30 |
| `{kurva:krav}` | läget på kurvan där värdet möter kursen: 9,2 |
| `{köpläge}` | "Kursen ligger 4 % över köpintervallets tak" |

Tal som inte beror på kursen (marginaler, antaganden, känsligheter räknade på analysens kurs) skrivs som vanliga tal.

## När Claude skriver en version

**Publicera aldrig utan Louises godkännande**. Skriv versionen, bygg den lokalt och skicka PDF:en ur bygget i chatten – tillsammans med vad som ändrats mot den som gäller. Committa och pusha först när han sagt ja i chatten; vill han ha ändringar görs de i samma fil innan något pushas. Det gäller varje version Claude skriver, också en revidering med bara nya siffror, och också i en schemalagd körning: utan ett ja stannar filen opublicerad.

1. Läs den senaste versionen (filen här eller Louises i dagboken – den senaste gäller, vems den än är) och skriv en **ny fil**; ändra aldrig en som finns.
2. Finns redan en one-pager: välj `slag` efter vad som ändrats och skriv `andring`. Är det Louises version som gäller: utgå från hans text och ändra bara det han bett om.
3. Bygg (`npm run build`) och se efter i `dist/onepager/<bolag>.pdf` att det är en sida och att brödtexten inte är under cirka 9,5 punkter (står på `/onepager/<bolag>/` i redigerarens mätare; korta annars texten). Ett namn som inte går att räkna står kvar med klamrarna i PDF:en – sök efter `{` i texten (`pdftotext`).
4. Skicka PDF:en (`dist/onepager/<bolag>.pdf`) i chatten och vänta på Louises godkännande. Först därefter: kontrollen, en commit och push.
5. Delningslänkarna står i `delat.yaml` och skapas bara när Louise ber om det.
