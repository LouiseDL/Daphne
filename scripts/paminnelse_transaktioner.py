#!/usr/bin/env python3
"""Transaktionspåminnelsen: avgör om ägaren behöver påminnas om att ladda upp depåns transaktionslista.
Körs av den schemalagda uppgiften Transaktionspåminnelsen (lördagar, se bevakning/korningar.yaml), som
mailar utskriften om den börjar med PÅMINN. Skriptet läser bara – ändrar ingenting.

Påminner när något av detta gäller:
- Det finns affärer efter den senaste uppladdade listan: beslut i dagboken (typ beslut utan avser_beslut,
  portföljen PA) eller poster i Beslutsloggen (PA, inlagda i chatten) med datum efter listans sista affär.
- Den senaste listan laddades upp för minst DAGAR dagar sedan (eller ingen lista finns). Då vet skriptet inte om
  ägaren handlat, och mailet säger att han inte behöver göra något om han inte gjort det.

Utskriften: första raden PÅMINN eller INGET. Vid PÅMINN: raden "Ämne: …", en tom rad och mailets text.
Med --signal skrivs i stället agenten transaktioners signal (bevakning/agenter/transaktioner.md) som YAML, färdig att
spara som bevakning/signaler/ÅÅÅÅ-MM-DD-transaktioner-pa.yaml – och ingenting alls när ingen påminnelse behövs.
Miljövariabler: IDAG=ÅÅÅÅ-MM-DD (annars dagens datum i Stockholm) för test.
"""
import datetime as dt
import os
import re
import sys
from pathlib import Path
from zoneinfo import ZoneInfo

import yaml

ROT = Path(__file__).resolve().parent.parent
def _sajt():
    try:
        import yaml
        d = yaml.safe_load((Path(__file__).resolve().parent.parent / 'sajt.yaml').read_text(encoding='utf-8')) or {}
        return str(d.get('adress') or 'https://noterat.example.se').rstrip('/')
    except Exception:
        return 'https://noterat.example.se'
SAJT = _sajt()  # sajtens adress ur sajt.yaml
DAGAR = 7
MANADER = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december']


def las(p: Path):
    try:
        return yaml.safe_load(p.read_text(encoding='utf-8')) or {}
    except (OSError, yaml.YAMLError):
        return {}


def datum(x) -> dt.date | None:
    if isinstance(x, dt.datetime):
        return x.date()
    if isinstance(x, dt.date):
        return x
    m = re.match(r'(\d{4})-(\d{2})-(\d{2})', str(x or ''))
    return dt.date(int(m[1]), int(m[2]), int(m[3])) if m else None


def svenskt(d: dt.date) -> str:
    return f'{d.day} {MANADER[d.month - 1]}'


def huvud(p: Path) -> dict:
    t = p.read_text(encoding='utf-8')
    if not t.startswith('---'):
        return {}
    delar = t.split('---', 2)
    return las_text(delar[1]) if len(delar) >= 3 else {}


def las_text(s: str) -> dict:
    try:
        return yaml.safe_load(s) or {}
    except yaml.YAMLError:
        return {}


def citat(x: str) -> str:
    return "'" + str(x).replace("'", "''") + "'"


def main() -> int:
    som_signal = '--signal' in sys.argv[1:]
    idag = datum(os.environ.get('IDAG')) or dt.datetime.now(ZoneInfo('Europe/Stockholm')).date()

    # Uppladdade listor: senaste uppladdningen och den sista affären de täcker.
    uppladdningar = []
    uppladdade_id = set()
    tackt_till = None
    for p in sorted((ROT / 'transaktioner').glob('[0-9]*.yaml')):
        d = las(p)
        when = datum(d.get('uppladdad')) or datum(p.stem)
        # Listan täcker perioden i period (sparad av sajten eller chatten); saknas den räknas affärernas sista dag.
        # Påminnelsen gäller PA: en lista med bara andra portföljers affärer (PA-Mini, fonden) stämmer inte av PA.
        affarer = d.get('affarer') or []
        for a in affarer:
            if a.get('id'):
                uppladdade_id.add(str(a['id']))
        if affarer and not any(str(a.get('portfolj') or 'pa') == 'pa' for a in affarer):
            continue
        if when:
            uppladdningar.append(when)
        pt = datum((d.get('period') or {}).get('till'))
        if pt and (tackt_till is None or pt > tackt_till):
            tackt_till = pt
        for a in affarer:
            ad = datum(a.get('datum'))
            if ad and str(a.get('portfolj') or 'pa') == 'pa' and (tackt_till is None or ad > tackt_till):
                tackt_till = ad
    senast = max(uppladdningar) if uppladdningar else None
    dagar_sedan = (idag - senast).days if senast else None

    # Beslutsloggen och dagboken.
    beslut = (las(ROT / 'beslutslogg' / 'beslut.yaml') or {}).get('beslut') or []
    i_loggen = {str(b.get('id')) for b in beslut}
    poster = [huvud(p) for p in sorted((ROT / 'dagbok').rglob('[0-9]*.md'))]
    motiverade = {str(p.get('avser_beslut')) for p in poster if p.get('typ') == 'beslut' and p.get('avser_beslut')}

    # Affärer efter den senaste listan – i dagboken eller i loggen, PA.
    efter: dict[tuple, str] = {}
    for p in poster:
        if p.get('typ') != 'beslut' or p.get('avser_beslut') or str(p.get('portfolj') or 'pa') != 'pa':
            continue
        d = datum(p.get('datum'))
        if d and (tackt_till is None or d > tackt_till):
            bolag = p.get('bolag')
            for b in (bolag if isinstance(bolag, list) else [bolag]):
                efter.setdefault((d, str(b)), 'beslut i dagboken')
    for b in beslut:
        d = datum(b.get('datum'))
        if str(b.get('portfolj')) != 'pa' or str(b.get('id')) in uppladdade_id or not d:
            continue
        if tackt_till is None or d > tackt_till:
            efter.setdefault((d, str(b.get('bolag_id') or b.get('bolag'))), 'affär i Beslutsloggen')

    # Kön "Skriv motiveringarna" – som sajten räknar den (src/lib/data.ts, affarerUtanMotivering).
    ko = [b for b in beslut if str(b.get('motivering', '')).strip() in ('–', '-') and not b.get('dagbok') and str(b.get('id')) not in motiverade
          and not b.get('ingen_motivering')]
    ko_id = [str(b['id']) for b in sorted(ko, key=lambda b: str(b.get('datum')), reverse=True)]
    for p in sorted((ROT / 'transaktioner').glob('[0-9]*.yaml')):
        for a in las(p).get('affarer') or []:
            aid = str(a.get('id'))
            if aid not in i_loggen and aid not in motiverade and aid not in ko_id:
                ko_id.append(aid)

    namn = {str(i.get('id')): str(i.get('bolag')) for pf in (ROT / 'portfolj').glob('*.yaml') for i in (las(pf).get('innehav') or [])}
    veckobrev = next((k.get('schema') for k in (las(ROT / 'bevakning' / 'korningar.yaml').get('korningar') or []) if k.get('namn') in ('Veckoinförandet', 'Veckobrevet')), None) or 'söndagar 16.48'

    paminn = bool(efter) or senast is None or dagar_sedan >= DAGAR
    lage = (f'Senaste listan laddades upp {svenskt(senast)} ({dagar_sedan} dagar sedan)' + (f' och täcker affärer till och med {svenskt(tackt_till)}' if tackt_till else '')
            if senast else 'Ingen transaktionslista har laddats upp')
    if not paminn:
        if som_signal:
            return 0
        print('INGET')
        print(f'{lage}; inga affärer efter det i dagboken eller Beslutsloggen.' + (f' {len(ko_id)} affärer väntar på motivering.' if ko_id else ''))
        return 0

    rader = [lage + '.', '']
    if efter:
        rader.append('Affärer efter det som inte finns i någon uppladdad lista:')
        for (d, b), kalla in sorted(efter.items()):
            rader.append(f'- {svenskt(d)}: {namn.get(b, b)} ({kalla})')
        rader.append('')
        rader.append(f'Exportera depåns transaktionslista och ladda upp den på {SAJT}/transaktioner/ före veckobrevet ({veckobrev}), så kommer affärerna in i Beslutsloggen med rätt antal och kurs.')
    else:
        rader.append(f'Har du handlat sedan {svenskt(tackt_till) if tackt_till else "dess"}: exportera depåns transaktionslista och ladda upp den på {SAJT}/transaktioner/ före veckobrevet ({veckobrev}). Har du inte handlat behöver du inte göra något.')
    if ko_id:
        rader.append('')
        rader.append(f'{len(ko_id)} affärer väntar på en motivering – en mening var: {SAJT}/dagbok/skriv/?beslut={ko_id[0]}&ko=1')
    amne = 'Noterat – transaktionerna' + (f' sedan {svenskt(tackt_till)}' if tackt_till else '')
    if som_signal:
        # Signalen: samma innehåll som mailet, i signalens form (bevakning/agenter/_korning.md).
        if efter:
            rubrik = f'{len(efter)} {"affär" if len(efter) == 1 else "affärer"} efter senaste transaktionslistan ({svenskt(tackt_till)})' if tackt_till else f'{len(efter)} affärer utan uppladdad transaktionslista'
        else:
            rubrik = f'Transaktionslistan inte uppladdad på {dagar_sedan} dagar (senast {svenskt(senast)})'
        lista = ', '.join(f'{svenskt(d)} {namn.get(b, b)}' for (d, b), _ in sorted(efter.items())[:8]) + (' …' if len(efter) > 8 else '')
        text = lage + '. ' + (f'Affärer efter det som inte finns i någon uppladdad lista: {lista}. ' if efter else f'Har du handlat sedan {svenskt(tackt_till) if tackt_till else "dess"} finns affärerna inte i Beslutsloggen än. ') \
            + f'Depåns transaktionslista laddas upp på /transaktioner/ före veckobrevet ({veckobrev}).' + (f' {len(ko_id)} affärer väntar på en motivering.' if ko_id else '')
        kalla = f'[Transaktioner]({SAJT}/transaktioner/) – transaktioner/, dagbok/ och beslutslogg/beslut.yaml, {svenskt(idag)}'
        print(f'agent: transaktioner')
        print(f'datum: {idag.isoformat()}')
        print('bolag: pa')
        print(f'rubrik: {citat(rubrik)}')
        print(f'text: {citat(text)}')
        print(f'kalla: {citat(kalla)}')
        print(f'nyckel: {citat(f"transaktioner-pa-{idag.isoformat()}")}')
        print(f'viktig: {"true" if efter else "false"}')
        return 0
    print('PÅMINN')
    print(f'Ämne: {amne}')
    print()
    print('\n'.join(rader))
    return 0


if __name__ == '__main__':
    sys.exit(main())
