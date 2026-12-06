"""Presentationsbilder: sidor ur ett bolags egen presentation eller årsredovisning (PDF) till förstudien eller
djupdykningen – bilderna ur källorna som står löpande i texten (prompter/forstudie.md och prompter/djupdykning.md,
"Bilder ur källorna"). Körs i arbetsflödet
.github/workflows/presentationsbilder.yml, eftersom GitHub når bolagens webbplatser och Claudes arbetsmiljö inte gör
det; Claude startar det med scripts/presentationsbilder_kor.py.

Två steg:
  1. Utan SIDOR: hämtar PDF:en och listar sidorna som notiser – nummer, rubrik, ett utdrag av texten och hur stor del
     av sidan som är inklistrad bild – så att rätt sidor går att välja utan att se dem. Inget sparas.
  2. Med SIDOR (t.ex. "3,7,12", högst 8): sparar varje sida två gånger i public/bilder/<MAPP>/<ID>/ (MAPP är
     forstudie, standard, eller djupdykning) –
     <NAMN>-s<sida>.jpg, bilden (cirka 1500 bildpunkter bred), och <NAMN>-s<sida>.pdf, originalsidan: sidan precis som
     i dokumentet, med texten. Förstudien länkar bilden; sajten visar originalsidan i stället, med texten att markera
     (src/lib/loader.ts, originalsidor; src/lib/kallbilder.ts). Arbetsflödet committar dem (utom vid PROVKORNING).
Är adressen en webbsida i stället för en PDF listas sidans PDF-länkar, så att rätt adress går att hitta.

Miljövariabler: URL, ID (studiens id, ÅÅÅÅ-MM-DD-<bolag>), MAPP (forstudie eller djupdykning), SIDOR, NAMN (standard
presentation), PROVKORNING och EDGAR_KONTAKT (SEC vill veta vem som frågar – används bara mot sec.gov).

Lokalt, för en PDF på disken – bolagets material eller en analysrapport hämtad ur Google Drive – från repots rot:
    python3 scripts/presentationsbilder.py --fil <pdf> <förstudiens id>                            # listar sidorna
    python3 scripts/presentationsbilder.py --fil <pdf> <förstudiens id> 12 --namn arsredovisning   # sparar sidan 12
    python3 scripts/presentationsbilder.py --fil <pdf> <förstudiens id> 4 --namn dnb --analyshus   # bara bilden (valfritt)
    python3 scripts/presentationsbilder.py --fil <pdf> <djupdykningens id> 12 --mapp djupdykning  # till djupdykningen
Analyshusens sidor sparas som bolagets, med originalsidan (CLAUDE.md, regel 6); --analyshus sparar bara bilden.
Vattenstämpeln (mottagarens namn, e-post och tid) tas alltid bort ur varje sida som sparas, i bilden och originalsidan
(scripts/vattenstampel.py); det som fortfarande ser ut som en stämpel listas – beskär då sidan med
--beskar x0,y0,x1,y1 (andelar av sidan, t.ex. 0.06,0.4,0.94,0.86; BESKAR i miljön), som också tar med bara en
graf. Titta alltid på bilden efteråt.
Filerna hamnar i samma mapp och committas med förstudien.
"""
from __future__ import annotations

import html
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

MAX_PDF = 80 * 1024 * 1024
MAX_SIDOR = 8
MAX_BILD = 700_000
FORSOK = ((1500, 85), (1300, 80), (1100, 72))  # bredd i bildpunkter och JPEG-kvalitet, tills bilden är liten nog
# Originalsidan som PDF: blir den större skrivs bilderna i den om i lägre upplösning, och är den ändå för stor sparas
# bara bilden (sajten visar då bilden, utan text att markera).
MAX_ORIGINAL = 2_500_000
LANG_PDF = 60  # fler sidor än så (en årsredovisning): bara rubrikerna i listan, så att notiserna räcker
WEBBLASARE = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'

_rader: list[str] = []


def _fitz():
    """PyMuPDF – modulen heter pymupdf i nya versioner (fitz är det gamla namnet)."""
    try:
        import pymupdf as m
    except ImportError:
        import fitz as m
    return m


def logg(rad: str = ''):
    print(rad, flush=True)
    _rader.append(rad)


def avsluta(kod: int = 0, meddelande: str = ''):
    """Skriver sammanfattningen och notiserna, som presentationsbilder_kor.py läser via check-runs/<id>/annotations."""
    text = '\n'.join(_rader)
    p = os.environ.get('GITHUB_STEP_SUMMARY')
    if p:
        with open(p, 'a', encoding='utf-8') as f:
            f.write(text + '\n')
    if os.environ.get('GITHUB_ACTIONS') == 'true':
        bitar, bit = [], ''
        for rad in text.split('\n'):
            if bit and len(bit) + len(rad) + 1 > 3000:
                bitar.append(bit)
                bit = ''
            bit = f'{bit}\n{rad}' if bit else rad
        if bit:
            bitar.append(bit)
        for n, b in enumerate(bitar[:10], 1):
            titel = 'Presentationsbilder' + (f' {n}/{len(bitar)}' if len(bitar) > 1 else '')
            kodad = b.replace('%', '%25').replace('\r', '%0D').replace('\n', '%0A')
            print(f'::{"error" if kod else "notice"} title={titel}::{kodad}', flush=True)
    utfil = os.environ.get('GITHUB_OUTPUT')
    if utfil and meddelande:
        with open(utfil, 'a', encoding='utf-8') as f:
            f.write(f'meddelande={meddelande}\n')
    sys.exit(kod)


def hamta(url: str) -> tuple[bytes, str, str]:
    host = urllib.parse.urlparse(url).netloc.lower()
    ua = os.environ.get('EDGAR_KONTAKT') if host.endswith('sec.gov') and os.environ.get('EDGAR_KONTAKT') else WEBBLASARE
    req = urllib.request.Request(url, headers={'User-Agent': ua, 'Accept': 'application/pdf,text/html;q=0.9,*/*;q=0.8'})
    with urllib.request.urlopen(req, timeout=90) as svar:
        data = svar.read(MAX_PDF + 1)
        if len(data) > MAX_PDF:
            raise ValueError(f'filen är större än {MAX_PDF // 1048576} MB')
        return data, svar.headers.get('Content-Type', ''), svar.geturl()


def pdf_lankar(sida: str, bas: str) -> list[tuple[str, str]]:
    ut, sedda = [], set()
    for m in re.finditer(r'<a\b[^>]*href=["\']([^"\']+)["\'][^>]*>(.*?)</a>', sida, re.I | re.S):
        href = urllib.parse.urljoin(bas, html.unescape(m.group(1)))
        text = re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', m.group(2))).strip()
        if ('.pdf' in href.lower() or re.search(r'presentation|investor|capital markets|cmd|annual report|slides', text, re.I)) and href not in sedda:
            sedda.add(href)
            ut.append((href, text[:80]))
    return ut[:60]


def rubrik(sida) -> str:
    """Sidans rubrik: den största texten i övre tredjedelen, annars första raden."""
    try:
        storst, text = 0.0, ''
        for block in sida.get_text('dict')['blocks']:
            for line in block.get('lines', []):
                for span in line.get('spans', []):
                    t = span.get('text', '').strip()
                    if len(t) >= 3 and span.get('size', 0) > storst and span.get('bbox', [0, 0, 0, 9e9])[1] < sida.rect.height * 0.35:
                        storst, text = span['size'], t
        if text:
            return ' '.join(text.split())[:90]
    except Exception:  # noqa: BLE001
        pass
    for rad in sida.get_text().splitlines():
        if rad.strip():
            return ' '.join(rad.split())[:90]
    return '(ingen text)'


def bildandel(sida) -> int:
    """Hur stor del av sidan (procent) som täcks av inklistrade bilder – foton, skärmdumpar; vektorgrafer räknas inte."""
    fitz = _fitz()
    try:
        yta = abs(sida.rect)
        tackt = sum(abs(fitz.Rect(i['bbox']) & sida.rect) for i in sida.get_image_info())
        return min(100, round(100 * tackt / yta)) if yta else 0
    except Exception:  # noqa: BLE001
        return 0


def spara_original(doc, s: int, fil: str) -> int | None:
    """Originalsidan som en egen PDF bredvid bilden – sidan precis som i dokumentet, med texten, utan länkar och
    anteckningar. clean tar bort det sidan inte använder (presentationer delar ofta alla bilder och typsnitt mellan
    sidorna – utan den blir en sida lika tung som hela dokumentet). Blir den större än MAX_ORIGINAL skrivs bilderna i
    den om i lägre upplösning; är den ändå för stor tas den bort och None kommer tillbaka (då står bara bilden)."""
    fitz = _fitz()
    ny = fitz.open()
    try:
        ny.insert_pdf(doc, from_page=s - 1, to_page=s - 1, links=False, annots=False)
        if doc[s - 1].cropbox != doc[s - 1].mediabox:  # beskuren (--beskar): originalsidan visar samma ruta
            ny[0].set_cropbox(doc[s - 1].cropbox)
        ny.save(fil, garbage=4, deflate=True, clean=True)
        if os.path.getsize(fil) > MAX_ORIGINAL and hasattr(ny, 'rewrite_images'):
            ny.rewrite_images(dpi_threshold=200, dpi_target=150, quality=75)
            ny.save(fil, garbage=4, deflate=True, clean=True)
    finally:
        ny.close()
    storlek = os.path.getsize(fil)
    if storlek > MAX_ORIGINAL:
        os.remove(fil)
        return None
    return storlek


def beskriv(sida, kort: bool) -> str:
    titel = rubrik(sida)
    andel = bildandel(sida)
    bild = f' [bild {andel} %]' if andel >= 20 else ''
    if kort:
        return titel[:80] + bild
    text = ' '.join(sida.get_text().split())
    rest = text.replace(titel, '', 1).strip(' -–—·|')
    utdrag = rest[:110] + ('…' if len(rest) > 110 else '')
    return titel + (f' — {utdrag}' if utdrag else '') + bild


def main():
    fil_lokal = None
    if len(sys.argv) > 1:
        import argparse

        ap = argparse.ArgumentParser(description='Rita sidor ur en PDF på disken (t.ex. en analysrapport ur Drive) till förstudien.')
        ap.add_argument('--fil', required=True, help='PDF-filen')
        ap.add_argument('id', help='studiens id, ÅÅÅÅ-MM-DD-<bolag>')
        ap.add_argument('--mapp', default='forstudie', choices=('forstudie', 'djupdykning', 'analysdatabank'),
                        help='bildmappen: forstudie (standard), djupdykning eller analysdatabank (analysutkastet) – public/bilder/<mapp>/<id>/')
        ap.add_argument('sidor', nargs='?', default='', help='sidorna att spara, t.ex. 3,7,12 (högst 8)')
        ap.add_argument('--namn', default='presentation', help='början av filnamnen (gemener, siffror och bindestreck)')
        ap.add_argument('--analyshus', action='store_true',
                        help='bara bilden, utan originalsidan med texten (behövs inte längre för analyshusens sidor)')
        ap.add_argument('--beskar', default='', help='bara en del av sidan: x0,y0,x1,y1 som andelar 0–1 (t.ex. utan vattenstämpeln)')
        ap.add_argument('--prov', action='store_true', help='rita men spara inget')
        a = ap.parse_args()
        beskar = a.beskar.strip()
        fil_lokal, url, fid, sidor_text, namn, prov = a.fil, a.fil, a.id.strip(), a.sidor.strip(), a.namn.strip(), a.prov
        bara_bild = a.analyshus
        bildmapp = a.mapp
    else:
        url = (os.environ.get('URL') or '').strip()
        fid = (os.environ.get('ID') or '').strip()
        sidor_text = (os.environ.get('SIDOR') or '').strip()
        namn = (os.environ.get('NAMN') or 'presentation').strip() or 'presentation'
        prov = (os.environ.get('PROVKORNING') or '').strip().lower() == 'true'
        bara_bild = False  # arbetsflödet hämtar bara bolagens eget material
        bildmapp = (os.environ.get('MAPP') or 'forstudie').strip() or 'forstudie'
        beskar = (os.environ.get('BESKAR') or '').strip()
    if bildmapp not in ('forstudie', 'djupdykning', 'analysdatabank'):
        logg('Fel: MAPP ska vara forstudie, djupdykning eller analysdatabank.')
        avsluta(1)
    if fil_lokal is None and not re.fullmatch(r'https?://\S+', url):
        logg('Fel: URL saknas eller är ingen webbadress.')
        avsluta(1)
    if not re.fullmatch(r'\d{4}-\d{2}-\d{2}-[a-z0-9][a-z0-9-]{0,60}', fid):
        logg('Fel: ID ska vara studiens id, ÅÅÅÅ-MM-DD-<bolag> (gemener, siffror och bindestreck).')
        avsluta(1)
    if not re.fullmatch(r'[a-z0-9][a-z0-9-]{0,29}', namn):
        logg('Fel: NAMN får bara ha gemener, siffror och bindestreck.')
        avsluta(1)
    sidor: list[int] = []
    if sidor_text:
        try:
            sidor = sorted({int(s) for s in re.split(r'[,\s]+', sidor_text) if s})
        except ValueError:
            logg('Fel: SIDOR ska vara sidnummer avdelade med komma, t.ex. 3,7,12.')
            avsluta(1)
        if not sidor or len(sidor) > MAX_SIDOR or min(sidor) < 1:
            logg(f'Fel: välj 1–{MAX_SIDOR} sidor.')
            avsluta(1)

    logg(f'## {url}')
    if fil_lokal is not None:
        try:
            with open(fil_lokal, 'rb') as f:
                data = f.read(MAX_PDF + 1)
        except OSError as e:
            logg(f'Fel: filen gick inte att läsa – {e}')
            avsluta(1)
        if not data.startswith(b'%PDF'):
            logg('Fel: filen är ingen PDF.')
            avsluta(1)
        typ, slut = 'application/pdf', url
    try:
        if fil_lokal is None:
            data, typ, slut = hamta(url)
    except urllib.error.HTTPError as e:
        logg(f'Fel: adressen svarade {e.code} {e.reason} – sidan stänger kanske ute automatiska hämtningar; pröva en annan adress (bolagets IR-sida, SEC EDGAR, årsredovisningen).')
        avsluta(1)
    except (urllib.error.URLError, ValueError, TimeoutError, OSError) as e:
        logg(f'Fel: kunde inte hämta adressen – {e}')
        avsluta(1)
    if not data.startswith(b'%PDF'):
        logg(f'Inte en PDF ({typ or "okänd typ"}, {len(data)} byte' + (f', omdirigerad till {slut}' if slut != url else '') + ').')
        if 'html' in typ.lower() or data[:300].lstrip().lower().startswith((b'<!doctype', b'<html')):
            lankar = pdf_lankar(data.decode('utf-8', 'replace'), slut)
            logg('PDF- och presentationslänkar på sidan:' if lankar else 'Inga PDF-länkar på sidan (den kan byggas med skript – pröva bolagets IR-sida eller en annan källa).')
            for href, text in lankar:
                logg(f'- {href}  [{text}]')
        avsluta(1)

    fitz = _fitz()

    try:
        doc = fitz.open(stream=data, filetype='pdf')
    except Exception as e:  # noqa: BLE001
        logg(f'Fel: PDF:en gick inte att öppna – {e}')
        avsluta(1)
    meta = doc.metadata or {}
    skapad = (meta.get('creationDate') or '')[2:10]
    logg(f'{doc.page_count} sidor · {len(data) // 1024} kB'
         + (f' · titel: {meta["title"]}' if meta.get('title') else '')
         + (f' · skapad {skapad[:4]}-{skapad[4:6]}-{skapad[6:8]}' if re.fullmatch(r'\d{8}', skapad) else ''))

    if not sidor:
        kort = doc.page_count > LANG_PDF
        logg(f'Sidorna – nummer: rubrik{"" if kort else " — utdrag"} [andel foto eller inklistrad bild]. Välj högst {MAX_SIDOR} och kör igen med sidorna:')
        for i in range(doc.page_count):
            logg(f's{i + 1}: {beskriv(doc[i], kort)}')
        avsluta(0)

    utom = [s for s in sidor if s > doc.page_count]
    if utom:
        logg(f'Fel: presentationen har {doc.page_count} sidor – {", ".join(map(str, utom))} finns inte.')
        avsluta(1)
    # Vattenstämpeln bort ur de valda sidorna, och rutan om sidan ska beskäras (scripts/vattenstampel.py).
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import vattenstampel

    for i, rader in vattenstampel.rensa(doc, [s - 1 for s in sidor]).items():
        logg(f's{i + 1}: vattenstämpeln borttagen – {len(rader)} rad(er): {rader[0][:80]}')
    if beskar:
        try:
            for s in sidor:
                doc[s - 1].set_cropbox(vattenstampel.ruta(beskar, doc[s - 1]))
        except ValueError as e:
            logg(f'Fel: {e}')
            avsluta(1)
        logg(f'Beskuren till {beskar} (andelar av sidan).')
    for i, rader in vattenstampel.kvar(doc, [s - 1 for s in sidor]).items():
        if not beskar:
            logg(f's{i + 1}: ser fortfarande ut som en vattenstämpel – {" | ".join(r[:60] for r in rader)}. Beskär med --beskar.')
    mapp = os.path.join('public', 'bilder', bildmapp, fid)
    os.makedirs(mapp, exist_ok=True)
    sparade = []
    for s in sidor:
        sida = doc[s - 1]
        fil = os.path.join(mapp, f'{namn}-s{s}.jpg')
        for bredd, kvalitet in FORSOK:
            zoom = min(4.0, bredd / sida.rect.width)
            pix = sida.get_pixmap(matrix=fitz.Matrix(zoom, zoom), alpha=False)
            pix.save(fil, jpg_quality=kvalitet)
            if os.path.getsize(fil) <= MAX_BILD:
                break
        storlek = os.path.getsize(fil)
        if storlek > MAX_BILD:
            os.remove(fil)
            logg(f's{s}: för stor även i {FORSOK[-1][0]} bildpunkter – hoppades över.')
            continue
        sparade.append(s)
        webb = '/' + fil.replace(os.sep, '/').removeprefix('public/')
        # Originalsidan bredvid bilden – utom med --analyshus (bara bilden).
        original = os.path.join(mapp, f'{namn}-s{s}.pdf')
        if bara_bild:
            if os.path.exists(original):
                os.remove(original)
            sidan = 'bara bilden (--analyshus)'
        else:
            try:
                o = spara_original(doc, s, original)
            except Exception as e:  # noqa: BLE001
                o = None
                if os.path.exists(original):
                    os.remove(original)
                logg(f's{s}: originalsidan gick inte att spara ({e}).')
            sidan = f'originalsidan .pdf {o // 1024} kB' if o else 'bara bilden (originalsidan för stor)'
        logg(f's{s}: {webb} ({pix.width}×{pix.height}, {storlek // 1024} kB; {sidan}) – {beskriv(sida, False)}')
    if prov:
        for s in sparade:
            for slut in ('jpg', 'pdf'):
                p = os.path.join(mapp, f'{namn}-s{s}.{slut}')
                if os.path.exists(p):
                    os.remove(p)
        logg('Provkörning: inget sparat.')
    host = os.path.basename(slut) if fil_lokal is not None else urllib.parse.urlparse(slut).netloc
    avsluta(0 if sparade else 1, f'Presentationsbilder {fid}: sidorna {", ".join(map(str, sparade))} ur {host}' if sparade else '')


if __name__ == '__main__':
    main()
