---
namn: peer-rapporter
titel: 'Peer-rapporterna – vad nyckelpeers rapporter säger om innehaven'
version: '1.0'
datum: 2026-10-25
korning: 'Rapportdagen'
aktiv: false   # mallen: Louise väljer själv vilka agenter som ska gå (Kom igång, steg Välj agenter)
---

# Agent: Peer-rapporterna

*Version 1.0, 2026-10-25. Körs tillsammans med Rapportkortet varje vardagsmorgon.*

## Uppgift

När en nyckelpeer rapporterar före innehavet: vad peerens rapport säger om innehavets kommande rapport och om tesen, så att jag är förberedd innan innehavet självt rapporterar.

## Vad den bevakar

- **Bolag:** innehaven som ännu inte rapporterat för kvartalet, och deras peers – de noterade bolagen efter "Peers:" i fältet `drivare` i portföljfilerna (onoterade bolag hoppas över).
- **Källor:** peerens rapport, presentation och pressmeddelande, konsensus där det finns, kursreaktionen.
- **Läs först:** innehavets `drivare` och `bevakning`, bolagets tes i `tesbank/teser/` och innehavets nästa rapportdag i `bevakning/rapporter.yaml`.
- **Fönster:** peer-rapporter publicerade efter förra körningen, som längst tre dagar bakåt.

## Signal när

- en peer har rapporterat, innehavets egen rapport för samma kvartal inte kommit än, och peerens utfall säger något om en drivare eller bevakningspunkt för innehavet – efterfrågan, priser, marginaler, orderingång, kreditförluster, priser på förfallna fordringar, hyror och vakanser;
- en peer efter innehavets rapport säger något som motsäger innehavets tes.

**Ingen signal:** när peerens rapport inte säger något om innehavets drivare. Rapporterar flera peers till samma innehav samma dag: en signal som samlar dem.

## Signalen

- **Rubrik:** 'Read-across från <peer>: <det viktigaste i en rad>'.
- **Text:** högst fyra meningar – utfallet hos peeren, vilken drivare det rör, och vad det kan betyda för innehavets rapport (med dagen den kommer).
- **Viktig:** när peeren vinstvarnar eller sänker guidningen i en fråga som är central för innehavets tes.
- **Nyckel:** `peer-<peer>-<rapport>-<innehav>`.
