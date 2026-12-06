"""Rapporthämtningen: bolagens egna kvartalsrapporter och presentationer för innehaven i portföljerna och bolagen på
bevakningslistan, som text att läsa och markera på sajten (/rapportlasning/<id>/). Körs i arbetsflödet .github/workflows/rapporter.yml, eftersom
GitHub når MFN, Cision, SEC och bolagens webbplatser och Claudes arbetsmiljö inte gör det.

Vilka: innehaven i portföljfilerna och raderna i rapportkalendern (bevakning/rapporter.yaml) med datum de senaste
DAGAR dagarna (eller från FRAN) – och bolagen på bevakningslistan (scripts/bevakningslista.py) med rapportdagarna ur
Börsdatas kalender som kursjobbet sparar (bevakning/data/bevakningsrapporter.yaml). Innehaven tas först, så att MAX
aldrig tränger undan dem; ett bevakningsbolag utanför Norden och USA hämtas bara när det har en källa i
bevakning/kallor/rapporter.yaml (ir, rapport/presentation eller sec), annars står det i en samlad notis. Var: nordiska bolag ur pressmeddelandet på MFN (också de som kommer från Cision) eller
Cision – rapporten och, när den bifogats eller kommit som eget pressmeddelande, presentationen –, amerikanska ur SEC
(8-K, pressmeddelandet med resultatet, EX-99.1, och en presentation i PDF bland bilagorna), utländska som lämnar 6-K ur
SEC när `sec: true`, och alla bolag med `ir:` i bevakning/kallor/rapporter.yaml ur bolagets IR-sida (PDF-länkar som
matchar perioden, också på kvartalets egen sida ett steg ned) eller med `rapport:`/`presentation:` ur en direkt
adress. Presentationen hämtas för alla bolag utom de med `presentation: false`; en PDF med stående sidor är inte
bildspelet och prövas inte vidare. Rapporten blir Markdown (pymupdf4llm: rubriker, stycken, tabeller); presentationen
en bild per sida (JPEG i grenen filer, serverad av Workern på /filer/…) och sidans text under. Filerna:
rapportdokument/ÅÅÅÅ/<rapportens id>-rapport.md och -presentation.md (fälten i rapportdokument/_om-rapportdokument.md).
Ett dokument som redan hämtats hämtas inte igen. Inget analyshusmaterial – bara bolagens eget.

Miljö: BOLAG (id, kommaseparerade; tomt = alla), DAGAR (standard 10), FRAN (ÅÅÅÅ-MM-DD), MAX (dokument per körning,
standard 60), BEVAKNING (nej = bara innehaven), PROVKORNING, FILER (sökvägen till en utcheckning av grenen filer), SOND (adresser att visa, som i
källjobbet), EDGAR_KONTAKT.
"""
from __future__ import annotations

import datetime as dt
import gzip
import html
import io
import json
import os
import re
import sys
import urllib.parse
from pathlib import Path

import yaml

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kallor import HamtFel, LankParser, hamta, innehaven, slug  # noqa: E402
import bevakningslista  # noqa: E402

ROT = Path(__file__).resolve().parent.parent
UT = ROT / 'rapportdokument'
KONF = ROT / 'bevakning' / 'kallor' / 'rapporter.yaml'
RSS = ROT / 'bevakning' / 'kallor' / 'rss.yaml'
STHLM = dt.timezone(dt.timedelta(hours=1))
PROV = os.environ.get('PROVKORNING', '').lower() in ('1', 'true', 'yes')
FILER = Path(os.environ['FILER']) if os.environ.get('FILER') else None
def _sajt():
    try:
        import yaml
        d = yaml.safe_load((Path(__file__).resolve().parent.parent / 'sajt.yaml').read_text(encoding='utf-8')) or {}
        return str(d.get('adress') or 'https://noterat.example.se').rstrip('/')
    except Exception:
        return 'https://noterat.example.se'
SAJT = _sajt()  # sajtens adress ur sajt.yaml
MAX_DOK = int(os.environ.get('MAX') or 60)
MED_BEV = os.environ.get('BEVAKNING', '').strip().lower() not in ('nej', 'no', 'false', '0')
NORDEN = re.compile(r'Stockholm|Helsinki|Oslo|Copenhagen|First North', re.I)
USA = re.compile(r'NYSE|Nasdaq \(USA\)', re.I)
RAPPORT_RE = re.compile(
    r'delårsrapport|interim|kvartalsrapport|quarterly|bokslutskommunik|year[- ]end|half[- ]year|halvårs|six months|nine months|'
    r'first quarter|second quarter|third quarter|fourth quarter|full[- ]year|results|resultat|tanshin|financial (results|statements)|'
    r'osavuosikatsaus|tilinpäätös|liiketoimintakatsaus|business review|business update|trading[ _-]update|trading[ _-]statement|'
    r'interim management statement|pre[ _-]close|agm statement|sales update|chiffre d.affaires|ricavi|\bq[1-4]\b|\b[1-4]q|\b9m\b|\bh[12]\b',
    re.I,
)
PRES_RE = re.compile(r'presentation|presentaatio|slides|investor deck|earnings deck|earnings call|webcast|explanatory material|briefing material|results materials?', re.I)
BORT_RE = re.compile(r'notice|kallelse|policy|stämma|\bagm\b|prospect|esg|sustainab|hållbarhet|remuneration|ersättning|code of|factsheet|fact ?book|transcript|transkript', re.I)
# Pressmeddelanden som bara aviserar rapporten eller presentationen ("Invitation to presentation of …", "… to publish …
# on October 23", "… will be presented Wednesday") – de har ofta en PDF av själva meddelandet, som inte är rapporten.
INBJUDAN_RE = re.compile(
    r'invitation|inbjudan|kutsu|will be (presented|published)|to publish|publish(es)? .{0,80}\bon (\d|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|mon|tue|wed|thu|fri)|'
    r'presenteras|publiceras den|offentliggörs|capital markets day|kapitalmarknadsdag', re.I)
# MFN:s sida för bolaget: egna pressmeddelanden (/a/…) och de som kommer från Cision (/cis/a/…).
MFN_SIDA = re.compile(r'<span class="compressed-date">(\d{4}-\d{2}-\d{2})</span>.*?<a class="title-link item-link" href="(/(?:cis/)?a/[^"]+)" title="([^"]*)"', re.S)
# Länkar till dokument: PDF:er, men också dokument utan .pdf i adressen (Sitecore: .ashx, /assets/pdf/…, p_Doc_Ref=…).
PDF_HREF = re.compile(r'\.(pdf|ashx)($|[?#])|/pdf/[^/?#]+($|[?#])|[?&]p_Doc_Ref=', re.I)
# Utskrifter av telefonkonferensen och material från tredje part (Quartr) – också när bara mappen säger det
# (feed.mfn.se/…/quartr-transcript/…/q3-2026.pdf).
TREDJE_RE = re.compile(r'transcript|transkript|quartr', re.I)
# Presentationer som inte är kvartalets: den allmänna investerarpresentationen, inför tyst period, kapitalmarknadsdag.
ALLMAN_RE = re.compile(r'investor[ _-]?(presentation|deck)|general[ _-]?presentation|company[ _-]?presentation|roadshow|pre[ _-]?silent|capital[ _-]?markets?|\bcmd\b|debt[ _-]?(ir|investor)', re.I)
# Finska rubriker – finländska bolag lämnar samma rapport på finska och engelska samma minut; den engelska tas.
FINSKA_RE = re.compile(r'osavuosikatsaus|liiketoimintakatsaus|puolivuosikatsaus|tilinpäätöstiedote|tammi|syyskuu|kesäkuu|maaliskuu|joulukuu|\boyj:n\b|valmetin|konecranesin', re.I)
SEC_TICKERS = 'https://www.sec.gov/files/company_tickers.json'
SEC_SUBM = 'https://data.sec.gov/submissions/CIK{cik:010d}.json'

notiser: list[str] = []


def logg(rad: str = ''):
    print(rad, flush=True)


def notis(rad: str):
    notiser.append(rad)
    logg(rad)


def idag() -> dt.date:
    return dt.datetime.now(STHLM).date()


# ---------------------------------------------------------------- perioden


def periodkod(rapport: str) -> str:
    """'Q3 2026' → q3-2026; 'Q2 2026/27 (halvår …)' → q2-2026-27; '9M 2026' → 9m-2026."""
    s = re.split(r'\(| och | and ', str(rapport))[0].strip()
    m = re.fullmatch(r'(20\d\d)[- ]?q([1-4])', s.lower())  # 2026-Q3 → q3-2026
    if m:
        return f'q{m.group(2)}-{m.group(1)}'
    return slug(s.replace('/', '-')) or 'rapport'


def kvartal(rapport: str) -> int:
    """Kvartalet perioden slutar i: 'Q3 2026' → 3, '9M 2026' → 3, 'H1' → 2, helår → 4; 0 när det inte framgår."""
    s = str(rapport).lower()
    q = re.search(r'\bq([1-4])\b|\b([1-4])q\b', s)
    return int(q.group(1) or q.group(2)) if q else (3 if '9m' in s else 2 if re.search(r'\bh1\b|halv|half', s) else 4 if re.search(r'helår|full|bokslut|year', s) else 0)


def periodord(rapport: str) -> tuple[list[str], list[str]]:
    """Årsord och kvartalsord för att känna igen perioden i en länk eller rubrik."""
    s = str(rapport).lower()
    ar = re.findall(r'20\d\d', s)
    ar += [a[2:] for a in ar] + re.findall(r'/(\d\d)\b', s)
    kv = {
        1: ['q1', '1q', 'first quarter', 'första kvartalet', 'three months', 'january-march', 'januari–mars', 'januari-mars', 'jan-mar', '1st quarter', '1stquarter'],
        2: ['q2', '2q', 'second quarter', 'andra kvartalet', 'half', 'halvår', 'h1', 'six months', 'january-june', 'januari-juni', 'januari–juni', 'jan-jun', 'interim',
            'april-june', 'april-juni', 'apr-jun', '2nd quarter', '2ndquarter'],
        3: ['q3', '3q', 'third quarter', 'tredje kvartalet', 'nine months', '9m', 'january-september', 'januari-september', 'januari–september', 'jan-sep',
            'july-september', 'juli-september', 'jul-sep', '3rd quarter', '3rdquarter'],
        4: ['q4', '4q', 'fourth quarter', 'fjärde kvartalet', 'full year', 'full-year', 'year-end', 'bokslut', 'annual results', 'fy',
            'october-december', 'oktober-december', 'oct-dec', 'okt-dec', '4th quarter', '4thquarter', 'prelim'],
    }.get(kvartal(rapport), [])
    return list(dict.fromkeys(ar)), kv


MANADER = [('january', 'januari', 'jan'), ('february', 'februari', 'feb'), ('march', 'mars', 'mar'), ('april', 'april', 'apr'),
           ('may', 'maj', 'may'), ('june', 'juni', 'jun'), ('july', 'juli', 'jul'), ('august', 'augusti', 'aug'),
           ('september', 'september', 'sep'), ('october', 'oktober', 'oct'), ('november', 'november', 'nov'), ('december', 'december', 'dec')]


def datumord(d: dt.date) -> list[str]:
    """Rapportdagen som den brukar stå i adresser och länktexter: 2026-10-22, 20261022, 261022, 22-october-2026,
    22 okt 2026, 22-nov-26, october-22-2026 …"""
    ut = [d.isoformat(), d.strftime('%Y%m%d'), d.strftime('%y%m%d'), d.strftime('%Y.%m.%d'), d.strftime('%Y %m %d')]
    for namn in dict.fromkeys(MANADER[d.month - 1] + ('okt',) * (d.month == 10)):
        for ar in (str(d.year), str(d.year)[2:]):
            ut += [f'{d.day}-{namn}-{ar}', f'{d.day:02d}-{namn}-{ar}', f'{d.day} {namn} {ar}', f'{d.day:02d} {namn} {ar}', f'{namn}-{d.day}-{ar}', f'{namn} {d.day}, {ar}']
    return ut


def brutet_ar(t: str, a: str) -> bool:
    """Ett brutet räkenskapsår skrivet som två år i följd, där periodens år är det första eller det andra:
    "q2fy2627", "q2-fy-26-27", "q4 202526", "2025/26" – året före eller efter står intill (Coffee Stain, Dustin,
    Embracer). Bara när talen står för sig själva eller efter q/fy, så att ett löpnummer inte räknas som ett år."""
    n = int(a)
    fore, efter = f'{(n - 1) % 100:02d}', f'{(n + 1) % 100:02d}'
    start = r'(?:(?<![0-9a-z])|(?<=fy)|(?<=q[1-4])|(?<=[1-4]q))'
    return bool(re.search(rf'{start}(?:20)?{a}[ ./-]?(?:20)?{efter}(?![0-9])|{start}(?:20)?{fore}[ ./-]?(?:20)?{a}(?![0-9])', t))


def poang(text: str, ar: list[str], kv: list[str], dag: dt.date | None = None) -> int:
    """0 när året saknas – fyrsiffrigt, eller tvåsiffrigt som eget tal eller efter kvartalet (q3-26, 3q26, fy26) –,
    annars 1 och 2 för varje kvartalsord; rapportdagen i texten (22-october-2026, 20261022) ger 2 till och räknas
    som året."""
    t = text.lower().replace('_', ' ')
    datum = bool(dag) and any(re.search(rf'(?<![0-9a-z]){re.escape(x)}(?![0-9])', t) for x in datumord(dag))
    if datum:
        return 3 + sum(2 for k in kv if k in t)
    # Rapportmånaden och året utan dag ("kgr-trading-update-november-2026.pdf") – trading updates heter ofta så, utan
    # kvartal i namnet; räknas som året plus ett kvartalsord.
    if dag and any(re.search(rf'(?<![0-9a-z]){n}[ .-]?(?:{d.year}|{str(d.year)[2:]})(?![0-9])', t)
                   for d in (dag,) for n in dict.fromkeys(MANADER[dag.month - 1])):
        return 3 + sum(2 for k in kv if k in t)
    if ar:
        fyra = [a for a in ar if len(a) == 4]
        tva = [a for a in ar if len(a) == 2]
        if not (any(a in t for a in fyra) or any(re.search(rf'(?<![0-9a-z]){a}(?![0-9a-z])|(?:q[1-4]|[1-4]q|h[12]|fy|9m)[ ./-]?{a}(?![0-9])', t) for a in tva)
                or any(brutet_ar(t, a) for a in tva)):
            return 0
    return 1 + sum(2 for k in kv if k in t)


def forskjut(rad: dict, konf: dict) -> dict:
    """Raden med periodens år flyttat ar_forskjutning år (bevakning/kallor/rapporter.yaml) – för bolag vars räkenskapsår
    bär nästa års namn (Veeva: kalenderns "Q3 2026" heter Q3 FY2027 hos bolaget). Bara för att känna igen dokumenten;
    rapportens id och period står kvar som i kalendern."""
    n = int(konf.get('ar_forskjutning') or 0)
    if not n:
        return rad
    return {**rad, 'rapport': re.sub(r'20\d\d', lambda m: str(int(m.group()) + n), str(rad['rapport']))}


def fyll(mall: str, rad: dict) -> str:
    """Mallen för en adress: {q} q3, {Q} Q3, {n} 3, {ar} 2026, {ar2} 26 (periodens år), {datum} rapportdagen
    (ÅÅÅÅ-MM-DD), {ar_pub} och {manad} rapportdagens år och månad (2026, 10)."""
    ar, _ = periodord(rad['rapport'])
    n = kvartal(rad['rapport'])
    d = dt.date.fromisoformat(str(rad['datum']))
    varden = {'q': f'q{n}' if n else '', 'Q': f'Q{n}' if n else '', 'n': str(n or ''), 'ar': ar[0] if ar else '',
              'ar2': ar[0][2:] if ar else '', 'datum': d.isoformat(), 'ar_pub': str(d.year), 'manad': f'{d.month:02d}'}
    return re.sub(r'\{(q|Q|n|ar|ar2|datum|ar_pub|manad)\}', lambda m: varden[m.group(1)], str(mall))


# ---------------------------------------------------------------- källorna


def text_x(b: bytes, ct: str = '') -> str:
    """Som kallor.text_av, men en sida som ska vara UTF-8 och har ett trasigt tecken avkodas med ersättningstecken i
    stället för att tolkas som UTF-16 (då försvinner alla länkar)."""
    m = re.search(r'charset=["\']?([\w-]+)', ct or '')
    if b[:2] in (b'\xff\xfe', b'\xfe\xff'):
        return b.decode('utf-16', 'replace')
    for enc in ([m.group(1)] if m else []) + ['utf-8']:
        try:
            return b.decode(enc)
        except (UnicodeDecodeError, LookupError):
            continue
    try:
        return b.decode((m.group(1) if m else 'utf-8'), 'replace')
    except LookupError:
        return b.decode('utf-8', 'replace')


def hamta_x(url: str, **kw) -> tuple[bytes, str, str]:
    """Som kallor.hamta, men packar upp svar som kommer gzip-packade fast ingen bett om det (en del webbplatser)."""
    b, ct, slut = hamta(url, **kw)
    if b[:2] == b'\x1f\x8b':
        try:
            b = gzip.decompress(b)
        except (OSError, EOFError):
            pass
    return b, ct, slut


# Modular Finance (Datablocks): många svenska IR-sidor hämtar rapportarkivet i webbläsaren med en token – i ett skript
# (widget: "archive", token: "…"), i MFN:s WordPress-block (data-block="archive-v2" data-token="…") eller i en iframe.
# Samma token ger arkivet som färdig HTML med PDF-länkarna (storage.mfn.se) på widget.datablocks.se.
DATABLOCKS_RE = re.compile(
    r'widget\s*:\s*["\'](?:archive|report)[\w-]*["\'][^}]{0,300}?token\s*:\s*["\']([0-9a-f-]{36})["\']'
    r'|token\s*:\s*["\']([0-9a-f-]{36})["\'][^}]{0,300}?widget\s*:\s*["\'](?:archive|report)[\w-]*["\']'
    r'|data-block=["\'](?:archive|report)[\w-]*["\'][^>]{0,200}?data-token=["\']([0-9a-f-]{36})["\']'
    r'|widget\.datablocks\.se/api/rose/widgets/(?!subscribe)[\w-]+\?token=([0-9a-f-]{36})', re.I | re.S)
DATABLOCKS_URL = 'https://widget.datablocks.se/api/rose/widgets/wrapper-v2?token={}'


def datablocks_adresser(t: str) -> list[str]:
    """Adresserna till rapportarkiven (Datablocks) som sidan hämtar med JavaScript."""
    return [DATABLOCKS_URL.format(next(g for g in m if g)) for m in dict.fromkeys(DATABLOCKS_RE.findall(t))][:3]


def pdf_ur_kallkod(t: str) -> list[tuple[str, str]]:
    """PDF-adresser som bara står i sidans källkod, med texten bredvid som länktext: i sidor från ett CMS står dokumentet
    som data ({"file": "https://cdn…/d4c0….pdf", "title": "Interim report Q3 2026", "year": 2026}) och filnamnet
    säger ingenting – då blir titeln och året texten; annars filnamnet."""
    t = t.replace('\\/', '/').replace('\\u002F', '/').replace('\\u002f', '/')
    ut: dict[str, str] = {}
    traffar = list(PDF_I_TEXT.finditer(t))
    for i, m in enumerate(traffar):
        u = html.unescape(m.group(0))
        if u in ut:
            continue
        borjan = max(t.rfind('{', max(0, m.start() - 500), m.start()), (traffar[i - 1].end() if i else 0))
        slut = min(m.end() + 500, traffar[i + 1].start() if i + 1 < len(traffar) else len(t))
        bit = t[max(0, borjan):slut]
        etiketter = re.findall(r'"(?:title|name|label|heading|titel|rubrik)"\s*:\s*"([^"]{2,150})"', bit)
        ar = re.findall(r'"(?:year|ar)"\s*:\s*"?(20\d\d)', bit)
        ut[u] = ' '.join(etiketter[:1] + ar[:1]).strip() or urllib.parse.unquote(u.split('?')[0].rsplit('/', 1)[-1])
    return list(ut.items())


def lankar(url: str, med_kallkod: bool = False) -> list[tuple[str, str]]:
    """Länkarna på sidan (adress, text). med_kallkod: också PDF-adresser som bara står i sidans källkod – sidor som
    byggs med JavaScript har ofta dokumenten som data i sidan –, med filnamnet som text, och länkarna i sidans
    rapportarkiv hos Modular Finance (Datablocks)."""
    b, ct, slut = hamta_x(url, timeout=60, paus=0.7)
    t = text_x(b, ct)
    p = LankParser()
    p.feed(t)
    ut = [(urllib.parse.urljoin(slut, html.unescape(h)), html.unescape(x or '')) for h, x in p.lankar if h and not h.startswith(('FORM', 'mailto:', 'javascript:'))]
    if med_kallkod:
        sedda = {h for h, _ in ut}
        ut += [(u, x) for u, x in pdf_ur_kallkod(t) if u not in sedda]
        for w in datablocks_adresser(t):
            if w == url:
                continue
            try:
                ut += [(h, x or urllib.parse.unquote(h.split('?')[0].rsplit('/', 1)[-1])) for h, x in lankar(w)]
            except HamtFel as e:
                logg(f'  rapportarkivet {w} gick inte att hämta ({e})')
    return ut


def samma_webbplats(a: str, b: str) -> bool:
    va, vb = (urllib.parse.urlsplit(x).netloc.lower().split(':')[0] for x in (a, b))
    return va.split('.')[-2:] == vb.split('.')[-2:]


def klassa(namn: str) -> str | None:
    if BORT_RE.search(namn):
        return None
    if PRES_RE.search(namn):
        return 'presentation'
    return 'rapport'


def fran_pressmeddelande(sida: str, rubrik: str, kalla: str, krav_namn: bool = False, som_presentation: bool = False) -> list[dict]:
    """PDF:erna i ett pressmeddelande (MFN eller Cision): rapporten och, när den bifogats, presentationen.
    krav_namn: rubriken säger inte att det är rapporten, så PDF:ens namn måste göra det. som_presentation: ett eget
    pressmeddelande med presentationen – dess PDF:er är presentationen (sidorna prövas när den hämtas)."""
    ut = []
    for href, txt in lankar(sida):
        if not re.search(r'storage\.mfn\.se/.+\.pdf|mb\.cision\.com/.+\.pdf', href, re.I):
            continue
        namn = f'{txt} {urllib.parse.unquote(href.rsplit("/", 1)[-1])}'
        slag = klassa(namn)
        if slag == 'rapport' and som_presentation:
            slag = 'presentation'
        if slag == 'rapport' and krav_namn and not RAPPORT_RE.search(namn):
            continue
        if slag:
            ut.append({'slag': slag, 'url': href, 'titel': rubrik, 'namn': txt or href.rsplit('/', 1)[-1], 'kalla': kalla, 'sida': sida})
    # Den första PDF:en som inte är en presentation är rapporten; fler "rapporter" (bilagor) tas inte med.
    rapporter = [x for x in ut if x['slag'] == 'rapport']
    return ([rapporter[0]] if rapporter else []) + [x for x in ut if x['slag'] == 'presentation'][:1]


def ur_flodet(poster: list[tuple[str, str, str]], dag: dt.date, kalla: str) -> list[dict]:
    """Rapporten och presentationen ur ett bolags pressmeddelanden (dag, adress, rubrik): pressmeddelandet närmast
    rapportdagen vars rubrik säger rapport – eller, när rubriken inte gör det ("Inwido is back on the growth track"),
    ett pressmeddelande på rapportdagen med en PDF som heter som en rapport. Aviseringar och inbjudningar räknas inte.
    Saknar det presentationen tas den ur ett eget pressmeddelande på rapportdagen eller de två dagarna efter."""
    fran, till = (dag - dt.timedelta(days=2)).isoformat(), (dag + dt.timedelta(days=6)).isoformat()

    def avstand(d: str) -> int:
        return abs((dt.date.fromisoformat(d) - dag).days)

    i_fonstret = sorted(
        (p for p in dict.fromkeys(poster) if fran <= p[0] <= till and not BORT_RE.search(p[2]) and not INBJUDAN_RE.search(p[2])),
        key=lambda p: (avstand(p[0]), bool(FINSKA_RE.search(p[2])), p[0] < dag.isoformat()),
    )
    ut: list[dict] = []
    sedda = set()
    for d, lank, rubrik in i_fonstret:
        rapportord = bool(RAPPORT_RE.search(rubrik))
        if not rapportord and avstand(d) > 1:
            continue
        sedda.add(lank)
        docs = fran_pressmeddelande(lank, rubrik, kalla, krav_namn=not rapportord)
        if any(x['slag'] == 'rapport' for x in docs):
            ut = docs
            break
    if not any(x['slag'] == 'presentation' for x in ut):
        for d, lank, rubrik in i_fonstret:
            if lank in sedda or not (dag.isoformat() <= d <= (dag + dt.timedelta(days=2)).isoformat()) or not PRES_RE.search(rubrik):
                continue
            pres = [x for x in fran_pressmeddelande(lank, rubrik, kalla, som_presentation=True) if x['slag'] == 'presentation']
            if pres:
                ut += pres[:1]
                break
    return ut


def nordiska(id_: str, b: dict, rad: dict, konf: dict, rss: dict) -> list[dict]:
    dag = dt.date.fromisoformat(str(rad['datum']))
    sluggar = [slug(x) for x in (konf.get('mfn') or []) + ((rss.get(id_) or {}).get('mfn') or [])]
    sluggar += [slug(b['sok']), slug(b['namn'])] + [slug(a) for a in b['alias'] if len(a) > 3]
    for s in dict.fromkeys(x for x in sluggar if len(x) >= 3):
        try:
            t = text_x(*hamta_x(f'https://mfn.se/all/a/{s}', paus=0.7)[:2])
        except HamtFel:
            continue
        poster = [(d, 'https://mfn.se' + l, html.unescape(r)) for d, l, r in MFN_SIDA.findall(t)]
        if not poster:
            continue
        docs = ur_flodet(poster, dag, 'MFN')
        if docs:
            return docs
        break
    # Cision, när MFN inte gav något.
    try:
        xml = text_x(*hamta_x(f"https://news.cision.com/se/ListItems?format=rss&q={urllib.parse.quote(b['sok'])}", paus=1.0)[:2])
    except HamtFel:
        return []
    poster = []
    for item in re.findall(r'<item>(.*?)</item>', xml, re.S):
        lank = (re.search(r'<link>([^<]+)</link>', item) or [None, ''])[1].strip()
        rubrik = html.unescape((re.search(r'<title>(.*?)</title>', item, re.S) or [None, ''])[1]).replace('<![CDATA[', '').replace(']]>', '').strip()
        pub = (re.search(r'<pubDate>([^<]+)</pubDate>', item) or [None, ''])[1]
        try:
            d = dt.datetime.strptime(pub[5:16], '%d %b %Y').date().isoformat()
        except ValueError:
            continue
        seg = (re.search(r'news\.cision\.com/\w+/([^/]+)/', lank) or [None, ''])[1]
        if seg.startswith(slug(b['sok'])[:6]):
            poster.append((d, lank, rubrik))
    return ur_flodet(poster, dag, 'Cision')


_cik: dict[str, int] | None = None


def sec(id_: str, b: dict, rad: dict, konf: dict) -> list[dict]:
    """8-K med punkt 2.02 (eller 6-K) runt rapportdagen: pressmeddelandet med resultatet (EX-99.1) som rapporten. Alla
    8-K med punkt 2.02 eller 7.01 och 6-K i fönstret gås igenom efter presentationen: en bilaga (EX-99.x) som heter
    presentation, slides eller liknande – den används bara när den är en PDF (sidorna som bilder), annars tas
    presentationen ur IR-sidan."""
    global _cik
    if _cik is None:
        tick = json.loads(text_x(*hamta(SEC_TICKERS, paus=0.2)[:2]))
        _cik = {str(v['ticker']).upper(): int(v['cik_str']) for v in tick.values()}
    t = str(konf.get('sec_ticker') or b['ticker']).upper().split('.')[0].replace(' ', '-')
    cik = konf.get('cik') or _cik.get(t)
    if not cik:
        notis(f"{b['namn']}: ingen CIK för {t} i SEC – sätt cik i bevakning/kallor/rapporter.yaml")
        return []
    sub = json.loads(text_x(*hamta(SEC_SUBM.format(cik=int(cik)), paus=0.2)[:2]))
    rec = sub.get('filings', {}).get('recent', {})
    dag = dt.date.fromisoformat(str(rad['datum']))
    fran, till = (dag - dt.timedelta(days=2)).isoformat(), (dag + dt.timedelta(days=6)).isoformat()
    rapporter, presentationer = [], []
    for form, d, acc, items in zip(rec.get('form', []), rec.get('filingDate', []), rec.get('accessionNumber', []), rec.get('items', [''] * 10**6)):
        if not (fran <= d <= till) or form not in ('8-K', '6-K', '10-Q', '10-K') or (form == '8-K' and not re.search(r'2\.02|7\.01', str(items))):
            continue
        # En del bolag lämnar pressmeddelandet med resultatet som bilaga (EX-99.1) till 10-Q i stället för i en 8-K.
        resultat = form in ('6-K', '10-Q', '10-K') or '2.02' in str(items)
        mapp = f'https://www.sec.gov/Archives/edgar/data/{int(cik)}/{acc.replace("-", "")}/'
        try:
            idx = text_x(*hamta(f'{mapp}{acc}-index.htm', paus=0.2)[:2])
        except HamtFel:
            continue
        ut, forsta_99_1 = [], None
        for rad_html in re.findall(r'<tr[^>]*>(.*?)</tr>', idx, re.S | re.I):
            celler = [re.sub(r'<[^>]+>', ' ', c).strip() for c in re.findall(r'<td[^>]*>(.*?)</td>', rad_html, re.S | re.I)]
            href = re.search(r'href="([^"]+\.(?:htm|html|pdf))"', rad_html, re.I)
            if not href or len(celler) < 4:
                continue
            typ, beskr = celler[3].upper(), celler[1]
            url = urllib.parse.urljoin(mapp, href.group(1))
            if not typ.startswith('EX-99'):
                continue
            if PRES_RE.search(beskr + ' ' + url):
                presentationer.append({'slag': 'presentation', 'url': url, 'titel': beskr, 'namn': beskr, 'kalla': 'SEC', 'sida': mapp})
            elif resultat and (typ.startswith('EX-99.1') if form != '6-K' else RAPPORT_RE.search(beskr + ' ' + url)) and not ut:
                ut.append({'slag': 'rapport', 'url': url, 'titel': beskr or f'{b["namn"]} {form} {d}', 'namn': beskr, 'kalla': 'SEC', 'sida': mapp})
            elif form == '6-K' and typ.startswith('EX-99.1') and not forsta_99_1:
                forsta_99_1 = {'slag': 'rapport', 'url': url, 'titel': beskr or f'{b["namn"]} {form} {d}', 'namn': beskr, 'kalla': 'SEC', 'sida': mapp}
        # En 6-K vars bilagor inte heter som en rapport ("pressreleasefinancialresul.htm"): EX-99.1 är pressmeddelandet.
        if not ut and forsta_99_1 and (presentationer or RAPPORT_RE.search(idx)):
            ut = [forsta_99_1]
        if ut and not rapporter:
            rapporter = ut
    # En PDF går före en HTML-bilaga; HTML-bilagan blir bildspelet bara när den har en bild per sida (Workiva).
    return rapporter + sorted(presentationer, key=lambda x: not PDF_HREF.search(x['url']))[:2]


def ir_sidor(id_: str, b: dict, rad: dict, konf: dict, behov: set[str] | None = None) -> list[dict]:
    """PDF-länkar på bolagets IR-sidor (bevakning/kallor/rapporter.yaml, ir) som matchar perioden – också PDF-adresser
    som bara står i sidans källkod. Platshållarna i adressen: se fyll(). Finns inte PDF:erna för perioden på sidan
    följs upp till tre länkar på samma webbplats som matchar perioden ("Interim report Q3 2026" → kvartalets egen
    sida), ett steg ned."""
    behov = behov or {'rapport', 'presentation'}
    ar, kv = periodord(rad['rapport'])
    dag = dt.date.fromisoformat(str(rad['datum']))
    basta: dict[str, tuple[int, dict]] = {}
    for mall in konf.get('ir') or []:
        start = fyll(str(mall), rad)
        att_besoka, besokta = [start], set()
        for djup in range(2):
            undersidor: dict[str, int] = {}
            for url in att_besoka:
                if url in besokta:
                    continue
                besokta.add(url)
                try:
                    lista = lankar(url, med_kallkod=True)
                except HamtFel as e:
                    (notis if djup == 0 else logg)(f"{b['namn']}: IR-sidan {url} gick inte att hämta ({e})")
                    continue
                for href, txt in lista:
                    namn = f'{txt} {urllib.parse.unquote(href)}'
                    p = poang(namn, ar, kv, dag)
                    # En länk utan .pdf i adressen men med "(pdf)" i länktexten är också en PDF (Swedbank:
                    # "Presentation Q3 2026 (pdf)" → …/download?id=…).
                    if PDF_HREF.search(href) or re.search(r'\(pdf\)\s*$', txt.strip(), re.I):
                        if TREDJE_RE.search(namn):
                            continue
                        # Slaget ur länktexten och filnamnet – inte mapparna ("reports--presentations/…/interim-review.pdf").
                        slag = klassa(f"{txt} {urllib.parse.unquote(href.split('?')[0].rsplit('/', 1)[-1])}")
                        if not slag or p < 2 or (slag == 'rapport' and not RAPPORT_RE.search(namn)):
                            continue
                        if slag == 'presentation' and ALLMAN_RE.search(namn):
                            p -= 1  # kvartalets presentation före den allmänna investerarpresentationen
                        if p > basta.get(slag, (0, {}))[0]:
                            basta[slag] = (p, {'slag': slag, 'url': href, 'titel': txt.strip() or href.rsplit('/', 1)[-1], 'namn': txt, 'kalla': 'IR', 'sida': url})
                    elif djup == 0 and p >= 3 and samma_webbplats(href, start) and href.split('#')[0] != url and not BORT_RE.search(namn) \
                            and not re.search(r'\.(xlsx?|docx?|pptx?|zip|mp[34]|jpe?g|png|ics)($|[?#])', href, re.I):
                        undersidor[href.split('#')[0]] = max(p, undersidor.get(href.split('#')[0], 0))
            if behov <= set(basta) or djup == 1:
                break
            att_besoka = [h for h, _ in sorted(undersidor.items(), key=lambda x: -x[1])][:3]
            if not att_besoka:
                break
            logg(f"  följer {', '.join(att_besoka)}")
    return [x for _, x in basta.values()]


def mallar(b: dict, rad: dict, konf: dict, behov: set[str]) -> list[dict]:
    """Direkta adresser till dokumenten (rapport: eller presentation: i bevakning/kallor/rapporter.yaml) – för bolag
    vars IR-sida byggs med JavaScript men vars PDF:er följer ett mönster. Platshållarna: se fyll()."""
    ut = []
    for slag in ('rapport', 'presentation'):
        varde = konf.get(slag)
        if slag not in behov or not varde or varde is True:
            continue
        for mall in [varde] if isinstance(varde, str) else varde:
            url = fyll(str(mall), rad)
            ut.append({'slag': slag, 'url': url, 'titel': f"{b['namn']} {rad['rapport']} – {slag}", 'namn': url.rsplit('/', 1)[-1], 'kalla': 'IR', 'sida': None})
    return ut


def uppladdade(b: dict, rad: dict, rid: str, behov: set[str]) -> list[dict]:
    """Originalen jag laddat upp i tabellen Rapporter (Workern, POST /api/rapportdokument) för rapporter som inte går att
    hämta: grenen filer, uppladdat/ÅÅÅÅ/<rapportens id>-<rapport|presentation>.pdf. De går före alla andra källor."""
    if not FILER:
        return []
    ut = []
    for slag in ('rapport', 'presentation'):
        fil = FILER / 'uppladdat' / rid[:4] / f'{rid}-{slag}.pdf'
        if slag in behov and fil.is_file():
            ut.append({'slag': slag, 'url': f'{SAJT}/filer/uppladdat/{rid[:4]}/{rid}-{slag}.pdf', 'titel': f"{b['namn']} {rad['rapport']} – {slag}",
                       'namn': fil.name, 'kalla': 'Uppladdad', 'sida': None, 'lokal': fil})
    return ut


# ---------------------------------------------------------------- konverteringen


def liggande(data: bytes) -> bool:
    """Bildspel har liggande sidor; ett pressmeddelande eller en rapport som PDF har stående. Minst hälften av de första
    sex sidorna ska vara liggande."""
    import pymupdf

    doc = pymupdf.open(stream=data, filetype='pdf')
    sidor = [doc[i].rect for i in range(min(6, doc.page_count))]
    return bool(sidor) and 2 * sum(r.width > r.height for r in sidor) >= len(sidor)


def rubriker_ned(md: str, steg: int = 2) -> str:
    return re.sub(r'^(#{1,6})\s', lambda m: '#' * min(6, len(m.group(1)) + steg) + ' ', md, flags=re.M)


def stada(md: str) -> str:
    md = re.sub(r'</?mark>', '', md)
    md = re.sub(r'<(script|style|iframe)[^>]*>.*?</\1>', '', md, flags=re.S | re.I)
    md = re.sub(r'<(?!/?(sup|sub|br)\b)[^>]+>', '', md)
    md = re.sub(r'\n{3,}', '\n\n', md)
    return md.strip() + '\n'


def rapport_pdf(data: bytes) -> tuple[str, int]:
    import pymupdf
    import pymupdf4llm

    doc = pymupdf.open(stream=data, filetype='pdf')
    delar = pymupdf4llm.to_markdown(doc, page_chunks=True, use_ocr=False, header=False, footer=False, ignore_images=True, show_progress=False)
    ut = []
    for i, d in enumerate(delar, 1):
        text = d.get('text', '').strip()
        if text:
            ut.append(f'*Sida {i}*\n\n{rubriker_ned(text)}')
    return stada('\n\n'.join(ut)), doc.page_count


def rapport_html(data: bytes, ct: str) -> str:
    from markdownify import markdownify

    t = text_x(data, ct)
    t = re.sub(r'<(script|style)[^>]*>.*?</\1>', '', t, flags=re.S | re.I)
    md = markdownify(t, heading_style='ATX', strip=['img', 'a'])
    md = re.sub(r'[ \t]+\n', '\n', md)
    return stada(rubriker_ned(md))


def presentation_pdf(data: bytes, rid: str) -> tuple[str, int, list[tuple[str, bytes]]]:
    import pymupdf

    doc = pymupdf.open(stream=data, filetype='pdf')
    delar, bilder = [], []
    for s in doc:
        n = s.number + 1
        bredd = s.rect.width or 1
        for b_px, kval in ((1280, 72), (1100, 65), (960, 60)):
            pix = s.get_pixmap(matrix=pymupdf.Matrix(b_px / bredd, b_px / bredd), alpha=False)
            jpg = pix.tobytes('jpeg', jpg_quality=kval)
            if len(jpg) < 260_000:
                break
        namn = f's{n:02d}.jpg'
        bilder.append((namn, jpg))
        rader = [re.sub(r'\s+', ' ', r).strip() for r in s.get_text('text').splitlines()]
        rader = [r for r in rader if r and not re.fullmatch(r'\d{1,3}', r)]
        titel = (rader[0] if rader else '')[:90]
        stycken = '\n\n'.join(rader[1:]) if len(rader) > 1 else ''
        delar.append(f'### Bild {n}{" – " + titel if titel else ""}\n\n![Bild {n}](/filer/rapportdokument/{rid}-presentation/{namn})\n\n{stycken}'.rstrip())
    return stada('\n\n'.join(delar)), doc.page_count, bilder


def presentation_html(data: bytes, ct: str, url: str, rid: str, headers: dict | None = None) -> tuple[str, int, list[tuple[str, bytes]]]:
    """En presentation som HTML med en bild per sida – SEC:s bilagor från Workiva: <IMG src="…001.jpg"> med sidans
    text gömd under bilden. Bilderna hämtas och blir sidorna (JPEG, som för en PDF), texten efter varje bild sidans
    text. Färre än tre bilder, eller stående bilder, är inget bildspel (ValueError)."""
    import pymupdf

    t = re.sub(r'<(script|style)[^>]*>.*?</\1>', '', text_x(data, ct), flags=re.S | re.I)
    delar = re.split(r'(<img\b[^>]*>)', t, flags=re.I)
    sidor = []
    for i in range(1, len(delar), 2):
        m = re.search(r'\bsrc=["\']?([^"\'\s>]+)', delar[i], re.I)
        if m:
            text = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', delar[i + 1] if i + 1 < len(delar) else ''))).strip()
            sidor.append((urllib.parse.urljoin(url, html.unescape(m.group(1))), text))
    if len(sidor) < 3:
        raise ValueError(f'{len(sidor)} bilder – inget bildspel')
    md, bilder = [], []
    for n, (src, text) in enumerate(sidor[:120], 1):
        img = hamta_x(src, timeout=60, paus=0.2, headers=headers)[0]
        pix = pymupdf.Pixmap(img)
        if n == 1 and pix.width <= pix.height:
            raise ValueError('stående bilder – inte bildspelet')
        if pix.alpha or pix.n > 3:
            pix = pymupdf.Pixmap(pymupdf.csRGB, pix)
            if pix.alpha:
                pix = pymupdf.Pixmap(pix, 0)
        if pix.width > 1280:
            pix = pymupdf.Pixmap(pix, 1280, round(pix.height * 1280 / pix.width), None)
        namn = f's{n:02d}.jpg'
        bilder.append((namn, pix.tobytes('jpeg', jpg_quality=72)))
        md.append(f'### Bild {n}\n\n![Bild {n}](/filer/rapportdokument/{rid}-presentation/{namn})\n\n{text}'.rstrip())
    return stada('\n\n'.join(md)), len(bilder), bilder


# ---------------------------------------------------------------- filerna


# Börsen ur tickerns ändelse (Yahoo-formen på bevakningslistan) – samma ord som portföljfilernas bors, så att NORDEN och
# USA väljer källan. Utan ändelse: noterad i USA.
BORS_AV_ANDELSE = {'ST': 'Nasdaq Stockholm', 'HE': 'Nasdaq Helsinki', 'CO': 'Nasdaq Copenhagen', 'OL': 'Oslo Børs', 'IC': 'Nasdaq Iceland'}


def bevakade() -> dict:
    """Bolagen på bevakningslistan nu (inte borttagna, inte innehav) i samma form som innehaven():
    id → {namn, ticker, bors, alias, sok, bevakning: True}."""
    ut = {}
    for b in bevakningslista.lista(ROT):
        t = str(b.get('ticker') or '').strip()
        m = re.search(r'\.([A-Z]{1,3})$', t, re.I)
        bors = (BORS_AV_ANDELSE.get(m.group(1).upper()) or m.group(1).upper()) if m else ('NYSE' if t else '')
        namn = str(b.get('namn') or b['id'])
        sok = re.sub(r'\s+(A|B|C)$', '', namn).strip()
        ut[b['id']] = {'namn': namn, 'ticker': t, 'bors': bors, 'alias': [], 'sok': sok, 'bevakning': True}
    return ut


def befintliga() -> tuple[dict, dict]:
    """(bolag, period) → rapportens id, ur rapportlasning/ och rapportdokument/; och id → slagen som redan hämtats."""
    rid, har = {}, {}
    for mapp in (ROT / 'rapportlasning', UT):
        for p in mapp.rglob('*.md') if mapp.exists() else []:
            if p.name.startswith(('_', '.')):
                continue
            m = re.match(r'^---\n(.*?)\n---', p.read_text(encoding='utf-8'), re.S)
            d = yaml.safe_load(m.group(1)) if m else {}
            if mapp == UT:
                rid.setdefault((str(d.get('bolag')), periodkod(d.get('period', ''))), d.get('rapport'))
                har.setdefault(d.get('rapport'), set()).add(d.get('slag'))
            else:
                for b in d.get('bolag') or []:
                    rid.setdefault((str(b), periodkod(d.get('period', '') or '')), p.stem)
    return rid, har


def skriv(rid: str, id_: str, rad: dict, dok: dict, text: str, sidor: int, storlek: int, bilder: int, fmt: str):
    ar = rid[:4]
    fil = UT / ar / f'{rid}-{dok["slag"]}.md'
    huvud = {
        'rapport': rid,
        'bolag': id_,
        'period': str(rad['rapport']),
        'slag': dok['slag'],
        'titel': dok['titel'][:200],
        'url': dok['url'],
        'kalla': dok['kalla'],
        'kalla_sida': dok.get('sida'),
        'publicerad': dt.date.fromisoformat(str(rad['datum'])),
        'hamtad': dt.datetime.now(STHLM).replace(microsecond=0).isoformat(),
        'format': fmt,
        'sidor': sidor,
        'storlek_mb': round(storlek / 1e6, 1),
    }
    if bilder:
        huvud['bilder'] = bilder
    if PROV:
        logg(f'  (provkörning) skulle skriva {fil.relative_to(ROT)} – {len(text)} tecken, {sidor} sidor, {bilder} bilder')
        return
    fil.parent.mkdir(parents=True, exist_ok=True)
    fil.write_text('---\n' + yaml.safe_dump(huvud, allow_unicode=True, sort_keys=False, width=10_000) + '---\n\n' + text, encoding='utf-8')


PDF_I_TEXT = re.compile(r'https?://[^"\'\s<>()\\]+?\.pdf(?:\?[^"\'\s<>()\\]*)?', re.I)
SIDOR_RE = re.compile(RAPPORT_RE.pattern + '|' + PRES_RE.pattern + r'|investor|investerare|report|rapport|financ|library|archive|arkiv|download', re.I)


def sond_rapporter(poster: list[str]):
    """Sonden för rapporthämtningen: för en webbsida alla länkar till PDF:er och till sidor om rapporter och
    presentationer (inte bara de första), PDF-adresser som bara står i sidans källkod (sidor som byggs med JavaScript)
    och om sidan ser ut att byggas i webbläsaren; för en PDF antalet sidor och början av texten; för JSON och XML
    början och PDF-adresserna. 'adress|filter' visar bara länkarna som matchar filtret (reguljärt uttryck),
    'adress|rå:<text>' källkoden runt texten."""
    for post in poster:
        url, _, extra = post.partition('|')
        url = url.strip()
        filt = re.compile(extra, re.I) if extra and not extra.startswith(('rå:', 'raw:')) else None
        logg(f'## {url}' + (f'  (filter {extra})' if extra else ''))
        try:
            b, ct, slut = hamta_x(url, timeout=60, paus=0.7)
        except HamtFel as e:
            logg(f'  fel: {e}')
            continue
        logg(f'  {ct or "?"} · {len(b)} byte' + (f' · omdirigerad till {slut}' if slut != url else ''))
        if b[:5] == b'%PDF-':
            try:
                import pymupdf

                doc = pymupdf.open(stream=b, filetype='pdf')
                forsta = re.sub(r'\s+', ' ', doc[0].get_text('text') if doc.page_count else '').strip()
                logg(f'  PDF, {doc.page_count} sidor. Sida 1: {forsta[:400]}')
            except Exception as e:  # noqa: BLE001
                logg(f'  PDF (kunde inte läsas: {e})')
            continue
        t = text_x(b, ct)
        if extra.startswith(('rå:', 'raw:')):
            s = extra.split(':', 1)[1]
            i = t.find(s)
            logg('  rå: ' + (t[max(0, i - 300):i + 2500].replace('\n', ' ⏎ ') if i >= 0 else f'"{s}" finns inte i källkoden'))
            continue
        pdfer_i_text = list(dict.fromkeys(PDF_I_TEXT.findall(t.replace('\\/', '/'))))
        if 'html' not in ct.lower() and not t.lstrip().lower().startswith(('<!doctype html', '<html')):
            logg('  ' + t[:2000].replace('\n', ' ⏎ '))
            logg(f'  PDF-adresser i svaret: {len(pdfer_i_text)}')
            for u in pdfer_i_text[:150]:
                if not filt or filt.search(u):
                    logg(f'  - {u}')
            continue
        p = LankParser()
        p.feed(t)
        sedda: dict[str, str] = {}
        for h, txt in p.lankar:
            if h and not h.startswith(('FORM', 'mailto:', 'javascript:', '#')):
                sedda.setdefault(urllib.parse.urljoin(slut, html.unescape(h)), html.unescape(txt or ''))
        skript = len(re.findall(r'<script\b', t, re.I))
        ren = re.sub(r'<script.*?</script>|<style.*?</style>|<noscript.*?</noscript>', ' ', t, flags=re.S | re.I)
        ren = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', ren))).strip()
        ramverk = [n for n, m in (('Next.js', '__NEXT_DATA__'), ('Nuxt', '__NUXT__'), ('Angular', 'ng-version'), ('React', 'data-reactroot'), ('Q4', 'q4cdn'), ('Cision', 'cision'), ('MFN', 'mfn.se'), ('Datablocks', 'datablocks')) if m in t]
        pdf_l = [(h, x) for h, x in sedda.items() if re.search(r'\.pdf($|[?#])', h, re.I)]
        sid_l = [(h, x) for h, x in sedda.items() if (h, x) not in pdf_l and SIDOR_RE.search(f'{h} {x}')]
        js = len(sedda) < 15 or len(ren) < 400
        logg(f'  länkar {len(sedda)} (PDF {len(pdf_l)}) · skript {skript} · text {len(ren)} tecken' + (f' · {", ".join(ramverk)}' if ramverk else '') + (' · ser ut att byggas med JavaScript' if js else ''))
        for rubrik, lista, tak in (('PDF-länkar', pdf_l, 150), ('Sidor om rapporter och presentationer', sid_l, 100)):
            lista = [(h, x) for h, x in lista if not filt or filt.search(f'{h} {x}')]
            logg(f'  {rubrik}: {len(lista)}')
            for h, x in lista[:tak]:
                logg(f'  - {h}  [{x[:70]}]')
        for w in datablocks_adresser(t):
            logg(f'  rapportarkiv (Datablocks), följs av hämtningen: {w}')
        bara_text = [(u, x) for u, x in pdf_ur_kallkod(t) if u not in sedda and (not filt or filt.search(f'{u} {x}'))]
        if bara_text:
            logg(f'  PDF-adresser som bara står i källkoden: {len(bara_text)}')
            for u, x in bara_text[:60]:
                logg(f'  - {u}  [{x[:70]}]')
        logg('  text: ' + ren[:900])


def main():
    if os.environ.get('SOND'):
        sond_rapporter([u.strip() for u in os.environ['SOND'].split(',') if u.strip()])
        return
    konf = yaml.safe_load(KONF.read_text(encoding='utf-8')) if KONF.exists() else {}
    per = (konf or {}).get('bolag') or {}
    rss = (yaml.safe_load(RSS.read_text(encoding='utf-8')) or {}).get('bolag') or {} if RSS.exists() else {}
    bolag = innehaven()
    valda = {x.strip() for x in os.environ.get('BOLAG', '').split(',') if x.strip()}
    fran = dt.date.fromisoformat(os.environ['FRAN']) if os.environ.get('FRAN') else idag() - dt.timedelta(days=int(os.environ.get('DAGAR') or 10))
    kal = (yaml.safe_load((ROT / 'bevakning' / 'rapporter.yaml').read_text(encoding='utf-8')) or {}).get('rapporter') or []
    rader = {}
    for r in kal:
        d = str(r.get('datum'))
        if r.get('bolag') in bolag and fran.isoformat() <= d <= idag().isoformat() and (not valda or r['bolag'] in valda):
            rader[(r['bolag'], periodkod(r.get('rapport', '')))] = r
    # Bevakningslistan: rapportdagarna ur Börsdatas kalender (kursjobbet, bevakning/data/bevakningsrapporter.yaml).
    utan_kalla = []
    bev_fil = ROT / 'bevakning' / 'data' / 'bevakningsrapporter.yaml'
    if MED_BEV and bev_fil.exists():
        bev = {k: v for k, v in bevakade().items() if k not in bolag}
        for r in (yaml.safe_load(bev_fil.read_text(encoding='utf-8')) or {}).get('rapporter') or []:
            id_, d = r.get('bolag'), str(r.get('datum'))
            if id_ not in bev or not (fran.isoformat() <= d <= idag().isoformat()) or (valda and id_ not in valda):
                continue
            b, k = bev[id_], per.get(id_) or {}
            # Utanför Norden och USA finns ingen standardkälla – bara IR-sidan, en direkt adress eller SEC.
            if not (NORDEN.search(b['bors']) or USA.search(b['bors']) or k.get('ir') or k.get('rapport') or k.get('sec') or k.get('hoppa')):
                utan_kalla.append(b['namn'])
                continue
            bolag.setdefault(id_, b)
            rader.setdefault((id_, periodkod(r.get('rapport', ''))), {'bolag': id_, 'datum': d, 'rapport': r.get('rapport') or 'Rapport'})
    if utan_kalla:
        notis(f'Bevakningslistan: ingen källa för {len(set(utan_kalla))} bolag utanför Norden och USA – lägg till IR-sidan i '
              f'bevakning/kallor/rapporter.yaml: {", ".join(sorted(set(utan_kalla)))}')
    rid_for, har = befintliga()
    # hoppa: true – bolaget hämtas inte (webbplatsen stänger ute GitHub), utom de original jag laddat upp själv.
    for (id_, pk), rad in list(rader.items()):
        if (per.get(id_) or {}).get('hoppa'):
            rid = rid_for.get((id_, pk)) or f'{rad["datum"]}-{id_}-{pk}'
            if not uppladdade(bolag[id_], rad, rid, {'rapport', 'presentation'} - har.get(rid, set())):
                del rader[(id_, pk)]
    gjorda, saknas, bev_saknas = 0, [], []
    logg(f'Rapporthämtningen {idag()}: {len(rader)} rapporter i kalendern sedan {fran}' + (' (provkörning)' if PROV else ''))
    # Innehaven först, så att gränsen MAX aldrig tränger undan dem; sedan bevakningslistan. Äldst först inom varje.
    for (id_, pk), rad in sorted(rader.items(), key=lambda x: (bool(bolag[x[0][0]].get('bevakning')), str(x[1]['datum']))):
        if gjorda >= MAX_DOK:
            notis(f'Gränsen {MAX_DOK} dokument nådd – resten tas nästa körning.')
            break
        b, k = bolag[id_], per.get(id_) or {}
        rid = rid_for.get((id_, pk)) or f'{rad["datum"]}-{id_}-{pk}'
        finns = har.get(rid, set())
        # presentation: false – bolaget gör ingen presentation till rapporten (eller bara en som inte går att hämta).
        behov = {'rapport', 'presentation'} - finns - ({'presentation'} if k.get('presentation') is False else set())
        if not behov:
            continue
        logg(f'## {b["namn"]} – {rad["rapport"]} ({rad["datum"]}) → {rid}')
        kand: list[dict] = uppladdade(b, rad, rid, behov)
        try:
            if k.get('hoppa'):
                behov &= {x['slag'] for x in kand}
            elif NORDEN.search(b['bors']):
                kand += nordiska(id_, b, rad, k, rss)
            if not k.get('hoppa'):
                if USA.search(b['bors']) or k.get('sec'):
                    kand += sec(id_, b, rad, k)
                kand += mallar(b, forskjut(rad, k), k, behov)
                if k.get('ir'):
                    kand += ir_sidor(id_, b, forskjut(rad, k), k, behov)
        except (HamtFel, ValueError) as e:
            notis(f'{b["namn"]}: {e}')
        for slag in ('rapport', 'presentation'):
            if slag not in behov:
                continue
            alternativ: list[dict] = []  # i ordning – MFN/Cision, SEC, mallarna, IR-sidan – utan dubbletter
            for x in kand:
                if x['slag'] == slag and all(x['url'] != y['url'] for y in alternativ):
                    alternativ.append(x)
            if slag == 'presentation':  # en PDF går före SEC:s bildspel i HTML
                alternativ.sort(key=lambda x: not PDF_HREF.search(x['url']))
            if not alternativ:
                if b.get('bevakning'):
                    bev_saknas.append(f'{b["namn"]} {rad["rapport"]} ({slag}en)')
                else:
                    saknas.append(f'{b["namn"]} {rad["rapport"]}: {slag}en hittades inte' + ('' if k.get('ir') or k.get(slag) or slag == 'rapport' else ' – ingen IR-sida i bevakning/kallor/rapporter.yaml'))
                continue
            fel = []
            for dok in alternativ:
                try:
                    if dok.get('lokal'):
                        data, ct, slut = dok['lokal'].read_bytes(), 'application/pdf', dok['url']
                    else:
                        data, ct, slut = hamta_x(dok['url'], timeout=120, paus=0.5, headers={'User-Agent': os.environ.get('EDGAR_KONTAKT') or 'Lilliestrom Invest'} if dok['kalla'] == 'SEC' else None)
                except HamtFel as e:
                    fel.append(f'{dok["url"]} gick inte att hämta – {e}')
                    continue
                ar_pdf = data[:5] == b'%PDF-'
                html_bildspel = slag == 'presentation' and not ar_pdf and dok['kalla'] == 'SEC' and re.search(rb'<img\b', data[:200_000], re.I)
                if slag == 'presentation' and not ar_pdf and not html_bildspel:
                    fel.append(f'{dok["url"]} är inte en PDF')
                    continue
                if not ar_pdf and not ('html' in (ct or '').lower() or data.lstrip()[:1] == b'<'):
                    fel.append(f'{dok["url"]} är varken PDF eller HTML ({ct})')
                    continue
                try:
                    if html_bildspel:
                        text, sidor, bilder = presentation_html(data, ct, slut, rid, {'User-Agent': os.environ.get('EDGAR_KONTAKT') or 'Lilliestrom Invest'})
                        if FILER and not PROV:
                            mapp = FILER / 'rapportdokument' / f'{rid}-presentation'
                            mapp.mkdir(parents=True, exist_ok=True)
                            for namn, jpg in bilder:
                                (mapp / namn).write_bytes(jpg)
                        skriv(rid, id_, rad, dok, text, sidor, len(data), len(bilder), 'html')
                    elif slag == 'presentation':
                        if not liggande(data) and dok['kalla'] != 'Uppladdad':
                            fel.append(f'{dok["url"]} har stående sidor – inte bildspelet')
                            continue
                        text, sidor, bilder = presentation_pdf(data, rid)
                        if FILER and not PROV:
                            mapp = FILER / 'rapportdokument' / f'{rid}-presentation'
                            mapp.mkdir(parents=True, exist_ok=True)
                            for namn, jpg in bilder:
                                (mapp / namn).write_bytes(jpg)
                        skriv(rid, id_, rad, dok, text, sidor, len(data), len(bilder), 'pdf')
                    elif ar_pdf:
                        text, sidor = rapport_pdf(data)
                        skriv(rid, id_, rad, dok, text, sidor, len(data), 0, 'pdf')
                    else:
                        text = rapport_html(data, ct)
                        skriv(rid, id_, rad, dok, text, 0, len(data), 0, 'html')
                except Exception as e:  # noqa: BLE001 – en trasig PDF ska inte stoppa de andra
                    fel.append(f'{dok["url"]} kunde inte konverteras – {e}')
                    continue
                gjorda += 1
                notis(f'{b["namn"]} {rad["rapport"]}: {slag}en hämtad ur {dok["kalla"]} ({dok["url"]})')
                break
            else:
                if b.get('bevakning'):
                    bev_saknas.append(f'{b["namn"]} {rad["rapport"]} ({slag}en: ' + '; '.join(f[:120] for f in fel) + ')')
                else:
                    saknas.append(f'{b["namn"]} {rad["rapport"]}: {slag}en – ' + '; '.join(fel))
    for s in saknas:
        notis(s)
    # Bevakningslistan: det som inte hittades i en notis – bolag utan presentation är vanliga där.
    if bev_saknas:
        per_rapport: dict[str, list[str]] = {}
        for x in bev_saknas:
            namn, _, slag = x.rpartition(' (')
            per_rapport.setdefault(namn, []).append(slag.split('en', 1)[0].split(':')[0])
        notis(f'Bevakningslistan, hittades inte ({len(per_rapport)} rapporter): '
              + '; '.join(f'{n} ({", ".join(s)})' for n, s in per_rapport.items()))
        for x in bev_saknas:
            logg(f'  {x}')
    logg(f'Klart: {gjorda} dokument.')
    if os.environ.get('GITHUB_OUTPUT'):
        with open(os.environ['GITHUB_OUTPUT'], 'a', encoding='utf-8') as f:
            f.write(f'antal={gjorda}\n')
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as f:
            f.write('### Rapporthämtningen\n\n' + '\n'.join(f'- {n}' for n in notiser) + '\n')
    # Bevakningslistans samlade notiser först – annars skymmer innehavens rader dem (GitHub visar 40 notiser).
    for n in sorted(notiser, key=lambda x: not x.startswith('Bevakningslistan'))[:40]:
        print(f'::notice title=Rapporter::{n}')


if __name__ == '__main__':
    main()
