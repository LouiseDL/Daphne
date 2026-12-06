# Signaler

En fil per signal från en agent, `ÅÅÅÅ-MM-DD-<agent>-<bolag>.yaml` – fälten står i `bevakning/_om-bevakning.md`. Sajten visar varje signal som en påminnelse på bolaget tills en översyn skrivits efter den. Signaler ändras eller tas aldrig bort.

<!-- Flyttat ur CLAUDE.md – början -->

## Var det ligger och hur det hänger ihop

### `bevakning/signaler/ÅÅÅÅ-MM-DD-<agent>-<bolag>.yaml`

Agenternas signaler, en per fil: `agent`, `datum`, `bolag`, `rubrik`, `text`, `kalla`, `nyckel` (unik för händelsen), `viktig`, `niva` (agera, bevaka, info – `viktig` är true när och bara när nivån är agera), `riktning`, ibland `tespunkt` och `avser` (ett dagboksinlägg). En bevakningskörning som lagt en signal på nivån agera mailar Louise efter pushen (`_korning.md` punkt 12) – det enda mail bevakningen skickar. Låsta när de sparats – en rättelse blir en ny signal.

### `scripts/signaler_brief.py`

Vilka signaler morgonbriefen ska ta med: de om innehaven sedan föregående brief som inte stått i någon brief. Med `--kontroll <brief>` stoppar det om briefen saknar länk till någon av dem. Läser bara.

<!-- Flyttat ur CLAUDE.md – slut -->

### `scripts/signaler_korning.py`

Det en bevakningskörning läser av signalerna (`bevakning/agenter/_korning.md` punkt 3), i stället för alla filer – som blir drygt tio fler om dagen och aldrig tas bort. `python3 scripts/signaler_korning.py "<körningens namn>"` skriver ut förteckningen över signalerna de senaste 60 dagarna (det längsta fönster någon agent bevakar), en rad per signal, och i sin helhet varje agents senaste signal per bolag, hur gammal den än är, och det agentens fil säger att den läser av andras: Sammanvägaren de senaste 30 dagarnas signaler som den grupperar, Estimatrevisioner det senaste rapportkortet per bolag och Rapportsäsongen de senaste 100 dagarnas signaler. En signal står en gång – i sin helhet eller på en rad. `--finns <nyckel>` säger om händelsen redan signalerats (alla signaler, alla år; kontroll.py stoppar en nyckel som redan finns), och `--bolag <id>` ger alla signaler om ett bolag i sin helhet. Läser bara. Ändras en agents fil så att den läser fler av andras signaler: lägg till det i skriptets `SARSKILT` – tills dess läser agenten filerna själv, eftersom agentens fil går före utskriften.
