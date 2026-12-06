---
titel: 'Möjligheter – vad innehaven förväntas ge'
ordning: 26
---

Sidan **Möjligheter** (`Portfölj → Konstruktion → Möjligheter`) visar för varje innehav med målkurs vad det förväntas ge per år de kommande fem åren, som **avkastningskravet plus omvärderingen** – samma uppdelning som risk/reward-grafen i förstudierna och djupdykningarna. Inga sannolikheter: siffrorna är mina basfall.

- **Avkastningskravet** är kravet på eget kapital ur **WACC 8 %** och bolagets skuld: (WACC − D/V × låneräntan 5 % × (1 − skatten 22 %)) / (1 − D/V), där D/V = nettoskulden / (börsvärdet + nettoskulden) ur de rapporterade nyckeltalen – samma formel som DCF:n. Det är vad värdet växer med när kursen redan står på värdet. En nettokassa ger ett krav under 8 %, en nettoskuld ett över. Saknas nettoskulden (banker och försäkringsbolag i Börsdata, bolag utan nyckeltal) eller är D/V ovanligt (under −50 % eller över 60 %: fastighets- och investmentbolag) sätts kravet direkt till 8 %, och den delen av stapeln är randig. Ett eget krav för ett bolag går att sätta i reglerna.
- **Omvärderingen** är att kursen går mot målkursen, utslaget på fem år: förväntad avkastning minus kravet. Förväntad avkastning = (1 + kravet) × (målkursen / kursen)^(1/5) − 1. Negativ omvärdering betyder att kursen står över målkursen (*Under kravet*).
- **Rangordningen** går efter omvärderingen – avkastningen utöver bolagets eget krav – så att ett skuldsatt bolag inte hamnar högt bara för att kravet är högre.
- **Målkursen** är den senaste, var den än sattes – översyn, affär, bedömning, DCF eller direkt med pennan ✎ vid målkursen. **Utan målkurs står innehavet inte på tavlan**, bara i raden under den. Värdetillväxten i bedömningen och korgarnas standarder används inte längre; fältet är dolt.
- **Ribban för en ny idé** är en omvärdering över noll och minst det sämsta innehavets. *Pröva en idé* längst ned räknar på kurs, värde och krav – eller nettoskuld och börsvärde, så räknas kravet ur WACC – och visar var idén hamnar i varje portfölj. Inget sparas.
- Raderna visar också vikt mot målvikt, övertygelse och risk/reward. *Under målvikt* betyder en omvärdering på minst fyra procentenheter per år medan vikten ligger under målvikten. Överst per portfölj: den viktade förväntade avkastningen, uppdelad i krav och omvärdering.
- Kandidaterna – analyslistan och sålda innehav som följs – räknas när de har en målkurs och en kurs på sajten.

WACC, låneräntan, skatten, gränserna för D/V, kravet per bolag, horisonten och vad målkursen betyder (värdet i dag eller om ett år) står i `mojligheter/regler.yaml`.
