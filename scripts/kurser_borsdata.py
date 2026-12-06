#!/usr/bin/env python3
"""Kursjobbet: data ur Börsdata till repot – stängningskurserna (och valutorna ur ECB) till
kurser/ÅÅÅÅ-MM-DD.yaml, rapportdatumen till bevakning/rapporter.yaml, utdelningarna till
bevakning/utdelningar.yaml och ägarflödet (insynshandel, blankning, återköp) till bevakning/data/agarflode.yaml.

Körs av GitHub Actions (.github/workflows/kurser.yml) vardagar på eftermiddagen, kvällen och morgonen efter.
Nyckeln läses ur miljövariabeln BORSDATA_API_KEY; den skrivs aldrig ut och sparas aldrig i repot.

- Vilka portföljers innehav och vilka index som hämtas står i scripts/kurser_borsdata.yaml, liksom
  Börsdatas id för varje instrument. Saknas ett id letar jobbet upp det på ticker och börs och sparar det.
- Handelsdagens fil kompletteras: jobbets värden (Börsdata och ECB) skrivs över vid varje körning, allt
  annat i filen – det morgonbriefen fyllt i – står kvar.
- En kurs som avviker mer än 50 procent från förra kursfilen sparas inte (fel instrument eller enhet?)
  utan står i sammanfattningen, och morgonbriefen fyller i den.

- Rapportkalendern: rader läggs till och flyttas men tas aldrig bort, och ett datum från en annan källa som
  är bekräftat ändras inte (avvikelsen står i sammanfattningen). Bolag utanför Norden får preliminära datum.

- Årsrapporterna för DCF:n (sidan /dcf/) till bevakning/data/arsrapporter.yaml: tolv helår per bolag i bolagets
  rapportvaluta, för innehaven och för bolagen under dcf i scripts/kurser_borsdata.yaml och med en sparad DCF i dagboken.

- Likviditeten för Portföljsimulering (sidan /portfoljsimulering/) till bevakning/data/likviditet.yaml: dagsvolymen
  (ADV 20 och 60), börsvärdet och två års veckokurser för innehaven och kandidaterna, en gång per handelsdag.

- Bevakningslistan (sidan /bevakningslista/) till bevakning/data/bevakningslista.yaml: kursen, utvecklingen, P/E,
  EV/EBIT, börsvärdet och nästa rapport för bolagen på listan (scripts/bevakningslista.py) och för innehaven – ur Yahoo
  Finance för bolag som saknas i Börsdata. Hämtas om när siffrorna är äldre än elva timmar, nyckeltalen en gång per dag.

- De avfärdade (Nejen i Analysdatabanken och på sidan Facit) till bevakning/data/avfardade.yaml: kursen för bolagen jag
  avfärdat på analyslistan den dag jag sa nej, efter 1, 3, 6 och 12 månader och nu – mot OMXSPI eller MSCI ACWI, i kronor.

Miljövariabler: DATUM=ÅÅÅÅ-MM-DD hämtar en viss handelsdag (annars i dag efter kl. 18 svensk tid, före
dess föregående handelsdag). HISTORIK_FRAN=ÅÅÅÅ-MM-DD skriver kursfiler för alla handelsdagar från det
datumet (befintliga filer lämnas orörda). DELAR=kurser,kalender,agarflode,nyckeltal,arsrapporter,likviditet,bevakningslista,avfardade,ideer väljer delar (tomt = alla). PROVKORNING=true hämtar och jämför men sparar inget. DIAGNOS visar
Börsdatas svar. BORSDATA_MOCK=<mapp> läser svaren ur filer i mappen i stället för från nätet (för test).
"""
import bisect
import datetime as dt
import json
import math
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from zoneinfo import ZoneInfo

import yaml

ROT = Path(__file__).resolve().parent.parent
INSTALLNINGAR = ROT / 'scripts' / 'kurser_borsdata.yaml'
KURSER = ROT / 'kurser'
API = 'https://apiservice.borsdata.se'
ECB = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml'
ECB_HIST = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.xml'
RAPPORTER = ROT / 'bevakning' / 'rapporter.yaml'
UTDELNINGAR = ROT / 'bevakning' / 'utdelningar.yaml'
AGARFLODE = ROT / 'bevakning' / 'data' / 'agarflode.yaml'
# Rapportkalendern: rapporter från så här långt bakåt och framåt förs in; en rad i kalendern inom KAL_SAMMA dagar
# från Börsdatas datum räknas som samma rapport.
KAL_BAKAT, KAL_FRAMAT, KAL_SAMMA = 45, 120, 25
# Utdelningarna: två år bakåt och allt framåt. Ägarflödet: insynshandel och återköp de senaste 60 dagarna.
UTD_BAKAT, AGAR_DAGAR = 730, 60
KALLA_RAPPORT = 'Börsdata (rapportkalender)'
KALLA_RAPPORT_GLOBAL = 'Börsdata (rapportkalender, preliminärt för bolag utanför Norden)'
STHLM = ZoneInfo('Europe/Stockholm')

NYCKEL = os.environ.get('BORSDATA_API_KEY', '').strip()
MOCK = os.environ.get('BORSDATA_MOCK', '').strip()
PROV = os.environ.get('PROVKORNING', '').strip().lower() in ('1', 'true', 'ja', 'yes')
DIAGNOS = os.environ.get('DIAGNOS', '').strip()
# Vilka delar som körs: kurser, kalender, agarflode, nyckeltal, arsrapporter, likviditet (kommaseparerat); tomt = alla.
DELAR = {x.strip() for x in os.environ.get('DELAR', '').replace(';', ',').split(',') if x.strip()} or {'kurser', 'kalender', 'agarflode', 'nyckeltal', 'arsrapporter', 'likviditet', 'bevakningslista', 'avfardade', 'ideer'}
NYCKELTAL = 'bevakning/data/nyckeltal.yaml'
# Årsrapporterna för DCF:n: de senaste AR_ANTAL helåren per bolag, i bolagets rapportvaluta (original=1).
ARSRAPPORTER = 'bevakning/data/arsrapporter.yaml'
AR_ANTAL = 12
# Vår nyckel och Börsdatas fält (belopp i miljoner; eps och utd per aktie; aktier i miljoner).
AR_FALT = [
    ('oms', 'revenues'), ('brutto', 'gross_Income'), ('ebit', 'operating_Income'), ('ptax', 'profit_Before_Tax'),
    ('vinst', 'profit_To_Equity_Holders'), ('eps', 'earnings_Per_Share'), ('aktier', 'number_Of_Shares'),
    ('utd', 'dividend'), ('imm', 'intangible_Assets'), ('mat', 'tangible_Assets'), ('fin', 'financial_Assets'),
    ('at', 'non_Current_Assets'), ('kassa', 'cash_And_Equivalents'), ('ot', 'current_Assets'), ('ta', 'total_Assets'),
    ('ek', 'total_Equity'), ('ls', 'non_Current_Liabilities'), ('ks', 'current_Liabilities'), ('nd', 'net_Debt'),
    ('cfo', 'cash_Flow_From_Operating_Activities'), ('cfi', 'cash_Flow_From_Investing_Activities'),
    ('cff', 'cash_Flow_From_Financing_Activities'),
]
# Nyckeltalshistorik per helår ur Börsdata (KPI-id): EBITDA (belopp i rapportvalutan), P/E och EV/EBIT (årets snittkurs).
AR_KPI = [('ebitda', 54), ('pe', 2), ('evebit', 10)]
# Sålda innehav följs så här länge efter försäljningen, så att facit för säljbesluten går att räkna.
SALT_DAGAR = 400
# Kursjobbets första dag: äldre kursfiler (morgonbriefens och depåbildens) ändras aldrig av den dagliga körningen.
FORSTA_DAG = '2026-10-26'

# Valutorna som skrivs (kronor per enhet): alla som innehaven i portföljerna handlas i.
VALUTOR = ['EUR', 'USD', 'GBP', 'CHF', 'CAD', 'BRL', 'JPY', 'DKK', 'NOK']
MAX_AVVIKELSE = 0.5
JOBB = 'Börsdata (API):'
JOBB_RE = re.compile(r'^Börsdata \(API\):.*?Hämtat av kursjobbet \d{4}-\d{2}-\d{2} \d{2}\.\d{2}\.\s*', re.S)

# Börsen i portföljfilen → Yahoo-ändelsen (eller ändelserna) i Börsdatas instrumentlistor, och om bolaget
# är globalt (Pro+).
BORSER = {
    'nasdaq stockholm': ('.ST', False),
    'first north': ('.ST', False),
    'spotlight': ('.ST', False),
    'ngm': ('.ST', False),
    'nasdaq helsinki': ('.HE', False),
    'nasdaq copenhagen': ('.CO', False),
    'oslo børs': ('.OL', False),
    'oslo bors': ('.OL', False),
    'euronext oslo': ('.OL', False),
    'xetra': (('.DE', '.F'), True),        # Börsdata anger ibland Frankfurt (.F) för Xetra-noterade bolag
    'frankfurt': (('.F', '.DE'), True),
    'euronext amsterdam': ('.AS', True),
    'euronext paris': ('.PA', True),
    'euronext brussels': ('.BR', True),
    'euronext dublin': ('.IR', True),
    'euronext milano': ('.MI', True),
    'london stock exchange': ('.L', True),
    'six swiss exchange': ('.SW', True),
    'tokyo': ('.T', True),
    'toronto (tsx)': ('.TO', True),
    'toronto (tsx) och nyse': ('.TO', True),
    'b3 (são paulo)': ('.SA', True),
    'nyse': ('', True),
    'nasdaq (usa)': ('', True),
}
# Europeiska börser där Börsdata kan ha bolaget noterat i Frankfurt i stället.
EUROPA = {'.AS', '.PA', '.BR', '.IR', '.MI', '.L', '.SW', '.DE', '.F', '.HE', '.CO', '.OL', '.ST'}
# Kursvaluta när Börsdata inte anger någon, efter Yahoo-ändelsen.
VALUTA_EFTER_ANDELSE = {
    '.ST': 'SEK', '.HE': 'EUR', '.CO': 'DKK', '.OL': 'NOK', '.DE': 'EUR', '.F': 'EUR', '.AS': 'EUR',
    '.PA': 'EUR', '.BR': 'EUR', '.IR': 'EUR', '.MI': 'EUR', '.L': 'GBX', '.SW': 'CHF', '.T': 'JPY',
    '.TO': 'CAD', '.SA': 'BRL', '': 'USD',
}

HUVUD_INSTALLNINGAR = """\
# Kursjobbet (scripts/kurser_borsdata.py, körs av .github/workflows/kurser.yml).
# portfoljer: portföljerna i portfolj/ vars innehav hämtas ur Börsdata (sålda innehav följs ett år till).
#   index: jämförelseindex som hämtas ur Börsdata – bara nordiska index finns i API:t, så MSCI ACWI fyller
#   morgonbriefen i.
# instrument och index_instrument: Börsdatas id. Jobbet letar upp och sparar id:t första gången. Hittar det
#   inte ett innehav, eller fel bolag: skriv in insId och valuta (t.ex. GBX för pence) – eller bara
#   yahoo: 'TICKER.ÄNDELSE' – för innehavet här.
# dcf: bolag utanför portföljerna vars årsrapporter hämtas till DCF:n (sidan /dcf/) – skriv bara
#   yahoo: 'TICKER.ÄNDELSE' (t.ex. karnov: {yahoo: 'KAR.ST'}), så letar jobbet upp id:t. Bolag med en sparad DCF
#   i dagboken som har en ticker läggs till här av sig själva.
# simulering: kandidater för sidan Portföljsimulering (/portfoljsimulering/) vars volym, börsvärde och kurshistorik
#   hämtas (delen likviditet) – skriv yahoo: 'TICKER.ÄNDELSE'. Nya bolag med en ticker i en sparad simulering läggs till
#   här av sig själva.
# bevakningslista: bolagen på bevakningslistan (bevakningslista/lista.yaml och dagboken) – letas upp av sig själva på
#   Yahoo-tickern; saknas: <ticker> för bolag som inte finns i Börsdata (deras kurs hämtas ur Yahoo Finance). En ny ticker
#   (knappen Bevaka på sajten) letas upp igen. Siffrorna hamnar i bevakning/data/bevakningslista.yaml (delen bevakningslista).
# yahoo_komplement: innehav som saknas i Börsdata (Tokyo, São Paulo) – deras volym och kurshistorik för
#   Portföljsimulering hämtas ur Yahoo Finance med tickern här.
# volym_yahoo: bolag vars dagsvolym ska hämtas ur Yahoo Finance med tickern här i stället för ur Börsdata. London,
#   Toronto, Milano och bolag som Börsdata har i Frankfurt hämtas därifrån av sig själva (hemmabörsen).
# analyslista: tickrarna för bolagen på analyslistan (sidan /analyslista/) – yahoo: 'TICKER.ÄNDELSE' per bolagets id på
#   listan. Bolagen på listan eller i Djupanalys med en ticker (här eller i ett inlägg i dagboken) letas upp och sparas
#   under bevakningslista, och siffrorna hamnar i bevakning/data/bevakningslista.yaml (delen bevakningslista).
"""

# ---------------------------------------------------------------- utskrift

_sammanfattning = []


def logg(s=''):
    print(s, flush=True)
    _sammanfattning.append(s)


def notis(typ, s):
    """En rad som GitHub visar som varning eller fel i körningen (::warning:: / ::error::)."""
    print(f'::{typ}::{s}', flush=True)
    _sammanfattning.append(f'**{"Fel" if typ == "error" else "Obs"}:** {s}')


def avsluta(kod=0):
    text = '\n'.join(_sammanfattning)
    p = os.environ.get('GITHUB_STEP_SUMMARY')
    if p:
        with open(p, 'a', encoding='utf-8') as f:
            f.write(text + '\n')
    if os.environ.get('GITHUB_ACTIONS') == 'true':
        # Sammanfattningen också som notiser: de syns på körningens sida och går att läsa via GitHubs API
        # (check-runs/<jobb>/annotations), även där loggarna inte går att hämta. GitHub kortar långa notiser,
        # så texten delas upp i bitar om högst 3 000 tecken (högst tio).
        bitar, bit = [], ''
        for rad in text.split('\n'):
            if bit and len(bit) + len(rad) + 1 > 3000:
                bitar.append(bit)
                bit = ''
            bit = f'{bit}\n{rad}' if bit else rad
        if bit:
            bitar.append(bit)
        for n, b in enumerate(bitar[:10], 1):
            titel = 'Kursjobbet' + (f' {n}/{len(bitar)}' if len(bitar) > 1 else '')
            kodad = b.replace('%', '%25').replace('\r', '%0D').replace('\n', '%0A')
            print(f'::notice title={titel}::{kodad}', flush=True)
    sys.exit(kod)


def utdata(nyckel, varde):
    p = os.environ.get('GITHUB_OUTPUT')
    if p:
        with open(p, 'a', encoding='utf-8') as f:
            f.write(f'{nyckel}={varde}\n')


# ---------------------------------------------------------------- nätet

class ApiFel(Exception):
    def __init__(self, status, text):
        super().__init__(text)
        self.status = status


def hamta(url, params=None, timeout=120):
    """GET och svarets bytes. Väntar och försöker igen vid 429 (Retry-After) och tillfälliga fel.
    Felmeddelandena innehåller aldrig adressen, eftersom nyckeln står i den."""
    if params:
        url = url + '?' + urllib.parse.urlencode(params)
    for forsok in range(4):
        req = urllib.request.Request(url, headers={'User-Agent': 'noterat-kursjobbet/1.0', 'Accept': 'application/json, */*'})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 429 and forsok < 3:
                try:
                    vanta = float(e.headers.get('Retry-After') or 5)
                except ValueError:
                    vanta = 5
                time.sleep(min(max(vanta, 1), 30))
                continue
            if e.code >= 500 and forsok < 3:
                time.sleep(3 * (forsok + 1))
                continue
            raise ApiFel(e.code, f'HTTP {e.code}') from None
        except (urllib.error.URLError, TimeoutError) as e:
            if forsok < 3:
                time.sleep(3 * (forsok + 1))
                continue
            raise ApiFel(0, f'nätverksfel ({getattr(e, "reason", e)})') from None
    raise ApiFel(0, 'för många försök')


def borsdata(sokvag, timeout=120, **params):
    if MOCK:
        fil = Path(MOCK) / (sokvag.strip('/').replace('/', '_') + '.json')
        if not fil.exists():
            raise ApiFel(404, f'HTTP 404 (testsvar {fil.name} saknas)')
        data = json.loads(fil.read_text(encoding='utf-8'))
        if isinstance(data, dict) and '_status' in data:
            raise ApiFel(data['_status'], f'HTTP {data["_status"]}')
        return data
    time.sleep(0.15)  # högst 100 anrop per 10 sekunder
    params['authKey'] = NYCKEL
    return json.loads(hamta(API + sokvag, params, timeout=timeout))


def falt(o, namn):
    """Ett fält ur Börsdatas JSON oavsett skiftläge (insId/InsId)."""
    if not isinstance(o, dict):
        return None
    if namn in o:
        return o[namn]
    lag = namn.lower()
    for k, v in o.items():
        if k.lower() == lag:
            return v
    return None


# ---------------------------------------------------------------- Börsdata

_listor = {}


def instrumentlista(globalt):
    if globalt not in _listor:
        data = borsdata('/v1/instruments/global' if globalt else '/v1/instruments', timeout=240)
        _listor[globalt] = falt(data, 'instruments') or []
    return _listor[globalt]


def stangningar(ins_id, dag, fran=None):
    """[(datum, stängning)] från fran (annars tio dagar före) till och med dag, äldst först."""
    fran = fran or dag - dt.timedelta(days=10)
    data = borsdata(f'/v1/instruments/{ins_id}/stockprices', timeout=240, **{'from': fran.isoformat(), 'to': dag.isoformat()})
    ut = []
    for p in falt(data, 'stockPricesList') or []:
        d = str(falt(p, 'd') or '')[:10]
        c = falt(p, 'c')
        if d and isinstance(c, (int, float)) and not isinstance(c, bool) and c > 0 and d <= dag.isoformat():
            ut.append((d, float(c)))
    return sorted(ut)


def per_instrument(sokvag, ids):
    """{insId: values} för Börsdatas array-anrop (kalendrarna och ägarflödet), högst 50 id per anrop."""
    ut = {}
    ids = [int(x) for x in ids]
    for i in range(0, len(ids), 50):
        data = borsdata(sokvag, timeout=240, instList=','.join(str(x) for x in ids[i:i + 50]))
        for rad in falt(data, 'list') or []:
            try:
                ut[int(falt(rad, 'insId'))] = falt(rad, 'values') or []
            except (TypeError, ValueError):
                pass
    return ut


def norm(s):
    return re.sub(r'[^A-Z0-9]', '', str(s or '').upper())


def andelse(yahoo):
    y = str(yahoo or '').strip().upper()
    return y[y.rfind('.'):] if '.' in y else ''


def bas(yahoo):
    y = str(yahoo or '').strip()
    return norm(y.rsplit('.', 1)[0] if '.' in y else y)


def beskriv(i):
    return f'{falt(i, "name")} ({falt(i, "ticker")}, {falt(i, "yahoo") or "ingen Yahoo-ticker"}, id {falt(i, "insId")})'


def matcha(post, lista, onskad_andelse):
    """Börsdatas instrument för innehavet: samma ticker och rätt börs (Yahoo-ändelsen), annars samma ticker
    och namn. Returnerar (instrument eller None, kandidaterna)."""
    t = norm(post.get('ticker'))
    if not t:
        return None, []
    kand = [i for i in lista if t in (norm(falt(i, 'ticker')), bas(falt(i, 'yahoo')))]
    aktier = [i for i in kand if falt(i, 'instrument') in (0, 3, 9, 10, None)]
    kand = aktier or kand
    namn = norm(post.get('bolag'))[:5]
    if onskad_andelse is not None:
        onskade = {a.upper() for a in ((onskad_andelse,) if isinstance(onskad_andelse, str) else onskad_andelse)}
        ratt = [i for i in kand if falt(i, 'yahoo') and andelse(falt(i, 'yahoo')) in onskade]
        if len(ratt) == 1:
            return ratt[0], kand
        if len(ratt) > 1:
            lika = [i for i in ratt if namn and namn in norm(falt(i, 'name'))]
            return (lika[0] if len(lika) == 1 else None), kand
        # Ingen med rätt ändelse: godta ett instrument med samma namn utan Yahoo-ticker, eller – för en
        # europeisk börs – noteringen i Frankfurt (.F), som Börsdata ofta har i stället för hemmabörsen.
        utan = [i for i in kand if not falt(i, 'yahoo') and namn and namn in norm(falt(i, 'name'))]
        if len(utan) == 1:
            return utan[0], kand
        if onskade & EUROPA:
            frankfurt = [i for i in kand if andelse(falt(i, 'yahoo')) == '.F' and namn and namn in norm(falt(i, 'name'))]
            if len(frankfurt) == 1:
                return frankfurt[0], kand
        return None, kand
    lika = [i for i in kand if namn and namn in norm(falt(i, 'name'))]
    return (lika[0] if len(lika) == 1 else None), kand


def matcha_index(namn, lista):
    n = norm(namn)
    index = [i for i in lista if falt(i, 'instrument') in (2, 13)]
    traff = [i for i in index if n in (norm(falt(i, 'ticker')), norm(falt(i, 'name')))]
    if not traff and n == 'OMXSPI':
        traff = [i for i in index if 'OMXSTOCKHOLMPI' in norm(falt(i, 'name'))]
    return (traff[0] if len(traff) == 1 else None), traff


# ---------------------------------------------------------------- ECB

def ecb_tabell(full=False):
    """{datum: {valuta: kurs mot euro}} ur ECB:s referenskurser – de senaste 90 dagarna, eller hela historiken."""
    if MOCK:
        fil = Path(MOCK) / 'ecb.xml'
        if not fil.exists():
            raise ApiFel(404, 'testsvaret ecb.xml saknas')
        raw = fil.read_bytes()
    else:
        raw = hamta(ECB_HIST if full else ECB, timeout=180)
    dagar = {}
    for cube in ET.fromstring(raw).iter():
        if cube.tag.endswith('Cube') and cube.get('time'):
            dagar[cube.get('time')] = {c.get('currency'): float(c.get('rate')) for c in cube if c.get('currency')}
    return dagar


def ecb_for(tabell, dag, _sorterad={}):
    """(datum, {valuta: kronor per enhet}) för dagen, eller närmast före, ur en ECB-tabell."""
    nyckel = id(tabell)
    if nyckel not in _sorterad:
        _sorterad.clear()
        _sorterad[nyckel] = sorted(d for d in tabell if 'SEK' in tabell[d])
    lista = _sorterad[nyckel]
    n = bisect.bisect_right(lista, dag.isoformat())
    if n == 0:
        return None, {}
    d = lista[n - 1]
    r = tabell[d]
    ut = {}
    for v in VALUTOR:
        if v == 'EUR':
            ut[v] = r['SEK']
        elif r.get(v):
            ut[v] = r['SEK'] / r[v]
    return d, {v: float(f'{x:.6g}') for v, x in ut.items()}


# ---------------------------------------------------------------- filerna

def las(p):
    if not p.exists():
        return None
    return yaml.safe_load(p.read_text(encoding='utf-8')) or {}


def bevakade_salda():
    """Sålda innehav som bevakas på sidan Sålda: (bolag, portfölj) där senaste dagboksinlägget av typen salt inte
    har slapp. De följs så länge bevakningen står, också efter det första året."""
    senast = {}
    for p in sorted((ROT / 'dagbok').rglob('[0-9]*.md')):
        t = p.read_text(encoding='utf-8')
        if not t.startswith('---'):
            continue
        try:
            d = yaml.safe_load(t.split('---', 2)[1]) or {}
        except yaml.YAMLError:
            continue
        if d.get('typ') != 'salt' or not d.get('bolag') or not d.get('portfolj'):
            continue
        senast[(str(d['bolag'][0]), str(d['portfolj']))] = d
    return {k for k, d in senast.items() if not d.get('slapp')}


def innehav(portfolj, dag=None):
    """Portföljens namn och innehav: de som inte är sålda, de som såldes de senaste SALT_DAGAR dagarna
    före dagen och de sålda som bevakas på sidan Sålda (alla sålda om dag är None)."""
    d = las(ROT / 'portfolj' / f'{portfolj}.yaml') or {}
    bevakade = bevakade_salda()
    rader = []
    for r in d.get('innehav') or []:
        if not r.get('id'):
            continue
        salt = r.get('salt')
        if salt and dag is not None and (r['id'], portfolj) not in bevakade:
            try:
                if dt.date.fromisoformat(str(salt)[:10]) < dag - dt.timedelta(days=SALT_DAGAR):
                    continue
            except ValueError:
                continue
        rader.append(r)
    return d.get('namn') or portfolj, rader


def forra_kursfil(dag):
    """Den senaste kursfilen före dagen."""
    filer = sorted(p for p in KURSER.glob('*.yaml') if re.fullmatch(r'\d{4}-\d{2}-\d{2}', p.stem) and p.stem < dag.isoformat())
    return (filer[-1].stem, las(filer[-1]) or {}) if filer else (None, {})


def i_pund(kurs, valuta):
    return kurs / 100 if valuta == 'GBX' else kurs


def kursvaluta(info, forra_post):
    """Kursens valuta: Börsdatas stockPriceCurrency (GBp/GBX = pence), annars efter Yahoo-ändelsen,
    annars samma som i förra kursfilen."""
    raw = str(info.get('valuta') or '').strip()
    if raw in ('GBp', 'GBx') or raw.upper() in ('GBX', 'GBPENCE'):
        return 'GBX'
    if raw:
        return raw.upper()
    if info.get('yahoo'):
        return VALUTA_EFTER_ANDELSE.get(andelse(info['yahoo']), 'SEK')
    if isinstance(forra_post, dict) and forra_post.get('valuta'):
        return str(forra_post['valuta']).upper()
    return 'SEK'


def jamforbar(k):
    """(kurs, valuta) ur en post i en kursfil, GBX räknat som GBP."""
    if isinstance(k, dict):
        v = str(k.get('valuta', 'SEK')).upper()
        kurs = k.get('kurs')
    else:
        v, kurs = 'SEK', k
    if not isinstance(kurs, (int, float)):
        return None
    return (i_pund(kurs, v), 'GBP' if v == 'GBX' else v)


def procent(x, decimaler=0):
    return f'{x * 100:+.{decimaler}f} %'.replace('.', ',')


def runda(x, decimaler):
    x = round(float(x), decimaler)
    return int(x) if x.is_integer() else x


def tal(x):
    if isinstance(x, bool):
        return 'true' if x else 'false'
    if isinstance(x, int):
        return str(x)
    if isinstance(x, float):
        return str(int(x)) if x.is_integer() else repr(x)
    return citat(x)


def citat(s):
    return "'" + str(s).replace("'", "''") + "'"


def flode(d):
    return '{' + ', '.join(f'{k}: {tal(v)}' for k, v in d.items() if v is not None) + '}'


def skriv_kursfil(p, d):
    r = [
        f'# Stängningskurser {d["datum"]}. Kursjobbet skriver innehavens kurser och OMXSPI ur Börsdata och valutorna ur',
        '# ECB; morgonbriefen fyller i det Börsdata saknar (se prompter/morgonbrief.md). Kurser i lokal valuta: ett tal',
        '# betyder kronor, annars {kurs, valuta}. GBX = pence.',
        '',
        f'datum: {d["datum"]}',
    ]
    if d.get('kalla'):
        r.append(f'kalla: {citat(d["kalla"])}')
    valutor = d.get('valutor') or {}
    if valutor:
        r.append('valutor: # kronor per enhet (ECB:s referenskurser)')
        ordning = [v for v in VALUTOR if v in valutor] + sorted(v for v in valutor if v not in VALUTOR)
        r += [f'  {v}: {tal(valutor[v])}' for v in ordning]
    else:
        r.append('valutor: {}')
    index = d.get('index') or {}
    if index:
        r.append('index: # samma namn som index i portföljfilerna')
        r += [f'  {k}: {tal(v)}' for k, v in index.items()]
    r.append('kurser:')
    for bid in sorted(d['kurser']):
        k = d['kurser'][bid]
        if isinstance(k, dict) and set(k) == {'kurs', 'valuta'} and re.fullmatch(r'[A-Z]{3}', str(k['valuta'])):
            r.append(f'  {bid}: {{kurs: {tal(k["kurs"])}, valuta: {k["valuta"]}}}')
        else:
            r.append(f'  {bid}: {flode(k) if isinstance(k, dict) else tal(k)}')
    if d.get('harledda'):
        r.append('harledda: [' + ', '.join(d['harledda']) + ']')
    ovrigt = {k: v for k, v in d.items() if k not in ('datum', 'kalla', 'valutor', 'index', 'kurser', 'harledda')}
    if ovrigt:
        r.append(yaml.safe_dump(ovrigt, allow_unicode=True, sort_keys=False, width=200).rstrip())
    p.write_text('\n'.join(r) + '\n', encoding='utf-8')


def skriv_installningar(inst):
    r = [HUVUD_INSTALLNINGAR.rstrip(), '']
    r.append('portfoljer: [' + ', '.join(inst.get('portfoljer') or []) + ']')
    r.append('index: [' + ', '.join(inst.get('index') or []) + ']')
    for nyckel in ('instrument', 'index_instrument', 'dcf', 'simulering', 'bevakningslista', 'yahoo_komplement', 'volym_yahoo', 'analyslista', 'ideer'):
        poster = inst.get(nyckel) or {}
        if not poster:
            if nyckel in ('instrument', 'index_instrument'):
                r.append(f'{nyckel}: {{}}')
            continue
        r.append(f'{nyckel}:')
        for k in sorted(poster):
            r.append(f'  {k}: {flode(poster[k] or {})}')
    INSTALLNINGAR.write_text('\n'.join(r) + '\n', encoding='utf-8')


# ---------------------------------------------------------------- dagen

def handelsdag(nu):
    if os.environ.get('DATUM', '').strip():
        return dt.date.fromisoformat(os.environ['DATUM'].strip())
    d = nu.date() if nu.hour >= 18 else nu.date() - dt.timedelta(days=1)
    while d.weekday() >= 5:
        d -= dt.timedelta(days=1)
    return d


def datumet(x):
    """Ett datum ur YAML (date eller text)."""
    if isinstance(x, dt.datetime):
        return x.date()
    if isinstance(x, dt.date):
        return x
    return dt.date.fromisoformat(str(x)[:10])


def diagnos():
    """Visar början av Börsdatas svar för några sökvägar (DIAGNOS='/v1/…;/v1/…'), utan nyckeln.
    'sok:<namn>' söker i instrumentlistorna och 'kpi:<ord>' i nyckeltalens namn (id, svenskt och engelskt namn)."""
    for sokvag in [x.strip() for x in DIAGNOS.split(';') if x.strip()]:
        if sokvag.lower().startswith('kpi:'):
            ord_ = sokvag[4:].strip().lower()
            try:
                meta = falt(borsdata('/v1/instruments/kpis/metadata', timeout=240), 'kpiHistoryMetadatas') or []
            except ApiFel as e:
                notis('warning', f'Diagnos kpi: {e}')
                continue
            traff = [m for m in meta if ord_ in str(falt(m, 'nameSv') or '').lower() or ord_ in str(falt(m, 'nameEn') or '').lower()]
            text = f'Nyckeltal {ord_}: ' + ('; '.join(f'{falt(m, "kpiId")} {falt(m, "nameSv")} / {falt(m, "nameEn")}' for m in traff[:30]) or 'inga träffar')
            print('::notice title=Diagnos::' + text.replace('%', '%25').replace('\n', '%0A'), flush=True)
            continue
        if sokvag.lower().startswith('sok:'):
            ord_ = norm(sokvag[4:])
            traff = []
            for g in (False, True):
                try:
                    traff += [(g, i) for i in instrumentlista(g) if ord_ and (ord_ in norm(falt(i, 'name')) or ord_ == norm(falt(i, 'ticker')))]
                except ApiFel as e:
                    notis('warning', f'Diagnos sök: {e}')
            text = f'Sök {sokvag[4:]}: ' + ('; '.join(f'{"global" if g else "nordisk"} {beskriv(i)} {falt(i, "stockPriceCurrency") or ""}' for g, i in traff[:15]) or 'inga träffar')
            print('::notice title=Diagnos::' + text.replace('%', '%25').replace('\n', '%0A'), flush=True)
            continue
        if not sokvag.startswith('/v1/'):
            notis('warning', f'Diagnos: {sokvag} börjar inte med /v1/ – hoppas över.')
            continue
        bas_, _, fraga = sokvag.partition('?')
        params = dict(urllib.parse.parse_qsl(fraga))
        try:
            data = borsdata(bas_, timeout=240, **params)
        except ApiFel as e:
            notis('warning', f'Diagnos {bas_}: {e}')
            continue

        def form(x, djup=0):
            if isinstance(x, dict):
                return '{' + ', '.join(f'{k}: {form(v, djup + 1)}' for k, v in list(x.items())[:70]) + '}'
            if isinstance(x, list):
                urval = x if len(x) <= 5 else x[:2] + x[-3:]
                delar = [form(v, djup + 1) for v in urval]
                if len(x) > 5:
                    delar.insert(2, '…')
                return f'[{len(x)} st: ' + ', '.join(delar) + ']'
            return json.dumps(x, ensure_ascii=False)

        text = f'{sokvag}\n{form(data)}'[:6000]
        print('::notice title=Diagnos::' + text.replace('%', '%25').replace('\r', '%0D').replace('\n', '%0A'), flush=True)
    utdata('andrat', 'false')
    sys.exit(0)


def stopp_403(e):
    if e.status == 403:
        notis('error', 'Börsdata svarar 403: nyckeln BORSDATA_API_KEY saknas eller är fel.')
        avsluta(1)


# ---------------------------------------------------------------- dagens kurser

def dagens_kurser(dag, nu, instrument, index_id, poster, portfoljnamn, ej_hittade, global_ok):
    """Stängningskurserna för dagen till kurser/<dag>.yaml. Sant om filen ändrades."""
    if not PROV and dag.isoformat() < FORSTA_DAG and (KURSER / f'{dag.isoformat()}.yaml').exists():
        logg(f'- Kursfilen för {dag.isoformat()} skrevs före kursjobbet och lämnas orörd.')
        return False
    forra_datum, forra = forra_kursfil(dag)
    forra_kurser = forra.get('kurser') or {}
    nya, saknas, avviker, api_fel = {}, [], [], 0
    for bid, info in instrument.items():
        if info.get('global') and not global_ok:
            continue
        try:
            serie = stangningar(info['insId'], dag)
        except ApiFel as e:
            stopp_403(e)
            if e.status == 418:
                global_ok = False
                notis('warning', 'Kontot har inte Börsdatas globala data (418) – innehav utanför Norden hoppas över.')
                continue
            api_fel += 1
            saknas.append(f'{bid} (fel från Börsdata: {e})')
            continue
        dagens = [c for d, c in serie if d == dag.isoformat()]
        if not dagens:
            saknas.append(f'{bid} (senaste stängning {serie[-1][0]})' if serie else f'{bid} (inga kurser de senaste tio dagarna)')
            continue
        kurs = dagens[-1]
        valuta = kursvaluta(info, forra_kurser.get(bid))
        tidigare = jamforbar(forra_kurser.get(bid)) if bid in forra_kurser else None
        if tidigare and tidigare[0] > 0:
            if valuta in ('GBP', 'GBX') and tidigare[1] == 'GBP':
                # Välj den enhet (pund eller pence) som stämmer med förra filen.
                valuta = min(('GBP', 'GBX'), key=lambda v: abs(i_pund(kurs, v) / tidigare[0] - 1))
                andring = i_pund(kurs, valuta) / tidigare[0] - 1
            elif tidigare[1] == valuta:
                andring = kurs / tidigare[0] - 1
            else:
                andring = None
            if andring is not None and abs(andring) > MAX_AVVIKELSE:
                avviker.append(f'{bid}: {tal(runda(kurs, 4))} {valuta} mot {tal(runda(tidigare[0], 4))} i {forra_datum} ({procent(andring)})')
                continue
        nya[bid] = runda(kurs, 4) if valuta == 'SEK' else {'kurs': runda(kurs, 4), 'valuta': valuta}

    index_varden = {}
    for namn, info in index_id.items():
        try:
            serie = stangningar(info['insId'], dag)
        except ApiFel as e:
            stopp_403(e)
            logg(f'- Index {namn}: fel från Börsdata ({e})')
            continue
        dagens = [c for d, c in serie if d == dag.isoformat()]
        if dagens:
            index_varden[namn] = runda(dagens[-1], 2)
        else:
            saknas.append(f'index {namn}' + (f' (senaste stängning {serie[-1][0]})' if serie else ''))

    try:
        ecb_datum, valutor = ecb_for(ecb_tabell(), dag)
    except (ApiFel, ET.ParseError) as e:
        ecb_datum, valutor = None, {}
        logg(f'- Valutorna gick inte att hämta från ECB ({e})')

    totalt = len(poster)
    logg(f'- Kurser: {len(nya)} av {totalt} innehav i {" och ".join(portfoljnamn)}'
         + (', ' + ', '.join(f'{k} {tal(v)}' for k, v in index_varden.items()) if index_varden else '')
         + (f'; valutorna ur ECB {ecb_datum}' if ecb_datum else '; inga valutor'))
    for s_ in saknas:
        logg(f'- Ingen stängning för dagen: {s_}')
    for post, varfor in ej_hittade:
        logg(f'- Hittades inte i Börsdata: {post["id"]} ({post.get("bolag")}, {post.get("ticker")}, {post.get("bors")}) – {varfor}. '
             'Morgonbriefen fyller i kursen; finns bolaget i Börsdata under annat namn: skriv in insId eller yahoo i scripts/kurser_borsdata.yaml.')
    for s_ in avviker:
        logg(f'- Avviker mer än {MAX_AVVIKELSE * 100:.0f} procent mot förra kursfilen och sparades inte: {s_}')

    p = KURSER / f'{dag.isoformat()}.yaml'
    fil = las(p)
    if PROV:
        if fil:
            logg('')
            logg(f'Jämfört med {p.relative_to(ROT)}:')
            logg('')
            logg('| Innehav | I filen | Börsdata | Skillnad |')
            logg('| --- | --- | --- | --- |')
            for bid in sorted(nya):
                ny = jamforbar(nya[bid])
                gammal = jamforbar((fil.get('kurser') or {}).get(bid)) if bid in (fil.get('kurser') or {}) else None
                diff = procent(ny[0] / gammal[0] - 1, 2) if gammal and gammal[1] == ny[1] and gammal[0] else '–'
                logg(f'| {bid} | {tal(gammal[0]) + " " + gammal[1] if gammal else "–"} | {tal(ny[0])} {ny[1]} | {diff} |')
            for namn, v in index_varden.items():
                g = (fil.get('index') or {}).get(namn)
                logg(f'| {namn} | {tal(g) if g else "–"} | {tal(v)} | {procent(v / g - 1, 2) if g else "–"} |')
        return False

    if api_fel and not nya:
        notis('error', 'Inga kurser kunde hämtas från Börsdata.')
        avsluta(1)
    if len(nya) * 2 < max(totalt, 1):
        logg(f'- Färre än hälften av innehaven har en stängning {dag.isoformat()} (helgdag?) – ingen kursfil skrevs.')
        return False

    fil = fil or {}
    d = {
        'datum': dag.isoformat(),
        'valutor': dict(fil.get('valutor') or {}),
        'index': dict(fil.get('index') or {}),
        'kurser': dict(fil.get('kurser') or {}),
    }
    d['valutor'].update(valutor)
    d['index'] = {**index_varden, **{k: v for k, v in d['index'].items() if k not in index_varden}}
    d['kurser'].update(nya)
    # Valutor som jobbets kurser behöver men som ECB inte gav: släpp kursen hellre än att kontrollen stoppar.
    for bid in list(nya):
        k = nya[bid]
        if isinstance(k, dict):
            v = 'GBP' if k['valuta'] == 'GBX' else k['valuta']
            if v != 'SEK' and v not in d['valutor']:
                del d['kurser'][bid]
                if bid in (fil.get('kurser') or {}):
                    d['kurser'][bid] = fil['kurser'][bid]
                logg(f'- {bid} sparades inte: valutan {v} saknas.')
                del nya[bid]
    harledda = [x for x in (fil.get('harledda') or []) if x not in nya]
    if harledda:
        d['harledda'] = harledda
    for k, v in fil.items():
        if k not in ('datum', 'kalla', 'valutor', 'index', 'kurser', 'harledda'):
            d[k] = v

    gammal = str(fil.get('kalla') or '').strip()
    m = JOBB_RE.match(gammal)
    rest = gammal[m.end():].strip() if m else ('' if gammal.startswith(JOBB) else gammal)
    egen = (f'{JOBB} {" och ".join(portfoljnamn)} ({len(nya)} av {totalt})'
            + (' och ' + ', '.join(index_varden) if index_varden else '') + '. '
            + (f'ECB: valutorna {ecb_datum}. ' if ecb_datum else '')
            + f'Hämtat av kursjobbet {nu:%Y-%m-%d %H.%M}.')
    d['kalla'] = egen + (' ' + rest if rest else '')

    gamla_text = p.read_text(encoding='utf-8') if p.exists() else None
    skriv_kursfil(p, d)
    # Bara tiden i kalla ändrad: lämna filen som den var.
    if gamla_text is not None and re.sub(r'kursjobbet \d{4}-\d{2}-\d{2} \d{2}\.\d{2}', '', gamla_text) == \
            re.sub(r'kursjobbet \d{4}-\d{2}-\d{2} \d{2}\.\d{2}', '', p.read_text(encoding='utf-8')):
        p.write_text(gamla_text, encoding='utf-8')
        logg('- Kursfilen hade redan samma kurser.')
        return False
    logg(f'- Sparat i {p.relative_to(ROT)}.')
    return True


# ---------------------------------------------------------------- historiken

def historik(fran, till, nu, instrument, index_id, portfoljnamn):
    """Dagliga stängningskurser fran–till till kurser/ – en fil per handelsdag på Stockholmsbörsen (OMXSPI:s
    dagar). Befintliga kursfiler lämnas orörda. Returnerar antalet nya filer."""
    serier, fel = {}, []
    for bid, info in instrument.items():
        try:
            serier[bid] = dict(stangningar(info['insId'], till, fran=fran))
        except ApiFel as e:
            stopp_403(e)
            fel.append(f'{bid} ({e})')
    index_serier = {}
    for namn, info in index_id.items():
        try:
            index_serier[namn] = dict(stangningar(info['insId'], till, fran=fran))
        except ApiFel as e:
            stopp_403(e)
            fel.append(f'index {namn} ({e})')
    dagar = sorted(index_serier.get('OMXSPI') or {})
    if not dagar:
        antal = {}
        for s_ in serier.values():
            for d in s_:
                antal[d] = antal.get(d, 0) + 1
        dagar = sorted(d for d, n in antal.items() if n * 2 >= max(len(serier), 1))
    try:
        tabell = ecb_tabell(full=True)
    except (ApiFel, ET.ParseError) as e:
        tabell = {}
        logg(f'- ECB:s historik gick inte att hämta ({e}) – innehav i andra valutor än kronor hoppas över.')

    filer = sorted(p for p in KURSER.glob('*.yaml') if re.fullmatch(r'\d{4}-\d{2}-\d{2}', p.stem))
    befintliga = {p.stem for p in filer}
    # Pund eller pence: efter den senaste befintliga kursfilen som har innehavet.
    enhet = {}
    for bid, info in instrument.items():
        valuta = kursvaluta(info, None)
        if valuta in ('GBP', 'GBX'):
            for p in reversed(filer):
                post = ((las(p) or {}).get('kurser') or {}).get(bid)
                if post is None:
                    continue
                tidigare, c = jamforbar(post), serier.get(bid, {}).get(p.stem)
                if tidigare and tidigare[0] and c:
                    valuta = min(('GBP', 'GBX'), key=lambda v: abs(i_pund(c, v) / tidigare[0] - 1))
                break
        enhet[bid] = valuta

    skrivna, forsta, sista = 0, None, None
    for d in dagar:
        if d in befintliga or not (fran.isoformat() <= d <= till.isoformat()):
            continue
        ecb_datum, valutor = ecb_for(tabell, dt.date.fromisoformat(d)) if tabell else (None, {})
        kurser = {}
        for bid, s_ in serier.items():
            c = s_.get(d)
            if c is None:
                continue
            v = enhet[bid]
            if v != 'SEK' and ('GBP' if v == 'GBX' else v) not in valutor:
                continue
            kurser[bid] = runda(c, 4) if v == 'SEK' else {'kurs': runda(c, 4), 'valuta': v}
        if not kurser:
            continue
        index = {n: runda(s_[d], 2) for n, s_ in index_serier.items() if d in s_}
        skriv_kursfil(KURSER / f'{d}.yaml', {
            'datum': d,
            'kalla': (f'{JOBB} historik för {" och ".join(portfoljnamn)} ({len(kurser)} av {len(instrument)})'
                      + (' och ' + ', '.join(index) if index else '') + '. '
                      + (f'ECB: valutorna {ecb_datum}. ' if ecb_datum else '')
                      + f'Hämtat av kursjobbet {nu:%Y-%m-%d %H.%M}.'),
            'valutor': valutor,
            'index': index,
            'kurser': kurser,
        })
        skrivna += 1
        forsta = forsta or d
        sista = d
    med = sum(1 for s_ in serier.values() if s_)
    logg(f'- {skrivna} nya kursfiler' + (f', {forsta}–{sista}' if skrivna else '') + f'; {len(befintliga)} befintliga lämnades orörda.')
    logg(f'- Innehav med historik: {med} av {len(instrument)}; index: {", ".join(f"{n} ({len(s_)} dagar)" for n, s_ in index_serier.items()) or "inga"}.')
    kort_ = sorted((len(s_), bid) for bid, s_ in serier.items())[:5]
    if kort_:
        logg('- Kortast historik: ' + ', '.join(f'{bid} {n} dagar' for n, bid in kort_) + '.')
    for f in fel:
        logg(f'- Fel: {f}')
    return skrivna


# ---------------------------------------------------------------- kalendern

RAPPORT_ORD = re.compile(r'\b(Q[1-4]|H[12]|[369]M|bokslut\w*|helår\w*|halvår\w*|delår\w*|kvartal\w*|FY|rapport\w*|årsredovisning)\b', re.I)
INTE_RAPPORT = re.compile(r'kapitalmarknad|capital markets|\bCMD\b|stämma|investerar', re.I)


def etikett(typ, d):
    """Rapportens namn i kalendern: Q1–Q3 med årtalet, Q4 med räkenskapsåret (januari–april: året innan)."""
    if typ in ('Q1', 'Q2', 'Q3'):
        return f'{typ} {d.year}'
    if typ == 'Q4':
        return f'Q4 {d.year - 1 if d.month <= 4 else d.year}'
    return f'Rapport {d.year}'


def skriv_rapporter(huvud, rader):
    r = [huvud.rstrip('\n'), 'rapporter:']
    for x in sorted(rader, key=lambda x: (datumet(x['datum']), x['bolag'])):
        r.append(f'  - bolag: {x["bolag"]}')
        r.append(f'    datum: {datumet(x["datum"]).isoformat()}')
        r.append(f'    rapport: {citat(x["rapport"])}')
        if 'bekraftad' in x:
            r.append(f'    bekraftad: {"true" if x["bekraftad"] else "false"}')
        if x.get('kalla') is not None:
            r.append(f'    kalla: {citat(x["kalla"])}')
        for k, v in x.items():
            if k not in ('bolag', 'datum', 'rapport', 'bekraftad', 'kalla'):
                r.append(f'    {k}: {tal(v) if not isinstance(v, (dt.date, dt.datetime)) else datumet(v).isoformat()}')
    return '\n'.join(r) + '\n'


def kalender(instrument, idag):
    """Rapportkalendern (bevakning/rapporter.yaml) och utdelningarna (bevakning/utdelningar.yaml) ur Börsdata.
    Returnerar vad som ändrats."""
    ins_till_id = {int(info['insId']): bid for bid, info in instrument.items()}
    globala = {int(info['insId']) for info in instrument.values() if info.get('global')}
    try:
        rapportkal = per_instrument('/v1/instruments/report/calendar', sorted(ins_till_id))
        utdkal = per_instrument('/v1/instruments/dividend/calendar', sorted(ins_till_id))
    except ApiFel as e:
        stopp_403(e)
        logg(f'- Kalendern gick inte att hämta från Börsdata ({e}).')
        return []
    andrat = []

    # Rapportkalendern: lägg till, flytta och bekräfta – ta aldrig bort.
    text = RAPPORTER.read_text(encoding='utf-8') if RAPPORTER.exists() else 'rapporter: []\n'
    huvud = text[:text.index('rapporter:')] if 'rapporter:' in text else ''
    rader = (yaml.safe_load(text) or {}).get('rapporter') or []
    nya, flyttade, bekraftade, avvikelser = [], [], [], []
    for ins, values in rapportkal.items():
        bid = ins_till_id.get(ins)
        if not bid:
            continue
        globalt = ins in globala
        for v in values:
            typ = str(falt(v, 'reportType') or '').strip().upper()
            try:
                d = datumet(falt(v, 'releaseDate'))
            except (TypeError, ValueError):
                continue
            if not (idag - dt.timedelta(days=KAL_BAKAT) <= d <= idag + dt.timedelta(days=KAL_FRAMAT)):
                continue
            nara = [r for r in rader if r.get('bolag') == bid and RAPPORT_ORD.search(str(r.get('rapport', '')))
                    and not INTE_RAPPORT.search(str(r.get('rapport', ''))) and abs((datumet(r['datum']) - d).days) <= KAL_SAMMA]
            if nara:
                r = min(nara, key=lambda r: abs((datumet(r['datum']) - d).days))
                if datumet(r['datum']) == d:
                    if not globalt and r.get('bekraftad') is False:
                        r.pop('bekraftad', None)
                        r['kalla'] = KALLA_RAPPORT
                        bekraftade.append(f'{bid} {r["rapport"]} {d}')
                    continue
                if globalt:
                    avvikelser.append(f'{bid} {r["rapport"]}: {datumet(r["datum"])} i kalendern, {d} hos Börsdata (preliminärt)')
                    continue
                if str(r.get('kalla') or '').startswith('Börsdata') or r.get('bekraftad') is False:
                    flyttade.append(f'{bid} {r["rapport"]}: {datumet(r["datum"])} → {d}')
                    r['datum'] = d
                    r.pop('bekraftad', None)
                    r['kalla'] = KALLA_RAPPORT
                else:
                    avvikelser.append(f'{bid} {r["rapport"]}: {datumet(r["datum"])} i kalendern, {d} hos Börsdata')
                continue
            ny = {'bolag': bid, 'datum': d, 'rapport': etikett(typ, d)}
            if globalt:
                ny['bekraftad'] = False
            ny['kalla'] = KALLA_RAPPORT_GLOBAL if globalt else KALLA_RAPPORT
            rader.append(ny)
            nya.append(f'{bid} {ny["rapport"]} {d}')
    ny_text = skriv_rapporter(huvud, rader)
    logg(f'- Rapportkalendern: {len(nya)} nya, {len(flyttade)} flyttade, {len(bekraftade)} bekräftade.')
    for x in nya[:20]:
        logg(f'  - Ny: {x}')
    for x in flyttade:
        logg(f'  - Flyttad: {x}')
    for x in avvikelser:
        logg(f'  - Avviker (ändrades inte): {x}')
    if ny_text != text and not PROV:
        RAPPORTER.write_text(ny_text, encoding='utf-8')
        andrat.append('rapportkalendern')

    # Utdelningarna: skrivs om varje gång.
    utd = []
    for ins, values in utdkal.items():
        bid = ins_till_id.get(ins)
        if not bid:
            continue
        for v in values:
            try:
                d = datumet(falt(v, 'excludingDate'))
            except (TypeError, ValueError):
                continue
            belopp = falt(v, 'amountPaid')
            if d < idag - dt.timedelta(days=UTD_BAKAT) or not isinstance(belopp, (int, float)) or belopp <= 0:
                continue
            typ = falt(v, 'dividendType')
            utd.append({'bolag': bid, 'exdag': d, 'belopp': runda(belopp, 4),
                        'valuta': str(falt(v, 'currencyShortName') or '').upper() or None,
                        'typ': {0: 'ordinarie', 1: 'extra'}.get(typ, 'annan')})
    utd.sort(key=lambda x: (x['exdag'], x['bolag'], -x['belopp']))
    r = ['# Utdelningarna för innehaven ur Börsdatas utdelningskalender: ex-dag (första handelsdagen utan rätt till',
         '# utdelningen), belopp per aktie, valuta och typ (Börsdatas dividendType: 0 ordinarie, 1 extra) – två år bakåt',
         '# och de beslutade eller föreslagna framåt. Skrivs om av kursjobbet vid varje körning – ändra inte för hand.',
         'utdelningar:' if utd else 'utdelningar: []']
    for x in utd:
        r.append(f'  - {{bolag: {x["bolag"]}, exdag: {x["exdag"].isoformat()}, belopp: {tal(x["belopp"])}, '
                 f'valuta: {x["valuta"] or "null"}, typ: {x["typ"]}}}')
    ny_utd = '\n'.join(r) + '\n'
    fram = [x for x in utd if x['exdag'] >= idag]
    logg(f'- Utdelningar: {len(utd)} (varav {len(fram)} kommande' + (', närmast ' + ', '.join(f'{x["bolag"]} {x["exdag"]}' for x in fram[:4]) if fram else '') + ').')
    gammal_utd = UTDELNINGAR.read_text(encoding='utf-8') if UTDELNINGAR.exists() else None
    if ny_utd != gammal_utd and not PROV:
        UTDELNINGAR.write_text(ny_utd, encoding='utf-8')
        andrat.append('utdelningarna')
    return andrat


# ---------------------------------------------------------------- ägarflödet

def agarflode(instrument, idag):
    """Insynshandel, blankning och återköp för de nordiska innehaven till bevakning/data/agarflode.yaml.
    Returnerar vad som ändrats."""
    nordiska = {int(info['insId']): bid for bid, info in instrument.items() if not info.get('global')}
    if not nordiska:
        return []
    try:
        insider = per_instrument('/v1/holdings/insider', sorted(nordiska))
        aterkop = per_instrument('/v1/holdings/buyback', sorted(nordiska))
        blankning = {}
        for rad in falt(borsdata('/v1/holdings/shorts', timeout=240), 'list') or []:
            try:
                blankning[int(falt(rad, 'insId'))] = rad
            except (TypeError, ValueError):
                pass
    except ApiFel as e:
        stopp_403(e)
        logg(f'- Ägarflödet gick inte att hämta från Börsdata ({e}).')
        return []
    grans = idag - dt.timedelta(days=AGAR_DAGAR)

    def tal_eller_none(x, d=2):
        return runda(x, d) if isinstance(x, (int, float)) and not isinstance(x, bool) else None

    bolag = {}
    antal = {'insyn': 0, 'blankning': 0, 'aterkop': 0}
    for ins, bid in sorted(nordiska.items(), key=lambda x: x[1]):
        post = {}
        affarer = []
        for v in insider.get(ins, []):
            try:
                d = datumet(falt(v, 'transactionDate') or falt(v, 'verificationDate'))
            except (TypeError, ValueError):
                continue
            if d < grans:
                continue
            aktier = falt(v, 'shares') or 0
            pub = falt(v, 'verificationDate')
            affarer.append({
                'datum': d,
                'publicerad': datumet(pub) if pub else None,
                'namn': falt(v, 'ownerName'),
                'befattning': falt(v, 'ownerPosition'),
                'riktning': 'köp' if aktier > 0 else 'sälj' if aktier < 0 else '–',
                'aktier': int(aktier),
                'kurs': tal_eller_none(falt(v, 'price'), 4),
                'belopp': int(round(falt(v, 'amount'))) if isinstance(falt(v, 'amount'), (int, float)) else None,
                'valuta': falt(v, 'currency'),
                'typ': falt(v, 'transactionType'),
                'program': bool(falt(v, 'equityProgram')),
            })
        if affarer:
            post['insyn'] = sorted(affarer, key=lambda x: (x['datum'], x['namn'] or ''), reverse=True)
        b = blankning.get(ins)
        if b and falt(b, 'shortsProc'):
            andring = falt(b, 'lastTransactionDate')
            post['blankning'] = {
                'andel': tal_eller_none(abs(falt(b, 'shortsProc'))),
                'innehavare': int(falt(b, 'shortsHolders') or 0),
                'senaste_andring': datumet(andring) if andring else None,
                'dagar_att_tacka': tal_eller_none(falt(b, 'dtcSum'), 1),
                'trend_1v': tal_eller_none(falt(b, 'trend1w'), 1),
                'trend_1m': tal_eller_none(falt(b, 'trend1m'), 1),
                'trend_3m': tal_eller_none(falt(b, 'trend3m'), 1),
                'trend_6m': tal_eller_none(falt(b, 'trend6m'), 1),
            }
        ak = []
        for v in aterkop.get(ins, []):
            try:
                d = datumet(falt(v, 'date'))
            except (TypeError, ValueError):
                continue
            if d < grans:
                continue
            ak.append({'datum': d, 'aktier': int(falt(v, 'change') or 0), 'kurs': tal_eller_none(falt(v, 'price'), 4),
                       'valuta': falt(v, 'currency'), 'andel': tal_eller_none(falt(v, 'changeProc'), 4),
                       'totalt': int(falt(v, 'shares') or 0), 'totalt_andel': tal_eller_none(falt(v, 'sharesProc'), 3)})
        if ak:
            post['aterkop'] = sorted(ak, key=lambda x: x['datum'], reverse=True)
        for k in antal:
            antal[k] += 1 if k in post else 0
        if post:
            bolag[bid] = post
    huvud = (
        '# Ägarflödet för de nordiska innehaven ur Börsdata: insynshandeln och återköpen de senaste 60 dagarna och\n'
        '# blankningen i dag. Skrivs om av kursjobbet vid varje körning – agenterna insynshandel, blankning och aterkop\n'
        '# läser den först. Ändra inte för hand. insyn: riktning efter antalet aktier (köp/sälj), typ = Börsdatas\n'
        '# transaktionstyp, program = inom ett incitamentsprogram. blankning: andel = blankade aktier i procent av alla,\n'
        '# innehavare = positioner över offentliggörandegränsen, trend_* = förändring i procent, dagar_att_tacka =\n'
        '# blankade aktier delat med snittvolymen. aterkop: aktier och andel den dagen, totalt = sedan programmets start.\n')
    ny = huvud + yaml.safe_dump({'datum': idag, 'bolag': bolag}, allow_unicode=True, sort_keys=False, default_flow_style=None, width=200)
    logg(f'- Ägarflödet: insynshandel i {antal["insyn"]}, blankning i {antal["blankning"]} och återköp i {antal["aterkop"]} av {len(nordiska)} nordiska innehav.')
    gammal = AGARFLODE.read_text(encoding='utf-8') if AGARFLODE.exists() else None
    if ny != gammal and not PROV:
        AGARFLODE.parent.mkdir(parents=True, exist_ok=True)
        AGARFLODE.write_text(ny, encoding='utf-8')
        return ['ägarflödet']
    return []


# ---------------------------------------------------------------- körningen


# ---------------------------------------------------------------- nyckeltal (rapporterat)

def nyckeltal(instrument, dag, nu):
    """Rapporterade nyckeltal för innehaven ur Börsdatas rapportdata till bevakning/data/nyckeltal.yaml –
    alltid bakåtblickande (senaste rullande tolv månader och de senaste åtta kvartalen), räknade här ur
    rapporterna och senaste stängningskursen i kurser/. Inga estimat. Returnerar vad som ändrats."""
    if not instrument:
        return []
    # Senaste stängningskursen och valutakurserna.
    kursfil = None
    for p in sorted((ROT / 'kurser').glob('*.yaml'), reverse=True):
        d = las(p) or {}
        if d.get('kurser'):
            kursfil = d
            break
    kurser = (kursfil or {}).get('kurser') or {}
    kronor = (kursfil or {}).get('valutor') or {}
    kronor = {str(k).upper(): float(v) for k, v in kronor.items() if isinstance(v, (int, float))}
    kronor['SEK'] = 1.0

    def kurs_for(bid):
        k = kurser.get(bid)
        if isinstance(k, (int, float)) and not isinstance(k, bool):
            return float(k), 'SEK'
        if isinstance(k, dict) and isinstance(k.get('kurs'), (int, float)):
            v = str(k.get('valuta') or 'SEK').upper()
            if v == 'GBX':
                return float(k['kurs']) / 100, 'GBP'
            return float(k['kurs']), v
        return None, None

    def i_valuta(belopp, fran, till):
        """Belopp i valutan fran uttryckt i valutan till, via kronor; None när någon kurs saknas."""
        if fran == till:
            return belopp
        a, b = kronor.get(fran), kronor.get(till)
        return belopp * a / b if a and b else None

    def tal_(x):
        return float(x) if isinstance(x, (int, float)) and not isinstance(x, bool) else None

    def div(a, b, d=2):
        return runda(a / b, d) if a is not None and b not in (None, 0) else None

    # Rapportvalutan ur instrumentlistorna.
    rapportvaluta = {}
    for g in (False, True):
        try:
            for i in instrumentlista(g):
                rapportvaluta[int(falt(i, 'insId'))] = (str(falt(i, 'reportCurrency') or '').upper() or None)
        except ApiFel as e:
            stopp_403(e)
    bolag, luckor = {}, []
    for bid, info in sorted(instrument.items()):
        ins_id = int(info['insId'])
        try:
            # original=1: rapporterna i rapportvalutan – kursen räknas om till den nedan (utan det räknar Börsdata om
            # rapporterna till kursens valuta, och då blev multiplarna fel för bolag som VNV, rapport i USD och kurs i SEK).
            data = borsdata(f'/v1/instruments/{ins_id}/reports', timeout=240, maxYearCount=6, maxR12QCount=12, original=1)
        except ApiFel as e:
            stopp_403(e)
            luckor.append(f'{bid}: {e}')
            continue
        r12 = falt(data, 'reportsR12') or []
        kv = falt(data, 'reportsQuarter') or []
        ar = falt(data, 'reportsYear') or []
        if not r12:
            continue
        nyast = lambda lista: sorted(lista, key=lambda r: (tal_(falt(r, 'year')) or 0, tal_(falt(r, 'period')) or 0), reverse=True)
        r12, kv, ar = nyast(r12), nyast(kv), nyast(ar)
        s0 = r12[0]
        s4 = r12[4] if len(r12) > 4 else None
        rv = rapportvaluta.get(ins_id) or (info.get('valuta') or 'SEK').upper()
        if rv == 'GBX':
            rv = 'GBP'
        kurs, kv_valuta = kurs_for(bid)
        kurs_i_rv = i_valuta(kurs, kv_valuta, rv) if kurs is not None and kv_valuta else None
        aktier = tal_(falt(s0, 'number_Of_Shares'))  # miljoner
        oms, oms4 = tal_(falt(s0, 'revenues')), tal_(falt(s4, 'revenues')) if s4 else None
        ebit = tal_(falt(s0, 'operating_Income'))
        vinst = tal_(falt(s0, 'profit_To_Equity_Holders'))
        eps, eps4 = tal_(falt(s0, 'earnings_Per_Share')), tal_(falt(s4, 'earnings_Per_Share')) if s4 else None
        ek, ek4 = tal_(falt(s0, 'total_Equity')), tal_(falt(s4, 'total_Equity')) if s4 else None
        nettoskuld = tal_(falt(s0, 'net_Debt'))
        cfo = tal_(falt(s0, 'cash_Flow_From_Operating_Activities'))
        utd = tal_(falt(ar[0], 'dividend')) if ar else None
        borsvarde = kurs_i_rv * aktier if kurs_i_rv is not None and aktier else None  # miljoner i rapportvalutan
        post = {
            'bas': 'rapporterat – bakåtblickande',
            'rapportvaluta': rv,
            'period': f"R12 t.o.m. Q{int(tal_(falt(s0, 'period')) or 0)} {int(tal_(falt(s0, 'year')) or 0)}",
            'kurs': {'kurs': kurs, 'valuta': kv_valuta, 'datum': str((kursfil or {}).get('datum') or '')[:10]} if kurs is not None else None,
            'r12': {
                'omsattning': oms,
                'omsattning_tillvaxt': div((oms - oms4) * 100, oms4, 1) if oms is not None and oms4 else None,
                'ebit': ebit,
                'ebit_marginal': div(ebit * 100, oms, 1) if ebit is not None and oms else None,
                'vinst': vinst,
                'eps': eps,
                'eps_tillvaxt': div((eps - eps4) * 100, abs(eps4), 1) if eps is not None and eps4 else None,
                'eget_kapital': ek,
                'nettoskuld': nettoskuld,
                'kassaflode_lopande': cfo,
                'utdelning_per_aktie': utd,
            },
            'varderingen': {
                'borsvarde': runda(borsvarde, 0) if borsvarde is not None else None,
                'p_e': div(kurs_i_rv, eps) if eps and eps > 0 else None,
                'p_s': div(borsvarde, oms) if oms else None,
                'p_b': div(borsvarde, ek) if ek and ek > 0 else None,
                'ev_ebit': div(borsvarde + nettoskuld, ebit, 1) if borsvarde is not None and nettoskuld is not None and ebit and ebit > 0 else None,
                'roe': div(vinst * 100, (ek + ek4) / 2 if ek4 else ek, 1) if vinst is not None and ek else None,
                'nettoskuld_ebit': div(nettoskuld, ebit, 1) if nettoskuld is not None and ebit and ebit > 0 else None,
                'direktavkastning': div(utd * 100, kurs_i_rv, 1) if utd is not None and kurs_i_rv else None,
                'kassaflodesavkastning': div(cfo * 100, borsvarde, 1) if cfo is not None and borsvarde else None,
            },
            'kvartal': [],
        }
        # De senaste åtta kvartalen med jämförelse mot samma kvartal året innan.
        for i, q in enumerate(kv[:8]):
            y, pnum = int(tal_(falt(q, 'year')) or 0), int(tal_(falt(q, 'period')) or 0)
            fjol = next((x for x in kv if int(tal_(falt(x, 'year')) or 0) == y - 1 and int(tal_(falt(x, 'period')) or 0) == pnum), None)
            qo, qe, qeps = tal_(falt(q, 'revenues')), tal_(falt(q, 'operating_Income')), tal_(falt(q, 'earnings_Per_Share'))
            fo = tal_(falt(fjol, 'revenues')) if fjol else None
            post['kvartal'].append({
                'kvartal': f'Q{pnum} {y}',
                'omsattning': qo,
                'tillvaxt': div((qo - fo) * 100, fo, 1) if qo is not None and fo else None,
                'ebit': qe,
                'ebit_marginal': div(qe * 100, qo, 1) if qe is not None and qo else None,
                'eps': qeps,
            })
        bolag[bid] = post
    huvud = ('# Rapporterade nyckeltal för innehaven ur Börsdatas rapportdata – alltid BAKÅTBLICKANDE: rullande tolv månader (r12) och\n'
             '# de senaste åtta kvartalen, räknade av kursjobbet ur rapporterna och senaste stängningskursen i kurser/ (varderingen).\n'
             '# Inga estimat eller prognoser här. Belopp i miljoner i rapportvalutan; p_e, ev_ebit m.fl. på R12. Skrivs om av kursjobbet –\n'
             '# ändra inte för hand. Sajten visar dem på bolagssidan under "Nyckeltal – rapporterat".\n')
    text = huvud + yaml.safe_dump({'datum': dag.isoformat(), 'bolag': bolag}, allow_unicode=True, sort_keys=False, default_flow_style=None, width=200)
    logg(f'- Nyckeltal: {len(bolag)} bolag' + (f'; luckor: {", ".join(luckor)}' if luckor else ''))
    if PROV:
        return []
    p = ROT / NYCKELTAL
    gammal = p.read_text(encoding='utf-8') if p.exists() else ''
    if re.sub(r'^datum: .*$', '', gammal, flags=re.M) == re.sub(r'^datum: .*$', '', text, flags=re.M):
        return []
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(text, encoding='utf-8')
    return ['nyckeltalen']


# ---------------------------------------------------------------- årsrapporterna för DCF:n

def dcf_bolag():
    """Bolagen med en sparad DCF i dagboken (typ dcf): {bolag: {'ticker': …, 'namn': …}}. Tickern (Yahoo-formen,
    t.ex. KAR.ST) är det jobbet letar upp ett bolag utanför portföljerna med."""
    ut = {}
    for p in sorted((ROT / 'dagbok').rglob('[0-9]*.md')):
        t = p.read_text(encoding='utf-8')
        if not t.startswith('---'):
            continue
        try:
            d = yaml.safe_load(t.split('---', 2)[1]) or {}
        except yaml.YAMLError:
            continue
        if d.get('typ') != 'dcf' or not d.get('bolag'):
            continue
        b = str(d['bolag'][0])
        forra = ut.get(b) or {}
        ut[b] = {'ticker': str(d.get('ticker') or forra.get('ticker') or '').strip() or None, 'namn': d.get('namn') or forra.get('namn')}
    return ut


def hitta_yahoo(yahoo, global_ok=True):
    """Instrumentet med exakt den Yahoo-tickern – den nordiska listan först, sedan den globala: (instrument, globalt)
    eller (None, None)."""
    y = str(yahoo or '').strip().upper()
    if not y:
        return None, None
    for g in (False, True):
        if g and not global_ok:
            continue
        lika = [i for i in instrumentlista(g) if str(falt(i, 'yahoo') or '').upper() == y]
        aktier = [i for i in lika if falt(i, 'instrument') in (0, 3, 9, 10, None)]
        lika = aktier or lika
        if len(lika) == 1:
            return lika[0], g
    return None, None


def arsrapporter(instrument, extra, dag):
    """Årsrapporterna för DCF:n (sidan /dcf/) till bevakning/data/arsrapporter.yaml: de senaste AR_ANTAL helåren per
    bolag i bolagets rapportvaluta (original=1) – resultat, balans och kassaflöde – med EBITDA, P/E och EV/EBIT ur
    Börsdatas nyckeltalshistorik, och det senaste kvartalets nettoskuld och antal aktier. Bolagen utanför portföljerna
    (extra) får också senaste stängningskursen; innehavens kurser står i kurser/. Bakåtblickande – inga estimat.
    Returnerar vad som ändrats."""
    alla = {**instrument, **extra}
    ids = {}
    for bid, info in alla.items():
        try:
            ids[bid] = int((info or {})['insId'])
        except (KeyError, TypeError, ValueError):
            pass
    if not ids:
        return []

    def belopp(x, d=3):
        return runda(x, d) if isinstance(x, (int, float)) and not isinstance(x, bool) else None

    def heltal(x):
        try:
            return int(x)
        except (TypeError, ValueError):
            return None

    # Rapportvalutan ur instrumentlistorna (original=1 ger rapporterna i den).
    rapportvaluta = {}
    for g in (False, True):
        try:
            for i in instrumentlista(g):
                if heltal(falt(i, 'insId')) is not None:
                    rapportvaluta[heltal(falt(i, 'insId'))] = str(falt(i, 'reportCurrency') or '').upper() or None
        except ApiFel as e:
            stopp_403(e)
    lista = sorted(set(ids.values()))
    # Rapporterna, högst 50 bolag per anrop; de som saknas i svaret hämtas ett och ett.
    rapporter = {}
    for i in range(0, len(lista), 50):
        try:
            data = borsdata('/v1/instruments/reports', timeout=240, instList=','.join(str(x) for x in lista[i:i + 50]),
                            maxYearCount=AR_ANTAL, maxR12QCount=1, original=1)
        except ApiFel as e:
            stopp_403(e)
            logg(f'- Årsrapporter: {e}')
            continue
        for rad in falt(data, 'reportList') or []:
            if heltal(falt(rad, 'instrument')) is not None:
                rapporter[heltal(falt(rad, 'instrument'))] = rad
    for ins in lista:
        if ins in rapporter:
            continue
        try:
            rapporter[ins] = borsdata(f'/v1/instruments/{ins}/reports', timeout=240, maxYearCount=AR_ANTAL, maxR12QCount=1, original=1)
        except ApiFel as e:
            stopp_403(e)
    # Nyckeltalen per helår (period 5) – årets pågående värde tas inte med.
    kpi = {namn: {} for namn, _ in AR_KPI}
    for namn, kid in AR_KPI:
        for i in range(0, len(lista), 50):
            try:
                data = borsdata(f'/v1/instruments/kpis/{kid}/year/mean/history', timeout=240,
                                instList=','.join(str(x) for x in lista[i:i + 50]), maxCount=AR_ANTAL + 1)
            except ApiFel as e:
                stopp_403(e)
                logg(f'- Nyckeltalshistorik {kid}: {e}')
                continue
            for rad in falt(data, 'kpisList') or []:
                ins = heltal(falt(rad, 'instrument'))
                if ins is None:
                    continue
                for v in falt(rad, 'values') or []:
                    y, x = heltal(falt(v, 'y')), falt(v, 'v')
                    if heltal(falt(v, 'p')) == 5 and y and isinstance(x, (int, float)) and not isinstance(x, bool):
                        kpi[namn].setdefault(ins, {})[y] = x

    bolag, luckor = {}, []
    for bid in sorted(ids):
        ins, info = ids[bid], alla[bid] or {}
        rad = rapporter.get(ins) or {}
        ar = [r for r in falt(rad, 'reportsYear') or [] if heltal(falt(r, 'year'))]
        if not ar:
            luckor.append(bid)
            continue
        rader = []
        for r in sorted(ar, key=lambda r: heltal(falt(r, 'year'))):
            y = heltal(falt(r, 'year'))
            post = {'ar': y}
            slut = str(falt(r, 'report_End_Date') or '')[:10]
            if re.fullmatch(r'\d{4}-\d{2}-\d{2}', slut):
                post['slut'] = slut
            for k, f in AR_FALT:
                post[k] = belopp(falt(r, f), 4 if k in ('eps', 'utd') else 3)
            for namn, _ in AR_KPI:
                post[namn] = belopp(kpi[namn].get(ins, {}).get(y), 3 if namn == 'ebitda' else 2)
            rader.append({k: v for k, v in post.items() if v is not None})
        rv = rapportvaluta.get(ins) or str(info.get('valuta') or '').upper() or None
        post = {'namn': info.get('namn'), 'insId': ins, 'rapportvaluta': 'GBP' if rv == 'GBX' else rv}
        kv = sorted([q for q in falt(rad, 'reportsQuarter') or [] if heltal(falt(q, 'year'))],
                    key=lambda q: (heltal(falt(q, 'year')), heltal(falt(q, 'period')) or 0), reverse=True)
        if kv:
            q = kv[0]
            senaste = {'period': f"Q{heltal(falt(q, 'period')) or 0} {heltal(falt(q, 'year'))}",
                       'slut': str(falt(q, 'report_End_Date') or '')[:10] or None, 'nd': belopp(falt(q, 'net_Debt')),
                       'aktier': belopp(falt(q, 'number_Of_Shares')), 'kassa': belopp(falt(q, 'cash_And_Equivalents')),
                       'ek': belopp(falt(q, 'total_Equity'))}
            post['senaste'] = {k: v for k, v in senaste.items() if v is not None}
        if bid in extra:
            # Utanför portföljerna: tickern och senaste stängningskursen (innehavens står i kurser/).
            post['utanfor'] = True
            if info.get('yahoo'):
                post['yahoo'] = info['yahoo']
            try:
                serie = stangningar(ins, dag)
            except ApiFel as e:
                stopp_403(e)
                serie = []
            if serie:
                datum_, kurs = serie[-1]
                post['kurs'] = {'kurs': kurs, 'valuta': str(info.get('valuta') or '').upper() or None, 'datum': datum_}
        post['ar'] = rader
        bolag[bid] = post
    huvud = ('# Årsrapporterna för DCF:n (sidan /dcf/) ur Börsdata – BAKÅTBLICKANDE: de senaste tolv helåren per bolag i bolagets\n'
             '# rapportvaluta (belopp i miljoner; eps och utd per aktie; aktier i miljoner), med EBITDA, P/E och EV/EBIT ur Börsdatas\n'
             '# nyckeltalshistorik (årets snittkurs) och det senaste kvartalets nettoskuld och antal aktier (senaste). Fälten: oms, brutto,\n'
             '# ebit, ptax (resultat före skatt), vinst (till aktieägarna), eps, aktier, utd, imm/mat/fin (immateriella, materiella och\n'
             '# finansiella tillgångar), at (anläggningstillgångar), kassa, ot (omsättningstillgångar), ta, ek, ls/ks (lång- och\n'
             '# kortfristiga skulder), nd (nettoskuld), cfo/cfi/cff (kassaflödet). Bolag utanför portföljerna (utanfor) har också\n'
             '# senaste stängningskursen. Inga estimat. Skrivs om av kursjobbet – ändra inte för hand.\n')
    text = huvud + yaml.safe_dump({'datum': dag.isoformat(), 'bolag': bolag}, allow_unicode=True, sort_keys=False, default_flow_style=None, width=200)
    logg(f'- Årsrapporter: {len(bolag)} bolag' + (f'; utan årsrapporter i Börsdata: {", ".join(luckor)}' if luckor else ''))
    if PROV:
        return []
    p = ROT / ARSRAPPORTER
    gammal = p.read_text(encoding='utf-8') if p.exists() else ''
    if re.sub(r'^datum: .*$', '', gammal, flags=re.M) == re.sub(r'^datum: .*$', '', text, flags=re.M):
        return []
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(text, encoding='utf-8')
    return ['årsrapporterna']



# ---------------------------------------------------------------- bevakningslistan

BEV_FIL = ROT / 'bevakning' / 'data' / 'bevakningslista.yaml'
BEV_HUVUD = """# Bevakningslistans siffror – kursjobbet (scripts/kurser_borsdata.py, delen bevakningslista) skriver om filen; ändras
# inte för hand. Per bolag på listan (bolag) och per innehav (innehav, för jämförelsen med peerna): kursen och dagen,
# utvecklingen 1 och 3 månader, i år och 12 månader (andelar, 0.052 = +5,2 %), börsvärdet (miljoner i kursens valuta),
# P/E och EV/EBIT (senaste tolv månaderna) och nästa rapport ur Börsdata – eller kursen ur Yahoo Finance för bolag som
# Börsdata saknar (kalla: yahoo). ej_hittade: bolagen jobbet inte hittade – sätt tickern med knappen Bevaka.
"""
# Börsdatas nyckeltal (KPI-id, senaste värdet): P/E, EV/EBIT och börsvärdet (miljoner i kursens valuta).
BEV_KPI = [('pe', 2), ('evebit', 10), ('borsvarde', 50)]
# Siffrorna hämtas om när de är äldre än så – i praktiken morgon- och kvällskörningen; nyckeltalen en gång per dag.
BEV_TIMMAR = 11


def bev_falt(rader):
    """Kursen, dagen och utvecklingen ur [(datum, stängning)], äldst först."""
    if not rader:
        return {}
    sista_d, sista_c = rader[-1]
    d = dt.date.fromisoformat(sista_d)
    datum = [x for x, _ in rader]

    def fore(dag):
        i = bisect.bisect_right(datum, dag.isoformat()) - 1
        return rader[i][1] if i >= 0 else None

    def utv(dag):
        k = fore(dag)
        return round(sista_c / k - 1, 4) if k else None

    return {
        'kurs': round(sista_c, 4),
        'kursdag': sista_d,
        'utv_1m': utv(d - dt.timedelta(days=30)),
        'utv_3m': utv(d - dt.timedelta(days=91)),
        'utv_ar': utv(dt.date(d.year - 1, 12, 31)),
        'utv_12m': utv(d - dt.timedelta(days=365)),
    }


def bev_skriv(ut):
    """Filen med en rad per bolag."""
    def rad(x):
        return yaml.safe_dump(x, allow_unicode=True, default_flow_style=True, width=10_000, sort_keys=False).strip()
    delar = [BEV_HUVUD, f"uppdaterad: '{ut['uppdaterad']}'\n", f"kpi_dag: '{ut['kpi_dag']}'\n"]
    for grupp in ('bolag', 'innehav'):
        poster = ut.get(grupp) or {}
        if not poster:
            delar.append(f'{grupp}: {{}}\n')
            continue
        delar.append(f'{grupp}:\n')
        for bid in sorted(poster):
            delar.append(f'  {bid}: {rad(poster[bid])}\n')
    delar.append(f'ej_hittade: {rad(sorted(ut.get("ej_hittade") or []))}\n')
    BEV_FIL.write_text(''.join(delar), encoding='utf-8')


# Veckokurserna (bevakning/data/veckokurser.yaml): stängningen sista handelsdagen varje vecka, VK_AR år bakåt, för
# bolagen på bevaknings- och analyslistan och innehaven – historiken i risk/reward-grafen i förstudierna och
# djupdykningarna (graf.riskreward). Skrivs i samma körning som bevakningslistans siffror och ur samma stängningar.
VK_FIL = ROT / 'bevakning' / 'data' / 'veckokurser.yaml'
VK_AR = 6
VK_HUVUD = """# Veckokurserna – kursjobbet (scripts/kurser_borsdata.py, delen bevakningslista) skriver om filen; ändras inte för
# hand. Per bolag på bevaknings- och analyslistan (bolag) och per innehav (innehav): valutan, källan (borsdata eller
# yahoo) och stängningen sista handelsdagen varje vecka de senaste sex åren som [dag, kurs], äldst först – historiken
# i risk/reward-grafen i förstudierna och djupdykningarna (scripts/graf.py, riskreward).
"""


def vk_veckor(rader):
    """[(datum, stängning)] → [[datum, stängning]] för sista handelsdagen varje ISO-vecka, äldst först."""
    ut = {}
    for d, c in rader:
        ar, vecka, _ = dt.date.fromisoformat(d).isocalendar()
        ut[(ar, vecka)] = [d, runda(c, 4)]
    return [ut[k] for k in sorted(ut)]


def vk_skriv(veckor):
    """Filen med en rad per vecka, så att en körning bara ändrar de sista raderna. Returnerar om filen ändrats."""
    delar = [VK_HUVUD]
    for grupp in ('bolag', 'innehav'):
        poster = veckor.get(grupp) or {}
        if not poster:
            delar.append(f'{grupp}: {{}}\n')
            continue
        delar.append(f'{grupp}:\n')
        for bid in sorted(poster):
            p = poster[bid]
            delar.append(f'  {bid}:\n    valuta: {p.get("valuta") or "null"}\n    kalla: {p.get("kalla") or "null"}\n    veckor:\n')
            for d, c in p['veckor']:
                delar.append(f'    - [{d}, {c}]\n')
    text = ''.join(delar)
    if VK_FIL.exists() and VK_FIL.read_text(encoding='utf-8') == text:
        return False
    VK_FIL.write_text(text, encoding='utf-8')
    return True


# Bevakningslistans rapporter (bevakning/data/bevakningsrapporter.yaml): rapportdagarna för bolagen på listan ur Börsdatas
# rapportkalender och stängningarna kring dem, så att sidan Rapporter kan visa rapporterna och kursreaktionen.
BEV_RAPPORTER = ROT / 'bevakning' / 'data' / 'bevakningsrapporter.yaml'
BEV_RAPPORTER_HUVUD = """# Bevakningslistans rapporter – kursjobbet (scripts/kurser_borsdata.py, delen bevakningslista) skriver filen; ändras
# inte för hand. En rad per rapport för bolagen på listan, ur Börsdatas rapportkalender: bolaget, rapportdagen och
# rapporten, och stängningarna kring rapporten i bolagets valuta som [dag, kurs] – fore (sista handelsdagen före
# rapportdagen), dag (rapportdagen, eller första handelsdagen efter den) och efter (handelsdagen efter dag). Sidan
# Rapporter räknar kursreaktionen ur dem (src/lib/bevakningsrapporter.ts). En rad läggs till när Börsdata visar
# rapporten och flyttas när Börsdata flyttar dagen; en kommande rapport som försvunnit ur Börsdatas kalender tas bort,
# en rapport vars dag kommit tas aldrig bort.
"""
# Så långt bakåt och framåt i Börsdatas rapportkalender rapporterna tas med (dagar) – bakåt en hel rapportsäsong.
BEV_RAPPORT_BAKAT, BEV_RAPPORT_FRAMAT = 120, 120
# Högst så många dagar mellan stängningarna och rapportdagen – annars saknas kurserna och rörelsen vore en annan.
BEV_KURS_DAGAR = 7


def bev_kring(rader, d):
    """Stängningarna kring rapportdagen d ur [(datum, stängning)], äldst först: (fore, dag, efter), var och en
    [datum, kurs] eller None. fore: sista handelsdagen före d; dag: d eller första handelsdagen efter; efter:
    handelsdagen efter dag – inom BEV_KURS_DAGAR dagar."""
    datum = [x for x, _ in rader]
    i = bisect.bisect_left(datum, d.isoformat())
    fore = dag = efter = None
    if i > 0 and (d - dt.date.fromisoformat(rader[i - 1][0])).days <= BEV_KURS_DAGAR:
        fore = [rader[i - 1][0], runda(rader[i - 1][1], 4)]
    if i < len(rader) and (dt.date.fromisoformat(rader[i][0]) - d).days <= BEV_KURS_DAGAR:
        dag = [rader[i][0], runda(rader[i][1], 4)]
        if i + 1 < len(rader) and (dt.date.fromisoformat(rader[i + 1][0]) - dt.date.fromisoformat(rader[i][0])).days <= BEV_KURS_DAGAR:
            efter = [rader[i + 1][0], runda(rader[i + 1][1], 4)]
    return fore, dag, efter


def bev_rapporter(kal, kursrader, idag):
    """Bevakningslistans rapporter (BEV_RAPPORTER). kal: {bolag: [(dag, rapporttyp)]} ur Börsdatas rapportkalender – bara
    bolagen kalendern svarade för; kursrader: {bolag: [(datum, stängning)]} ur den här körningen. Nya rapporter läggs
    till, en flyttad dag (inom KAL_SAMMA dagar) flyttas, en kommande rapport som Börsdata inte längre visar tas bort och
    stängningarna räknas om för rapporterna vars dag kommit. Returnerar vad som ändrats."""
    text = BEV_RAPPORTER.read_text(encoding='utf-8') if BEV_RAPPORTER.exists() else ''
    try:
        gamla = ((yaml.safe_load(text) or {}).get('rapporter') or []) if text else []
    except yaml.YAMLError as e:
        # En trasig fil skrivs inte över – då vore historiken borta.
        logg(f'- Bevakningslistans rapporter: filen gick inte att läsa ({e}) – den lämnas orörd.')
        return []
    rader = []
    for r in gamla:
        if isinstance(r, dict) and r.get('bolag') and r.get('datum'):
            try:
                r = dict(r, datum=datumet(r['datum']).isoformat())
            except (TypeError, ValueError):
                continue
            rader.append(r)
    nya, flyttade, borta = [], [], []
    fran, till = idag - dt.timedelta(days=BEV_RAPPORT_BAKAT), idag + dt.timedelta(days=BEV_RAPPORT_FRAMAT)
    for bid, values in sorted(kal.items()):
        kalender = sorted({(d, typ) for d, typ in values if fran <= d <= till})
        dagar = {d for d, _ in kalender}
        for d, typ in kalender:
            egna = [r for r in rader if r['bolag'] == bid]
            if any(datumet(r['datum']) == d for r in egna):
                continue
            # Samma rapport på en annan dag: en rad som Börsdata inte längre visar, inom KAL_SAMMA dagar – men en rapport
            # vars dag passerat blir aldrig en kommande (den flyttas bara när Börsdata rättar dagen bakåt i tiden).
            nara = [r for r in egna if datumet(r['datum']) not in dagar and abs((datumet(r['datum']) - d).days) <= KAL_SAMMA
                    and not (datumet(r['datum']) < idag < d)]
            if nara:
                r = min(nara, key=lambda r: abs((datumet(r['datum']) - d).days))
                flyttade.append(f'{bid} {r.get("rapport")}: {r["datum"]} → {d}')
                for k in ('fore', 'dag', 'efter'):
                    r.pop(k, None)
                r['datum'] = d.isoformat()
                r['rapport'] = etikett(typ, d)
                continue
            rader.append({'bolag': bid, 'datum': d.isoformat(), 'rapport': etikett(typ, d)})
            nya.append(f'{bid} {etikett(typ, d)} {d}')
        # En kommande rapport som Börsdata inte längre visar (inställd, eller flyttad längre än KAL_SAMMA dagar) – bara
        # när kalendern har rapporter för bolaget, så att ett tomt svar inte tar bort något.
        if kalender:
            for r in [r for r in rader if r['bolag'] == bid and datumet(r['datum']) > idag and datumet(r['datum']) <= till and datumet(r['datum']) not in dagar]:
                rader.remove(r)
                borta.append(f'{bid} {r.get("rapport")} {r["datum"]}')
    # Stängningarna kring rapportdagen – räknas om varje körning (en stängning kan komma senare eller rättas).
    med_kurs = 0
    for r in rader:
        d = datumet(r['datum'])
        serie = kursrader.get(r['bolag'])
        if d > idag or not serie:
            continue
        fore, dag, efter = bev_kring(serie, d)
        for k, v in (('fore', fore), ('dag', dag), ('efter', efter)):
            if v:
                r[k] = v
        if r.get('fore') and r.get('dag'):
            med_kurs += 1
    falt_ordning = ('bolag', 'datum', 'rapport', 'fore', 'dag', 'efter')
    ut = [{k: r[k] for k in falt_ordning if r.get(k) is not None} | {k: v for k, v in r.items() if k not in falt_ordning}
          for r in sorted(rader, key=lambda r: (r['datum'], r['bolag']))]

    def rad(x):
        return yaml.safe_dump(x, allow_unicode=True, default_flow_style=True, width=10_000, sort_keys=False).strip()
    ny_text = BEV_RAPPORTER_HUVUD + ('rapporter:\n' + ''.join(f'  - {rad(r)}\n' for r in ut) if ut else 'rapporter: []\n')
    logg(f'- Bevakningslistans rapporter: {len(ut)} ({len(nya)} nya, {len(flyttade)} flyttade, {len(borta)} borttagna kommande), '
         f'{med_kurs} med stängningarna kring rapportdagen.')
    for x in flyttade + [f'Borttagen: {y}' for y in borta]:
        logg(f'  - {x}')
    if ny_text == text or PROV:
        return []
    BEV_RAPPORTER.write_text(ny_text, encoding='utf-8')
    return ['bevakningslistans rapporter']


def bevakningslista_tal(innehav, bev_instrument, bev_yahoo, bev_utan, namn, komplement, dag, nu, tvinga=False):
    """Bevakningslistans siffror (bevakning/data/bevakningslista.yaml): för bolagen på listan och innehaven kursen, dagen
    och utvecklingen 1 och 3 månader, i år och 12 månader ur Börsdatas stängningar (Yahoo Finance för bolag som Börsdata
    saknar), P/E, EV/EBIT och börsvärdet (Börsdatas senaste nyckeltal, en gång per dag) och nästa rapport ur Börsdatas
    rapportkalender. Hämtas om när siffrorna är äldre än BEV_TIMMAR timmar, eller när delen körs för sig.
    Returnerar vad som ändrats."""
    try:
        gammal = (yaml.safe_load(BEV_FIL.read_text(encoding='utf-8')) or {}) if BEV_FIL.exists() else {}
    except yaml.YAMLError:
        gammal = {}
    try:
        forra = dt.datetime.fromisoformat(str(gammal.get('uppdaterad'))) if gammal.get('uppdaterad') else None
    except ValueError:
        forra = None
    if forra and forra.tzinfo and not tvinga and nu - forra < dt.timedelta(hours=BEV_TIMMAR):
        logg(f'- Bevakningslistan: siffrorna hämtades {forra:%Y-%m-%d %H.%M} – nästa gång efter {BEV_TIMMAR} timmar.')
        return []
    hamta_kpi = tvinga or str(gammal.get('kpi_dag') or '') != nu.date().isoformat()
    fran = dag - dt.timedelta(days=round(365.25 * VK_AR) + 7)  # veckokurserna; utvecklingen räknas ur samma rader
    veckor = {'bolag': {}, 'innehav': {}}
    ut = {'uppdaterad': nu.isoformat(timespec='seconds'), 'kpi_dag': nu.date().isoformat() if hamta_kpi else str(gammal.get('kpi_dag') or ''), 'bolag': {}, 'innehav': {}, 'ej_hittade': list(bev_utan)}
    luckor = []
    # Bolagen på listan: [(datum, stängning)] för stängningarna kring rapporterna (bev_rapporter).
    kursrader = {}
    # Börsdatas rapportkalender för bolagen på listan: {bolag: [(dag, rapporttyp)]}.
    kal_bolag = {}

    def en(bid, info, grupp, yahoo=None):
        post, rader = {}, []
        if namn.get(bid):
            post['namn'] = namn[bid]
        ins = None
        if info and info.get('insId'):
            ins = int(info['insId'])
            try:
                rader = stangningar(ins, dag, fran=fran)
            except ApiFel as e:
                stopp_403(e)
                luckor.append(f'{bid} ({e})')
            if rader:
                post['kalla'] = 'borsdata'
                post['valuta'] = kursvaluta(info, None)
        if not rader and yahoo:
            try:
                yr, valuta = yahoo_rader(yahoo, fran, dag)
                rader = sorted((x, c) for x, c, _ in yr)
            except ApiFel as e:
                luckor.append(f'{bid} ({e})')
                valuta = None
            if rader:
                post['kalla'] = 'yahoo'
                post['valuta'] = valuta
        if not rader:
            return None
        post.update(bev_falt(rader))
        veckor[grupp][bid] = {'valuta': post.get('valuta'), 'kalla': post.get('kalla'), 'veckor': vk_veckor(rader)}
        if grupp == 'bolag':
            kursrader[bid] = rader
        if ins and hamta_kpi:
            for k, kid in BEV_KPI:
                try:
                    v = falt(falt(borsdata(f'/v1/instruments/{ins}/kpis/{kid}/last/latest', timeout=120), 'value') or {}, 'n')
                except ApiFel as e:
                    stopp_403(e)
                    continue
                if isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v):
                    if k == 'borsvarde':
                        # Börsvärdet i miljoner i kursens valuta; för Londonbolag med kursen i pence kan det stå i pence.
                        post[k] = round(v / 100 if post.get('valuta') == 'GBX' and v > 1e6 else v)
                    else:
                        post[k] = round(v, 1)
        elif ins:
            for k, _ in BEV_KPI:
                v = ((gammal.get(grupp) or {}).get(bid) or {}).get(k)
                if v is not None:
                    post[k] = v
        return post

    for bid, info in sorted(innehav.items()):
        p = en(bid, info, 'innehav')
        if p:
            ut['innehav'][bid] = p
    for bid, ticker in sorted(komplement.items()):
        if bid not in ut['innehav']:
            p = en(bid, None, 'innehav', ticker)
            if p:
                ut['innehav'][bid] = p
    for bid in sorted(set(bev_instrument) | set(bev_yahoo)):
        p = en(bid, bev_instrument.get(bid), 'bolag', bev_yahoo.get(bid) or (bev_instrument.get(bid) or {}).get('yahoo'))
        if p:
            ut['bolag'][bid] = p
        else:
            ut['ej_hittade'].append(bid)
    # Nästa rapport ur Börsdatas rapportkalender – för alla bolag med id i Börsdata.
    ids = {}
    for grupp, karta in (('innehav', innehav), ('bolag', bev_instrument)):
        for bid, info in karta.items():
            if info and info.get('insId') and bid in ut[grupp]:
                ids.setdefault(int(info['insId']), []).append((grupp, bid))
    if ids:
        try:
            kal = per_instrument('/v1/instruments/report/calendar', sorted(ids))
        except ApiFel as e:
            stopp_403(e)
            kal = {}
            logg(f'- Bevakningslistan: rapportkalendern gick inte att hämta ({e}).')
        idag = nu.date()
        for ins, values in kal.items():
            kommande, alla = [], []
            for v in values or []:
                try:
                    d = datumet(falt(v, 'releaseDate'))
                except (TypeError, ValueError):
                    continue
                typ = str(falt(v, 'reportType') or '').strip().upper()
                alla.append((d, typ))
                if d >= idag:
                    kommande.append((d, typ))
            for grupp, bid in ids.get(ins, []):
                if grupp == 'bolag':
                    kal_bolag[bid] = alla
            if not kommande:
                continue
            d, typ = min(kommande)
            for grupp, bid in ids.get(ins, []):
                ut[grupp][bid]['rapport'] = d.isoformat()
                ut[grupp][bid]['rapport_typ'] = etikett(typ, d)
    ut['ej_hittade'] = sorted(set(ut['ej_hittade']))
    logg(f'- Bevakningslistan: {len(ut["bolag"])} bolag och {len(ut["innehav"])} innehav med kurs'
         + (f', nyckeltalen hämtade' if hamta_kpi else ', nyckeltalen från i morse')
         + (f'; utan kurs: {", ".join(ut["ej_hittade"])}' if ut['ej_hittade'] else '')
         + (f'; luckor: {", ".join(luckor[:10])}' if luckor else '') + '.')
    try:
        rapporter = bev_rapporter(kal_bolag, kursrader, nu.date())
    except Exception as e:  # noqa: BLE001
        notis('warning', f'Bevakningslistans rapporter gick inte att räkna ({type(e).__name__}: {e}).')
        rapporter = []
    if PROV:
        logg('- Provkörning: bevakningslistans siffror och rapporter sparades inte.')
        return []
    bev_skriv(ut)
    try:
        vk = ['veckokurserna'] if vk_skriv(veckor) else []
    except Exception as e:  # noqa: BLE001
        notis('warning', f'Veckokurserna gick inte att skriva ({type(e).__name__}: {e}).')
        vk = []
    return ['bevakningslistan'] + rapporter + vk


# ---------------------------------------------------------------- de avfärdade (Nejen)

AVF_FIL = ROT / 'bevakning' / 'data' / 'avfardade.yaml'
AVF_HUVUD = """# De avfärdade på analyslistan – kursjobbet (scripts/kurser_borsdata.py, delen avfardade) skriver om filen; ändras
# inte för hand. Per bolag jag avfärdat (scripts/bevakningslista.py, avfardade): dagen jag avfärdade det (avfardad),
# valutan, källan och jämförelseindexet – OMXSPI för bolag med kursen i kronor, annars MSCI ACWI (ETF:en ACWI i Yahoo
# Finance) – och stängningen den dagen eller närmast före (da), efter 1, 3, 6 och 12 månader (när de passerat) och nu.
# Varje punkt har dagen, kursen (bolagets valuta), utv (kursen sedan nejet, procent i bolagets valuta), utv_kr och
# index_kr (bolaget och indexet i kronor, procent) och mot_index (utv_kr − index_kr, procentenheter) – minus är ett
# rätt nej. Sidorna Analysdatabanken (Nejen) och Facit räknar ur dem (src/lib/analysdatabank.ts, arkivet).
"""
AVF_HORISONTER = (('1m', 1), ('3m', 3), ('6m', 6), ('12m', 12))
AVF_ACWI = 'ACWI'


def plus_manader(d, n):
    """Samma dag n månader senare – sista dagen i månaden när den dagen inte finns."""
    m = d.month - 1 + n
    ar, man = d.year + m // 12, m % 12 + 1
    for dagnr in (d.day, 30, 29, 28):
        try:
            return dt.date(ar, man, dagnr)
        except ValueError:
            continue
    return dt.date(ar, man, 28)


def pa_eller_fore(rader, dag):
    """(datum, kurs) för dagen eller närmast före ur [(datum, kurs)] äldst först – högst tio dagar före – annars None."""
    n = bisect.bisect_right([r[0] for r in rader], dag.isoformat())
    if n == 0:
        return None
    d, k = rader[n - 1]
    return (d, k) if (dag - dt.date.fromisoformat(d)).days <= 10 else None


def avfardade_tal(inst, index_id, dag, nu, tvinga=False, slag=None):
    """Kursen för bolagen jag avfärdat på analyslistan sedan nejet, mot index (bevakning/data/avfardade.yaml).
    Hämtas en gång per handelsdag (eller när delen körs för sig). Returnerar (vad som ändrats, nya id).
    Med slag räknas en annan lista på samma sätt – idégenereringens bolag (ideer_tal): fil, huvud, etikett (i loggen),
    nyckel (fältet för dagen), lager (id:nas plats i inställningarna), andrat och bolag ([{id, namn, ticker, datum,
    mer}] – mer följer med i posten)."""
    slag = slag or {}
    AVF_FIL, AVF_HUVUD = slag.get('fil', globals()['AVF_FIL']), slag.get('huvud', globals()['AVF_HUVUD'])
    etikett, dagnyckel = slag.get('etikett', 'De avfärdade'), slag.get('nyckel', 'avfardad')
    try:
        gammal = (yaml.safe_load(AVF_FIL.read_text(encoding='utf-8')) or {}) if AVF_FIL.exists() else {}
    except yaml.YAMLError:
        gammal = {}
    if not tvinga and str(gammal.get('dag') or '') == dag.isoformat():
        logg(f'- {etikett}: redan hämtade för {dag.isoformat()}.')
        return [], False
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import bevakningslista as bevl
    bolag = slag['bolag'] if 'bolag' in slag else bevl.avfardade(ROT, inst.get('analyslista') or {})
    nya_id = False
    ut = {'uppdaterad': nu.isoformat(timespec='seconds'), 'dag': dag.isoformat(), 'bolag': {}, 'ej_hittade': []}
    if not bolag:
        logg(f'- {etikett}: inga bolag.')
    else:
        tidigast = min(dt.date.fromisoformat(b['datum']) for b in bolag) - dt.timedelta(days=12)
        try:
            ecb = ecb_tabell(full=(dag - tidigast).days > 80)
        except ApiFel as e:
            notis('warning', f'{etikett}: ECB:s valutakurser gick inte att hämta ({e}) – bara bolag i kronor räknas mot index.')
            ecb = {}

        def kr_per(valuta, d):
            if valuta == 'SEK':
                return 1.0
            if valuta == 'GBX':
                v = kr_per('GBP', d)
                return v / 100 if v else None
            _, kurser = ecb_for(ecb, dt.date.fromisoformat(d)) if ecb else (None, {})
            return kurser.get(valuta)

        # Indexen: OMXSPI ur Börsdata, MSCI ACWI som ETF:en i Yahoo Finance (i dollar).
        index = {}
        omx = (index_id.get('OMXSPI') or {}).get('insId')
        if omx:
            try:
                index['OMXSPI'] = ('SEK', stangningar(int(omx), dag, fran=tidigast))
            except ApiFel as e:
                stopp_403(e)
                logg(f'- {etikett}: OMXSPI gick inte att hämta ({e}).')
        try:
            rader, valuta = yahoo_rader(AVF_ACWI, tidigast, dag)
            index['MSCI ACWI'] = (valuta or 'USD', [(x, c) for x, c, _ in rader])
        except ApiFel as e:
            logg(f'- {etikett}: MSCI ACWI ({AVF_ACWI}) gick inte att hämta ({e}).')

        lagrade = inst.setdefault(slag.get('lager', 'bevakningslista'), {})
        for b in bolag:
            bid, ticker, fran = b['id'], b.get('ticker'), dt.date.fromisoformat(b['datum'])
            sparad = lagrade.get(bid) or {}
            info, yahoo = None, None
            if sparad.get('insId') and (not ticker or str(sparad.get('sokt') or ticker).upper() == ticker):
                info = sparad
            elif ticker and str(sparad.get('saknas') or '').upper() == ticker:
                yahoo = ticker
            elif ticker:
                try:
                    traff, globalt = hitta_yahoo(ticker, True)
                except ApiFel as e:
                    stopp_403(e)
                    traff, globalt = None, None
                except Exception:  # noqa: BLE001
                    traff, globalt = None, None
                if traff:
                    info = {'insId': falt(traff, 'insId'), 'namn': falt(traff, 'name'), 'ticker': falt(traff, 'ticker'),
                            'yahoo': falt(traff, 'yahoo') or None, 'valuta': falt(traff, 'stockPriceCurrency') or None,
                            'global': bool(globalt), 'sokt': ticker}
                    lagrade[bid] = info
                    nya_id = True
                    logg(f'- Nytt id ({etikett.lower()}): {bid} = {beskriv(traff)}')
                else:
                    yahoo = ticker
            rader, post = [], {'namn': b['namn'], dagnyckel: b['datum'], **(b.get('mer') or {})}
            if info and info.get('insId'):
                try:
                    rader = stangningar(int(info['insId']), dag, fran=fran - dt.timedelta(days=12))
                except ApiFel as e:
                    stopp_403(e)
                    logg(f'- {etikett}: {bid} – kurserna gick inte att hämta ({e}).')
                if rader:
                    post['kalla'] = 'borsdata'
                    post['valuta'] = kursvaluta(info, None)
                yahoo = yahoo or info.get('yahoo')
            if not rader and yahoo:
                try:
                    yr, valuta = yahoo_rader(yahoo, fran - dt.timedelta(days=12), dag)
                    rader = [(x, c) for x, c, _ in yr]
                    post['kalla'], post['valuta'] = 'yahoo', valuta
                except ApiFel as e:
                    logg(f'- {etikett}: {bid} ({yahoo}) – Yahoo Finance svarade inte ({e}).')
            da = pa_eller_fore(rader, fran) if rader else None
            if not da:
                ut['ej_hittade'].append(bid)
                continue
            valuta = post.get('valuta') or 'SEK'
            post['index'] = 'OMXSPI' if valuta == 'SEK' else 'MSCI ACWI'
            ivaluta, irader = index.get(post['index'], (None, []))
            i0 = pa_eller_fore(irader, dt.date.fromisoformat(da[0])) if irader else None
            post['da'] = {'dag': da[0], 'kurs': round(da[1], 4)}

            def punkt(p):
                x = {'dag': p[0], 'kurs': round(p[1], 4), 'utv': round((p[1] / da[1] - 1) * 100, 1)}
                s0, s1 = kr_per(valuta, da[0]), kr_per(valuta, p[0])
                i1 = pa_eller_fore(irader, dt.date.fromisoformat(p[0])) if irader else None
                if s0 and s1 and i0 and i1:
                    x0, x1 = kr_per(ivaluta, i0[0]), kr_per(ivaluta, i1[0])
                    if x0 and x1:
                        akt = (p[1] * s1) / (da[1] * s0) - 1
                        ind = (i1[1] * x1) / (i0[1] * x0) - 1
                        x.update({'utv_kr': round(akt * 100, 1), 'index_kr': round(ind * 100, 1), 'mot_index': round((akt - ind) * 100, 1)})
                return x

            for h, n in AVF_HORISONTER:
                mal = plus_manader(fran, n)
                if mal <= dag:
                    p = pa_eller_fore(rader, mal)
                    if p:
                        post[h] = punkt(p)
            post['nu'] = punkt(rader[-1])
            ut['bolag'][bid] = post
        logg(f'- {etikett}: {len(ut["bolag"])} av {len(bolag)} med kurs'
             + (f'; utan kurs: {", ".join(ut["ej_hittade"])}' if ut['ej_hittade'] else '') + '.')
    if PROV:
        logg(f'- Provkörning: {etikett.lower()} sparades inte.')
        return [], False

    def rad(x):
        return yaml.safe_dump(x, allow_unicode=True, default_flow_style=True, width=10_000, sort_keys=False).strip()
    delar = [AVF_HUVUD, f"uppdaterad: '{ut['uppdaterad']}'\n", f"dag: '{ut['dag']}'\n"]
    if ut['bolag']:
        delar.append('bolag:\n')
        delar += [f'  {bid}: {rad(ut["bolag"][bid])}\n' for bid in sorted(ut['bolag'])]
    else:
        delar.append('bolag: {}\n')
    delar.append(f'ej_hittade: {rad(sorted(ut["ej_hittade"]))}\n')
    AVF_FIL.write_text(''.join(delar), encoding='utf-8')
    return [slag.get('andrat', 'de avfärdade')], nya_id


# ---------------------------------------------------------------- idégenereringens facit

IDE_FIL = ROT / 'bevakning' / 'data' / 'ideer.yaml'
IDE_HUVUD = """# Idégenereringens facit – kursjobbet (scripts/kurser_borsdata.py, delen ideer) skriver om filen; ändras inte för hand.
# Per bolag på en långlista i idégenereringen (scripts/ideer.py, register): dagen för körningen där det först stod
# (foreslagen), utfallet där (slag: ide, bortvald eller olast), vägarna in (vagar), typen, förslaget till prioritet och
# körningen – och kursen sedan dess mot index, räknad som för de avfärdade (bevakning/data/avfardade.yaml): da, 1m, 3m,
# 6m, 12m och nu med utv, utv_kr, index_kr och mot_index (procentenheter mot OMXSPI för bolag i kronor, annars MSCI
# ACWI). Sidan /ideer/facit/ räknar ur den (src/lib/idefacit.ts).
"""


def ideer_tal(inst, index_id, dag, nu, tvinga=False):
    """Kursen för bolagen på idégenereringens långlistor sedan körningen, mot index (bevakning/data/ideer.yaml)."""
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import ideer as idemodul
    return avfardade_tal(inst, index_id, dag, nu, tvinga=tvinga, slag={
        'fil': IDE_FIL, 'huvud': IDE_HUVUD, 'etikett': 'Idéerna', 'nyckel': 'foreslagen', 'lager': 'ideer',
        'andrat': 'idéernas facit', 'bolag': idemodul.register(ROT)})


# ---------------------------------------------------------------- likviditeten för Portföljsimulering

LIKVIDITET = 'bevakning/data/likviditet.yaml'
LIKV_VECKOR = 104   # veckor kurshistorik för riskmodellen på sidan Portföljsimulering (två år)
LIKV_DAGAR = 60     # handelsdagar för den genomsnittliga dagsvolymen (ADV 60); ADV 20 är de sista 20
LIKV_KPI_BORSVARDE = 50  # Börsdatas nyckeltal Börsvärde (miljoner i kursens valuta)
# Jämförelseindex som inte finns i Börsdatas API: ETF:en i Yahoo Finance (bara för risken mot index – beta och
# tracking error – på sidan Portföljsimulering).
LIKV_YAHOO_INDEX = {'MSCI ACWI': 'ACWI'}
UA_YAHOO = 'Mozilla/5.0 (X11; Linux x86_64) noterat-kursjobbet'
# Börser där Börsdatas volym inte går att använda för handelsdagarna (jämfört med börsernas egna siffror, november 2026):
# London för hög (15–20 gånger – handel utanför orderboken räknas med), Toronto och Milano för låg, och för bolag som
# Börsdata har i Frankfurt (.F) är volymen golvhandelns, inte Xetras eller hemmabörsens. Där hämtas volymen ur Yahoo
# Finance på hemmabörsen; kursserien och börsvärdet är fortfarande Börsdatas. Enskilda bolag: volym_yahoo i
# inställningarna.
LIKV_VOLYM_YAHOO = {'.L', '.TO', '.MI', '.F'}


def fredag(d):
    """ISO-veckans fredag – nyckeln för veckokurserna."""
    return d + dt.timedelta(days=4 - d.weekday())


def veckorna(dag):
    """Fredagarna för de LIKV_VECKOR senaste veckorna, äldst först; den sista är handelsdagens vecka."""
    sista = fredag(dag)
    return [sista - dt.timedelta(weeks=LIKV_VECKOR - 1 - i) for i in range(LIKV_VECKOR)]


def vardesiffror(x, n=6):
    """Talet avrundat till n värdesiffror – kursserierna blir kompakta utan att avkastningen påverkas."""
    if x is None or x == 0:
        return x
    return runda(x, max(0, n - 1 - int(math.floor(math.log10(abs(x))))))


def veckokurser(rader, veckor):
    """Sista stängningen i varje vecka (None när veckan saknar kurs). rader = [(datum, stängning, volym)], äldst först."""
    per = {}
    for d, c, _ in rader:
        per[fredag(dt.date.fromisoformat(d))] = c
    return [vardesiffror(per[v]) if v in per else None for v in veckor]


def likv_matt(rader):
    """Volymen ur dagsraderna [(datum, stängning, volym)], äldst först: medel över de senaste 20 och LIKV_DAGAR
    handelsdagarna och medianen över LIKV_DAGAR – i aktier och som omsättning i miljoner i kursens valuta."""
    med = [(d, c, v) for d, c, v in rader if v is not None and v >= 0]
    s60, s20 = med[-LIKV_DAGAR:], med[-20:]
    if len(s20) < 10:
        return None
    medel = lambda xs: sum(xs) / len(xs)  # noqa: E731
    v60 = sorted(v for _, _, v in s60)
    mitt = len(v60) // 2
    median = v60[mitt] if len(v60) % 2 else (v60[mitt - 1] + v60[mitt]) / 2
    return {
        'adv20': runda(medel([v for _, _, v in s20]), 0),
        'adv60': runda(medel([v for _, _, v in s60]), 0),
        'median60': runda(median, 0),
        'oms20': vardesiffror(medel([v * c / 1e6 for _, c, v in s20]), 4),
        'oms60': vardesiffror(medel([v * c / 1e6 for _, c, v in s60]), 4),
        'dagar': len(s60),
        'senaste': s60[-1][0],
    }


def dagsrader(ins_id, fran, till):
    """[(datum, stängning, volym)] ur Börsdata från fran till och med till, äldst först."""
    data = borsdata(f'/v1/instruments/{ins_id}/stockprices', timeout=240, **{'from': fran.isoformat(), 'to': till.isoformat()})
    ut = []
    for p in falt(data, 'stockPricesList') or []:
        d = str(falt(p, 'd') or '')[:10]
        c, v = falt(p, 'c'), falt(p, 'v')
        if d and isinstance(c, (int, float)) and not isinstance(c, bool) and c > 0 and d <= till.isoformat():
            ut.append((d, float(c), float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else None))
    return sorted(ut)


def yahoo_rader(ticker, fran, till):
    """[(datum, stängning, volym)] och kursvalutan ur Yahoo Finance (för innehav och index som saknas i Börsdata)."""
    p1 = int(dt.datetime.combine(fran - dt.timedelta(days=3), dt.time(), dt.timezone.utc).timestamp())
    p2 = int(dt.datetime.combine(till + dt.timedelta(days=3), dt.time(), dt.timezone.utc).timestamp())
    url = f'https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(ticker)}?period1={p1}&period2={p2}&interval=1d'
    d = None
    for forsok in range(3):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA_YAHOO, 'Accept': 'application/json'})
            with urllib.request.urlopen(req, timeout=60) as r:
                d = json.loads(r.read().decode('utf-8'))
            break
        except Exception as e:  # noqa: BLE001
            if forsok == 2:
                raise ApiFel(0, f'Yahoo: {type(e).__name__}') from None
            time.sleep(4 * (forsok + 1))
    res = ((d or {}).get('chart') or {}).get('result') or []
    if not res:
        raise ApiFel(0, 'Yahoo: inget svar')
    res = res[0]
    meta = res.get('meta') or {}
    off = int(meta.get('gmtoffset') or 0)
    q = ((res.get('indicators') or {}).get('quote') or [{}])[0]
    ut = []
    for t, c, v in zip(res.get('timestamp') or [], q.get('close') or [], q.get('volume') or []):
        if c is None or c <= 0:
            continue
        dag = dt.datetime.fromtimestamp(t + off, dt.timezone.utc).date()
        if fran <= dag <= till:
            ut.append((dag.isoformat(), float(c), float(v) if isinstance(v, (int, float)) else None))
    valuta = str(meta.get('currency') or '')
    return sorted(ut), ('GBX' if valuta in ('GBp', 'GBX') else valuta.upper() or None)


def volym_ticker(bid, info, bors, overrides):
    """Yahoo-tickern att hämta volymen ur när Börsdatas inte går att använda (LIKV_VOLYM_YAHOO), annars None. För bolag
    som Börsdata har i Frankfurt väljs hemmabörsen ur portföljfilens börs (Xetra → .DE, Euronext Dublin → .IR)."""
    egen = (overrides.get(bid) or {}).get('yahoo') if isinstance(overrides.get(bid), dict) else overrides.get(bid)
    if egen:
        return str(egen)
    y = str(info.get('yahoo') or '').strip()
    suf = andelse(y)
    if not y or suf not in LIKV_VOLYM_YAHOO:
        return None
    kod = y.rsplit('.', 1)[0]
    if suf == '.F':
        primar = BORSER.get(str(bors or '').strip().lower(), (None, None))[0]
        if isinstance(primar, tuple):
            primar = primar[0]
        return kod + (primar if primar and primar != '.F' else '.DE')
    return y


def simulering_bolag():
    """Nya bolag i de sparade simuleringarna (dagboken, typ simulering) som har en Yahoo-ticker: {bolag: {'yahoo', 'namn'}}.
    Jobbet letar upp dem i Börsdata, så att sidan Portföljsimulering får deras volym och kurshistorik."""
    ut = {}
    for p in sorted((ROT / 'dagbok').rglob('[0-9]*.md')):
        t = p.read_text(encoding='utf-8')
        if not t.startswith('---') or 'typ: simulering' not in t:
            continue
        try:
            d = yaml.safe_load(t.split('---', 2)[1]) or {}
        except yaml.YAMLError:
            continue
        if d.get('typ') != 'simulering':
            continue
        for n in d.get('nya') or []:
            if isinstance(n, dict) and n.get('id') and n.get('ticker'):
                ut[str(n['id'])] = {'yahoo': str(n['ticker']).upper(), 'namn': n.get('namn')}
    return ut


def likviditet(innehav_inst, kandidater, komplement, index_id, dag, nu, tvinga=False, borser=None, volym_yahoo=None):
    """Volymen och kurshistoriken för sidan Portföljsimulering till bevakning/data/likviditet.yaml: per bolag ADV 20 och
    60 (aktier), medianen över 60 dagar, omsättningen per dag (miljoner i kursens valuta), börsvärdet (Börsdatas nyckeltal)
    och veckokurserna för två år – för innehaven, kandidaterna (bolagen under dcf och simulering i inställningarna och
    de nya bolagen i sparade simuleringar) och, ur Yahoo Finance, innehaven som saknas i Börsdata (komplement) och
    MSCI ACWI. Volymen för London, Toronto, Milano och Frankfurt hämtas ur Yahoo Finance på hemmabörsen (volym_ticker).
    En gång per handelsdag – utom när delen körs för sig eller ett nytt bolag tillkommit."""
    borser = borser or {}
    volym_yahoo = volym_yahoo or {}
    p = ROT / LIKVIDITET
    gammal = las(p) or {}
    onskade = set(innehav_inst) | set(kandidater) | set(komplement)
    har = set((gammal.get('bolag') or {}).keys())
    if not tvinga and not PROV and str(gammal.get('datum') or '') == dag.isoformat() and onskade <= har:
        logg('- Likviditet: redan hämtad för handelsdagen.')
        return []
    veckor = veckorna(dag)
    fran = veckor[0] - dt.timedelta(days=6)
    fran = min(fran, dag - dt.timedelta(days=LIKV_DAGAR * 2))
    bolag, luckor = {}, []

    def post_for(rader, valuta, kalla, extra=None):
        if valuta == 'GBX':
            rader = [(d, c / 100, v) for d, c, v in rader]
            valuta = 'GBP'
        if not rader:
            return None
        post = {'kalla': kalla, **(extra or {}), 'valuta': valuta, 'kurs': vardesiffror(rader[-1][1]), 'kurs_datum': rader[-1][0]}
        m = likv_matt(rader)
        if m:
            post.update(m)
        post['kurs_v'] = veckokurser(rader, veckor)
        return post

    for bid, info in sorted({**kandidater, **innehav_inst}.items()):
        if not info.get('insId'):
            continue
        ins = int(info['insId'])
        try:
            rader = dagsrader(ins, fran, dag)
        except ApiFel as e:
            stopp_403(e)
            luckor.append(f'{bid} ({e})')
            continue
        valuta = kursvaluta(info, None)
        post = post_for(rader, valuta, 'Börsdata', {'insId': ins})
        if not post:
            luckor.append(f'{bid} (inga kurser)')
            continue
        try:
            kpi = falt(borsdata(f'/v1/instruments/{ins}/kpis/{LIKV_KPI_BORSVARDE}/last/latest', timeout=120), 'value') or {}
            n = falt(kpi, 'n')
            if isinstance(n, (int, float)) and not isinstance(n, bool) and n > 0:
                # Börsvärdet i miljoner i kursens valuta; för Londonbolag med kursen i pence kan det stå i pence.
                post['borsvarde'] = vardesiffror(n / 100 if valuta == 'GBX' and n > 1e6 else n, 5)
        except ApiFel as e:
            stopp_403(e)
        # Volymen ur Yahoo Finance där Börsdatas inte går att använda. Går det inte att hämta tas Börsdatas bort – hellre
        # en tom ruta på sidan än en volym som ger fel antal dagar.
        vt = volym_ticker(bid, info, borser.get(bid), volym_yahoo)
        if vt:
            for k in ('adv20', 'adv60', 'median60', 'oms20', 'oms60', 'dagar', 'senaste'):
                post.pop(k, None)
            try:
                yr, yv = yahoo_rader(vt, dag - dt.timedelta(days=LIKV_DAGAR * 2 + 10), dag)
                if yv == 'GBX':
                    yr, yv = [(d, c / 100, v) for d, c, v in yr], 'GBP'
                m = likv_matt(yr)
                if m:
                    post.update(m)
                    post['volym'] = f'Yahoo Finance ({vt})'
                    if yv and yv != post['valuta']:
                        post['oms_valuta'] = yv
                else:
                    luckor.append(f'{bid} (volymen i Yahoo saknas för {vt})')
            except ApiFel as e:
                luckor.append(f'{bid} (volymen ur Yahoo, {vt}: {e})')
        if bid in kandidater and bid not in innehav_inst:
            post['kandidat'] = True
            if info.get('namn'):
                post['namn'] = str(info['namn'])
            if info.get('yahoo'):
                post['yahoo'] = info['yahoo']
        bolag[bid] = post
    for bid, ticker in sorted(komplement.items()):
        if bid in bolag:
            continue
        try:
            rader, valuta = yahoo_rader(ticker, fran, dag)
        except ApiFel as e:
            luckor.append(f'{bid} ({e})')
            continue
        post = post_for(rader, valuta or 'USD', 'Yahoo Finance', {'yahoo': ticker})
        if post:
            bolag[bid] = post
        else:
            luckor.append(f'{bid} (inga kurser i Yahoo)')
    index = {}
    for namn, info in sorted(index_id.items()):
        try:
            rader = dagsrader(int(info['insId']), fran, dag)
        except ApiFel as e:
            stopp_403(e)
            luckor.append(f'index {namn} ({e})')
            continue
        if rader:
            index[namn] = {'kalla': 'Börsdata', 'valuta': 'SEK', 'kurs_v': veckokurser(rader, veckor)}
    for namn, ticker in LIKV_YAHOO_INDEX.items():
        try:
            rader, valuta = yahoo_rader(ticker, fran, dag)
        except ApiFel as e:
            luckor.append(f'index {namn} ({e})')
            continue
        if rader:
            index[namn] = {'kalla': f'Yahoo Finance (ETF:en {ticker})', 'valuta': 'GBP' if valuta == 'GBX' else (valuta or 'USD'), 'kurs_v': veckokurser(rader, veckor)}
    huvud = ('# Likviditeten och kurshistoriken för sidan Portföljsimulering (/portfoljsimulering/), ur Börsdata – och ur Yahoo\n'
             '# Finance för innehav som saknas där och för MSCI ACWI (ETF:en ACWI). Per bolag: adv20/adv60 = genomsnittlig\n'
             '# dagsvolym i aktier de senaste 20 och 60 handelsdagarna, median60 = medianen, oms20/oms60 = omsättningen per dag i\n'
             '# miljoner i kursens valuta (volym × stängning), borsvarde = Börsdatas börsvärde i miljoner i kursens valuta, kurs_v =\n'
             '# sista stängningen varje vecka (veckorna överst, fredagar) för riskmodellen. Volymen är Börsdatas – för London, Toronto,\n'
             '# Milano och bolag som Börsdata har i Frankfurt ur Yahoo Finance på hemmabörsen (volym; oms_valuta när den skiljer sig\n'
             '# från kursens), eftersom Börsdatas inte stämmer där. Skrivs om av kursjobbet (delen likviditet) – ändra inte för hand.\n')
    data = {'datum': dag.isoformat(), 'hamtat': nu.strftime('%Y-%m-%d %H.%M'), 'veckor': [v.isoformat() for v in veckor], 'index': index, 'bolag': bolag}
    text = huvud + yaml.safe_dump(data, allow_unicode=True, sort_keys=False, default_flow_style=None, width=100000)
    logg(f'- Likviditet: {len(bolag)} bolag, {len(index)} index' + (f'; luckor: {", ".join(luckor)}' if luckor else ''))
    if PROV:
        return []
    p.parent.mkdir(parents=True, exist_ok=True)
    gammal_text = p.read_text(encoding='utf-8') if p.exists() else ''
    if re.sub(r'^hamtat: .*$', '', gammal_text, flags=re.M) == re.sub(r'^hamtat: .*$', '', text, flags=re.M):
        return []
    p.write_text(text, encoding='utf-8')
    return ['likviditeten']


def main():
    nu = dt.datetime.now(STHLM)
    if DIAGNOS:
        if not NYCKEL and not MOCK:
            notis('warning', 'Hemligheten BORSDATA_API_KEY saknas.')
            avsluta(0)
        diagnos()
    historik_fran = os.environ.get('HISTORIK_FRAN', '').strip()
    dag = handelsdag(nu)
    if historik_fran:
        fran = dt.date.fromisoformat(historik_fran)
        logg(f'## Kurshistorik {fran.isoformat()}–{dag.isoformat()}' + (' – provkörning, inget sparas' if PROV else ''))
    else:
        logg(f'## Börsdata {dag.isoformat()}' + (' – provkörning, inget sparas' if PROV else ''))
    if not NYCKEL and not MOCK:
        notis('warning', 'Hemligheten BORSDATA_API_KEY saknas i repots inställningar på GitHub – inget hämtat.')
        utdata('andrat', 'false')
        avsluta(0)

    inst = las(INSTALLNINGAR) or {}
    inst.setdefault('portfoljer', ['pa'])
    inst.setdefault('index', ['OMXSPI'])
    inst['instrument'] = inst.get('instrument') or {}
    inst['index_instrument'] = inst.get('index_instrument') or {}
    andrade_id = False

    # Innehaven: de som inte är sålda och de som sålts det senaste året – i historiken alla.
    poster, portfoljnamn = [], []
    for pf in inst['portfoljer']:
        namn, rader = innehav(pf, None if historik_fran else dag)
        portfoljnamn.append(namn)
        poster += [r for r in rader if r['id'] not in {p['id'] for p in poster}]

    # Börsdatas id för varje innehav
    instrument, ej_hittade = {}, []
    global_ok = True
    for post in poster:
        bid = post['id']
        sparad = inst['instrument'].get(bid) or {}
        if sparad.get('insId'):
            instrument[bid] = sparad
            continue
        onskad, globalt = BORSER.get(str(post.get('bors', '')).strip().lower(), (None, None))
        try:
            listor = [globalt] if globalt is not None else [False, True]
            if sparad.get('yahoo'):  # handskriven Yahoo-ticker: leta exakt
                traff = None
                for g in listor:
                    if g and not global_ok:
                        continue
                    lika = [i for i in instrumentlista(g) if str(falt(i, 'yahoo') or '').upper() == sparad['yahoo'].upper()]
                    if len(lika) == 1:
                        traff, globalt = lika[0], g
                        break
                kand = [traff] if traff else []
            else:
                traff, kand = None, []
                for g in listor:
                    if g and not global_ok:
                        continue
                    traff, kand = matcha(post, instrumentlista(g), onskad)
                    if traff:
                        globalt = g
                        break
        except ApiFel as e:
            stopp_403(e)
            if e.status == 418:
                global_ok = False
                notis('warning', 'Kontot har inte Börsdatas globala data (418) – innehav utanför Norden hoppas över.')
                ej_hittade.append((post, 'globala data saknas för kontot'))
                continue
            ej_hittade.append((post, f'instrumentlistan gick inte att hämta ({e})'))
            continue
        if not traff:
            ej_hittade.append((post, '; '.join(beskriv(i) for i in kand[:3]) or 'ingen med samma ticker'))
            continue
        instrument[bid] = {'insId': falt(traff, 'insId'), 'namn': falt(traff, 'name'), 'ticker': falt(traff, 'ticker'),
                           'yahoo': falt(traff, 'yahoo') or None, 'valuta': falt(traff, 'stockPriceCurrency') or None,
                           'global': bool(globalt)}
        inst['instrument'][bid] = instrument[bid]
        andrade_id = True
        logg(f'- Nytt id: {bid} = {beskriv(traff)}')

    # Indexens id
    index_id = {}
    for namn in inst['index']:
        sparad = inst['index_instrument'].get(namn) or {}
        if sparad.get('insId'):
            index_id[namn] = sparad
            continue
        try:
            traff, kand = matcha_index(namn, instrumentlista(False))
        except ApiFel as e:
            stopp_403(e)
            traff, kand = None, []
        if traff:
            index_id[namn] = {'insId': falt(traff, 'insId'), 'namn': falt(traff, 'name')}
            inst['index_instrument'][namn] = index_id[namn]
            andrade_id = True
            logg(f'- Nytt id: index {namn} = {beskriv(traff)}')
        else:
            logg(f'- Index {namn} hittades inte i Börsdata' + (f' (kandidater: {"; ".join(beskriv(i) for i in kand[:3])})' if kand else ''))

    # DCF:n: bolag utanför portföljerna – de under dcf i inställningarna och de med en sparad DCF i dagboken som har en
    # ticker. Börsdatas id letas upp på Yahoo-tickern och sparas under dcf.
    inst['dcf'] = {k: v for k, v in (inst.get('dcf') or {}).items() if k not in instrument}
    dcf_instrument = {}
    if 'arsrapporter' in DELAR and not historik_fran:
        onskade = {k: (v or {}) for k, v in inst['dcf'].items()}
        for bid, info in dcf_bolag().items():
            if bid not in instrument and bid not in onskade and info.get('ticker'):
                onskade[bid] = {'yahoo': info['ticker'], 'namn': info.get('namn')}
        for bid, sparad in sorted(onskade.items()):
            if sparad.get('insId'):
                dcf_instrument[bid] = sparad
                continue
            try:
                traff, globalt = hitta_yahoo(sparad.get('yahoo'), global_ok)
            except ApiFel as e:
                stopp_403(e)
                logg(f'- DCF: {bid} – instrumentlistan gick inte att hämta ({e}).')
                continue
            if not traff:
                logg(f'- DCF: {bid} ({sparad.get("yahoo") or "ingen ticker"}) hittades inte i Börsdata – skriv yahoo eller insId under dcf i {INSTALLNINGAR.name}.')
                if bid not in inst['dcf']:
                    inst['dcf'][bid] = {'yahoo': sparad.get('yahoo'), 'namn': sparad.get('namn')}
                    andrade_id = True
                continue
            dcf_instrument[bid] = {'insId': falt(traff, 'insId'), 'namn': falt(traff, 'name'), 'ticker': falt(traff, 'ticker'),
                                   'yahoo': falt(traff, 'yahoo') or None, 'valuta': falt(traff, 'stockPriceCurrency') or None,
                                   'global': bool(globalt)}
            inst['dcf'][bid] = dcf_instrument[bid]
            andrade_id = True
            logg(f'- Nytt id (DCF): {bid} = {beskriv(traff)}')

    # Portföljsimulering: kandidaterna – bolagen under simulering i inställningarna och de nya bolagen med en ticker i
    # sparade simuleringar – letas upp i Börsdata på Yahoo-tickern och sparas under simulering.
    inst['simulering'] = {k: v for k, v in (inst.get('simulering') or {}).items() if k not in instrument}
    sim_instrument = {}
    if 'likviditet' in DELAR and not historik_fran:
        onskade = {k: (v or {}) for k, v in inst['simulering'].items()}
        for bid, info in simulering_bolag().items():
            if bid not in instrument and bid not in onskade and bid not in (inst.get('dcf') or {}):
                onskade[bid] = info
        for bid, sparad in sorted(onskade.items()):
            if sparad.get('insId'):
                sim_instrument[bid] = sparad
                continue
            try:
                traff, globalt = hitta_yahoo(sparad.get('yahoo'), global_ok)
            except ApiFel as e:
                stopp_403(e)
                logg(f'- Simulering: {bid} – instrumentlistan gick inte att hämta ({e}).')
                continue
            if not traff:
                logg(f'- Simulering: {bid} ({sparad.get("yahoo") or "ingen ticker"}) hittades inte i Börsdata – skriv yahoo eller insId under simulering i {INSTALLNINGAR.name}.')
                if bid not in inst['simulering']:
                    inst['simulering'][bid] = {'yahoo': sparad.get('yahoo'), 'namn': sparad.get('namn')}
                    andrade_id = True
                continue
            sim_instrument[bid] = {'insId': falt(traff, 'insId'), 'namn': falt(traff, 'name'), 'ticker': falt(traff, 'ticker'),
                                   'yahoo': falt(traff, 'yahoo') or None, 'valuta': falt(traff, 'stockPriceCurrency') or None,
                                   'global': bool(globalt)}
            inst['simulering'][bid] = sim_instrument[bid]
            andrade_id = True
            logg(f'- Nytt id (simulering): {bid} = {beskriv(traff)}')

    # Bevakningslistan (bevakningslista/lista.yaml och dagboken, scripts/bevakningslista.py): bolagen letas upp i Börsdata
    # på Yahoo-tickern och sparas under bevakningslista; de som saknas där får kursen ur Yahoo Finance (saknas: tickern,
    # så att de inte letas upp varje gång – en ny ticker på sajten letas upp igen).
    inst['bevakningslista'] = {k: v for k, v in (inst.get('bevakningslista') or {}).items() if k not in instrument}
    bev_instrument, bev_yahoo, bev_utan, bev_namn = {}, {}, [], {}
    if 'bevakningslista' in DELAR and not historik_fran:
        try:
            sys.path.insert(0, str(Path(__file__).resolve().parent))
            import bevakningslista as bevl
            bevakade = bevl.lista(ROT)
        except Exception as e:  # noqa: BLE001
            notis('warning', f'Bevakningslistan gick inte att läsa ({type(e).__name__}: {e}).')
            bevakade = []
        # Analyslistan (sedan 6 november 2026): bolagen på listan och i Djupanalys med en ticker får samma siffror – för
        # tabellen på sidan Analyslistan. De utan ticker hoppas över (de står inte bland de ej hittade).
        try:
            pa_bev = {b['id'] for b in bevakade}
            for b in bevl.analyslistan(ROT, inst.get('analyslista') or {}):
                if b['id'] not in pa_bev and b.get('ticker'):
                    bevakade.append(b)
        except Exception as e:  # noqa: BLE001
            notis('warning', f'Analyslistan gick inte att läsa ({type(e).__name__}: {e}).')
        for b in bevakade:
            bid = b['id']
            if bid in instrument or not isinstance(bid, str):
                continue
            bev_namn[bid] = b.get('namn') or bid
            ticker = str(b.get('ticker') or '').strip().upper()
            sparad = inst['bevakningslista'].get(bid) or {}
            if sparad.get('insId') and (not ticker or str(sparad.get('sokt') or ticker).upper() == ticker):
                bev_instrument[bid] = sparad
                continue
            if not ticker:
                bev_utan.append(bid)
                continue
            if str(sparad.get('saknas') or '').upper() == ticker:
                bev_yahoo[bid] = ticker
                continue
            try:
                traff, globalt = hitta_yahoo(ticker, global_ok)
            except ApiFel as e:
                stopp_403(e)
                logg(f'- Bevakningslistan: {bid} – instrumentlistan gick inte att hämta ({e}); kursen hämtas ur Yahoo Finance.')
                bev_yahoo[bid] = ticker
                continue
            except Exception as e:  # noqa: BLE001
                logg(f'- Bevakningslistan: {bid} – uppslagningen gick fel ({type(e).__name__}); kursen hämtas ur Yahoo Finance.')
                bev_yahoo[bid] = ticker
                continue
            if not traff:
                inst['bevakningslista'][bid] = {'saknas': ticker, 'namn': b.get('namn')}
                andrade_id = True
                bev_yahoo[bid] = ticker
                logg(f'- Bevakningslistan: {bid} ({ticker}) finns inte i Börsdata – kursen hämtas ur Yahoo Finance.')
                continue
            bev_instrument[bid] = {'insId': falt(traff, 'insId'), 'namn': falt(traff, 'name'), 'ticker': falt(traff, 'ticker'),
                                   'yahoo': falt(traff, 'yahoo') or None, 'valuta': falt(traff, 'stockPriceCurrency') or None,
                                   'global': bool(globalt), 'sokt': ticker}
            inst['bevakningslista'][bid] = bev_instrument[bid]
            andrade_id = True
            logg(f'- Nytt id (bevakningslistan): {bid} = {beskriv(traff)}')

    andrat = []
    if historik_fran:
        n = historik(fran, dag, nu, instrument, index_id, portfoljnamn) if not PROV else 0
        if PROV:
            logg('- Provkörning: ingen historik skrevs.')
        for post, varfor in ej_hittade:
            logg(f'- Hittades inte i Börsdata: {post["id"]} ({post.get("bolag")}) – {varfor}.')
        if andrade_id and not PROV:
            skriv_installningar(inst)
        utdata('andrat', 'true' if (n or andrade_id) and not PROV else 'false')
        utdata('meddelande', f'Kurser: historik {fran.isoformat()}–{dag.isoformat()} ur Börsdata ({n} dagar)')
        avsluta(0)

    if 'kurser' in DELAR and dagens_kurser(dag, nu, instrument, index_id, poster, portfoljnamn, ej_hittade, global_ok):
        andrat.append(f'kurser {dag.isoformat()}')
    # Kalendern och ägarflödet gäller bara innehav som inte är sålda.
    aktuella = {bid: info for bid, info in instrument.items() if not next((p for p in poster if p['id'] == bid), {}).get('salt')}
    if 'kalender' in DELAR:
        andrat += kalender(aktuella, nu.date())
    if 'agarflode' in DELAR:
        andrat += agarflode(aktuella, nu.date())
    if 'nyckeltal' in DELAR:
        andrat += nyckeltal(aktuella, nu.date(), nu)
    # Årsrapporterna för DCF:n: alla bolag jobbet följer (också sålda) och bolagen under dcf.
    if 'arsrapporter' in DELAR:
        andrat += arsrapporter(instrument, dcf_instrument, nu.date())
    # Likviditeten för Portföljsimulering: innehaven (också de sålda som följs), kandidaterna (DCF-bolagen och
    # simuleringens) och innehaven som saknas i Börsdata (ur Yahoo Finance).
    if 'likviditet' in DELAR:
        komplement = {k: str((v or {}).get('yahoo') or '') for k, v in (inst.get('yahoo_komplement') or {}).items()}
        komplement = {k: v for k, v in komplement.items() if v and k not in instrument}
        kandidater = {k: v for k, v in (inst.get('dcf') or {}).items() if isinstance(v, dict) and v.get('insId') and k not in instrument}
        kandidater.update(sim_instrument)
        tvinga = 'likviditet' in {x.strip() for x in os.environ.get('DELAR', '').replace(';', ',').split(',')}
        borser = {p['id']: p.get('bors') for p in poster}
        andrat += likviditet(instrument, kandidater, komplement, index_id, dag, nu, tvinga=tvinga, borser=borser, volym_yahoo=inst.get('volym_yahoo') or {})
    # Bevakningslistan: siffrorna för bolagen på listan och för innehaven (för jämförelsen med peerna) – innehaven som
    # saknas i Börsdata ur Yahoo Finance (yahoo_komplement).
    if 'bevakningslista' in DELAR:
        komplement = {k: str((v or {}).get('yahoo') or '') for k, v in (inst.get('yahoo_komplement') or {}).items()}
        komplement = {k: v for k, v in komplement.items() if v and k not in instrument and k in {p['id'] for p in poster if not p.get('salt')}}
        tvinga = 'bevakningslista' in {x.strip() for x in os.environ.get('DELAR', '').replace(';', ',').split(',')}
        # Ett oväntat fel här får inte stoppa resten av kursjobbet – det står i sammanfattningen.
        try:
            andrat += bevakningslista_tal(aktuella, bev_instrument, bev_yahoo, bev_utan, bev_namn, komplement, dag, nu, tvinga=tvinga)
        except Exception as e:  # noqa: BLE001
            notis('warning', f'Bevakningslistans siffror gick inte att hämta ({type(e).__name__}: {e}).')
    # De avfärdade: kursen sedan nejet mot index – en gång per handelsdag (Nejen och Facit).
    if 'avfardade' in DELAR:
        tvinga = 'avfardade' in {x.strip() for x in os.environ.get('DELAR', '').replace(';', ',').split(',')}
        try:
            a, nya = avfardade_tal(inst, index_id, dag, nu, tvinga=tvinga)
            andrat += a
            andrade_id = andrade_id or nya
        except Exception as e:  # noqa: BLE001
            notis('warning', f'De avfärdade gick inte att räkna ({type(e).__name__}: {e}).')
    # Idégenereringens facit: långlistornas bolag sedan körningen mot index – en gång per handelsdag.
    if 'ideer' in DELAR:
        tvinga = 'ideer' in {x.strip() for x in os.environ.get('DELAR', '').replace(';', ',').split(',')}
        try:
            a, nya = ideer_tal(inst, index_id, dag, nu, tvinga=tvinga)
            andrat += a
            andrade_id = andrade_id or nya
        except Exception as e:  # noqa: BLE001
            notis('warning', f'Idéernas facit gick inte att räkna ({type(e).__name__}: {e}).')
    if andrade_id and not PROV:
        skriv_installningar(inst)
        andrat.append('id för nya innehav')
    utdata('andrat', 'true' if andrat else 'false')
    if andrat:
        utdata('meddelande', 'Börsdata ' + nu.date().isoformat() + ': ' + ', '.join(andrat))
    avsluta(0)


if __name__ == '__main__':
    main()
