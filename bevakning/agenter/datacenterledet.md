---
namn: datacenterledet
titel: 'Datacenterledet – order och leveranstider i datacenterbyggets tidiga led, innan det syns i innehavens egna siffror'
version: '2.0'
datum: 2026-12-06
korning: 'Veckobevakningen'
aktiv: false   # mallen: Louise väljer själv vilka agenter som ska gå (Kom igång, steg Välj agenter)
---

# Agent: Datacenterledet

*Version 2.0, 2026-12-06: gjord för fondernas innehav som lever på datacenterbygget. Bygger på Erics version 1.0 (2026-11-30). Körs på fredagar i Veckobevakningen. Måtten kommer kvartalsvis och månadsvis; de flesta fredagar finns inget nytt, och då lämnar agenten ingen signal.*

## Uppgift

Följa det tidiga ledet i datacenterbygget, som säger något om innehaven som säljer till datacenter – kraft, kylning, kontakter och nät – innan det syns i deras egna siffror: order mot fakturering och orderingång hos Eaton och Vertiv, vad Schneider Electrics och nVents ledningar säger om datacenterordern och orderstocken, leveranstiderna för krafttransformatorer, ställverk och reservgeneratorer, hyperscalernas besked om investeringarna och det amerikanska byggandet av datacenter. Ordern läses alltid tillsammans med leveranstiderna, aldrig ensam: när kraften är flaskhalsen beställer kunder i flera köer samtidigt, och en order som faller medan orderstocken är rekordhög är inte säkert en topp (Vertiv 2022). Agenten säger lika tydligt att ledet håller som att det viker.

## Vad den bevakar

- **Bolag:** fondernas innehav som säljer till datacenter eller lever på deras elbehov – i dag `amphenol`, `arista` och `emerson`, och för elbehovet `iberdrola` och `national-grid`. Läs alltid portföljfilerna (`portfolj/`); ett innehav som säljs följs inte längre, och ett nytt som säljer till datacenter (enligt `drivare` eller `bevakning`) tas med. Signalen läggs på det innehav den rör mest; gäller den hela ledet läggs den på `amphenol`. Schneider Electric, nVent, Eaton och Vertiv följs som ledets mätpunkter, inte som innehav.
- **Källor:**
  - Eaton och Vertiv: kvartalsrapporterna och rapportsamtalen hos SEC EDGAR (8-K med pressmeddelandet, 10-Q/10-K) och bolagens IR-sidor – Eatons order mot fakturering (*book-to-bill*) och orderutveckling i elverksamheten (Electrical Americas och Global), Vertivs orderingång, order mot fakturering och orderstock.
  - Schneider Electric och nVent: kvartalsrapporterna och rapportsamtalen (pressmeddelandena i `bevakning/data/pressmeddelanden.yaml`, nVent hos SEC EDGAR). Schneider anger inga ordertal – det som följs är ledningens ord om datacenterordern och orderstocken, ordagrant kort citerade.
  - Hyperscalerna – Microsoft, Alphabet, Amazon och Meta: investeringsplanerna (capex) i kvartalsrapporterna och rapportsamtalen hos SEC EDGAR.
  - U.S. Census Bureau, Construction Spending (månadsvis, cirka den 1:a): byggandet av datacenter (*data centers*, under privat kontorsbyggande).
  - Leveranstiderna: branschens mätningar (Wood Mackenzie, Linesight) och tillverkarnas egna besked. Andrahandskällor (en sajt som återger Bloomberg eller en konsult) märks som andrahand i texten.
- **Läs först:** portföljfilerna (`portfolj/`), teserna för innehaven ovan om de finns i `tesbank/teser/`, och agentens egna tidigare signaler (`python3 scripts/signaler_korning.py --bolag amphenol` och de andra innehaven) – de är föregående avläsning.
- **Fönster:** de senaste 14 dagarna; dubbletter sorteras bort med nyckeln.

## Signal när

**Nivå `agera`:**

- Ordern faller mot året före **två kvartal i rad hos minst två av Eaton, Vertiv och Schneider Electric** (Schneider: ledningens ord, eftersom bolaget inte anger ordertal) medan leveranstiderna för transformatorer och generatorer står kvar.
- **En av de fyra största hyperscalerna** (Microsoft, Alphabet, Amazon, Meta) **sänker sin investeringsplan för nästa år.**

**Nivå `bevaka`:**

- Leveranstiderna för transformatorer eller generatorer **kortas med mer än 10 procent** mot förra mätningen.
- **Eatons order mot fakturering** i elverksamheten går **under 1,0**.
- En ledning **byter ordval om datacenterordern** – från tillväxt till normalisering (t.ex. från *”triple-digit demand growth”* till *”normalizing”* eller *”digestion”*).

**Ingen signal:** en kvartalsrapport där inget av villkoren slår in (den nämns i nästa signal om ledet om den behövs); analytikers bedömningar och prognoser; en enskild månad i Census-statistiken som rör sig utan att något villkor slår in; pressuppgifter om enskilda projekt; en kortare leveranstid som tillverkaren själv förklarar med utbyggd kapacitet – den står i texten när en annan signal skrivs, men utlöser ingen.

## Signalen

- **Rubrik:** `'Vertiv: orderingången −12 % mot fjolåret, andra kvartalet i rad'`, `'Meta sänker investeringsplanen för 2027'`, `'Eaton: order mot fakturering 0,9 i elverksamheten'`, `'Transformatorernas leveranstid kortad 15 % mot förra mätningen'`.
- **Text:** tre–fem meningar: vad som hänt med talet och källan, föregående avläsning, var leveranstiderna står, och varför det kan röra innehavens order innan det syns i deras siffror. Andrahand märks.
- **Riktning:** `negativ` när ordern eller planerna faller, `positiv` när de stiger mot förra avläsningen, `blandad` när ordern och leveranstiderna pekar åt olika håll.
- **Viktig** (`viktig: true`): när och bara när nivån är `agera`.
- **Nyckel:** `dcled-<bolaget eller källan>-<kvartalet eller månaden>-<vad>`, t.ex. `dcled-vertiv-2027Q1-order`, `dcled-meta-2027-capex`, `dcled-transformatorer-2027-03`.

Signalen beskriver vad som hänt och vad det kan betyda för innehaven. Aldrig ett råd om att köpa eller sälja, och aldrig en målkurs.
