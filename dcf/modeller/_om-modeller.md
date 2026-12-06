# Mina Excelmodeller

Min Excelmodell för ett bolag – DCF-mallen fylld på Bloomberg-terminalen – laddar jag upp på sajten när jag vill att djupdykningen ska läsa den. Det är frivilligt: djupdykningen görs också utan modell, och en modell som ligger i bolagets mapp i Drive duger lika bra.

Uppladdningen finns på två ställen på sidan Analyslistan: på raden när jag just tagit bolaget till Djupanalys med ett klick (*Ladda upp Excelmodellen*, bredvid Ångra), och på Djupanalys-kortet (*Ladda upp*, eller *Ladda upp en ny*). Filen ska vara `.xlsm` eller `.xlsx`, högst 20 MB, och sparad på terminalen när fliken Läs mig visar *Klar att spara: Ja*.

Workern (`POST /api/modell`, bara sajtens ägare – `worker/modell.js`) sparar två nya filer och skriver aldrig över något:

| Var | Vad |
| --- | --- |
| grenen `filer`: `modeller/<bolag>/ÅÅÅÅ-MM-DD-HHMM.xlsm` | Excelfilen. Den ligger inte i main, så att repot inte växer av den. |
| main: `dcf/modeller/<bolag>/ÅÅÅÅ-MM-DD-HHMM.yaml` | Posten som sajten och djupdykningens kö läser. |

En ny uppladdning blir en ny fil och en ny post; den senaste per bolag gäller. Posterna ändras eller tas aldrig bort (kontrollen).

| Fält i posten | Innehåll |
| --- | --- |
| `bolag`, `namn` | Bolagets id på analyslistan (samma som mappen) och namn. |
| `uppladdad` | När filen sparades (ISO-tid med tidszon). |
| `fil`, `gren` | Excelfilens sökväg och grenen den ligger i (`filer`). |
| `filnamn` | Vad filen hette när jag laddade upp den. |
| `storlek` | Filens storlek i byte. |

## Var det syns och hur det hänger ihop

- **Analyslistan:** Djupanalys-kortet visar den senaste modellen med dag och filnamn (`src/lib/modeller.ts`). Tills sajten byggts om minns webbläsaren uppladdningen (`noterat-modell`), så att kortet visar den direkt.
- **Bolagssidan:** raden *Excelmodell* bland uppgifterna överst (`modell` i bolagsbilden, `src/lib/bolagsbild.ts`).
- **Djupdykningens kö:** `modell` i bolagets rad i `dist/djupdykning/ko.json` (`src/pages/djupdykning/ko.json.ts`) – filen, grenen, tiden och filnamnet, eller `null`.
- **Djupdykningen** (`prompter/djupdykning.md`, sedan v2.8) hämtar Excelfilen ur grenen `filer` (`git fetch --depth 1 --filter=blob:none origin filer` och `git show FETCH_HEAD:<fil> > modell.xlsm` – bara den filen, inte grenens bilder) – eller ur bolagets mapp i Drive – och gör den till `modell.json` i arbetsmappen med `python3 -I scripts/modell_las.py <filen> <ut.json>`. Skriptet läser bara de sparade värdena på fliken Till Claude och serierna den pekar ut; det kör aldrig makron. Det skriver ut varningar när filen inte är modellen, när data inte var laddad, när antagandena inte är markerade som genomgångna eller när modellen är äldre än 45 dagar. Excelfilen och `modell.json` läggs aldrig i main.
- **Graferna:** djupdykningen ritar egna grafer ur modellens serier med `graf.tidsserier` (`scripts/graf.py`), i sajtens form. Excelgraferna i modellen klipps aldrig in.

Modellen innehåller siffror ur Bloomberg. De används på sajten med källa, som annat tredjepartsmaterial (CLAUDE.md, regel 6), och lämnar inte sajten.

Testet `node scripts/test-modell.mjs` prövar uppladdningen utan nätet: uppgifterna i adressen, att Excelfilen går till grenen `filer` och posten till main, att en fil som finns aldrig skrivs över och att en trasig eller avbruten fil aldrig sparas.
