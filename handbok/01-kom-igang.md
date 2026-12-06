---
titel: 'Kom igång'
ordning: 1
---

Räkna med en eftermiddag första gången. Stegen ska göras i ordning. Den mesta tiden går åt till konton och klick i Cloudflare – resten gör Claude.

**Enklast:** när steg 3 är klart, skriv *"hjälp mig komma igång"* till Claude. Då går Claude igenom resten med dig, en sak i taget, och säger exakt vad du ska klicka på. Rutan **Kom igång** överst på startsidan bockar av stegen allteftersom de blir klara.

## Det här behöver du

| | Vad | Kostnad |
| --- | --- | --- |
| **Claude** | Ett eget konto på claude.ai med Pro eller Max – Claude Code på webben och schemalagda uppgifter kräver betalplan. Använd inte någon annans konto: då blandas projekt, minnen och GitHub-kopplingar ihop. | Pro eller Max |
| **GitHub** | Ett konto på github.com. Repot är privat. | Gratis |
| **Cloudflare** | Ett konto på dash.cloudflare.com. Sajten, databaserna och inloggningen ryms i gratisnivåerna till att börja med. | Gratis |
| Egen domän | Valfritt – t.ex. `noterat.dittnamn.se`. Går att köpa direkt i Cloudflare. | Några hundra kronor om året |
| Börsdata, Quartr, Granola … | Valfritt – kurser, rapportcall och mötesanteckningar. Sajten fungerar utan dem. | Varierar |

## 1. Skapa kontona

1. **Claude:** claude.ai → skapa konto med din egen e-post → uppgradera till Pro (eller Max).
2. **GitHub:** github.com → Sign up. Slå på tvåstegsverifiering direkt (Settings → Password and authentication).
3. **Cloudflare:** dash.cloudflare.com → Sign up. Välj gratisplanen när du får frågan.

## 2. Ta över repot

Mallen ligger redan i ditt repo `LouiseDL/Daphne` (inlagd 6 december 2026) – hoppa över resten av det här stycket. Den som gav dig mallen för över det till ditt GitHub-konto: *Settings → General → Danger Zone → Transfer ownership*, med ditt användarnamn. Du får ett mail och godkänner. Repot är sedan ditt – ingen annan kommer åt det.

Låt repot heta `Daphne` och vara **Private** – delningen med Erics sajt skickar till det namnet.

## 3. Koppla ihop GitHub och Claude

1. Gå till **claude.ai/code** (eller *Code* i Claude-appen) och logga in.
2. Du ombeds koppla GitHub. Installera **Claude GitHub App** och välj **Only select repositories** → ditt repo.
3. Du får skapa en miljö (*environment*). Standardvärdena räcker.
4. Testa: välj repot och skriv *"Läs CLAUDE.md och berätta kort vad sajten gör."*

Från och med nu arbetar du så: öppna claude.ai/code, välj repot och skriv vad du vill. Claude ändrar filerna och skickar dem till GitHub.

## 4. Gör sajten till din

Skriv i chatten, ungefär:

> Fyll i sajt.yaml: jag heter Louise, min e-post är … Sajten heter Daphne – byt om du vill. Döp fonderna till … , … och … och sätt rätt jämförelseindex. Här är innehaven i den första: … (klistra in eller ladda upp en bild eller Excelfil)

Claude fyller i `sajt.yaml` och fondfilerna i `portfolj/` – en fil per fond, från början `fond1.yaml`, `fond2.yaml` och `fond3.yaml`. Vill du ha andra färger, ett annat motto eller en annan meny – säg det, så ändras det.

## 5. Skapa databaserna i Cloudflare

Sajten använder tre små databaser i Cloudflare (vad de gör står i kapitlet *Cloudflare och databaserna*). Sajten går att publicera utan dem – då saknas bara sökningen på betydelse och bufferten – så steg 5 och 6 kan göras i vilken ordning som helst. Ett färdigt arbetsflöde i GitHub skapar dem åt dig. Det behöver två uppgifter från Cloudflare:

1. **API-nyckeln.** Cloudflare → ikonen uppe till höger → *My Profile → API Tokens → Create Token* → mallen **Edit Cloudflare Workers** → *Use template*. Lägg till två behörigheter under *Permissions*: **D1 – Edit** och **Vectorize – Edit**. *Continue → Create Token*. Kopiera nyckeln (den visas bara en gång).
2. **Kontots id.** Cloudflares startsida → *Account ID* (till höger, eller under ⋯ vid kontonamnet). Kopiera det.
3. **Lägg in dem i GitHub.** Ditt repo → *Settings → Secrets and variables → Actions → New repository secret*:
   - `CLOUDFLARE_API_TOKEN` – nyckeln
   - `CLOUDFLARE_ACCOUNT_ID` – kontots id

   Under fliken *Variables* (samma sida): `EDGAR_KONTAKT` med ditt namn och din e-post, t.ex. `Louise Exempel louise@exempel.se`. Den amerikanska börsmyndigheten SEC vill veta vem som hämtar rapporter.
4. **Kör arbetsflödet.** Repot → *Actions → Cloudflare-uppsättning → Run workflow*. Efter någon minut är databaserna skapade och deras id:n inskrivna i `wrangler.jsonc`.

## 6. Publicera sajten

1. **Adressen** blir från början `daphne.<ditt-konto>.workers.dev`. En egen domän kan du lägga till senare (steg 7).
2. **Koppla repot till Cloudflare.** Cloudflare → *Workers & Pages → Create → Import a repository* → GitHub → godkänn Cloudflares app för ditt repo → välj repot.
   - Projektnamn: **daphne** (samma som `name` i `wrangler.jsonc`)
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`

   *Save and Deploy.* Första bygget tar några minuter. Därefter byggs sajten om av sig själv varje gång något ändras i repot.
3. **Lås sajten – innan du lägger in något privat.** Cloudflare → *Zero Trust* (första gången: välj ett teamnamn och gratisplanen, upp till 50 användare). *Access → Applications → Add an application → Self-hosted*:
   - Adressen: sajtens adress (workers.dev-adressen eller din egen domän). För workers.dev-adressen finns också valet att slå på Access under Workerns *Settings → Domains & Routes*.
   - Policy: *Allow*, *Include → Emails* → din e-post (och andra som ska få läsa).
   - Inloggning: *One-time PIN* räcker – du får en kod på mail.

   Kopiera **Application Audience (AUD) Tag** från applikationens sida och teamets adress (`<teamnamn>.cloudflareaccess.com`).
4. **Berätta för sajten vem du är.** Skriv till Claude: *"Sätt SKRIVARE till min e-post, ACCESS_TEAM till … och ACCESS_AUD till … i wrangler.jsonc, och GITHUB_REPO till <ditt konto>/<repots namn>."*
5. **Nyckeln som låter sajten spara i repot.** När du skriver i dagboken på sajten sparar Cloudflare inlägget som en fil i GitHub. Det kräver en nyckel:
   - GitHub → din profilbild → *Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token*. *Repository access: Only select repositories* → ditt repo. *Permissions → Contents: Read and write*. Skapa och kopiera.
   - Cloudflare → *Workers & Pages → daphne → Settings → Variables and Secrets → Add* → typ **Secret**, namn `GITHUB_TOKEN`, värdet = nyckeln.
   - Valfritt, samma ställe: `ANTHROPIC_API_KEY` (från console.anthropic.com – faktureras separat) för knapparna *Granska med Claude* och *Fråga Claude* på sajten, och `EDGAR_KONTAKT` (typ Text) som ovan.

Öppna sajten. Du ska få en inloggningsruta från Cloudflare, sedan den tomma startsidan.

## 7. Egen domän (valfritt)

Cloudflare → *Domain Registration → Register Domains* → köp domänen. Skriv sedan till Claude: *"Använd noterat.mindoman.se: sätt routes i wrangler.jsonc och stäng workers.dev-adressen."* Lägg till den nya adressen i Access-applikationen (steg 6.3) och i `sajt.yaml`.

## 8. Välj agenter och starta körningarna

Agenterna står som pausade från början, så att du själv väljer vilka som ska gå. Katalogen med förslag står i kapitlet *Agentnätverket* ([Välj dina agenter](/handbok/agentnatverket/#välj-dina-agenter)). Säg till Claude, till exempel *"Jag tar de rekommenderade"* eller *"Välj agenter: Rapportkortet, Förväntan och Insynshandel"*.

Körningarna står i `bevakning/korningar.yaml` och är också pausade. Varje körning blir en **schemalagd uppgift** i Claude som går av sig själv, i molnet – datorn behöver inte vara på. Skriv *"Starta körningen Morgonbriefen."* Claude skapar uppgiften och sätter `aktiv: true` – när du väljer agenter startas körningarna de ingår i på samma sätt. Kan Claude inte skapa uppgiften själv i din session ger den dig instruktionen att klistra in: gå då till **claude.ai/code/scheduled** (eller *Scheduled* i Claude-appen) → *New scheduled task*, välj repot, klistra in instruktionen och välj tiden ur `korningar.yaml`.

Börja med **Morgonbriefen** och **Rapportläsningen**. Lägg till fler när du sett hur det fungerar – varje körning drar av din Claude-plans användning. För att briefen ska kunna mailas: koppla **Gmail** under *Settings → Connectors* i Claude. Google Drive är valfritt (kopior av breven).

## 9. Kurser och andra datajobb

I fliken *Actions* i repot finns arbetsflöden som hämtar data utan AI och går på schema av sig själva: **Kurser**, **Källor** (pressmeddelanden, insynshandel, SEC), **Rapporter** (bolagens egna rapporter och presentationer) och **Presentationsbilder**.

**Kurserna** hämtas ur **Börsdata** när nyckeln finns som hemligheten `BORSDATA_API_KEY` (repot → *Settings → Secrets and variables → Actions*). Det Börsdata saknar – Tokyo, Taiwan, Sydkorea och MSCI ACWI – fylls i gratis ur Yahoo Finance, och utan nyckeln hämtas allt därifrån. Nyckeln lägger den som har Börsdata-kontot in själv; den skrivs aldrig i chatten.

## Om något inte fungerar

- **Bygget misslyckas:** Cloudflare → *Workers & Pages → daphne → Deployments* visar felet. Kopiera det till Claude: *"Bygget misslyckas med det här felet: …"*.
- **Dagboken säger att du inte får spara:** `SKRIVARE` i `wrangler.jsonc` måste vara exakt samma e-post som du loggar in med i Access, och `GITHUB_TOKEN` måste finnas.
- **En körning gick inte:** startsidan visar driften överst. Fråga Claude: *"Varför gick inte Morgonbriefen i dag?"*
