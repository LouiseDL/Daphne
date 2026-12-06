#!/usr/bin/env python3
"""Bevakningslistan som den gäller nu – startlistan (bevakningslista/lista.yaml) med ägarens inlägg i dagboken ovanpå
(typ bevakningslista; det senaste per bolag gäller, borttagen tar bort). Samma regler som src/lib/bevakningslista.ts.

Används av kursjobbet (scripts/kurser_borsdata.py, delen bevakningslista) och av morgonbriefen:

    python3 scripts/bevakningslista.py            # listan per innehav och index, ◆ = följ noga (för briefen)
    python3 scripts/bevakningslista.py --json     # samma sak som JSON
    python3 scripts/bevakningslista.py --noga     # bara bolagen som följs noga

Bolag som ägs i någon portfölj står inte på listan (de följs redan). Läser bara."""
import argparse
import json
import re
import sys
from pathlib import Path

import yaml

ROT = Path(__file__).resolve().parent.parent
ROLL = {'peer': 'peer', 'kund': 'kund', 'leverantor': 'leverantör', 'index': 'indextung', 'tema': 'tema', 'mote': 'möte', 'lage': 'väntar på läge'}


def _frontmatter(text):
    if not text.startswith('---'):
        return {}, text
    delar = text.split('---', 2)
    if len(delar) < 3:
        return {}, text
    try:
        return yaml.safe_load(delar[1]) or {}, delar[2]
    except yaml.YAMLError:
        return {}, text


def innehav(rot=ROT):
    """{id: namn} för innehaven som inte är sålda, i båda portföljerna."""
    ut = {}
    for f in sorted((rot / 'portfolj').glob('*.yaml')):
        d = yaml.safe_load(f.read_text(encoding='utf-8')) or {}
        rader = d.get('innehav') if isinstance(d, dict) else None
        if rader is None and isinstance(d, dict):
            rader = next((v for v in d.values() if isinstance(v, list)), [])
        for r in rader or []:
            if isinstance(r, dict) and r.get('id') and not r.get('salt'):
                ut.setdefault(r['id'], r.get('bolag') or r['id'])
    return ut


def lista(rot=ROT, med_borttagna=False, med_innehav=False):
    """Bolagen på listan: [{id, namn, roll, till, niva, ticker, varfor, utkast, borttagen, innehav}], i namnordning."""
    start = yaml.safe_load((rot / 'bevakningslista' / 'lista.yaml').read_text(encoding='utf-8')) or {}
    rader = {r['id']: dict(r) for r in start.get('bolag') or [] if isinstance(r, dict) and r.get('id')}
    inlagg = []
    for p in sorted((rot / 'dagbok').rglob('[0-9]*.md')):
        d, kropp = _frontmatter(p.read_text(encoding='utf-8'))
        if d.get('typ') != 'bevakningslista' or not d.get('bolag'):
            continue
        inlagg.append((str(d.get('datum') or ''), str(d.get('skriven') or ''), p.name, d, kropp.strip()))
    inlagg.sort(key=lambda x: (x[0], x[1], x[2]))
    per = {}
    for *_, d, kropp in inlagg:
        per.setdefault(str(d['bolag'][0]), []).append((d, kropp))
    agda = innehav(rot)
    ut = []
    for bid in sorted(set(rader) | set(per)):
        rad = rader.get(bid) or {}
        egna = per.get(bid) or []
        senaste = egna[-1][0] if egna else {}

        def sist(k):
            for d, _ in reversed(egna):
                if d.get(k) not in (None, ''):
                    return d[k]
            return rad.get(k)

        till_post = next((d for d, _ in reversed(egna) if not d.get('borttagen') and d.get('roll')), None)
        varfor = next((re.sub(r'\s+', ' ', k) for d, k in reversed(egna) if not d.get('utan_ord') and not d.get('borttagen') and k), None) or rad.get('varfor')
        b = {
            'id': bid,
            'namn': sist('namn') or bid,
            'roll': sist('roll') or 'mote',
            'till': list((till_post or {}).get('till') or []) if till_post else list(rad.get('till') or []),
            'niva': sist('niva') or 'folj',
            'ticker': sist('ticker'),
            'varfor': varfor,
            'utkast': not egna and not rad.get('varfor'),
            'not': rad.get('not'),
            'borttagen': bool(senaste.get('borttagen')),
            'innehav': bid in agda,
        }
        if (b['borttagen'] and not med_borttagna) or (b['innehav'] and not med_innehav):
            continue
        ut.append(b)
    return sorted(ut, key=lambda b: b['namn'].lower())


_SVENSKA = {'å': 'a', 'ä': 'a', 'ö': 'o', 'é': 'e', 'ü': 'u'}


def list_id(namn):
    """Bolagets id på analyslistan för ett namn – samma regel som listId i src/lib/analyslista.ts."""
    s = re.sub(r'[åäöéü]', lambda m: _SVENSKA[m.group(0)], str(namn).lower())
    return re.sub(r'^-+|-+$', '', re.sub(r'[^a-z0-9]+', '-', s))[:40]


def analyslistan(rot=ROT, tickrar=None):
    """Bolagen på analyslistan nu – på listan eller i Djupanalys – som inte är innehav: [{id, namn, ticker}].

    Steget är det senaste inlägget med ett steg (pipeline i dagboken; flyttar och raderingar räknas). Tickern är den
    senaste i bolagets inlägg (fältet ticker) och annars den under analyslista i scripts/kurser_borsdata.yaml (tickrar,
    {id: {yahoo: 'TICKER'}}). Kursjobbet hämtar siffrorna för dem med en ticker till bevakning/data/bevakningslista.yaml
    (delen bevakningslista) – sidan Analyslistan visar dem i tabellen. Läser bara."""
    alla_innehav = set()
    for f in sorted((rot / 'portfolj').glob('*.yaml')):
        d = yaml.safe_load(f.read_text(encoding='utf-8')) or {}
        rader = d.get('innehav') if isinstance(d, dict) else None
        for r in rader or []:
            if isinstance(r, dict) and r.get('id'):
                alla_innehav.add(r['id'])
    agda = set(innehav(rot))
    inlagg = []
    for p in sorted((rot / 'dagbok').rglob('[0-9]*.md')):
        d, _ = _frontmatter(p.read_text(encoding='utf-8'))
        if d.get('typ') != 'pipeline' or not d.get('bolag'):
            continue
        inlagg.append((str(d.get('datum') or ''), str(d.get('skriven') or ''), p.name, d))
    inlagg.sort(key=lambda x: (x[0], x[1], x[2]))
    per = {}
    for *_, d in inlagg:
        namn = str(d['bolag'][0])
        bid = namn if namn in alla_innehav else list_id(namn)
        x = per.setdefault(bid, {'id': bid, 'namn': namn, 'steg': None, 'ticker': None})
        if not d.get('flytt') and d.get('steg') != 'raderad' and namn != bid:
            x['namn'] = namn
        if d.get('steg'):
            x['steg'] = d['steg']
        if d.get('ticker'):
            x['ticker'] = str(d['ticker']).strip().upper()
    tickrar = tickrar or {}
    ut = []
    for bid, x in per.items():
        if x['steg'] not in ('lista', 'djup') or bid in agda:
            continue
        t = x['ticker'] or str((tickrar.get(bid) or {}).get('yahoo') or '').strip().upper() or None
        ut.append({'id': bid, 'namn': x['namn'].rstrip('.').strip(), 'ticker': t})
    return sorted(ut, key=lambda b: b['namn'].lower())


def avfardade(rot=ROT, tickrar=None):
    """Bolagen jag avfärdat på analyslistan och inte tagit tillbaka: [{id, namn, ticker, datum}], datum = dagen för
    inlägget som avfärdade bolaget (samma som sedan i src/lib/analyslista.ts – mitt senaste inlägg med ett steg, inte en
    flytt). Kursjobbet följer dem från den dagen (delen avfardade, bevakning/data/avfardade.yaml) – Nejen i
    Analysdatabanken och på sidan Facit. Läser bara."""
    alla_innehav = set()
    for f in sorted((rot / 'portfolj').glob('*.yaml')):
        d = yaml.safe_load(f.read_text(encoding='utf-8')) or {}
        for r in (d.get('innehav') if isinstance(d, dict) else None) or []:
            if isinstance(r, dict) and r.get('id'):
                alla_innehav.add(r['id'])
    inlagg = []
    for p in sorted((rot / 'dagbok').rglob('[0-9]*.md')):
        d, _ = _frontmatter(p.read_text(encoding='utf-8'))
        if d.get('typ') != 'pipeline' or not d.get('bolag'):
            continue
        inlagg.append((str(d.get('datum') or ''), str(d.get('skriven') or ''), p.name, d))
    inlagg.sort(key=lambda x: (x[0], x[1], x[2]))
    per = {}
    for *_, d in inlagg:
        namn = str(d['bolag'][0])
        bid = namn if namn in alla_innehav else list_id(namn)
        x = per.setdefault(bid, {'id': bid, 'namn': namn, 'steg': None, 'ticker': None, 'datum': None})
        if not d.get('flytt') and d.get('steg') != 'raderad' and namn != bid:
            x['namn'] = namn
        if d.get('steg'):
            x['steg'] = d['steg']
            if not d.get('flytt') and d['steg'] != 'raderad':
                x['datum'] = str(d.get('datum') or '')[:10]
        if d.get('ticker'):
            x['ticker'] = str(d['ticker']).strip().upper()
    tickrar = tickrar or {}
    ut = []
    for bid, x in per.items():
        if x['steg'] != 'avfardad' or not re.fullmatch(r'\d{4}-\d{2}-\d{2}', x['datum'] or ''):
            continue
        t = x['ticker'] or str((tickrar.get(bid) or {}).get('yahoo') or '').strip().upper() or None
        ut.append({'id': bid, 'namn': x['namn'].rstrip('.').strip(), 'ticker': t, 'datum': x['datum']})
    return sorted(ut, key=lambda b: b['namn'].lower())


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--json', action='store_true', help='listan som JSON')
    ap.add_argument('--noga', action='store_true', help='bara bolagen som följs noga')
    a = ap.parse_args()
    bolag = [b for b in lista() if b['niva'] == 'noga' or not a.noga]
    if a.json:
        json.dump(bolag, sys.stdout, ensure_ascii=False, indent=1)
        print()
        return
    agda = innehav()
    start = yaml.safe_load((ROT / 'bevakningslista' / 'lista.yaml').read_text(encoding='utf-8')) or {}
    index = {k: v.get('namn', k) for k, v in (start.get('index') or {}).items()}
    namn = lambda x: agda.get(x) or index.get(x) or x  # noqa: E731
    per = {}
    for b in bolag:
        for t in b['till'] or ['–']:
            per.setdefault(t, []).append(b)
    print(f'Bevakningslistan: {len(bolag)} bolag ({sum(1 for b in bolag if b["niva"] == "noga")} följs noga, ◆). Per innehav, index eller tema:')
    for t in sorted(per, key=lambda x: (x not in agda, namn(x).lower())):
        rader = sorted(per[t], key=lambda b: (b['niva'] != 'noga', b['namn'].lower()))
        delar = [f'{"◆ " if b["niva"] == "noga" else ""}{b["namn"]}{"" if b["roll"] in ("peer", "index") else f" ({ROLL.get(b["roll"], b["roll"])})"}' for b in rader]
        print(f'- {namn(t)}: {", ".join(delar)}')
    med_ord = [b for b in bolag if b['varfor']]
    if med_ord:
        print('\nVarför (ägarens ord):')
        for b in med_ord:
            print(f'- {b["namn"]}: {b["varfor"]}')


if __name__ == '__main__':
    main()
