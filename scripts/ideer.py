"""Idégenereringen (ideer/_om-ideer.md): det mekaniska urvalet ur screenfilen och graferna.

Från repots rot:

    python3 scripts/ideer.py urval <Screen_Idegenerering.xlsx> <ut.json> [dag]
    python3 scripts/ideer.py register        (bolagen facit följer – kursjobbets del ideer)
    python3 scripts/ideer.py dagens [dag] [ut.json]   (dagens idé till morgonbriefen)
    python3 scripts/ideer.py lista [dag]              (listan: de öppna idéerna i prioritetsordning och hur många som saknas till 20)
    python3 scripts/ideer.py listbilder <xlsx> [dag]  (listans översiktsbilder, public/bilder/ideer/lista/)
    python3 scripts/ideer.py tal <xlsx> <ticker …>    (börsvärde och nyckeltal mot sektorn till idéns huvud)
    python3 scripts/ideer.py oversikt <xlsx> <körningens fil>   (översiktsbilderna: tillväxt, ROIC och kursfall mot värdering, sektorerna)

läser bladen Översikt och Data (de sparade värdena), kör grindarna och de fyra vägarna in och skriver långlistan,
tratten och alla bolag efter grindarna till <ut.json>. Det skriver också ögonblicksbilden ideer/data/ÅÅÅÅ-MM-DD.json
(poängen per bolag – härledda tal, inte Bloombergs rådata), som nästa körning jämför med för vägen Förändring.
Graferna: import sys; sys.path.insert(0, 'scripts'); import ideer – tratten(), kartan(), vardering(), bolagsgraf().
Läsningen, rangordningen och texten är Claudes och står i ideer/_om-ideer.md.
"""
from __future__ import annotations

import datetime
import glob
import json
import os
import re
import statistics
import sys

sys.path.insert(0, os.path.dirname(__file__))

POANG = ['Samlat', 'Kvalitet', 'Värdering', 'Tillväxt', 'Trend', 'Förbättring']
# Den samlade poängen: kvalitet och pris väger lika, tillväxten hälften så mycket, och trenden
# ingår inte – den är information. Vikterna ändras inte på utfall förrän facit har minst ett halvårs data.
VIKTER = {'Kvalitet': 0.4, 'Värdering': 0.4, 'Tillväxt': 0.2}
FALL = -0.25  # kursen minst så här långt under 52 veckors högsta räknas som ett kursfall
UTAN_NYCKELTAL = ('Financials', 'Real Estate')  # ROIC och EV-multiplarna säger inget om dem


def tal(v):
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) else None


def norm(s) -> str:
    s = re.sub(r'[^a-z0-9 ]', ' ', str(s).lower())
    s = re.sub(r'\b(inc|corp|corporation|plc|ag|sa|se|nv|ab|asa|oyj|ltd|co|group|holdings|holding|hldgs|the|class|cl|a|b|c|company|international|intl|spa|kgaa)\b', ' ', s)
    return ' '.join(s.split())


def plats(rader, nyckel, ut, minst=8):
    """Bolagets plats i sektorn 0–100 för ett nyckeltal (hela listan när sektorn har färre än minst bolag) – samma
    räkning som i screenfilen."""
    alla = [r[nyckel] for r in rader if tal(r.get(nyckel)) is not None]
    per = {}
    for r in rader:
        if tal(r.get(nyckel)) is not None:
            per.setdefault(r['Sektor'], []).append(r[nyckel])
    for r in rader:
        x = tal(r.get(nyckel))
        if x is None:
            r[ut] = None
            continue
        v = per[r['Sektor']] if len(per[r['Sektor']]) >= minst else alla
        r[ut] = (sum(1 for y in v if y < x) + 0.5 * (sum(1 for y in v if y == x) - 1)) / max(1, len(v) - 1) * 100


def poangsatt(rader):
    """Tillväxten, den samlade poängen och den operativa försämringen – räknade här, så att de gäller också en screenfil
    från före 24 november 2026. Tillväxt: medel av platsen i sektorn för försäljningstillväxt fem år och för
    återinvestering × ROIC. Samlat: VIKTER. Försämring: vinstprognoserna sänks och ROIC eller marginalen faller –
    kursen ingår inte."""
    for r in rader:
        a, b = tal(r.get('Återinvestering / kassaflöde')), tal(r.get('ROIC snitt 5 år'))
        r['_gvar'] = min(a, 1.5) * b if a is not None and b is not None else None
    plats(rader, 'Försäljning per år, 5 år', '_p_g5')
    plats(rader, '_gvar', '_p_gvar')
    for r in rader:
        d = [v for v in (r['_p_g5'], r['_p_gvar']) if v is not None]
        r['Tillväxt'] = sum(d) / len(d) if d and r['Sektor'] not in UTAN_NYCKELTAL else None
        if all(tal(r.get(k)) is not None for k in VIKTER):
            r['Samlat'] = sum(r[k] * w for k, w in VIKTER.items())
        else:
            r['Samlat'] = None
        rev, dr, dm = tal(r.get('EPS-revidering 3 mån')), tal(r.get('ROIC förändring 3 år')), tal(r.get('Rörelsemarginal förändring 3 år'))
        r['forsamring'] = bool(rev is not None and rev < 0 and ((dr is not None and dr < 0) or (dm is not None and dm < 0)))
        for k in ('_gvar', '_p_g5', '_p_gvar'):
            r.pop(k, None)


def las(xlsx: str):
    """Översiktens rader (ett uppslag per bolag) och Datas rådata per ticker, ur filens sparade värden."""
    import openpyxl

    wb = openpyxl.load_workbook(xlsx, data_only=True)
    ov = wb['Översikt']
    rubrik = [c.value for c in ov[7]]
    rader = []
    for r in range(8, ov.max_row + 1):
        if ov.cell(r, 2).value:
            rader.append({rubrik[i]: ov.cell(r, i + 1).value for i in range(len(rubrik)) if rubrik[i]})
    da = wb['Data']
    nyckel = {da.cell(4, c).value: c for c in range(4, da.max_column + 1) if da.cell(4, c).value}
    data = {}
    for r in range(6, da.max_row + 1):
        t = da.cell(r, 2).value
        if t:
            data[t] = {k: (str(da.cell(r, c).value)[:10] if hasattr(da.cell(r, c).value, 'isoformat') else da.cell(r, c).value) for k, c in nyckel.items()}
    return rader, data


SPARR_DAGAR = 92   # tre månader: så länge kommer ett bolag jag sagt nej till eller lagt på analyslistan inte tillbaka
SPARR_KURS = 15    # … om inte kursen fallit minst så här många procent sedan domen
SPARR_POANG = 15   # … eller den samlade poängen minst så här många enheter


def kanda():
    """(innehaven, analyslistan): namnen på bolagen jag äger eller har ägt – de föreslås aldrig – och bolagen på analyslistan ur
    dagbokens pipeline-inlägg: namn → {dag, steg} för mitt senaste inlägg med ett steg (inte en flytt, inte raderat)."""
    import yaml

    innehav, lista = set(), {}
    for f in glob.glob('portfolj/*.yaml'):
        for i in (yaml.safe_load(open(f, encoding='utf-8')) or {}).get('innehav') or []:
            innehav.add(norm(i.get('bolag') or ''))  # också de sålda: de har sin egen bevakning (/salda/)
    for f in sorted(glob.glob('dagbok/**/*.md', recursive=True)):
        m = re.match(r'---\n(.*?)\n---', open(f, encoding='utf-8').read(), re.S)
        if not m:
            continue
        try:
            h = yaml.safe_load(m.group(1))
        except Exception:  # noqa: BLE001 – ett trasigt huvud är kontrollens sak
            continue
        if isinstance(h, dict) and h.get('typ') == 'pipeline' and not h.get('flytt'):
            b = h.get('bolag')
            for x in b if isinstance(b, list) else [b]:
                n = norm(str(x).replace('-', ' '))
                if not n:
                    continue
                if h.get('steg') == 'raderad':
                    lista.pop(n, None)
                elif h.get('steg'):
                    lista[n] = {'dag': str(h.get('datum'))[:10], 'steg': h['steg']}
    innehav.discard('')
    return innehav, lista


USA = ('US', 'UW', 'UN', 'UQ', 'UA', 'UR', 'UV', 'UP', 'UF')
YAHOO = {'LN': '.L', 'SW': '.SW', 'SE': '.SW', 'SS': '.ST', 'NO': '.OL', 'DC': '.CO', 'FH': '.HE', 'GR': '.DE', 'GY': '.DE',
         'FP': '.PA', 'NA': '.AS', 'IM': '.MI', 'SM': '.MC', 'SQ': '.MC', 'BB': '.BR', 'PW': '.WA', 'AV': '.VI', 'ID': '.IR',
         'GA': '.AT', 'PL': '.LS', 'CN': '.TO', 'CT': '.TO', 'JP': '.T', 'JT': '.T', 'HK': '.HK', 'AU': '.AX', 'AT': '.AX',
         'SP': '.SI', 'KS': '.KS', 'TT': '.TW', 'IN': '.NS', 'IS': '.NS'}


def bevakade() -> set[str]:
    """Bolagen på bevakningslistan (dagbokens inlägg och startlistan). De sållas inte bort – ett bolag jag väntar på
    läge i är en bra idé när läget kommer – men märks bevakad i urvalet, så att texten säger det."""
    import yaml

    ut, borta = set(), set()
    for f in sorted(glob.glob('dagbok/**/*.md', recursive=True)):
        m = re.match(r'---\n(.*?)\n---', open(f, encoding='utf-8').read(), re.S)
        try:
            h = yaml.safe_load(m.group(1)) if m else None
        except Exception:  # noqa: BLE001
            continue
        if isinstance(h, dict) and h.get('typ') == 'bevakningslista':
            for x in [h.get('namn')] + list(h.get('bolag') or []):
                if x:
                    (borta if h.get('borttagen') else ut).add(norm(str(x).replace('-', ' ')))
                    (ut if h.get('borttagen') else borta).discard(norm(str(x).replace('-', ' ')))
    try:
        d = yaml.safe_load(open('bevakningslista/lista.yaml', encoding='utf-8')) or {}
        for b in (d.get('bolag') if isinstance(d, dict) else d) or []:
            if isinstance(b, dict):
                for x in (b.get('namn'), b.get('id')):
                    if x and norm(str(x).replace('-', ' ')) not in borta:
                        ut.add(norm(str(x).replace('-', ' ')))
    except (OSError, yaml.YAMLError):
        pass
    ut.discard('')
    return ut


def kod(ticker) -> str:
    """Bolagets nyckel ur Bloombergs ticker: 'ADBE UW Equity' och 'ADBE US' → 'ADBE US' (de amerikanska börsernas
    koder är samma bolag som landskoden US)."""
    d = str(ticker or '').upper().replace(' EQUITY', '').split()
    if len(d) < 2:
        return ' '.join(d)
    return f"{d[0]} {'US' if d[1] in USA else d[1]}"


def avknoppningar() -> dict:
    """Avknoppningarna ur bevakning/data/avknoppningar.yaml (agenten Avknoppningarna): bolagets nyckel → slag, id och
    fallets namn. Nyckeln är det avknoppade bolagets ticker för genomförda fall och moderbolagets för aviserade."""
    import yaml
    try:
        d = yaml.safe_load(open('bevakning/data/avknoppningar.yaml', encoding='utf-8')) or {}
    except (OSError, yaml.YAMLError):
        return {}
    ut = {}
    for f in d.get('fall') or []:
        b = f.get('ny') if f.get('slag') == 'genomford' else f.get('moder')
        if b and b.get('ticker'):
            ut[kod(b['ticker'])] = {'slag': f.get('slag'), 'id': f.get('id'), 'fall': f"{(f.get('moder') or {}).get('namn')} → {(f.get('ny') or {}).get('namn')}"}
    return ut


def yahoo(ticker):
    """Yahoo-formen av Bloombergs ticker (kursjobbet hämtar kurserna med den): ADBE US → ADBE, FOUR LN → FOUR.L,
    NOVOB DC → NOVO-B.CO. ideer/tickrar.yaml rättar dem som blir fel. None när börsen är okänd."""
    import yaml

    k = kod(ticker)
    try:
        egna = yaml.safe_load(open('ideer/tickrar.yaml', encoding='utf-8')) or {}
    except (OSError, yaml.YAMLError):
        egna = {}
    if k in egna:
        return egna[k]
    if ' ' not in k:
        return None
    t, land = k.split()
    t = t.replace('/', '-')
    if land == 'US':
        return t
    if land not in YAHOO:
        return None
    if land in ('SS', 'DC') and len(t) >= 5 and t[-1] in 'ABCDR' and '-' not in t:
        t = f'{t[:-1]}-{t[-1]}'  # de nordiska aktieslagen: NOVOB → NOVO-B
    if land == 'LN':
        t = t.rstrip('.')
    return t + YAHOO[land]


def domar():
    """Mina domar över tidigare idéer, ur dagboken: nejen (typ ide – det senaste per ticker gäller, ett ångrat nej
    räknas inte) med skälet och mina ord, och bolagen jag lade på analyslistan med idékällan screen."""
    import yaml

    nej, lista = {}, []
    for f in sorted(glob.glob('dagbok/**/*.md', recursive=True)):
        m = re.match(r'---\n(.*?)\n---\n?(.*)', open(f, encoding='utf-8').read(), re.S)
        if not m:
            continue
        try:
            h = yaml.safe_load(m.group(1))
        except Exception:  # noqa: BLE001
            continue
        if not isinstance(h, dict):
            continue
        if h.get('typ') == 'ide' and h.get('ide_ticker'):
            k = kod(h['ide_ticker'])
            if h.get('ide_dom') == 'nej':
                nej[k] = {'ticker': k, 'namn': h.get('ide_namn') or k, 'korning': str(h.get('ide')), 'dag': str(h.get('datum'))[:10], 'skal': h.get('ide_skal'),
                          'ord': None if h.get('utan_ord') else m.group(2).strip()}
            else:
                nej.pop(k, None)
        if h.get('typ') == 'pipeline' and h.get('kalla_ide') == 'screen' and h.get('steg') == 'lista':
            b = h.get('bolag')
            lista.append({'bolag': (b[0] if isinstance(b, list) and b else b), 'dag': str(h.get('datum'))[:10], 'ord': m.group(2).strip()[:400]})
    return {'nej': list(nej.values()), 'analyslistan': lista}


def register(rot='.'):
    """Bolagen idégenereringens facit följer (kursjobbets del ideer → bevakning/data/ideer.yaml): varje bolag som stått
    på en långlista, från körningen där det först fick sitt högsta utfall – ide (föreslagen), bortvald (läst och
    bortvald) eller olast (på långlistan, inte läst). [{id, namn, ticker (Yahoo), datum, mer}]."""
    import yaml

    rot = str(rot)
    rang = {'olast': 0, 'bortvald': 1, 'ide': 2}
    ut = {}

    def satt(k, namn, dag, slag, mer):
        f = ut.get(k)
        if f and rang[f['mer']['slag']] >= rang[slag]:
            return
        vagar = mer.get('vagar') or (f['mer'].get('vagar') if f else None) or []
        ut[k] = {'id': re.sub(r'[^a-z0-9]+', '-', k.lower()).strip('-'), 'namn': namn, 'ticker': yahoo(k), 'datum': dag,
                 'mer': {'slag': slag, **{a: b for a, b in mer.items() if b not in (None, '', [])}, 'vagar': vagar, 'korning': mer.get('korning') or dag}}

    for f in sorted(glob.glob(os.path.join(rot, 'ideer/data/[0-9]*.json'))):
        dag = os.path.basename(f)[:10]
        for b in json.load(open(f, encoding='utf-8')).get('bolag', []):
            if b.get('vagar'):
                satt(kod(b['ticker']), b['bolag'].title() if b['bolag'].isupper() else b['bolag'], dag, 'olast', {'vagar': b['vagar'], 'sektor': b.get('sektor')})
    for f in sorted(glob.glob(os.path.join(rot, 'ideer/[0-9]*/[0-9]*.md'))):
        dag = os.path.basename(f)[:10]
        m = re.match(r'---\n(.*?)\n---', open(f, encoding='utf-8').read(), re.S)
        h = yaml.safe_load(m.group(1)) if m else {}
        for i in h.get('ideer') or []:
            satt(kod(i['ticker']), i['namn'], dag, 'ide', {'typ': i.get('typ'), 'prio': i.get('prio'), 'kort': i.get('kort'), 'korning': os.path.basename(f)[:-3]})
        for i in h.get('bortvalda') or []:
            if i.get('ticker'):
                satt(kod(i['ticker']), i['namn'], dag, 'bortvald', {})
    return sorted(ut.values(), key=lambda x: (x['datum'], x['id']))


LISTAN = 20  # så många öppna idéer ska listan alltid ha
NY_MARGINAL = 4  # så många poäng över listans lägsta ska ett nytt bolag ha för att ta en plats när listan är full
NYA_PER_DAG = 8  # högst så många nya idéer läses in per dag – hellre färre och ordentligt lästa
TUNN_LISTA = 15  # under så många idéer på listan fylls den på i ett svep
LASTA_PER_DAG = 12  # högst så många kandidater läses en vanlig morgon
OMPROVA_DAGAR = 30  # en idé som stått så länge utan att läsas om omprövas
KORTVIKT = {'kvalitet': 0.3, 'pris': 0.3, 'tillfalligt': 0.2, 'provbar': 0.1, 'drivare': 0.1}


def kortpoang(k):
    """Poängkortets viktade medel som 0–100 (samma som kortPoang i src/lib/ideer.ts), eller None utan kort."""
    return round(sum(w * (k.get(x) or 0) for x, w in KORTVIKT.items()) / 5 * 100) if isinstance(k, dict) else None


def oppna(dag: str | None = None):
    """Listan: de öppna idéerna i prioritetsordning – varje idé i körningarna de senaste tre månaderna (den senaste
    körningen där bolaget står gäller) som jag inte tagit ställning till. Bort faller idéer jag avfärdat, lagt på
    analyslistan eller bevakningslistan (knappen Bevaka), bolag jag äger och gränsfall på tioårsfrågan
    (bestandig: false). Ordningen: poängkortets poäng, sedan förslaget till prioritet, sedan den senaste körningen
    och rangen där. [{…idéns fält, korning, rang, poang, avsnitt, graf}]."""
    import yaml

    dag = dag or datetime.date.today().isoformat()
    idag = datetime.date.fromisoformat(dag)
    innehav, listan = kanda()
    nejen = {x['ticker'] for x in domar()['nej']}
    bevakar = set()
    for f in glob.glob('dagbok/**/*.md', recursive=True):
        m = re.match(r'---\n(.*?)\n---', open(f, encoding='utf-8').read(), re.S)
        try:
            h = yaml.safe_load(m.group(1)) if m else None
        except Exception:  # noqa: BLE001
            continue
        if isinstance(h, dict) and h.get('typ') == 'bevakningslista':
            for x in [h.get('namn')] + list(h.get('bolag') or []):
                if x:
                    (bevakar.discard if h.get('borttagen') else bevakar.add)(norm(str(x).replace('-', ' ')))
    sedda, ut = set(), []
    for f in sorted(glob.glob('ideer/[0-9]*/[0-9]*.md'), reverse=True):
        korning = os.path.basename(f)[:-3]
        if korning[:10] > dag or (idag - datetime.date.fromisoformat(korning[:10])).days > SPARR_DAGAR:
            continue
        m = re.match(r'---\n(.*?)\n---\n(.*)', open(f, encoding='utf-8').read(), re.S)
        h, kropp = yaml.safe_load(m.group(1)), m.group(2)
        avsnitt = re.split(r'^### ', kropp, flags=re.M)
        for n, i in enumerate(h.get('ideer') or [], 1):
            k, nn = kod(i['ticker']), norm(i['namn'])
            if k in sedda:
                continue
            sedda.add(k)
            traff = lambda namn: any(nn == x or (len(x) > 4 and (nn.startswith(x + ' ') or x.startswith(nn + ' '))) for x in namn)  # noqa: E731
            if i.get('bestandig') is False or k in nejen or traff(listan) or traff(innehav) or traff(bevakar):
                continue
            del_ = next((a for a in avsnitt if re.match(rf'{n}\. ', a)), '')
            slug = re.search(r'/bilder/ideer/[^)\s]+', del_)
            ut.append({**i, 'korning': korning, 'rang': n, 'poang': kortpoang(i.get('kort')), 'yahoo': yahoo(i['ticker']),
                       'graf': slug.group(0) if slug else None, 'avsnitt': '### ' + del_.strip() if del_ else None})
        for u in h.get('utgar') or []:  # idéer som fallit vid en omprövning: äldre körningars version gäller inte längre
            if isinstance(u, dict) and u.get('ticker'):
                sedda.add(kod(u['ticker']))
    ut.sort(key=lambda x: (-(x['poang'] or 0), x.get('prio') or 3, x['korning'], x['rang']))
    ut.sort(key=lambda x: -(x['poang'] or 0))
    return ut


ANTAL_PER_DAG = 2  # så många idéer pitchar morgonbriefen varje dag


def dagens(dag: str | None = None, ut: str | None = None, antal: int = ANTAL_PER_DAG):
    """Dagens idéer till morgonbriefen (prompter/morgonbrief.md, Dagens idéer): de högst rangordnade på listan (oppna)
    – två om dagen – som ingen brief pitchat de senaste tre månaderna. Svaret: {"ideer": [{ide, graf, avsnitt, sida},
    …], "kvar_efter_dessa": n} – tom lista med skal när inget återstår."""
    import yaml

    dag = dag or datetime.date.today().isoformat()
    idag = datetime.date.fromisoformat(dag)
    pitchade = {}
    for f in glob.glob('briefer/dag/**/*.md', recursive=True):
        m = re.match(r'---\n(.*?)\n---', open(f, encoding='utf-8').read(), re.S)
        try:
            h = yaml.safe_load(m.group(1)) if m else None
        except Exception:  # noqa: BLE001
            continue
        i = h.get('ide') if isinstance(h, dict) else None
        for x in i if isinstance(i, list) else [i]:  # en idé (v2.43–2.44) eller en lista (från v2.45)
            if isinstance(x, dict) and x.get('ticker') and os.path.basename(f)[:10] < dag:
                pitchade[kod(x['ticker'])] = max(pitchade.get(kod(x['ticker']), ''), os.path.basename(f)[:10])
    kvar = [x for x in oppna(dag) if not (pitchade.get(kod(x['ticker'])) and (idag - datetime.date.fromisoformat(pitchade[kod(x['ticker'])])).days < SPARR_DAGAR)]
    svar = {'ideer': [{'ide': {k: v for k, v in x.items() if k not in ('avsnitt', 'graf')}, 'graf': x['graf'], 'avsnitt': x['avsnitt'],
                       'sida': f"/ideer/bolag/{re.sub(r'[^a-z0-9]+', '-', kod(x['ticker']).lower()).strip('-')}/"} for x in kvar[:antal]]}
    if svar['ideer']:
        svar['kvar_efter_dessa'] = len(kvar) - len(svar['ideer'])
    else:
        svar['skal'] = 'alla idéer på listan har pitchats eller fått en dom'
    js = json.dumps(svar, ensure_ascii=False, indent=1)
    if ut:
        open(ut, 'w', encoding='utf-8').write(js)
        print(f"Dagens idéer: {', '.join(x['ide']['namn'] for x in svar['ideer']) or 'inga'} → {ut}")
    else:
        print(js)
    return svar


def tidigare(dag: str):
    """Den senaste ögonblicksbilden (poängen per bolag) och alla tidigare idéers tickrar."""
    filer = sorted(f for f in glob.glob('ideer/data/[0-9]*.json') if os.path.basename(f)[:10] < dag)
    bild = json.load(open(filer[-1], encoding='utf-8')) if filer else None
    ideer = set()
    for f in glob.glob('ideer/[0-9]*/[0-9]*.md'):
        if os.path.basename(f)[:-3] >= dag:  # dagens egen fil räknas inte; en påfyllning samma morgon gör det
            continue
        for m in re.finditer(r'^    ticker: (\S+)', open(f, encoding='utf-8').read(), re.M):
            ideer.add(m.group(1).upper())  # tickerns första del, t.ex. ADBE
    return bild, ideer


def urval(xlsx: str, ut: str, dag: str | None = None):
    rader, data = las(xlsx)
    dag = dag or datetime.date.today().isoformat()
    innehav, listan = kanda()
    dom = domar()
    nejen = {x['ticker']: x for x in dom['nej']}
    idag = datetime.date.fromisoformat(dag)
    bild, forr = tidigare(dag)
    tratt = [('Bolag i filen', len(rader))]
    for r in rader:
        r['n'] = norm(r['Bolag'])
    sedda, unika = {}, []
    for r in rader:  # HOLT ger börsens egen kod, Bloomberg-screenen landskoden: samma bolag två gånger
        if r['n'] in sedda:
            o = sedda[r['n']]
            o['Screens'] = ', '.join(sorted(set((str(o['Screens']) + ', ' + str(r['Screens'])).split(', '))))
            for k, v in r.items():
                if o.get(k) is None:
                    o[k] = v
        else:
            sedda[r['n']] = r
            unika.append(r)
    tratt.append(('Utan dubbletter', len(unika)))
    poangsatt(unika)
    avk = avknoppningar()   # vägen in Avknoppning: undantag från grindarna där historiken saknas
    for r in unika:
        r['avknoppning'] = avk.get(kod(r['Ticker']))
        r['nscr'] = 0 if r['Screens'] == 'Egen' else len([s for s in str(r['Screens']).split(', ') if s != 'Egen'])
    g = [r for r in unika if r['Sektor'] not in UTAN_NYCKELTAL]
    tratt.append(('Utan finans och fastigheter', len(g)))
    g = [r for r in g if 'Likviditet' not in (r['Flaggor'] or '')]
    tratt.append(('Utan likviditetsflagga', len(g)))

    def traff(r, namn):
        return next((k for k in namn if r['n'] == k or (len(k) > 4 and (r['n'].startswith(k + ' ') or k.startswith(r['n'] + ' ')))), None)

    kanda_bolag = [r['Bolag'] for r in g if traff(r, innehav)]
    g = [r for r in g if not traff(r, innehav)]
    tratt.append(('Utan innehav', len(g)))
    forra = {b['n']: b for b in (bild or {}).get('bolag', [])}

    def min_dom(r):
        """Min senaste dom över bolaget – ett nej till en idé eller ett steg på analyslistan – eller None."""
        d = []
        if kod(r['Ticker']) in nejen:
            n = nejen[kod(r['Ticker'])]
            d.append({'slag': 'nej', 'dag': n['dag'], 'skal': n.get('ord') or n.get('skal')})
        k = traff(r, listan)
        if k:
            d.append({'slag': 'avfärdad' if listan[k]['steg'] == 'avfardad' else 'analyslistan', 'dag': listan[k]['dag'], 'steg': listan[k]['steg']})
        return max(d, key=lambda x: x['dag']) if d else None

    def vasentligt(r, d):
        """Vad som rört sig sedan domen – kursen (ur filens avkastning på en och tre månader) eller den samlade poängen
        mot förra ögonblicksbilden – när det är nog för att bolaget får komma tillbaka inom spärren. Annars None."""
        dagar = (idag - datetime.date.fromisoformat(d['dag'])).days
        rad = data.get(r['Ticker']) or {}
        kurs = tal(rad.get('tr1m')) if dagar <= 45 else tal(rad.get('tr3m'))
        if kurs is not None and dagar >= 20 and kurs <= -SPARR_KURS:
            return f"kursen {kurs:+.0f} % på {'en månad' if dagar <= 45 else 'tre månader'}"
        f = forra.get(r['n'])
        if f and tal(f.get('Samlat')) is not None and tal(r['Samlat']) is not None and abs(r['Samlat'] - f['Samlat']) >= SPARR_POANG:
            return f"samlad poäng {f['Samlat']:.0f} → {r['Samlat']:.0f}"
        return None

    sparrade, kvar = [], []
    for r in g:
        d = min_dom(r)
        if d:
            dagar = (idag - datetime.date.fromisoformat(d['dag'])).days
            skal = vasentligt(r, d) if dagar < SPARR_DAGAR else f'{dagar} dagar sedan domen'
            if dagar < SPARR_DAGAR and not skal:
                sparrade.append({'bolag': r['Bolag'], 'ticker': r['Ticker'], **d, 'dagar': dagar, 'Samlat': r['Samlat'], 'tr1m': (data.get(r['Ticker']) or {}).get('tr1m')})
                continue
            r['min_dom'] = {**d, 'dagar': dagar, 'ater': skal}
        kvar.append(r)
    g = kvar
    tratt.append(('Utan mina domar de senaste tre månaderna', len(g)))
    # Beständighetsprovet – det mekaniska: bolaget ska ha tjänat pengar varje år i fem år, ha positivt fritt kassaflöde
    # och en balansräkning som tål två dåliga år. Frågan om affären finns om tio år avgör läsningen (_om-ideer.md).
    def bestandig(r):
        x = data.get(r['Ticker']) or {}
        brist = []
        roic = [tal(x.get(k)) for k in ('roic4', 'roic3', 'roic2', 'roic1', 'roic')]
        if any(v is not None and v <= 0 for v in roic) or (sum(v is not None for v in roic) < 3 and not r.get('avknoppning')):
            brist.append('förlustår eller för kort historik')
        if tal(x.get('l_fcf')) is not None and x['l_fcf'] <= 0:
            brist.append('negativt fritt kassaflöde')
        if tal(r.get('Nettoskuld / EBITDA')) is not None and r['Nettoskuld / EBITDA'] > 3:
            brist.append('nettoskuld över 3 gånger EBITDA')
        if tal(x.get('icov')) is not None and x['icov'] < 3:
            brist.append('räntetäckning under 3')
        if tal(x.get('z')) is not None and x['z'] < 1.8:
            brist.append('Altman Z under 1,8')
        return brist

    ej_bestandiga = [{'bolag': r['Bolag'], 'ticker': r['Ticker'], 'brist': bestandig(r)} for r in g if bestandig(r)]
    g = [r for r in g if not bestandig(r)]
    tratt.append(('Klarar beständighetsprovet', len(g)))
    g = [r for r in g if tal(r['Samlat']) is not None or r.get('avknoppning')]
    tratt.append(('Med fullständiga poäng', len(g)))

    vagar: dict[str, list[str]] = {r['Bolag']: [] for r in g}
    for r in g:
        if r['nscr'] >= 2:
            vagar[r['Bolag']].append('Sammanfall')
        if 'insider' in str(r['Screens']).lower():
            vagar[r['Bolag']].append('Insider: köp nyligen')
        if r.get('avknoppning'):
            vagar[r['Bolag']].append('Avknoppning: genomförd' if r['avknoppning']['slag'] == 'genomford' else 'Avknoppning: aviserad')

    def topp(villkor, nyckel, etikett, n=5):
        for r in sorted([r for r in g if villkor(r)], key=nyckel, reverse=True)[:n]:
            vagar[r['Bolag']].append(etikett)

    sk = lambda r: r['Skärm'] or ''  # noqa: E731
    topp(lambda r: 'Compounder' in sk(r), lambda r: tal(r['Samlat']) or 0, 'Topp compounder')
    topp(lambda r: 'Förbättrare' in sk(r), lambda r: tal(r['Förbättring']) or 0, 'Topp förbättrare')
    topp(lambda r: 'Kvalitet efter fall' in sk(r), lambda r: tal(r['Kvalitet']) or 0, 'Topp kvalitet efter fall')
    topp(lambda r: 'Djupvärde' in sk(r), lambda r: (tal(r['Värdering']) or 0) + (tal(r['Kvalitet']) or 0), 'Topp djupvärde')
    for r in g:
        q, v, t = tal(r['Kvalitet']), tal(r['Värdering']), tal(r['Trend'])
        if q is None or v is None or t is None or tal(r['Samlat']) is None:
            continue
        if q >= 80 and (r['Antal flaggor'] or 0) >= 1:
            vagar[r['Bolag']].append('Avvikare: hög kvalitet med flagga')
        if q >= 70 and v >= 70 and t <= 30:
            vagar[r['Bolag']].append('Avvikare: billig kvalitet, svag trend')
        fall = tal(r.get('Från 52-veckors högsta'))
        if q >= 60 and fall is not None and fall <= FALL and not r['forsamring']:  # det jag gärna köper: kursen ned, rörelsen inte
            vagar[r['Bolag']].append('Kursfall utan operativ försämring')
        an = tal(r['Antal analytiker'])
        if q >= 75 and an is not None and an <= 8:
            vagar[r['Bolag']].append('Avvikare: kvalitet med få analytiker')
        upp = tal(r.get('Default Warranted Upside - Downside (%)'))
        if upp is not None and upp >= 40 and v <= 35 and q >= 60:
            vagar[r['Bolag']].append('Avvikare: HOLT och Bloomberg oense')
        if bild:  # Förändring: nytt sedan förra bilden, eller en stor rörelse i poängen
            f = forra.get(r['n'])
            if f is None and tal(r['Samlat']) >= 60:
                vagar[r['Bolag']].append('Förändring: nytt i listan')
            elif f is not None and tal(f.get('Samlat')) is not None and r['Samlat'] - f['Samlat'] >= 15:
                vagar[r['Bolag']].append(f"Förändring: samlad poäng {f['Samlat']:.0f} → {r['Samlat']:.0f}")
    bev = bevakade()
    pa_listan = {kod(x['ticker']) for x in oppna(dag)}
    lang = [dict(r, routes=vagar[r['Bolag']], pa_listan=kod(r['Ticker']) in pa_listan, bevakad=any(r['n'] == k or (len(k) > 4 and r['n'].startswith(k + ' ')) for k in bev), tidigare_ide=str(r['Ticker']).split()[0].upper() in forr) for r in g if vagar[r['Bolag']]]
    lang.sort(key=lambda r: (-len(r['routes']), -(tal(r['Samlat']) or 0)))
    tratt.append(('Långlistan', len(lang)))
    json.dump({'dag': dag, 'trail': tratt, 'long': lang, 'gated': g, 'known': kanda_bolag, 'domar': dom, 'sparrade': sparrade, 'ej_bestandiga': ej_bestandiga, 'data': data}, open(ut, 'w', encoding='utf-8'), ensure_ascii=False, default=str)
    os.makedirs('ideer/data', exist_ok=True)
    bildfil = f'ideer/data/{dag}.json'
    json.dump({'dag': dag, 'bolag': [{'n': r['n'], 'bolag': r['Bolag'], 'ticker': r['Ticker'], 'sektor': r['Sektor'], 'screens': r['Screens'], 'skarm': r['Skärm'], 'flaggor': r['Flaggor'], 'forsamring': r['forsamring'], 'vagar': vagar[r['Bolag']], **{p: (round(r[p], 1) if tal(r[p]) is not None else None) for p in POANG}} for r in g]},
              open(bildfil, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    for s, n in tratt:
        print(f'{n:>5}  {s}')
    print(f'Långlistan i {ut}, ögonblicksbilden i {bildfil}. Tidigare idéer på långlistan: {sum(1 for r in lang if r["tidigare_ide"])}.')
    return lang


# ---------- graferna (sajtens stil, scripts/graf.py) ----------

KALLA = 'Bloomberg och HOLT via screenfilen, egna beräkningar'


def _graf():
    import graf

    return graf


def tratten(steg, fil, kalla):
    """Tratten: steg = [(etikett, antal), …] från bolagen i filen till idéerna."""
    graf = _graf()
    fig, ax = graf.ny(f'Från {graf._tal(steg[0][1])} bolag till {graf._tal(steg[-1][1])} ' + ('idé' if steg[-1][1] == 1 else 'idéer'), (10, 5.2))
    y = list(range(len(steg)))[::-1]
    ax.barh(y, [s[1] for s in steg], color=[graf.DAMPAT] * (len(steg) - 3) + [graf.MASSING, graf.LJUSGRON, graf.GRON], height=0.62)
    ax.set_yticks(y)
    ax.set_yticklabels([s[0] for s in steg])
    for yi, s in zip(y, steg):
        ax.text(s[1] + steg[0][1] * 0.015, yi, graf._tal(s[1]), va='center', color=graf.GRAFIT, fontsize=10.5)
    ax.set_xlim(0, steg[0][1] * 1.13)
    ax.grid(False)
    ax.xaxis.set_visible(False)
    ax.spines['bottom'].set_visible(False)
    return graf.spara(fig, fil, kalla)


def kartan(alla, ideer, fil, kalla=KALLA):
    """Kvalitet mot värdering för alla bolag efter grindarna; ideer = [(rad, prio), …] i rangordning – numren i prickarna."""
    graf = _graf()
    farg = {1: graf.GRON, 2: graf.LJUSGRON, 3: graf.MASSING}
    fig, ax = graf.ny(f'Var idéerna ligger bland de {len(alla)} bolagen (numren är rangordningen)', (10, 6.6))
    ax.scatter([r['Kvalitet'] for r in alla], [r['Värdering'] for r in alla], s=20, color=graf.LINJE, zorder=2, label='Övriga bolag')
    for pr in (1, 2, 3):
        xs = [(r['Kvalitet'], r['Värdering']) for r, p in ideer if p == pr]
        if xs:
            ax.scatter([a for a, b in xs], [b for a, b in xs], s=250, color=farg[pr], edgecolor='white', linewidth=1.5, zorder=4, label=f'Prio {pr}')
    for n, (r, _) in enumerate(ideer, 1):
        ax.text(r['Kvalitet'], r['Värdering'], str(n), ha='center', va='center', fontsize=8.5, color='white', fontweight='bold', zorder=5)
    ax.axhline(50, color=graf.DAMPAT, lw=0.8, ls='--')
    ax.axvline(50, color=graf.DAMPAT, lw=0.8, ls='--')
    ax.set_xlabel('Kvalitet: plats i sektorn (100 = bäst)')
    ax.set_ylabel('Värdering: plats i sektorn (100 = billigast)')
    ax.set_xlim(-2, 104)
    ax.set_ylim(-3, 106)
    ax.grid(False)
    ax.legend(loc='lower left', fontsize=9.5, labelspacing=0.9)
    return graf.spara(fig, fil, kalla)


_ETIKETT = 'nr'  # 'nr' = rangen i prickarna (en körning), 'ticker' = tickern bredvid pricken (listan, som ändras)
SEKTOR = {'Information Technology': 'IT', 'Health Care': 'Hälsovård', 'Industrials': 'Industri', 'Consumer Discretionary': 'Sällanköp',
          'Consumer Staples': 'Dagligvaror', 'Communication Services': 'Kommunikation', 'Materials': 'Material', 'Energy': 'Energi',
          'Utilities': 'Kraft', 'Financials': 'Finans', 'Real Estate': 'Fastigheter'}


def spridning(alla, ideer, fil, x, y, titel, xnamn, ynamn, xgrans, ygrans, xpct=False, ypct=False, hog_ar_bra=(True, False), horn=None, kalla=KALLA):
    """Två nyckeltal mot varandra för alla bolag i filen, med idéerna numrerade i rangordning. ideer = [(rad, prio), …].
    xgrans och ygrans kapar skalan (bolag utanför ritas på kanten); de streckade linjerna är medianen bland bolagen.
    horn = (text, 'vänster'|'höger', 'uppe'|'nere') märker hörnet där det bästa ligger."""
    graf = _graf()
    farg = {1: graf.GRON, 2: graf.LJUSGRON, 3: graf.MASSING}
    kx = 100 if xpct else 1
    ky = 100 if ypct else 1
    kap = lambda v, g, k: min(max(v * k, g[0]), g[1])  # noqa: E731
    p = [(kap(r[x], xgrans, kx), kap(r[y], ygrans, ky)) for r in alla if tal(r.get(x)) is not None and tal(r.get(y)) is not None]
    fig, ax = graf.ny(titel, (10, 6.6))
    ax.scatter([a for a, _ in p], [b for _, b in p], s=20, color=graf.LINJE, zorder=2, label=f'Bolagen i filen ({len(p)})')
    mx, my = statistics.median(a for a, _ in p), statistics.median(b for _, b in p)
    ax.axvline(mx, color=graf.DAMPAT, lw=0.8, ls='--')
    ax.axhline(my, color=graf.DAMPAT, lw=0.8, ls='--')
    ax.text(xgrans[1], my, ' median', va='bottom', ha='right', fontsize=8.5, color=graf.DAMPAT)
    for pr in (1, 2, 3):
        q = [(kap(r[x], xgrans, kx), kap(r[y], ygrans, ky)) for r, pp in ideer if pp == pr and tal(r.get(x)) is not None and tal(r.get(y)) is not None]
        if q:
            ax.scatter([a for a, _ in q], [b for _, b in q], s=250 if _ETIKETT == 'nr' else 90, color=farg[pr], edgecolor='white', linewidth=1.5, zorder=4, label=f'Prio {pr}')
    for n, (r, _) in enumerate(ideer, 1):
        if tal(r.get(x)) is not None and tal(r.get(y)) is not None:
            if _ETIKETT == 'nr':
                ax.text(kap(r[x], xgrans, kx), kap(r[y], ygrans, ky), str(n), ha='center', va='center', fontsize=8.5, color='white', fontweight='bold', zorder=5)
            else:
                ax.annotate(str(r['Ticker']).split()[0], (kap(r[x], xgrans, kx), kap(r[y], ygrans, ky)), xytext=(6, 4 if n % 2 else -9), textcoords='offset points',
                            fontsize=8.5, color=graf.GRAFIT, fontweight='bold', zorder=5)
    if horn:
        ax.text(0.985 if horn[1] == 'höger' else 0.015, 0.975 if horn[2] == 'uppe' else 0.03, horn[0], transform=ax.transAxes, ha='right' if horn[1] == 'höger' else 'left',
                va='top' if horn[2] == 'uppe' else 'bottom', fontsize=9.5, color=graf.GRON, fontstyle='italic')
    ax.set_xlabel(xnamn)
    ax.set_ylabel(ynamn)
    ax.set_xlim(xgrans[0] - (xgrans[1] - xgrans[0]) * 0.03, xgrans[1] + (xgrans[1] - xgrans[0]) * 0.03)
    ax.set_ylim(ygrans[0] - (ygrans[1] - ygrans[0]) * 0.04, ygrans[1] + (ygrans[1] - ygrans[0]) * 0.04)
    ax.grid(False)
    ax.legend(loc='upper left' if not horn or horn[1] == 'höger' or horn[2] == 'nere' else 'lower right', fontsize=9.5, labelspacing=0.9)
    return graf.spara(fig, fil, kalla + '. Skalan är kapad: bolag utanför står på kanten')


def sektorer(alla, ideer, fil, kalla=KALLA):
    """Sektorerna: bolagen i filen och idéerna per sektor – var urvalet är tungt och var det är tomt."""
    graf = _graf()
    antal, valda = {}, {}
    for r in alla:
        antal[r['Sektor']] = antal.get(r['Sektor'], 0) + 1
    for r, _ in ideer:
        valda[r['Sektor']] = valda.get(r['Sektor'], 0) + 1
    ordn = sorted((k for k in antal if k), key=lambda k: (-valda.get(k, 0), -antal[k]))
    fig, ax = graf.ny(f'Idéerna per sektor: {len(ideer)} av {len(alla)} bolag', (10, max(4.2, 0.42 * len(ordn) + 1.6)))
    yy = list(range(len(ordn)))[::-1]
    ax.barh(yy, [antal[k] for k in ordn], color=graf.LINJE, height=0.62, label='Bolag i filen')
    ax.barh(yy, [valda.get(k, 0) for k in ordn], color=graf.GRON, height=0.62, label='Idéer')
    for yi, k in zip(yy, ordn):
        ax.text(antal[k] + max(antal.values()) * 0.012, yi, f"{valda.get(k, 0)} av {antal[k]}", va='center', fontsize=9.5, color=graf.GRAFIT)
    ax.set_yticks(yy)
    ax.set_yticklabels([SEKTOR.get(k, k) for k in ordn])
    ax.set_xlim(0, max(antal.values()) * 1.14)
    ax.grid(False)
    ax.xaxis.set_visible(False)
    ax.spines['bottom'].set_visible(False)
    ax.legend(loc='lower right', fontsize=9.5)
    return graf.spara(fig, fil, kalla + '. Utan finans och fastigheter')


NYCKELTAL = [('ev_ebita', 'EV/EBITA justerat', 1), ('pe', 'P/E justerat', 1), ('fcf_ev', 'FCF/EV efter aktieersättning', 100), ('roic', 'ROIC snitt 5 år', 100),
             ('tillvaxt', 'Försäljning per år, 5 år', 100), ('marginal', 'Rörelsemarginal', 100), ('skuld', 'Nettoskuld / EBITDA', 1), ('fall', 'Från 52-veckors högsta', 100)]


def nyckeltal(xlsx, tickrar):
    """Nyckeltalen till en idés huvud (tal) och börsvärdet: per ticker {borsvarde, tal: {nyckel: [bolaget, sektorns
    median i filen]}} – procenttal i procent. Det bolagssidan /ideer/bolag/<id>/ visar."""
    rader, _ = las(xlsx)
    per = {}
    for r in rader:
        per.setdefault(kod(r['Ticker']), r)
    ut = {}
    for t in tickrar:
        r = per.get(kod(t))
        if not r:
            continue
        d = {}
        for nyckel, kol, k in NYCKELTAL:
            if tal(r.get(kol)) is None:
                continue
            med = [x[kol] for x in rader if x['Sektor'] == r['Sektor'] and tal(x.get(kol)) is not None]
            d[nyckel] = [round(r[kol] * k, 1), round(statistics.median(med) * k, 1) if med else None]
        mc = tal(r.get('Börsvärde, miljoner'))
        ut[kod(t)] = {'borsvarde': (round(mc / 1000) if mc >= 20000 else round(mc / 1000, 1)) if mc else None, 'sektor': SEKTOR.get(r['Sektor'], r['Sektor']), 'land': r.get('Land'), 'tal': d,
                        **({'portfolj': 'pa'} if str(r.get('Portfölj') or '').strip().lower() in ('pa', 'privat') else {})}
    return ut


def oversikt(xlsx, tickrar, mapp, etikett='nr'):
    """Översiktsbilderna till en körning (sidan visar dem överst, src/pages/ideer/[id].astro): tillväxt mot värdering,
    ROIC mot värdering, kassaflöde mot kursfall och sektorerna. tickrar = [(ticker som i körningen, prio), …] i rangordning.
    Bakgrunden är alla bolag i filen utan dubbletter, finans och fastigheter."""
    rader, _ = las(xlsx)
    sedda, alla = set(), []
    for r in rader:
        n = norm(r['Bolag'])
        if n in sedda or r['Sektor'] in UTAN_NYCKELTAL:
            continue
        sedda.add(n)
        alla.append(r)
    per = {}
    for r in rader:
        per.setdefault(kod(r['Ticker']), r)
    ideer = [(per[kod(t)], p) for t, p in tickrar if kod(t) in per]
    global _ETIKETT
    _ETIKETT = etikett
    os.makedirs(mapp, exist_ok=True)
    ut = [
        spridning(alla, ideer, os.path.join(mapp, 'tillvaxt.png'), 'Försäljning per år, 5 år', 'EV/EBITA justerat', 'Tillväxt mot värdering: vad kostar tillväxten?',
                  'Försäljningstillväxt per år, fem år, %', 'EV/EBITA justerat, gånger', (-5, 35), (0, 40), xpct=True, horn=('snabb tillväxt, låg värdering', 'höger', 'nere')),
        spridning(alla, ideer, os.path.join(mapp, 'roic.png'), 'ROIC snitt 5 år', 'EV/EBITA justerat', 'Avkastning på kapitalet mot värdering',
                  'ROIC, snitt fem år, %', 'EV/EBITA justerat, gånger', (0, 70), (0, 40), xpct=True, horn=('hög avkastning, låg värdering', 'höger', 'nere')),
        spridning(alla, ideer, os.path.join(mapp, 'fall.png'), 'Från 52-veckors högsta', 'FCF/EV efter aktieersättning', 'Kursfall mot kassaflöde: var har priset rört sig mest?',
                  'Kursen mot 52 veckors högsta, %', 'Fritt kassaflöde efter aktieersättning / EV, %', (-70, 0), (-2, 16), xpct=True, ypct=True, horn=('stort fall, högt kassaflöde', 'vänster', 'uppe')),
        sektorer(alla, ideer, os.path.join(mapp, 'sektorer.png')),
    ]
    return ut


def sektormedian(alla, sektor, nyckel='EV/EBITA justerat'):
    v = [tal(x[nyckel]) for x in alla if x['Sektor'] == sektor and tal(x[nyckel]) is not None]
    return statistics.median(v) if v else None


def vardering(alla, ideer, fil, kalla=KALLA + '. EBITA efter aktieersättning och före förvärvsavskrivningar'):
    """EV/EBITA justerat per idé mot sektorns median i listan; ideer = [(namn, rad, prio), …] i rangordning."""
    graf = _graf()
    farg = {1: graf.GRON, 2: graf.LJUSGRON, 3: graf.MASSING}
    fig, ax = graf.ny('EV/EBITA justerat: idéerna mot sin sektor i listan', (10, max(4.4, 0.33 * len(ideer) + 1.4)))
    yy = list(range(len(ideer)))[::-1]
    egen = [tal(r['EV/EBITA justerat']) or 0 for _, r, _ in ideer]
    sekt = [sektormedian(alla, r['Sektor']) or 0 for _, r, _ in ideer]
    ax.barh(yy, egen, color=[farg[p] for _, _, p in ideer], height=0.6, label='Bolaget')
    ax.scatter(sekt, yy, marker='|', s=260, color=graf.GRAFIT, linewidths=2, zorder=4, label='Sektorns median i listan')
    for yi, e in zip(yy, egen):
        ax.text(e + 0.2, yi, graf._tal(e, 1), va='center', fontsize=9.5, color=graf.GRAFIT)
    ax.set_yticks(yy)
    ax.set_yticklabels([f'{n}. {namn}' for n, (namn, _, _) in enumerate(ideer, 1)])
    ax.set_xlabel('gånger')
    ax.set_xlim(0, max(egen + sekt) * 1.15)
    ax.set_ylim(-2.6, len(ideer) - 0.3)
    ax.grid(axis='y', visible=False)
    ax.grid(axis='x', visible=True)
    ax.legend(loc='lower right', fontsize=9.5)
    return graf.spara(fig, fil, kalla)


def bolagsgraf(namn, rad, d, fil, kalla=KALLA):
    """En idé: ROIC fem räkenskapsår mot kravet 8 % (d = bolagets rad ur Data) och de fyra poängen mot sektorns median."""
    graf = _graf()
    import matplotlib.pyplot as plt

    roic = [tal(d.get(k)) for k in ('roic4', 'roic3', 'roic2', 'roic1', 'roic')]
    roic = [v if v is not None else 0 for v in roic]
    tak = max(60, sorted(roic)[-2] * 1.3) if max(roic) > 120 else max(max(roic) * 1.16, 12)
    graf._stil()
    fig, (a1, a2) = plt.subplots(1, 2, figsize=(10, 4.6), dpi=160, gridspec_kw={'width_ratios': [1.15, 1]})
    fig.suptitle(f'{namn}: avkastning på kapitalet och platsen i sektorn', x=0.012, ha='left', fontsize=14, fontweight='bold', color=graf.GRAFIT)
    x = ['För 4 år sedan', '3 år', '2 år', '1 år', 'Senaste']
    a1.bar(x, [min(v, tak) for v in roic], color=[graf.DAMPAT] * 4 + [graf.GRON], width=0.6)
    a1.axhline(8, color=graf.ROD, lw=1.4, ls='--')
    a1.text(4.45, 8 + tak * 0.015, 'krav 8 %', color=graf.ROD, va='bottom', ha='right', fontsize=9.5)
    for xi, v in enumerate(roic):
        a1.text(xi, min(v, tak) + tak * 0.02, graf._tal(v) + ' %', ha='center', fontsize=9.5, color=graf.GRAFIT)
    a1.set_title('ROIC per räkenskapsår, %' + (' (skalan kapad)' if max(roic) > tak else ''), fontsize=11, fontweight='normal')
    a1.set_ylim(min(0, min(roic) * 1.2), tak * 1.1)
    a1.tick_params(axis='x', labelsize=9)
    graf._axelformat(a1)
    etik = ['Kvalitet', 'Värdering', 'Tillväxt', 'Förbättring', 'Trend']
    v = [tal(rad.get(e)) or 0 for e in etik]
    y4 = [4, 3, 2, 1, 0]
    a2.barh(y4, v, color=[graf.GRON if q >= 50 else graf.MASSING for q in v], height=0.55)
    a2.axvline(50, color=graf.DAMPAT, lw=1, ls='--')
    a2.text(50, 4.62, 'sektorns median', ha='center', fontsize=9, color=graf.DAMPAT)
    for yi, q in zip(y4, v):
        a2.text(q + 2, yi, graf._tal(q), va='center', fontsize=10, color=graf.GRAFIT)
    a2.set_yticks(y4)
    a2.set_yticklabels(etik)
    a2.set_xlim(0, 112)
    a2.set_ylim(-0.6, 4.9)
    a2.grid(False)
    a2.xaxis.set_visible(False)
    a2.spines['bottom'].set_visible(False)
    a2.set_title('Plats i sektorn, 0–100 (100 = bäst)', fontsize=11, fontweight='normal')
    return graf.spara(fig, fil, kalla)


if __name__ == '__main__':
    if len(sys.argv) >= 4 and sys.argv[1] == 'urval':
        urval(sys.argv[2], sys.argv[3], sys.argv[4] if len(sys.argv) > 4 else None)
    elif len(sys.argv) >= 2 and sys.argv[1] == 'dagens':
        dagens(sys.argv[2] if len(sys.argv) > 2 else None, sys.argv[3] if len(sys.argv) > 3 else None)
    elif len(sys.argv) >= 4 and sys.argv[1] == 'oversikt':
        import yaml

        _h = yaml.safe_load(re.match(r'---\n(.*?)\n---', open(sys.argv[3], encoding='utf-8').read(), re.S).group(1))
        _id = os.path.basename(sys.argv[3])[:-3]
        for _f in oversikt(sys.argv[2], [(i['ticker'], i['prio']) for i in _h['ideer']], f'public/bilder/ideer/{_id}'):
            print(_f)
    elif len(sys.argv) >= 2 and sys.argv[1] == 'lista':
        _l = oppna(sys.argv[2] if len(sys.argv) > 2 else None)
        _tunn = len(_l) < TUNN_LISTA
        print(json.dumps({'antal': min(len(_l), LISTAN), 'saknas': max(0, LISTAN - len(_l)), 'reserv': max(0, len(_l) - LISTAN),
                          'nya_max': (LISTAN - len(_l)) if _tunn else NYA_PER_DAG, 'lasta_max': 2 * (LISTAN - len(_l)) if _tunn else LASTA_PER_DAG,
                          'lagsta_poang': (_l[LISTAN - 1]['poang'] if len(_l) >= LISTAN else None), 'grans_for_ny': ((_l[LISTAN - 1]['poang'] or 0) + NY_MARGINAL if len(_l) >= LISTAN else None),
                          'aldst': sorted({x['korning'] for x in _l[:LISTAN]})[:1],
                          'ideer': [{k: x.get(k) for k in ('namn', 'ticker', 'poang', 'prio', 'korning')} for x in _l]}, ensure_ascii=False, indent=1))
    elif len(sys.argv) >= 3 and sys.argv[1] == 'listbilder':
        _l = oppna(sys.argv[3] if len(sys.argv) > 3 else None)
        for _f in oversikt(sys.argv[2], [(x['ticker'], x.get('prio') or 3) for x in _l], 'public/bilder/ideer/lista', etikett='ticker'):
            print(_f)
    elif len(sys.argv) >= 4 and sys.argv[1] == 'tal':
        import yaml

        print(yaml.safe_dump(nyckeltal(sys.argv[2], sys.argv[3:]), allow_unicode=True, default_flow_style=None, sort_keys=False, width=200))
    elif len(sys.argv) >= 2 and sys.argv[1] == 'register':
        for b in register():
            print(f"{b['datum']}  {b['mer']['slag']:<8}  {b['id']:<12} {str(b['ticker']):<12} {b['namn']}  {b['mer'].get('vagar')}")
    else:
        print(__doc__)
