# Texterna

Mail till kollegorna och blogginlägg som Claude skrivit utkast till när jag bett om det i chatten – ”skriv ett mail till kollegorna om …”, ”skriv ett blogginlägg om …” (`prompter/text.md`). En fil per text: `texter/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<slag>-<kortnamn>.md` (slag `mail` eller `blogg`, kortnamnet med små bokstäver och bindestreck; en andra text samma dag med samma namn: `-2` sist). Sidorna är `/texter/` och `/texter/<id>/` under Logg → Texter; texten står också på temats sida (`/sparat/tema/<slug>/`), under *Använt i* på korten på Sparat och i sökningen.

**Claudes ord, aldrig mina.** Utkastet är Claudes och ändras inte i efterhand – en ny version blir en ny fil. Mina ord står i dagboken: när jag skickat eller publicerat texten trycker jag **Skickat** eller **Publicerat** på textens sida, och har jag ändrat något klistrar jag in den slutliga versionen (`typ: text`, `besked: skickad` eller `publicerad`, `slutlig: true` – texten är det som gick ut). **Skickas inte** stryker utkastet (`besked: struken`, med mitt skäl som text om jag skrivit ett) och **Ångra** tar tillbaka beskedet (`besked: utkast`). Det senaste beskedet per text gäller; utkasten är kön Texter på Att göra.

**Vem som läser.** Ett blogginlägg är anonymt – inget namn, ingen arbetsgivare, inga detaljer som pekar ut mig – och handlar om marknaden och processen – aldrig om fondernas innehav, vikter eller affärer. Fondens innehav och affärer står bara i mail till kollegorna, och bara det jag loggat i Beslutsloggen (CLAUDE.md, regel 9). Mina affärer privat står i ett mail till kollegorna bara när jag bett om det.

## Fälten

| Fält | Vad |
| --- | --- |
| `titel` | Textens rubrik – för ett blogginlägg rubriken, för ett mail vad det handlar om |
| `datum` | Dagen utkastet skrevs (ÅÅÅÅ-MM-DD) |
| `slag` | `mail` eller `blogg` |
| `till` | Mottagarna med mina ord, t.ex. ”kollegorna” eller ”förvaltarteamet” (för ett mail) |
| `amne` | Ämnesraden (för ett mail) |
| `ingress` | En mening om vad texten säger – visas i listan |
| `portfoljer` | Fonderna texten tar upp: `fond1`, `fond2`, `fond3` (ett blogginlägg: inga) |
| `tema` | Temat på Sparat texten bygger på, med samma namn – texten står då på temats sida |
| `bolag` | Bolagens id (som i portföljfilerna och teserna) |
| `underlag` | Det sparade och tankarna texten använt: postens id på Sparat (`sp-…`) eller `tanke-<inläggets id>` – kortet på Sparat visar texten under *Använt i* |
| `beslut` | Besluten i Beslutsloggen texten tar upp (postens `id`) |
| `dagbok` | Inläggen i dagboken texten bygger på (inläggets id) |
| `prompt` | Promptens version, t.ex. ”text 1.0” |

## Texten

Utkastet i Markdown, i den form mottagaren läser det: ett mail med hälsning, korta stycken och en underskrift som jag fyller i själv; ett blogginlägg med rubriker (`##`) och stycken. Inga `<style>`, skript eller `<div>`; siffror med källa i texten, inte fotnoter. Ett mail med affärer har avsnittet om affärerna och varför – mina motiveringar ordagrant i citat.

`scripts/kontroll.py` kontrollerar fälten, att underlaget, besluten och inläggen finns, och att ett blogginlägg inte tar upp fonden.

<!-- Flyttat ur CLAUDE.md – början -->

## När Louise skriver i chatten

### "skriv ett mail till kollegorna om …", "skriv ett blogginlägg om …" (eller "betmail om veckans affärer")

Läs `prompter/text.md` och följ den: bygg sajten och läs temats tråd i `dist/sparat.json` (`teman`, `alla`, `tankar`, `texter`), besluten och motiveringarna i Beslutsloggen och dagboken och brieferna för perioden; skriv utkastet och spara det som `texter/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<mail|blogg>-<kortnamn>.md` med fälten i `texter/_om-texter.md` – `underlag` (det sparade och tankarna som använts, `sp-…` och `tanke-<inläggets id>`; kortet på Sparat visar då texten under Använt i), `beslut` och `dagbok`. Ett mail får ta upp fondens affärer som står i Beslutsloggen; ett blogginlägg är anonymt och tar inte upp fondernas innehav, utan vikter och belopp (kontrollen stoppar fonden). Kontrollen, commit "Text ÅÅÅÅ-MM-DD: <titel>" och push; visa utkastet i chatten med länken `/texter/<id>/`. Ett utkast ändras aldrig – en ny version blir en ny fil (`-2`). Skickat, Publicerat och Skickas inte är Louises besked i dagboken (`typ: text`, knapparna på textens sida) – skriv dem aldrig. "uppdatera textprompten: …" ändras som de andra prompterna (1.0 → 1.1).

## Var det ligger och hur det hänger ihop

### `texter/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<mail|blogg>-<kortnamn>.md`, `src/lib/texter.ts`, `/texter/`, `/texter/<id>/`

Texterna: Claudes utkast till mail till kollegorna och blogginlägg (`prompter/text.md`) – `titel`, `datum`, `slag`, `till`, `amne`, `ingress`, `portfoljer`, `tema`, `bolag`, `underlag`, `beslut`, `dagbok`, `prompt`; fälten i `texter/_om-texter.md`. Claudes ord, låsta när de sparats – en ny version blir en ny fil (`-2`). Louises besked står i dagboken (`typ: text`: Skickat, Publicerat – med den slutliga versionen, hans ord –, Skickas inte eller Ångra; det senaste gäller). Sidorna (Logg → Texter) visar utkastet med knapparna Kopiera texten (rubriker och fetstil följer med), Skickat/Publicerat och Skickas inte, den slutliga versionen och underlaget; utkasten är kön Texter (`src/lib/koer.ts`, `vantar: false`, kvittensen `text:<id>`). Ett blogginlägg är anonymt och utan fondernas innehav – kontrollen (`kontrollera_texter`) stoppar fonden och Louises namn i det. Texterna står på temats sida, under Använt i på Sparat och i korpusen (Claudes ord, eller Louises när den slutliga versionen finns).

<!-- Flyttat ur CLAUDE.md – slut -->
