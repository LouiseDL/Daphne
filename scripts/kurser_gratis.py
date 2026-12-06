#!/usr/bin/env python3
"""Kursjobbet utan Börsdata: stängningskurser ur Yahoo Finance och valutor ur ECB – gratis, utan nyckel.

Används av arbetsflödet Kurser när hemligheten BORSDATA_API_KEY saknas (sedan 6 december 2026, mallen). Skriver
kurser/ÅÅÅÅ-MM-DD.yaml i samma format som Börsdata-jobbet (scripts/kurser_borsdata.py, skriv_kursfil):

- innehaven i alla portföljfiler i portfolj/ som inte är sålda, med `ticker` som Yahoo-ticker (TSM, IBE.MC, 8630.T);
- jämförelseindexet MSCI ACWI som "MSCI ACWI USD" – ETF:en iShares MSCI ACWI (ACWI) som närmevärde, eftersom
  MSCI:s egen serie inte finns gratis; sajten räknar om till kronor med filens USD-kurs;
- valutorna i kronor per enhet ur ECB:s referenskurser samma dag (eller närmast före).

En post som redan står i en kursfil – morgonbriefens eller ett tidigare jobbs – skrivs aldrig över. Hämtar de
senaste sju dagarna (fångar en missad körning) eller FRAN–TILL. Yahoo Finance är gratis men inofficiellt: kurserna
stämmer nästan alltid, men en enstaka dag kan saknas eller rättas i efterhand. Med Börsdata blir det exakt.

Miljövariabler: FRAN, TILL (ÅÅÅÅ-MM-DD), PROVKORNING=true (hämtar och visar, sparar inget).
"""
import datetime as dt
import os
import sys
from pathlib import Path

import yaml

sys.path.insert(0, str(Path(__file__).resolve().parent))
import kurser_borsdata as kb  # noqa: E402  samma filformat och ECB-läsning som Börsdata-jobbet
from kurser_komplettera import yahoo  # noqa: E402

ROT = Path(__file__).resolve().parent.parent
KURSER = ROT / 'kurser'
PORTFOLJ = ROT / 'portfolj'
PROV = os.environ.get('PROVKORNING', '').strip().lower() in ('1', 'true', 'ja', 'yes')
INDEX = {'MSCI ACWI USD': 'ACWI'}  # namn i kursfilen: Yahoo-ticker (närmevärde)
kb.VALUTOR = ['EUR', 'USD', 'GBP', 'CHF', 'CAD', 'JPY', 'DKK', 'NOK', 'HKD', 'KRW', 'AUD', 'BRL', 'INR', 'SGD', 'CNY']

RADER = []


def logg(s=''):
    print(s, flush=True)
    RADER.append(s)
    p = os.environ.get('GITHUB_STEP_SUMMARY')
    if p:
        with open(p, 'a', encoding='utf-8') as f:
            f.write(s + '\n')


def utdata(nyckel, varde):
    p = os.environ.get('GITHUB_OUTPUT')
    if p:
        with open(p, 'a', encoding='utf-8') as f:
            f.write(f'{nyckel}={varde}\n')


def innehav():
    """{id: ticker} för alla innehav som inte är sålda, i alla portföljfiler."""
    ut = {}
    for p in sorted(PORTFOLJ.glob('*.yaml')):
        d = yaml.safe_load(p.read_text(encoding='utf-8')) or {}
        if d.get('avslutad'):
            continue
        for r in d.get('innehav') or []:
            if r.get('salt') or not r.get('ticker') or not r.get('id'):
                continue
            ut.setdefault(str(r['id']), str(r['ticker']).strip())
    return ut


def main():
    idag = dt.date.today()
    till = dt.date.fromisoformat(os.environ['TILL']) if os.environ.get('TILL', '').strip() else idag - dt.timedelta(days=1 if dt.datetime.now().hour < 18 else 0)
    fran = dt.date.fromisoformat(os.environ['FRAN']) if os.environ.get('FRAN', '').strip() else till - dt.timedelta(days=7)
    logg(f'## Kurser ur Yahoo Finance och ECB {fran}–{till}' + (' – provkörning, inget sparas' if PROV else ''))

    poster = innehav()
    serier, fel = {}, []
    for bid, tick in poster.items():
        try:
            s, valuta = yahoo(tick, fran, till)
            serier[('kurs', bid)] = (s, valuta)
        except Exception as e:  # noqa: BLE001
            fel.append(f'{bid} ({tick}): {e}')
    for namn, tick in INDEX.items():
        try:
            s, _ = yahoo(tick, fran, till)
            serier[('index', namn)] = (s, 'USD')
        except Exception as e:  # noqa: BLE001
            fel.append(f'index {namn} ({tick}): {e}')

    try:
        ecb = kb.ecb_tabell()
    except Exception as e:  # noqa: BLE001
        ecb = {}
        fel.append(f'ECB: {e}')

    dagar = sorted({d for (s, _) in serier.values() for d in s if dt.date.fromisoformat(d).weekday() < 5})
    nya, filer = 0, 0
    for dag in dagar:
        p = KURSER / f'{dag}.yaml'
        d = (yaml.safe_load(p.read_text(encoding='utf-8')) or {}) if p.exists() else {}
        d['datum'] = dag
        kurser = d.get('kurser') or {}
        index = d.get('index') or {}
        tillagda = []
        for (slag, nyckel), (s, valuta) in serier.items():
            c = s.get(dag)
            if c is None:
                continue
            if slag == 'kurs':
                if nyckel in kurser:
                    continue
                kurser[nyckel] = kb.runda(c, 4) if valuta == 'SEK' else {'kurs': kb.runda(c, 4), 'valuta': valuta}
            else:
                if nyckel in index:
                    continue
                index[nyckel] = kb.runda(c, 2)
            tillagda.append(nyckel)
        if not tillagda:
            continue
        ecb_dag, valutor = kb.ecb_for(ecb, dt.date.fromisoformat(dag)) if ecb else (None, {})
        d['valutor'] = {**valutor, **(d.get('valutor') or {})}
        d['kurser'], d['index'] = kurser, index
        tillagg = (f'Yahoo Finance (gratis, scripts/kurser_gratis.py, {idag.isoformat()}): {len(tillagda)} poster'
                   f'; MSCI ACWI USD = ETF:en ACWI som närmevärde. ECB: valutorna {ecb_dag or "saknas"}.')
        d['kalla'] = (str(d.get('kalla') or '').rstrip() + ' ' + tillagg).strip()
        nya += len(tillagda)
        filer += 1
        logg(f'- {dag}: {len(tillagda)} poster')
        if not PROV:
            KURSER.mkdir(exist_ok=True)
            kb.skriv_kursfil(p, d)

    for f in fel:
        logg(f'- Hämtades inte: {f}')
    logg(f'- {nya} poster i {filer} kursfiler av {len(poster)} innehav' + (' (provkörning)' if PROV else ''))
    utdata('andrat', 'true' if filer and not PROV else 'false')
    utdata('meddelande', f'Kurser {till} ur Yahoo Finance och ECB: {nya} poster i {filer} filer')


if __name__ == '__main__':
    main()
