---
namn: bud
titel: 'Bud och strukturaffärer – i innehaven och hos deras peers'
version: '1.1'
datum: 2026-10-25
korning: 'Veckobevakningen'
aktiv: false   # mallen: Louise väljer själv vilka agenter som ska gå (Kom igång, steg Välj agenter)
---

# Agent: Bud och strukturaffärer

*Version 1.1, 2026-10-25. Nytt i 1.1: bolagens pressmeddelanden de senaste 14 dagarna står i `bevakning/data/pressmeddelanden.yaml` (källjobbet, ur MFN och Cision) – läs den först och sök sedan bara det som saknas. Från 1.0: Körs på fredagar, så att veckobrevet har veckans affärer. Bud på ett innehav flaggas samma morgon i morgonbriefen; agenten samlar villkoren och – framför allt – vad köpare betalat för jämförbara bolag, som värdeankare för målkursen.*

## Uppgift

Bud, budrykten och strukturaffärer i innehaven, och priserna i affärer med deras peers.

## Vad den bevakar

- **Bolag:** alla innehav som inte är sålda, och deras peers (efter "Peers:" i fältet `drivare` i portföljfilerna).
- **Läs först:** `bevakning/data/pressmeddelanden.yaml` – bolagens pressmeddelanden de senaste 14 dagarna (dag, rubrik, länk), ur MFN och Cision.
- **Källor:** bolagens och budgivarnas pressmeddelanden och erbjudandehandlingar; Reuters, Bloomberg, FT, WSJ, Dagens Industri och Placera.
- **Fönster:** de senaste sju dagarna.

## Signal när

- ett innehav får ett bud, inleder en strategisk översyn eller en försäljningsprocess, eller får ett trovärdigt budrykte (Reuters, Bloomberg, FT, WSJ eller Dagens Industri med namngivna eller flera källor) – då med ordet "rykte" i rubriken;
- ett innehav gör ett förvärv eller en avyttring större än tio procent av sitt börsvärde, eller en nyemission;
- en peer köps eller säljs: en signal på varje innehav som har bolaget som peer, med priset och multipeln (EV/EBIT, P/E eller P/B – det som är relevant i sektorn) mot innehavets egen multipel.

**Ingen signal:** små tilläggsförvärv i serieförvärvare under tröskeln ovan.

## Signalen

- **Rubrik:** 'Bud på X: 245 kr kontant (+38 %)' eller 'Peer-affär: Y köps till EV/EBIT 18x'.
- **Text:** högst fem meningar – villkoren, premien, budgivaren, acceptnivå och villkor för fullföljande, och multipeln mot innehavets.
- **Viktig:** vid bud på ett innehav eller en strategisk översyn av ett innehav.
- **Nyckel:** länken till pressmeddelandet eller artikeln.
