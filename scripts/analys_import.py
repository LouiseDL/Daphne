#!/usr/bin/env python3
"""Importerar en egen analys (Word, PowerPoint, Excel eller PDF – ur Drive eller bifogad på skrivsidan) till
analyser/<bolag>/<kortnamn>.md med bilderna som filer under public/bilder/analyser/<bolag>/<kortnamn>/ och originalet
som PDF under public/analyser/<bolag>/<kortnamn>.pdf. YAML-huvudet i en befintlig fil behålls; texten byts ut mot den
nya konverteringen (ägarens ord – ordagrant ur originalet).

  python3 scripts/analys_import.py <originalfil> <bolag_id> <kortnamn> [--titel ...] [--datum ÅÅÅÅ-MM-DD] [--drive-id ...] [--drive-url ...]
  python3 scripts/analys_import.py --uppladdade

--uppladdade läser in alla analyser som bifogats på skrivsidan och inte lästs in än (status: uppladdad i
analyser/<bolag>/<id>.md, originalet i public/analyser/uppladdade/ÅÅÅÅ/<id>.<ändelse>): samma id och samma mapp, så
att sidan /analyser/<id>/ – som dagboken länkar till – behåller adressen. Status blir gällande och noten om att
texten väntar tas bort; resten av huvudet (tes, analysdatum, titel) sätter veckokörningen.

Word: pandoc → Markdown (rubriker, tabeller, bilder); .doc och .rtf görs först om till .docx. PowerPoint: varje bild som
PNG, en per sida, med sidans text under. Excel: en Markdown-tabell per blad (bara värden). Alla: PDF via LibreOffice.
Kräver pandoc, soffice och pdftoppm.
"""
import argparse
import datetime as dt
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROT = Path(__file__).resolve().parent.parent


def kor(*cmd, **kw):
    r = subprocess.run(cmd, capture_output=True, text=True, **kw)
    if r.returncode != 0:
        sys.exit(f"fel: {' '.join(str(c) for c in cmd)}\n{r.stderr[-2000:]}")
    return r.stdout


def dela_huvud(text: str):
    m = re.match(r'^---\n(.*?)\n---\n?', text, re.S)
    return (m.group(1), text[m.end():]) if m else ('', text)


def word_till_md(fil: Path, bildmapp: Path, webbrot: str) -> tuple[str, int]:
    with tempfile.TemporaryDirectory() as tmp:
        media = Path(tmp) / 'media'
        kalla = fil
        if fil.suffix.lower() in ('.doc', '.rtf'):
            # Pandoc läser inte det äldre Word-formatet: gör en docx med LibreOffice först.
            kor('soffice', '--headless', '--convert-to', 'docx', '--outdir', tmp, str(fil))
            kalla = next(Path(tmp).glob('*.docx'))
        md = kor('pandoc', str(kalla), '-t', 'gfm', '--wrap=none', f'--extract-media={media}')
        bilder = sorted((media / 'media').glob('*')) if (media / 'media').is_dir() else sorted(media.rglob('*.*'))
        bildmapp.mkdir(parents=True, exist_ok=True)
        for g in bildmapp.glob('*'):
            g.unlink()
        n = 0
        for b in bilder:
            mal = bildmapp / b.name
            if b.suffix.lower() in ('.emf', '.wmf'):
                # Vektorformat ur Word: gör PNG via LibreOffice.
                kor('soffice', '--headless', '--convert-to', 'png', '--outdir', str(bildmapp), str(b))
                mal = bildmapp / (b.stem + '.png')
            else:
                shutil.copy(b, mal)
            md = re.sub(
                rf'<img src="[^"]*/{re.escape(b.name)}"[^>]*/?>',
                lambda _m, namn=mal.name: f'![Bild {n + 1}]({webbrot}/{namn})',
                md,
            )
            md = md.replace(f'{media}/media/{b.name}', f'{webbrot}/{mal.name}').replace(f'{media}/{b.name}', f'{webbrot}/{mal.name}')
            n += 1
    # Pandocs rå-HTML-tabeller: ta bort stilattribut; tomma kolumngrupper bort.
    md = re.sub(r' style="[^"]*"', '', md)
    md = re.sub(r'<colgroup>.*?</colgroup>\n?', '', md, flags=re.S)
    md = re.sub(r'<tbody>\s*</tbody>\n?', '', md)
    md = re.sub(r'\n{3,}', '\n\n', md)
    return md.strip() + '\n', n


def pdf_av(fil: Path, pdfmal: Path) -> Path:
    pdfmal.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        kor('soffice', '--headless', '--convert-to', 'pdf', '--outdir', tmp, str(fil))
        ut = next(Path(tmp).glob('*.pdf'))
        shutil.copy(ut, pdfmal)
    return pdfmal


def pptx_till_md(fil: Path, pdf: Path, bildmapp: Path, webbrot: str) -> tuple[str, int]:
    """Varje bild som PNG (ur PDF:en) med sidans text under, ur python-pptx om den finns, annars pdftotext."""
    bildmapp.mkdir(parents=True, exist_ok=True)
    for g in bildmapp.glob('*'):
        g.unlink()
    kor('pdftoppm', '-png', '-r', '110', str(pdf), str(bildmapp / 'sida'))
    sidor = sorted(bildmapp.glob('sida-*.png'), key=lambda p: int(re.search(r'(\d+)', p.stem).group(1)))
    texter: list[str] = []
    try:
        from pptx import Presentation  # type: ignore

        for s in Presentation(str(fil)).slides:
            rader = []
            for sh in s.shapes:
                if sh.has_text_frame:
                    for p in sh.text_frame.paragraphs:
                        t = ''.join(r.text for r in p.runs).strip()
                        if t:
                            rader.append(t)
            texter.append('\n'.join(rader))
    except Exception:
        txt = kor('pdftotext', '-layout', str(pdf), '-')
        texter = [t.strip() for t in txt.split('\f')]
    delar = []
    for i, bild in enumerate(sidor):
        delar.append(f'## Sida {i + 1}\n\n![Sida {i + 1}]({webbrot}/{bild.name})\n')
        t = texter[i] if i < len(texter) else ''
        if t:
            # Texten under bilden hopfälld – den finns för sökningen och för den som vill kopiera.
            delar.append('<details class="bildtext"><summary>Bildens text</summary>\n\n' + '\n'.join(f'{r}  ' for r in t.splitlines() if r.strip()) + '\n\n</details>\n')
    return '\n'.join(delar).strip() + '\n', len(sidor)


def xlsx_till_md(fil: Path) -> tuple[str, int]:
    from openpyxl import load_workbook  # type: ignore

    wb = load_workbook(str(fil), data_only=True)
    delar = []
    for ws in wb.worksheets:
        rader = [[('' if c is None else (f'{c:g}' if isinstance(c, float) else str(c))) for c in r] for r in ws.iter_rows(values_only=True)]
        rader = [r for r in rader if any(x.strip() for x in r)]
        if not rader:
            continue
        bredd = max(len(r) for r in rader)
        rader = [r + [''] * (bredd - len(r)) for r in rader]
        delar.append(f'## {ws.title}\n')
        delar.append('| ' + ' | '.join(rader[0]) + ' |')
        delar.append('|' + '---|' * bredd)
        for r in rader[1:]:
            delar.append('| ' + ' | '.join(x.replace('|', '/') for x in r) + ' |')
        delar.append('')
    return '\n'.join(delar).strip() + '\n', 0


def importera(fil: Path, bolag: str, kortnamn: str, titel=None, datum=None, drive_id=None, drive_url=None) -> str:
    """Konverterar en analys och skriver analyser/<bolag>/<kortnamn>.md. Returnerar en rad om vad som gjordes."""
    fil = fil.resolve()
    if not fil.exists():
        sys.exit(f'filen saknas: {fil}')
    mal = ROT / 'analyser' / bolag / f'{kortnamn}.md'
    bildmapp = ROT / 'public' / 'bilder' / 'analyser' / bolag / kortnamn
    webbrot = f'/bilder/analyser/{bolag}/{kortnamn}'
    pdfmal = ROT / 'public' / 'analyser' / bolag / f'{kortnamn}.pdf'
    typ = fil.suffix.lower()

    if typ == '.pdf':
        if fil.is_relative_to(ROT / 'public'):
            pdfmal = fil  # originalet ligger redan på sajten (bifogat på skrivsidan) – ingen kopia
        else:
            pdfmal.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy(fil, pdfmal)
    else:
        pdf_av(fil, pdfmal)
    if typ in ('.docx', '.doc', '.odt', '.rtf'):
        kropp, n = word_till_md(fil, bildmapp, webbrot)
        format_ = 'Word'
    elif typ in ('.pptx', '.ppt', '.odp'):
        kropp, n = pptx_till_md(fil, pdfmal, bildmapp, webbrot)
        format_ = 'PowerPoint'
    elif typ in ('.xlsx', '.xlsm', '.ods'):
        kropp, n = xlsx_till_md(fil)
        format_ = 'Excel'
    elif typ == '.pdf':
        bildmapp.mkdir(parents=True, exist_ok=True)
        for g in bildmapp.glob('*'):
            g.unlink()
        kor('pdftoppm', '-png', '-r', '110', str(pdfmal), str(bildmapp / 'sida'))
        sidor = sorted(bildmapp.glob('sida-*.png'), key=lambda p: int(re.search(r'(\d+)', p.stem).group(1)))
        # Sidans text under bilden, hopfälld som för PowerPoint – så att analysen går att söka i på sajten.
        texter = [t.strip() for t in kor('pdftotext', '-layout', str(pdfmal), '-').split('\f')]
        delar = []
        for i, b in enumerate(sidor):
            delar.append(f'![Sida {i + 1}]({webbrot}/{b.name})\n')
            t = texter[i] if i < len(texter) else ''
            if t:
                delar.append('<details class="bildtext"><summary>Sidans text</summary>\n\n' + '\n'.join(f'{r.strip()}  ' for r in t.splitlines() if r.strip()) + '\n\n</details>\n')
        kropp = '\n'.join(delar)
        n = len(sidor)
        format_ = 'PDF'
    else:
        sys.exit(f'okänt format: {typ}')

    idag = dt.date.today().isoformat()
    if mal.exists():
        huvud, _ = dela_huvud(mal.read_text(encoding='utf-8'))
        # En analys som bifogats på skrivsidan är inläst nu: status gällande, och noten om att texten väntar tas bort.
        if re.search(r'^status:\s*uppladdad\s*$', huvud, re.M):
            huvud = re.sub(r'^status:\s*uppladdad\s*$', 'status: gällande', huvud, flags=re.M)
            huvud = re.sub(r"^not:\s*['\"]?Uppladdad på sajten.*(\n|$)", '', huvud, flags=re.M)
    else:
        huvud = '\n'.join(
            x
            for x in [
                f'titel: {titel or fil.stem.replace("_", " ")}',
                f'bolag: {bolag}',
                f'bolag_id: {bolag}',
                f"datum: '{datum}'" if datum else None,
                f'typ: {format_}',
                f'original:\n  namn: {fil.name}\n  url: {drive_url or ""}',
                'status: gällande',
                'kalla: google-drive',
                f"drive:\n- id: {drive_id}\n  namn: {fil.name}\n  skapad: '{idag}'" if drive_id else None,
            ]
            if x
        )
    # Uppdatera eller lägg till raderna om konverteringen.
    huvud = re.sub(r'^(pdf|bilder|konverterad|verktyg):.*\n?', '', huvud, flags=re.M)
    pdfwebb = '/' + str(pdfmal.relative_to(ROT / 'public'))
    huvud = huvud.rstrip('\n') + f"\npdf: {pdfwebb}\nbilder: {n}\nkonverterad: '{idag}'\nverktyg: {'pandoc' if format_ == 'Word' else 'libreoffice'}\n"
    mal.parent.mkdir(parents=True, exist_ok=True)
    mal.write_text(f'---\n{huvud}---\n{kropp}', encoding='utf-8')
    return f'{mal.relative_to(ROT)}: {format_}, {n} bilder, PDF {pdfmal.relative_to(ROT)} ({pdfmal.stat().st_size // 1024} kB)'


def uppladdade() -> list[tuple[Path, str, str]]:
    """Analyserna som bifogats på skrivsidan och inte lästs in än: (originalet, bolagets mapp, id)."""
    ut = []
    for p in sorted((ROT / 'analyser').rglob('*.md')):
        huvud, _ = dela_huvud(p.read_text(encoding='utf-8'))
        if not re.search(r'^status:\s*uppladdad\s*$', huvud, re.M):
            continue
        m = re.search(r"^\s+url:\s*['\"]?(/analyser/uppladdade/[^\s'\"]+)", huvud, re.M)
        if not m:
            print(f'{p.relative_to(ROT)}: originalet saknas i huvudet (original.url) – hoppas över')
            continue
        ut.append((ROT / 'public' / m.group(1).lstrip('/'), p.parent.name, p.stem))
    return ut


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('fil', nargs='?')
    ap.add_argument('bolag', nargs='?')
    ap.add_argument('kortnamn', nargs='?')
    ap.add_argument('--uppladdade', action='store_true', help='läs in alla analyser som bifogats på skrivsidan (status: uppladdad)')
    ap.add_argument('--titel')
    ap.add_argument('--datum')
    ap.add_argument('--drive-id')
    ap.add_argument('--drive-url')
    a = ap.parse_args()
    if a.uppladdade:
        lista = uppladdade()
        if not lista:
            print('Inga uppladdade analyser väntar på att läsas in.')
        for fil, bolag, id_ in lista:
            print(importera(fil, bolag, id_))
        return
    if not (a.fil and a.bolag and a.kortnamn):
        ap.error('ange <originalfil> <bolag_id> <kortnamn>, eller --uppladdade')
    print(importera(Path(a.fil), a.bolag, a.kortnamn, a.titel, a.datum, a.drive_id, a.drive_url))


if __name__ == '__main__':
    main()
