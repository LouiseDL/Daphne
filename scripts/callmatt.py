#!/usr/bin/env python3
"""Tre mått på hur ledningen svarar i ett rapportcall – räknade, inte bedömda. Rapportläsningen ställer dem mot
bolagets egna tidigare call (callhistorik/<bolag>.md); ett enskilt tal säger lite, förändringen mot bolagets vana mer.

  python3 scripts/callmatt.py transkript/2026/2026-12-03-veeva-q3-2026.md       # ett sparat transkript
  python3 scripts/callmatt.py --json /tmp/hela.json [--fragor /tmp/fragor.json]  # Quartrs svar (ett äldre call)

Måtten gäller ledningens svar i frågestunden (hela callet när det inte är delat):
  svarslangd  medianen ord per svar
  forbehall   förbehållsord per tusen ord (listan nedan – engelska och svenska)
  konkret     andelen meningar med ett tal i (siffror, procent, belopp)
och dessutom antal frågeställare och antal svar. Talare med rollen Analyst eller Operator räknas inte som ledning.
Saknar transkriptet talarnas roller går måtten inte att räkna – skriptet säger det i stället för att gissa.
Reglerna i callhistorik/_om-callhistorik.md.
"""
import argparse
import json
import re
import statistics
import sys
from pathlib import Path

FORBEHALL = [
    # engelska
    'may', 'might', 'could', 'possibly', 'perhaps', 'maybe', 'roughly', 'approximately', 'somewhat', 'likely', 'unlikely',
    'probably', 'potentially', 'hopefully', 'uncertain', 'uncertainty', 'depends', 'depending', 'assume', 'assuming',
    'i think', 'i guess', 'i believe', 'we believe', 'we think', 'we hope', 'sort of', 'kind of', 'too early', 'hard to say',
    'difficult to say', 'not sure', 'we will see', "we'll see", 'remains to be seen', 'in general', 'over time',
    # svenska
    'kanske', 'möjligen', 'eventuellt', 'troligen', 'sannolikt', 'ungefär', 'cirka', 'i princip', 'i stort sett', 'beror på',
    'svårt att säga', 'för tidigt', 'vi tror', 'jag tror', 'vi hoppas', 'vi får se', 'osäkert', 'osäkerhet', 'på sikt',
]
EJ_LEDNING = re.compile(r'analyst|analytiker|operator|operatör|moderator', re.I)
TALARE = re.compile(r'^\*\*(.+?)\*\*(?:, (.*?))? · ')
TAL = re.compile(r'\d')


def ur_markdown(text: str):
    """(turer, delat): turer = [(namn, roll, text, i_fragestunden)] ur ett sparat transkript (scripts/transkript.py)."""
    kropp = text.split('\n---\n', 1)[1] if text.startswith('---') else text
    turer, nu, fraga, delat = [], None, False, '## Frågestund' in kropp
    for rad in kropp.splitlines():
        rad = rad.strip()
        if rad.startswith('## '):
            fraga = rad.startswith('## Frågestund') or not delat
            continue
        m = TALARE.match(rad)
        if m:
            nu = [m.group(1).replace('\\', ''), (m.group(2) or '').replace('\\', ''), [], fraga]
            turer.append(nu)
        elif rad and nu:
            nu[2].append(rad.replace('\\', ''))
    return [(n, r, ' '.join(t), f) for n, r, t, f in turer], delat


def ur_json(hela: dict, fragor: dict | None):
    ps = [p for p in hela.get('paragraphs') or [] if str(p.get('text') or '').strip()]
    start = None
    if fragor and fragor.get('paragraphs'):
        f0 = fragor['paragraphs'][0]
        nyckel = lambda p: p.get('paragraphId') or round(float(p.get('start') or 0), 1)
        start = next((i for i, p in enumerate(ps) if nyckel(p) == nyckel(f0)), None)
    turer = []
    for i, p in enumerate(ps):
        t = (str(p.get('speakerName') or '').strip(), str(p.get('speakerRole') or '').strip())
        fraga = start is None or i >= start
        if turer and (turer[-1][0], turer[-1][1]) == t and turer[-1][3] == fraga:
            turer[-1][2].append(str(p['text']))
        else:
            turer.append([t[0], t[1], [str(p['text'])], fraga])
    return [(n, r, ' '.join(t), f) for n, r, t, f in turer], start is not None


def matt(turer, delat):
    if not turer or not any(r for _, r, _, _ in turer):
        return {'fel': 'talarnas roller saknas – måtten går inte att räkna'}
    svar = [t for n, r, t, f in turer if f and r and not EJ_LEDNING.search(r)]
    fragare = {n for n, r, _, f in turer if f and re.search(r'analyst|analytiker', r, re.I)}
    if len(svar) < 5:
        return {'fel': f'för få svar från ledningen ({len(svar)}) – måtten räknas inte'}
    allt = ' '.join(svar).lower()
    ord_ = re.findall(r"[a-zåäöéü'’-]+", allt)
    traffar = sum(len(re.findall(r'(?<![a-zåäö])' + re.escape(f) + r'(?![a-zåäö])', allt)) for f in FORBEHALL)
    meningar = [m for m in re.split(r'(?<=[.!?])\s+', ' '.join(svar)) if len(m.split()) >= 4]
    return {
        'fragestund_delad': delat,
        'svar': len(svar),
        'fragestallare': len(fragare),
        'ord_ledningen': len(ord_),
        'svarslangd': round(statistics.median(len(t.split()) for t in svar)),
        'forbehall': round(1000 * traffar / max(1, len(ord_)), 1),
        'konkret': round(100 * sum(1 for m in meningar if TAL.search(m)) / max(1, len(meningar))),
    }


def main() -> int:
    a = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    a.add_argument('fil', nargs='?', type=Path, help='ett sparat transkript i transkript/')
    a.add_argument('--json', type=Path, help='svaret från read_transcript (hela callet)')
    a.add_argument('--fragor', type=Path, help='samma anrop med section "qna"')
    x = a.parse_args()
    if x.json:
        turer, delat = ur_json(json.loads(x.json.read_text(encoding='utf-8')), json.loads(x.fragor.read_text(encoding='utf-8')) if x.fragor else None)
    elif x.fil:
        turer, delat = ur_markdown(x.fil.read_text(encoding='utf-8'))
    else:
        a.error('ange ett sparat transkript eller --json')
    print(json.dumps(matt(turer, delat), ensure_ascii=False))
    return 0


if __name__ == '__main__':
    sys.exit(main())
