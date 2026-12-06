---
titel: 'Inledning'
ordning: 0
---

Det här är din privata sajt för noterade aktier: morgonbriefer och månadsbrev, dagboken, Beslutsloggen med facit, Tes-banken, analyslistan med förstudier och djupdykningar, rapporterna och mötena. Den kommer från en färdig uppsättning som används varje dag – men allt innehåll är borttaget, så du börjar från ett tomt skal och bygger vidare på det du vill ha.

**Så hänger det ihop.** Allt på sajten är vanliga filer i ett GitHub-repo. Du ber Claude om något i chatten – "kör morgonbriefen", "lägg in min fond", "gör en förstudie av Atlas Copco", "gör tabellen bredare" – och Claude skriver filerna och skickar dem till GitHub. Cloudflare märker ändringen, bygger om sajten och publicerar den inom någon minut. Ingenting behöver installeras på din dator.

```
Du ──(chatten)──▶ Claude ──(filer)──▶ GitHub ──(bygger)──▶ Cloudflare ──▶ din sajt
                    ▲                                        │
                    └──── schemalagda körningar (agenterna) ─┘  databaserna D1, KV, Vectorize
```

**Börja här:**

1. **Kom igång** – konton, repot, Cloudflare och första bygget, steg för steg.
2. **Agentnätverket** – hur körningarna, agenterna och signalerna hänger ihop, och hur du gör en egen agent.
3. **Cloudflare och databaserna** – vad varje del gör, vad som är gratis och hur du lägger till fler.
4. **Vad jag säger i chatten** – fraserna som startar rutinerna.

Huvudmenyn visar det du använder mest. Under **⋯** längst till höger finns Agenter, Handboken och *Fler verktyg* – portföljkonstruktion, simulering, DCF, idégenerering med mera – som följer med men inte är i vägen. Be Claude flytta upp det du använder, eller ta bort det du inte vill ha.

Kapitlen efter dem beskriver sajtens delar en i taget. De är skrivna i jag-form av den som byggde uppsättningen och nämner ibland källor du kanske inte har (Börsdata, Bloomberg, HOLT, Quartr). Saknas en källa hoppar körningarna över den delen – och du kan alltid be Claude ta bort det du inte vill ha.

**Det viktigaste att veta:** filen `CLAUDE.md` i repot är Claudes instruktioner. Den säger vad som aldrig får hända (din dagbok skrivs aldrig om, inget raderas, inga nycklar i repot) och var allt ligger. Vill du ändra hur Claude arbetar: be Claude ändra `CLAUDE.md`.
