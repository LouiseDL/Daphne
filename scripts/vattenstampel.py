"""Vattenstämpeln i analyshusens rapporter – mottagarens namn, e-post, firma och tid som analyshuset stämplar på varje
sida (t.ex. lodrätt i vänstermarginalen: "fornamn.efternamn at firma.se - Firma AB - 07/11/2026 02:33 PM UTC") – tas
alltid bort innan en sida eller bild ur en analys läggs på sajten (CLAUDE.md).

Två sätt, och båda används vid behov:
  1. rensa(doc): tar bort vattenstämpelns text ur PDF:en – originalsidan behåller resten av texten att markera, och
     bilden ritas utan den. Stämpeln känns igen på att raden har en e-postadress, en tidsstämpel (… UTC/GMT) eller ett
     uttryck som "for the exclusive use of" / "downloaded by", och dessutom står lodrätt eller snett, i ytterkanten
     av sidan eller likadant på minst hälften av sidorna. Analytikerns egen e-post i spalten bredvid texten står kvar.
  2. beskär: en ruta (andelar av sidan, x0,y0,x1,y1) som bara tar med det som ska visas – för en stämpel som är en
     bild eller ett mönster och inte går att ta bort som text, eller när bara en graf ska med.

Efteråt: titta alltid på bilden (Read) – en stämpel som är ritad som bild eller vektorgrafik syns inte i texten.
kvar(doc) listar e-postadresser och tidsstämplar som fortfarande står i ytterkanten.

Från repots rot:
    python3 scripts/vattenstampel.py <in.pdf> <ut.pdf>          # rensar alla sidor och skriver vad som togs bort
    python3 scripts/vattenstampel.py <in.pdf>                   # visar bara vad som skulle tas bort
presentationsbilder.py rensar själv varje sida den sparar och tar --beskar för rutan.
"""
from __future__ import annotations

import re
import sys

EPOST = re.compile(r'[\w.+-]+@[\w-]+(\.[\w-]+)+')
TID = re.compile(r'\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\s+\d{1,2}:\d{2}(:\d{2})?\s*(AM|PM)?\s*(UTC|GMT|CET|CEST)\b', re.I)
UTTRYCK = re.compile(r'for the (exclusive|sole) use of|downloaded by|printed by|prepared for|licensed to|'
                     r'this (report|document) is (intended|provided) (for|to)|distributed to', re.I)
KANT = 0.06  # ytterkanten: de yttersta 6 % av sidans bredd och höjd


def _fitz():
    try:
        import pymupdf as m
    except ImportError:
        import fitz as m
    return m


def _rader(sida):
    """Textraderna på sidan: (text, ruta, lodrätt eller snett)."""
    for block in sida.get_text('dict').get('blocks', []):
        for rad in block.get('lines', []):
            text = ''.join(s.get('text', '') for s in rad.get('spans', [])).strip()
            if text:
                dx, dy = rad.get('dir', (1, 0))
                yield text, _fitz().Rect(rad['bbox']), abs(dy) > 0.1 or dx < 0


def _misstankt(text: str) -> bool:
    return bool(EPOST.search(text) or TID.search(text) or UTTRYCK.search(text))


def _i_kanten(ruta, sida) -> bool:
    b, h = sida.rect.width, sida.rect.height
    return ruta.x1 <= b * KANT or ruta.x0 >= b * (1 - KANT) or ruta.y1 <= h * KANT or ruta.y0 >= h * (1 - KANT)


def hitta(doc) -> dict[int, list[tuple[str, object]]]:
    """Vattenstämpelns rader per sida (index från 0): text och ruta."""
    misstankta = {i: [(t, r, sned) for t, r, sned in _rader(doc[i]) if _misstankt(t)] for i in range(doc.page_count)}
    # Samma text på minst hälften av sidorna (siffror bortsedda, sidnumret kan stå i den) är stämpeln.
    antal: dict[str, int] = {}
    for rader in misstankta.values():
        for t in {re.sub(r'\d+', '#', t) for t, _, _ in rader}:
            antal[t] = antal.get(t, 0) + 1
    ofta = {t for t, n in antal.items() if doc.page_count >= 2 and n >= max(2, doc.page_count / 2)}
    ut: dict[int, list[tuple[str, object]]] = {}
    for i, rader in misstankta.items():
        for t, r, sned in rader:
            if sned or _i_kanten(r, doc[i]) or re.sub(r'\d+', '#', t) in ofta:
                ut.setdefault(i, []).append((t, r))
    return ut


def rensa(doc, sidor: list[int] | None = None) -> dict[int, list[str]]:
    """Tar bort vattenstämpelns text på sidorna (index från 0; alla när sidor är None). Bara texten under raderna tas
    bort – inga bilder eller linjer, och ingen vit ruta läggs över. Ger de borttagna raderna per sida."""
    fitz = _fitz()
    borta: dict[int, list[str]] = {}
    for i, rader in hitta(doc).items():
        if sidor is not None and i not in sidor:
            continue
        sida = doc[i]
        for t, r in rader:
            sida.add_redact_annot(r, fill=False)
            borta.setdefault(i, []).append(t)
        kw = {'images': getattr(fitz, 'PDF_REDACT_IMAGE_NONE', 0)}
        if hasattr(fitz, 'PDF_REDACT_LINE_ART_NONE'):
            kw['graphics'] = fitz.PDF_REDACT_LINE_ART_NONE
        sida.apply_redactions(**kw)
    return borta


def kvar(doc, sidor: list[int] | None = None) -> dict[int, list[str]]:
    """Det som fortfarande ser ut som en stämpel – e-post eller tidsstämpel i ytterkanten, eller lodrätt."""
    ut: dict[int, list[str]] = {}
    for i in range(doc.page_count) if sidor is None else sidor:
        for t, r, sned in _rader(doc[i]):
            if _misstankt(t) and (sned or _i_kanten(r, doc[i])):
                ut.setdefault(i, []).append(t)
    return ut


def ruta(text: str, sida):
    """--beskar "x0,y0,x1,y1" (andelar av sidan, 0–1) som en ruta i sidans koordinater."""
    v = [float(x) for x in re.split(r'[,\s]+', text.strip()) if x]
    if len(v) != 4 or not (0 <= v[0] < v[2] <= 1 and 0 <= v[1] < v[3] <= 1):
        raise ValueError('beskär anges som x0,y0,x1,y1 – andelar av sidan mellan 0 och 1, t.ex. 0.06,0.4,0.94,0.86')
    b, h = sida.rect.width, sida.rect.height
    return _fitz().Rect(v[0] * b, v[1] * h, v[2] * b, v[3] * h)


def main():
    if len(sys.argv) not in (2, 3):
        print(__doc__)
        sys.exit(1)
    fitz = _fitz()
    doc = fitz.open(sys.argv[1])
    if len(sys.argv) == 2:
        for i, rader in hitta(doc).items():
            for t, _ in rader:
                print(f's{i + 1}: {t}')
        return
    borta = rensa(doc)
    doc.save(sys.argv[2], garbage=4, deflate=True)
    n = sum(len(v) for v in borta.values())
    print(f'Vattenstämpeln borttagen: {n} rader på {len(borta)} av {doc.page_count} sidor.')
    for i, rader in kvar(doc).items():
        print(f'Kvar på s{i + 1}: {" | ".join(rader)} – beskär sidan.')


if __name__ == '__main__':
    main()
