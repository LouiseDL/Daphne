# Rapportdokumenten – bolagens egna rapporter och presentationer som text

Arbetsflödet **Rapporter** (`.github/workflows/rapporter.yml`, `scripts/rapporter_hamta.py`) hämtar innehavens kvartalsrapporter och presentationer samma dag de publiceras – och sedan 7 november 2026 bevakningslistans (se *Bevakningslistan* nedan) – – nordiska ur pressmeddelandet på MFN eller Cision, amerikanska ur SEC (8-K eller 10-Q, EX-99.1), utländska med 6-K ur SEC, och övriga ur bolagets IR-sida (`bevakning/kallor/rapporter.yaml`) – och gör dem till text att läsa och markera på sajten. **Presentationen hämtas för alla innehav**: ur pressmeddelandet (bifogad eller som eget pressmeddelande), ur IR-sidan (också kvartalets egen sida och rapportarkiv hos Modular Finance), ur en direkt adress i `rapporter.yaml` eller ur SEC:s bildspel (en bild per sida). Bolag utan presentation har `presentation: false`. Vilka rapporter: raderna i rapportkalendern (`bevakning/rapporter.yaml`).

**När:** Rapportvakten i Workern (`worker/rapportvakt.js`, `rapportvakt`, den schemalagda delen varje minut) startar arbetsflödet (`repository_dispatch`, typen `rapporter`, med bolagen, dagen och `dagar: 1`) för de bolag vars rapport – eller presentation, när en sådan väntas – borde ha kommit men saknas i repot: 2, 6, 12, 20, 30, 45 och 60 minuter efter klockslaget i kalendern och sedan glesare i tio timmar; utan klockslag 07.02–09.32 tätt, mitt på dagen och på kvällen (de amerikanska bolagen, i USA noterade också 21.05–23.40, se *Bevakningslistan*); när bara presentationen saknas varje timme 08–20; ett obekräftat datum tre gånger. Förteckningen den läser, `/rapportdokument/vantade.json`, byggs med sajten (`src/pages/rapportdokument/vantade.json.ts`: rapporterna från i går till en vecka framåt för innehaven som inte är sålda, med rapportens id, vad som hämtats och om en presentation väntas; bolag med `hoppa` och rader som inte är rapporter står inte med) – och innan vakten startar något frågar den GitHub vad som redan finns. Därtill de schemalagda körningarna vardagar 07.40, 09.40, 13.40 och 23.40 (tio dagar bakåt) och lördagar (30 dagar). Sidan är `/rapportlasning/<rapportens id>/`, tillsammans med Claudes läsning och mina PDF-markeringar (`rapportlasning/`).

## Filen

En fil per dokument: `rapportdokument/ÅÅÅÅ/<rapportens id>-rapport.md` och `-presentation.md`. Rapportens id är `<publiceringsdag>-<bolag>-<period>` (`2026-11-03-verisure-q3-2026`), samma som i `rapportlasning/` när en läsning finns.

```yaml
---
rapport: 2026-11-03-verisure-q3-2026
bolag: verisure
period: Q3 2026                 # som i rapportkalendern
slag: rapport                   # rapport eller presentation
titel: '…'                      # pressmeddelandets eller länkens rubrik
url: https://…                  # originalet (PDF eller SEC:s HTML)
kalla: MFN                      # MFN, Cision, SEC eller IR
kalla_sida: https://…           # sidan länken hittades på
publicerad: 2026-11-03          # rapportdagen i kalendern
hamtad: '2026-11-03T07:41:02+01:00'
format: pdf                     # pdf eller html (SEC:s pressmeddelanden och bildspel)
sidor: 37
storlek_mb: 14.7
bilder: 26                      # bara presentationen: antal sidor som bilder
---
```

Texten: rapporten som Markdown (rubriker, stycken, tabeller; *Sida N* där en ny sida i originalet börjar), presentationen som `### Bild N – <rubrik>`, bilden `![Bild N](/filer/rapportdokument/<id>-presentation/sNN.jpg)` och sidans text under.

## Regler

- **Bolagens eget material.** Hämtningen tar bolagens egna rapporter och presentationer, som text och bilder, för läsning och markeringar (`CLAUDE.md`, regel 6). Analyshusens rapporter ligger i Drive – de får användas på sajten med källa, men hämtas inte hit.
- **Bilderna ligger i grenen `filer`**, inte i main, så att repot inte växer av dem; Workern serverar dem på `/filer/…` för den som är inloggad (`worker/index.js`). Kontrollen stoppar en bildlänk som inte pekar dit.
- **Hämtas en gång.** Ett dokument som finns hämtas inte igen – markeringarna i texten ska hitta tillbaka. Ska ett dokument hämtas om (fel fil, trasig konvertering): ta bort filen i samma commit som en ny hämtning, och säg det i commit-meddelandet.
- Hittar arbetsflödet inte en rapport eller presentation står det i notiserna (`Rapporter` under Actions, eller `gh api …/check-runs/<id>/annotations`; hela listan i jobbets logg); en IR-sida eller direkt adress läggs till i `bevakning/kallor/rapporter.yaml`.
- **En presentation är ett bildspel.** En PDF med stående sidor (ett pressmeddelande eller en rapport) avvisas som presentation, och nästa kandidat prövas.

<!-- Flyttat ur CLAUDE.md – början -->

## När Louise skriver i chatten

### "kör rapporthämtningen" (ev. "för <bolag>", "från ÅÅÅÅ-MM-DD", "provkör", "sond <adress>")

Starta arbetsflödet Rapporter i GitHub (`gh workflow run rapporter.yml`, med `-f bolag=<id,id>`, `-f bevakning=nej`, `-f fran=ÅÅÅÅ-MM-DD`, `-f dagar=<n>`, `-f max=<n>`, `-F provkorning=true` eller `-f sond=<adress>`), vänta och visa notiserna "Rapporter". Arbetsflödet (`scripts/rapporter_hamta.py`) hämtar innehavens egna kvartalsrapporter, trading updates (brittiska bolags kvartalsuppdateringar, AGM- och pre-close-uppdateringar, europeiska bolags kvartalsförsäljning – egna rader i rapportkalendern, förda in av agenten Rapportkalendern) och presentationer enligt rapportkalendern – nordiska ur MFN/Cision, amerikanska och 6-K-bolag ur SEC, övriga ur IR-sidan i `bevakning/kallor/rapporter.yaml` – och gör dem till text i `rapportdokument/` (presentationernas sidor som bilder i grenen `filer`). Presentationen hämtas för alla innehav utom de med `presentation: false`. Körs också av sig självt vardagar 07.40, 09.40, 13.40 och 23.40 och lördagar (30 dagar bakåt) – och av Rapportvakten i Workern (`rapportvakt`), som startar det (`repository_dispatch`, typen `rapporter`) för de bolag vars rapport eller presentation borde ha kommit men saknas, minuterna efter klockslaget i rapportkalendern (förteckningen `/rapportdokument/vantade.json`; tiderna i `rapportdokument/_om-rapportdokument.md`). Ändra aldrig arbetsflödets filer för hand. "lägg till IR-sidan för <bolag>: <adress>": raden under `bolag` i `bevakning/kallor/rapporter.yaml` (`ir: [adress]`, {q} och {ar} för kvartal och år; `presentation: '<adress>'` när filerna följer ett mönster – platshållarna står överst i filen), kontrollen, commit "Rapporter: IR-sida <bolag>" och push.

## Var det ligger och hur det hänger ihop

### `rapportdokument/ÅÅÅÅ/<rapportens id>-rapport.md`, `-presentation.md`; `scripts/rapporter_hamta.py`, `.github/workflows/rapporter.yml`, `bevakning/kallor/rapporter.yaml`; grenen `filer`

Rapporthämtningen: innehavens egna kvartalsrapporter och presentationer som text – rapporten som Markdown med tabeller, presentationen en bild per sida med sidans text – med `rapport` (sidans id), `bolag`, `period`, `slag`, `url`, `kalla` och `publicerad`; fälten i `rapportdokument/_om-rapportdokument.md`. Hämtas en gång och skrivs inte om (markeringarna i texten ska hitta tillbaka). Presentationernas bilder ligger i grenen `filer` (inte i main) och serveras av Workern på `/filer/…`. Sidan `/rapportlasning/<id>/` visar dokumenten med Claudes läsning och PDF-markeringarna (`src/lib/rapportlasning.ts`): ett dokument i PDF som originalet – sidorna som i PDF:en med texten att markera ovanpå (PDF.js, `src/lib/originalet.ts`; PDF:en genom Workern, `/api/originalet`; PDF.js datafiler kopieras till `dist/pdfjs/` vid bygget, `astro.config.mjs`) – eller som texten med knappen Visa som text (valet sparas i webbläsaren; går originalet inte att hämta visas texten). Markeringar i båda vyerna sparas i dagboken som alla andra. `bevakning/kallor/rapporter.yaml`: IR-sidorna per bolag (`ir`), `sec: true` för 6-K-bolag, `hoppa`, och `lasning_fran` – från den dagen får hämtade kvartalsrapporter för bolag med tes Claudes läsning samma kväll (`prompter/rapportlasning.md`).

<!-- Flyttat ur CLAUDE.md – slut -->

## Bevakningslistan

Bolagen på bevakningslistan (`scripts/bevakningslista.py`, inte borttagna och inte innehav) hämtas i samma körningar, efter innehaven – så att gränsen `MAX` (förvalt 60 dokument per körning) aldrig tränger undan ett innehav. Rapportdagarna tas ur Börsdatas kalender som kursjobbet sparar (`bevakning/data/bevakningsrapporter.yaml`), perioden som Börsdata skriver den (`Q3 2026`), och id:t blir som för innehaven (`2026-11-05-skanska-q3-2026`). Börsen räknas ur tickerns ändelse (`.ST`, `.HE`, `.CO`, `.OL` = Norden; ingen ändelse = USA): nordiska ur MFN/Cision, amerikanska och 6-K-bolag ur SEC, övriga bara när bolaget har `ir:`, `rapport:`/`presentation:` eller `sec: true` i `bevakning/kallor/rapporter.yaml` – de utan källa står i en samlad notis ("Bevakningslistan: ingen källa för …"), och det som inte hittades i en notis till ("Bevakningslistan, hittades inte …"). Rapportvakten bevakar innehaven och – sedan 16 november 2026 – bevakningslistans amerikanska bolag (ticker utan ändelse) på kvällen efter den amerikanska stängningen: 21.05, 21.20, 22.05, 22.10, 22.20, 22.35, 22.50, 23.05, 23.20 och 23.40 på rapportdagen, bara rapporten (`bevakning: true`, `presentation: false` i `/rapportdokument/vantade.json`). Samma kvällstider gäller också innehaven i USA utan klockslag i kalendern (`usa: true`), utöver de vanliga. Bevakningslistans övriga rapporter och presentationer tas i de schemalagda körningarna (07.40, 09.40, 13.40, 23.40 och lördagarnas 30 dagar) – GitHub startar dem ofta flera timmar sent. Ingen läsning av Claude (bolagen har ingen tes). `-f bevakning=nej` hämtar bara innehaven.

## Uppladdade rapporter

**En presentation som saknas**: när rapporten är hämtad men presentationen inte – bolagets sida byggs med JavaScript eller stänger ute GitHub (Swedbank, Ambea, Norion, NOBA, Asmodee, Balder, Thermo Fisher, Stantec) – har innehavens rader i tabellen Rapporter uppladdningsikonen för presentationen (duken med pilen), samma väg som nedan. Hämtningen känner sedan samma dag också igen brutna räkenskapsår i filnamnet (`Q2FY2627`, `Q4_202526`: året före eller efter intill periodens år) och PDF-länkar som bara är märkta *(pdf)* i länktexten.

Bolag vars webbplats stänger ute GitHub (`hoppa: true` i `bevakning/kallor/rapporter.yaml` – i dag B3, WSP, Lonza och Moncler) hämtas inte. Deras rader i tabellen Rapporter är märkta *ej hämtad* och har i stället två uppladdningsikoner (PDF-dokumentet och duken, med en pil uppåt): jag laddar ned rapporten och presentationen hos bolaget och laddar upp PDF:erna där. Workern (`POST /api/rapportdokument`, bara Louise) sparar filen i grenen `filer` som `uppladdat/ÅÅÅÅ/<rapportens id>-<rapport|presentation>.pdf` – den skrivs aldrig över – och startar arbetsflödet Rapporter för bolaget och dagen. Skriptet tar de uppladdade originalen före alla andra källor (`kalla: Uppladdad`, `url` till `/filer/uppladdat/…`), också för bolag med `hoppa`, och gör dem till text och bilder som vilken hämtad rapport som helst; en uppladdad presentation behöver inte ha liggande sidor. Rapportsidan visar originalet ur grenen `filer` (`/api/originalet` hämtar sajtens egna `/filer/uppladdat/…` därifrån, inte över nätet). Raden blir en vanlig rapport med ikonerna när sajten byggts om.
