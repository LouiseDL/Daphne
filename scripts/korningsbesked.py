#!/usr/bin/env python3
"""För in beskeden från sidan Agenter i bevakning/korningar.yaml.

Knapparna på /agenter/ (Pausa, Starta och modellvalet Fable 5.1 · Opus 5.5) sparar ett besked per klick som en egen
fil i bevakning/besked/ÅÅÅÅ/ – Workern skapar bara nya filer (worker/index.js, /api/korning). Arbetsflödet
Körningsbesked (.github/workflows/korningsbesked.yml) startar vid varje ny beskedfil och kör det här skriptet, som för
in varje besked som är nyare än det körningen senast fått (fältet besked i körningens post):

  pausa   aktiv: false     – den schemalagda uppgiften avslutar direkt nästa gång, som när jag pausar i chatten
  starta  aktiv: true
  modell  arbetsmodell: fable | opus och modell: 'Fable 5.1' | 'Opus 5.5' – bara för körningar med arbetsmodell
          (de tunga: uppgiften startar på Opus 5.5 och underagenterna skriver med arbetsmodellen)

Filen skrivs om rad för rad, så att kommentarerna och ordningen står kvar. Skriptet skriver en rad per infört besked
(det blir commit-meddelandet) och ingenting när allt redan är infört. Beskeden själva ändras aldrig.

  python3 scripts/korningsbesked.py            för in nya besked
  python3 scripts/korningsbesked.py --torr     visa vad som skulle föras in, ändra inget
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

import yaml

ROT = Path(__file__).resolve().parent.parent
KORNINGAR = ROT / 'bevakning' / 'korningar.yaml'
BESKED = ROT / 'bevakning' / 'besked'

MODELLER = {'fable': 'Fable 5.1', 'opus': 'Opus 5.5'}
BESKED_TYPER = ('pausa', 'starta', 'modell')
ID = re.compile(r'^\d{4}-\d{2}-\d{2}-\d{6}-[a-z0-9-]+$')


def lasa_besked() -> list[tuple[str, dict]]:
    """Alla besked i tidsordning (filnamnet börjar med dag och klockslag)."""
    ut = []
    for p in sorted(BESKED.rglob('*.yaml'), key=lambda p: p.stem):
        if p.name.startswith(('.', '_')):
            continue
        if not ID.match(p.stem):
            print(f'::warning::{p.relative_to(ROT)}: namnet ska vara ÅÅÅÅ-MM-DD-HHMMSS-<körning>', file=sys.stderr)
            continue
        d = yaml.safe_load(p.read_text(encoding='utf-8')) or {}
        if not isinstance(d, dict) or d.get('besked') not in BESKED_TYPER or not d.get('korning'):
            print(f'::warning::{p.relative_to(ROT)}: beskedet går inte att läsa – hoppas över', file=sys.stderr)
            continue
        if d['besked'] == 'modell' and d.get('modell') not in MODELLER:
            print(f'::warning::{p.relative_to(ROT)}: modell ska vara fable eller opus – hoppas över', file=sys.stderr)
            continue
        ut.append((p.stem, d))
    return ut


def block(rader: list[str], namn: str) -> tuple[int, int] | None:
    """Raderna (start, slut) för körningens post i korningar.yaml."""
    start = None
    for i, r in enumerate(rader):
        m = re.match(r'^  - namn:\s*(.+?)\s*$', r)
        if m:
            if start is not None:
                return start, i
            if m.group(1).strip('\'"') == namn:
                start = i
    return (start, len(rader)) if start is not None else None


def satt(rader: list[str], namn: str, falt: str, varde: str) -> None:
    """Sätter fältet i körningens post: byter raden om den finns, annars läggs den in efter aktiv (eller sist)."""
    s, e = block(rader, namn)
    for i in range(s, e):
        if re.match(rf'^    {falt}:', rader[i]):
            rader[i] = f'    {falt}: {varde}'
            return
    efter = next((i for i in range(s, e) if re.match(r'^    aktiv:', rader[i])), None)
    if efter is None:
        efter = e - 1
        while efter > s and not rader[efter].strip():
            efter -= 1
    rader.insert(efter + 1, f'    {falt}: {varde}')


def main(torr: bool) -> int:
    text = KORNINGAR.read_text(encoding='utf-8')
    data = yaml.safe_load(text) or {}
    poster = {k.get('namn'): k for k in data.get('korningar', []) if isinstance(k, dict)}
    rader = text.split('\n')
    infort: list[str] = []
    for bid, b in lasa_besked():
        namn = b['korning']
        k = poster.get(namn)
        if k is None:
            print(f'::warning::besked {bid}: körningen {namn!r} finns inte i korningar.yaml – hoppas över', file=sys.stderr)
            continue
        if str(k.get('besked') or '') >= bid:
            continue  # redan infört (eller äldre än det senaste)
        if k.get('borttagen'):
            print(f'::warning::besked {bid}: {namn} är borttagen – beskedet förs inte in', file=sys.stderr)
            continue
        if b['besked'] == 'modell' and not k.get('arbetsmodell'):
            print(f'::warning::besked {bid}: {namn} har inget modellval (arbetsmodell) – hoppas över', file=sys.stderr)
            continue
        if b['besked'] in ('pausa', 'starta'):
            aktiv = b['besked'] == 'starta'
            satt(rader, namn, 'aktiv', 'true' if aktiv else 'false')
            k['aktiv'] = aktiv
            infort.append(f'{namn}: {"startad" if aktiv else "pausad"}')
        else:
            satt(rader, namn, 'arbetsmodell', b['modell'])
            satt(rader, namn, 'modell', f"'{MODELLER[b['modell']]}'")
            k['arbetsmodell'] = b['modell']
            infort.append(f'{namn}: {MODELLER[b["modell"]]}')
        satt(rader, namn, 'besked', f"'{bid}'")
        k['besked'] = bid
    if not infort:
        return 0
    ny = '\n'.join(rader)
    yaml.safe_load(ny)  # stoppar om filen inte längre går att läsa
    if not torr:
        KORNINGAR.write_text(ny, encoding='utf-8')
    print('\n'.join(infort))
    return 0


if __name__ == '__main__':
    sys.exit(main('--torr' in sys.argv[1:]))
