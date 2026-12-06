#!/usr/bin/env python3
"""Kompletterar kurshistoriken i kurser/ med stängningskurser ur Yahoo Finance för bolag och index som
kursjobbet (Börsdata) inte hämtar. Inställningarna står i scripts/kurser_komplettera.yaml.

- Bara befintliga kursfiler (handelsdagar på Stockholmsbörsen) kompletteras; inga nya filer skapas.
- En post som redan står i filen – kursjobbets eller morgonbriefens – skrivs aldrig över.
- Index sparas som "<namn> <VALUTA>" (t.ex. "Euro Stoxx 50 EUR"); sajten räknar om till kronor med filens valutor.
- Bolag på en börs som var stängd en dag får ingen post den dagen.

Miljövariabler: FRAN, TILL (ÅÅÅÅ-MM-DD, annars ur inställningarna), PROVKORNING=true (hämtar och visar, sparar
inget), BARA=id1,id2 (bara de här bolagen/indexen).
"""
import datetime as dt
import json
import os
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

import yaml

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kurser_borsdata import skriv_kursfil, runda  # noqa: E402  samma filformat som kursjobbet

ROT = Path(__file__).resolve().parent.parent
KURSER = ROT / 'kurser'
INST = ROT / 'scripts' / 'kurser_komplettera.yaml'
PROV = os.environ.get('PROVKORNING', '').strip().lower() in ('1', 'true', 'ja', 'yes')
UA = 'Mozilla/5.0 (X11; Linux x86_64) noterat-kurshistorik'


RADER = []


def logg(s=''):
    print(s, flush=True)
    RADER.append(s)
    sammanfattning = os.environ.get('GITHUB_STEP_SUMMARY')
    if sammanfattning:
        with open(sammanfattning, 'a', encoding='utf-8') as f:
            f.write(s + '\n')


def utdata(nyckel, varde):
    p = os.environ.get('GITHUB_OUTPUT')
    if p:
        with open(p, 'a', encoding='utf-8') as f:
            f.write(f'{nyckel}={varde}\n')


def yahoo(ticker, fran, till):
    """{datum: stängning}, valutan ur Yahoo."""
    p1 = int(dt.datetime.combine(fran - dt.timedelta(days=3), dt.time(), dt.timezone.utc).timestamp())
    p2 = int(dt.datetime.combine(till + dt.timedelta(days=3), dt.time(), dt.timezone.utc).timestamp())
    url = (f'https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(ticker)}'
           f'?period1={p1}&period2={p2}&interval=1d&events=div%2Csplit')
    for forsok in range(3):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'application/json'})
            with urllib.request.urlopen(req, timeout=60) as r:
                d = json.loads(r.read().decode('utf-8'))
            break
        except Exception as e:  # noqa: BLE001
            if forsok == 2:
                raise
            time.sleep(5 * (forsok + 1))
    res = (d.get('chart') or {}).get('result') or []
    if not res:
        raise ValueError(f'inget svar ({(d.get("chart") or {}).get("error")})')
    res = res[0]
    meta = res.get('meta') or {}
    off = int(meta.get('gmtoffset') or 0)
    ts = res.get('timestamp') or []
    stang = ((res.get('indicators') or {}).get('quote') or [{}])[0].get('close') or []
    serie = {}
    for t, c in zip(ts, stang):
        if c is None:
            continue
        dag = dt.datetime.fromtimestamp(t + off, dt.timezone.utc).date()
        if fran <= dag <= till:
            serie[dag.isoformat()] = float(c)
    valuta = str(meta.get('currency') or '')
    return serie, ('GBX' if valuta in ('GBp', 'GBX') else valuta.upper())


def main():
    inst = yaml.safe_load(INST.read_text(encoding='utf-8')) or {}
    fran = dt.date.fromisoformat(os.environ.get('FRAN') or str(inst['fran']))
    till = dt.date.fromisoformat(os.environ.get('TILL') or str(inst['till']))
    bara = {x.strip() for x in os.environ.get('BARA', '').split(',') if x.strip()}
    logg(f'## Kurshistorik ur Yahoo Finance {fran}–{till}' + (' – provkörning, inget sparas' if PROV else ''))

    serier, fel = {}, []
    for bid, info in (inst.get('instrument') or {}).items():
        if bara and bid not in bara:
            continue
        try:
            s, v = yahoo(info['yahoo'], fran, till)
            serier[('kurs', bid)] = (s, info.get('valuta') or v, info['yahoo'])
            logg(f'- {bid} ({info["yahoo"]}, {v}): {len(s)} dagar' + (f', {min(s)}–{max(s)}' if s else ''))
        except Exception as e:  # noqa: BLE001
            fel.append(f'{bid} ({info["yahoo"]}): {e}')
    for namn, info in (inst.get('index') or {}).items():
        if bara and namn not in bara:
            continue
        try:
            s, v = yahoo(info['yahoo'], fran, till)
            valuta = info.get('valuta') or v or 'EUR'
            serier[('index', f'{namn} {valuta}')] = (s, valuta, info['yahoo'])
            logg(f'- index {namn} ({info["yahoo"]}, {valuta}): {len(s)} dagar')
        except Exception as e:  # noqa: BLE001
            fel.append(f'index {namn} ({info["yahoo"]}): {e}')

    filer = sorted(p for p in KURSER.glob('*.yaml') if fran.isoformat() <= p.stem <= till.isoformat())
    nya, andrade = 0, 0
    for p in filer:
        d = yaml.safe_load(p.read_text(encoding='utf-8')) or {}
        d['datum'] = str(d.get('datum') or p.stem)
        kurser = d.setdefault('kurser', {}) or {}
        index = d.get('index') or {}
        tillagda = []
        for (slag, nyckel), (s, valuta, tick) in serier.items():
            c = s.get(p.stem)
            if c is None:
                continue
            if slag == 'kurs':
                if nyckel in kurser:
                    continue
                kurser[nyckel] = runda(c, 4) if valuta == 'SEK' else {'kurs': runda(c, 4), 'valuta': valuta}
            else:
                if nyckel in index:
                    continue
                index[nyckel] = runda(c, 2)
            tillagda.append(nyckel)
        if not tillagda:
            continue
        d['kurser'], d['index'] = kurser, index
        tillagg = (f'Kompletterat ur Yahoo Finance (scripts/kurser_komplettera.py, '
                   f'{dt.date.today().isoformat()}): {", ".join(tillagda)}.')
        d['kalla'] = (str(d.get('kalla') or '').rstrip() + ' ' + tillagg).strip()
        nya += len(tillagda)
        andrade += 1
        if not PROV:
            skriv_kursfil(p, d)

    for f in fel:
        logg(f'- Hämtades inte: {f}')
    logg(f'- {nya} poster i {andrade} kursfiler' + (' (provkörning)' if PROV else ''))
    print('::notice title=Kurshistorik::' + '%0A'.join(r.replace('%', '%25') for r in RADER), flush=True)
    utdata('andrat', 'true' if andrade and not PROV else 'false')
    utdata('meddelande', f'Kurshistorik {fran}–{till} ur Yahoo Finance: {nya} poster i {andrade} filer')


if __name__ == '__main__':
    main()
