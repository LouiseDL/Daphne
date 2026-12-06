#!/usr/bin/env python3
"""Rapportcallens transkript: Quartrs färdiga transkript (read_transcript, sparat som JSON) → transkript/ÅÅÅÅ/<rapportens id>.md.

  python3 scripts/transkript.py --rapport 2026-12-03-veeva-q3-2026 --bolag veeva --period 'Q3 2026' \
      --namn 'Veeva Systems' --hela /tmp/hela.json [--fragor /tmp/fragor.json]

--hela är svaret från read_transcript för hela callet, --fragor samma anrop med section "qna" (delar texten i
Anföranden och Frågestund; utan den står allt under Callet). Filen skrivs en gång: ett transkript som finns skrivs inte
om (markeringarna i texten ska hitta tillbaka), och livetexten (isLive) sparas aldrig – talarna heter då bara 1, 2, 3.
Fälten och reglerna i transkript/_om-transkript.md.
"""
import argparse
import datetime as dt
import json
import re
import sys
from pathlib import Path
from zoneinfo import ZoneInfo

ROT = Path(__file__).resolve().parent.parent
UT = ROT / 'transkript'
RAPPORT_RE = re.compile(r'(\d{4})-\d{2}-\d{2}-[a-z0-9][a-z0-9-]*')
BOLAG_RE = re.compile(r'[a-z0-9][a-z0-9-]*')


def klocka(sek: float) -> str:
    """Tiden in i callet: 2:47 eller 1:02:47."""
    s = int(sek or 0)
    h, m, s = s // 3600, (s % 3600) // 60, s % 60
    return f'{h}:{m:02d}:{s:02d}' if h else f'{m}:{s:02d}'


def text_md(t: str) -> str:
    """Stycket som Markdown utan att något i det blir formatering (”press *1 … *1” blir annars kursivt)."""
    t = re.sub(r'\s+', ' ', str(t or '')).strip()
    t = re.sub(r'([\\*_`\[\]<>|~])', r'\\\1', t)
    return re.sub(r'^(\s*)([#+\-]|\d+[.)])(\s)', r'\1\\\2\3', t)


def yaml_str(s: str) -> str:
    return "'" + str(s).replace("'", "''") + "'"


def stycken(svar: dict) -> list[dict]:
    return [p for p in (svar.get('paragraphs') or []) if str(p.get('text') or '').strip()]


def nyckel(p: dict):
    return p.get('paragraphId') or round(float(p.get('start') or 0), 1)


def del_md(ps: list[dict]) -> str:
    """Talaren på en egen rad när den byter – namn, roll och tiden som länk till stället i Quartrs inspelning."""
    ut, forra = [], None
    for p in ps:
        namn = str(p.get('speakerName') or 'Okänd talare').strip()
        roll = str(p.get('speakerRole') or '').strip()
        if (namn, roll) != forra:
            tid = klocka(p.get('start'))
            lank = f'[{tid}]({p["url"]})' if p.get('url') else tid
            ut.append(f'**{text_md(namn)}**{", " + text_md(roll) if roll else ""} · {lank}')
            forra = (namn, roll)
        ut.append(text_md(p['text']))
    return '\n\n'.join(ut)


def main() -> int:
    a = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    a.add_argument('--rapport', required=True, help='rapportsidans id, t.ex. 2026-12-03-veeva-q3-2026')
    a.add_argument('--bolag', required=True)
    a.add_argument('--period', required=True, help="som i rapportkalendern, t.ex. 'Q3 2026'")
    a.add_argument('--namn', required=True, help='bolagets namn i rubriken')
    a.add_argument('--hela', required=True, type=Path)
    a.add_argument('--fragor', type=Path)
    a.add_argument('--datum', help='callets dag (ÅÅÅÅ-MM-DD); annars dagen i rapportens id')
    a.add_argument('--slag', default='rapportcall', choices=['rapportcall', 'kapitalmarknadsdag', 'konferens', 'forvarv', 'uppdatering', 'ovrigt'],
                   help='rapportcallet (förval) eller en annan händelse hos Quartr; då är --period händelsens namn')
    x = a.parse_args()

    m = RAPPORT_RE.fullmatch(x.rapport)
    if not m or not BOLAG_RE.fullmatch(x.bolag):
        print('rapport ska vara <dag>-<bolag>-<period> och bolag bolagets id', file=sys.stderr)
        return 2
    fil = UT / m.group(1) / f'{x.rapport}.md'
    if fil.exists():
        print(f'{fil.relative_to(ROT)} finns redan – ett sparat transkript skrivs inte om', file=sys.stderr)
        return 1
    hela = json.loads(x.hela.read_text(encoding='utf-8'))
    if hela.get('isLive'):
        print('callet pågår (isLive) – transkriptet sparas först när Quartrs färdiga version finns', file=sys.stderr)
        return 1
    alla = stycken(hela)
    if not alla:
        print('transkriptet har inga stycken', file=sys.stderr)
        return 1
    if any(not str(p.get('speakerName') or '').strip() or str(p.get('speakerName')).strip().isdigit() for p in alla):
        print('talarna saknar namn – det är livetexten, inte den färdiga versionen; försök senare', file=sys.stderr)
        return 1

    fragor = stycken(json.loads(x.fragor.read_text(encoding='utf-8'))) if x.fragor else []
    start = None
    if fragor:
        forsta = nyckel(fragor[0])
        start = next((i for i, p in enumerate(alla) if nyckel(p) == forsta), None)
    if start:
        kropp = f'## Anföranden\n\n{del_md(alla[:start])}\n\n## Frågestund\n\n{del_md(alla[start:])}'
    elif start == 0:
        kropp = f'## Frågestund\n\n{del_md(alla)}'
    else:
        kropp = f'## Callet\n\n{del_md(alla)}'

    talare, sedda = [], set()
    for p in alla:
        t = (str(p.get('speakerName')).strip(), str(p.get('speakerRole') or '').strip())
        if t not in sedda:
            sedda.add(t)
            talare.append(t)
    event = hela.get('eventId')
    nu = dt.datetime.now(ZoneInfo('Europe/Stockholm')).replace(microsecond=0).isoformat()
    huvud = [
        '---',
        f'rapport: {x.rapport}',
        f'bolag: {x.bolag}',
        f'period: {yaml_str(x.period)}',
        f'slag: {x.slag}',
        f'titel: {yaml_str(f"{x.namn} – rapportcallet {x.period}" if x.slag == "rapportcall" else f"{x.namn} – {x.period}")}',
        f'datum: {x.datum or x.rapport[:10]}',
        'kalla: Quartr',
        f'url: https://web.quartr.com/m/events/{event}',
        f'quartr_event: {event}',
        f"hamtad: '{nu}'",
        f'minuter: {round(float(alla[-1].get("end") or alla[-1].get("start") or 0) / 60)}',
        f'stycken: {len(alla)}',
        f'fragestund: {"true" if start is not None else "false"}',
        'talare:',
        *[f'  - {{ namn: {yaml_str(n)}, roll: {yaml_str(r)} }}' for n, r in talare],
        '---',
    ]
    fil.parent.mkdir(parents=True, exist_ok=True)
    fil.write_text('\n'.join(huvud) + '\n' + kropp + '\n', encoding='utf-8')
    print(f'{fil.relative_to(ROT)}: {len(alla)} stycken, {len(talare)} talare')
    return 0


if __name__ == '__main__':
    sys.exit(main())
