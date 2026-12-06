#!/usr/bin/env python3
"""Förvaltarbokslutet: sparar vikterna vid kvartalets slut, en gång per kvartal.

Sidan Bokslut (/bokslut/) räknar varje kvartal per portfölj – val av bolag, storlek, korgarna – med vikterna och
stängningskurserna. Ett pågående kvartal räknas med vikterna i portföljfilerna. Ett avslutat kvartal ska räknas med
de vikter som gällde då, inte med dem jag lämnar senare – därför sparas de här i bokslut/ÅÅÅÅ-Qn.yaml när kvartalet
är slut, och filen ändras aldrig efter det.

Kursjobbet (.github/workflows/kurser.yml) kör skriptet varje gång: finns ingen fil för det senast avslutade kvartalet
skrivs den ur portföljfilerna i portfolj/ (vikt per innehav och per, dagen vikterna lämnades), annars händer inget.
Med med --kvartal ÅÅÅÅ-Qn skrivs just det kvartalet (om filen saknas). Portföljer som avslutats före kvartalet,
som startat efter det (start i portföljfilen) eller som saknar vikter tas inte med.
Miljövariabler: IDAG=ÅÅÅÅ-MM-DD (annars dagens datum i Stockholm) för test.
"""
import datetime as dt
import os
import sys
from pathlib import Path
from zoneinfo import ZoneInfo

import yaml

ROT = Path(__file__).resolve().parent.parent
MAPP = ROT / 'bokslut'


def idag() -> dt.date:
    s = os.environ.get('IDAG')
    if s:
        return dt.date.fromisoformat(s)
    return dt.datetime.now(ZoneInfo('Europe/Stockholm')).date()


def kvartal_for(d: dt.date) -> tuple[int, int]:
    return d.year, (d.month - 1) // 3 + 1


def kvartalets_slut(ar: int, q: int) -> dt.date:
    manad = q * 3
    nasta = dt.date(ar + (manad == 12), manad % 12 + 1, 1)
    return nasta - dt.timedelta(days=1)


def kvartalets_start(ar: int, q: int) -> dt.date:
    return dt.date(ar, (q - 1) * 3 + 1, 1)


def forra_kvartalet(d: dt.date) -> tuple[int, int]:
    ar, q = kvartal_for(d)
    return (ar - 1, 4) if q == 1 else (ar, q - 1)


def som_datum(v) -> dt.date | None:
    if v is None or v == '':
        return None
    if isinstance(v, dt.datetime):
        return v.date()
    if isinstance(v, dt.date):
        return v
    return dt.date.fromisoformat(str(v)[:10])


def portfoljer() -> list[tuple[str, dict]]:
    ut = []
    for fil in sorted((ROT / 'portfolj').glob('*.yaml')):
        ut.append((fil.stem, yaml.safe_load(fil.read_text(encoding='utf-8')) or {}))
    return ut


def snapshot(ar: int, q: int) -> dict | None:
    start, slut = kvartalets_start(ar, q), kvartalets_slut(ar, q)
    ut = {}
    for pid, p in portfoljer():
        avslutad = som_datum(p.get('avslutad'))
        borjade = som_datum(p.get('start'))
        if avslutad and avslutad < start:
            continue
        if borjade and borjade > slut:
            continue
        vikter = {}
        for i in p.get('innehav') or []:
            salt = som_datum(i.get('salt'))
            # Sålda före kvartalets slut hör inte till kvartalets portfölj.
            if salt and salt <= slut:
                continue
            v = i.get('vikt')
            vikter[i['id']] = float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else None
        if not any(v for v in vikter.values()):
            continue
        per = som_datum(p.get('per'))
        ut[pid] = {
            'per': per.isoformat() if per else None,
            'kalla': f'portfolj/{pid}.yaml när kvartalet var slut – vikterna per {per.isoformat() if per else "okänd dag"}.',
            'vikter': vikter,
        }
    return ut or None


def skriv(ar: int, q: int, nu: dt.date) -> Path | None:
    fil = MAPP / f'{ar}-Q{q}.yaml'
    if fil.exists():
        return None
    data = snapshot(ar, q)
    if not data:
        return None
    MAPP.mkdir(exist_ok=True)
    huvud = (
        f'# Förvaltarbokslutet {ar}-Q{q}: vikterna vid kvartalets slut, sparade av kursjobbet {nu.isoformat()}\n'
        '# (scripts/bokslut_vikter.py). Sidan Bokslut räknar kvartalet med dem. Filen ändras inte.\n'
    )
    kropp = yaml.safe_dump({'kvartal': f'{ar}-Q{q}', 'sparad': nu.isoformat(), 'portfoljer': data}, allow_unicode=True, sort_keys=False)
    fil.write_text(huvud + kropp, encoding='utf-8')
    return fil


def main() -> int:
    nu = idag()
    if '--kvartal' in sys.argv:
        s = sys.argv[sys.argv.index('--kvartal') + 1]
        ar, q = int(s[:4]), int(s[-1])
        if kvartalets_slut(ar, q) >= nu:
            print(f'{s} är inte slut än – inget sparat.')
            return 0
    else:
        ar, q = forra_kvartalet(nu)
    fil = skriv(ar, q, nu)
    print(f'Bokslutets vikter sparade: {fil.relative_to(ROT)}' if fil else f'Bokslutets vikter för {ar}-Q{q} finns redan (eller inga vikter) – inget sparat.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
