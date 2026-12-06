#!/usr/bin/env python3
"""Agenternas signaler i morgonbriefen: vilka signaler briefen ska ta med – och om den gjort det.
Körs av morgonbriefen (prompter/morgonbrief.md, "Agenternas signaler"). Skriptet läser bara – ändrar ingenting.

  python3 scripts/signaler_brief.py                         listan för dagens brief
  python3 scripts/signaler_brief.py --datum 2026-10-30      listan för briefen den dagen
  python3 scripts/signaler_brief.py --kvall                 listan för kvällsupplagan
  python3 scripts/signaler_brief.py --portfolj globalfond   bara den portföljens innehav (flera: pa,pa-mini)
  python3 scripts/signaler_brief.py --kontroll briefer/dag/2026/2026-10-30.md
                                                            felkod 1 om en signal på listan saknar länk i briefen

Listan: signalerna i bevakning/signaler/ om innehaven (bolag i en portföljfil utan salt) med datum från och med
den föregående briefens datum till och med briefens eget, som inte redan länkas (/bevakning/#<id>) i en tidigare
brief. Agenternas körningar går mest efter morgonbriefen (Rapportdagen 09.17, Kvällsbevakningen 18.12), så det är
nästa brief som för fram dem; en signal som en brief missat kommer med i nästa. Motargumenten till besluten
(signaler med avser) och bolag utanför portföljerna är inte med – de står på sajten.
Skrivs en egen brief för en portfölj (ÅÅÅÅ-MM-DD-<serie>.md, SERIE_PORTFOLJER nedan) räknar varje brief bara sin
egen serie som tidigare briefer.
Miljövariabler: IDAG=ÅÅÅÅ-MM-DD (annars dagens datum i Stockholm) för test.
"""
import argparse
import datetime as dt
import os
import re
import sys
from pathlib import Path
from zoneinfo import ZoneInfo

try:
    import yaml
except ImportError:
    sys.exit('PyYAML saknas: kör "pip install pyyaml --break-system-packages" och försök igen.')

ROT = Path(__file__).resolve().parent.parent
BRIEF_NAMN = re.compile(r'(\d{4}-\d{2}-\d{2})(-kvall)?(-tidigare-\d+)?(?:-([a-z0-9-]+))?')
SIGNAL_NAMN = re.compile(r'(\d{4}-\d{2}-\d{2})-[a-z0-9][a-z0-9-]*')


def las_yaml(p: Path):
    try:
        return yaml.safe_load(p.read_text(encoding='utf-8'))
    except (OSError, yaml.YAMLError) as e:
        print(f'Varning: {p.relative_to(ROT)} går inte att läsa ({e})', file=sys.stderr)
        return None


TVA_BRIEFER = '2026-12-07'
# Serien (filnamnets slut) -> portföljerna briefen tar upp. None = huvudbriefen.
SERIE_PORTFOLJER = {}  # serie → portfölj, när en brief bara gäller en portfölj (t.ex. {'fond': 'globalfond'})


def portfoljer_for(serie: str | None, datum: str) -> str | None:
    """Portföljerna en brief i serien tar upp, som kommaseparerad lista – None betyder alla."""
    if serie:
        return SERIE_PORTFOLJER.get(serie, serie)
    return 'pa,pa-mini' if datum >= TVA_BRIEFER else None


def innehav(bara: str | None) -> dict[str, list[tuple[str, str]]]:
    """Bolagets id -> [(portföljens namn, bolagets namn)] för innehaven som inte är sålda."""
    ut: dict[str, list[tuple[str, str]]] = {}
    valda = {SERIE_PORTFOLJER.get(x.strip(), x.strip()) for x in bara.split(',')} if bara else None
    for p in sorted((ROT / 'portfolj').glob('*.y*ml')):
        if p.name.startswith(('.', '_')) or (valda and p.stem not in valda):
            continue
        d = las_yaml(p)
        if not isinstance(d, dict):
            continue
        for i in d.get('innehav') or []:
            if isinstance(i, dict) and i.get('id') and not i.get('salt'):
                ut.setdefault(str(i['id']), []).append((str(d.get('namn') or p.stem), str(i.get('bolag') or i['id'])))
    return ut


def briefer(serie: str | None = None) -> list[tuple[tuple[str, int], Path]]:
    """Dagsbrieferna i serien med sin ordning: (datum, 0 för morgon och 1 för kväll) – serien None är huvudbriefen;
    de gemensamma brieferna före 7 december 2026 hör till båda."""
    ut = []
    for p in (ROT / 'briefer' / 'dag').rglob('*'):
        if p.suffix not in ('.md', '.html') or p.name.startswith(('.', '_')):
            continue
        m = BRIEF_NAMN.fullmatch(p.stem)
        if m and (m.group(4) == serie or (m.group(4) is None and m.group(1) < TVA_BRIEFER)):
            ut.append(((m.group(1), 1 if m.group(2) else 0), p))
    return sorted(ut)


def lankad(text: str, sid: str) -> bool:
    return re.search(re.escape(f'/bevakning/#{sid}') + r'(?![a-z0-9-])', text) is not None


def listan(nyckel: tuple[str, int], bara: str | None, serie: str | None = None):
    """Signalerna briefen med ordningen `nyckel` ska ta med, och datumet för den föregående briefen."""
    tidigare = [(k, p) for k, p in briefer(serie) if k < nyckel]
    if tidigare:
        fran = tidigare[-1][0][0]
    else:  # ingen tidigare brief: de tre senaste dagarna
        fran = (dt.date.fromisoformat(nyckel[0]) - dt.timedelta(days=3)).isoformat()
    texter = [p.read_text(encoding='utf-8') for _, p in tidigare]
    bolag = innehav(bara)
    ut = []
    for p in sorted((ROT / 'bevakning' / 'signaler').glob('*.y*ml')):
        if p.name.startswith(('.', '_')):
            continue
        m = SIGNAL_NAMN.fullmatch(p.stem)
        if not m or not (fran <= m.group(1) <= nyckel[0]):
            continue
        s = las_yaml(p)
        if not isinstance(s, dict) or s.get('avser') or str(s.get('bolag')) not in bolag:
            continue
        if any(lankad(t, p.stem) for t in texter):
            continue
        ut.append((p.stem, s, bolag[str(s['bolag'])]))
    return ut, fran


def antal(n: int) -> str:
    return f'{n} signal' if n == 1 else f'{n} signaler'


def skriv_listan(ut, fran, datum, rubrik=True):
    if not ut:
        print(f'Inga nya signaler om innehaven sedan briefen {fran}.')
        return
    if rubrik:
        print(f'{antal(len(ut))} till briefen {datum} (sedan briefen {fran}) – var och en i innehavets block, med källa och länk:')
    for sid, s, var in ut:
        namn = var[0][1]
        portf = ' och '.join(n for n, _ in var)
        viktig = ' · viktig' if s.get('viktig') is True else ''
        print(f'- {namn} ({portf}) · {s.get("agent")}{viktig} · {s.get("rubrik")}')
        print(f'  [signalen {s.get("agent")}](/bevakning/#{sid})')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--datum', help='briefens datum ÅÅÅÅ-MM-DD (annars i dag)')
    ap.add_argument('--kvall', action='store_true', help='kvällsupplagan')
    ap.add_argument('--portfolj', help='bara de portföljernas innehav (pa, pa-mini, globalfond; flera med komma)')
    ap.add_argument('--serie', help='briefen: serien när en brief bara gäller en portfölj (annars huvudbriefen)')
    ap.add_argument('--kontroll', metavar='BRIEF', help='briefens fil: kontrollera att varje signal på listan länkas i den')
    a = ap.parse_args()

    if a.kontroll:
        fil = Path(a.kontroll)
        fil = fil if fil.is_absolute() else Path.cwd() / fil
        m = BRIEF_NAMN.fullmatch(fil.stem)
        if not fil.exists() or not m:
            sys.exit(f'{a.kontroll}: hittar ingen brief med namnet ÅÅÅÅ-MM-DD.md')
        serie = m.group(4)
        bara = a.portfolj or portfoljer_for(serie, m.group(1))
        ut, fran = listan((m.group(1), 1 if m.group(2) else 0), bara, serie)
        text = fil.read_text(encoding='utf-8')
        saknas = [(sid, s, var) for sid, s, var in ut if not lankad(text, sid)]
        if saknas:
            print(f'{len(saknas)} av {antal(len(ut))} sedan briefen {fran} saknar länk i briefen – skriv in dem i innehavets block och kör igen:')
            skriv_listan(saknas, fran, m.group(1), rubrik=False)
            sys.exit(1)
        print(f'Signalerna gick igenom: {"signalen" if len(ut) == 1 else f"alla {len(ut)} signaler"} sedan briefen {fran} står i briefen.' if ut else f'Signalerna gick igenom: inga nya signaler om innehaven sedan briefen {fran}.')
        return

    datum = a.datum or os.environ.get('IDAG') or dt.datetime.now(ZoneInfo('Europe/Stockholm')).date().isoformat()
    try:
        dt.date.fromisoformat(datum)
    except ValueError:
        sys.exit(f'--datum ska vara ÅÅÅÅ-MM-DD, inte {datum!r}')
    ut, fran = listan((datum, 1 if a.kvall else 0), a.portfolj or portfoljer_for(a.serie, datum), a.serie)
    skriv_listan(ut, fran, datum)


if __name__ == '__main__':
    main()
