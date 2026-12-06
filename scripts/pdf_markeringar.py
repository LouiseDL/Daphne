"""Mina markeringar i en PDF – överstrykningar och kommentarer jag gjort i Acrobat, Edge eller en annan PDF-läsare –
som poster för rapportläsningen (prompter/rapportlasning.md, fälten i rapportlasning/_om-rapportlasning.md).

    python3 scripts/pdf_markeringar.py <pdf>
        skriver markeringarna som YAML (sida, färg, det markerade, min kommentar) – läser bara
    python3 scripts/pdf_markeringar.py <pdf> --fil rapportlasning/2026/2026-11-03-verisure-q3-2026.md [--andrad <ISO-tid>]
        för in dem i rapportens fil: varje markering får sitt id (samma id nästa gång), en ny ändring när färgen,
        kommentaren eller det markerade ändrats, och en markering som tagits bort i PDF:en står kvar med
        borttagen: true – så att Sparringpartnerns svar alltid har något att peka på. Resten av filen rörs inte.
    python3 scripts/pdf_markeringar.py <pdf> --text <fil.txt>
        skriver också rapportens text, sida för sida, till en fil utanför repot – för läsningen, aldrig för repot

Mina kommentarer förs in ordagrant – aldrig rättade eller omskrivna. Färgen läses ur överstrykningen: rött, gult eller
grönt som på sajten (blått, lila och grått räknas som gult – något att se på).

Kräver PyMuPDF: pip install pymupdf --break-system-packages
"""
from __future__ import annotations

import argparse
import colorsys
import hashlib
import re
import sys
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import yaml

try:
    import pymupdf
except ImportError:  # äldre namn
    try:
        import fitz as pymupdf  # type: ignore
    except ImportError:
        sys.exit('PyMuPDF saknas: pip install pymupdf --break-system-packages')

STHLM = ZoneInfo('Europe/Stockholm')
OVERSTRYKNING = {'Highlight', 'Underline', 'StrikeOut', 'Squiggly'}
NOTIS = {'Text', 'FreeText'}
MAX_CITAT = 1200  # tecken – ett par stycken räcker för att förstå kommentaren


def _pdf_tid(s: str | None) -> str | None:
    """PDF-datum (D:20261103082442+01'00') som ISO-tid."""
    if not s:
        return None
    m = re.match(r"D?:?(\d{4})(\d{2})(\d{2})(\d{2})?(\d{2})?(\d{2})?([Zz+\-])?(\d{2})?'?(\d{2})?", s)
    if not m:
        return None
    ar, man, dag, h, mi, se, tz, tzh, tzm = m.groups()
    t = f'{ar}-{man}-{dag}T{h or "00"}:{mi or "00"}:{se or "00"}'
    if tz in ('Z', 'z'):
        return t + '+00:00'
    if tz in ('+', '-') and tzh:
        return f'{t}{tz}{tzh}:{tzm or "00"}'
    return t + datetime(int(ar), int(man), int(dag), tzinfo=STHLM).strftime('%z')[:3] + ':00'


def farg(rgb) -> str:
    """Överstrykningens färg som sajtens tre: rod, gul eller gron."""
    if not rgb or len(rgb) < 3:
        return 'gul'
    h, s, v = colorsys.rgb_to_hsv(*[float(x) for x in rgb[:3]])
    if s < 0.15 or v < 0.15:
        return 'gul'
    grad = h * 360
    if grad < 25 or grad >= 330:
        return 'rod'
    if grad < 75:
        return 'gul'
    if grad < 180:
        return 'gron'
    return 'gul'


def _citat(sida, annot) -> str:
    """Orden under överstrykningen, i textens ordning."""
    ord_ = sida.get_text('words')
    vs = annot.vertices or []
    rutor = [pymupdf.Quad(vs[i : i + 4]).rect for i in range(0, len(vs) - 3, 4)] or [annot.rect]
    valda = []
    for w in ord_:
        r = pymupdf.Rect(w[:4])
        mitt = pymupdf.Point((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2)
        if any(q.contains(mitt) for q in rutor):
            valda.append(w)
    valda.sort(key=lambda w: (w[5], w[6], w[7]))
    text = re.sub(r'\s+', ' ', ' '.join(w[4] for w in valda)).strip()
    text = re.sub(r'(\w)- (\w)', r'\1\2', text)  # avstavning över radbrytning
    return text if len(text) <= MAX_CITAT else text[: MAX_CITAT - 1].rstrip() + '…'


def _kommentar(s: str | None) -> str | None:
    if s is None:
        return None
    s = s.replace('\r\n', '\n').replace('\r', '\n').strip()
    return s or None


def _hash(*delar) -> str:
    return hashlib.sha1('|'.join(str(d) for d in delar).encode('utf-8')).hexdigest()


def las(pdf: str) -> list[dict]:
    """Markeringarna i PDF:en, i sidornas och textens ordning."""
    doc = pymupdf.open(pdf)
    poster: list[dict] = []
    per_xref: dict[int, dict] = {}
    svar: list[tuple[int, str]] = []
    for sida in doc:
        for a in sida.annots() or []:
            typ = a.type[1]
            info = a.info or {}
            text = _kommentar(info.get('content'))
            if a.irt_xref:  # ett svar i en kommentarstråd – läggs till under kommentaren det svarar på
                if text:
                    svar.append((a.irt_xref, text))
                continue
            if typ not in OVERSTRYKNING | NOTIS:
                continue
            citat = _citat(sida, a) if typ in OVERSTRYKNING else ''
            if not citat and not text:
                continue
            nm = info.get('id') or ''
            skapad = _pdf_tid(info.get('creationDate')) or _pdf_tid(info.get('modDate'))
            r = a.rect
            nyckel = f'nm:{nm}' if nm else f'{sida.number}|{round(r.x0)}|{round(r.y0)}|{round(r.x1)}|{round(r.y1)}|{skapad}'
            p = {
                'id': 'pdf-' + _hash(Path(pdf).name if not nm else '', nyckel)[:10],
                'farg': farg((a.colors or {}).get('stroke') or (a.colors or {}).get('fill')),
                'sida': sida.number + 1,
                'citat': citat,
                'kommentar': text,
                'typ': 'overstrykning' if typ in OVERSTRYKNING else 'notis',
                'skapad': skapad,
                'andrad': _pdf_tid(info.get('modDate')) or skapad,
                '_y': r.y0,
                '_spalt': int(r.x0 > sida.rect.width * 0.5),  # tvåspaltiga rapporter: vänster spalt före höger
            }
            poster.append(p)
            per_xref[a.xref] = p
    for xref, text in svar:
        p = per_xref.get(xref)
        if p:
            p['kommentar'] = f'{p["kommentar"]}\n\n{text}' if p.get('kommentar') else text
    poster.sort(key=lambda p: (p['sida'], p['_spalt'], p['_y']))
    for p in poster:
        p.pop('_y', None)
        p.pop('_spalt', None)
        p['andring'] = _hash(p['farg'], p.get('kommentar') or '', p['citat'])[:12]
    return poster


def text_sida_for_sida(pdf: str) -> str:
    doc = pymupdf.open(pdf)
    return '\n\n'.join(f'=== Sida {s.number + 1} ===\n{s.get_text("text")}' for s in doc)


def _delad(text: str) -> tuple[dict, str]:
    m = re.match(r'^---\n(.*?)\n---\n?(.*)$', text, re.S)
    if not m:
        raise SystemExit('Filen saknar YAML-huvud (---)')
    return yaml.safe_load(m.group(1)) or {}, m.group(2)


class _Dumpare(yaml.SafeDumper):
    pass


def _str(d, s: str):
    if '\n' in s:
        return d.represent_scalar('tag:yaml.org,2002:str', s, style='|')
    return d.represent_scalar('tag:yaml.org,2002:str', s)


_Dumpare.add_representer(str, _str)


def for_in(pdf: str, fil: str, andrad: str | None = None) -> dict:
    """För in PDF:ens markeringar i rapportens fil. Returnerar räkningen: nya, ändrade, borttagna, oförändrade."""
    p = Path(fil)
    huvud, text = _delad(p.read_text(encoding='utf-8'))
    bolag = huvud.get('bolag') or []
    nya = las(pdf)
    gamla = {m['id']: m for m in huvud.get('markeringar') or [] if isinstance(m, dict) and m.get('id')}
    rakning = {'nya': 0, 'andrade': 0, 'borttagna': 0, 'oforandrade': 0}
    ut = []
    sedda = set()
    for m in nya:
        sedda.add(m['id'])
        g = gamla.get(m['id'])
        post = {
            'id': m['id'],
            'andring': m['andring'],
            'farg': m['farg'],
            'sida': m['sida'],
            'citat': m['citat'],
        }
        if m.get('kommentar'):
            post['kommentar'] = m['kommentar']
        if m['typ'] != 'overstrykning':
            post['typ'] = m['typ']
        post['skapad'] = (g or {}).get('skapad') or m['skapad']
        post['andrad'] = m['andrad']
        post['bolag'] = (g or {}).get('bolag') or list(bolag)
        if not g or g.get('borttagen'):
            rakning['nya'] += 1
        elif g.get('andring') != m['andring']:
            rakning['andrade'] += 1
        else:
            rakning['oforandrade'] += 1
            post['andrad'] = g.get('andrad') or post['andrad']
        ut.append(post)
    for gid, g in gamla.items():  # borttagna i PDF:en står kvar, så att svaren har något att peka på
        if gid in sedda:
            continue
        if not g.get('borttagen'):
            rakning['borttagna'] += 1
        ut.append({**g, 'borttagen': True})
    huvud['markeringar'] = ut
    huvud['markeringar_lasta'] = datetime.now(STHLM).isoformat(timespec='seconds')
    if andrad:
        huvud.setdefault('drive', {})['andrad'] = andrad
    ny_text = '---\n' + yaml.dump(huvud, Dumper=_Dumpare, allow_unicode=True, sort_keys=False, width=10_000) + '---\n' + text
    p.write_text(ny_text, encoding='utf-8')
    return rakning


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('pdf')
    ap.add_argument('--fil', help='rapportens fil i rapportlasning/ – markeringarna förs in där')
    ap.add_argument('--andrad', help="PDF-filens senaste ändring i Drive (ISO-tid), sparas som drive.andrad")
    ap.add_argument('--text', help='skriv också rapportens text sida för sida till den här filen (utanför repot)')
    a = ap.parse_args()
    if a.text:
        Path(a.text).write_text(text_sida_for_sida(a.pdf), encoding='utf-8')
    if a.fil:
        r = for_in(a.pdf, a.fil, a.andrad)
        print(f'{a.fil}: {r["nya"]} nya, {r["andrade"]} ändrade, {r["borttagna"]} borttagna, {r["oforandrade"]} oförändrade markeringar')
    else:
        print(yaml.dump(las(a.pdf), Dumper=_Dumpare, allow_unicode=True, sort_keys=False, width=10_000))


if __name__ == '__main__':
    main()
