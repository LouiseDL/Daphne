# Rapportläsningen – rapporterna jag följer, med mina markeringar i PDF:en

Rapporter jag lagt i Drive-mappen **Investering/Rapporter** – bolagens kvartalsrapporter och årsredovisningar, presentationer, ibland en rapport från ett analyshus – läses in av `prompter/rapportlasning.md`: mina överstrykningar och kommentarer i PDF:en ordagrant, och Claudes läsning mot tesen. Sparringpartnern svarar på kommentarerna som på markeringarna på sajten. Rapporten själv stannar i Drive. Sidorna är `/rapportlasning/` och `/rapportlasning/<id>/`.

## Filen

En fil per rapport: `rapportlasning/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<bolag>-<kortnamn>.md` (dagen är rapportens). YAML-huvud och Claudes läsning i Markdown.

```yaml
---
titel: 'Verisure – delårsrapport Q3 2026'
datum: 2026-11-03                # rapportens dag
bolag: [verisure]                # bolagens id, som på sajten
slag: kvartalsrapport            # kvartalsrapport, arsredovisning, presentation, analys eller ovrigt
utgivare: 'Verisure plc'         # bolaget eller analyshuset
period: '2026-Q3'                # frivilligt
sidor: 37
drive:
  id: 18fyjJ8RJdeIpIOiH4wfXal1Bg4PZKeEt      # filens id i Drive – en rapport läses in en gång
  namn: 'q3-2026-report-verisure-plc_0.pdf'
  url: 'https://drive.google.com/file/d/…/view'
  storlek_mb: 14.7
  andrad: '2026-11-03T07:39:50Z'             # Drive-filens modifiedTime när markeringarna lästes (saknas: väntar)
importerad: '2026-11-03T09:40:00+01:00'      # när filen skapades
lasning: 2026-11-03                          # när Claudes läsning skrevs
ingress: '…'                                 # Claudes läsning i två–tre meningar
brief: '…'                                   # det morgonbriefen tar in: högst fyra meningar (prompt v1.4, 4 december 2026)
call: true                                   # läsningen har avsnittet Rapportcallet, ur transkriptet i transkript/
markeringar:                                 # skrivs av scripts/pdf_markeringar.py – aldrig för hand
  - id: pdf-905b5d1126           # står sig: ur PDF:ens eget id för överstrykningen
    andring: 376c14d79f18        # ny när färgen, kommentaren eller det markerade ändrats
    farg: rod                    # rod, gul eller gron (blått, lila och grått räknas som gul)
    sida: 3                      # sidan i PDF:en
    citat: 'We added 214,593 new subscribers …'   # det markerade, ur PDF:ens text
    kommentar: 'Ytterligare en försämring …'      # mina ord, ordagrant (saknas: bara en överstrykning)
    typ: notis                   # bara för en lös kommentar utan överstrykning
    skapad: '2026-11-03T08:24:42+01:00'
    andrad: '2026-11-03T08:25:04+01:00'
    bolag: [verisure]            # rapportens bolag, och ett annat när kommentaren tydligt gäller det
    borttagen: true              # bara när markeringen tagits bort i PDF:en – den står kvar för svarens skull
markeringar_lasta: '2026-11-03T09:02:24+01:00'
---
```

## Regler

- **Mina ord står ordagrant.** Kommentarerna kommer ur PDF:en genom skriptet och ändras aldrig för hand; en ändring i PDF:en blir en ny `andring`, och Sparringpartnern svarar då igen.
- **Låst när den sparats.** Claudes läsning och huvudet ändras inte i efterhand – bara listan `markeringar` (och `markeringar_lasta`, `drive.andrad`, `drive.storlek_mb`) skrivs om vid en ny inläsning. En markering tas aldrig ur listan. En ny version av rapporten blir en ny fil. Kontrollen stoppar annat (`scripts/kontroll.py`).
- **PDF:en stannar i Drive.** I repot står det jag markerat och Claudes läsning. Ur analyshusens rapporter får läsningen citera och ta med tabeller, med källa (CLAUDE.md, regel 6, sedan 6 november 2026).
- **Markeringarna på sajten.** Mina PDF-markeringar står på rapportens sida med Sparringpartnerns svar under, på `/markeringar/`, under *Mina frågor och teser* på bolagssidan och i sökningen – men går bara att ändra i PDF:en. Claudes läsning går att markera på sajten som vilken text som helst.

<!-- Flyttat ur CLAUDE.md – början -->

## När Louise skriver i chatten

### "läs rapporterna" (ev. "läs rapporten <namn>")

Läs `prompter/rapportlasning.md` och följ den – också för en hämtad rapport i `rapportdokument/` som saknar läsning ("läs rapporten Verisure"): PDF:erna i Drive-mappen Investering/Rapporter (id: `drive.rapporter` i `sajt.yaml`; på datorn `<Drive-mappen på datorn>\Rapporter`) – rapporter jag följer, där jag stryker under och kommenterar i PDF:en. A: mina markeringar förs in ordagrant med `python3 scripts/pdf_markeringar.py <pdf> --fil <rapportens fil> --andrad <modifiedTime>` (aldrig för hand); B: en ny rapport får `rapportlasning/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<bolag>-<kortnamn>.md` med Claudes läsning mot tesen. PDF:en hämtas från datorn när chatten är kopplad till den (alla storlekar), annars ur Drive (filer upp till några MB). Sedan svarar Sparringpartnern på kommentarerna, som på markeringarna på sajten. Körs också först i körningen Sparringpartnern varje kväll 21.43. Kontrollen, commit "Rapportläsning ÅÅÅÅ-MM-DD: N rapporter, M markeringar" (med svaren: "Sparring …") och push. PDF:en och rapportens text läggs aldrig i repot.

## Var det ligger och hur det hänger ihop

### `rapportlasning/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<bolag>-<kortnamn>.md`, `scripts/pdf_markeringar.py`

Rapportläsningen (`prompter/rapportlasning.md`): rapporterna jag följer i Drive-mappen Rapporter, en fil per rapport – `titel`, `datum`, `bolag`, `slag`, `utgivare`, `drive` (`id`, `url`, `andrad`), `ingress` och Claudes läsning i texten, och listan `markeringar`: mina överstrykningar och kommentarer i PDF:en (`id` pdf-…, `andring`, `farg`, `sida`, `citat`, `kommentar`, `bolag`, `borttagen`), inlästa ordagrant av skriptet. Fälten i `rapportlasning/_om-rapportlasning.md`. Läsningen och huvudet är låsta när de sparats; bara listan `markeringar` skrivs om, och en markering tas aldrig ur den (borttagen i PDF:en: `borttagen: true`). Sajten lägger PDF-markeringarna bland de andra markeringarna (`src/lib/markeringar.ts`, `src/lib/rapportlasning.ts`) – på rapportens sida med Sparringpartnerns svar under, på `/markeringar/`, under Mina frågor och teser och i korpusen – men de ändras bara i PDF:en. PDF:en och rapportens text stannar i Drive.

<!-- Flyttat ur CLAUDE.md – slut -->
