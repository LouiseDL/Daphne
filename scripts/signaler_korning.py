#!/usr/bin/env python3
"""Signalerna en bevakningskörning läser – i stället för alla filer i bevakning/signaler/, som växer varje dag.
Körs av bevakningskörningarna (bevakning/agenter/_korning.md, punkt 3). Skriptet läser bara – ändrar ingenting.

  python3 scripts/signaler_korning.py Kvällsbevakningen     det körningens agenter läser (körningens namn som i
                                                           bevakning/korningar.yaml och agenternas `korning`)
  python3 scripts/signaler_korning.py --finns <nyckel> …   finns nyckeln redan? Söker bland alla signaler, alla år;
                                                           felkod 1 när någon av nycklarna redan finns
  python3 scripts/signaler_korning.py --bolag hoist        alla signaler om ett bolag i sin helhet, nyast först

Utskriften för en körning:
  1. Förteckningen: varje signal de senaste 60 dagarna (från alla agenter) på en rad – datum, agent, bolag, nivå,
     riktning, nyckel, avser, rubrik och filen – nyast först. Sextio dagar är det längsta fönster någon agent
     bevakar (insynsregistret i bevakning/data/insyn-fi.yaml).
  2. I sin helhet, som filerna står:
     - varje agents senaste signal per bolag, hur gammal den än är – det agenterna jämför med (Blankning med sin
       senaste signal om bolaget, Sammanvägaren med samstämmigheter den redan signalerat, Fondbreven med sina brev);
     - det agentens fil säger att den läser av andras signaler (SARSKILT nedan).
Äldre signaler och alla andra finns kvar i bevakning/signaler/: filnamnet står i förteckningen, och --bolag ger
alla om ett bolag. Samma händelse två gånger stoppas av kontroll.py (nyckeln); --finns säger det innan.
Miljövariabler: IDAG=ÅÅÅÅ-MM-DD (annars dagens datum i Stockholm) för test.
"""
import argparse
import datetime as dt
import os
import re
import signal
import sys
from pathlib import Path
from zoneinfo import ZoneInfo

try:
    import yaml
except ImportError:
    sys.exit('PyYAML saknas: kör "pip install pyyaml --break-system-packages" och försök igen.')

ROT = Path(__file__).resolve().parent.parent
SIGNALER = ROT / 'bevakning' / 'signaler'
AGENTER = ROT / 'bevakning' / 'agenter'
FORTECKNING_DAGAR = 60

# Det agenternas egna filer säger att de läser av andra agenters signaler (punkten "Läs först"). Ändras en agents
# fil så att den läser fler signaler: lägg till det här – tills dess läser agenten filerna själv (punkt 3).
SARSKILT = {
    # sammanvagaren.md: alla signaler de senaste 30 dagarna, grupperade per innehav – utom Sammanvägarens egna,
    # Djävulens advokats (de gäller ett beslut) och Fondbrevens (fondens id som bolag), som den inte grupperar.
    'sammanvagaren': {'dagar': 30, 'utom': {'sammanvagaren', 'djavulens-advokat', 'fondbreven'},
                      'varfor': 'signalerna de senaste 30 dagarna som Sammanvägaren grupperar per innehav'},
    # estimatrevisioner.md: det senaste rapportkortet om bolaget.
    'estimatrevisioner': {'senaste_av': {'rapportkortet'}, 'varfor': 'det senaste rapportkortet per bolag'},
    # rapportsasongen.md: agenternas signaler om periodens rapporter, särskilt rapportkortet och peer-rapporter.
    'rapportsasongen': {'dagar': 100, 'utom': set(), 'varfor': 'alla signaler de senaste 100 dagarna (rapportsäsongen)'},
}


def idag() -> dt.date:
    if os.environ.get('IDAG'):
        return dt.date.fromisoformat(os.environ['IDAG'])
    return dt.datetime.now(ZoneInfo('Europe/Stockholm')).date()


def las_yaml(text: str, namn: str):
    try:
        return yaml.safe_load(text)
    except yaml.YAMLError as e:
        print(f'Varning: {namn} går inte att läsa ({e})', file=sys.stderr)
        return None


def signaler() -> list[dict]:
    """Alla signaler, äldst först: fälten, filens namn och texten som den står."""
    ut = []
    for p in sorted(SIGNALER.glob('*.yaml')):
        if p.name.startswith(('.', '_')):
            continue
        text = p.read_text(encoding='utf-8')
        s = las_yaml(text, f'bevakning/signaler/{p.name}')
        if not isinstance(s, dict):
            continue
        m = re.match(r'(\d{4}-\d{2}-\d{2})', p.name)
        try:
            datum = dt.date.fromisoformat(str(s.get('datum') or (m.group(1) if m else '')))
        except ValueError:
            datum = dt.date.fromisoformat(m.group(1)) if m else dt.date.min
        ut.append({**s, '_fil': p.name, '_text': text.rstrip('\n'), '_datum': datum})
    return sorted(ut, key=lambda s: (s['_datum'], s['_fil']))


def korningens_agenter(korning: str) -> list[str]:
    """Agenterna med körningens namn i `korning`, utom de pausade och borttagna – i filnamnens ordning."""
    ut = []
    for p in sorted(AGENTER.glob('*.md')):
        if p.name.startswith(('_', '.')):
            continue
        m = re.match(r'---\n(.*?)\n---', p.read_text(encoding='utf-8'), re.S)
        h = las_yaml(m.group(1), f'bevakning/agenter/{p.name}') if m else None
        if not isinstance(h, dict) or str(h.get('korning') or '').strip() != korning:
            continue
        if h.get('aktiv') is False or h.get('borttagen'):
            continue
        ut.append(str(h.get('namn') or p.stem))
    return ut


def kanda_korningar() -> list[str]:
    namn = set()
    for p in AGENTER.glob('*.md'):
        m = re.match(r'---\n(.*?)\n---', p.read_text(encoding='utf-8'), re.S)
        h = las_yaml(m.group(1), p.name) if m else None
        if isinstance(h, dict) and h.get('korning') and not p.name.startswith('_'):
            namn.add(str(h['korning']).strip())
    return sorted(namn)


def rad(s: dict) -> str:
    delar = [s['_datum'].isoformat(), str(s.get('agent', '')), str(s.get('bolag', '')), str(s.get('niva') or '–'),
             str(s.get('riktning') or '–'), str(s.get('nyckel', ''))]
    if s.get('avser'):
        delar.append(f"avser {s['avser']}")
    if s.get('avser_ocksa'):
        delar.append(f"också {', '.join(map(str, s['avser_ocksa']))}")
    delar.append(str(s.get('rubrik', '')).strip())
    if s['_fil'] != f"{s['_datum'].isoformat()}-{s.get('agent')}-{s.get('bolag')}.yaml":
        delar.append(f"fil {s['_fil']}")
    return ' · '.join(delar)


def senaste_per_bolag(alla: list[dict], agenter: set[str]) -> list[dict]:
    senaste: dict[tuple[str, str], dict] = {}
    for s in alla:  # äldst först – den sista per agent och bolag blir kvar
        if str(s.get('agent')) in agenter:
            senaste[(str(s.get('agent')), str(s.get('bolag')))] = s
    return sorted(senaste.values(), key=lambda s: (s['_datum'], s['_fil']), reverse=True)


def for_korning(korning: str, dagar: int) -> int:
    agenter = korningens_agenter(korning)
    if not agenter:
        print(f'Ingen aktiv agent har korning: {korning!r}. Körningarna i agenternas filer: {", ".join(kanda_korningar())}.',
              file=sys.stderr)
        return 2
    alla = signaler()
    dag = idag()
    fran = dag - dt.timedelta(days=dagar)
    hela: list[tuple[str, list[dict]]] = []
    sedda: set[str] = set()

    def ta(rubrik: str, urval: list[dict]):
        nya = [s for s in urval if s['_fil'] not in sedda]
        sedda.update(s['_fil'] for s in nya)
        if nya:
            hela.append((rubrik, nya))

    for a in agenter:
        ta(f'{a}: den senaste signalen per bolag', senaste_per_bolag(alla, {a}))
    for a in agenter:
        x = SARSKILT.get(a)
        if not x:
            continue
        if 'dagar' in x:
            grans = dag - dt.timedelta(days=x['dagar'])
            ta(f'{a}: {x["varfor"]}', [s for s in reversed(alla) if s['_datum'] >= grans and str(s.get('agent')) not in x['utom']])
        if 'senaste_av' in x:
            ta(f'{a}: {x["varfor"]}', senaste_per_bolag(alla, x['senaste_av']))
    # Varje signal i fönstret står en gång: i sin helhet nedan, eller annars på en rad i förteckningen.
    lista = [s for s in reversed(alla) if s['_datum'] >= fran and s['_fil'] not in sedda]

    print(f'# Signalerna för körningen {korning} – {dag.isoformat()}')
    print()
    print(f'Agenterna: {", ".join(agenter)}. Alla signaler i bevakning/signaler/: {len(alla)}'
          + (f' (den äldsta {alla[0]["_datum"].isoformat()})' if alla else '') + '.')
    print('En signal står en gång: i sin helhet under "I sin helhet", annars på en rad i förteckningen. Filen heter '
          'bevakning/signaler/<datum>-<agent>-<bolag>.yaml (annat namn står sist på raden). Äldre signaler och alla '
          'andra: öppna filen, eller kör --bolag <id>. Innan en signal skrivs: --finns <nyckel> – en nyckel som redan '
          'finns stoppas av kontroll.py.')
    print()
    print(f'## Förteckning – signalerna de senaste {dagar} dagarna som inte står i sin helhet, nyast först ({len(lista)})')
    print()
    print('datum · agent · bolag · nivå · riktning · nyckel · (avser) · rubrik')
    for s in lista:
        print(rad(s))
    print()
    print(f'## I sin helhet ({sum(len(u) for _, u in hela)})')
    for rubrik, urval in hela:
        print()
        print(f'### {rubrik} ({len(urval)})')
        for s in urval:
            print()
            print(f'#### {s["_fil"]}')
            print(s['_text'])
    return 0


def finns(nycklar: list[str]) -> int:
    kanda = {str(s.get('nyckel', '')).strip(): s['_fil'] for s in signaler() if s.get('nyckel') is not None}
    kod = 0
    for n in nycklar:
        n = n.strip()
        if n in kanda:
            print(f'finns  {n}  →  bevakning/signaler/{kanda[n]}')
            kod = 1
        else:
            print(f'ny     {n}')
    return kod


def bolag(bid: str) -> int:
    urval = [s for s in reversed(signaler()) if str(s.get('bolag')) == bid]
    print(f'# Alla signaler om {bid} ({len(urval)}), nyast först')
    for s in urval:
        print()
        print(f'#### {s["_fil"]}')
        print(s['_text'])
    return 0


def main() -> int:
    a = argparse.ArgumentParser(description='Signalerna en bevakningskörning läser (bevakning/agenter/_korning.md, punkt 3).')
    a.add_argument('korning', nargs='?', help='körningens namn, t.ex. Kvällsbevakningen')
    a.add_argument('--finns', nargs='+', metavar='NYCKEL', help='finns nyckeln redan bland signalerna?')
    a.add_argument('--bolag', metavar='ID', help='alla signaler om ett bolag i sin helhet')
    a.add_argument('--dagar', type=int, default=FORTECKNING_DAGAR, help=f'förteckningens fönster i dagar (normalt {FORTECKNING_DAGAR})')
    x = a.parse_args()
    if x.finns:
        return finns(x.finns)
    if x.bolag:
        return bolag(x.bolag)
    if not x.korning:
        a.error('ange körningens namn, --finns eller --bolag')
    return for_korning(x.korning.strip(), x.dagar)


if __name__ == '__main__':
    signal.signal(signal.SIGPIPE, signal.SIG_DFL)  # utskriften genom head eller less utan felmeddelande
    sys.exit(main())
