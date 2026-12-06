"""Startar arbetsflödet Presentationsbilder (.github/workflows/presentationsbilder.yml), väntar och skriver ut svaret –
för förstudiens och djupdykningens bilder ur källorna (prompter/forstudie.md och prompter/djupdykning.md, avsnittet
"Bilder ur källorna"). Körs från repots rot:

    python3 scripts/presentationsbilder_kor.py <pdf-adress> <förstudiens id>              # listar sidorna
    python3 scripts/presentationsbilder_kor.py <pdf-adress> <förstudiens id> 3,7,12       # sparar sidorna
        --namn cmd           början av filnamnen (standard presentation) – vilken källa sidorna kommer ur
        --mapp djupdykning   till djupdykningen: bilderna i public/bilder/djupdykning/<id>/ (standard forstudie)
        --prov               ritar sidorna men sparar inget

Varje sparad sida blir public/bilder/<mapp>/<id>/<namn>-s<sida>.jpg (bilden, som studien länkar) och
<namn>-s<sida>.pdf (originalsidan med texten, som sajten visar i stället för bilden), committade av arbetsflödet;
skriptet hämtar dem sedan med git pull --rebase --autostash. Är adressen en webbsida listar jobbet PDF-länkarna på den.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import re
import subprocess
import sys
import time

def _repo():
    import os
    if os.environ.get('GITHUB_REPOSITORY'):
        return os.environ['GITHUB_REPOSITORY']
    try:
        import yaml
        from pathlib import Path
        return (yaml.safe_load((Path(__file__).resolve().parent.parent / 'sajt.yaml').read_text(encoding='utf-8')) or {}).get('github') or ''
    except Exception:
        return ''
REPO = _repo()  # repot ur sajt.yaml (github)
FLODE = 'presentationsbilder.yml'


def gh(*args: str) -> str:
    r = subprocess.run(['gh', *args], capture_output=True, text=True)
    if r.returncode:
        sys.exit(f'gh {" ".join(args[:2])}: {(r.stderr or r.stdout).strip()}')
    return r.stdout


def korningens_namn(fid: str, sidor: str, mapp: str) -> str:
    """Samma som run-name i arbetsflödet – så hittas rätt körning också när två studier går samtidigt."""
    return f'Presentationsbilder {mapp} {fid}' + (f' – sidorna {sidor}' if sidor else ' – innehåll')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('url')
    ap.add_argument('id', help='studiens id, ÅÅÅÅ-MM-DD-<bolag>')
    ap.add_argument('sidor', nargs='?', default='', help='sidorna att spara, t.ex. 3,7,12 (högst 8)')
    ap.add_argument('--namn', default='presentation')
    ap.add_argument('--mapp', default='forstudie', choices=('forstudie', 'djupdykning', 'analysdatabank'), help='bildmappen: forstudie (standard), djupdykning eller analysdatabank')
    ap.add_argument('--prov', action='store_true')
    a = ap.parse_args()
    sidor = re.sub(r'\s+', '', a.sidor)
    if not re.fullmatch(r'\d{4}-\d{2}-\d{2}-[a-z0-9][a-z0-9-]*', a.id):
        sys.exit('Studiens id ska vara ÅÅÅÅ-MM-DD-<bolag>.')
    if sidor and not re.fullmatch(r'\d+(,\d+)*', sidor):
        sys.exit('Sidorna ska vara nummer avdelade med komma, t.ex. 3,7,12.')

    titel = korningens_namn(a.id, sidor, a.mapp)
    start = dt.datetime.now(dt.timezone.utc) - dt.timedelta(seconds=30)
    # REST-anropen direkt: gh workflow run och gh run använder GraphQL, som inte går att nå från Claudes sessioner.
    gh('api', '-X', 'POST', f'repos/{REPO}/actions/workflows/{FLODE}/dispatches', '-f', 'ref=main',
       '-f', f'inputs[url]={a.url}', '-f', f'inputs[id]={a.id}', '-f', f'inputs[mapp]={a.mapp}', '-f', f'inputs[sidor]={sidor}', '-f', f'inputs[namn]={a.namn}',
       '-F', f'inputs[provkorning]={"true" if a.prov else "false"}')

    korning = None
    for _ in range(40):
        time.sleep(5)
        lista = json.loads(gh('api', f'repos/{REPO}/actions/workflows/{FLODE}/runs?event=workflow_dispatch&per_page=20'))
        for r in lista.get('workflow_runs', []):
            skapad = dt.datetime.fromisoformat(r['created_at'].replace('Z', '+00:00'))
            if r.get('display_title') == titel and skapad >= start:
                korning = r['id']
                break
        if korning:
            break
    if not korning:
        sys.exit(f'Hittade inte körningen "{titel}" – se https://github.com/{REPO}/actions/workflows/{FLODE}')
    print(f'Körning {korning}: https://github.com/{REPO}/actions/runs/{korning}', flush=True)

    for _ in range(150):
        v = json.loads(gh('api', f'repos/{REPO}/actions/runs/{korning}'))
        if v.get('status') == 'completed':
            break
        time.sleep(6)
    else:
        sys.exit('Körningen blev inte klar på 15 minuter – se länken ovan.')
    jobb = json.loads(gh('api', f'repos/{REPO}/actions/runs/{korning}/jobs')).get('jobs', [])

    notiser = []
    for j in jobb:
        for n in json.loads(gh('api', f'repos/{REPO}/check-runs/{j["id"]}/annotations') or '[]'):
            if (n.get('title') or '').startswith('Presentationsbilder'):
                notiser.append(n)

    def ordning(n):
        m = re.search(r'(\d+)/\d+', n.get('title') or '')
        return int(m.group(1)) if m else 0

    for n in sorted(notiser, key=ordning):
        print(n.get('message', ''))
    if not notiser:
        print('(inga notiser – se länken ovan)')
    print(f'Slutsats: {v.get("conclusion")}')
    if sidor and not a.prov and v.get('conclusion') == 'success':
        r = subprocess.run(['git', 'pull', '--rebase', '--autostash', '--quiet'], capture_output=True, text=True)
        print('Bilderna hämtade med git pull --rebase.' if r.returncode == 0
              else f'git pull --rebase misslyckades ({(r.stderr or r.stdout).strip()}) – kör det igen innan bilderna används.')
    sys.exit(0 if v.get('conclusion') == 'success' else 1)


if __name__ == '__main__':
    main()
