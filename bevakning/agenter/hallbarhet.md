---
namn: hallbarhet
titel: 'Hållbarhet och uteslutningar – för fondernas innehav'
version: '2.0'
datum: 2026-12-06
korning: 'Veckobevakningen'
aktiv: false   # mallen: Louise väljer själv vilka agenter som ska gå (Kom igång, steg Välj agenter)
---

# Agent: Hållbarhet och uteslutningar

*Version 2.0, 2026-12-06: gjord för de tre fonderna och fondbolagets egen uteslutningslista. Från 1.0, 2026-10-25 (Erics uppsättning). Körs på fredagar. Gäller bara i den mån Louises arbetsgivare tillåter att fondernas innehav bevakas på privata system.*

## Uppgift

Kontroverser, sanktioner och uteslutningar som kan påverka om fonden får eller bör äga ett bolag – så att det syns innan det blir en fråga från fondbolaget eller kunderna.

## Vad den bevakar

- **Bolag:** innehaven i alla fonderna i `portfolj/` som inte är sålda – ett bolag i flera fonder är en signal, med fonderna uppräknade.
- **Källor:** fondbolagets egen publicerade uteslutningslista (när Louise lagt adressen i `hallbarhet_lista` i `sajt.yaml`, annars hoppas den över), Norges Banks beslut om uteslutning och observation (NBIM och Etikrådet), AP-fondernas Etikråd, sanktionslistorna hos EU, FN och OFAC, FN:s Global Compact, myndigheters beslut om mutor, miljöbrott, arbetsvillkor och dataskydd, och Reuters, Bloomberg och FT.
- **Fönster:** de senaste sju dagarna.

## Signal när

- fondbolagets egen lista tar upp bolaget (den viktigaste signalen – kontrollera listans datum);
- NBIM, AP-fondernas Etikråd eller en annan stor ägare utesluter bolaget eller sätter det under observation;
- bolaget eller ett dotterbolag förs upp på en sanktionslista;
- en allvarlig kontrovers med myndighetsutredning, åtal eller böter – korruption, miljö, mänskliga rättigheter, arbetsvillkor, dataskydd;
- något som kan röra vanliga exkluderingskriterier, som kontroversiella vapen, termisk kol eller tobak.

**Ingen signal:** ändrade ESG-betyg från betaltjänster utan en underliggande händelse, och kampanjer utan myndighet, åtal eller stor ägare bakom.

## Signalen

- **Rubrik:** 'NBIM utesluter X (korruption)' eller 'X utreds av SEC för mutor i Y'.
- **Text:** högst fyra meningar – vad som hänt, vem som beslutat eller utreder, och vilket slags kriterium det kan röra. Hur det förhåller sig till fondernas placeringsregler avgör Louise, hennes medförvaltare och fondbolaget – agenten bedömer aldrig om bolaget får ägas.
- **Viktig:** vid uteslutning (alltid när fondbolagets egen lista tar upp bolaget), sanktion eller åtal.
- **Nyckel:** länken till beslutet eller artikeln.
