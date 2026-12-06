#!/usr/bin/env python3
"""Öppna källor till repot – körs i GitHub (arbetsflödet Källor), aldrig i chatten.

Hämtar det som inte kräver något konto och skriver det som filer under bevakning/data/, som agenterna och
morgonbriefen läser först:

  insyn-fi.yaml         Finansinspektionens insynsregister: transaktioner de senaste INSYN_DAGAR dagarna för
                        innehaven med svensk notering (bolag, person, befattning, karaktär, volym, pris, länk).
  blankning-fi.yaml     FI:s blankningsregister: summan av blankningen per innehav och de enskilda
                        positionerna över 0,5 % (innehavare, procent, datum).
  edgar.yaml            SEC EDGAR för innehaven med amerikansk notering: insynshandel (Form 4) de senaste
                        INSYN_DAGAR dagarna och de senaste ägaranmälningarna (SC 13D/G, 13F-HR saknas per bolag).
  rantor.yaml           Riksbanken: styrräntan och statsobligationsräntorna 2, 5 och 10 år, dag för dag.
  pressmeddelanden.yaml Bolagens pressmeddelanden ur RSS-flödena i bevakning/kallor/rss.yaml, de senaste
                        PRESS_DAGAR dagarna (dag, rubrik, länk) – Kvällsbevakningen läser dem först.
  indikatorer.yaml      Ledande indikatorer för agenten Tesvakten ur FRED, Eurostat, SEC XBRL, INE, Our World in Data och
                        ClinicalTrials.gov, enligt
                        bevakning/kallor/indikatorer.yaml (de senaste INDIKATOR_PUNKTER perioderna per serie).

Miljö: DELAR (insyn, blankning, edgar, rantor, press, konsensus, indikatorer; tomt = alla), PROVKORNING (true = spara inget),
SOND (adresser avdelade med semikolon: hämta och visa svaret – för att hitta rätt adresser; inget sparas),
EDGAR_KONTAKT (User-Agent till SEC: namn och e-post). Sammanfattningen skrivs som notisen "Källor".
"""
from __future__ import annotations

import datetime as dt
import html
import http.client as http_client
import io
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from html.parser import HTMLParser
from pathlib import Path

import yaml

ROT = Path(__file__).resolve().parent.parent
DATA = ROT / 'bevakning' / 'data'
RSS_FIL = ROT / 'bevakning' / 'kallor' / 'rss.yaml'
INSYN_DAGAR = 60
PRESS_DAGAR = 14
RANTA_DAGAR = 120
KONTAKT = os.environ.get('EDGAR_KONTAKT') or 'Noterat (kontakt saknas – satt variabeln EDGAR_KONTAKT i GitHub)'
PROV = os.environ.get('PROVKORNING', '').lower() in ('1', 'true', 'yes')
DELAR = {d.strip() for d in os.environ.get('DELAR', '').split(',') if d.strip()} or {'insyn', 'blankning', 'edgar', 'rantor', 'press', 'konsensus', 'indikatorer'}
KONSENSUS_DAGAR = 120

_sammanfattning: list[str] = []


def logg(rad=''):
    print(rad, flush=True)
    _sammanfattning.append(rad)


def avsluta(kod=0):
    text = '\n'.join(_sammanfattning)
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
            titel = 'Källor' + (f' {n}/{len(bitar)}' if len(bitar) > 1 else '')
            kodad = b.replace('%', '%25').replace('\r', '%0D').replace('\n', '%0A')
            print(f'::notice title={titel}::{kodad}', flush=True)
    sys.exit(kod)


def utdata(nyckel, varde):
    p = os.environ.get('GITHUB_OUTPUT')
    if p:
        with open(p, 'a', encoding='utf-8') as f:
            f.write(f'{nyckel}={varde}\n')


# ---------------------------------------------------------------- nätet

class HamtFel(Exception):
    pass


_senast: dict[str, float] = {}


def hamta(url, *, headers=None, timeout=60, paus=0.0):
    """GET med artighet: minst `paus` sekunder mellan anrop till samma värd, nya försök vid 429 och 5xx."""
    vard = urllib.parse.urlsplit(url).netloc
    if paus:
        vantat = paus - (time.monotonic() - _senast.get(vard, 0))
        if vantat > 0:
            time.sleep(vantat)
    h = {'User-Agent': KONTAKT, 'Accept': '*/*', 'Accept-Language': 'sv-SE,sv;q=0.9,en;q=0.8'}
    h.update(headers or {})
    for forsok in range(4):
        req = urllib.request.Request(url, headers=h)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                _senast[vard] = time.monotonic()
                return r.read(), r.headers.get('Content-Type', ''), r.geturl()
        except urllib.error.HTTPError as e:
            _senast[vard] = time.monotonic()
            if e.code in (429, 503) and forsok < 3:
                time.sleep(5 * (forsok + 1))
                continue
            if e.code >= 500 and forsok < 3:
                time.sleep(3 * (forsok + 1))
                continue
            raise HamtFel(f'HTTP {e.code}') from None
        except (urllib.error.URLError, TimeoutError, OSError, http_client.HTTPException) as e:
            if forsok < 3:
                time.sleep(3 * (forsok + 1))
                continue
            raise HamtFel(f'nätverksfel ({getattr(e, "reason", e)})') from None
    raise HamtFel('för många försök')


def text_av(b: bytes, ct: str = '') -> str:
    m = re.search(r'charset=([\w-]+)', ct or '')
    for enc in ([m.group(1)] if m else []) + ['utf-8', 'utf-16', 'cp1252']:
        try:
            return b.decode(enc)
        except (UnicodeDecodeError, LookupError):
            continue
    return b.decode('utf-8', 'replace')


# ---------------------------------------------------------------- sonden

class LankParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.lankar: list[tuple[str, str]] = []
        self._i = None

    def handle_starttag(self, tag, attrs):
        if tag == 'a':
            self._i = (dict(attrs).get('href') or '', '')
        elif tag in ('form',):
            self.lankar.append((f"FORM {dict(attrs).get('method', 'get')} {dict(attrs).get('action', '')}", ''))

    def handle_data(self, data):
        if self._i is not None:
            self.lankar.append((self._i[0], (self._i[1] + ' ' + data.strip()).strip()))
            self._i = None

    def handle_endtag(self, tag):
        if tag == 'a' and self._i is not None:
            self.lankar.append(self._i)
            self._i = None


def sond(adresser: list[str]):
    """Hämtar varje adress och visar status, typ, början av texten och länkarna – för att hitta rätt adresser."""
    filt = re.compile(os.environ.get('SOND_FILTER') or '.', re.I)
    for url in adresser:
        logg(f'## {url}')
        try:
            b, ct, slut = hamta(url, timeout=60)
        except HamtFel as e:
            logg(f'  fel: {e}')
            continue
        logg(f'  {ct} · {len(b)} byte' + (f' · omdirigerad till {slut}' if slut != url else ''))
        t = text_av(b, ct)
        if os.environ.get('SOND_RAW'):
            i = t.find(os.environ['SOND_RAW'])
            logg('  rå: ' + t[max(0, i - 200):i + int(os.environ.get('SOND_LEN') or 1500)].replace('\n', ' ⏎ '))
            continue
        if 'html' in ct:
            p = LankParser()
            p.feed(t)
            sedda = set()
            n = 0
            for href, txt in p.lankar:
                if not filt.search(href + ' ' + txt) or href in sedda:
                    continue
                sedda.add(href)
                logg(f'  - {href}  [{txt[:60]}]')
                n += 1
                if n >= 80:
                    logg('  …')
                    break
            ren = re.sub(r'<script.*?</script>|<style.*?</style>', ' ', t, flags=re.S | re.I)
            ren = re.sub(r'<[^>]+>', ' ', ren)
            ren = re.sub(r'\s+', ' ', html.unescape(ren)).strip()
            logg('  text: ' + ren[:1200])
        else:
            logg('  ' + t[:int(os.environ.get('SOND_LEN') or 1500)].replace('\n', ' ⏎ '))
            if 'xml' in ct:
                dagar = re.findall(r'<pubDate>([^<]+)</pubDate>', t)
                logg(f"  poster: {t.count('<item>')} · första {dagar[0] if dagar else '–'} · sista {dagar[-1] if dagar else '–'}")
            if 'xml' in ct and os.environ.get('SOND_FILTER'):
                traffar = [l for l in re.findall(r'<link>([^<]+)</link>', t) if filt.search(l)]
                logg(f'  länkar som matchar: {len(traffar)}')
                for l in traffar[:40]:
                    logg('  - ' + l)


# ---------------------------------------------------------------- innehaven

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


def innehaven():
    """Innehaven som inte är sålda – och de sålda som bevakas på sidan Sålda – ur portföljfilerna:
    id → {namn, ticker, bors, alias, sok}."""
    ut = {}
    bevakade = bevakade_salda()
    for fil in sorted((ROT / 'portfolj').glob('*.yaml')):
        d = yaml.safe_load(fil.read_text(encoding='utf-8')) or {}
        for i in d.get('innehav') or []:
            if not i.get('id') or (i.get('salt') and (i['id'], fil.stem) not in bevakade):
                continue
            namn = str(i.get('bolag') or i['id'])
            # Sökordet: namnet utan aktieslag ("Securitas B" → "Securitas") och utan "Group"/"Holding".
            sok = re.sub(r'\s+(A|B|C)$', '', namn).strip()
            ut.setdefault(i['id'], {'namn': namn, 'ticker': str(i.get('ticker') or ''), 'bors': str(i.get('bors') or ''), 'alias': [str(a) for a in (i.get('alias') or [])], 'sok': sok})
    return ut


def idag():
    return dt.datetime.now(dt.timezone(dt.timedelta(hours=1))).date()


def skriv_yaml(fil: Path, huvud: str, data) -> bool:
    """Skriver filen med en kommentar överst. Returnerar om innehållet ändrats."""
    text = huvud.rstrip('\n') + '\n' + yaml.safe_dump(data, allow_unicode=True, sort_keys=False, default_flow_style=None, width=200)
    if PROV:
        logg(f'  (provkörning: {fil.relative_to(ROT)} sparas inte, {len(text)} tecken)')
        return False
    fil.parent.mkdir(parents=True, exist_ok=True)
    gammal = fil.read_text(encoding='utf-8') if fil.exists() else ''
    # Datumraden ändras varje dag; jämför utan den så att en oförändrad fil inte ger en commit.
    if re.sub(r'^datum: .*$', '', gammal, flags=re.M) == re.sub(r'^datum: .*$', '', text, flags=re.M):
        return False
    fil.write_text(text, encoding='utf-8')
    return True


def tal(s):
    s = str(s or '').strip().replace(' ', '').replace(' ', '').replace(',', '.')
    try:
        return float(s)
    except ValueError:
        return None


def rund(x, n=2):
    return None if x is None else round(x, n)


# ---------------------------------------------------------------- FI: insynsregistret

FI_SOK = 'https://marknadssok.fi.se/publiceringsklient/sv-SE/Search/Search'


def fi_insyn(bolag: dict, fran: dt.date):
    """Transaktioner ur insynsregistret per innehav med svensk notering, publicerade från och med `fran`.
    Returnerar (per bolag, LEI per bolag, luckor)."""
    ut, lei, luckor = {}, {}, []
    for id_, b in bolag.items():
        if 'Stockholm' not in b['bors']:
            continue
        try:
            data, ct, _ = hamta(f"{FI_SOK}?SearchFunctionType=Insyn&Utgivare={urllib.parse.quote(b['sok'])}&button=export", paus=1.0)
        except HamtFel as e:
            luckor.append(f"{b['namn']}: insynsregistret {e}")
            continue
        text = text_av(data, ct)
        rader = list(csv_rader(text))
        if not rader:
            continue
        huvud = [h.strip() for h in rader[0]]
        ix = {h: n for n, h in enumerate(huvud)}
        behov = ['Publiceringsdatum', 'Emittent', 'LEI-kod', 'Anmälningsskyldig', 'Person i ledande ställning', 'Befattning', 'Karaktär', 'Instrumenttyp', 'Instrumentnamn', 'Transaktionsdatum', 'Volym', 'Pris', 'Valuta', 'Status']
        if any(k not in ix for k in behov):
            luckor.append(f"{b['namn']}: insynsregistrets kolumner har ändrats ({', '.join(huvud[:6])} …)")
            continue
        sok = b['sok'].lower()
        lista = []
        for r in rader[1:]:
            if len(r) < len(huvud):
                continue
            g = lambda k: r[ix[k]].strip()
            if sok not in g('Emittent').lower():
                continue
            lei.setdefault(id_, g('LEI-kod'))
            pub = g('Publiceringsdatum')[:10]
            try:
                if dt.date.fromisoformat(pub) < fran:
                    continue
            except ValueError:
                continue
            volym, pris = tal(g('Volym')), tal(g('Pris'))
            rad = {
                'publicerad': pub,
                'datum': g('Transaktionsdatum')[:10],
                'namn': g('Person i ledande ställning'),
                'befattning': g('Befattning'),
                'karaktar': g('Karaktär'),
                'instrument': g('Instrumenttyp') + ('' if g('Instrumenttyp') == 'Aktie' else f" ({g('Instrumentnamn')})"),
                'volym': volym,
                'pris': pris,
                'valuta': g('Valuta'),
                'belopp': rund(volym * pris, 0) if volym is not None and pris is not None else None,
                'status': g('Status'),
            }
            if g('Anmälningsskyldig') and g('Anmälningsskyldig') != rad['namn']:
                rad['genom'] = g('Anmälningsskyldig')
            if (r[ix['Är kopplad till aktieprogram']].strip() if 'Är kopplad till aktieprogram' in ix else '') == 'Ja':
                rad['program'] = True
            lista.append(rad)
        if lista:
            ut[id_] = {'lank': f"{FI_SOK}?SearchFunctionType=Insyn&Utgivare={urllib.parse.quote(b['sok'])}&button=search", 'transaktioner': lista}
    return ut, lei, luckor


def csv_rader(text: str):
    import csv

    text = text.lstrip('﻿')
    yield from csv.reader(io.StringIO(text), delimiter=';')


# ---------------------------------------------------------------- FI: blankningsregistret

# Registersidans knappar hämtar filerna med RunReport('<adress>', '<knapp>', …) – i november 2026 under
# /BlankningsRegister/; ändras adresserna läser jobbet de nya ur sidan (fi_adresser). Sedan 28 oktober svarar FI 404
# på filerna och på emittentsidorna när jobbet hämtar dem från GitHub, fast registersidan svarar och samma adresser
# ger filen från andra nät – FI släpper inte fram GitHubs servrar. Jobbet försöker varje gång och skriver luckan;
# blankningen kommer då bara ur Börsdatas ägarflöde (agarflode.yaml).
FI_SIDA = 'https://www.fi.se/sv/vara-register/blankningsregistret/'
FI_AGG = 'https://www.fi.se/BlankningsRegister/GetBlankningsregisterAggregat'
FI_AKT = 'https://www.fi.se/BlankningsRegister/GetAktuellFile'
FI_AJAX = {'X-Requested-With': 'XMLHttpRequest', 'Referer': FI_SIDA}  # som knapparna ($.ajax) skickar


def fi_fil(url: str) -> bytes:
    return hamta(url, headers=FI_AJAX, paus=1.0)[0]


def fi_adresser() -> tuple[str, str]:
    """Aggregatets och de aktuella positionernas adresser ur registersidans skript (RunReport per knapp)."""
    t = text_av(*hamta(FI_SIDA, paus=1.0)[:2])
    hitta = lambda knapp: re.search(r"RunReport\('([^']+)',\s*'" + knapp + "'", t, re.I)
    agg, akt = hitta('Aggregatlist'), hitta('aktlist')
    if not (agg and akt):
        raise HamtFel('registersidan visar inte längre var filerna hämtas (RunReport)')
    return urllib.parse.urljoin(FI_SIDA, agg.group(1)), urllib.parse.urljoin(FI_SIDA, akt.group(1))


def ods_rader(data: bytes):
    """Raderna i ett ODS-kalkylblad (första tabellen), som listor av strängar."""
    import xml.etree.ElementTree as ET
    import zipfile

    NS = {
        'table': 'urn:oasis:names:tc:opendocument:xmlns:table:1.0',
        'text': 'urn:oasis:names:tc:opendocument:xmlns:text:1.0',
        'office': 'urn:oasis:names:tc:opendocument:xmlns:office:1.0',
    }
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        rot = ET.fromstring(z.read('content.xml'))
    tabell = rot.find('.//table:table', NS)
    if tabell is None:
        return []
    ut = []
    for rad in tabell.findall('table:table-row', NS):
        celler = []
        for c in rad.findall('table:table-cell', NS):
            n = int(c.get(f"{{{NS['table']}}}number-columns-repeated") or 1)
            v = c.get(f"{{{NS['office']}}}value")
            if v is None:
                v = ' '.join(''.join(p.itertext()) for p in c.findall('text:p', NS)).strip()
            celler.extend([v] * min(n, 50))
        while celler and celler[-1] == '':
            celler.pop()
        if celler:
            ut.append(celler)
    return ut


def fi_blankning(bolag: dict, lei: dict):
    """Summan av blankningen per innehav (aggregatet) och positionerna över 0,5 % (aktuella positioner)."""
    ut, luckor = {}, []
    try:
        try:
            agg_b, akt_b = fi_fil(FI_AGG), fi_fil(FI_AKT)
        except HamtFel:
            a_url, k_url = fi_adresser()
            if (a_url, k_url) == (FI_AGG, FI_AKT):
                raise
            agg_b, akt_b = fi_fil(a_url), fi_fil(k_url)
            luckor.append(f'blankningsregistret: filerna har flyttat – hämtade från {a_url} och {k_url}; uppdatera FI_AGG och FI_AKT')
        agg = ods_rader(agg_b)
        akt = ods_rader(akt_b)
    except (HamtFel, KeyError, ValueError, zipfile.BadZipFile) as e:
        if 'HTTP 404' in str(e):
            return {}, ['blankningsregistret: FI svarar 404 på filerna när de hämtas från GitHub (sedan 28 oktober) – '
                        'blankningen finns bara i Börsdatas ägarflöde, utan aktörernas namn']
        return {}, [f'blankningsregistret: {e}']

    def hitta_kolumner(rader, *monster):
        for n, r in enumerate(rader[:10]):
            low = [str(c).lower() for c in r]
            if all(any(re.search(m, c) for c in low) for m in monster):
                return n, low
        return None, None

    # Aggregatet: Emittentens namn · LEI · Positionsdatum · Summa %.
    h, low = hitta_kolumner(agg, r'emittent', r'lei', r'summa|procent|%')
    if h is None:
        return {}, ['blankningsregistret: aggregatets kolumner känns inte igen (' + ' | '.join(agg[0][:5]) + ')']
    k_namn = next(i for i, c in enumerate(low) if 'emittent' in c and 'lei' not in c)
    k_lei = next(i for i, c in enumerate(low) if 'lei' in c)
    k_dag = next((i for i, c in enumerate(low) if 'datum' in c), None)
    k_sum = next(i for i, c in enumerate(low) if 'summa' in c or 'procent' in c or '%' in c)
    for id_, b in bolag.items():
        if 'Stockholm' not in b['bors']:
            continue
        sok = b['sok'].lower()
        for r in agg[h + 1:]:
            if len(r) <= k_sum:
                continue
            namn_ok = sok in str(r[k_namn]).lower()
            lei_ok = lei.get(id_) and str(r[k_lei]).strip() == lei.get(id_)
            if lei_ok or (namn_ok and not lei.get(id_)):
                ut[id_] = {'emittent': str(r[k_namn]).strip(), 'lei': str(r[k_lei]).strip(), 'andel': tal(r[k_sum]), 'positionsdatum': str(r[k_dag])[:10] if k_dag is not None else None, 'positioner': []}
                break
    # Aktuella positioner över 0,5 %: Innehavare · Emittent · ISIN · Position · Datum.
    h2, low2 = hitta_kolumner(akt, r'innehavare|positionsinnehavare', r'emittent', r'position|procent|%')
    if h2 is None:
        luckor.append('blankningsregistret: de aktuella positionernas kolumner känns inte igen (' + ' | '.join(akt[0][:5]) + ')')
        return ut, luckor
    k_inn = next(i for i, c in enumerate(low2) if 'innehavare' in c)
    k_emi = next(i for i, c in enumerate(low2) if 'emittent' in c and 'lei' not in c)
    k_pos = next(i for i, c in enumerate(low2) if ('position' in c and 'datum' not in c and 'innehavare' not in c) or 'procent' in c or '%' in c)
    k_dat = next((i for i, c in enumerate(low2) if 'datum' in c), None)
    k_lei2 = next((i for i, c in enumerate(low2) if 'lei' in c), None)
    for id_, b in bolag.items():
        if 'Stockholm' not in b['bors']:
            continue
        sok = b['sok'].lower()
        for r in akt[h2 + 1:]:
            if len(r) <= k_pos:
                continue
            lei_ok = k_lei2 is not None and lei.get(id_) and str(r[k_lei2]).strip() == lei.get(id_)
            if not (lei_ok or sok in str(r[k_emi]).lower()):
                continue
            ut.setdefault(id_, {'emittent': str(r[k_emi]).strip(), 'lei': lei.get(id_), 'andel': None, 'positionsdatum': None, 'positioner': []})
            ut[id_]['positioner'].append({'innehavare': str(r[k_inn]).strip(), 'andel': tal(r[k_pos]), 'datum': str(r[k_dat])[:10] if k_dat is not None else None})
    return ut, luckor


# ---------------------------------------------------------------- SEC EDGAR

SEC_TICKERS = 'https://www.sec.gov/files/company_tickers.json'
SEC_SUBM = 'https://data.sec.gov/submissions/CIK{cik:010d}.json'
SEC_ARKIV = 'https://www.sec.gov/Archives/edgar/data/{cik}/{acc}/{dok}'
FORM4_KOD = {'P': 'köp', 'S': 'sälj', 'A': 'tilldelning', 'M': 'option utnyttjad', 'F': 'skatt vid intjäning', 'G': 'gåva', 'D': 'avyttring till bolaget', 'C': 'konvertering', 'J': 'annat'}


def edgar(bolag: dict, fran: dt.date):
    """Insynshandel (Form 4) och ägaranmälningar (SC 13D/G) för innehaven med amerikansk notering."""
    import xml.etree.ElementTree as ET

    ut, luckor = {}, []
    usa = {id_: b for id_, b in bolag.items() if re.search(r'NYSE|Nasdaq \(USA\)', b['bors'])}
    if not usa:
        return ut, luckor
    try:
        tick = json.loads(text_av(*hamta(SEC_TICKERS, paus=0.2)[:2]))
    except (HamtFel, ValueError) as e:
        return {}, [f'EDGAR: tickerlistan {e}']
    cik_for = {str(v['ticker']).upper(): int(v['cik_str']) for v in tick.values()}
    for id_, b in usa.items():
        t = b['ticker'].upper().replace('.', '-').replace(' ', '-')
        cik = cik_for.get(t)
        if not cik:
            luckor.append(f"{b['namn']}: ingen CIK för {b['ticker']} i EDGAR")
            continue
        try:
            sub = json.loads(text_av(*hamta(SEC_SUBM.format(cik=cik), paus=0.15)[:2]))
        except (HamtFel, ValueError) as e:
            luckor.append(f"{b['namn']}: EDGAR {e}")
            continue
        rec = sub.get('filings', {}).get('recent', {})
        former, dagar, accs, doks = rec.get('form', []), rec.get('filingDate', []), rec.get('accessionNumber', []), rec.get('primaryDocument', [])
        post = {'cik': cik, 'namn_sec': sub.get('name'), 'lank': f'https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK={cik:010d}&type=4&owner=include&count=40', 'insyn': [], 'agare': []}
        n4 = 0
        for form, dag, acc, dok in zip(former, dagar, accs, doks):
            if dag < fran.isoformat():
                continue
            if form in ('SC 13D', 'SC 13D/A', 'SC 13G', 'SC 13G/A', 'SCHEDULE 13D', 'SCHEDULE 13D/A', 'SCHEDULE 13G', 'SCHEDULE 13G/A'):
                post['agare'].append({'datum': dag, 'form': form, 'lank': SEC_ARKIV.format(cik=cik, acc=acc.replace('-', ''), dok=dok)})
                continue
            if form != '4' or n4 >= 40:
                continue
            n4 += 1
            xml_dok = re.sub(r'^xsl[^/]*/', '', dok)
            try:
                xml = hamta(SEC_ARKIV.format(cik=cik, acc=acc.replace('-', ''), dok=xml_dok), paus=0.15)[0]
                rot = ET.fromstring(xml)
            except (HamtFel, ET.ParseError):
                continue
            agare = rot.findtext('.//reportingOwner/reportingOwnerId/rptOwnerName') or ''
            rel = rot.find('.//reportingOwner/reportingOwnerRelationship')
            roll = []
            if rel is not None:
                if (rel.findtext('isDirector') or '').strip() in ('1', 'true'):
                    roll.append('styrelse')
                titel = (rel.findtext('officerTitle') or '').strip()
                if (rel.findtext('isOfficer') or '').strip() in ('1', 'true'):
                    roll.append(titel or 'ledning')
                if (rel.findtext('isTenPercentOwner') or '').strip() in ('1', 'true'):
                    roll.append('ägare >10 %')
            for tr in rot.findall('.//nonDerivativeTable/nonDerivativeTransaction'):
                kod = (tr.findtext('transactionCoding/transactionCode') or '').strip()
                aktier = tal(tr.findtext('transactionAmounts/transactionShares/value'))
                pris = tal(tr.findtext('transactionAmounts/transactionPricePerShare/value'))
                ad = (tr.findtext('transactionAmounts/transactionAcquiredDisposedCode/value') or '').strip()
                post['insyn'].append({
                    'datum': (tr.findtext('transactionDate/value') or '')[:10],
                    'publicerad': dag,
                    'namn': agare.title() if agare.isupper() else agare,
                    'roll': ', '.join(roll) or None,
                    'typ': FORM4_KOD.get(kod, kod),
                    'kod': kod,
                    'riktning': 'köp' if ad == 'A' else 'sälj' if ad == 'D' else None,
                    'aktier': aktier,
                    'kurs': pris,
                    'belopp': rund(aktier * pris, 0) if aktier is not None and pris is not None else None,
                    'valuta': 'USD',
                    'kvar': tal(tr.findtext('postTransactionAmounts/sharesOwnedFollowingTransaction/value')),
                    'lank': SEC_ARKIV.format(cik=cik, acc=acc.replace('-', ''), dok=dok),
                })
        post['insyn'].sort(key=lambda x: (x['datum'], x['publicerad']), reverse=True)
        if post['insyn'] or post['agare']:
            ut[id_] = post
    return ut, luckor


# ---------------------------------------------------------------- Riksbanken

RB = 'https://api.riksbank.se/swea/v1/Observations/{serie}/{fran}/{till}'
RB_SERIER = {'styrranta': 'SECBREPOEFF', 'obligation_2ar': 'SEGVB2YC', 'obligation_5ar': 'SEGVB5YC', 'obligation_10ar': 'SEGVB10YC'}


def riksbanken(fran: dt.date, till: dt.date):
    ut, luckor = {}, []
    for namn, serie in RB_SERIER.items():
        try:
            data = json.loads(text_av(*hamta(RB.format(serie=serie, fran=fran.isoformat(), till=till.isoformat()), headers={'Accept': 'application/json'}, paus=0.5)[:2]))
        except (HamtFel, ValueError) as e:
            luckor.append(f'Riksbanken {serie}: {e}')
            continue
        obs = [{'datum': o['date'], 'varde': o['value']} for o in data if isinstance(o, dict) and 'date' in o]
        if obs:
            ut[namn] = {'serie': serie, 'senast': obs[-1], 'observationer': obs}
    return ut, luckor


# ---------------------------------------------------------------- pressmeddelanden (RSS)

MFN_ALLA = 'https://mfn.se/all/s.rss'


def rss_poster(xml_text: str):
    import xml.etree.ElementTree as ET
    from email.utils import parsedate_to_datetime

    try:
        rot = ET.fromstring(xml_text.encode('utf-8') if isinstance(xml_text, str) else xml_text)
    except ET.ParseError:
        return []
    ut = []
    for it in rot.iter('item'):
        d = it.findtext('pubDate') or ''
        try:
            dag = parsedate_to_datetime(d).date().isoformat()
        except (TypeError, ValueError):
            dag = d[:10]
        ut.append({'datum': dag, 'rubrik': (it.findtext('title') or '').strip(), 'lank': (it.findtext('link') or '').strip()})
    # Atom
    for it in rot.iter('{http://www.w3.org/2005/Atom}entry'):
        dag = (it.findtext('{http://www.w3.org/2005/Atom}updated') or '')[:10]
        lank = it.find('{http://www.w3.org/2005/Atom}link')
        ut.append({'datum': dag, 'rubrik': (it.findtext('{http://www.w3.org/2005/Atom}title') or '').strip(), 'lank': (lank.get('href') if lank is not None else '') or ''})
    return [p for p in ut if p['rubrik'] and p['lank']]


def slug(s: str) -> str:
    s = s.lower()
    for a, b in {'å': 'a', 'ä': 'a', 'ö': 'o', 'é': 'e', 'ü': 'u', '&': 'and'}.items():
        s = s.replace(a, b)
    return re.sub(r'^-+|-+$', '', re.sub(r'[^a-z0-9]+', '-', s))


def press(bolag: dict, fran: dt.date):
    """Pressmeddelanden ur MFN:s samlade flöde (matchade på bolagets namn i länken eller rubriken) och ur
    flödena per bolag i bevakning/kallor/rss.yaml. Det gamla innehållet i filen behålls inom fönstret."""
    konf = yaml.safe_load(RSS_FIL.read_text(encoding='utf-8')) if RSS_FIL.exists() else {}
    per = (konf or {}).get('bolag') or {}
    gammal = yaml.safe_load((DATA / 'pressmeddelanden.yaml').read_text(encoding='utf-8')) if (DATA / 'pressmeddelanden.yaml').exists() else {}
    ut = {}
    for id_, lista in ((gammal or {}).get('bolag') or {}).items():
        ut[id_] = [p for p in lista if str(p.get('datum', ''))[:10] >= fran.isoformat()]
    luckor = []
    # Söknycklar per bolag: slug av namnet, aliasen och mfn-sluggar ur konfigurationen.
    nycklar = {}
    for id_, b in bolag.items():
        k = {slug(b['sok']), slug(b['namn'])} | {slug(a) for a in b['alias'] if len(a) > 3}
        k |= {slug(x) for x in ((per.get(id_) or {}).get('mfn') or [])}
        nycklar[id_] = {x for x in k if len(x) >= 4}
    try:
        alla = rss_poster(text_av(*hamta(MFN_ALLA, paus=1.0)[:2]))
    except HamtFel as e:
        alla = []
        luckor.append(f'MFN: {e}')
    for p in alla:
        if p['datum'] < fran.isoformat():
            continue
        lank_slug = p['lank'].lower()
        rubrik_slug = slug(p['rubrik'].split(':')[0]) if ':' in p['rubrik'] else ''
        for id_, k in nycklar.items():
            if any(f'/{x}/' in lank_slug or f'/{x}-' in lank_slug for x in k) or (rubrik_slug and rubrik_slug in k):
                lista = ut.setdefault(id_, [])
                if not any(q['lank'] == p['lank'] for q in lista):
                    lista.append({**p, 'kalla': 'MFN'})
    # MFN:s sida per bolag (https://mfn.se/all/a/<slug>) – sluggen gissas ur namnet och aliasen (en okänd slug
    # ger en tom sida); första sluggen som ger poster sparas inte, men loggas så att rss.yaml kan få den.
    MFN_SIDA = re.compile(r'<span class="compressed-date">(\d{4}-\d{2}-\d{2})</span>.*?<a class="title-link item-link" href="(/a/[^"]+)" title="([^"]*)"', re.S)
    for id_, b in bolag.items():
        if not re.search(r'Stockholm|Helsinki|Oslo|Copenhagen', b['bors']):
            continue
        kand = [slug(x) for x in ((per.get(id_) or {}).get('mfn') or [])] + sorted(nycklar[id_], key=len)
        for x in dict.fromkeys(kand):
            try:
                t = text_av(*hamta(f'https://mfn.se/all/a/{x}', paus=0.7)[:2])
            except HamtFel:
                continue
            poster = [{'datum': d, 'rubrik': html.unescape(r).strip(), 'lank': 'https://mfn.se' + l, 'kalla': 'MFN'} for d, l, r in MFN_SIDA.findall(t)]
            if not poster:
                continue
            lista = ut.setdefault(id_, [])
            for p in poster:
                if p['datum'] >= fran.isoformat() and not any(q['lank'] == p['lank'] for q in lista):
                    lista.append(p)
            break
    # Cisions sökflöde per bolag – bara poster som bolaget självt publicerat (bolagets slug i länken).
    for id_, b in bolag.items():
        if not re.search(r'Stockholm|Helsinki|Oslo|Copenhagen', b['bors']):
            continue
        try:
            poster = rss_poster(text_av(*hamta(f"https://news.cision.com/se/ListItems?format=rss&q={urllib.parse.quote(b['sok'])}", paus=1.0)[:2]))
        except HamtFel as e:
            luckor.append(f"{b['namn']}: Cision {e}")
            continue
        lista = ut.setdefault(id_, [])
        for p in poster:
            m = re.search(r'news\.cision\.com/\w+/([^/]+)/', p['lank'])
            seg = m.group(1) if m else ''
            if not seg or not any(seg == x or seg.startswith(x + '-') for x in nycklar[id_]):
                continue
            if p['datum'] >= fran.isoformat() and not any(q['lank'] == p['lank'] for q in lista):
                lista.append({**p, 'kalla': 'Cision'})
    # Egna flöden per bolag i rss.yaml (IR-sidor …).
    for id_, k in per.items():
        for url in (k or {}).get('rss') or []:
            try:
                poster = rss_poster(text_av(*hamta(url, paus=1.0)[:2]))
            except HamtFel as e:
                luckor.append(f'{bolag.get(id_, {}).get("namn", id_)}: {url} {e}')
                continue
            lista = ut.setdefault(id_, [])
            for p in poster:
                if p['datum'] >= fran.isoformat() and not any(q['lank'] == p['lank'] for q in lista):
                    lista.append({**p, 'kalla': urllib.parse.urlsplit(url).netloc})
    for id_ in list(ut):
        ut[id_].sort(key=lambda x: x['datum'], reverse=True)
        if not ut[id_]:
            del ut[id_]
    return ut, luckor



# ---------------------------------------------------------------- konsensus (Modular Finance på MFN)

MFN_KONSENSUS = 'https://mfn.se/all/a/modularfinance-estimates'


def pdf_text(data: bytes) -> str:
    try:
        from pypdf import PdfReader
    except ImportError:
        return ''
    try:
        r = PdfReader(io.BytesIO(data))
        return '\n'.join((sida.extract_text() or '') for sida in r.pages[:4])
    except Exception:  # noqa: BLE001 – trasig PDF: ingen text
        return ''


def tolka_konsensus(post: dict):
    """Siffrorna ur PDF-texten: antal bidragsgivare, kolumnrubriken (vilket kvartal) och raderna mått → värden."""
    rader = post.get('text') or []
    txt = '\n'.join(rader)
    m2 = re.search(r'Number of contributors:\s*(\d+)', txt)
    post['bidragsgivare'] = int(m2.group(1)) if m2 else None
    kol = re.search(r'^KPI.*?\s((?:Q\d|H\d|FY|\d{4})[^\n]*)$', txt, re.M)
    post['kolumner'] = kol.group(1).strip() if kol else None
    est = []
    for r in rader:
        m3 = re.match(r'^([A-Za-zÅÄÖåäö][^\d]*?)\*?\s+(-?[\d,]+(?:\.\d+)?(?:\s+-?[\d,]+(?:\.\d+)?)*)$', r)
        if m3 and not r.startswith(('Number of', 'Press Release', 'Modular Finance', 'Estimates compiled')):
            try:
                est.append({'matt': m3.group(1).strip(' *'), 'varden': [float(v.replace(',', '')) for v in m3.group(2).split()]})
            except ValueError:
                continue
    post['estimat'] = est[:20]


def konsensus(bolag: dict, fran: dt.date):
    """Modular Finances konsensusestimat inför rapporterna – publicerade som pressmeddelanden på MFN med en PDF.
    Sparar rubrik, länk, datum och texten ur PDF:n (raderna) per innehav, FRAMÅTBLICKANDE: estimat före rapporten.
    Gamla poster inom fönstret behålls."""
    gammal = yaml.safe_load((DATA / 'konsensus.yaml').read_text(encoding='utf-8')) if (DATA / 'konsensus.yaml').exists() else {}
    ut = {id_: [p for p in lista if str(p.get('datum', ''))[:10] >= fran.isoformat()] for id_, lista in ((gammal or {}).get('bolag') or {}).items()}
    for lista in ut.values():
        for p in lista:
            if 'estimat' not in p and p.get('text'):
                tolka_konsensus(p)
    luckor = []
    sida = re.compile(r'<span class="compressed-date">(\d{4}-\d{2}-\d{2})</span>.*?<a class="title-link item-link" href="(/a/[^"]+)" title="([^"]*)"', re.S)
    try:
        t = text_av(*hamta(MFN_KONSENSUS, paus=0.7)[:2])
    except HamtFel as e:
        return {k: v for k, v in ut.items() if v}, [f'MFN konsensus: {e}']
    nycklar = {id_: {slug(b['sok']), slug(b['namn'])} | {slug(a) for a in b['alias'] if len(a) > 3} for id_, b in bolag.items()}
    for d, lank, rubrik in sida.findall(t):
        if d < fran.isoformat():
            continue
        rubrik = html.unescape(rubrik).strip()
        namn = slug(rubrik.split('–')[0].split(' - ')[0])
        traff = [id_ for id_, k in nycklar.items() if namn in k]
        if not traff:
            continue
        id_ = traff[0]
        full = 'https://mfn.se' + lank
        lista = ut.setdefault(id_, [])
        if any(q['lank'] == full for q in lista):
            continue
        post = {'datum': d, 'rubrik': rubrik, 'lank': full, 'kalla': 'Modular Finance IR Consensus (MFN)', 'bas': 'estimat före rapporten – framåtblickande', 'pdf': None, 'text': None}
        try:
            h = text_av(*hamta(full, paus=0.7)[:2])
            m = re.search(r'https://storage\.mfn\.se/[^"\']+\.pdf', h)
            if m:
                post['pdf'] = m.group(0)
                txt = pdf_text(hamta(m.group(0), paus=0.7)[0])
                rader = [r.strip() for r in txt.split('\n') if r.strip()]
                post['text'] = rader[:80]
                tolka_konsensus(post)
        except HamtFel as e:
            luckor.append(f"{bolag[id_]['namn']}: konsensus-PDF {e}")
        lista.append(post)
    for id_ in list(ut):
        ut[id_].sort(key=lambda x: x['datum'], reverse=True)
        if not ut[id_]:
            del ut[id_]
    return ut, luckor

# ---------------------------------------------------------------- ledande indikatorer (FRED, Eurostat, SEC XBRL)

INDIKATOR_FIL = ROT / 'bevakning' / 'kallor' / 'indikatorer.yaml'
INDIKATOR_PUNKTER = 36          # så många observationer per serie sparas (månader eller kvartal)
FRED = 'https://fred.stlouisfed.org/graph/fredgraph.csv?id={serie}'
EUROSTAT = 'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/{dataset}?{fraga}'
SEC_KONCEPT = 'https://data.sec.gov/api/xbrl/companyconcept/CIK{cik:010d}/us-gaap/{koncept}.json'
INE = 'https://servicios.ine.es/wstempus/js/ES/DATOS_SERIE/{serie}?nult={antal}'
OWID = 'https://ourworldindata.org/grapher/{graf}.csv?v=1&csvType=full&useColumnShortNames=true'
CTGOV = 'https://clinicaltrials.gov/api/v2/studies?{fraga}'
BLS = 'https://api.bls.gov/publicAPI/v1/timeseries/data/{serie}'
JOBTECH = 'https://jobsearch.api.jobtechdev.se/search?employer={orgnr}&limit=0'


def fred_tolka(text: str):
    """fredgraph.csv: rubrikrad (observation_date,<serie>) och en rad per period; '.' = saknas.
    Dagliga serier (t.ex. kreditspreadar) blir månadsserier med månadens sista notering, så att alla serier
    jämförs per månad."""
    per_manad = {}
    for rad in text.strip().splitlines()[1:]:
        delar = rad.split(',')
        if len(delar) < 2:
            continue
        v = tal(delar[1])
        if v is not None and re.match(r'\d{4}-\d{2}', delar[0].strip()):
            per_manad[delar[0].strip()[:7]] = v
    return [{'period': m, 'varde': v} for m, v in sorted(per_manad.items())]


def eurostat_tolka(data: dict, geo: str):
    """JSON-stat 2.0 från Eurostat: värdena för ett land, i tidsordning. Övriga dimensioner är filtrerade till ett värde."""
    dims, storlek = data['id'], data['size']
    index = {d: data['dimension'][d]['category']['index'] for d in dims}
    if geo not in index.get('geo', {}):
        return []
    tider = sorted(index['time'].items(), key=lambda kv: kv[1])
    obs = []
    for tid, tpos in tider:
        pos = {d: 0 for d in dims}
        pos['geo'], pos['time'] = index['geo'][geo], tpos
        platt = 0
        for d, n in zip(dims, storlek):
            platt = platt * n + pos[d]
        v = data.get('value', {}).get(str(platt))
        if v is not None:
            obs.append({'period': tid, 'varde': v})
    return obs


def sec_kvartal(fakta: list[dict]):
    """Kvartal ur XBRL-fakta för en kassaflödespost. Kassaflödet redovisas ackumulerat över räkenskapsåret (3, 6, 9 och
    12 månader), så ett kvartal är skillnaden mellan två perioder med samma startdag: 6 mån − 3 mån, 9 − 6, 12 − 9.
    Kvartalet döps efter kalenderkvartalet som det slutar i (Microsofts juli–september = ÅÅÅÅ-Q3, Oracles juni–augusti
    = ÅÅÅÅ-Q3). Den senast inlämnade siffran för en period gäller (omräkningar)."""
    per = {}
    for f in fakta:
        if not (f.get('start') and f.get('end')) or f.get('val') is None:
            continue
        nyckel = (f['start'], f['end'])
        if nyckel not in per or (f.get('filed') or '') >= per[nyckel][1]:
            per[nyckel] = (f['val'], f.get('filed') or '')
    dag = dt.date.fromisoformat
    langd = {k: (dag(k[1]) - dag(k[0])).days for k in per}
    kv = {}
    for (start, slut), (v, _) in per.items():
        d = langd[(start, slut)]
        if 80 <= d <= 100:
            kv[slut] = v
            continue
        if d < 170 or d > 380:
            continue
        # Föregående ackumulerade period: samma start, slutar cirka tre månader tidigare.
        for (s2, e2), (v2, _) in per.items():
            if s2 == start and 75 <= (dag(slut) - dag(e2)).days <= 100:
                kv.setdefault(slut, v - v2)
                break
    ut = {}
    for slut, v in sorted(kv.items()):
        d = dag(slut)
        q = (d.month - 1) // 3 + 1
        if d.day <= 7 and d.month in (1, 4, 7, 10):   # räkenskapsår som slutar första veckan i ett kvartal
            q, ar = (q - 1, d.year) if q > 1 else (4, d.year - 1)
        else:
            ar = d.year
        ut[f'{ar}-Q{q}'] = round(v / 1e6)
    return [{'period': k, 'varde': v} for k, v in sorted(ut.items())]


def ine_tolka(data: dict):
    """INE:s Tempus-API: Data med Anyo och FK_Periodo (1–12 = månad)."""
    obs = []
    for d in data.get('Data') or []:
        if d.get('Valor') is None or not 1 <= int(d.get('FK_Periodo') or 0) <= 12:
            continue
        obs.append({'period': f"{int(d['Anyo'])}-{int(d['FK_Periodo']):02d}", 'varde': d['Valor']})
    return sorted(obs, key=lambda o: o['period'])


def owid_tolka(text: str, kolumn: str, enhet: str):
    """Our World in Datas grafer som CSV (entity, code, month/day, <kolumn>) – ett land."""
    rader = text.strip().splitlines()
    huvud = rader[0].split(',')
    k_tid = next(i for i, c in enumerate(huvud) if c in ('month', 'day', 'year'))
    k_v = huvud.index(kolumn)
    obs = []
    for r in rader[1:]:
        delar = r.split(',')
        if len(delar) > k_v and delar[0] == enhet:
            v = tal(delar[k_v])
            if v is not None:
                obs.append({'period': delar[k_tid][:7], 'varde': v})
    return obs


def bls_tolka(data: dict):
    """BLS API v1 (utan nyckel): Results.series[0].data med year och period M01–M12."""
    serier = ((data.get('Results') or {}).get('series') or [])
    obs = []
    for d in (serier[0].get('data') if serier else []) or []:
        m = re.fullmatch(r'M(0[1-9]|1[0-2])', d.get('period') or '')
        v = tal(d.get('value'))
        if m and v is not None:
            obs.append({'period': f"{d['year']}-{m.group(1)}", 'varde': v})
    return sorted(obs, key=lambda o: o['period'])


def tidigare_serie(sid: str) -> dict:
    """Seriens bolagsdel i den sparade filen – för källor som bara visar läget i dag (platsannonserna)."""
    fil = DATA / 'indikatorer.yaml'
    try:
        gammal = (yaml.safe_load(fil.read_text(encoding='utf-8')) or {}).get('serier', {}).get(sid) or {}
    except (OSError, yaml.YAMLError):
        return {}
    return gammal.get('bolag') or {}


def manader_bakat(n: int):
    """De n senaste hela månaderna, äldst först, som (ÅÅÅÅ-MM, första dag, sista dag)."""
    d = idag().replace(day=1)
    ut = []
    for _ in range(n):
        slut = d - dt.timedelta(days=1)
        d = slut.replace(day=1)
        ut.append((d.strftime('%Y-%m'), d.isoformat(), slut.isoformat()))
    return list(reversed(ut))


def forandringar(obs: list[dict], per_ar: int = 0):
    """Senaste värdet, förändringen mot föregående period och mot samma period ett år tidigare. Perioderna slås upp
    på namn (ÅÅÅÅ-MM eller ÅÅÅÅ-Qn), så att en lucka i serien aldrig ger en jämförelse mot fel period."""
    if not obs:
        return {}
    varden = {o['period']: o['varde'] for o in obs}
    p = obs[-1]['period']

    def flytta(period, steg):
        m = re.fullmatch(r'(\d{4})-Q([1-4])', period)
        if m:
            n = int(m.group(1)) * 4 + int(m.group(2)) - 1 + steg
            return f'{n // 4}-Q{n % 4 + 1}'
        m = re.fullmatch(r'(\d{4})-(\d{2})', period)
        if m:
            n = int(m.group(1)) * 12 + int(m.group(2)) - 1 + steg
            return f'{n // 12}-{n % 12 + 1:02d}'
        return None

    kvartal = '-Q' in p
    ut = {'senast': obs[-1]}
    fore = flytta(p, -1)
    if fore in varden:
        ut['mot_foregaende'] = rund(varden[p] - varden[fore], 3)
    aret = flytta(p, -4 if kvartal else -12)
    if aret in varden:
        ut['mot_aret_innan'] = rund(varden[p] - varden[aret], 3)
        if varden[aret]:
            ut['procent_mot_aret_innan'] = rund((varden[p] / varden[aret] - 1) * 100, 1)
    return ut


def indikatorer():
    """Hämtar serierna i bevakning/kallor/indikatorer.yaml. En serie som inte går att hämta blir en lucka."""
    ut, luckor = {}, []
    try:
        defs = (yaml.safe_load(INDIKATOR_FIL.read_text(encoding='utf-8')) or {}).get('serier') or []
    except (OSError, yaml.YAMLError) as e:
        return {}, [f'indikatorer: {INDIKATOR_FIL.name} går inte att läsa ({e})']
    for s in defs:
        sid, kalla = s.get('id'), s.get('kalla')
        bas = {k: s[k] for k in ('namn', 'kluster', 'bolag_id', 'tespunkt', 'kalla', 'enhet') if k in s}
        try:
            if kalla == 'fred':
                obs = fred_tolka(text_av(*hamta(FRED.format(serie=s['serie']), paus=1.0)[:2]))[-INDIKATOR_PUNKTER:]
                if not obs:
                    raise ValueError('inga observationer')
                ut[sid] = {**bas, 'serie': s['serie'], **forandringar(obs, 12), 'observationer': obs}
            elif kalla == 'eurostat':
                fraga = urllib.parse.urlencode({'format': 'JSON', 'lang': 'EN', **s.get('filter', {}), 'sinceTimePeriod': f'{idag().year - 4}-01'})
                fraga += ''.join('&geo=' + urllib.parse.quote(g) for g in s.get('geo', []))
                data = json.loads(text_av(*hamta(EUROSTAT.format(dataset=s['dataset'], fraga=fraga), headers={'Accept': 'application/json'}, paus=1.0)[:2]))
                lander = {}
                for g in s.get('geo', []):
                    obs = eurostat_tolka(data, g)[-INDIKATOR_PUNKTER:]
                    if obs:
                        lander[g] = {**forandringar(obs, 12), 'observationer': obs}
                    else:
                        luckor.append(f'indikatorer {sid}: inga värden för {g}')
                if not lander:
                    raise ValueError('inga värden')
                ut[sid] = {**bas, 'dataset': s['dataset'], 'lander': lander}
            elif kalla == 'sec_capex':
                per_bolag, summa = {}, {}
                for namn, b in (s.get('bolag') or {}).items():
                    obs = []
                    for koncept in b.get('koncept', []):
                        try:
                            data = json.loads(text_av(*hamta(SEC_KONCEPT.format(cik=int(b['cik']), koncept=koncept), headers={'Accept': 'application/json'}, paus=0.3)[:2]))
                        except HamtFel:
                            continue
                        obs = sec_kvartal(data.get('units', {}).get('USD', []))
                        if obs:
                            break
                    if not obs:
                        luckor.append(f'indikatorer {sid}: inga kvartal för {namn}')
                        continue
                    obs = obs[-INDIKATOR_PUNKTER:]
                    per_bolag[namn] = {**forandringar(obs, 4), 'observationer': obs}
                    for o in obs:
                        summa.setdefault(o['period'], {})[namn] = o['varde']
                # Summan bara för kvartal där alla bolag har rapporterat – annars jämförs äpplen med päron.
                alla = set(per_bolag)
                tot = [{'period': p, 'varde': sum(v.values())} for p, v in sorted(summa.items()) if set(v) == alla]
                if not per_bolag:
                    raise ValueError('inga bolag')
                ut[sid] = {**bas, 'summa': {**forandringar(tot, 4), 'observationer': tot}, 'bolag': per_bolag}
            elif kalla == 'ine':
                data = json.loads(text_av(*hamta(INE.format(serie=s['serie'], antal=INDIKATOR_PUNKTER), headers={'Accept': 'application/json'}, paus=1.0)[:2]))
                obs = ine_tolka(data)[-INDIKATOR_PUNKTER:]
                if not obs:
                    raise ValueError('inga observationer')
                ut[sid] = {**bas, 'serie': s['serie'], **forandringar(obs, 12), 'observationer': obs}
            elif kalla == 'owid':
                obs = owid_tolka(text_av(*hamta(OWID.format(graf=s['graf']), paus=1.0)[:2]), s['kolumn'], s.get('enhet_land', 'United States'))[-INDIKATOR_PUNKTER:]
                if not obs:
                    raise ValueError('inga observationer')
                ut[sid] = {**bas, 'graf': s['graf'], **forandringar(obs, 12), 'observationer': obs}
            elif kalla == 'ctgov':
                # Antal studier per hel månad som uppfyller villkoret – ett anrop per månad.
                obs = []
                for period, fran, till in manader_bakat(int(s.get('manader', 24))):
                    term = f"AREA[{s.get('datumfalt', 'StudyFirstPostDate')}]RANGE[{fran},{till}]" + (f" AND {s['villkor']}" if s.get('villkor') else '')
                    data = json.loads(text_av(*hamta(CTGOV.format(fraga=urllib.parse.urlencode({'query.term': term, 'countTotal': 'true', 'pageSize': 1, 'fields': 'NCTId'})), headers={'Accept': 'application/json'}, paus=0.5)[:2]))
                    if data.get('totalCount') is not None:
                        obs.append({'period': period, 'varde': data['totalCount']})
                if not obs:
                    raise ValueError('inga observationer')
                ut[sid] = {**bas, 'villkor': s.get('villkor'), **forandringar(obs, 12), 'observationer': obs}
            elif kalla == 'bls':
                data = json.loads(text_av(*hamta(BLS.format(serie=s['serie']), headers={'Accept': 'application/json'}, paus=1.0)[:2]))
                if data.get('status') != 'REQUEST_SUCCEEDED':
                    raise ValueError('BLS: ' + '; '.join(data.get('message') or ['okänt svar']))
                obs = bls_tolka(data)[-INDIKATOR_PUNKTER:]
                if not obs:
                    raise ValueError('inga observationer')
                ut[sid] = {**bas, 'serie': s['serie'], **forandringar(obs, 12), 'observationer': obs}
            elif kalla == 'jobtech':
                # Platsbanken visar bara annonser som ligger ute nu: summan per bolag sparas som månadens värde (den senaste
                # körningen i månaden gäller), och historiken byggs upp i filen månad för månad.
                period = idag().strftime('%Y-%m')
                tidigare = tidigare_serie(sid)
                per_bolag, nu_ = {}, {}
                for namn, orgnr in (s.get('arbetsgivare') or {}).items():
                    antal = 0
                    for nr in (orgnr if isinstance(orgnr, list) else [orgnr]):
                        data = json.loads(text_av(*hamta(JOBTECH.format(orgnr=str(nr).replace('-', '')), headers={'Accept': 'application/json'}, paus=0.5)[:2]))
                        antal += int(((data.get('total') or {}).get('value')) or 0)
                    nu_[namn] = antal
                for namn, antal in nu_.items():
                    hist = [o for o in (tidigare.get(namn) or {}).get('observationer') or [] if o['period'] != period]
                    obs = (hist + [{'period': period, 'varde': antal}])[-INDIKATOR_PUNKTER:]
                    per_bolag[namn] = {**forandringar(obs, 12), 'observationer': obs}
                ut[sid] = {**bas, 'fran': s.get('fran'), 'bolag': per_bolag}
            else:
                luckor.append(f'indikatorer {sid}: okänd källa {kalla!r}')
        except (HamtFel, ValueError, KeyError, TypeError) as e:
            luckor.append(f'indikatorer {sid}: {e}')
    return ut, luckor


# ---------------------------------------------------------------- huvud

def main():
    s = os.environ.get('SOND', '').strip()
    if s:
        sond([x.strip() for x in s.split(';') if x.strip()])
        avsluta(0)
    bolag = innehaven()
    nu = idag()
    andrat, luckor = [], []
    logg(f"Källor {nu}: {len(bolag)} innehav" + (' (provkörning – inget sparas)' if PROV else ''))

    lei = {}
    if 'insyn' in DELAR:
        insyn, lei, l = fi_insyn(bolag, nu - dt.timedelta(days=INSYN_DAGAR))
        luckor += l
        n = sum(len(x['transaktioner']) for x in insyn.values())
        logg(f"- Insynsregistret (FI): {n} transaktioner i {len(insyn)} bolag de senaste {INSYN_DAGAR} dagarna: " + ', '.join(f"{bolag[i]['namn']} {len(x['transaktioner'])}" for i, x in insyn.items()))
        if skriv_yaml(DATA / 'insyn-fi.yaml', f"# Insynsregistret (Finansinspektionen) för innehaven med svensk notering: transaktioner publicerade de senaste {INSYN_DAGAR}\n# dagarna. Skrivs om av källjobbet (scripts/kallor.py) – ändra inte för hand. belopp = volym × pris; genom = bolaget eller\n# den närstående som anmält; program = kopplad till aktieprogram. Länken går till registrets sökning för bolaget.", {'datum': nu.isoformat(), 'bolag': insyn}):
            andrat.append('insynsregistret')
    if 'blankning' in DELAR:
        bl, l = fi_blankning(bolag, lei)
        luckor += l
        logg(f"- Blankningsregistret (FI): {len(bl)} bolag med blankning över 0,1 %: " + ', '.join(f"{bolag[i]['namn']} {x['andel']} %" for i, x in bl.items()))
        if skriv_yaml(DATA / 'blankning-fi.yaml', "# Blankningsregistret (Finansinspektionen): summan av blankningen i procent av aktiekapitalet för innehaven med svensk\n# notering (positioner över 0,1 %) och de enskilda positionerna över 0,5 %. Skrivs om av källjobbet – ändra inte för hand.", {'datum': nu.isoformat(), 'bolag': bl}):
            andrat.append('blankningsregistret')
    if 'edgar' in DELAR:
        ed, l = edgar(bolag, nu - dt.timedelta(days=INSYN_DAGAR))
        luckor += l
        logg(f"- EDGAR (SEC): " + ', '.join(f"{bolag[i]['namn']} {len(x['insyn'])} Form 4 / {len(x['agare'])} 13D/G" for i, x in ed.items()))
        if skriv_yaml(DATA / 'edgar.yaml', f"# SEC EDGAR för innehaven med amerikansk notering: insynshandel (Form 4) de senaste {INSYN_DAGAR} dagarna – typ P köp,\n# S sälj, A tilldelning, M option utnyttjad, F skatt vid intjäning – och ägaranmälningar (SC 13D/G). Skrivs om av\n# källjobbet – ändra inte för hand. kvar = aktier efter transaktionen.", {'datum': nu.isoformat(), 'bolag': ed}):
            andrat.append('EDGAR')
    if 'rantor' in DELAR:
        rb, l = riksbanken(nu - dt.timedelta(days=RANTA_DAGAR), nu)
        luckor += l
        logg('- Riksbanken: ' + ', '.join(f"{k} {v['senast']['varde']} % ({v['senast']['datum']})" for k, v in rb.items()))
        if skriv_yaml(DATA / 'rantor.yaml', f"# Riksbanken (SWEA): styrräntan och statsobligationsräntorna 2, 5 och 10 år (nollkupong), dag för dag de senaste\n# {RANTA_DAGAR} dagarna. Skrivs om av källjobbet – ändra inte för hand.", {'datum': nu.isoformat(), 'serier': rb}):
            andrat.append('räntorna')
    if 'press' in DELAR:
        pm, l = press(bolag, nu - dt.timedelta(days=PRESS_DAGAR))
        luckor += l
        logg(f"- Pressmeddelanden: {sum(len(x) for x in pm.values())} i {len(pm)} bolag de senaste {PRESS_DAGAR} dagarna: " + ', '.join(f"{bolag.get(i, {}).get('namn', i)} {len(x)}" for i, x in pm.items()))
        if skriv_yaml(DATA / 'pressmeddelanden.yaml', f"# Bolagens pressmeddelanden de senaste {PRESS_DAGAR} dagarna, ur MFN:s flöde och flödena i bevakning/kallor/rss.yaml.\n# Skrivs om av källjobbet – ändra inte för hand. Kvällsbevakningen läser den först.", {'datum': nu.isoformat(), 'bolag': pm}):
            andrat.append('pressmeddelandena')
    if 'konsensus' in DELAR:
        ko, l = konsensus(bolag, nu - dt.timedelta(days=KONSENSUS_DAGAR))
        luckor += l
        logg(f"- Konsensus (Modular Finance): {sum(len(x) for x in ko.values())} i {len(ko)} bolag de senaste {KONSENSUS_DAGAR} dagarna: " + ', '.join(f"{bolag.get(i, {}).get('namn', i)} {len(x)}" for i, x in ko.items()))
        if skriv_yaml(DATA / 'konsensus.yaml', f"# Modular Finances konsensusestimat inför innehavens rapporter, ur MFN (pressmeddelande + PDF) de senaste {KONSENSUS_DAGAR} dagarna.\n# FRAMÅTBLICKANDE: analytikernas estimat före rapporten – inte utfall. Texten är PDF:ns rader som de är; läs dem med\n# skepsis (få analytiker på små bolag). Skrivs om av källjobbet – ändra inte för hand.", {'datum': nu.isoformat(), 'bolag': ko}):
            andrat.append('konsensus')
    if 'indikatorer' in DELAR:
        ind, l = indikatorer()
        luckor += l
        logg(f"- Ledande indikatorer: {len(ind)} serier: " + ', '.join(ind))
        if skriv_yaml(DATA / 'indikatorer.yaml', f"# Ledande indikatorer för agenten Tesvakten, ur FRED, Eurostat och SEC XBRL enligt bevakning/kallor/indikatorer.yaml – de\n# senaste {INDIKATOR_PUNKTER} perioderna per serie. Skrivs om av källjobbet – ändra inte för hand. Trösklarna står i bevakning/data/tesvakt.yaml.\n# mot_foregaende = förändring mot föregående period, mot_aret_innan = mot samma period ett år tidigare (procentenheter eller enheter).", {'datum': nu.isoformat(), 'serier': ind}):
            andrat.append('indikatorerna')
    if luckor:
        logg('Luckor: ' + '; '.join(luckor))
    utdata('meddelande', f"Källor {nu}: {', '.join(andrat)}" if andrat else '')
    logg('Ändrat: ' + (', '.join(andrat) or 'inget'))
    avsluta(0)


if __name__ == '__main__':
    try:
        main()
    except SystemExit:
        raise
    except Exception:
        import traceback

        logg('FEL: ' + traceback.format_exc()[-2500:])
        avsluta(1)
