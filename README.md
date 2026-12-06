# Daphne

Ett privat arkiv och en arbetsyta för noterade aktier: morgonbriefer och månadsbrev, dagboken, Beslutsloggen med facit, Tes-banken, analyslistan med förstudier och djupdykningar, rapporterna och mötena – och ett nätverk av agenter som följer portföljerna. Allt är vanliga filer i det här repot. Claude skriver dem på din begäran (eller på schema), GitHub sparar dem och Cloudflare bygger sajten och låser den bakom en inloggning.

Repot började som en **tom mall**: allt innehåll är borttaget, och du bygger vidare genom att be Claude i chatten.

## Kom igång

Hela vägen, steg för steg, står i **[handbok/01-kom-igang.md](handbok/01-kom-igang.md)** – och på sajten under *Kom igång* när den är uppe. I korthet:

1. Konton: Claude (Pro eller Max), GitHub och Cloudflare.
2. Koppla repot till Claude på claude.ai/code.
3. Be Claude fylla i `sajt.yaml` och portföljerna i `portfolj/`.
4. Lägg in Cloudflares API-nyckel och konto-id som secrets i GitHub och kör arbetsflödet **Cloudflare-uppsättning** (Actions) – det skapar databaserna.
5. Koppla repot i Cloudflare (Workers & Pages → Import a repository), lås sajten med Access och lägg in `GITHUB_TOKEN`.
6. Starta agenterna: *"starta körningen Morgonbriefen"*.

## Var saker ligger

| | |
| --- | --- |
| `CLAUDE.md` | Claudes instruktioner: reglerna, rutinerna och var allt ligger. Börja här om du undrar hur något fungerar. |
| `sajt.yaml` | Sajtens namn, ägare, adress och e-post. |
| `portfolj/` | Portföljerna – en fil per portfölj. |
| `prompter/` | Prompterna för briefer, brev och analyser. |
| `bevakning/` | Agenterna, körningarnas schema (`korningar.yaml`), signalflödet och signalerna. |
| `handbok/` | Handboken – samma text som på sajten under Handbok. |
| `src/`, `worker/` | Sajten (Astro) och Workern som tar emot det du sparar på sajten. |
| `scripts/` | Datajobben och kontrollen som körs före varje commit. |
| `.github/workflows/` | Datajobben på schema (kurser, källor, rapporter) och Cloudflare-uppsättningen. |
| `wrangler.jsonc` | Cloudflare-inställningarna: databaserna, inloggningen och adressen. |

## Bygga lokalt (behövs inte)

```sh
npm ci
npm run build      # bygger sajten till dist/
python3 scripts/kontroll.py
```
