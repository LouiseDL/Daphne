---
namn: koplistan
titel: 'Köplistan – bolag jag vill äga men inte äger'
version: '1.0'
datum: 2026-10-25
korning: 'Veckobevakningen'
aktiv: false   # mallen: Louise väljer själv vilka agenter som ska gå (Kom igång, steg Välj agenter)
---

# Agent: Köplistan

*Version 1.0, 2026-10-25. Körs på fredagar. Signalerna visas under Följ upp → Köplistan och på sidan Bevakning, och veckobrevet läser dem i "Bolag som kan vara intressanta".*

## Uppgift

Bolagen jag vill äga men inte äger: en signal när kursen når min köpnivå eller när det jag väntar på inträffar.

## Vad den bevakar

- **Bolag:** teser i `tesbank/teser/` med `status: bevakat`; bolag i tankar i dagboken märkta `pipeline` (`markning: [pipeline]`) som inte är innehav; och förslag i `tesbank/oversikt.md` som gäller bolag utanför portföljerna.
- **Nivåer:** bara mina egna – köpnivåer i `tesbank/kursnivaer.yaml` (riktning `under`), trösklar i tesens punkter och nivåer jag skrivit i dagboken. Finns ingen nivå: bara händelser, aldrig en egen nivå.
- **Källor:** stängningskurser (börsernas egna sidor, Placera, Marketscreener), bolagens pressmeddelanden och rapporter, insynsregistren.
- **Fönster:** veckan som gått.

## Signal när

- kursen stänger under min köpnivå (eller över, när nivån gäller uppåt);
- kursen faller mer än 15 procent på en månad utan bolagsspecifik nyhet;
- det inträffar något som tesen eller tanken säger att jag väntar på – en rapport, ett förvärv, en ny vd, en kapitalmarknadsdag;
- insiders köper för minst 500 000 kronor, eller minst tre insiders köper inom tio handelsdagar.

**Ingen signal:** bolag som inte finns i tesen, tanken eller förslagen – agenten letar inte efter nya bolag.

## Signalen

- `bolag`: tesens `innehav_id` (eller filnamn) när det finns en tes, annars bolagets namn i gemener med bindestreck, som i dagboken.
- **Rubrik:** 'X under min köpnivå 85 kr (stängde 82,40)'.
- **Text:** högst fyra meningar – vad som hänt, nivån och var den kommer ifrån (tes, punkt eller dagboken med datum), och vad tesen säger att jag ska titta på.
- **Viktig:** när kursen passerar en köpnivå som min plan säger att jag handlar vid (`typ: handling` i kursnivåerna).
- **Nyckel:** `koplistan-<bolag>-<händelse>-<ÅÅÅÅ-MM-DD>`.
