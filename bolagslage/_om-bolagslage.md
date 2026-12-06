# Läget i mitt huvud

En kort sammanfattning per bolag, `bolagslage/<bolag>.md`, som står överst på bolagssidan (`/bolag/<bolag>/#lage`): vad jag tror, senaste beslut och möte, öppna frågor, vad som skulle ändra bilden, nästa händelse och en iakttagelse från Claude – högst 130 ord. Skrivs av körningen Bolagsläget varje kväll 22.13 (`prompter/bolagslaget.md`, del B) för bolagen i kön `dist/bolag/lage.json`: innehaven, och bolag jag själv skrivit, markerat eller mött något om minst två gånger, när läget saknas eller något nytt tillkommit sedan det skrevs (signaler och dagsbriefer ensamma först när fem samlats). Högst tolv bolag per körning. I chatten: "skriv läget för <bolag>".

Claudes sammanställning – mina ord står ordagrant inom `*”…”*`. Filen skrivs över varje gång; de tidigare versionerna finns i git. Bolagssidan visar hur många poster som tillkommit sedan läget skrevs.

## Fälten

| Fält | Vad |
| --- | --- |
| `bolag` | Bolagets id |
| `datum` | Dagen läget skrevs |
| `underlag_till` | Tidpunkten för den nyaste posten som räknades med (`senaste` i kön, ISO-tid) – det som skrivits senare räknas som nytt |
| `underlag` | Antalet poster om bolaget när läget skrevs |
| `version` | Promptens version |

Texten är en punktlista med raderna **Vad jag tror**, **Senaste beslut**, **Senaste möte**, **Öppna frågor**, **Det som skulle ändra bilden**, **Nästa händelse** och **Claudes iakttagelse** – en rad utan innehåll utelämnas.

<!-- Flyttat ur CLAUDE.md – början -->

## När Louise skriver i chatten

### "kör bolagsläget", "läs in mötet" (ev. med titel eller dag), "skriv läget för <bolag>", "skriv gillar för <bolag>"

Läs `prompter/bolagslaget.md` och följ den: A. mötena – nya bolagsmöten i Granola (om ett bolag på sajten eller märkta `#noterat`, aldrig `#privat` eller privata möten) blir filer i `moten/ÅÅÅÅ/` med mina anteckningar ordagrant, Granolas sammanfattning och Claudes läsning; "läs in mötet" läser in just det mötet, också när det inte paras av sig självt. B. läget – bolagen i kön `dist/bolag/lage.json` (`att_skriva`) får `bolagslage/<bolag>.md` skriven om; "skriv läget för <bolag>" skriver just det bolagets. C. Gillar · Gillar inte – bolagen i kön `dist/bolag/gillar.json` (`att_skriva`: minst tre röda och gröna markeringar utan block, eller markeringar som ändrats sedan blocket skrevs) får `gillar/<bolag>.md` skriven om, mina röda och gröna markeringar sorterade per tema; "skriv gillar för <bolag>" skriver just det bolagets. Del B och C körs också av sig själva varje kväll 22.13 (körningen Bolagsläget, som alltid skriver `bevakning/status/bolagslaget.yaml`); mötena (del A) läses bara in när jag ber om det, eftersom jag godkänner varje möte och vilket bolag det gäller först. Kontrollen, bygget, commit "Bolagsläget ÅÅÅÅ-MM-DD: N möten, M lägen, K gillarblock" och push. "uppdatera bolagslägesprompten: …" ändras som de andra prompterna (1.3 → 1.4).

## Var det ligger och hur det hänger ihop

### `bolagslage/<bolag>.md`

Läget i mitt huvud – Claudes sammanfattning överst på bolagssidan (`prompter/bolagslaget.md` del B, kön `dist/bolag/lage.json`): `bolag`, `datum`, `underlag_till` (den nyaste postens tid i kön), `underlag`, `version`, och en punktlista – vad jag tror (mina ord inom `*”…”*`), senaste beslut, senaste möte, öppna frågor, vad som skulle ändra bilden, nästa händelse, Claudes iakttagelse. Skrivs över av körningen; historiken finns i git. `bolagslage/_om-bolagslage.md`.

<!-- Flyttat ur CLAUDE.md – slut -->
