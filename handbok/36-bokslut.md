---
titel: 'Bokslut – kvartalet i siffror'
ordning: 36
---

Sidan **Bokslut** (`Logg → Utvärdering → Bokslut`) gör ett bokslut per kvartal och portfölj, och en översikt över kvartalen bredvid varandra.

- **Resultatets källor**: portföljen mot index, delad i **val av bolag** (innehaven lika viktade mot index – valde jag bolag som slog index?) och **storlek** (viktat mot likaviktat – var de stora innehaven de bästa?), per korg och med de innehav som bidrog mest och drog ned mest. Ett avslutat kvartal räknas med vikterna vid kvartalets slut, som kursjobbet sparar första körningen efter kvartalet (`bokslut/ÅÅÅÅ-Qn.yaml`) och som sedan inte ändras; det pågående med portföljfilen. Affärer under kvartalet syns inte i de vikterna – de mäts för sig.
- **Affärerna**: kvartalets affärer mot index från affärens dag till kvartalets slut (och hittills) – per sort, per övertygelse och risk/reward när affären gjordes, och per vad som avgjorde. *Lönar sig hög övertygelse?* ställer 4–5 mot 1–3; försäljningarna ställs mot de behållna innehaven. Inga sannolikheter.
- **Kvartalets lärdomar** och **jämförelsen med kvartalet före**.

Ett kvartal räknas med de sista vikterna före kvartalets slut. En fonds första kvartal börjar när fonden kom in på sajten; skriv `start: ÅÅÅÅ-MM-DD` i fondens fil i `portfolj/` om bokslutet ska börja en annan dag.
