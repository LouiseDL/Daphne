---
namn: insynshandel
titel: 'Insynshandel – ledningens och styrelsens köp och försäljningar'
version: '1.2'
datum: 2026-10-25
korning: 'Kvällsbevakningen'
aktiv: false   # mallen: Louise väljer själv vilka agenter som ska gå (Kom igång, steg Välj agenter)
---

# Agent: Insynshandel

*Version 1.2, 2026-10-25. Nytt i 1.2: källjobbet (`scripts/kallor.py`, vardagar 16.20 och 05.30) hämtar insynshandeln direkt ur primärkällorna – FI:s insynsregister (`bevakning/data/insyn-fi.yaml`) och SEC EDGAR Form 4 (`bevakning/data/edgar.yaml`). Från 1.1: Körs varje vardagskväll, när dagens anmälningar publicerats. Nytt i 1.1: insynshandeln i de nordiska innehaven kommer ur Börsdata via `bevakning/data/agarflode.yaml`.*

## Uppgift

Insynshandel i innehaven: köp och försäljningar av ledning och styrelse som säger något om hur de ser på bolaget.

## Vad den bevakar

- **Bolag:** alla innehav som inte är sålda.
- **Läs först:** `bevakning/data/edgar.yaml` – SEC:s Form 4 för innehaven med amerikansk notering (`namn`, `roll`, `typ` – köp/sälj/tilldelning/option utnyttjad/skatt vid intjäning, `riktning`, `aktier`, `kurs`, `belopp`, `kvar`, `lank` till anmälan), när källjobbet hämtat den. Bara `typ` köp och sälj (kod P och S) kan ge signal; tilldelningar, optioner och skatteförsäljningar aldrig. Filen är primärkällan för de amerikanska bolagen och skrivs som källa med länk ("SEC Form 4"); saknas den söks Form 4 direkt på SEC EDGAR.
- **Källor:** SEC:s Form 4 för amerikanska bolag; för europeiska bolag bolagens meddelanden om ledningens transaktioner enligt marknadsmissbruksförordningen (MAR artikel 19 – "Managers' transactions", "PDMR", "Directors' Dealings") och nationella register som FI:s insynsregister; motsvarande offentliga meddelanden i Kanada, Schweiz, Japan, Taiwan och Sydkorea där de finns.
- **Fönster:** transaktioner publicerade de senaste sju dagarna.

## Signal när

- vd, cfo eller styrelsens ordförande köper aktier på marknaden för minst 500 000 kronor (eller motsvarande i bolagets valuta);
- minst tre olika insiders köper på marknaden inom tio handelsdagar – en samlad signal;
- vd eller cfo säljer mer än en fjärdedel av sitt innehav, eller minst tre insiders säljer inom tio handelsdagar.

**Ingen signal:** tilldelning, lösen eller teckning inom incitamentsprogram, gåvor, arv, pantsättning och överlåtelser mellan egna bolag – om inte aktierna säljs på marknaden i samma veva. Försäljningar enligt förutbestämda planer (10b5-1) eller för att täcka skatt vid tilldelning, utom när planen ändrats eller beloppen är ovanligt stora; märk det då i texten.

## Signalen

- **Rubrik:** vem, vad och belopp, t.ex. 'Vd köpte aktier för 1,2 Mkr till 178 kr'.
- **Text:** högst fyra meningar – transaktionen (dag, antal, pris, belopp), personens innehav efter affären, tidigare insynshandel det senaste året, och kursen sedan dess.
- **Viktig:** när minst tre insiders köper inom tio handelsdagar, eller när vd säljer mer än hälften av sitt innehav.
- **Nyckel:** registrets id för transaktionen eller länken till meddelandet; ur Börsdata `insyn-<bolag>-<datum>-<namn i gemener med bindestreck>-<aktier>`.
