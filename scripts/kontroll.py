#!/usr/bin/env python3
"""Kontroll av repots innehåll innan commit.

Kör:  python3 scripts/kontroll.py            (från repots rot)
      python3 scripts/kontroll.py --tillat HOFI-2 --tillat 2026-09-15-hoist
      python3 scripts/kontroll.py --ci           (i Cloudflare-bygget, se scripts/kontroll-bygge.sh)

1. Läser alla filer med YAML och kontrollerar fälten som sajten bygger på – också briefernas
   Markdown (blocken ::: måste vara stängda, inga stilar eller skript), kursfilerna i kurser/,
   kursnivåerna i tesbank/kursnivaer.yaml och bevakning/ (reglerna, rapportkalendern, agenternas
   prompter och signaler).
2. Jämför med senaste commit (HEAD) och stoppar om något som aldrig får ändras har
   ändrats eller försvunnit: punkt-ID:n och mina citat i Tes-banken, historikrader,
   förslag, kursnivåer, beslutsposter, mina motiveringar, inläggen i dagboken (ett sparat
   inlägg ändras aldrig – ändringar blir tillägg) och deras bilder i public/bilder/dagbok/,
   analyserna som bifogats på skrivsidan (originalen i public/analyser/uppladdade/ och deras
   sidor i analyser/, som dagboken länkar till), agenternas signaler, Claudes granskningar av DCF:erna
   (dcf/granskning/), posterna för mina uppladdade Excelmodeller (dcf/modeller/), Claudes utkast till mail och blogginlägg (texter/) och AI-analyserna med grafer och original
   (ai-analyser/, public/ai-analyser/, public/bilder/ai-analyser/). Ändringar jag själv bett om släpps
   igenom med --tillat <ID>. En motivering som står som "–" (affären finns i
   transaktionslistan men inte i dagboken) får fyllas i en gång; därefter är den skyddad.
3. Med --ci (i bygget, där arbetskopian är den pushade commiten) jämförs i stället med
   föregående commit. Det som är tillåtet läses ur commit-meddelandet: en rad
   "Tillåtet: HOFI-2, 2026-09-15-hoist" (eller --tillat HOFI-2). Så stoppas en otillåten
   ändring även när den görs direkt på GitHub.
Kräver Python 3 och PyYAML (pip install pyyaml).
"""
import argparse
import datetime as dt
import json
import re
import subprocess
import sys
from pathlib import Path

try:
    import yaml
except ImportError:
    sys.exit('PyYAML saknas: kör "pip install pyyaml" och försök igen.')

ROT = Path(__file__).resolve().parent.parent
BAS = 'HEAD'  # versionen som arbetskopian jämförs med; --ci byter till föregående commit
fel: list[str] = []
varningar: list[str] = []

STATUS = {'oppen', 'nara', 'utlost', 'bekraftad', 'stangd'}
BLOCK = {'innehav', 'sedan', 'rakna', 'bevakas', 'graf', 'panel', 'perspektiv', 'citat', 'not', 'blogg', 'etikett', 'meta', 'ingress', 'fakta'}
MOTIVERING_SAKNAS = {'–', '-'}  # platshållare när affären saknas i dagboken
FLAGG = {'atgard', 'bevaka', 'ljuspunkt'}
# Dagboken (dagbok/ÅÅÅÅ/ÅÅÅÅ-MM-DD-HHMM-<typ>[-<bolag eller punkt>].md), samma värden som worker/gemensamt.js och src/content.config.ts.
DAGBOK_TYPER = {'beslut', 'oversyn', 'tanke', 'atgard', 'uppfoljning', 'tillagg', 'pipeline', 'veckoplan', 'avbock', 'komplettering', 'salt', 'bedomning', 'forslag', 'dcf', 'markering', 'sparring', 'simulering', 'rapport', 'malkurs', 'sparat', 'text', 'bevakningslista', 'databank', 'anteckning', 'ide'}
# Anteckningarna (typ anteckning, sidan /anteckningar/, sedan 16 november 2026): id:t och sorten – samma värden som
# worker/gemensamt.js, src/content.config.ts och src/lib/anteckningar.ts. Det senaste inlägget per id gäller.
ANTECKNING_ID = re.compile(r'an-[a-z0-9]{6,24}')
ANTECKNING_SORT = {'tanke', 'analys', 'mote', 'kvartal', 'spontan'}
# Bevakningslistan (bevakningslista/lista.yaml och dagboken, typ bevakningslista): rollerna och nivåerna.
BEV_ROLL = {'peer', 'kund', 'leverantor', 'index', 'tema', 'mote', 'lage'}
BEV_NIVA = {'folj', 'noga'}
# Det jag sparat (typ sparat, sidan /sparat/): id:t, vad som sparats och platsen – samma värden som worker/gemensamt.js.
SPARAT_ID = re.compile(r'sp-[a-z0-9][a-z0-9-]{2,99}')
SPARAT_SLAG = {'sparring', 'markering', 'sida', 'lank', 'anteckning'}
SPARAT_ANKARE = re.compile(r'[A-Za-z0-9][A-Za-z0-9_-]{0,119}')
SPARRING_BESKED = {'last', 'olast'}  # min avbockning av ett sparringsvar (typ sparring): läst, eller oläst igen
# Texterna (texter/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<slag>-<kortnamn>.md, prompter/text.md – Claudes utkast, låsta när de sparats) och mitt
# besked om dem (typ text, knapparna på /texter/<id>/) – samma värden som worker/gemensamt.js och src/content.config.ts.
TEXTER = 'texter/'
TEXT_ID = re.compile(r'\d{4}-\d{2}-\d{2}-[a-z0-9][a-z0-9-]{0,99}')
TEXT_NAMN = re.compile(r'(\d{4}-\d{2}-\d{2})-(mail|blogg)-[a-z0-9][a-z0-9-]*')
TEXT_BESKED = {'skickad', 'publicerad', 'struken', 'utkast'}
TEXT_PORTFOLJER = {p.stem for p in (Path(__file__).resolve().parent.parent / 'portfolj').glob('*.yaml') if not p.name.startswith(('_', '.'))} | {'pa', 'globalfond'}
# Ett blogginlägg är anonymt och handlar bara om mina egna investeringar: inga namn som pekar ut mig, ingen fond.
# Fyll i ditt efternamn eller annat som pekar ut dig, avdelat med |, om du skriver anonyma blogginlägg.
TEXT_BLOGG_EJ = re.compile(r'globalfond', re.I)
# Analysdatabanken (analysdatabank/_om-analysdatabanken.md): Claudes utkast (analysdatabank/utkast/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<bolag>.md)
# och Sparringpartnerns granskningar (analysdatabank/granskning/ÅÅÅÅ/ÅÅÅÅ-MM-DD-HHMM-<bolag>.md) – låsta när de sparats – och
# mina versioner, godkännanden och uppföljningar av nejen i dagboken (typ databank). Samma värden som worker/gemensamt.js.
ANALYSUTKAST = 'analysdatabank/utkast/'
ANALYSGRANSKNING = 'analysdatabank/granskning/'
UTKAST_NAMN = re.compile(r'(\d{4}-\d{2}-\d{2})-([a-z0-9][a-z0-9-]*?)(-\d)?')
GRANSKNING_NAMN = re.compile(r'(\d{4}-\d{2}-\d{2})-(\d{4})-([a-z0-9][a-z0-9-]*?)(-\d)?')
DATABANK_BESKED = {'version', 'godkand', 'struken', 'uppfoljd'}
ANALYS_DOM = {'redo', 'nastan', 'inte'}
IDEKALLA = {'holt', 'screen', 'mote', 'innehav', 'rapport', 'sparring', 'analytiker', 'media', 'annat'}
ANALYS_AVSNITT = ['Tesen i en mening', 'Varför marknaden har fel', 'Värdedrivarna', 'Värdering och riktkurs', 'Det här måste vara sant',
                  'Det här visar att jag har fel', 'Pre-mortem', 'Övertygelse, risk/reward och storlek', 'Öppna frågor']
# Från prompt 1.2: avsnittet Vad kursen prisar in (den omvända DCF:n) före värderingen, och
# rubriken Det här visar att jag har fel heter Det här skulle visa att jag har fel och att caset behöver omprövas.
ANALYS_AVSNITT_12 = ['Tesen i en mening', 'Varför marknaden har fel', 'Värdedrivarna', 'Vad kursen prisar in', 'Värdering och riktkurs',
                     'Det här måste vara sant', 'Det här skulle visa att jag har fel och att caset behöver omprövas', 'Pre-mortem',
                     'Övertygelse, risk/reward och storlek', 'Öppna frågor']
# Prompt 2.2: analysen börjar med en sammanfattning på högst en A4-sida – 450 ord, bilderna och
# bildtexterna oräknade – som jag kan kopiera ensam och skicka till kollegorna, och direkt efter den caset i två listor
# (prompter/analysutkast.md, Sammanfattningen och Det jag gillar och det jag inte gillar). De tio avsnitten som förut.
ANALYS_SAMMANFATTNING = 'Sammanfattning'
ANALYS_GILLAR = 'Det jag gillar och det jag inte gillar'
ANALYS_GILLAR_LISTOR = ['Det jag gillar', 'Det jag inte gillar']
ANALYS_SAMMANFATTNING_ORD = 450
# Prompt 2.0: analysen ska gå att skicka till kollegorna som om jag skrivit den – texten,
# bildtexterna och noterna hänvisar aldrig till arbetet bakom eller till mig själv i dåtid (prompter/analysutkast.md, Rösten).
ANALYS_ROSTFEL = re.compile(
    r'djupdykning|förstudie|sparring|väcks om|analyslistan|tänk dig|föreställ dig|\bmina ord\b|'
    r'\bmin(?:a)? (?:markering(?:ar)?|kommentar(?:er)?|anteckning(?:ar)?)\b|'
    r'\bjag (?:markerade|kommenterade|avfärdade|kallade|frågade|skrev|noterade|antecknade|dömde|strök under)\b', re.I)
# Analyshusen och expertnätverken (som TREDJE_PART i src/lib/wordexport.ts): en sida ur deras rapporter (.jpg) hör till
# bilagan, inte till löptexten – texten ska gå att skicka som den står (CLAUDE.md, regel 6).
ANALYS_TREDJE_PART = re.compile(
    r'William Blair|Wolfe|UBS|Morgan Stanley|Goldman|J\.?P\.? ?Morgan|Jefferies|Barclays|BofA|Bank of America|Citi|Deutsche Bank|'
    r'Bernstein|Evercore|Carnegie|SEB|Handelsbanken|DNB|ABG|Pareto|Danske|Nordea|Redeye|Kepler|Berenberg|CLSA|SMBC Nikko|Daiwa|'
    r'Mizuho|Macquarie|HSBC|Pelham Smithers|Third Bridge|Tegus|AlphaSense|expertsamtal', re.I)
MK_ID = re.compile(r'mk-[a-z0-9]{6,24}')
MK_ANDRING = re.compile(r'[a-z0-9]{6,24}')
MK_SIDA = re.compile(r'/[A-Za-z0-9][A-Za-z0-9/-]{0,160}/')
# DCF:n (sidan /dcf/<bolag>/): antagandena i procent och gränserna för dem – samma som i src/lib/dcf.ts och Workern.
DCF_AR = {'tillvaxt': (-50, 100), 'marginal': (-100, 100)}
DCF_TAL = {'tillvaxt_mellan': (-20, 50), 'marginal_mellan': (-50, 90), 'capex': (0, 100), 'avskrivningar': (0, 100), 'rorelsekapital': (-100, 200),
           'skatt': (0, 60), 'avkastningskrav': (1, 30), 'laneranta': (0, 30), 'g': (-5, 10)}
DCF_BAS = ('omsattning', 'rorelsekapital', 'nettoskuld', 'aktier', 'kurs', 'fx')
# Version 2: drivarna år 1–10 – tio tal eller null (= som året före) per drivare.
DCF_RADER = {'tillvaxt': (-50, 100), 'ebitda': (-100, 100), 'marginal': (-100, 100), 'capex': (0, 100), 'rorelsekapital': (-100, 200),
             'skatt': (0, 60), 'ovriga': (-50, 50), 'sbc': (0, 50), 'leasing': (0, 50), 'brutto': (-100, 100), 'ranta': (0, 30),
             'utdelning': (0, 100), 'kortfristiga': (0, 1000), 'skuldandel': (0, 100)}
DCF_KRAV = {'avkastningskrav': (1, 30), 'laneranta': (0, 30), 'g': (-5, 10)}
DCF_BALANS = ('kassa', 'ks', 'mat', 'fin', 'imm', 'ovriga', 'ta', 'ls', 'ek')
# Sedan 1 november 2026: förvärven och förvärvsavskrivningarna (frivilliga rader), marginalraden (EBIT eller EBITA),
# värderingsdagen och bryggan till aktievärdet (minoriteter, intressebolag … – positiva tal utom övrigt).
DCF_RADER_VALFRIA = {'ppa': (0, 50), 'forvarv': (0, 100)}
DCF_BRYGGA = {'minoritet': (0, 1e9), 'intressebolag': (0, 1e9), 'preferens': (0, 1e9), 'pension': (0, 1e9), 'ovrigt': (-1e9, 1e9)}
DAGBOK_BESKED = {'godkant', 'andrat', 'avvisat', 'angrat'}  # besked om ett förslag i Tes-banken (typ forslag)
DAGBOK_KORG = {'karna', 'tillvaxt', 'special'}
DAGBOK_RIKTNING = {'under', 'over'}
DAGBOK_STEG = {'lista', 'djup', 'analys', 'avfardad', 'investerad', 'raderad'}  # raderad: borttaget från analyslistan utan att avfärdas
DAGBOK_DOM = {'investera', 'fortsatt', 'avfarda'}
DAGBOK_ANLEDNING = {'rapport', 'handelse', 'kurs', 'malkurs', 'regelbunden', 'signal', 'annat'}
DAGBOK_TESEN = {'haller', 'starkare', 'svagare', 'bruten'}
DAGBOK_METOD = {'multipel', 'konsensus', 'delar', 'omdome'}  # hur en målkurs satt direkt satts (typ malkurs)
DAGBOK_VAL = {'foljer', 'avviker', 'andrar', 'i-forvag', 'stanger'}
DAGBOK_BEDOMNING = {'ratt-ratt', 'ratt-fel', 'fel-ratt', 'fel-fel'}
DAGBOK_MARKNING = {'mote', 'pipeline', 'manadsbrev', 'lardom'}
DAGBOK_EFFEKT = {'starkare', 'oforandrad', 'svagare'}
DAGBOK_SKAL = {'varde', 'kvalitet', 'katalysator', 'agare', 'makro', 'flode', 'risk'}  # det gamla valet, till 30 okt 2026
DAGBOK_VARFOR = {'bolaget', 'priset', 'analysen', 'portfoljen', 'byte'}  # varför nu, sedan 30 okt 2026
DAGBOK_VARFOR_FRAN = '2026-10-31'  # beslut skrivna från och med den här dagen ska ha varfor
DAGBOK_TROTS = {'bevaka', 'atgard', 'utan-tes'}
DAGBOK_HORISONT = {'3m', '6m', '12m'}
DAGBOK_NAMN = re.compile(r'(\d{4}-\d{2}-\d{2})-\d{4}(-[a-z0-9-]+)?')


KARNA_MAX = 20_000  # byte – CLAUDE.md är kärnan; detaljerna står i mappens _om-fil eller i docs/


def kontrollera_karnan(ci: bool):
    """CLAUDE.md läses av varje körning och varje chatt i repot, så den hålls liten: reglerna, det som aldrig får hända
    och en rad per rutin och mapp. Före en commit stoppar en större fil; i Cloudflare-bygget (--ci) blir det en varning,
    så att sajten ändå byggs."""
    t = las_text('CLAUDE.md') or ''
    n = len(t.encode('utf-8'))
    if n > KARNA_MAX:
        (V if ci else F)(
            f'CLAUDE.md är {n / 1000:.1f} kB, gränsen är {KARNA_MAX / 1000:.0f} kB. Kärnan har bara reglerna, det som aldrig får '
            'hända och en rad per rutin och mapp – skriv detaljerna i mappens _om-fil eller i docs/ (CLAUDE.md, "En ny funktion '
            'på sajten", punkt 3).'
        )


def F(msg):
    fel.append(msg)


def V(msg):
    varningar.append(msg)


def las_text(rel: str, fran_head=False) -> str | None:
    if fran_head:
        r = subprocess.run(['git', 'show', f'{BAS}:{rel}'], cwd=ROT, capture_output=True)
        return r.stdout.decode('utf-8') if r.returncode == 0 else None
    p = ROT / rel
    return p.read_text(encoding='utf-8') if p.exists() else None


def frontmatter(text: str, rel: str):
    m = re.match(r'^﻿?---\r?\n(.*?)\r?\n---\r?\n?', text, re.S)
    if not m:
        return {}, text
    try:
        data = yaml.safe_load(m.group(1)) or {}
    except yaml.YAMLError as e:
        F(f'{rel}: YAML-huvudet går inte att läsa ({e})')
        return {}, text[m.end():]
    return data, text[m.end():]


def ar_datum(v) -> bool:
    if isinstance(v, (dt.date, dt.datetime)):
        return True
    return isinstance(v, str) and bool(re.fullmatch(r'\d{4}-\d{2}-\d{2}', v))


def yaml_fil(rel: str, fran_head=False):
    t = las_text(rel, fran_head)
    if t is None:
        return None
    try:
        return yaml.safe_load(t)
    except yaml.YAMLError as e:
        if not fran_head:
            F(f'{rel}: går inte att läsa ({e})')
        return None


# ---------------------------------------------------------------- innehav

def portfoljfiler() -> list[Path]:
    return sorted(p for p in (ROT / 'portfolj').glob('*.y*ml') if not p.name.startswith(('.', '_')))


def kontrollera_innehav():
    """Varje fil i portfolj/ är en portfölj (fond1.yaml, fond2.yaml, fond3.yaml). Returnerar portföljernas
    namn och alla bolags-id som finns i någon portfölj."""
    portfoljer, alla = set(), set()
    filer = portfoljfiler()
    if not filer:
        F('portfolj/ saknar portföljer – minst en fil, t.ex. fond1.yaml')
    for p in filer:
        rel = str(p.relative_to(ROT))
        d = yaml_fil(rel)
        if not isinstance(d, dict):
            F(f'{rel} är tom eller går inte att läsa')
            continue
        portfoljer.add(p.stem)
        if not d.get('namn'):
            F(f'{rel}: fältet namn saknas (t.ex. "namn: PA")')
        if not isinstance(d.get('innehav'), list):
            F(f'{rel}: listan innehav saknas (skriv "innehav: []" om portföljen är tom)')
            continue
        ids = set()
        for i in d['innehav']:
            for k in ('id', 'bolag', 'ticker', 'bors', 'vikt_text', 'sektor', 'drivare', 'bevakning'):
                if not i.get(k) and i.get(k) != 0:
                    F(f'{rel}: innehav {i.get("id", "?")}: fältet {k} saknas')
            if i.get('id') in ids:
                F(f'{rel}: id {i["id"]} finns två gånger')
            ids.add(i.get('id'))
        # Antalet aktier (frivilligt, Portföljsimulering): ett heltal per innehav, och dagen det gäller överst.
        med_antal = [i for i in d['innehav'] if i.get('antal') is not None]
        for i in med_antal:
            a = i.get('antal')
            if isinstance(a, bool) or not isinstance(a, int) or a < 0:
                F(f'{rel}: innehav {i.get("id", "?")}: antal ska vara antalet aktier (ett heltal, 0 eller mer)')
        if med_antal and not d.get('antal_per'):
            F(f'{rel}: innehaven har antal men antal_per (dagen antalet aktier gäller) saknas överst')
        # facit_fran (frivilligt, PA-Mini): Facit och Skicklighet räknar bara affärerna från och med den dagen.
        if d.get('facit_fran') is not None and not ar_datum(d.get('facit_fran')):
            F(f'{rel}: facit_fran ska vara ett datum (ÅÅÅÅ-MM-DD) – dagen Facit och Skicklighet räknar affärerna från')
        # Fonderna (frivilligt, PA-Mini): värdet i kronor per fond på dagen per – Portföljsimulering räknar dem som en post.
        fonder = d.get('fonder')
        if fonder is not None:
            if not isinstance(fonder, dict) or not ar_datum(fonder.get('per')) or not isinstance(fonder.get('lista'), list):
                F(f'{rel}: fonder ska ha per (dagen värdena gäller) och lista (namn och varde i kronor per fond)')
            else:
                for f in fonder['lista']:
                    v = f.get('varde') if isinstance(f, dict) else None
                    if not isinstance(f, dict) or not str(f.get('namn') or '').strip() or isinstance(v, bool) or not isinstance(v, (int, float)) or v < 0:
                        F(f'{rel}: varje fond ska ha namn och varde (kronor, 0 eller mer)')
        # Kassan (frivilligt, Globalfond): likvider och terminer i kronor på dagen per – räknas in i värdet med antalet aktier.
        kassa = d.get('kassa')
        if kassa is not None:
            v = kassa.get('varde') if isinstance(kassa, dict) else None
            if not isinstance(kassa, dict) or not ar_datum(kassa.get('per')) or isinstance(v, bool) or not isinstance(v, (int, float)):
                F(f'{rel}: kassa ska ha per (dagen den gäller) och varde (kronor)')
            elif not med_antal:
                F(f'{rel}: kassa räknas bara med antalet aktier – lägg in antal och antal_per, eller ta bort kassa')
        alla |= ids
    # Bedömningarna från en annan portfölj (bedomning_fran, PA-Mini → PA): portföljen ska finnas och inte vara den egna.
    for p in filer:
        d = yaml_fil(str(p.relative_to(ROT)))
        bf = d.get('bedomning_fran') if isinstance(d, dict) else None
        if bf is not None and (bf == p.stem or bf not in portfoljer):
            F(f'{p.relative_to(ROT)}: bedomning_fran ska vara en annan portfölj i portfolj/ ({", ".join(sorted(portfoljer - {p.stem}))})')
    return portfoljer, alla


# ---------------------------------------------------------------- Tes-banken

def teser(fran_head=False):
    ut = {}
    if fran_head:
        r = subprocess.run(['git', 'ls-tree', '--name-only', BAS, 'tesbank/teser/'], cwd=ROT, capture_output=True, text=True)
        filer = [f for f in r.stdout.split() if f.endswith('.md')] if r.returncode == 0 else []
    else:
        filer = [str(p.relative_to(ROT)) for p in sorted((ROT / 'tesbank' / 'teser').glob('*.md'))]
    for rel in filer:
        t = las_text(rel, fran_head)
        if t is None:
            continue
        d, body = frontmatter(t, rel)
        ut[rel] = (d, body)
    return ut


def historik(body: str) -> list[str]:
    m = re.search(r'^## Historik\s*\n(.*?)(?=^## |\Z)', body, re.S | re.M)
    if not m:
        return []
    return [r.strip() for r in m.group(1).splitlines() if r.strip().startswith('- ')]


def kontrollera_tesbank(innehav_ids):
    nu = teser()
    alla_punkter = {}
    for rel, (d, body) in nu.items():
        for k in ('bolag', 'status', 'rubrikrad', 'ingress', 'punkter'):
            if not d.get(k):
                F(f'{rel}: fältet {k} saknas')
        if d.get('innehav_id') and d['innehav_id'] not in innehav_ids and d.get('status') == 'innehav':
            V(f'{rel}: innehav_id {d["innehav_id"]} finns inte i någon portfölj i portfolj/')
        if '<!-- punkter -->' not in body:
            F(f'{rel}: raden <!-- punkter --> saknas i texten')
        grupper = {g.get('id') for g in d.get('grupper') or []}
        for p in d.get('punkter') or []:
            pid = p.get('id', '?')
            if pid in alla_punkter:
                F(f'{rel}: punkt-ID {pid} finns redan i {alla_punkter[pid]}')
            alla_punkter[pid] = rel
            if p.get('status') not in STATUS:
                F(f'{rel}: {pid} har okänd status {p.get("status")!r}')
            if not p.get('namn') or not p.get('lage'):
                F(f'{rel}: {pid} saknar namn eller läge')
            for x in p.get('provas') or []:
                if not ar_datum(x):
                    F(f'{rel}: {pid} har ett provas-datum som inte är ÅÅÅÅ-MM-DD ({x!r})')
            if grupper and p.get('grupp') not in grupper:
                F(f'{rel}: {pid} hör till gruppen {p.get("grupp")!r} som inte finns under grupper')
    t = las_text('tesbank/oversikt.md')
    if t is None:
        F('tesbank/oversikt.md saknas')
        return alla_punkter
    o, _ = frontmatter(t, 'tesbank/oversikt.md')
    if not ar_datum(o.get('uppdaterad')):
        F('tesbank/oversikt.md: uppdaterad saknas eller är inte ett datum')
    for k in o.get('kalender') or []:
        namn = k.get('rubrik') or k.get('datum_text') or k.get('datum')
        if k.get('datum') is not None and not ar_datum(k.get('datum')):
            F(f'tesbank/oversikt.md: kalenderposten {namn!r} har ett ogiltigt datum')
        if k.get('datum') is None and not k.get('datum_text'):
            F(f'tesbank/oversikt.md: kalenderposten {namn!r} saknar både datum och datum_text')
        for pid in k.get('punkter') or []:
            if pid not in alla_punkter:
                F(f'tesbank/oversikt.md: kalenderposten {namn!r} pekar på {pid}, som inte finns')
    sedda = set()
    for f in o.get('forslag') or []:
        if f.get('id') in sedda:
            F(f'tesbank/oversikt.md: förslag {f.get("id")} finns två gånger')
        sedda.add(f.get('id'))
        if f.get('status') not in ('vantar', 'godkand', 'avvisad'):
            F(f'tesbank/oversikt.md: förslag {f.get("id")} har okänd status {f.get("status")!r}')
        tes_filer = {Path(rel).stem for rel in nu}
        if f.get('tes') and f.get('tes') not in tes_filer:
            F(f'tesbank/oversikt.md: förslag {f.get("id")} pekar på tesen {f.get("tes")!r}, som inte finns i tesbank/teser/ '
              f'(gäller förslaget ett innehav utan tes: använd bolag: <id> i stället; ska tesen skapas när jag godkänner: ny_tes)')
        # Mina teser ur sparringen (agenten Sparringpartnern): ny_tes är tesen som skapas när jag godkänner – för ett bolag
        # utanför portföljerna (bolag + namn) eller ett tema utan bolag (tema: true + namn); citat är mina ord.
        ny_tes = f.get('ny_tes')
        if ny_tes:
            if not re.fullmatch(r'[a-z0-9][a-z0-9-]*', str(ny_tes)):
                F(f'tesbank/oversikt.md: förslag {f.get("id")}: ny_tes {ny_tes!r} ska vara ett filnamn i gemener utan .md (bolagets id eller tema-<kortnamn>)')
            if f.get('tes'):
                F(f'tesbank/oversikt.md: förslag {f.get("id")} har både tes och ny_tes – tes när tesen finns, ny_tes när den ska skapas')
            if ny_tes in tes_filer and f.get('status') == 'vantar':
                F(f'tesbank/oversikt.md: förslag {f.get("id")}: ny_tes {ny_tes!r} finns redan i tesbank/teser/ – använd tes: {ny_tes} i stället')
            if ny_tes not in tes_filer and f.get('status') == 'godkand':
                V(f'tesbank/oversikt.md: förslag {f.get("id")} är godkänt med ny_tes {ny_tes!r}, men tesen finns inte i tesbank/teser/ än')
            if f.get('tema'):
                if not str(ny_tes).startswith('tema-'):
                    F(f'tesbank/oversikt.md: förslag {f.get("id")} är ett tema – ny_tes ska börja med tema- ({ny_tes!r})')
                if f.get('bolag'):
                    F(f'tesbank/oversikt.md: förslag {f.get("id")} är ett tema och ska inte ha bolag')
            elif not f.get('bolag'):
                F(f'tesbank/oversikt.md: förslag {f.get("id")} har ny_tes utan bolag – ange bolagets id (eller tema: true för en tes utan bolag)')
            if not f.get('namn') and (f.get('tema') or f.get('bolag') not in innehav_ids):
                F(f'tesbank/oversikt.md: förslag {f.get("id")} behöver namn (bolagets namn utanför portföljfilerna, eller temats namn)')
        elif f.get('tema'):
            F(f'tesbank/oversikt.md: förslag {f.get("id")} har tema: true utan ny_tes – ange tema-<kortnamn> (eller tes när temat redan finns)')
        if f.get('slag') == 'tes':
            if not str(f.get('citat') or '').strip():
                F(f'tesbank/oversikt.md: förslag {f.get("id")} är en tes (slag: tes) men saknar citat – mina ord ordagrant')
            if f.get('agent') == 'sparringpartnern' and not f.get('sparring'):
                F(f'tesbank/oversikt.md: förslag {f.get("id")} kommer ur sparringen men saknar sparring: <svarets id>')
            if f.get('dom') and f.get('dom') not in ('haller', 'haller-inte', 'oavgjort'):
                F(f'tesbank/oversikt.md: förslag {f.get("id")} har okänd dom {f.get("dom")!r} (haller, haller-inte, oavgjort)')
        # Förslag till åtgärd i förväg på en punkt utan åtgärd (slag iforvag): punkten ska finnas i förslagets tes.
        if f.get('slag') == 'iforvag':
            if not f.get('tes'):
                F(f'tesbank/oversikt.md: förslag {f.get("id")} är en åtgärd i förväg (slag: iforvag) men saknar tes')
            if f.get('punkt') not in alla_punkter:
                F(f'tesbank/oversikt.md: förslag {f.get("id")} är en åtgärd i förväg (slag: iforvag) – punkt {f.get("punkt")!r} finns inte i Tes-banken')
            if 'Förslag:' not in str(f.get('text') or ''):
                F(f'tesbank/oversikt.md: förslag {f.get("id")} (slag: iforvag): texten ska ha åtgärden efter "Förslag:"')
        if f.get('slag') == 'atgard':
            if f.get('atgard') not in ('agent', 'annat'):
                F(f'tesbank/oversikt.md: förslag {f.get("id")} är en åtgärd (slag: atgard) – atgard ska vara agent eller annat')
            if not f.get('sparring'):
                F(f'tesbank/oversikt.md: förslag {f.get("id")} är en åtgärd ur sparringen men saknar sparring: <svarets id>')
        # En regel till Formen (agenten Redaktören, formen/_om-formen.md): raden, avsnittet och numret den får – inget bolag.
        if f.get('slag') == 'form':
            if f.get('agent') != 'redaktoren':
                F(f'tesbank/oversikt.md: förslag {f.get("id")} (slag: form) ska ha agent: redaktoren')
            forandring = f.get('forandring') or 'ny'
            if forandring not in ('ny', 'skarpt', 'exempel', 'sammanslagning', 'borttagning'):
                F(f'tesbank/oversikt.md: förslag {f.get("id")}: forandring ska vara ny, skarpt, exempel, sammanslagning eller borttagning')
            kravs = ('avsnitt', 'form', 'forvantas') if forandring == 'borttagning' else ('regel', 'avsnitt', 'form', 'forvantas')
            for k in kravs:
                if not str(f.get(k) or '').strip():
                    F(f'tesbank/oversikt.md: förslag {f.get("id")} (slag: form) saknar {k} – {"vad som förväntas hända om jag godkänner" if k == "forvantas" else k}')
            if f.get('form') and not re.fullmatch(r'form-\d+', str(f['form'])):
                F(f'tesbank/oversikt.md: förslag {f.get("id")}: form ska vara form-<nummer>')
            if f.get('bolag') or f.get('tes') or f.get('ny_tes'):
                F(f'tesbank/oversikt.md: förslag {f.get("id")} (slag: form) gäller Formen, inte ett bolag eller en tes')
        if f.get('bolag') and f.get('bolag') not in innehav_ids and not ny_tes and f.get('slag') != 'atgard':
            F(f'tesbank/oversikt.md: förslag {f.get("id")} pekar på bolaget {f.get("bolag")!r}, som inte finns i någon portfölj i portfolj/ '
              f'(ett bolag utanför portföljerna behöver ny_tes och namn)')
    return alla_punkter


# ---------------------------------------------------------------- Beslutslogg

def kontrollera_beslut(portfoljer):
    d = yaml_fil('beslutslogg/beslut.yaml')
    if not d:
        F('beslutslogg/beslut.yaml saknas eller är tom')
        return
    sedda = set()
    alla_beslut = {b.get('id'): b for b in d.get('beslut', [])}
    for b in d.get('beslut', []):
        bid = b.get('id', '?')
        if bid in sedda:
            F(f'beslut: id {bid} finns två gånger')
        sedda.add(bid)
        if not ar_datum(b.get('datum')):
            F(f'beslut {bid}: datum saknas eller är ogiltigt')
        if b.get('typ') not in ('kop', 'salj'):
            F(f'beslut {bid}: typ ska vara kop eller salj')
        for k in ('bolag', 'bolag_id', 'atgard', 'motivering', 'flagga', 'datapunkt', 'storlek', 'kurs'):
            if not b.get(k):
                F(f'beslut {bid}: fältet {k} saknas')
        if b.get('portfolj') not in portfoljer:
            F(f'beslut {bid}: portfolj ska vara en av portföljerna i portfolj/ ({", ".join(sorted(portfoljer))}) – '
              f'ange om affären gjordes privat (pa) eller i fonden (globalfond)')
        # Målkursen på en affär som lämnats i chatten ("affär: …"): ett positivt tal med en valuta.
        kontrollera_malkurs(f'beslut {bid}', b)
        # En affär i PA-Mini som speglar en affär i en annan portfölj (samma bolag, riktning och vecka): motiveringen är den
        # affärens, ordagrant, och resten av uppgifterna hämtas därifrån. ingen_motivering: en äldre affär där ingen
        # motivering begärs – motiveringen står då som '–'.
        sp = b.get('speglar')
        if sp is not None:
            m = alla_beslut.get(sp)
            if not m:
                F(f'beslut {bid}: speglar {sp!r} finns inte i Beslutsloggen')
            elif m.get('portfolj') == b.get('portfolj') or m.get('bolag_id') != b.get('bolag_id') or m.get('typ') != b.get('typ'):
                F(f'beslut {bid}: speglar ska peka på en affär i en annan portfölj i samma bolag och riktning')
            elif str(m.get('motivering', '')).strip() in MOTIVERING_SAKNAS or str(b.get('motivering', '')).strip() != str(m.get('motivering', '')).strip():
                F(f'beslut {bid}: en speglad affär har motiveringen ordagrant från {sp}')
        im = b.get('ingen_motivering')
        if im is not None and (im is not True or str(b.get('motivering', '')).strip() not in MOTIVERING_SAKNAS):
            F(f"beslut {bid}: ingen_motivering ska vara true och står bara med motiveringen '–'")
        facit = b.get('facit')
        if not isinstance(facit, dict) or set(facit) - {'1m', '3m', '12m'}:
            F(f'beslut {bid}: facit ska ha nycklarna 1m, 3m och 12m')
        else:
            for h, v in facit.items():
                if v is not None and not (isinstance(v, dict) and v.get('text')):
                    F(f'beslut {bid}: facit {h} ska vara null eller ha en text')


# ---------------------------------------------------------------- Briefer och analyser

def kontrollera_briefer(portfoljer, innehav_ids):
    for p in sorted((ROT / 'briefer').rglob('*')):
        if p.suffix not in ('.md', '.html') or p.name.startswith(('.', '_')):
            continue
        rel = str(p.relative_to(ROT))
        t = p.read_text(encoding='utf-8')
        d, body = frontmatter(t, rel)
        typ = d.get('typ')
        if typ not in ('dag', 'vecka', 'manad'):
            F(f'{rel}: typ saknas eller är okänd')
            continue
        namn = p.stem
        # En brief eller ett brev som bara gäller en portfölj har portfolj i huvudet och -<portfölj> sist i filnamnet.
        portfolj = d.get('portfolj')
        if portfolj is not None:
            if portfolj not in portfoljer:
                F(f'{rel}: portfolj {portfolj!r} finns inte i portfolj/ ({", ".join(sorted(portfoljer))})')
            elif not namn.endswith(f'-{portfolj}'):
                F(f'{rel}: ett brev för en portfölj ska ha -{portfolj} sist i filnamnet')
            else:
                namn = namn[: -len(portfolj) - 1]
        if typ == 'dag':
            m = re.fullmatch(r'(\d{4}-\d{2}-\d{2})(-kvall)?(-tidigare-\d+)?', namn)
            if not m:
                F(f'{rel}: filnamnet ska vara ÅÅÅÅ-MM-DD.md (kväll: ÅÅÅÅ-MM-DD-kvall.md)')
            elif str(d.get('datum')) != m.group(1):
                F(f'{rel}: datum i huvudet ({d.get("datum")}) stämmer inte med filnamnet')
            elif p.parent.name != m.group(1)[:4]:
                F(f'{rel}: filen ska ligga i mappen briefer/dag/{m.group(1)[:4]}/')
        if typ == 'vecka' and str(d.get('vecka')) != namn:
            F(f'{rel}: vecka i huvudet ({d.get("vecka")}) stämmer inte med filnamnet')
        if typ == 'manad' and str(d.get('manad')) != namn:
            F(f'{rel}: manad i huvudet ({d.get("manad")}) stämmer inte med filnamnet')
        # Månadsbrevet (från v1.16): de sparade posterna (sidan Sparat) som brevet tagit med – deras id, sp-….
        sp = d.get('sparat')
        if sp is not None and (not isinstance(sp, list) or not all(isinstance(x, str) and SPARAT_ID.fullmatch(x) for x in sp)):
            F(f'{rel}: sparat ska vara en lista med de sparade posternas id (sp-…)')
        for f in d.get('flaggor') or []:
            if f.get('typ') not in FLAGG:
                F(f'{rel}: flagga med okänd typ {f.get("typ")!r}')
            if not f.get('text'):
                F(f'{rel}: flagga utan text')
        # Morgonbriefens rapporter: innehaven som rapporterat i fönstret (bolagens id) – sajten påminner om en översyn.
        rapp = d.get('rapporter')
        if rapp is not None:
            if not isinstance(rapp, list) or not all(isinstance(x, str) for x in rapp):
                F(f'{rel}: rapporter ska vara en lista med bolagens id (t.ex. [hoist, intrum])')
            else:
                for x in rapp:
                    if x not in innehav_ids:
                        V(f'{rel}: rapporter: {x!r} finns inte i någon portfölj')
        if p.suffix == '.html':
            if re.search(r'<script', body, re.I):
                F(f'{rel}: innehåller <script> – ta bort det')
            if re.search(r'\son[a-z]+\s*=', body, re.I):
                F(f'{rel}: innehåller händelseattribut (onclick= m.fl.) – ta bort dem')
            if 'data:image' in body and d.get('kalla') != 'artefakt':
                V(f'{rel}: bilder inbäddade som data-URI – spara dem i public/bilder/ i stället')
            if not d.get('migrerad') and re.search(r'<style', body, re.I):
                F(f'{rel}: innehåller ett <style>-block – nya briefer har bara inline-stilar (samma HTML går i mailet)')
            if not d.get('migrerad') and re.search(r'<(html|head|body)[\s>]', body, re.I):
                F(f'{rel}: innehåller <html>, <head> eller <body> – filen ska bara ha YAML-huvudet och briefens <div>')
        if p.suffix == '.md' and not d.get('migrerad'):
            kontrollera_markdown(rel, d, body)
        for src in re.findall(r'src="(/bilder/[^"]+)"', body) + re.findall(r'\]\((/bilder/[^)\s]+)', body):
            if not (ROT / 'public' / src.lstrip('/')).exists():
                F(f'{rel}: bilden {src} finns inte i public/')


def kontrollera_markdown(rel: str, d: dict, body: str):
    """Briefer och brev i Markdown (morgonbrief v2.14, veckobrev v1.7, månadsbrev v1.3)."""
    for k in ('fonster', 'underlag', 'ingress', 'rubrik'):
        if k in d and not isinstance(d[k], str):
            F(f'{rel}: {k} ska vara en text')
    for k in ('fem_saker', 'fragor'):
        if k in d and not (isinstance(d[k], list) and all(isinstance(x, str) and x.strip() for x in d[k])):
            F(f'{rel}: {k} ska vara en lista med textrader')
    oppna, i_kod = [], False
    for n, rad in enumerate(body.splitlines(), 1):
        if re.match(r'^(```|~~~)', rad):
            i_kod = not i_kod
        if i_kod:
            continue
        m = re.match(r'^:::\s*(.*?)\s*$', rad)
        if not m:
            if re.match(r'^\s+:::', rad):
                F(f'{rel} rad {n}: ::: ska stå först på raden, utan indrag')
            continue
        delar = m.group(1).split()
        if delar:
            if delar[0] not in BLOCK:
                F(f'{rel} rad {n}: okänt block "::: {delar[0]}" (kända: {", ".join(sorted(BLOCK))})')
            oppna.append((delar[0], n))
        elif oppna:
            oppna.pop()
        else:
            F(f'{rel} rad {n}: ::: stänger ett block som aldrig öppnats')
    for typ, n in oppna:
        F(f'{rel} rad {n}: blocket "::: {typ}" stängs aldrig med :::')
    if re.search(r'<(script|style|iframe)', body, re.I):
        F(f'{rel}: innehåller <script>, <style> eller <iframe> – briefer i Markdown har inga stilar eller skript')
    if re.search(r'<[a-z][^>]*\son[a-z]+\s*=', body, re.I):
        F(f'{rel}: innehåller händelseattribut (onclick= m.fl.) – ta bort dem')
    if re.search(r'<div[^>]*style=', body, re.I):
        F(f'{rel}: innehåller <div style=…> – använd blocken ::: i stället för HTML-layout')
    if 'data:image' in body:
        F(f'{rel}: bilder inbäddade som data-URI – spara dem i public/bilder/ i stället')


# ---------------------------------------------------------------- Kurser och kursnivåer

def kontrollera_kurser(innehav_ids):
    beslut_ids = {str(b.get('bolag_id')) for b in ((yaml_fil('beslutslogg/beslut.yaml') or {}).get('beslut') or [])}
    for p in sorted((ROT / 'kurser').glob('*.y*ml')):
        rel = str(p.relative_to(ROT))
        d = yaml_fil(rel)
        if not isinstance(d, dict):
            F(f'{rel} är tom eller går inte att läsa')
            continue
        if str(d.get('datum')) != p.stem:
            F(f'{rel}: datum i filen ({d.get("datum")}) stämmer inte med filnamnet')
        valutor = d.get('valutor') or {}
        for v, x in valutor.items():
            if not isinstance(x, (int, float)) or x <= 0:
                F(f'{rel}: valutan {v} ska vara ett positivt tal (kronor per enhet)')
        for namn, x in (d.get('index') or {}).items():
            if not isinstance(x, (int, float)) or x <= 0:
                F(f'{rel}: index {namn!r} ska vara ett positivt tal')
        kurser = d.get('kurser')
        if not isinstance(kurser, dict):
            F(f'{rel}: listan kurser saknas')
            continue
        for bid, k in kurser.items():
            if isinstance(k, dict):
                valuta = str(k.get('valuta', '')).upper()
                if not isinstance(k.get('kurs'), (int, float)) or k['kurs'] <= 0:
                    F(f'{rel}: {bid}: kurs ska vara ett positivt tal')
                if valuta == 'GBX':
                    valuta = 'GBP'
                if valuta != 'SEK' and valuta not in valutor:
                    F(f'{rel}: {bid} har kurs i {valuta or "okänd valuta"}, men valutan saknas under valutor')
            elif not isinstance(k, (int, float)) or k <= 0:
                F(f'{rel}: {bid}: kursen ska vara ett tal (kronor) eller {{kurs, valuta}}')
            if bid not in innehav_ids and bid not in beslut_ids:
                V(f'{rel}: {bid} finns inte i någon portfölj i portfolj/ eller i Beslutsloggen')


NIVAER = 'tesbank/kursnivaer.yaml'


def kontrollera_nivaer(innehav_ids, alla_punkter):
    d = yaml_fil(NIVAER)
    if d is None:
        return
    teser_ids = {p.stem for p in (ROT / 'tesbank' / 'teser').glob('*.md')}
    sedda = set()
    for n in (d or {}).get('nivaer') or []:
        nid = n.get('id', '?')
        if nid in sedda:
            F(f'{NIVAER}: id {nid} finns två gånger')
        sedda.add(nid)
        for k in ('bolag', 'typ', 'niva', 'riktning', 'namn', 'kalla'):
            if n.get(k) in (None, ''):
                F(f'{NIVAER}: {nid}: fältet {k} saknas')
        if n.get('typ') not in ('handling', 'varde'):
            F(f'{NIVAER}: {nid}: typ ska vara handling eller varde')
        if n.get('riktning') not in ('over', 'under'):
            F(f'{NIVAER}: {nid}: riktning ska vara over eller under')
        if not isinstance(n.get('niva'), (int, float)):
            F(f'{NIVAER}: {nid}: niva ska vara ett tal')
        if n.get('tes') and n['tes'] not in teser_ids:
            F(f'{NIVAER}: {nid}: tesen {n["tes"]!r} finns inte i tesbank/teser/')
        if n.get('punkt') and n['punkt'] not in alla_punkter:
            F(f'{NIVAER}: {nid}: punkten {n["punkt"]} finns inte i Tes-banken')
        if n.get('bolag') and n['bolag'] not in innehav_ids:
            V(f'{NIVAER}: {nid}: bolaget {n["bolag"]!r} finns inte i någon portfölj')


def dagboksfiler(fran_head=False) -> list[str]:
    if fran_head:
        r = subprocess.run(['git', 'ls-tree', '-r', '--name-only', BAS, 'dagbok/'], cwd=ROT, capture_output=True, text=True)
        filer = r.stdout.split('\n') if r.returncode == 0 else []
    else:
        filer = [str(p.relative_to(ROT)) for p in sorted((ROT / 'dagbok').rglob('*.md'))]
    return [f for f in filer if f.endswith('.md') and not Path(f).name.startswith(('.', '_'))]


TRANS_ID = re.compile(r'^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$')


def kontrollera_transaktioner(portfoljer, innehav_ids) -> set[str]:
    """Uppladdade transaktionslistor i transaktioner/ (sparade av sajten): fälten sajten bygger på. Returnerar affärernas id."""
    ids: set[str] = set()
    mapp = ROT / 'transaktioner'
    if not mapp.is_dir():
        return ids
    # Ett bolag som bara finns i Beslutsloggen (en gammal affär i ett bolag som inte ägs längre) är också känt.
    i_loggen = {str(b.get('bolag_id')) for b in ((yaml_fil('beslutslogg/beslut.yaml') or {}).get('beslut') or [])}
    for p in sorted(mapp.glob('[0-9]*.yaml')):
        rel = str(p.relative_to(ROT))
        d = yaml_fil(rel)
        if not isinstance(d, dict) or not isinstance(d.get('affarer'), list):
            F(f'{rel}: ska ha affarer (en lista)')
            continue
        if not d.get('uppladdad') or not d.get('kalla'):
            F(f'{rel}: uppladdad och kalla ska finnas')
        period = d.get('period')
        if period is not None and not (isinstance(period, dict) and ar_datum(period.get('fran')) and ar_datum(period.get('till'))
                                       and str(period['fran']) <= str(period['till'])):
            F(f'{rel}: period ska ha fran och till som datum, fran före till')
        for a in d['affarer']:
            if not isinstance(a, dict):
                F(f'{rel}: en affär ska vara en post med fält')
                continue
            aid = a.get('id')
            if not aid or not TRANS_ID.match(str(aid)):
                F(f'{rel}: affären saknar id (ÅÅÅÅ-MM-DD-bolag)')
                continue
            if not ar_datum(a.get('datum')):
                F(f'{rel}: {aid}: datum ska vara ÅÅÅÅ-MM-DD')
            if a.get('portfolj') not in portfoljer:
                F(f'{rel}: {aid}: portfolj ska vara en av {", ".join(sorted(portfoljer))}')
            if a.get('typ') not in ('kop', 'salj'):
                F(f'{rel}: {aid}: typ ska vara kop eller salj')
            for falt in ('antal', 'kurs'):
                if not isinstance(a.get(falt), (int, float)) or a[falt] <= 0:
                    F(f'{rel}: {aid}: {falt} ska vara ett tal över noll')
            if a.get('bolag') not in innehav_ids and str(a.get('bolag')) not in i_loggen:
                V(f'{rel}: {aid}: bolaget {a.get("bolag")!r} finns inte i någon portfölj eller i Beslutsloggen')
            ids.add(str(aid))
    return ids


def kontrollera_malkurs(rel, d):
    """Målkursen i en översyn, ett beslut eller en komplettering: frivillig (sedan 30 oktober 2026 också i ett
    beslut), men anges den ska den vara ett positivt tal med en valuta."""
    mk = d.get('malkurs')
    if mk is None:
        return
    if isinstance(mk, bool) or not isinstance(mk, (int, float)) or mk <= 0:
        F(f'{rel}: malkurs ska vara ett positivt tal')
    if not re.fullmatch(r'[A-Z]{3}', str(d.get('valuta') or '')):
        F(f'{rel}: valuta saknas för målkursen (SEK, EUR, USD …)')


def kontrollera_varfor(rel, d):
    """Varför nu och värdedrivarna i ett beslut eller en komplettering."""
    if d.get('varfor') is not None and d['varfor'] not in DAGBOK_VARFOR:
        F(f'{rel}: varfor ska vara en av {", ".join(sorted(DAGBOK_VARFOR))}')
    vd = d.get('vardedrivare')
    if vd is not None:
        if not isinstance(vd, list) or not all(isinstance(x, str) for x in vd):
            F(f'{rel}: vardedrivare ska vara en lista')
        elif len(vd) > 3:
            F(f'{rel}: högst tre värdedrivare')


ANALYS_LANK = re.compile(r'\]\(/analyser/([a-z0-9][a-z0-9-]*)/?\)')


def kontrollera_dagbok(portfoljer, alla_punkter, innehav_ids, signal_ids, transaktions_ids=frozenset(), analys_ids=None):
    """Inläggen i dagbok/: fälten som sajten bygger på (fel stoppar bygget) och hänvisningar (varningar)."""
    filer = dagboksfiler()
    ids = {Path(f).stem for f in filer}
    beslut_ids = {b.get('id') for b in (yaml_fil('beslutslogg/beslut.yaml') or {}).get('beslut', [])} | set(transaktions_ids)
    oversikt, _ = frontmatter(las_text('tesbank/oversikt.md') or '', 'tesbank/oversikt.md')
    forslag = oversikt.get('forslag') or []
    forslag_ids = {f.get('id') for f in forslag}
    text_ids = {Path(f).stem for f in textfiler()}
    utkast_ids = {Path(f).stem for f in mappfiler(ANALYSUTKAST)}
    sparring_ids = set()
    for srel in sparringfiler():
        try:
            sd, _ = frontmatter((ROT / srel).read_text(encoding='utf-8'), srel)
            sparring_ids |= {str(x.get('id')) for x in sd.get('svar') or [] if isinstance(x, dict)}
        except Exception:
            pass
    for rel in filer:
        p = ROT / rel
        t = p.read_text(encoding='utf-8')
        d, body = frontmatter(t, rel)
        m = DAGBOK_NAMN.fullmatch(p.stem)
        if not m:
            F(f'{rel}: filnamnet ska vara ÅÅÅÅ-MM-DD-HHMM-<typ>.md')
        elif p.parent.name != m.group(1)[:4] or p.parent.parent.name != 'dagbok':
            F(f'{rel}: filen ska ligga i mappen dagbok/{m.group(1)[:4]}/')
        typ = d.get('typ')
        if typ not in DAGBOK_TYPER:
            F(f'{rel}: typ ska vara en av {", ".join(sorted(DAGBOK_TYPER))}')
            continue
        skriven = d.get('skriven')
        if isinstance(skriven, str):
            try:
                skriven = dt.datetime.fromisoformat(skriven)
            except ValueError:
                skriven = None
        if not isinstance(skriven, dt.datetime):
            F(f'{rel}: skriven saknas eller är inte en tidpunkt (ÅÅÅÅ-MM-DDTtt:mm:ss+01:00)')
        elif m and skriven.date().isoformat() != m.group(1):
            F(f'{rel}: datumet i filnamnet stämmer inte med skriven ({skriven.date()})')
        if not ar_datum(d.get('datum')):
            F(f'{rel}: datum saknas eller är inte ÅÅÅÅ-MM-DD')
        if not body.strip():
            F(f'{rel}: texten saknas')
        if re.search(r'<(script|style|iframe)', body, re.I) or re.search(r'<[a-z][^>]*\son[a-z]+\s*=', body, re.I):
            F(f'{rel}: texten innehåller skript, stilar eller händelseattribut')
        # Bilderna som inlägget länkar (inklistrade på skrivsidan, sparade i public/bilder/dagbok/). Ett sparat inlägg
        # går inte att ändra, så en bild som saknas är en varning – inte ett stopp för bygget.
        for src in re.findall(r'\]\((/bilder/[^)\s]+)\)', body):
            if not (ROT / 'public' / src.lstrip('/')).exists():
                V(f'{rel}: bilden {src} finns inte i public/')
        # Analyserna som inlägget hänvisar till (bifogade eller länkade på skrivsidan): sidan ska finnas.
        if analys_ids is not None:
            for aid in ANALYS_LANK.findall(body):
                if aid not in analys_ids:
                    V(f'{rel}: analysen {aid} finns inte i analyser/ (/analyser/{aid}/)')
        bolag = d.get('bolag', [])
        if not isinstance(bolag, list) or not all(isinstance(b, str) for b in bolag):
            F(f'{rel}: bolag ska vara en lista')
        if d.get('portfolj') is not None and d.get('portfolj') not in portfoljer:
            V(f'{rel}: portfolj {d.get("portfolj")!r} finns inte i portfolj/ ({", ".join(sorted(portfoljer))})')
        if typ == 'beslut':
            if not d.get('portfolj'):
                F(f'{rel}: ett beslut ska ha portfolj (pa, pa-mini eller globalfond)')
            # Övertygelsen är obligatorisk för varje affär sedan 2026-10-29 (sajten och Workern kräver den); äldre inlägg utan står kvar.
            if d.get('overtygelse') is None and str(d.get('skriven') or '') >= '2026-10-29T11':
                F(f'{rel}: ett beslut ska ha overtygelse (1–5)')
            if not bolag:
                F(f'{rel}: ett beslut ska ha bolag')
            ov = d.get('overtygelse')
            if ov is not None and not (isinstance(ov, int) and 1 <= ov <= 5):
                F(f'{rel}: overtygelse ska vara 1–5')
            if d.get('forvantan_datum') is not None and not ar_datum(d.get('forvantan_datum')):
                F(f'{rel}: forvantan_datum ska vara ÅÅÅÅ-MM-DD')
            for s in d.get('skal') or []:
                if s not in DAGBOK_SKAL:
                    V(f'{rel}: okänd typ av skäl {s!r}')
            kontrollera_varfor(rel, d)
            if d.get('varfor') is None and str(d.get('skriven') or '') >= DAGBOK_VARFOR_FRAN:
                # En komplettering ur kön (avser_beslut) av en äldre affär får sakna svaret – Workern tar emot den, och
                # ett fel här stoppade bygget för alla. Kön frågar igen; varningen syns här.
                (V if d.get('avser_beslut') else F)(f'{rel}: ett beslut ska ha varfor (vad som avgjorde att det blev nu)')
            for x in d.get('trots_mot') or []:
                if x not in DAGBOK_TROTS:
                    F(f'{rel}: trots_mot ska vara bevaka, atgard eller utan-tes – inte {x!r}')
            # Vikten och målvikten när beslutet skrevs (ögonblicksbild ur formuläret, sedan 30 okt 2026): procent 0–100.
            k = d.get('kontext')
            if k is not None:
                if not isinstance(k, dict) or not set(k) <= {'vikt', 'malvikt'}:
                    F(f'{rel}: kontext ska ha vikt och/eller malvikt')
                else:
                    for f_, x in k.items():
                        if x is not None and (isinstance(x, bool) or not isinstance(x, (int, float)) or not 0 <= x <= 100):
                            F(f'{rel}: kontext.{f_} ska vara procent (0–100)')
            if d.get('avser_beslut') and d['avser_beslut'] not in beslut_ids:
                V(f'{rel}: avser_beslut {d["avser_beslut"]} finns varken i Beslutsloggen eller bland de uppladdade transaktionerna')
            kontrollera_malkurs(rel, d)
        if typ == 'komplettering':
            if not d.get('avser_beslut'):
                F(f'{rel}: en komplettering ska ha avser_beslut')
            elif d['avser_beslut'] not in beslut_ids:
                V(f'{rel}: avser_beslut {d["avser_beslut"]} finns varken i Beslutsloggen eller bland de uppladdade transaktionerna')
            ov = d.get('overtygelse')
            if ov is not None and not (isinstance(ov, int) and 1 <= ov <= 5):
                F(f'{rel}: overtygelse ska vara 1–5')
            for s_ in d.get('skal') or []:
                if s_ not in DAGBOK_SKAL:
                    V(f'{rel}: okänd typ av skäl {s_!r}')
            kontrollera_varfor(rel, d)
            kontrollera_malkurs(rel, d)
        if typ == 'bedomning':
            # Min bedömning av ett innehav för Portföljkonstruktion: ett bolag, portföljen, övertygelse och risk/reward.
            if len(bolag) != 1:
                F(f'{rel}: en bedömning gäller ett bolag')
            elif bolag[0] not in innehav_ids:
                V(f'{rel}: bolaget {bolag[0]!r} finns inte i någon portfölj')
            if not d.get('portfolj'):
                F(f'{rel}: en bedömning ska ha portfolj (pa, pa-mini eller globalfond)')
            for falt in ('overtygelse', 'risk_reward'):
                v_ = d.get(falt)
                if not (isinstance(v_, int) and 1 <= v_ <= 5):
                    F(f'{rel}: {falt} ska vara 1–5')
            if d.get('korg') is not None and d['korg'] not in DAGBOK_KORG:
                F(f'{rel}: korg ska vara en av {", ".join(sorted(DAGBOK_KORG))}')
            for falt in ('vardedrivare', 'faktorer'):
                lista = d.get(falt) or []
                if not isinstance(lista, list) or not all(isinstance(x, str) for x in lista):
                    F(f'{rel}: {falt} ska vara en lista')
            # Möjlighetstavlan: värdetillväxten per år (procent) och målkursen – båda frivilliga.
            vt = d.get('vardetillvaxt')
            if vt is not None and (isinstance(vt, bool) or not isinstance(vt, (int, float)) or not -20 <= vt <= 50):
                F(f'{rel}: vardetillvaxt ska vara procent per år mellan -20 och 50')
            kontrollera_malkurs(rel, d)
        if typ == 'dcf':
            # En DCF för ett bolag (sidan /dcf/<bolag>/): antagandena, utgångsläget och värdet när den sparades. Det senaste
            # inlägget per bolag är bolagets DCF; målkursen är frivillig.
            if len(bolag) != 1:
                F(f'{rel}: en DCF gäller ett bolag')
            ar_tal = lambda x: isinstance(x, (int, float)) and not isinstance(x, bool)
            a = d.get('antaganden')
            if not isinstance(a, dict):
                F(f'{rel}: antaganden saknas')
            elif a.get('version') == 2:
                for f_, (lo, hi) in {**DCF_RADER, **DCF_RADER_VALFRIA}.items():
                    v_ = a.get(f_)
                    if v_ is None and f_ in DCF_RADER_VALFRIA:
                        continue
                    if not (isinstance(v_, list) and len(v_) == 10 and all(x is None or (ar_tal(x) and lo <= x <= hi) for x in v_)):
                        F(f'{rel}: antaganden.{f_} ska vara tio tal eller tomma (år 1–10) mellan {lo} och {hi}')
                if a.get('drivare') not in (None, 'ebit', 'ebita'):
                    F(f'{rel}: antaganden.drivare ska vara ebit eller ebita')
                if a.get('ppa_avdrag') not in (None, True, False):
                    F(f'{rel}: antaganden.ppa_avdrag ska vara true eller false')
                for f_, (lo, hi) in DCF_KRAV.items():
                    v_ = a.get(f_)
                    if not (ar_tal(v_) and lo <= v_ <= hi):
                        F(f'{rel}: antaganden.{f_} ska vara ett tal mellan {lo} och {hi}')
            else:
                for f_, (lo, hi) in DCF_AR.items():
                    v_ = a.get(f_)
                    if not (isinstance(v_, list) and len(v_) == 3 and all(ar_tal(x) and lo <= x <= hi for x in v_)):
                        F(f'{rel}: antaganden.{f_} ska vara tre tal (år 1–3) mellan {lo} och {hi}')
                for f_, (lo, hi) in DCF_TAL.items():
                    v_ = a.get(f_)
                    if not (ar_tal(v_) and lo <= v_ <= hi):
                        F(f'{rel}: antaganden.{f_} ska vara ett tal mellan {lo} och {hi}')
            if isinstance(a, dict):
                if a.get('terminal') not in (1, 2):
                    F(f'{rel}: antaganden.terminal ska vara 1 eller 2')
                tr = a.get('terminal_roic')
                if tr is not None and not (ar_tal(tr) and 1 <= tr <= 200):
                    F(f'{rel}: antaganden.terminal_roic ska vara mellan 1 och 200')
                if ar_tal(a.get('g')) and ar_tal(a.get('avkastningskrav')) and a['g'] >= a['avkastningskrav']:
                    F(f'{rel}: antaganden.g ska vara lägre än avkastningskravet')
            b_ = d.get('bas')
            if not isinstance(b_, dict):
                F(f'{rel}: bas (utgångsläget) saknas')
            else:
                if not (isinstance(b_.get('ar'), int) and 1990 <= b_['ar'] <= 2100):
                    F(f'{rel}: bas.ar ska vara senaste helåret')
                for f_ in DCF_BAS:
                    if not ar_tal(b_.get(f_)):
                        F(f'{rel}: bas.{f_} ska vara ett tal')
                for f_ in ('rapportvaluta', 'kursvaluta'):
                    if not re.fullmatch(r'[A-Z]{3}', str(b_.get(f_) or '')):
                        F(f'{rel}: bas.{f_} ska vara en valuta (SEK, EUR …)')
                u_ = b_.get('utfall')
                if u_ is not None and not (isinstance(u_, dict) and all((k in DCF_RADER or k in DCF_RADER_VALFRIA) and ar_tal(v) for k, v in u_.items())):
                    F(f'{rel}: bas.utfall ska vara drivarna (procent) senaste helåret')
                # Helårets slut och värderingsdagen (ÅÅÅÅ-MM-DD, YAML kan läsa dem som datum): dagen inom året efter helåret.
                def iso_dag(x):
                    if isinstance(x, dt.date):
                        return x.isoformat()[:10]
                    return x if isinstance(x, str) and re.fullmatch(r'\d{4}-\d{2}-\d{2}', x) else None
                slut_, dag_ = b_.get('slut'), b_.get('dag')
                if slut_ is not None and iso_dag(slut_) is None:
                    F(f'{rel}: bas.slut ska vara helårets slut (ÅÅÅÅ-MM-DD)')
                if dag_ is not None:
                    if iso_dag(dag_) is None:
                        F(f'{rel}: bas.dag ska vara värderingsdagen (ÅÅÅÅ-MM-DD)')
                    elif slut_ is not None and iso_dag(slut_):
                        dagar = (dt.date.fromisoformat(iso_dag(dag_)) - dt.date.fromisoformat(iso_dag(slut_))).days
                        if not 0 <= dagar <= 366:
                            F(f'{rel}: bas.dag ska ligga inom året efter helåret')
                for f_ in ('nettoskuld0', 'ppa0'):
                    if b_.get(f_) is not None and not ar_tal(b_[f_]):
                        F(f'{rel}: bas.{f_} ska vara ett tal')
                if ar_tal(b_.get('ppa0')) and b_['ppa0'] < 0:
                    F(f'{rel}: bas.ppa0 (förvärvsavskrivningarna) ska vara positivt')
                ph = b_.get('ppa_hist')
                if ph is not None:
                    ar_b = b_.get('ar')
                    if not (
                        isinstance(ph, dict)
                        and all(re.fullmatch(r'\d{4}', str(k)) and ar_tal(v) and v >= 0 for k, v in ph.items())
                        and (not isinstance(ar_b, int) or all(ar_b - 12 <= int(k) < ar_b for k in ph))
                    ):
                        F(f'{rel}: bas.ppa_hist ska vara förvärvsavskrivningarna i miljoner per år, de tolv åren före senaste helåret')
                br = b_.get('brygga')
                if br is not None and not (
                    isinstance(br, dict) and all(k in DCF_BRYGGA and ar_tal(v) and DCF_BRYGGA[k][0] <= v <= DCF_BRYGGA[k][1] for k, v in br.items())
                ):
                    F(f'{rel}: bas.brygga ska vara {", ".join(DCF_BRYGGA)} i miljoner (positiva utom övrigt)')
                bal = b_.get('balans')
                if bal is not None and not (isinstance(bal, dict) and all(ar_tal(bal.get(k)) for k in DCF_BALANS)):
                    F(f'{rel}: bas.balans ska ha {", ".join(DCF_BALANS)}')
            r_ = d.get('resultat')
            if not (isinstance(r_, dict) and ar_tal(r_.get('varde'))):
                F(f'{rel}: resultat.varde (värdet per aktie) saknas')
            if d.get('ticker') is not None and not re.fullmatch(r'[A-Z0-9][A-Z0-9.\-]{0,19}', str(d['ticker'])):
                F(f'{rel}: ticker skrivs som på Yahoo Finance (KAR.ST, MSFT)')
            kontrollera_malkurs(rel, d)
        if typ == 'oversyn':
            if len(bolag) != 1:
                F(f'{rel}: en översyn gäller ett bolag')
            elif bolag[0] not in innehav_ids:
                V(f'{rel}: bolaget {bolag[0]!r} finns inte i någon portfölj')
            if d.get('anledning') is not None and d['anledning'] not in DAGBOK_ANLEDNING:
                F(f'{rel}: anledning ska vara en av {", ".join(sorted(DAGBOK_ANLEDNING))}')
            if d.get('tesen') is not None and d['tesen'] not in DAGBOK_TESEN:
                F(f'{rel}: tesen ska vara en av {", ".join(sorted(DAGBOK_TESEN))}')
            kontrollera_malkurs(rel, d)
            if d.get('signal') and d['signal'] not in signal_ids:
                V(f'{rel}: signalen {d["signal"]} finns inte i bevakning/signaler/')
        if typ == 'malkurs':
            # En målkurs satt direkt (rutan Sätt målkurs): ett bolag, målkursen med valuta och frivilligt hur den satts
            # och ett spann – det låga fallet på eller under målkursen, det höga på eller över.
            if len(bolag) != 1:
                F(f'{rel}: en målkurs gäller ett bolag')
            if d.get('malkurs') is None:
                F(f'{rel}: malkurs saknas')
            kontrollera_malkurs(rel, d)
            if d.get('metod') is not None and d['metod'] not in DAGBOK_METOD:
                F(f'{rel}: metod ska vara en av {", ".join(sorted(DAGBOK_METOD))}')
            mk_ = d.get('malkurs')
            ar_mk = isinstance(mk_, (int, float)) and not isinstance(mk_, bool)
            for falt, ok in (('malkurs_lag', lambda x: x <= mk_), ('malkurs_hog', lambda x: x >= mk_)):
                v_ = d.get(falt)
                if v_ is None:
                    continue
                if isinstance(v_, bool) or not isinstance(v_, (int, float)) or v_ <= 0:
                    F(f'{rel}: {falt} ska vara ett positivt tal')
                elif ar_mk and not ok(v_):
                    F(f'{rel}: {falt} ska ligga {"under" if falt == "malkurs_lag" else "över"} målkursen')
        if typ == 'tanke':
            for x in d.get('markning') or []:
                if x not in DAGBOK_MARKNING:
                    F(f'{rel}: okänd markning {x!r} (kända: {", ".join(sorted(DAGBOK_MARKNING))})')
            effekt = d.get('tes_effekt') or {}
            if not isinstance(effekt, dict) or any(v not in DAGBOK_EFFEKT for v in effekt.values()):
                F(f'{rel}: tes_effekt ska vara bolag: starkare, oforandrad eller svagare')
        if typ == 'ide':
            if not re.fullmatch(r'\d{4}-\d{2}-\d{2}(-[a-z0-9-]{1,30})?', str(d.get('ide') or '')) or not d.get('ide_ticker') or d.get('ide_dom') not in ('nej', 'angrat'):
                F(f'{rel}: en dom över en idé har ide (körningens id), ide_ticker och ide_dom (nej eller angrat)')
        if typ == 'bevakningslista':
            if len(bolag) != 1 or not BOLAG_RE.fullmatch(str(bolag[0])):
                F(f'{rel}: ett inlägg på bevakningslistan gäller ett bolag (dess id)')
            if d.get('borttagen') is not None and d['borttagen'] is not True:
                F(f'{rel}: borttagen ska vara true')
            if not d.get('borttagen'):
                if d.get('roll') not in BEV_ROLL:
                    F(f'{rel}: roll ska vara en av {", ".join(sorted(BEV_ROLL))}')
                if d.get('niva') not in BEV_NIVA:
                    F(f'{rel}: niva ska vara folj eller noga')
            till = d.get('till')
            if till is not None and (not isinstance(till, list) or not all(isinstance(x, str) and BOLAG_RE.fullmatch(x) for x in till)):
                F(f'{rel}: till ska vara en lista med id (innehaven, indexet eller tesen)')
            if d.get('utan_ord') is not None and d['utan_ord'] is not True:
                F(f'{rel}: utan_ord ska vara true')
        if typ == 'pipeline':
            if len(bolag) != 1:
                F(f'{rel}: ett inlägg på analyslistan gäller ett bolag')
            if d.get('steg') not in DAGBOK_STEG:
                F(f'{rel}: steg ska vara en av {", ".join(sorted(DAGBOK_STEG))}')
            pr = d.get('prioritet')
            if pr is not None and not (isinstance(pr, int) and 1 <= pr <= 3):
                F(f'{rel}: prioritet ska vara 1–3')
            # En flytt (dragen på sidan Analyslistan): bara en ny plats på listan – prioriteten och fore – eller i
            # Djupanalys (steg: djup) – bara fore, utan prioritet.
            if d.get('flytt') is not None:
                if d['flytt'] is not True:
                    F(f'{rel}: flytt ska vara true')
                if d.get('steg') not in ('lista', 'djup'):
                    F(f'{rel}: en flytt gäller ett bolag på listan (steg: lista) eller i Djupanalys (steg: djup)')
                if d.get('steg') == 'lista' and pr is None:
                    F(f'{rel}: en flytt på listan ska ha prioritet')
                if d.get('steg') == 'djup' and pr is not None:
                    F(f'{rel}: en flytt i Djupanalys har ingen prioritet')
            # Med ett klick (knappen Djupanalys): till Djupanalys utan prioritet, eller – Ångra – tillbaka på listan
            # med prioritet.
            if d.get('snabb') is not None:
                if d['snabb'] is not True:
                    F(f'{rel}: snabb ska vara true')
                if d.get('steg') not in ('lista', 'djup'):
                    F(f'{rel}: med ett klick går ett bolag till Djupanalys (steg: djup) eller tillbaka på listan (steg: lista)')
                if d.get('steg') == 'lista' and pr is None:
                    F(f'{rel}: tillbaka på listan med ett klick ska ha prioritet')
                if d.get('steg') == 'djup' and pr is not None:
                    F(f'{rel}: till Djupanalys med ett klick har ingen prioritet')
            fore = d.get('fore')
            if fore is not None and not (isinstance(fore, str) and re.fullmatch(r'[a-z0-9][a-z0-9-]{0,39}', fore)):
                F(f'{rel}: fore ska vara ett bolags id på listan')
            if d.get('dom') is not None and d['dom'] not in DAGBOK_DOM:
                F(f'{rel}: dom ska vara en av {", ".join(sorted(DAGBOK_DOM))}')
            if d.get('steg') == 'avfardad' and not d.get('vaknar'):
                F(f'{rel}: ett avfärdat bolag ska ha vaknar (vad som gör det intressant igen)')
            if d.get('saljanalys') is not None and (d['saljanalys'] is not True or d.get('steg') != 'avfardad'):
                F(f'{rel}: saljanalys ska vara true, och bara när bolaget avfärdas (steg: avfardad)')
            if d.get('kalla_ide') is not None and (d['kalla_ide'] not in IDEKALLA or d.get('steg') != 'lista'):
                F(f'{rel}: kalla_ide ska vara en av {", ".join(sorted(IDEKALLA))}, och bara när bolaget läggs på listan')
        if typ == 'salt':
            if len(bolag) != 1:
                F(f'{rel}: ett inlägg om ett sålt innehav gäller ett bolag')
            elif bolag[0] not in innehav_ids:
                V(f'{rel}: bolaget {bolag[0]!r} finns inte i någon portfölj')
            if not d.get('portfolj'):
                F(f'{rel}: ett sålt innehav ska ha portfolj (pa, pa-mini eller globalfond)')
            vk = d.get('vaknar_kurs')
            if vk is not None:
                if isinstance(vk, bool) or not isinstance(vk, (int, float)) or vk <= 0:
                    F(f'{rel}: vaknar_kurs ska vara ett positivt tal')
                if not re.fullmatch(r'[A-Z]{3}', str(d.get('valuta') or '')):
                    F(f'{rel}: valuta saknas för kursnivån (SEK, EUR, USD …)')
                if d.get('riktning') not in DAGBOK_RIKTNING:
                    F(f'{rel}: riktning ska vara under eller over')
            if d.get('slapp') is not None and not isinstance(d.get('slapp'), bool):
                F(f'{rel}: slapp ska vara true eller false')
            if not d.get('slapp') and not d.get('vaknar') and vk is None:
                F(f'{rel}: ett sålt innehav ska ha vaknar, vaknar_kurs eller slapp')
        if typ == 'veckoplan':
            if not re.fullmatch(r'\d{4}-V\d{2}', str(d.get('vecka') or '')):
                F(f'{rel}: vecka ska vara ÅÅÅÅ-Vxx')
            if not (d.get('mal') or d.get('gora')):
                F(f'{rel}: veckoplanen ska ha mal eller gora')
        if typ == 'avbock':
            if not d.get('avser') or d['avser'] not in ids:
                V(f'{rel}: avser {d.get("avser")} finns inte i dagboken')
            if not d.get('klart'):
                F(f'{rel}: klart saknas')
            if 'angrad' in d and d['angrad'] is not True:
                F(f'{rel}: angrad ska vara true när den finns')
        if typ == 'atgard':
            if d.get('val') not in DAGBOK_VAL:
                F(f'{rel}: val ska vara en av {", ".join(sorted(DAGBOK_VAL))}')
            if not d.get('punkt'):
                F(f'{rel}: punkt saknas')
            elif d['punkt'] not in alla_punkter:
                V(f'{rel}: punkten {d["punkt"]} finns inte i Tes-banken')
        if typ == 'uppfoljning' and d.get('avser_beslut'):
            # Uppföljning av ett stort utfall: beslutet i Beslutsloggen, horisonten och utfallet mot index.
            # Från kön Följ upp också en förväntan som passerat: beslutets inlägg (avser) och posten i
            # Beslutsloggen, utan horisont.
            if d['avser_beslut'] not in beslut_ids:
                V(f'{rel}: avser_beslut {d["avser_beslut"]} finns inte i Beslutsloggen')
            if d.get('avser'):
                if d['avser'] not in ids:
                    V(f'{rel}: inlägget {d["avser"]} finns inte i dagboken')
                if d.get('horisont') is not None and d.get('horisont') not in DAGBOK_HORISONT:
                    F(f'{rel}: horisont ska vara 3m, 6m eller 12m')
            elif d.get('horisont') not in DAGBOK_HORISONT:
                F(f'{rel}: horisont ska vara 3m, 6m eller 12m')
            u = d.get('utfall')
            if u is not None and (isinstance(u, bool) or not isinstance(u, (int, float))):
                F(f'{rel}: utfall ska vara ett tal (procentenheter mot index)')
        elif typ in ('uppfoljning', 'tillagg'):
            if not d.get('avser'):
                F(f'{rel}: avser saknas – vilket inlägg gäller det?')
            elif d['avser'] not in ids:
                V(f'{rel}: inlägget {d["avser"]} finns inte i dagboken')
            u = d.get('utfall')
            if typ == 'uppfoljning' and u is not None and (isinstance(u, bool) or not isinstance(u, (int, float))):
                F(f'{rel}: utfall ska vara ett tal (procentenheter mot index)')
        if typ == 'uppfoljning' and d.get('utan_ord') is not None and d['utan_ord'] is not True:
            F(f'{rel}: utan_ord ska vara true')
        if typ == 'uppfoljning' and d.get('bedomning') not in DAGBOK_BEDOMNING:
            F(f'{rel}: bedomning ska vara en av {", ".join(sorted(DAGBOK_BEDOMNING))}')
        if typ == 'uppfoljning' and d.get('lardom') is not None and (not isinstance(d['lardom'], str) or len(d['lardom']) > 300):
            F(f'{rel}: lardom ska vara en mening – text, högst 300 tecken')
        if typ == 'markering':
            # Markeringar i en text på sajten (src/lib/markeringar.ts): sidan, titeln och markeringarna – id, ändringens
            # id, färgen (gul, gron, rod) och den markerade texten, eller borttagen: true.
            if not isinstance(d.get('sida'), str) or not MK_SIDA.fullmatch(d['sida']) or '//' in d['sida']:
                F(f'{rel}: sida ska vara sidans adress, t.ex. /forstudie/2026-10-31-amazon/')
            if not isinstance(d.get('titel'), str) or not d['titel'].strip():
                F(f'{rel}: titel saknas')
            mk = d.get('markeringar')
            if not isinstance(mk, list) or not mk:
                F(f'{rel}: markeringar ska vara en lista med minst en markering')
                mk = []
            for i, m in enumerate(mk, 1):
                if not isinstance(m, dict):
                    F(f'{rel}: markering {i} ska vara en post med id, andring, farg och citat')
                    continue
                if not MK_ID.fullmatch(str(m.get('id', ''))):
                    F(f'{rel}: markering {i}: id ska vara mk- och 6–24 tecken')
                if not MK_ANDRING.fullmatch(str(m.get('andring', ''))):
                    F(f'{rel}: markering {i}: andring saknas')
                if not isinstance(m.get('citat'), str) or not m['citat'].strip():
                    F(f'{rel}: markering {i}: citat (den markerade texten) saknas')
                if m.get('borttagen') is not True and m.get('farg') not in ('gul', 'gron', 'rod'):
                    F(f'{rel}: markering {i}: farg ska vara gul, gron eller rod')
                for k in ('fore', 'efter', 'rubrik', 'kommentar'):
                    if m.get(k) is not None and not isinstance(m[k], str):
                        F(f'{rel}: markering {i}: {k} ska vara text')
        if typ == 'sparat':
            # Det jag sparat (knappen Spara, sidan /sparat/): id:t och – utom när posten tas bort – vad som sparats,
            # platsen (sidan och ankaret, eller länken), titeln och märket Att skriva om (skriva; det gamla märket
            # manadsbrev läses som det). Det senaste per id gäller.
            if not SPARAT_ID.fullmatch(str(d.get('sparat') or '')):
                F(f'{rel}: sparat ska vara den sparade postens id (sp-…)')
            if d.get('borttagen') is not True:
                slag = d.get('slag')
                if slag not in SPARAT_SLAG:
                    F(f'{rel}: slag ska vara en av {", ".join(sorted(SPARAT_SLAG))}')
                if not isinstance(d.get('titel'), str) or not d['titel'].strip():
                    F(f'{rel}: titel saknas')
                if slag in ('sparring', 'markering', 'sida'):
                    if not isinstance(d.get('sida'), str) or not MK_SIDA.fullmatch(d['sida']) or '//' in d['sida']:
                        F(f'{rel}: sida ska vara sidans adress, t.ex. /sparring/')
                    ank = d.get('ankare')
                    if ank is not None and not SPARAT_ANKARE.fullmatch(str(ank)):
                        F(f'{rel}: ankare ska vara svarets eller markeringens id')
                    if slag in ('sparring', 'markering') and not ank:
                        F(f'{rel}: ankare saknas – svarets eller markeringens id')
                    if slag == 'sparring' and ank and str(ank) not in sparring_ids:
                        V(f'{rel}: svaret {ank} finns inte i sparring/')
                if slag == 'lank' and not re.fullmatch(r'https?://[^\s]+\.[^\s]+', str(d.get('url') or '')):
                    F(f'{rel}: url ska vara länken, https://…')
                if slag == 'anteckning' and not str(d.get('kommentar') or '').strip():
                    F(f'{rel}: anteckningen (kommentar) saknas')
                for k in ('skriva', 'manadsbrev'):
                    if d.get(k) is not None and not isinstance(d[k], bool):
                        F(f'{rel}: {k} ska vara true eller false')
                for k in ('ankare', 'url', 'rubrik', 'utdrag', 'kommentar', 'tema'):
                    if d.get(k) is not None and not isinstance(d[k], str):
                        F(f'{rel}: {k} ska vara text')
        if typ == 'anteckning':
            # Min anteckning om ett bolag (sidan /anteckningar/): id:t och – utom när den tas bort – sorten och titeln;
            # bolagen som id:n. Det senaste inlägget per id gäller; prova = Sparringpartnern prövar den versionen.
            if not ANTECKNING_ID.fullmatch(str(d.get('anteckning') or '')):
                F(f'{rel}: anteckning ska vara anteckningens id (an-…)')
            if d.get('borttagen') is not None and d['borttagen'] is not True:
                F(f'{rel}: borttagen ska vara true')
            if d.get('borttagen') is not True:
                if d.get('sort') not in ANTECKNING_SORT:
                    F(f'{rel}: sort ska vara en av {", ".join(sorted(ANTECKNING_SORT))}')
                if not isinstance(d.get('titel'), str) or not d['titel'].strip():
                    F(f'{rel}: titel saknas')
            if d.get('prova') is not None and d['prova'] is not True:
                F(f'{rel}: prova ska vara true')
            bn = d.get('bolagsnamn')
            if bn is not None and (not isinstance(bn, dict) or not all(isinstance(k, str) and isinstance(v, str) and k in (bolag or []) for k, v in bn.items())):
                F(f'{rel}: bolagsnamn ska vara namnen på anteckningens bolag (id: namn)')
            for b in bolag if isinstance(bolag, list) else []:
                if not re.fullmatch(r'[a-z0-9][a-z0-9-]{0,59}', str(b)):
                    F(f'{rel}: bolagen i en anteckning anges med id (små bokstäver och bindestreck) – inte {b!r}')
        if typ == 'databank':
            # Min analys i Analysdatabanken: ett bolag, utkastet (eller avfärdandet, för en uppföljning) och beskedet.
            if len(bolag) != 1:
                F(f'{rel}: en analys gäller ett bolag')
            besked = d.get('besked')
            av = str(d.get('avser') or '')
            if besked not in DATABANK_BESKED:
                F(f'{rel}: besked ska vara en av {", ".join(sorted(DATABANK_BESKED))}')
            elif besked == 'uppfoljd':
                if av not in ids:
                    V(f'{rel}: avfärdandet {av} finns inte i dagboken')
                if d.get('horisont') not in DAGBOK_HORISONT:
                    F(f'{rel}: horisont ska vara 3m, 6m eller 12m')
                if d.get('bedomning') is not None and d['bedomning'] not in DAGBOK_BEDOMNING:
                    F(f'{rel}: bedomning ska vara en av {", ".join(sorted(DAGBOK_BEDOMNING))}')
            else:
                if not re.fullmatch(r'\d{4}-\d{2}-\d{2}-[a-z0-9][a-z0-9-]*', av):
                    F(f'{rel}: avser ska vara utkastets id i {ANALYSUTKAST} (ÅÅÅÅ-MM-DD-<bolag>)')
                elif av not in utkast_ids:
                    V(f'{rel}: utkastet {av} finns inte i {ANALYSUTKAST}')
                if besked in ('version', 'godkand') and len(body.strip()) < 200:
                    F(f'{rel}: en version och en godkänd analys har hela analysen som text')
            if besked == 'godkand':
                mk = d.get('malkurs')
                if not isinstance(mk, (int, float)) or isinstance(mk, bool) or mk <= 0 or not re.fullmatch(r'[A-Z]{3}', str(d.get('valuta') or '')):
                    F(f'{rel}: en godkänd analys har riktkursen (malkurs) och valutan')
                for k in ('overtygelse', 'risk_reward'):
                    if not (isinstance(d.get(k), int) and 1 <= d[k] <= 5):
                        F(f'{rel}: en godkänd analys har {k} 1–5')
                lag, hog = d.get('kop_lag'), d.get('kop_hog')
                for k, v in (('kop_lag', lag), ('kop_hog', hog)):
                    if v is not None and (not isinstance(v, (int, float)) or isinstance(v, bool) or v <= 0):
                        F(f'{rel}: {k} ska vara ett positivt tal')
                if isinstance(lag, (int, float)) and isinstance(hog, (int, float)) and lag > hog:
                    F(f'{rel}: köpintervallet – kop_lag ska vara lägre än kop_hog')
        if typ == 'text':
            # Mitt besked om en text i texter/ (knapparna på /texter/<id>/): textens id och beskedet; slutlig bara när
            # texten är den slutliga versionen jag skickade eller publicerade (mina ord). Det senaste per text gäller.
            av = str(d.get('avser') or '')
            if not TEXT_ID.fullmatch(av):
                F(f'{rel}: avser ska vara textens id (ÅÅÅÅ-MM-DD-<slag>-<kortnamn>)')
            elif av not in text_ids:
                V(f'{rel}: texten {av} finns inte i texter/')
            if d.get('besked') not in TEXT_BESKED:
                F(f'{rel}: besked ska vara en av {", ".join(sorted(TEXT_BESKED))}')
            if d.get('slutlig') is not None and (d['slutlig'] is not True or d.get('besked') not in ('skickad', 'publicerad')):
                F(f'{rel}: slutlig står bara på en skickad eller publicerad text, som true')
        if typ == 'forslag':
            # Mitt besked om ett förslag i Tes-banken (knapparna under Att göra): förslagets id och beskedet.
            if not re.fullmatch(r'F\d{1,4}', str(d.get('forslag') or '')):
                F(f'{rel}: forslag ska vara förslagets id i tesbank/oversikt.md (F1, F2 …)')
            elif d['forslag'] not in forslag_ids:
                V(f'{rel}: förslaget {d["forslag"]} finns inte i tesbank/oversikt.md')
            if d.get('besked') not in DAGBOK_BESKED:
                F(f'{rel}: besked ska vara en av {", ".join(sorted(DAGBOK_BESKED))}')
        if typ == 'simulering':
            # En sparad simulering (sidan Portföljsimulering): portföljen, namnet och målvikterna i procent per bolag.
            if not d.get('portfolj'):
                F(f'{rel}: en simulering ska ha portfolj (pa, pa-mini eller globalfond)')
            if not isinstance(d.get('namn'), str) or not d['namn'].strip():
                F(f'{rel}: en simulering ska ha namn')
            for falt in ('vikter', 'nu'):
                v_ = d.get(falt)
                if v_ is None and falt == 'nu':
                    continue
                if not isinstance(v_, dict) or (falt == 'vikter' and not v_):
                    F(f'{rel}: {falt} ska vara vikter per bolag (procent)')
                    continue
                tal_ = [x for x in v_.values() if isinstance(x, (int, float)) and not isinstance(x, bool)]
                if len(tal_) != len(v_) or any(not 0 <= x <= 100 for x in tal_):
                    F(f'{rel}: {falt} ska vara procent (0–100) per bolag')
                elif sum(tal_) > 100.5:
                    F(f'{rel}: {falt} summerar till mer än 100 %')
            r_ = d.get('rest')
            if r_ is not None and (isinstance(r_, bool) or not isinstance(r_, (int, float)) or not 0 <= r_ <= 100):
                F(f'{rel}: rest ska vara procent (0–100)')
            for n_ in d.get('nya') or []:
                if not isinstance(n_, dict) or not n_.get('id') or not n_.get('namn'):
                    F(f'{rel}: varje nytt bolag i en simulering ska ha id och namn')
        if typ == 'sparring':
            # Min avbockning av ett svar i sparringen (knappen Läst på /sparring/): svarets id och beskedet.
            if not re.fullmatch(r'[a-z0-9][a-z0-9-]{0,79}', str(d.get('svar') or '')):
                F(f'{rel}: svar ska vara svarets id i sparring/ (t.ex. 2026-11-01-amazon-7)')
            elif d['svar'] not in sparring_ids:
                V(f'{rel}: svaret {d["svar"]} finns inte i sparring/')
            if d.get('besked') not in SPARRING_BESKED:
                F(f'{rel}: besked ska vara en av {", ".join(sorted(SPARRING_BESKED))}')
        if typ == 'rapport':
            # Min avbockning av en rapport (knappen Läst på /rapportlasning/<id>/ och under Att göra): rapportsidans id
            # – dagen, bolaget och perioden – och beskedet. En rapport som inte hämtats har det id arbetsflödet ger den.
            if not re.fullmatch(r'\d{4}-\d{2}-\d{2}-[a-z0-9][a-z0-9-]{0,79}', str(d.get('rapport') or '')):
                F(f'{rel}: rapport ska vara rapportsidans id (t.ex. 2026-11-03-verisure-q3-2026)')
            if d.get('besked') not in SPARRING_BESKED:
                F(f'{rel}: besked ska vara en av {", ".join(sorted(SPARRING_BESKED))}')
    # Förslag som veckokörningen fört in ur dagboken pekar på beskedet.
    for f in forslag:
        if f.get('dagbok') and f['dagbok'] not in ids:
            V(f'tesbank/oversikt.md: förslag {f.get("id")}: dagboksinlägget {f["dagbok"]} finns inte i dagbok/')
    for b in (yaml_fil('beslutslogg/beslut.yaml') or {}).get('beslut', []):
        if b.get('dagbok') and b['dagbok'] not in ids:
            V(f'beslut {b.get("id")}: dagboksinlägget {b["dagbok"]} finns inte i dagbok/')
        if analys_ids is not None:
            for aid in ANALYS_LANK.findall(str(b.get('motivering') or '')):
                if aid not in analys_ids:
                    V(f'beslut {b.get("id")}: analysen {aid} finns inte i analyser/')


# ---------------------------------------------------------------- Bevakning

REGLER = 'bevakning/regler.yaml'
RAPPORTER = 'bevakning/rapporter.yaml'
UTDELNINGAR = 'bevakning/utdelningar.yaml'
AGARFLODE = 'bevakning/data/agarflode.yaml'
KORNINGAR = 'bevakning/korningar.yaml'
SIGNAL_NAMN = re.compile(r'(\d{4}-\d{2}-\d{2})-([a-z0-9][a-z0-9-]*)')
FARLIGT = re.compile(r'<(script|style|iframe)|<[a-z][^>]*\son[a-z]+\s*=', re.I)


BESKED = 'bevakning/besked/'  # knapparna på sidan Agenter: ett besked per klick (Workern), låst när det sparats


def beskedfiler(fran_head=False) -> list[str]:
    if fran_head:
        r = subprocess.run(['git', 'ls-tree', '-r', '--name-only', BAS, BESKED], cwd=ROT, capture_output=True, text=True)
        filer = r.stdout.split('\n') if r.returncode == 0 else []
    else:
        filer = [str(p.relative_to(ROT)) for p in sorted((ROT / BESKED).rglob('*')) if p.is_file()]
    return [f for f in filer if f.endswith('.yaml') and not Path(f).name.startswith(('.', '_'))]


def signalfiler(fran_head=False) -> list[str]:
    if fran_head:
        r = subprocess.run(['git', 'ls-tree', '-r', '--name-only', BAS, 'bevakning/signaler/'], cwd=ROT, capture_output=True, text=True)
        filer = r.stdout.split('\n') if r.returncode == 0 else []
    else:
        filer = [str(p.relative_to(ROT)) for p in sorted((ROT / 'bevakning' / 'signaler').rglob('*')) if p.is_file()]
    return [f for f in filer if f.endswith(('.yaml', '.yml')) and not Path(f).name.startswith(('.', '_'))]


def kontrollera_bevakning(portfoljer, innehav_ids) -> set[str]:
    """bevakning/: reglerna för påminnelserna, rapportkalendern, agenternas prompter och signaler.
    Returnerar signalernas id (filnamnet utan ändelse)."""
    # Reglerna: saknas filen gäller standardvärdena i src/lib/oversyn.ts.
    if not (ROT / REGLER).exists():
        V(f'{REGLER} saknas – sajten använder standardgränserna för påminnelserna')
    else:
        r = yaml_fil(REGLER)
        if r is not None and not isinstance(r, dict):
            F(f'{REGLER}: ska ha fälten portfoljer, rapport, handelse, kurs, malkurs och oversyn')
        elif isinstance(r, dict):
            for p in r.get('portfoljer') or []:
                if p not in portfoljer:
                    F(f'{REGLER}: portfoljer: {p!r} finns inte i portfolj/ ({", ".join(sorted(portfoljer))})')
            su = r.get('stora_utfall')
            if su is not None:
                if not isinstance(su, dict):
                    F(f'{REGLER}: stora_utfall ska ha fälten grans och fonster_dagar')
                else:
                    g_ = su.get('grans') or {}
                    if not isinstance(g_, dict) or any(k not in ('3m', '6m', '12m') for k in g_):
                        F(f'{REGLER}: stora_utfall.grans ska ha 3m, 6m och 12m')
                    else:
                        for k, v in g_.items():
                            if isinstance(v, bool) or not isinstance(v, (int, float)) or v <= 0:
                                F(f'{REGLER}: stora_utfall.grans.{k} ska vara ett positivt tal (procentenheter)')
                    fd = su.get('fonster_dagar')
                    if fd is not None and (isinstance(fd, bool) or not isinstance(fd, (int, float)) or fd <= 0):
                        F(f'{REGLER}: stora_utfall.fonster_dagar ska vara ett positivt tal')
            rl = r.get('rapportlasning')
            if rl is not None:
                # Rapporterna att läsa (Att göra): portföljerna och dagen kön räknas från.
                if not isinstance(rl, dict):
                    F(f'{REGLER}: rapportlasning ska ha fälten portfoljer och fran')
                else:
                    for p in rl.get('portfoljer') or []:
                        if p not in portfoljer:
                            F(f'{REGLER}: rapportlasning.portfoljer: {p!r} finns inte i portfolj/ ({", ".join(sorted(portfoljer))})')
                    if rl.get('fran') is not None and not ar_datum(rl.get('fran')):
                        F(f'{REGLER}: rapportlasning.fran ska vara ett datum (ÅÅÅÅ-MM-DD)')
            kon = r.get('kon')
            if kon is not None:
                # Kön (src/lib/koer.ts): Dagens fem, minuterna och vikten per kö, backloggens gränser och standarduppföljningen.
                KO_ID = {'punkter', 'rapporter', 'oversyn', 'sparring', 'uppfoljning', 'utfall', 'motivera', 'komplettera', 'forstudier', 'djupdykningar', 'analyser', 'djupanalys', 'nejen', 'atgard', 'forslag', 'texter', 'forsta', 'bedomning', 'malkurser', 'bevakning', 'veckan'}
                ar_tal = lambda v: not isinstance(v, bool) and isinstance(v, (int, float))
                if not isinstance(kon, dict):
                    F(f'{REGLER}: kon ska ha fälten dagens, minuter, vikt, backlogg_dagar …')
                else:
                    for falt in ('dagens', 'per_ko', 'ihop_fran'):
                        v = kon.get(falt)
                        if v is not None and (not ar_tal(v) or v < 1 or int(v) != v):
                            F(f'{REGLER}: kon.{falt} ska vara ett heltal, minst 1')
                    for falt in ('bradskande', 'passerat', 'innehavsvikt'):
                        v = kon.get(falt)
                        if v is not None and (not ar_tal(v) or v < 0):
                            F(f'{REGLER}: kon.{falt} ska vara ett tal, minst 0')
                    for grupp in ('minuter', 'vikt', 'backlogg_dagar'):
                        g = kon.get(grupp)
                        if g is None:
                            continue
                        if not isinstance(g, dict):
                            F(f'{REGLER}: kon.{grupp} ska vara en tabell kö: tal')
                            continue
                        for k, v in g.items():
                            if k not in KO_ID:
                                F(f'{REGLER}: kon.{grupp}.{k}: okänd kö ({", ".join(sorted(KO_ID))})')
                            elif not ar_tal(v) or v < 0 or (grupp == 'backlogg_dagar' and v < 1):
                                F(f'{REGLER}: kon.{grupp}.{k} ska vara ett positivt tal')
                    um = kon.get('uppfoljning_manader')
                    if um is not None and (not isinstance(um, list) or any(m not in (3, 6, 12) or isinstance(m, bool) for m in um)):
                        F(f'{REGLER}: kon.uppfoljning_manader ska vara en lista med 3, 6 och/eller 12')
            sv = r.get('signalvarde')
            if sv is not None:
                # Signalernas värde (sidan Agenter, src/lib/signalvarde.ts): fönstren i dagar och tröskeln för märket.
                if not isinstance(sv, dict):
                    F(f'{REGLER}: signalvarde ska ha fälten fonster, ny_dagar, min_signaler och andel_direkt')
                else:
                    fo = sv.get('fonster')
                    if fo is not None and (not isinstance(fo, dict) or any(k not in ('oversyn', 'malkurs', 'forslag', 'atgard', 'analyslista', 'beslut') for k in fo)):
                        F(f'{REGLER}: signalvarde.fonster ska ha oversyn, malkurs, forslag, atgard, analyslista och beslut (dagar)')
                    elif isinstance(fo, dict):
                        for k, v in fo.items():
                            if isinstance(v, bool) or not isinstance(v, (int, float)) or v <= 0:
                                F(f'{REGLER}: signalvarde.fonster.{k} ska vara ett positivt tal (dagar)')
                    for k in ('ny_dagar', 'min_signaler', 'andel_direkt'):
                        v = sv.get(k)
                        if v is not None and (isinstance(v, bool) or not isinstance(v, (int, float)) or v <= 0):
                            F(f'{REGLER}: signalvarde.{k} ska vara ett positivt tal')
                    ad = sv.get('andel_direkt')
                    if isinstance(ad, (int, float)) and not isinstance(ad, bool) and ad > 100:
                        F(f'{REGLER}: signalvarde.andel_direkt är procent – högst 100')
            for grupp, falt in (('rapport', ('dagar_bakat',)), ('handelse', ('dagar_bakat',)), ('kurs', ('sedan_oversyn', 'jamfor_dagar', 'en_dag')), ('malkurs', ('nara',)), ('oversyn', ('senast_dagar',))):
                g = r.get(grupp)
                if g is None:
                    continue
                if not isinstance(g, dict):
                    F(f'{REGLER}: {grupp} ska ha fälten {", ".join(falt)}')
                    continue
                for k in falt:
                    v = g.get(k)
                    if v is not None and (isinstance(v, bool) or not isinstance(v, (int, float)) or v <= 0):
                        F(f'{REGLER}: {grupp}.{k} ska vara ett positivt tal')
            for f in (r.get('handelse') or {}).get('flaggor') or []:
                if f not in FLAGG:
                    F(f'{REGLER}: handelse.flaggor: okänd flagga {f!r} (kända: {", ".join(sorted(FLAGG))})')

    # Bolagens sidor hos Quartr (rapportcallen): id → adress.
    if (ROT / 'bevakning/quartr.yaml').exists():
        q = yaml_fil('bevakning/quartr.yaml')
        if q is not None and (not isinstance(q, dict) or not isinstance(q.get('bolag'), dict)):
            F('bevakning/quartr.yaml: ska ha "bolag:" med en rad per bolag (id: adress)')
        elif isinstance(q, dict):
            for k, v in q['bolag'].items():
                if not re.fullmatch(r'https://quartr\.com/companies/[a-z0-9-]+_\d+', str(v)):
                    F(f'bevakning/quartr.yaml: {k}: adressen ska vara https://quartr.com/companies/<bolag>_<nummer>')

    # Rapportkalendern: sajten läser den vid varje bygge.
    if not (ROT / RAPPORTER).exists():
        F(f'{RAPPORTER} saknas – skriv "rapporter: []" om kalendern är tom')
    else:
        d = yaml_fil(RAPPORTER)
        if d is not None and (not isinstance(d, dict) or not isinstance(d.get('rapporter'), list)):
            F(f'{RAPPORTER}: listan rapporter saknas (skriv "rapporter: []" om den är tom)')
        elif isinstance(d, dict):
            sedda = set()
            for n, x in enumerate(d['rapporter'], 1):
                if not isinstance(x, dict):
                    F(f'{RAPPORTER}: rad {n} ska ha bolag, datum och rapport')
                    continue
                namn = f'{x.get("bolag", "?")} {x.get("datum", "?")}'
                for k in ('bolag', 'datum', 'rapport'):
                    if x.get(k) in (None, ''):
                        F(f'{RAPPORTER}: {namn}: fältet {k} saknas')
                if x.get('datum') is not None and not ar_datum(x['datum']):
                    F(f'{RAPPORTER}: {namn}: datum ska vara ÅÅÅÅ-MM-DD')
                if 'bekraftad' in x and not isinstance(x['bekraftad'], bool):
                    F(f'{RAPPORTER}: {namn}: bekraftad ska vara true eller false')
                if x.get('tid') is not None and not re.fullmatch(r'([01]\d|2[0-3])\.[0-5]\d', str(x['tid'])):
                    F(f'{RAPPORTER}: {namn}: tid ska vara HH.MM (svensk tid), t.ex. 08.00')
                # Rapportcallet: klockslag, dag (när den är en annan än rapportdagen) och länkar.
                if x.get('call_tid') is not None and not re.fullmatch(r'([01]\d|2[0-3])\.[0-5]\d', str(x['call_tid'])):
                    F(f'{RAPPORTER}: {namn}: call_tid ska vara HH.MM (svensk tid), t.ex. 23.00')
                if x.get('call_datum') is not None and not ar_datum(x['call_datum']):
                    F(f'{RAPPORTER}: {namn}: call_datum ska vara ÅÅÅÅ-MM-DD')
                if x.get('call_lank') is not None and not re.fullmatch(r'https://\S+', str(x['call_lank'])):
                    F(f'{RAPPORTER}: {namn}: call_lank ska vara en adress som börjar med https://')
                if 'call_quartr' in x:
                    F(f'{RAPPORTER}: {namn}: bolagets sida hos Quartr står i bevakning/quartr.yaml, inte på raden')
                if x.get('bolag') and x['bolag'] not in innehav_ids:
                    V(f'{RAPPORTER}: {namn}: bolaget finns inte i någon portfölj')
                # En kapitalmarknadsdag samma dag som en rapport (Konecranes 23 oktober 2026) är två rader.
                nyckel = (x.get('bolag'), str(x.get('datum')), bool(KAPITALMARKNADSDAG.search(str(x.get('rapport') or ''))))
                if nyckel in sedda:
                    V(f'{RAPPORTER}: {namn} står två gånger')
                sedda.add(nyckel)

    # Utdelningarna och ägarflödet: skrivs av kursjobbet ur Börsdata (scripts/kurser_borsdata.py).
    if (ROT / UTDELNINGAR).exists():
        d = yaml_fil(UTDELNINGAR)
        if d is not None and (not isinstance(d, dict) or not isinstance(d.get('utdelningar'), list)):
            F(f'{UTDELNINGAR}: listan utdelningar saknas')
        elif isinstance(d, dict):
            for x in d['utdelningar']:
                namn = f'{(x or {}).get("bolag", "?")} {(x or {}).get("exdag", "?")}'
                if not isinstance(x, dict) or not x.get('bolag') or not ar_datum(x.get('exdag')):
                    F(f'{UTDELNINGAR}: {namn}: ska ha bolag och exdag (ÅÅÅÅ-MM-DD)')
                    continue
                b = x.get('belopp')
                if isinstance(b, bool) or not isinstance(b, (int, float)) or b <= 0:
                    F(f'{UTDELNINGAR}: {namn}: belopp ska vara ett positivt tal')
    if (ROT / AGARFLODE).exists():
        d = yaml_fil(AGARFLODE)
        if d is not None and (not isinstance(d, dict) or not isinstance(d.get('bolag'), dict)):
            F(f'{AGARFLODE}: ska ha datum och bolag')
    # Källjobbets filer (scripts/kallor.py): datum och bolag (räntorna: serier).
    for fil, nyckel in [('bevakning/data/insyn-fi.yaml', 'bolag'), ('bevakning/data/blankning-fi.yaml', 'bolag'), ('bevakning/data/edgar.yaml', 'bolag'), ('bevakning/data/rantor.yaml', 'serier'), ('bevakning/data/pressmeddelanden.yaml', 'bolag'), ('bevakning/data/nyckeltal.yaml', 'bolag'), ('bevakning/data/konsensus.yaml', 'bolag'), ('bevakning/data/arsrapporter.yaml', 'bolag')]:
        if (ROT / fil).exists():
            d = yaml_fil(fil)
            if d is not None and (not isinstance(d, dict) or not isinstance(d.get(nyckel), dict)):
                F(f'{fil}: ska ha datum och {nyckel}')

    # Likviditeten för Portföljsimulering (kursjobbet, delen likviditet): veckorna och en kursserie per bolag och index
    # med lika många veckor.
    if (ROT / 'bevakning/data/likviditet.yaml').exists():
        d = yaml_fil('bevakning/data/likviditet.yaml')
        if d is not None:
            if not isinstance(d, dict) or not isinstance(d.get('bolag'), dict) or not isinstance(d.get('veckor'), list):
                F('bevakning/data/likviditet.yaml: ska ha datum, veckor och bolag')
            else:
                n_v = len(d['veckor'])
                for grupp in ('bolag', 'index'):
                    for k_, b_ in (d.get(grupp) or {}).items():
                        if not isinstance(b_, dict):
                            F(f'bevakning/data/likviditet.yaml: {grupp}.{k_} ska vara en post')
                        elif len(b_.get('kurs_v') or []) not in (0, n_v):
                            F(f'bevakning/data/likviditet.yaml: {grupp}.{k_}: kurs_v ska ha en kurs per vecka ({n_v})')
    # Reglerna för Portföljsimulering.
    if not (ROT / 'simulering/regler.yaml').exists():
        F('simulering/regler.yaml saknas – sidan Portföljsimulering bygger på den')
    else:
        d = yaml_fil('simulering/regler.yaml')
        if d is not None and not isinstance(d, dict):
            F('simulering/regler.yaml: ska vara en tabell med reglerna')

    # Körningarna: en schemalagd uppgift per körning (bevakning/korningar.yaml).
    korningar: dict[str, dict] = {}
    if not (ROT / KORNINGAR).exists():
        F(f'{KORNINGAR} saknas – sidan Agenter och körningarna bygger på den')
    else:
        kd = yaml_fil(KORNINGAR)
        if kd is not None and (not isinstance(kd, dict) or not isinstance(kd.get('korningar'), list)):
            F(f'{KORNINGAR}: listan korningar saknas')
        elif isinstance(kd, dict):
            for n, k in enumerate(kd['korningar'], 1):
                if not isinstance(k, dict):
                    F(f'{KORNINGAR}: rad {n} ska ha namn, typ och schema')
                    continue
                namn = k.get('namn')
                for f in ('namn', 'typ', 'schema'):
                    if not k.get(f):
                        F(f'{KORNINGAR}: {namn or n}: fältet {f} saknas')
                if namn in korningar:
                    F(f'{KORNINGAR}: körningen {namn} står två gånger')
                if k.get('typ') not in ('brev', 'bevakning', 'mail', 'analys'):
                    F(f'{KORNINGAR}: {namn}: typ ska vara brev, bevakning, mail eller analys')
                if k.get('typ') in ('brev', 'analys') and not (k.get('prompt') and (ROT / str(k['prompt'])).exists()):
                    F(f'{KORNINGAR}: {namn}: prompt saknas eller finns inte ({k.get("prompt")})')
                if 'aktiv' in k and not isinstance(k['aktiv'], bool):
                    F(f'{KORNINGAR}: {namn}: aktiv ska vara true eller false')
                if k.get('borttagen') is not None and not ar_datum(k['borttagen']):
                    F(f'{KORNINGAR}: {namn}: borttagen ska vara ÅÅÅÅ-MM-DD')
                if 'arbetsmodell' in k and k['arbetsmodell'] not in ('fable', 'opus'):
                    F(f'{KORNINGAR}: {namn}: arbetsmodell ska vara fable eller opus')
                if k.get('besked') is not None and not re.fullmatch(r'\d{4}-\d{2}-\d{2}-\d{6}-[a-z0-9-]+', str(k['besked'])):
                    F(f'{KORNINGAR}: {namn}: besked ska vara id:t på en fil i {BESKED} (ÅÅÅÅ-MM-DD-HHMMSS-<körning>)')
                if namn:
                    korningar[namn] = k
        # Beskeden från knapparna på sidan Agenter (Workern, /api/korning): en fil per klick, förs in av arbetsflödet
        # Körningsbesked (scripts/korningsbesked.py).
        for rel in beskedfiler():
            b = yaml_fil(rel)
            if not isinstance(b, dict):
                F(f'{rel}: beskedet ska vara en tabell med korning och besked')
                continue
            if not re.fullmatch(r'\d{4}-\d{2}-\d{2}-\d{6}-[a-z0-9-]+', Path(rel).stem):
                F(f'{rel}: namnet ska vara ÅÅÅÅ-MM-DD-HHMMSS-<körning>')
            if b.get('besked') not in ('pausa', 'starta', 'modell'):
                F(f'{rel}: besked ska vara pausa, starta eller modell')
            if b.get('besked') == 'modell' and b.get('modell') not in ('fable', 'opus'):
                F(f'{rel}: modell ska vara fable eller opus')
            if korningar and b.get('korning') not in korningar:
                F(f'{rel}: körningen {b.get("korning")!r} finns inte i {KORNINGAR}')

    # Agenternas prompter: en fil per agent, namnet samma som filnamnet och en körning av typen bevakning.
    agenter = set()
    agenter_per_korning = {}
    for p in sorted((ROT / 'bevakning' / 'agenter').glob('*.md')):
        if p.name.startswith(('.', '_')):
            continue
        rel = str(p.relative_to(ROT))
        a, _ = frontmatter(p.read_text(encoding='utf-8'), rel)
        for k in ('namn', 'titel', 'version', 'korning'):
            if not a.get(k):
                F(f'{rel}: fältet {k} saknas i YAML-huvudet')
        if a.get('namn') and a['namn'] != p.stem:
            F(f'{rel}: namn ({a["namn"]}) ska vara samma som filnamnet')
        if not re.fullmatch(r'[a-z0-9][a-z0-9-]*', p.stem):
            F(f'{rel}: agentens namn ska vara gemener, siffror och bindestreck')
        if a.get('korning') and korningar and a['korning'] not in korningar:
            F(f'{rel}: körningen {a["korning"]!r} finns inte i {KORNINGAR}')
        elif a.get('korning') in korningar and korningar[a['korning']].get('typ') != 'bevakning':
            F(f'{rel}: körningen {a["korning"]!r} kör ett brev, inte agenter')
        if 'aktiv' in a and not isinstance(a['aktiv'], bool):
            F(f'{rel}: aktiv ska vara true eller false')
        if a.get('borttagen') is not None and not ar_datum(a['borttagen']):
            F(f'{rel}: borttagen ska vara ÅÅÅÅ-MM-DD')
        agenter.add(p.stem)
        if a.get('korning') and a.get('borttagen') is None:
            agenter_per_korning.setdefault(a['korning'], set()).add(p.stem)

    # Spärren mot att en schemalagd uppgift halkar efter: en körning vars uppgift räknar upp
    # sina agenter vid namn har uppgiften_namnger i korningar.yaml, och listan ska vara körningens agenter.
    for namn, k in (korningar or {}).items():
        if k.get('uppgiften_namnger') is None:
            continue
        har = agenter_per_korning.get(namn, set())
        vill = set(k['uppgiften_namnger'] or [])
        if har != vill:
            F(f'{KORNINGAR}: körningen {namn!r} har agenterna {sorted(har)} men uppgiften_namnger säger {sorted(vill)} – '
              'uppdatera den schemalagda uppgiftens instruktion så att den kör alla, och sedan fältet')

    # Driftfelen (agenten Driftvakten): listan sajten visar på Att göra – fälten och att inget tagits bort.
    dp = ROT / 'bevakning' / 'driftfel.yaml'
    if dp.exists():
        try:
            dy = yaml.safe_load(dp.read_text(encoding='utf-8')) or {}
        except Exception as e:  # noqa: BLE001
            dy = {}
            F(f'bevakning/driftfel.yaml: går inte att läsa ({e})')
        sedda_fel = set()
        for n, f in enumerate(dy.get('fel') or [], 1):
            if not isinstance(f, dict) or not f.get('id') or not str(f.get('text') or '').strip():
                F(f'bevakning/driftfel.yaml: fel[{n}] ska ha id och text')
                continue
            if f['id'] in sedda_fel:
                F(f'bevakning/driftfel.yaml: id {f["id"]} står två gånger')
            sedda_fel.add(f['id'])
            if f.get('status') not in ('bevakas', 'oppen', 'atgardad'):
                F(f'bevakning/driftfel.yaml: {f["id"]}: status ska vara bevakas, oppen eller atgardad')
            for k in ('sedan', 'sedd'):
                if f.get(k) is None or not ar_datum(f[k]):
                    F(f'bevakning/driftfel.yaml: {f["id"]}: {k} ska vara ÅÅÅÅ-MM-DD')
            if f.get('status') == 'atgardad' and (f.get('atgardad') is None or not ar_datum(f['atgardad'])):
                F(f'bevakning/driftfel.yaml: {f["id"]}: en åtgärdad post ska ha atgardad: ÅÅÅÅ-MM-DD')

    # Körningarnas status: en fil per bevakningskörning, skriven av körningen.
    for p in sorted((ROT / 'bevakning' / 'status').glob('*.y*ml')):
        rel = str(p.relative_to(ROT))
        s = yaml_fil(rel)
        if not isinstance(s, dict):
            F(f'{rel} är tom eller går inte att läsa')
            continue
        if p.suffix != '.yaml':
            F(f'{rel}: filen ska sluta på .yaml')
        if not s.get('korning'):
            F(f'{rel}: fältet korning saknas')
        elif korningar and s['korning'] not in korningar:
            V(f'{rel}: körningen {s["korning"]!r} finns inte i {KORNINGAR}')
        senast = s.get('senast')
        if isinstance(senast, str):
            try:
                senast = dt.datetime.fromisoformat(senast)
            except ValueError:
                senast = None
        if not isinstance(senast, (dt.datetime, dt.date)):
            F(f'{rel}: senast ska vara en tidpunkt (ÅÅÅÅ-MM-DDTtt:mm:ss+01:00)')
        ag = s.get('agenter', {})
        if not isinstance(ag, dict) or any(isinstance(v, bool) or not isinstance(v, int) or v < 0 for v in ag.values()):
            F(f'{rel}: agenter ska vara agentens namn: antal nya signaler')

    # Bolag som en signal får gälla utan varning: innehaven, bolag med tes eller kursnivå, bolag i dagboken
    # (bolag utanför portföljerna, t.ex. på köplistan) och portföljerna själva (t.ex. agenten transaktioner om PA).
    kanda = set(innehav_ids) | set(portfoljer)
    for p in (ROT / 'tesbank' / 'teser').glob('*.md'):
        kanda.add(p.stem)
        t, _ = frontmatter(p.read_text(encoding='utf-8'), str(p.relative_to(ROT)))
        if t.get('innehav_id'):
            kanda.add(t['innehav_id'])
    kanda |= {n.get('bolag') for n in (yaml_fil(NIVAER) or {}).get('nivaer') or [] if isinstance(n, dict)}
    for rel in dagboksfiler():
        d_, _ = frontmatter((ROT / rel).read_text(encoding='utf-8'), rel)
        kanda |= {b for b in d_.get('bolag') or [] if isinstance(b, str)}
    dagbok_ids = {Path(f).stem for f in dagboksfiler()}

    # Signalerna: en fil per signal, ÅÅÅÅ-MM-DD-<agent>-<bolag>.yaml.
    signal_ids = set()
    nycklar: dict[str, str] = {}
    for rel in signalfiler():
        p = ROT / rel
        m = SIGNAL_NAMN.fullmatch(p.stem)
        if p.suffix != '.yaml' or not m:
            F(f'{rel}: filnamnet ska vara ÅÅÅÅ-MM-DD-<agent>-<bolag>.yaml')
            continue
        if p.stem in signal_ids:
            F(f'{rel}: signalen {p.stem} finns två gånger')
        signal_ids.add(p.stem)
        s = yaml_fil(rel)
        if not isinstance(s, dict):
            F(f'{rel} är tom eller går inte att läsa')
            continue
        for k in ('agent', 'datum', 'bolag', 'rubrik'):
            if s.get(k) in (None, ''):
                F(f'{rel}: fältet {k} saknas')
        if s.get('datum') is not None and str(s['datum']) != m.group(1):
            F(f'{rel}: datum i filen ({s["datum"]}) stämmer inte med filnamnet')
        elif s.get('agent') and s.get('bolag') and not re.fullmatch(rf'{re.escape(m.group(1))}-{re.escape(str(s["agent"]))}-{re.escape(str(s["bolag"]))}(-\d+)?', p.stem):
            F(f'{rel}: filnamnet ska vara {m.group(1)}-{s["agent"]}-{s["bolag"]}.yaml')
        if 'viktig' in s and not isinstance(s['viktig'], bool):
            F(f'{rel}: viktig ska vara true eller false')
        # Nivån och riktningen (bevakning/flode.yaml) – frivilliga på äldre signaler, men giltiga när de står.
        if 'niva' in s:
            if s['niva'] not in ('info', 'bevaka', 'agera'):
                F(f'{rel}: niva ska vara info, bevaka eller agera')
            elif 'viktig' in s and bool(s['viktig']) != (s['niva'] == 'agera'):
                F(f'{rel}: viktig ska vara true när och bara när niva är agera')
        if 'riktning' in s and s['riktning'] not in ('positiv', 'negativ', 'blandad', 'neutral'):
            F(f'{rel}: riktning ska vara positiv, negativ, blandad eller neutral')
        if s.get('tespunkt') and not re.fullmatch(r'[A-Z0-9]+-[0-9]+[a-z]?', str(s['tespunkt'])):
            V(f'{rel}: tespunkt {s["tespunkt"]!r} ser inte ut som ett punkt-id (t.ex. HOFI-2)')
        if s.get('bolag') and s['bolag'] not in kanda:
            V(f'{rel}: bolaget {s["bolag"]!r} finns inte i portföljerna, Tes-banken eller dagboken')
        if s.get('agent') and s['agent'] not in agenter:
            V(f'{rel}: agenten {s["agent"]!r} har ingen prompt i bevakning/agenter/')
        if s.get('nyckel') is not None:
            nyckel = str(s['nyckel']).strip()
            if not nyckel:
                F(f'{rel}: nyckel är tom')
            elif nyckel in nycklar:
                F(f'{rel}: samma händelse (nyckel {nyckel!r}) som i {nycklar[nyckel]} – en händelse signaleras bara en gång')
            else:
                nycklar[nyckel] = rel
        if s.get('avser') and s['avser'] not in dagbok_ids:
            V(f'{rel}: avser {s["avser"]!r} finns inte i dagboken')
        if s.get('avser_ocksa') is not None:
            if not isinstance(s['avser_ocksa'], list):
                F(f'{rel}: avser_ocksa ska vara en lista med dagboksinläggens id')
            else:
                for a in s['avser_ocksa']:
                    if a not in dagbok_ids:
                        V(f'{rel}: avser_ocksa {a!r} finns inte i dagboken')
        for k in ('rubrik', 'text', 'kalla'):
            if FARLIGT.search(str(s.get(k) or '')):
                F(f'{rel}: {k} innehåller skript, stilar eller händelseattribut')
    return signal_ids


UPPLADDADE = 'public/analyser/uppladdade/'  # analyser bifogade på skrivsidan (Workern, POST /api/analys)


def analysfiler(fran_head=False) -> list[str]:
    if fran_head:
        r = subprocess.run(['git', 'ls-tree', '-r', '--name-only', BAS, 'analyser/'], cwd=ROT, capture_output=True, text=True)
        filer = r.stdout.split('\n') if r.returncode == 0 else []
    else:
        filer = [str(p.relative_to(ROT)) for p in sorted((ROT / 'analyser').rglob('*.md'))]
    return [f for f in filer if f.endswith(('.md', '.html')) and not Path(f).name.startswith(('.', '_'))]


def kontrollera_analyser() -> set[str]:
    """Analyserna i analyser/: fälten sajten bygger på, unika id (sidan /analyser/<id>/ är filnamnet) och, för en
    analys som bifogats på skrivsidan och inte lästs in än (status: uppladdad), att originalet finns. Returnerar id:na."""
    ids: dict[str, str] = {}
    for rel in analysfiler():
        p = ROT / rel
        d, _ = frontmatter(p.read_text(encoding='utf-8'), rel)
        for k in ('titel', 'bolag', 'bolag_id'):
            if not d.get(k):
                F(f'{rel}: fältet {k} saknas')
        if p.parent.name != d.get('bolag_id'):
            V(f'{rel}: ligger inte i mappen analyser/{d.get("bolag_id")}/')
        if p.stem in ids:
            F(f'{rel}: samma id som {ids[p.stem]} – två analyser kan inte ha samma filnamn')
        ids[p.stem] = rel
        url = str((d.get('original') or {}).get('url') or '') if isinstance(d.get('original'), dict) else ''
        if url.startswith('/') and not (ROT / 'public' / url.lstrip('/')).exists():
            V(f'{rel}: originalet {url} finns inte i public/')
        if d.get('status') == 'uppladdad' and not url.startswith('/analyser/uppladdade/'):
            V(f'{rel}: en uppladdad analys ska ha originalet i {UPPLADDADE}')
    return set(ids)


# ---------------------------------------------------------------- Förstudierna

FS_SLUTSATS = {'djupanalys', 'bevaka', 'avfarda'}
DJ_SLUTSATS = {'investera', 'fortsatt', 'avfarda'}  # djupdykningarna (prompter/djupdykning.md)
FS_SAKERHET = {'hog', 'medel', 'lag'}
FS_NAMN = re.compile(r'(\d{4}-\d{2}-\d{2})-([a-z0-9][a-z0-9-]*?)(?:-fran-[a-z0-9-]+)?')  # -fran-<namn>: delat från en annan sajt (scripts/dela.py)
FS_BILD = re.compile(r'!\[[^\]]*\]\(\s*<?([^)\s>]+)')  # ![…](/bilder/forstudie/<id>/<namn>.png "…")
FS_NOTDEF = re.compile(r'^ {0,3}\[\^([^\]\s]+)\]:', re.M)  # [^1]: källan
FS_NOTREF = re.compile(r'\[\^([^\]\s]+)\](?!:)')  # påståendet[^1]



def kontrollera_forstudier():
    """Förstudierna i forstudier/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<bolag>.md (prompter/forstudie.md) och djupdykningarna i
    djupdykningar/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<bolag>.md (prompter/djupdykning.md): fälten sajten bygger på – fel stoppar bygget,
    så att en trasig fil från körningen inte tar ned sajten."""
    kontrollera_studier('forstudier', 'forstudie', 'förstudiens', FS_SLUTSATS, listfalt=('fragor',))
    kontrollera_studier('djupdykningar', 'djupdykning', 'djupdykningens', DJ_SLUTSATS, listfalt=('avbrott',),
                        textfalt=('svar', 'forstudie', 'storlek', 'nasta_fraga'))


def kontrollera_studier(mapp_namn, bildmapp, vems, slutsatser, listfalt=(), textfalt=()):
    """En samling studier: filerna i <mapp_namn>/ÅÅÅÅ/, bilderna i public/bilder/<bildmapp>/<filens id>/."""
    mapp = ROT / mapp_namn
    if not mapp.exists():
        return
    for p in sorted(mapp.rglob('*.md')):
        if p.name.startswith(('.', '_')):
            continue
        rel = str(p.relative_to(ROT))
        d, body = frontmatter(p.read_text(encoding='utf-8'), rel)
        m = FS_NAMN.fullmatch(p.stem)
        if not m:
            F(f'{rel}: filnamnet ska vara ÅÅÅÅ-MM-DD-<bolag>.md')
        elif p.parent.name != m.group(1)[:4] or p.parent.parent != mapp:
            F(f'{rel}: filen ska ligga i mappen {mapp_namn}/{m.group(1)[:4]}/')
        for k in ('bolag', 'namn', 'datum', 'prompt', 'slutsats', 'sammanfattning'):
            if d.get(k) in (None, ''):
                F(f'{rel}: fältet {k} saknas')
        if d.get('slutsats') is not None and d.get('slutsats') not in slutsatser:
            F(f'{rel}: slutsats ska vara en av {", ".join(sorted(slutsatser))}')
        # Granskarens egen dom (förstudierna sedan prompt v2.6) – samma ord som slutsatsen.
        if d.get('granskarens_dom') is not None and d.get('granskarens_dom') not in slutsatser:
            F(f'{rel}: granskarens_dom ska vara en av {", ".join(sorted(slutsatser))}')
        if d.get('sakerhet') is not None and d.get('sakerhet') not in FS_SAKERHET:
            F(f'{rel}: sakerhet ska vara en av {", ".join(sorted(FS_SAKERHET))}')
        if d.get('datum') is not None and not ar_datum(d['datum']):
            F(f'{rel}: datum ska vara ÅÅÅÅ-MM-DD')
        elif m and str(d.get('datum')) != m.group(1):
            F(f'{rel}: datum ({d.get("datum")}) ska vara samma dag som i filnamnet')
        if d.get('bolag') is not None and not re.fullmatch(r'[a-z0-9][a-z0-9-]*', str(d['bolag'])):
            F(f'{rel}: bolag ska vara listans id (gemener, siffror och bindestreck)')
        elif m and d.get('bolag') and m.group(2) != d['bolag']:
            F(f'{rel}: bolaget i filnamnet ({m.group(2)}) ska vara samma som fältet bolag ({d["bolag"]})')
        for k in listfalt:
            fr = d.get(k)
            if fr is not None and (not isinstance(fr, list) or not all(isinstance(x, str) and x.strip() for x in fr)):
                F(f'{rel}: {k} ska vara en lista med texter')
        for k in ('kurs', 'forvantad', 'uppsida', 'nedsida', 'vaknar', 'underlag', 'luckor', 'sammanfattning', 'namn', *textfalt):
            if d.get(k) is not None and not isinstance(d[k], str):
                F(f'{rel}: {k} ska vara text (inom enkla citattecken)')
        if re.search(r'<(script|style|iframe)|<div[^>]*style=', body, re.I):
            F(f'{rel}: texten får inte ha skript, stilar eller <div> med stilar')
        if re.search(r'<img\b', body, re.I):
            F(f'{rel}: bilder länkas med ![…](/bilder/{bildmapp}/{p.stem}/…), inte med <img>')
        # Graferna och bilderna ur källorna: filer i studiens egen mapp – aldrig externa adresser. En sida ur
        # bolagets material har originalsidan (.pdf, samma namn) bredvid bilden; texten länkar alltid bilden.
        for b in FS_BILD.finditer(body):
            src = b.group(1)
            fil = ROT / 'public' / src.lstrip('/')
            if not src.startswith('/bilder/'):
                F(f'{rel}: bilden {src} ska vara en fil i public/bilder/{bildmapp}/{p.stem}/ – inga externa bilder')
            elif src.lower().endswith('.pdf'):
                F(f'{rel}: länka bilden ({src[:-4]}.jpg), inte originalsidan {src} – sajten visar originalsidan själv')
            elif not fil.is_file():
                F(f'{rel}: bilden {src} finns inte (public{src})')
            elif src.startswith(f'/bilder/{bildmapp}/') and not src.startswith(f'/bilder/{bildmapp}/{p.stem}/'):
                F(f'{rel}: {vems} bilder ligger i /bilder/{bildmapp}/{p.stem}/ – {src} hör till en annan')
            elif fil.stat().st_size > 2_000_000:
                V(f'{rel}: bilden {src} är {fil.stat().st_size // 1024} kB – håll bilderna under 2 MB')
            elif fil.with_suffix('.pdf').is_file() and fil.with_suffix('.pdf').stat().st_size > 3_000_000:
                V(f'{rel}: originalsidan {src[:src.rfind(".")]}.pdf är {fil.with_suffix(".pdf").stat().st_size // 1024} kB – håll den under 3 MB')
        # Noterna (källhänvisningarna som fotnoter, prompt v1.4): varje [^x] i texten har sin definition [^x]: …, en gång.
        definierade = FS_NOTDEF.findall(body)
        for etikett in sorted({e for e in definierade if definierade.count(e) > 1}):
            F(f'{rel}: noten [^{etikett}] är definierad flera gånger – ge varje not en egen etikett')
        anvanda = set(FS_NOTREF.findall(body))
        for etikett in sorted(anvanda - set(definierade)):
            F(f'{rel}: noten [^{etikett}] saknar sin definition ([^{etikett}]: källan) – den syns annars som text')
        for etikett in sorted(set(definierade) - anvanda):
            V(f'{rel}: noten [^{etikett}] är definierad men står inte i texten')
        if not body.strip():
            F(f'{rel}: texten saknas')


# ---------------------------------------------------------------- AI-analyserna

AI_ANALYSER = 'ai-analyser/'  # Claudes analyser på min begäran i chatten (ai-analyser/_om-ai-analyser.md), låsta när de sparats
AI_PUBLIKT = ('public/ai-analyser/', 'public/bilder/ai-analyser/')  # originalen (Word, Excel) och graferna
AI_NAMN = re.compile(r'(\d{4}-\d{2}-\d{2})-([a-z0-9][a-z0-9-]*)')


def aianalysfiler(fran_head=False) -> list[str]:
    if fran_head:
        r = subprocess.run(['git', 'ls-tree', '-r', '--name-only', BAS, AI_ANALYSER], cwd=ROT, capture_output=True, text=True)
        filer = r.stdout.split('\n') if r.returncode == 0 else []
    else:
        mapp = ROT / AI_ANALYSER
        filer = [str(p.relative_to(ROT)) for p in sorted(mapp.rglob('*.md'))] if mapp.exists() else []
    return [f for f in filer if f.endswith('.md') and not Path(f).name.startswith(('.', '_'))]


def kontrollera_ai_analyser():
    """AI-analyserna i ai-analyser/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<bolag>-<kortnamn>.md (ai-analyser/_om-ai-analyser.md): fälten sajten
    bygger på, graferna i public/bilder/ai-analyser/<id>/ och originalen i public/ai-analyser/<id>/ – fel stoppar
    bygget, så att en trasig fil inte tar ned sajten."""
    for rel in aianalysfiler():
        p = ROT / rel
        d, body = frontmatter(p.read_text(encoding='utf-8'), rel)
        m = AI_NAMN.fullmatch(p.stem)
        if not m:
            F(f'{rel}: filnamnet ska vara ÅÅÅÅ-MM-DD-<bolag>-<kortnamn>.md')
        elif p.parent.name != m.group(1)[:4] or p.parent.parent != ROT / AI_ANALYSER.rstrip('/'):
            F(f'{rel}: filen ska ligga i mappen {AI_ANALYSER}{m.group(1)[:4]}/')
        for k in ('titel', 'bolag', 'namn', 'datum', 'sammanfattning'):
            if d.get(k) in (None, ''):
                F(f'{rel}: fältet {k} saknas')
        for k in ('titel', 'namn', 'av', 'modell', 'fraga', 'sammanfattning', 'kurs', 'varde', 'scenarier', 'per', 'underlag'):
            if d.get(k) is not None and not isinstance(d[k], str):
                F(f'{rel}: {k} ska vara text (inom enkla citattecken)')
        if d.get('datum') is not None and not ar_datum(d['datum']):
            F(f'{rel}: datum ska vara ÅÅÅÅ-MM-DD')
        elif m and str(d.get('datum')) != m.group(1):
            F(f'{rel}: datum ({d.get("datum")}) ska vara samma dag som i filnamnet')
        if d.get('bolag') is not None and not re.fullmatch(r'[a-z0-9][a-z0-9-]*', str(d['bolag'])):
            F(f'{rel}: bolag ska vara bolagets id (gemener, siffror och bindestreck)')
        elif m and d.get('bolag') and not m.group(2).startswith(f'{d["bolag"]}-'):
            F(f'{rel}: filnamnet ska börja med dagen och bolaget ({m.group(1)}-{d["bolag"]}-<kortnamn>.md)')
        original = d.get('original')
        if original is not None and not isinstance(original, list):
            F(f'{rel}: original ska vara en lista med namn och url')
        for o in original if isinstance(original, list) else []:
            url = str(o.get('url') or '') if isinstance(o, dict) else ''
            if not isinstance(o, dict) or not o.get('namn') or not url:
                F(f'{rel}: varje original ska ha namn och url')
            elif not url.startswith(f'/ai-analyser/{p.stem}/'):
                F(f'{rel}: originalet {url} ska ligga i public/ai-analyser/{p.stem}/')
            elif not (ROT / 'public' / url.lstrip('/')).is_file():
                F(f'{rel}: originalet {url} finns inte (public{url})')
        if re.search(r'<(script|style|iframe)|<div[^>]*style=', body, re.I):
            F(f'{rel}: texten får inte ha skript, stilar eller <div> med stilar')
        if re.search(r'<img\b', body, re.I):
            F(f'{rel}: bilder länkas med ![…](/bilder/ai-analyser/{p.stem}/…), inte med <img>')
        for b in FS_BILD.finditer(body):
            src = b.group(1)
            fil = ROT / 'public' / src.lstrip('/')
            if not src.startswith(f'/bilder/ai-analyser/{p.stem}/'):
                F(f'{rel}: bilden {src} ska vara en fil i public/bilder/ai-analyser/{p.stem}/ – inga externa bilder')
            elif not fil.is_file():
                F(f'{rel}: bilden {src} finns inte (public{src})')
            elif fil.stat().st_size > 2_000_000:
                V(f'{rel}: bilden {src} är {fil.stat().st_size // 1024} kB – håll bilderna under 2 MB')
        if not body.strip():
            F(f'{rel}: texten saknas')
        kontrollera_ai_interaktiva(rel, p.stem, body)


# Det en spärrad sida aldrig får göra (ai-analyser/_om-ai-analyser.md): hämta något utifrån, spara något eller öppna fönster.
AI_SPARR = re.compile(r'\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|localStorage|sessionStorage|indexedDB|'
                      r'window\.open\s*\(|\bimport\s*\(|allow-same-origin|allow-top-navigation|<script[^>]*\bsrc\s*=|<base\b')
AI_DEL_SLAG = {'bild', 'tabell', 'etikett'}


def rubrik_ider(body: str) -> set:
    """Rubrikernas id som sajten ger dem (github-slugger, som Astro): gemener, skiljetecken bort, mellanslag blir
    bindestreck och en upprepad rubrik får -1, -2 …"""
    sedda: dict = {}
    ider = set()
    for m in re.finditer(r'^#{1,6}\s+(.+?)\s*#*\s*$', body, re.M):
        t = re.sub(r'\[([^\]]*)\]\([^)]*\)', r'\1', m.group(1))
        t = re.sub(r'[*_`]', '', t).lower()
        s = re.sub(r'[^\w\- ]', '', t).replace(' ', '-')
        n = sedda.get(s, 0)
        sedda[s] = n + 1
        ider.add(s if n == 0 else f'{s}-{n}')
    return ider


def kontrollera_ai_interaktiva(rel: str, id_: str, body: str):
    """Den interaktiva versionen (interaktiv.html) och de interaktiva delarna i texten (delar.json och filen den pekar
    på) i public/ai-analyser/<id>/: spärren i filerna, regeln i public/_headers och att varje del har en rubrik att stå vid."""
    mapp = ROT / 'public' / 'ai-analyser' / id_
    hfil = ROT / 'public' / '_headers'
    headers = hfil.read_text(encoding='utf-8') if hfil.is_file() else ''
    sidor = ['interaktiv.html'] if (mapp / 'interaktiv.html').is_file() else []
    manifest = mapp / 'delar.json'
    if manifest.is_file():
        mrel = f'public/ai-analyser/{id_}/delar.json'
        try:
            d = json.loads(manifest.read_text(encoding='utf-8'))
        except ValueError as e:
            F(f'{mrel}: går inte att läsa som JSON ({e})')
            d = None
        if d is not None and not isinstance(d, dict):
            F(f'{mrel}: ska vara ett objekt med fil, kurs, scenarier och delar')
        elif isinstance(d, dict):
            fil = d.get('fil', 'delar.html')
            if not isinstance(fil, str) or not re.fullmatch(r'[a-z0-9-]+\.html', fil):
                F(f'{mrel}: fil ska vara ett filnamn som delar.html')
            elif not (mapp / fil).is_file():
                F(f'{mrel}: filen {fil} finns inte i public/ai-analyser/{id_}/')
            else:
                sidor.append(fil)
            kurs = d.get('kurs')
            if isinstance(kurs, bool) or not isinstance(kurs, (int, float)) or kurs <= 0:
                F(f'{mrel}: kurs ska vara kursen analysen utgår från, ett tal')
            scen = d.get('scenarier', [])
            if not isinstance(scen, list) or any(not isinstance(x, dict) or not isinstance(x.get('id'), str) or not isinstance(x.get('namn'), str) for x in scen):
                F(f'{mrel}: scenarier ska vara en lista med id och namn – det första är analysens eget fall')
            delar = d.get('delar')
            if not isinstance(delar, list) or not delar:
                F(f'{mrel}: delar saknas')
                delar = []
            ider = rubrik_ider(body)
            sedda = set()
            for x in delar:
                if not isinstance(x, dict):
                    F(f'{mrel}: varje del ska ha id, rubrik, ersatter och titel')
                    continue
                did = x.get('id')
                if not isinstance(did, str) or not re.fullmatch(r'[a-z0-9-]+', did):
                    F(f'{mrel}: delens id ({did}) ska vara gemener, siffror och bindestreck')
                elif did in sedda:
                    F(f'{mrel}: delen {did} står två gånger')
                sedda.add(did)
                if not isinstance(x.get('titel'), str) or not x['titel'].strip():
                    F(f'{mrel}: delen {did} saknar titel (ramens namn för skärmläsare)')
                if x.get('rubrik') not in ider:
                    F(f'{mrel}: delen {did} ska stå vid rubriken {x.get("rubrik")!r}, som inte finns i {rel}')
                ers = x.get('ersatter')
                if not isinstance(ers, list) or any(e not in AI_DEL_SLAG for e in ers):
                    F(f'{mrel}: delen {did}: ersatter ska vara en lista med {", ".join(sorted(AI_DEL_SLAG))}')
    for fil in sidor:
        frel = f'public/ai-analyser/{id_}/{fil}'
        t = (mapp / fil).read_text(encoding='utf-8', errors='replace')
        for m in AI_SPARR.finditer(t):
            F(f'{frel}: {m.group(0).strip()} – en spärrad sida hämtar inget utifrån, sparar inget och öppnar inga fönster')
        for m in re.finditer(r'<link\b[^>]*>', t, re.I):
            href = re.search(r'href\s*=\s*["\']?([^"\'\s>]+)', m.group(0))
            if 'stylesheet' in m.group(0).lower() and not (href and href.group(1).startswith('https://fonts.googleapis.com/')):
                F(f'{frel}: stilmallar bara inbäddade eller från Google Fonts ({m.group(0)[:80]})')
        if 'Content-Security-Policy' not in t:
            V(f'{frel}: saknar <meta http-equiv="Content-Security-Policy"> – samma som regeln i public/_headers')
        regel = re.search(r'^/ai-analyser/:id/' + re.escape(fil) + r'[ \t]*\n((?:[ \t]+.*(?:\n|$))+)', headers, re.M)
        if not regel or 'sandbox allow-scripts' not in regel.group(1) or "connect-src 'none'" not in regel.group(1):
            F(f'{frel}: public/_headers saknar regeln /ai-analyser/:id/{fil} med CSP sandbox och connect-src \'none\'')



def textfiler(fran_head=False) -> list[str]:
    if fran_head:
        r = subprocess.run(['git', 'ls-tree', '-r', '--name-only', BAS, TEXTER], cwd=ROT, capture_output=True, text=True)
        return [f for f in r.stdout.split() if f.endswith('.md') and not Path(f).name.startswith(('_', '.'))] if r.returncode == 0 else []
    mapp = ROT / TEXTER
    return [str(p.relative_to(ROT)) for p in sorted(mapp.rglob('*.md')) if not p.name.startswith(('_', '.'))] if mapp.exists() else []


def mappfiler(mapp: str, fran_head=False) -> list[str]:
    """Markdown-filerna i en mapp (utom _om-filerna) – i arbetskopian eller i BAS."""
    if fran_head:
        r = subprocess.run(['git', 'ls-tree', '-r', '--name-only', BAS, mapp], cwd=ROT, capture_output=True, text=True)
        return [f for f in r.stdout.split() if f.endswith('.md') and not Path(f).name.startswith(('_', '.'))] if r.returncode == 0 else []
    m = ROT / mapp
    return [str(p.relative_to(ROT)) for p in sorted(m.rglob('*.md')) if not p.name.startswith(('_', '.'))] if m.exists() else []


_MARKERINGAR = None


def _markeringar():
    """Mina markeringar i dagboken: den senaste per id (inte borttagna), med sidan, inläggets bolag och när den gjordes."""
    global _MARKERINGAR
    if _MARKERINGAR is not None:
        return _MARKERINGAR
    poster = []
    for f in sorted((ROT / 'dagbok').glob('*/*.md')):
        t = f.read_text(encoding='utf-8')
        if 'typ: markering' not in t[:600]:
            continue
        try:
            h = yaml.safe_load(t.split('---', 2)[1]) or {}
        except Exception:
            continue
        if h.get('typ') != 'markering' or not h.get('sida'):
            continue
        poster.append(h)
    poster.sort(key=lambda h: str(h.get('skriven') or ''))
    per = {}
    for h in poster:
        for m in h.get('markeringar') or []:
            if not isinstance(m, dict) or not m.get('id'):
                continue
            k = (h['sida'], m['id'])
            if m.get('borttagen'):
                per.pop(k, None)
                continue
            gammal = per.get(k)
            per[k] = {**m, 'sida': h['sida'], 'postbolag': h.get('bolag') or [], 'skapad': (gammal or {}).get('skapad') or str(h.get('skriven') or '')[:10]}
    _MARKERINGAR = list(per.values())
    return _MARKERINGAR


def datum_av(v):
    return str(v)[:10] if v else ''


def att_bemota(bolag, fore_dag):
    """Röda och avgörande markeringar om bolaget gjorda före dagen (ÅÅÅÅ-MM-DD): bolaget i markeringen, i inlägget eller i
    sidans adress (förstudien, djupdykningen, analysen, bolagssidan). Sajten gissar också bolaget ur rubriken i briefer –
    de visas i spåret på analysens sida men prövas inte här."""
    if not bolag:
        return []
    ut = []
    for m in _markeringar():
        if not (m.get('farg') == 'rod' or m.get('avgorande')):
            continue
        egna = m.get('bolag') or []
        hor = bolag in egna or (not egna and bolag in m['postbolag']) or (not egna and not m['postbolag'] and re.search(rf'(^|[/-]){re.escape(bolag)}/', m['sida']))
        if hor and m['skapad'] < fore_dag:
            ut.append(m['id'])
    return ut


def fargkodsfel(body):
    """Felen i färgkoden ({+ … +} och {- … -}, src/lib/fargkod.ts) i en analys: stycke för stycke."""
    fel = []
    for nr, stycke in enumerate(re.split(r'\n\s*\n', body), 1):
        if not re.search(r'\{[+-]|[+-]\}', stycke):
            continue
        forsta = stycke.lstrip()
        if forsta.startswith(('#', '|', '*Figur', '[^', '![')):
            fel.append(f'stycke {nr} är en rubrik, tabell, bild, bildtext eller not: "{forsta[:50]}"')
            continue
        oppen = None
        for m in re.finditer(r'\{\+|\+\}|\{-|-\}', stycke):
            t = m.group(0)
            if t in ('{+', '{-'):
                if oppen:
                    fel.append(f'stycke {nr}: en markering börjar inne i en annan ("{stycke[max(0, m.start() - 30):m.start() + 20]}")')
                    break
                oppen = t
            else:
                if oppen != ('{+' if t == '+}' else '{-'):
                    fel.append(f'stycke {nr}: "{t}" stänger ingen markering ("{stycke[max(0, m.start() - 40):m.start() + 2]}")')
                    break
                oppen = None
        else:
            if oppen:
                fel.append(f'stycke {nr}: "{oppen}" stängs inte inom stycket')
    return fel


def kontrollera_analysdatabanken():
    """Analysdatabanken: Claudes utkast (prompter/analysutkast.md) och Sparringpartnerns granskningar (Workern,
    prompter/analysgranskning.md) – fälten sajten bygger på. Båda är Claudes ord och låsta när de sparats (skydd)."""
    tal = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool) and v > 0
    utkast_ids = set()
    for rel in mappfiler(ANALYSUTKAST):
        p = ROT / rel
        d, body = frontmatter(p.read_text(encoding='utf-8'), rel)
        m = UTKAST_NAMN.fullmatch(p.stem)
        utkast_ids.add(p.stem)
        if not m:
            F(f'{rel}: filnamnet ska vara ÅÅÅÅ-MM-DD-<bolag>.md')
            continue
        if p.parent.name != m.group(1)[:4] or p.parent.parent != ROT / ANALYSUTKAST.rstrip('/'):
            F(f'{rel}: filen ska ligga i mappen {ANALYSUTKAST}{m.group(1)[:4]}/')
        if d.get('bolag') != m.group(2):
            F(f'{rel}: bolag ({d.get("bolag")}) ska vara {m.group(2)}, som i filnamnet')
        if not ar_datum(d.get('datum')) or str(d.get('datum')) != m.group(1):
            F(f'{rel}: datum ska vara samma dag som i filnamnet')
        for k in ('namn', 'tes', 'prompt'):
            if not str(d.get(k) or '').strip():
                F(f'{rel}: fältet {k} saknas')
        # Inriktningen: köpanalys, säljanalys eller neutral – i huvudet från 1.6.
        try:
            pv = tuple(int(x) for x in str(d.get('prompt') or '0').split('.')[:2])
        except ValueError:
            pv = (0, 0)
        if d.get('inriktning') is not None and d['inriktning'] not in ('kop', 'salj', 'neutral'):
            F(f'{rel}: inriktning ska vara kop, salj eller neutral (prompter/analysutkast.md, Inriktningen)')
        elif d.get('inriktning') is None and pv >= (1, 6):
            F(f'{rel}: fältet inriktning saknas – kop, salj eller neutral (prompter/analysutkast.md, Inriktningen)')
        for k in ('kurs', 'riktkurs', 'bear', 'bull', 'kop_lag', 'kop_hog'):
            if d.get(k) is not None and not tal(d[k]):
                F(f'{rel}: {k} ska vara ett positivt tal')
        if tal(d.get('kop_hog')) and tal(d.get('riktkurs')) and d['kop_hog'] > d['riktkurs']:
            F(f'{rel}: köpintervallet ska ligga under riktkursen')
        if tal(d.get('kop_lag')) and tal(d.get('kop_hog')) and d['kop_lag'] > d['kop_hog']:
            F(f'{rel}: köpintervallet – kop_lag ska vara lägre än kop_hog')
        if d.get('fel_om') is not None and (not isinstance(d['fel_om'], list) or not all(isinstance(x, str) and x.strip() for x in d['fel_om'])):
            F(f'{rel}: fel_om ska vara en lista med texter')
        rubriker = re.findall(r'^##\s+(.+?)\s*$', body, re.M)
        try:
            version = tuple(int(x) for x in str(d.get('prompt') or '0').split('.')[:2])
        except ValueError:
            version = (0, 0)
        avsnitt = ANALYS_AVSNITT_12 if version >= (1, 2) else ANALYS_AVSNITT
        for a in avsnitt:
            if not any(r.startswith(a) for r in rubriker):
                F(f'{rel}: avsnittet "## {a}" saknas (prompter/analysutkast.md, Analysen)')
        if version >= (1, 2):
            ordning = [next((i for i, r in enumerate(rubriker) if r.startswith(a)), -1) for a in avsnitt]
            if all(i >= 0 for i in ordning) and ordning != sorted(ordning):
                F(f'{rel}: avsnitten står inte i promptens ordning (prompter/analysutkast.md, Analysen)')
        for n in set(re.findall(r'\[\^([^\]]+)\](?!:)', body)):
            if f'[^{n}]:' not in body:
                F(f'{rel}: noten [^{n}] saknar sin definition')
        # Inga tankstreck: varken – eller — i texten eller i huvudets texter.
        try:
            ny_prompt = tuple(int(x) for x in str(d.get('prompt') or '0').split('.')[:2]) >= (1, 1)
        except ValueError:
            ny_prompt = False
        if ny_prompt:
            huvudtext = ' '.join(str(v) for k, v in d.items() if isinstance(v, str)) + ' '.join(str(x) for x in d.get('fel_om') or [])
            for i, rad in enumerate(body.splitlines(), 1):
                if '–' in rad or '—' in rad:
                    F(f'{rel}: rad {i} har ett tankstreck (– eller —) – skriv om meningen (prompter/analysutkast.md, Språket)')
                    break
            if '–' in huvudtext or '—' in huvudtext:
                F(f'{rel}: huvudet har ett tankstreck (– eller —) – skriv om (prompter/analysutkast.md, Språket)')
        # Färgkoden: {+ … +} grönt och {- … -} rött, hela satser inom ett stycke –
        # varje markör stängd, inget nästlat, inget i rubriker, tabeller, bildtexter eller noter.
        # Spåret: varje röd och varje avgörande markering om bolaget från före utkastet
        # står i sparet – med avsnittet där analysen bemöter den, eller Inte i analysen med skälet.
        if version >= (1, 3):
            sparet = d.get('sparet') or []
            listade = set()
            if not isinstance(sparet, list):
                F(f'{rel}: sparet ska vara en lista')
                sparet = []
            for r in sparet:
                if not isinstance(r, dict) or not isinstance(r.get('mk'), list) or not r['mk'] or not str(r.get('avsnitt') or '').strip():
                    F(f'{rel}: sparet – varje rad har mk (en lista med markeringarnas id) och avsnitt')
                    continue
                av = str(r['avsnitt']).strip()
                if not av.lower().startswith('inte i analysen') and not any(rb.startswith(av) or av.startswith(rb) for rb in rubriker):
                    F(f'{rel}: sparet – avsnittet "{av}" finns inte bland rubrikerna (eller skriv Inte i analysen: skälet)')
                if av.lower().startswith('inte i analysen') and not str(r.get('hur') or '').strip() and ':' not in av:
                    F(f'{rel}: sparet – Inte i analysen kräver skälet (hur)')
                listade.update(str(x) for x in r['mk'])
            tappade = [m for m in att_bemota(d.get('bolag'), datum_av(d.get('datum'))) if m not in listade]
            if tappade:
                F(f'{rel}: sparet saknar {len(tappade)} röda eller avgörande markeringar: {", ".join(tappade[:8])}{" …" if len(tappade) > 8 else ""} (prompter/analysutkast.md, Spåret)')
        for fel in fargkodsfel(body):
            F(f'{rel}: färgkoden – {fel} (prompter/analysutkast.md, Färgkoden)')
        # Bilderna (prompt v1.1): i utkastets egen mapp, som finns – aldrig en länk direkt till en originalsida (.pdf).
        for lank in re.findall(r'!\[[^\]]*\]\(([^)\s]+)\)', body):
            if lank.lower().endswith('.pdf'):
                F(f'{rel}: bilden {lank} länkar en .pdf – länka bilden (.jpg/.png); sajten visar originalsidan själv')
            elif not lank.startswith(f'/bilder/analysdatabank/{p.stem}/'):
                F(f'{rel}: bilden {lank} ska ligga i /bilder/analysdatabank/{p.stem}/')
            elif not (ROT / 'public' / lank.lstrip('/')).exists():
                F(f'{rel}: bilden {lank} finns inte i public/')
        # Prompt 2.0: rösten, fallen och bilagan.
        if version >= (2, 0):
            # Rösten: inget om arbetet bakom och inget tillbaka till mig själv – i texten, bildtexterna och noterna.
            for mr in list(ANALYS_ROSTFEL.finditer(body))[:5]:
                F(f'{rel}: rad {body.count(chr(10), 0, mr.start()) + 1} – "{mr.group(0)}" hänvisar till arbetet bakom analysen eller till mig själv; skriv om meningen (prompter/analysutkast.md, Rösten)')
            # Riktkursens grund (prompt 2.3): först min DCF, annars en enkel DCF eller – med skäl – multipeln med kassaflödet.
            if version >= (2, 3) and d.get('riktkurs_grund') not in ('min-dcf', 'enkel-dcf', 'multipel'):
                F(f'{rel}: riktkurs_grund ska vara min-dcf, enkel-dcf eller multipel (python3 scripts/fall.py huvud; prompter/analysutkast.md, Siffrorna)')
            # Fallen: huvudet går ihop (python3 scripts/fall.py huvud) och tabellen under Värdering och riktkurs har samma tal.
            fall, kurs, hor, krav = d.get('fall'), d.get('kurs'), d.get('horisont_ar'), d.get('krav')
            if not isinstance(fall, dict) or not all(isinstance(fall.get(n), dict) for n in ('nedsida', 'basfall', 'uppsida')):
                F(f'{rel}: fältet fall saknas eller är ofullständigt – skriv ut det med python3 scripts/fall.py huvud (prompter/analysutkast.md, Siffrorna)')
            elif not (tal(kurs) and tal(hor) and tal(krav)):
                F(f'{rel}: kurs, horisont_ar och krav ska vara positiva tal (python3 scripts/fall.py huvud)')
            else:
                vardering = re.search(r'^##\s+Värdering och riktkurs.*?(?=^##\s|\Z)', body, re.M | re.S)
                # Tusentalsavgränsaren (mellanslag, hårt eller smalt) tas bort innan talen jämförs.
                vtext = re.sub(r'(?<=\d)[ \u00a0\u202f\u2009](?=\d{3}(?!\d))', '', vardering.group(0)) if vardering else ''
                forra = None
                for n, falt in (('nedsida', 'bear'), ('basfall', 'riktkurs'), ('uppsida', 'bull')):
                    c = fall[n]
                    kh = c.get('kurs_horisont')
                    if not tal(kh):
                        F(f'{rel}: fall.{n}.kurs_horisont ska vara ett positivt tal')
                        continue
                    # Sedan prompt 2.3: kassaflödet fram till horisonten räknas in – slutvärdet är
                    # kursen vid horisonten plus fallets utdelning och kassa (saknas de är det kursen ensam, som förut).
                    pa_vagen = sum(c[k] for k in ('utdelning', 'kassa') if isinstance(c.get(k), (int, float)) and not isinstance(c.get(k), bool))
                    slut = kh + pa_vagen
                    tot, par = (slut / kurs - 1) * 100, ((slut / kurs) ** (1 / hor) - 1) * 100
                    ar_tal = lambda x: isinstance(x, (int, float)) and not isinstance(x, bool)
                    if not ar_tal(c.get('totalt')) or abs(c['totalt'] - tot) > 1.0:
                        F(f'{rel}: fall.{n}.totalt ({c.get("totalt")}) ska vara slutvärdet (kursen vid horisonten plus utdelning och kassa) mot kursen, {tot:.0f} %')
                    if not ar_tal(c.get('per_ar')) or abs(c['per_ar'] - par) > 0.15:
                        F(f'{rel}: fall.{n}.per_ar ({c.get("per_ar")}) ska vara {par:.1f} % per år')
                    varde = slut / (1 + krav / 100) ** hor
                    if not tal(d.get(falt)) or abs(d[falt] - varde) > max(0.01 * varde, 0.51):
                        F(f'{rel}: {falt} ({d.get(falt)}) ska vara fallets värde i dag – slutvärdet / (1 + kravet)^horisonten = {varde:.0f}')
                    if forra is not None and kh <= forra:
                        F(f'{rel}: fall – kursen vid horisonten ska vara lägst i nedsidan och högst i uppsidan')
                    forra = kh
                    if vardering:
                        khs = str(int(kh)) if float(kh).is_integer() else f'{kh:.2f}'.replace('.', ',')
                        if khs not in vtext:
                            F(f'{rel}: Värdering och riktkurs – kursen vid horisonten i {n} ({khs}) står inte i avsnittet; tabellen och huvudet ska ha samma tal (python3 scripts/fall.py tabell)')
                        if ar_tal(c.get('per_ar')) and f'{abs(c["per_ar"]):.1f}'.replace('.', ',') not in vtext:
                            F(f'{rel}: Värdering och riktkurs – avkastningen per år i {n} ({c["per_ar"]}) står inte i avsnittet; tabellen och huvudet ska ha samma tal')
            # Bilderna: en bildtext direkt under varje bild – Figur i texten, Bilaga under ## Bilagor – numrerade i ordning,
            # och ingen sida ur en analysrapport i löptexten.
            rader = body.splitlines()
            bilaga_rad = next((i for i, r in enumerate(rader) if re.match(r'^##\s+Bilagor\b', r)), None)
            figurer, bilagor = [], []
            for i, r in enumerate(rader):
                mb = re.match(r'^!\[[^\]]*\]\(([^)\s]+)\)', r)
                if not mb:
                    continue
                text = rader[i + 1].strip() if i + 1 < len(rader) else ''
                mt = re.match(r'^\*(Figur|Bilaga) (\d+)\.', text)
                i_bilagan = bilaga_rad is not None and i > bilaga_rad
                if not mt:
                    F(f'{rel}: bilden {mb.group(1)} saknar bildtext på raden under (*Figur n. …* i texten, *Bilaga n. …* i bilagan)')
                    continue
                if (mt.group(1) == 'Bilaga') != i_bilagan:
                    F(f'{rel}: {mt.group(1)} {mt.group(2)} – bilderna i texten heter Figur och bilderna under ## Bilagor heter Bilaga')
                (bilagor if i_bilagan else figurer).append(int(mt.group(2)))
                kalla = re.search(r'Källa:\s*(.+)$', text)
                if not i_bilagan and re.search(r'\.jpe?g$', mb.group(1), re.I) and kalla and ANALYS_TREDJE_PART.search(kalla.group(1)):
                    F(f'{rel}: Figur {mt.group(2)} är en sida ur en analysrapport – den hör till bilagan; i texten står egna grafer och bolagets eget material (prompter/analysutkast.md, Bilder)')
            for namn, lista in (('Figur', figurer), ('Bilaga', bilagor)):
                if lista != list(range(1, len(lista) + 1)):
                    F(f'{rel}: {namn} ska numreras 1, 2, 3 … i textens ordning (står: {", ".join(str(x) for x in lista)})')
            if bilaga_rad is None:
                F(f'{rel}: avsnittet "## Bilagor" saknas – bilderna att välja bland (prompter/analysutkast.md, Bilder)')
            for falt, lista in (('bilder', figurer), ('bilagor', bilagor)):
                if d.get(falt) is not None and d[falt] != len(lista):
                    F(f'{rel}: {falt} i huvudet ({d[falt]}) är inte antalet i texten ({len(lista)})')
            if d.get('att_kolla') is not None and (not isinstance(d['att_kolla'], list) or not all(isinstance(x, str) and x.strip() for x in d['att_kolla'])):
                F(f'{rel}: att_kolla ska vara en lista med texter (en tom lista när inget finns)')
        # Prompt 2.2: sammanfattningen först – högst en A4-sida, utan noter och färgkod, så att
        # den går att kopiera ensam – och direkt efter den Det jag gillar och det jag inte gillar, före de tio avsnitten.
        if version >= (2, 2):
            delar = [(mr.group(1), mr.start(), mr.end()) for mr in re.finditer(r'^##\s+(.+?)\s*$', body, re.M)]
            del_text = lambda i: body[delar[i][2]:delar[i + 1][1] if i + 1 < len(delar) else len(body)]
            fargkod = lambda t: re.search(r'\{[+-]|[+-]\}', t)
            if not delar or delar[0][0] != ANALYS_SAMMANFATTNING:
                F(f'{rel}: analysen ska börja med avsnittet "## {ANALYS_SAMMANFATTNING}" (prompter/analysutkast.md, Sammanfattningen)')
            else:
                st = del_text(0)
                # Orden: bilderna och bildtexterna räknas inte, och inte heller Markdowns tecken.
                srader = [r for r in st.splitlines() if not r.lstrip().startswith('![') and not re.match(r'^\*(Figur|Bilaga) \d+\.', r.strip())]
                stext = re.sub(r'\[([^\]]*)\]\([^)]*\)', r'\1', ' '.join(srader))
                antal = sum(1 for o in re.sub(r'[*_`#>|]', ' ', stext).split() if re.search(r'\w', o))
                if antal > ANALYS_SAMMANFATTNING_ORD:
                    F(f'{rel}: sammanfattningen är {antal} ord – högst {ANALYS_SAMMANFATTNING_ORD}, en A4-sida, bilderna och bildtexterna oräknade (prompter/analysutkast.md, Sammanfattningen)')
                forsta = next((r.strip() for r in st.splitlines() if r.strip()), '')
                if not re.fullmatch(r'\*\*[^*]+\*\*', forsta):
                    F(f'{rel}: sammanfattningens första rad ska vara rubrikraden i fetstil – bolaget, vad jag gör och skälet (prompter/analysutkast.md, Sammanfattningen)')
                if re.search(r'\[\^[^\]]+\]', st):
                    F(f'{rel}: sammanfattningen har en not – den ska gå att kopiera ensam; källan nämns i texten eller står vid samma tal i analysen (prompter/analysutkast.md, Sammanfattningen)')
                if fargkod(st):
                    F(f'{rel}: sammanfattningen har färgkod – den står bara i de tio avsnitten (prompter/analysutkast.md, Färgkoden)')
                if len(re.findall(r'^!\[', st, re.M)) > 3:
                    F(f'{rel}: sammanfattningen har fler än tre bilder (prompter/analysutkast.md, Bilder)')
            if len(delar) < 2 or delar[1][0] != ANALYS_GILLAR:
                F(f'{rel}: avsnittet "## {ANALYS_GILLAR}" ska stå direkt efter sammanfattningen (prompter/analysutkast.md, Det jag gillar och det jag inte gillar)')
            else:
                gt = del_text(1)
                bitar = re.split(r'^###\s+(.+?)\s*$', gt, flags=re.M)
                if bitar[1::2] != ANALYS_GILLAR_LISTOR:
                    F(f'{rel}: under "{ANALYS_GILLAR}" står listorna "### Det jag gillar" och "### Det jag inte gillar", i den ordningen')
                else:
                    for namn, text in zip(bitar[1::2], bitar[2::2]):
                        punkter = len(re.findall(r'^[-*]\s+\S', text, re.M))
                        if not 1 <= punkter <= 5:
                            F(f'{rel}: "{namn}" har {punkter} punkter – tre till fem, färre bara när det inte finns fler (prompter/analysutkast.md, Det jag gillar och det jag inte gillar)')
                if re.search(r'\[\^[^\]]+\]', gt) or fargkod(gt) or re.search(r'^!\[', gt, re.M):
                    F(f'{rel}: "{ANALYS_GILLAR}" har inga noter, bilder eller färgkod – varje punkt står också i analysen (prompter/analysutkast.md)')
            # Spåret pekar på något av de tio avsnitten: en mening i sammanfattningen eller en rad i en lista är inget bemötande.
            for r in d.get('sparet') or []:
                av = str(r.get('avsnitt') or '').strip() if isinstance(r, dict) else ''
                if av.startswith(ANALYS_SAMMANFATTNING) or av.startswith('Det jag gillar'):
                    F(f'{rel}: sparet – "{av}" är inget av de tio avsnitten; en markering bemöts i analysen, inte i sammanfattningen eller listorna (prompter/analysutkast.md, Spåret)')
    for rel in mappfiler(ANALYSGRANSKNING):
        p = ROT / rel
        d, body = frontmatter(p.read_text(encoding='utf-8'), rel)
        m = GRANSKNING_NAMN.fullmatch(p.stem)
        if not m:
            F(f'{rel}: filnamnet ska vara ÅÅÅÅ-MM-DD-HHMM-<bolag>.md')
            continue
        if p.parent.name != m.group(1)[:4]:
            F(f'{rel}: filen ska ligga i mappen {ANALYSGRANSKNING}{m.group(1)[:4]}/')
        if d.get('bolag') != m.group(3):
            F(f'{rel}: bolag ({d.get("bolag")}) ska vara {m.group(3)}, som i filnamnet')
        for k in ('namn', 'skriven', 'utkast', 'granskad'):
            if d.get(k) in (None, ''):
                F(f'{rel}: fältet {k} saknas')
        if d.get('utkast') and str(d['utkast']) not in utkast_ids:
            V(f'{rel}: utkastet {d["utkast"]} finns inte i {ANALYSUTKAST}')
        if d.get('dom') is not None and d['dom'] not in ANALYS_DOM:
            F(f'{rel}: dom ska vara en av {", ".join(sorted(ANALYS_DOM))}')
        if not body.strip():
            F(f'{rel}: granskningen saknas')


def kontrollera_texter(innehav_ids):
    """Texterna i texter/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<slag>-<kortnamn>.md (prompter/text.md, texter/_om-texter.md): fälten sajten
    bygger på, att underlaget, besluten och inläggen finns (varningar), och att ett blogginlägg är anonymt och bara tar
    upp mina egna investeringar."""
    filer = textfiler()
    if not filer:
        return
    beslut_ids = {b.get('id') for b in (yaml_fil('beslutslogg/beslut.yaml') or {}).get('beslut', [])}
    dagbok = {Path(f).stem: f for f in dagboksfiler()}
    sparat_ids = set()
    for f in dagbok.values():
        try:
            dd, _ = frontmatter((ROT / f).read_text(encoding='utf-8'), f)
        except Exception:
            continue
        if dd.get('typ') == 'sparat' and dd.get('sparat'):
            sparat_ids.add(str(dd['sparat']))
    for rel in filer:
        p = ROT / rel
        d, body = frontmatter(p.read_text(encoding='utf-8'), rel)
        m = TEXT_NAMN.fullmatch(p.stem)
        if not m:
            F(f'{rel}: filnamnet ska vara ÅÅÅÅ-MM-DD-<mail|blogg>-<kortnamn>.md')
        elif p.parent.name != m.group(1)[:4] or p.parent.parent != ROT / 'texter':
            F(f'{rel}: filen ska ligga i mappen texter/{m.group(1)[:4]}/')
        if not isinstance(d.get('titel'), str) or not d['titel'].strip():
            F(f'{rel}: titel saknas')
        if not ar_datum(d.get('datum')):
            F(f'{rel}: datum saknas eller är inte ÅÅÅÅ-MM-DD')
        elif m and str(d['datum']) != m.group(1):
            F(f'{rel}: datum ({d.get("datum")}) ska vara samma dag som i filnamnet')
        slag = d.get('slag')
        if slag not in ('mail', 'blogg'):
            F(f'{rel}: slag ska vara mail eller blogg')
        elif m and slag != m.group(2):
            F(f'{rel}: slag ({slag}) ska vara samma som i filnamnet')
        for k in ('till', 'amne', 'ingress', 'tema', 'prompt'):
            if d.get(k) is not None and not isinstance(d[k], str):
                F(f'{rel}: {k} ska vara text')
        for k in ('portfoljer', 'bolag', 'underlag', 'beslut', 'dagbok'):
            v = d.get(k)
            if v is not None and (not isinstance(v, list) or not all(isinstance(x, str) and x.strip() for x in v)):
                F(f'{rel}: {k} ska vara en lista med text')
        pf = d.get('portfoljer') or []
        if isinstance(pf, list) and any(x not in TEXT_PORTFOLJER for x in pf):
            F(f'{rel}: portfoljer ska vara pa och/eller globalfond')
        for b in d.get('bolag') or []:
            if isinstance(b, str) and not BOLAG_RE.fullmatch(b):
                F(f'{rel}: bolaget {b!r} ska vara bolagets id (gemener, siffror och bindestreck)')
        for x in d.get('underlag') or []:
            if not isinstance(x, str):
                continue
            if x.startswith('tanke-'):
                if x[6:] not in dagbok:
                    V(f'{rel}: underlaget {x} – inlägget finns inte i dagboken')
            elif not SPARAT_ID.fullmatch(x):
                F(f'{rel}: underlaget {x!r} ska vara en sparad posts id (sp-…) eller tanke-<inläggets id>')
            elif x not in sparat_ids:
                V(f'{rel}: underlaget {x} finns inte bland det sparade')
        for x in d.get('beslut') or []:
            if isinstance(x, str) and x not in beslut_ids:
                V(f'{rel}: beslutet {x} finns inte i Beslutsloggen')
        for x in d.get('dagbok') or []:
            if isinstance(x, str) and x not in dagbok:
                V(f'{rel}: inlägget {x} finns inte i dagboken')
        if slag == 'blogg':
            # Bloggen: anonym och bara PA – fonden står aldrig i det som är tänkt som bloggtext (CLAUDE.md, regel 9).
            if any(x != 'pa' for x in pf):
                F(f'{rel}: ett blogginlägg tar bara upp mina egna investeringar – inte fonden')
            if TEXT_BLOGG_EJ.search(body) or TEXT_BLOGG_EJ.search(str(d.get('titel') or '')):
                F(f'{rel}: ett blogginlägg är anonymt och handlar inte om fonden – texten nämner {TEXT_BLOGG_EJ.search(body + " " + str(d.get("titel") or "")).group(0)}')
            if d.get('till') or d.get('amne'):
                V(f'{rel}: till och amne hör till ett mail')
        if not body.strip():
            F(f'{rel}: texten saknas')
        if re.search(r'<(script|style|iframe)|<div[^>]*style=', body, re.I) or re.search(r'<[a-z][^>]*\son[a-z]+\s*=', body, re.I):
            F(f'{rel}: texten får inte ha skript, stilar, händelseattribut eller <div> med stilar')
        for src in re.findall(r'\]\((/bilder/[^)\s]+)\)', body):
            if not (ROT / 'public' / src.lstrip('/')).exists():
                F(f'{rel}: bilden {src} finns inte')


MOTEN = 'moten/'  # bolagsmötena ur Granola (prompter/bolagslaget.md, del A): en fil per möte, låst när den sparats
MOTE_NAMN = re.compile(r'(\d{4}-\d{2}-\d{2})-([a-z0-9][a-z0-9-]*?)(?:-(\d+))?')
MOTE_SLAG = {'ledning', 'ir', 'analytiker', 'expert', 'konferens', 'kollega', 'annat'}
MOTE_AVSNITT = ('## Claudes läsning', '## Granolas sammanfattning', '## Mina anteckningar')  # ordningen sedan 17 nov 2026 (prompten v1.6)
BOLAG_RE = re.compile(r'[a-z0-9][a-z0-9-]*')


def motesfiler(fran_head=False) -> list[str]:
    if fran_head:
        r = subprocess.run(['git', 'ls-tree', '-r', '--name-only', BAS, MOTEN], cwd=ROT, capture_output=True, text=True)
        return [f for f in r.stdout.split() if f.endswith('.md') and not Path(f).name.startswith(('_', '.'))] if r.returncode == 0 else []
    mapp = ROT / MOTEN
    return [str(p.relative_to(ROT)) for p in sorted(mapp.rglob('*.md')) if not p.name.startswith(('_', '.'))] if mapp.exists() else []


# En rad i rapportkalendern som är en kapitalmarknadsdag (också investerar- och analytikerdag) – samma som
# arKapitalmarknadsdag i src/lib/rapportlasning.ts.
KAPITALMARKNADSDAG = re.compile(r"kapitalmarknad|capital markets?|\bCMD\b|investor (day|days|update)|investerardag|analysts?[' ]?s? day|analytikerdag|strategidag|strategy day|teknikdag|technology day|innovation day", re.I)
BEVAKNINGSLISTA = 'bevakningslista/lista.yaml'  # startlistan (Claudes utkast); ägarens ändringar står i dagboken
BEVAKNINGSDATA = 'bevakning/data/bevakningslista.yaml'  # kursjobbets siffror, delen bevakningslista
BEVAKNINGSRAPPORTER = 'bevakning/data/bevakningsrapporter.yaml'  # kursjobbet: bevakningslistans rapportdagar och stängningar
MOTESFORBEREDELSER = 'motesforberedelser/'  # knappen Förbered möte (Workern): en fil per förberedelse, låst när den sparats
FORB_NAMN = re.compile(r'(\d{4}-\d{2}-\d{2})-(\d{4})-([a-z0-9][a-z0-9-]*)')


BEVAKNINGSKLUSTER = 'bevakningslista/kluster.yaml'  # klustren (Claudes utkast 5 december 2026), src/lib/kluster.ts


def kontrollera_kluster(innehav_ids):
    """Klustren i bevakningslista/kluster.yaml: kända grupper och faktorer, bolagens id och högst två kluster per bolag.
    Ett bolag som varken ägs eller står på listan är en varning (sålt eller borttaget – sidan visar det inte)."""
    p = ROT / BEVAKNINGSKLUSTER
    if not p.exists():
        return
    try:
        d = yaml.safe_load(p.read_text(encoding='utf-8')) or {}
    except yaml.YAMLError as e:
        F(f'{BEVAKNINGSKLUSTER}: YAML-fel: {e}')
        return
    grupper = {g.get('id') for g in (d.get('grupper') or []) if isinstance(g, dict)}
    try:
        faktorer = {f.get('id') for f in (yaml.safe_load((ROT / 'konstruktion' / 'regler.yaml').read_text(encoding='utf-8')) or {}).get('faktorer') or []}
    except (OSError, yaml.YAMLError):
        faktorer = set()
    try:
        lista = {r.get('id') for r in (yaml.safe_load((ROT / BEVAKNINGSLISTA).read_text(encoding='utf-8')) or {}).get('bolag') or [] if isinstance(r, dict)}
    except (OSError, yaml.YAMLError):
        lista = set()
    kanda = set(innehav_ids) | lista
    antal = {}
    kluster = d.get('kluster') or {}
    if not isinstance(kluster, dict):
        F(f'{BEVAKNINGSKLUSTER}: kluster ska vara id: {{ namn, grupp, bolag }}')
        return
    for kid, k in kluster.items():
        if not BOLAG_RE.fullmatch(str(kid)) or not isinstance(k, dict) or not k.get('namn'):
            F(f'{BEVAKNINGSKLUSTER}: klustret {kid} ska ha ett id i gemener och ett namn')
            continue
        if k.get('grupp') not in grupper:
            F(f'{BEVAKNINGSKLUSTER}: {kid} har gruppen {k.get("grupp")} – den ska stå under grupper')
        if k.get('faktor') is not None and faktorer and k['faktor'] not in faktorer:
            F(f'{BEVAKNINGSKLUSTER}: {kid} har faktorn {k["faktor"]} – den finns inte i konstruktion/regler.yaml')
        if k.get('graf') not in (None, True, False):
            F(f'{BEVAKNINGSKLUSTER}: {kid}: graf ska vara true eller false')
        bolag = k.get('bolag') or []
        if not isinstance(bolag, list):
            F(f'{BEVAKNINGSKLUSTER}: {kid}: bolag ska vara en lista med id')
            continue
        if len(set(bolag)) != len(bolag):
            F(f'{BEVAKNINGSKLUSTER}: {kid} har ett bolag två gånger')
        for b in set(bolag):
            antal[b] = antal.get(b, 0) + 1
            if b not in kanda:
                V(f'{BEVAKNINGSKLUSTER}: {kid}: {b} varken ägs eller står på bevakningslistan – visas inte')
    for b, n in sorted(antal.items()):
        if n > 2:
            F(f'{BEVAKNINGSKLUSTER}: {b} står i {n} kluster – högst två')


def kontrollera_bevakningslista(innehav_ids):
    """Startlistan i bevakningslista/lista.yaml: ett id per bolag, kända roller och nivåer, kopplingar till innehav,
    index eller teser, och kursjobbets fil med rätt form. Fel stoppar bygget, så att en trasig fil inte tar ned sajten."""
    p = ROT / BEVAKNINGSLISTA
    if not p.exists():
        F(f'{BEVAKNINGSLISTA} saknas – sidan Bevakningslistan bygger på den')
        return
    try:
        d = yaml.safe_load(p.read_text(encoding='utf-8')) or {}
    except yaml.YAMLError as e:
        F(f'{BEVAKNINGSLISTA}: YAML-fel: {e}')
        return
    if not ar_datum(d.get('datum')):
        F(f'{BEVAKNINGSLISTA}: datum ska vara ÅÅÅÅ-MM-DD')
    index = d.get('index') or {}
    if not isinstance(index, dict):
        F(f'{BEVAKNINGSLISTA}: index ska vara id: {{ namn, vikter }}')
        index = {}
    for iid, x in index.items():
        if not BOLAG_RE.fullmatch(str(iid)) or not isinstance(x, dict) or not x.get('namn'):
            F(f'{BEVAKNINGSLISTA}: indexet {iid} ska ha ett id i gemener och ett namn')
            continue
        v = x.get('vikter') or {}
        if not isinstance(v, dict) or not all(BOLAG_RE.fullmatch(str(k)) and isinstance(w, (int, float)) and 0 < w < 100 for k, w in v.items()):
            F(f'{BEVAKNINGSLISTA}: vikterna i {iid} ska vara bolagets id: procent')
    teser = {q.stem for q in (ROT / 'tesbank' / 'teser').glob('*.md')}
    kanda = set(innehav_ids) | set(index) | teser
    sedda = set()
    for i, r in enumerate(d.get('bolag') or []):
        if not isinstance(r, dict) or not BOLAG_RE.fullmatch(str(r.get('id') or '')):
            F(f'{BEVAKNINGSLISTA}: rad {i + 1} saknar ett id i gemener med bindestreck')
            continue
        bid = r['id']
        if bid in sedda:
            F(f'{BEVAKNINGSLISTA}: {bid} står två gånger')
        sedda.add(bid)
        if not r.get('namn'):
            F(f'{BEVAKNINGSLISTA}: {bid} saknar namn')
        if r.get('roll') not in BEV_ROLL:
            F(f'{BEVAKNINGSLISTA}: {bid} har rollen {r.get("roll")} – den ska vara en av {", ".join(sorted(BEV_ROLL))}')
        if r.get('niva') is not None and r['niva'] not in BEV_NIVA:
            F(f'{BEVAKNINGSLISTA}: {bid} har nivån {r["niva"]} – folj eller noga')
        if r.get('datum') is not None and not ar_datum(r['datum']):
            F(f'{BEVAKNINGSLISTA}: {bid} har datum {r["datum"]} – ÅÅÅÅ-MM-DD')
        if r.get('ticker') is not None and not re.fullmatch(r'[A-Z0-9][A-Z0-9.\-]{0,19}', str(r['ticker'])):
            F(f'{BEVAKNINGSLISTA}: {bid} har tickern {r["ticker"]} – Yahoo-formen, t.ex. HEBA-B.ST')
        till = r.get('till') or []
        if not isinstance(till, list):
            F(f'{BEVAKNINGSLISTA}: {bid}: till ska vara en lista')
            continue
        for x in till:
            if x not in kanda:
                V(f'{BEVAKNINGSLISTA}: {bid} pekar på {x}, som inte är ett innehav, ett index eller en tes')
    q = ROT / BEVAKNINGSDATA
    if q.exists():
        try:
            dd = yaml.safe_load(q.read_text(encoding='utf-8')) or {}
        except yaml.YAMLError as e:
            F(f'{BEVAKNINGSDATA}: YAML-fel: {e}')
            return
        for k in ('bolag', 'innehav'):
            if dd.get(k) is not None and not isinstance(dd[k], dict):
                F(f'{BEVAKNINGSDATA}: {k} ska vara bolagets id: siffror')
    # Bevakningslistans rapporter (kursjobbet skriver filen, den finns efter första körningen): sidan Rapporter bygger på
    # formen, så ett fel stoppar bygget i stället för att ta ned sidan.
    q = ROT / BEVAKNINGSRAPPORTER
    if q.exists():
        try:
            dr = yaml.safe_load(q.read_text(encoding='utf-8')) or {}
        except yaml.YAMLError as e:
            F(f'{BEVAKNINGSRAPPORTER}: YAML-fel: {e}')
            return
        rap = dr.get('rapporter')
        if rap is not None and not isinstance(rap, list):
            F(f'{BEVAKNINGSRAPPORTER}: rapporter ska vara en lista')
            return
        for i, r in enumerate(rap or []):
            if not isinstance(r, dict) or not BOLAG_RE.fullmatch(str(r.get('bolag') or '')) or not ar_datum(r.get('datum')):
                F(f'{BEVAKNINGSRAPPORTER}: rad {i + 1} ska ha bolag (id) och datum (ÅÅÅÅ-MM-DD)')
                continue
            for k in ('fore', 'dag', 'efter'):
                v = r.get(k)
                if v is not None and not (isinstance(v, list) and len(v) == 2 and ar_datum(v[0]) and isinstance(v[1], (int, float))
                                          and not isinstance(v[1], bool) and v[1] > 0):
                    F(f'{BEVAKNINGSRAPPORTER}: {r["bolag"]} {r["datum"]}: {k} ska vara [ÅÅÅÅ-MM-DD, kurs]')


def forberedelsefiler(fran_head=False) -> list[str]:
    if fran_head:
        r = subprocess.run(['git', 'ls-tree', '-r', '--name-only', BAS, MOTESFORBEREDELSER], cwd=ROT, capture_output=True, text=True)
        return [f for f in r.stdout.split() if f.endswith('.md') and not Path(f).name.startswith(('_', '.'))] if r.returncode == 0 else []
    mapp = ROT / MOTESFORBEREDELSER
    return [str(x.relative_to(ROT)) for x in sorted(mapp.rglob('*.md')) if not x.name.startswith(('_', '.'))] if mapp.exists() else []


def kontrollera_motesforberedelser():
    """Förberedelserna i motesforberedelser/ÅÅÅÅ/ÅÅÅÅ-MM-DD-HHMM-<bolag>.md (Workern, knappen Förbered möte): fälten sajten
    bygger på. Texten är Claudes och låst när den sparats (skydd)."""
    for rel in forberedelsefiler():
        p = ROT / rel
        d, body = frontmatter(p.read_text(encoding='utf-8'), rel)
        m = FORB_NAMN.fullmatch(p.stem)
        if not m:
            F(f'{rel}: filnamnet ska vara ÅÅÅÅ-MM-DD-HHMM-<bolag>.md')
            continue
        if p.parent.name != m.group(1)[:4]:
            F(f'{rel}: filen ska ligga i mappen {MOTESFORBEREDELSER}{m.group(1)[:4]}/')
        if d.get('bolag') != m.group(3):
            F(f'{rel}: bolag ({d.get("bolag")}) ska vara {m.group(3)}, som i filnamnet')
        for k in ('namn', 'skriven'):
            if d.get(k) in (None, ''):
                F(f'{rel}: fältet {k} saknas')
        if not ar_datum(d.get('datum')) or str(d.get('datum')) != m.group(1):
            F(f'{rel}: datum ska vara samma dag som i filnamnet')
        if not body.strip():
            F(f'{rel}: frågeguiden saknas')


def kontrollera_moten():
    """Mötena i moten/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<bolag>.md: fälten sajten bygger på, de tre avsnitten i rätt ordning och att
    samma möte i Granola inte lästs in två gånger."""
    sedda = {}
    for rel in motesfiler():
        p = ROT / rel
        d, body = frontmatter(p.read_text(encoding='utf-8'), rel)
        m = MOTE_NAMN.fullmatch(p.stem)
        if not m:
            F(f'{rel}: filnamnet ska vara ÅÅÅÅ-MM-DD-<bolag>.md')
        elif p.parent.name != m.group(1)[:4] or p.parent.parent != ROT / 'moten':
            F(f'{rel}: filen ska ligga i mappen moten/{m.group(1)[:4]}/')
        for k in ('titel', 'datum'):
            if d.get(k) in (None, ''):
                F(f'{rel}: fältet {k} saknas')
        if d.get('datum') is not None and not ar_datum(d['datum']):
            F(f'{rel}: datum ska vara ÅÅÅÅ-MM-DD')
        elif m and d.get('datum') is not None and str(d['datum']) != m.group(1):
            F(f'{rel}: datum ({d.get("datum")}) ska vara samma dag som i filnamnet')
        bolag = d.get('bolag') or []
        if not isinstance(bolag, list) or not all(isinstance(b, str) and BOLAG_RE.fullmatch(b) for b in bolag):
            F(f'{rel}: bolag ska vara en lista med bolagens id (gemener, siffror och bindestreck)')
        if d.get('slag') is not None and d['slag'] not in MOTE_SLAG:
            F(f'{rel}: slag ska vara en av {", ".join(sorted(MOTE_SLAG))}')
        for k in ('fragor_kvar', 'deltagare'):
            v = d.get(k)
            if v is not None and (not isinstance(v, list) or not all(isinstance(x, str) and x.strip() for x in v)):
                F(f'{rel}: {k} ska vara en lista med text')
        fu = d.get('folj_upp')
        if fu is not None and (not isinstance(fu, list) or not all(isinstance(x, dict) and isinstance(x.get('text'), str) for x in fu)):
            F(f'{rel}: folj_upp ska vara en lista med {{ text, datum }}')
        te = d.get('tes_effekt')
        if te is not None and (not isinstance(te, dict) or not all(v in ('starkare', 'oforandrad', 'svagare') for v in te.values())):
            F(f'{rel}: tes_effekt ska vara bolag: starkare, oforandrad eller svagare')
        syn = d.get('syn')
        if syn is not None:
            if d.get('slag') not in ('analytiker', 'expert'):
                F(f'{rel}: syn finns bara för analytikermöten och expertsamtal (slag analytiker eller expert)')
            elif not isinstance(syn, dict) or not all(v in ('positiv', 'negativ', 'neutral') for v in syn.values()):
                F(f'{rel}: syn ska vara bolag: positiv, negativ eller neutral')
            elif any(k not in bolag for k in syn):
                F(f'{rel}: syn har bolag som inte står i bolag: {", ".join(k for k in syn if k not in bolag)}')
        pos = [body.find(a) for a in MOTE_AVSNITT]
        if any(x < 0 for x in pos):
            F(f'{rel}: texten ska ha avsnitten {", ".join(a[3:] for a in MOTE_AVSNITT)}')
        elif pos != sorted(pos):
            F(f'{rel}: avsnitten ska stå i ordningen {", ".join(a[3:] for a in MOTE_AVSNITT)}')
        if re.search(r'<(script|style|iframe)|<div[^>]*style=', body, re.I):
            F(f'{rel}: texten får inte ha skript, stilar eller <div> med stilar')
        gid = d.get('granola_id')
        if gid:
            if gid in sedda:
                F(f'{rel}: mötet {gid} är redan inläst i {sedda[gid]}')
            sedda[gid] = rel


LASVART = 'lasvart/'  # Annat läsvärt (prompter/lasvart.md): Claudes sammanfattning per dokument i Drive-mappen, låst när den sparats
LV_NAMN = re.compile(r'(\d{4}-\d{2}-\d{2})-([a-z0-9][a-z0-9-]*)')
LV_SLAG = {'analys', 'expertsamtal', 'presentation', 'artikel', 'ovrigt'}
LV_AVSNITT = ('## Kärnan', '## Det viktigaste', '## Att ifrågasätta')


def kontrollera_lasvart(innehav_ids):
    """Annat läsvärt i lasvart/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<kortnamn>.md: fälten sajten och morgonbriefen bygger på, avsnitten och att
    samma dokument i Drive inte sammanfattats två gånger."""
    sedda = {}
    for rel in mappfiler(LASVART):
        p = ROT / rel
        d, body = frontmatter(p.read_text(encoding='utf-8'), rel)
        m = LV_NAMN.fullmatch(p.stem)
        if not m:
            F(f'{rel}: filnamnet ska vara ÅÅÅÅ-MM-DD-<kortnamn>.md')
        elif p.parent.name != m.group(1)[:4] or p.parent.parent != ROT / 'lasvart':
            F(f'{rel}: filen ska ligga i mappen lasvart/{m.group(1)[:4]}/')
        for k in ('titel', 'datum', 'ingress'):
            if d.get(k) in (None, ''):
                F(f'{rel}: fältet {k} saknas')
        if d.get('datum') is not None and not ar_datum(d['datum']):
            F(f'{rel}: datum ska vara ÅÅÅÅ-MM-DD')
        elif m and d.get('datum') is not None and str(d['datum']) != m.group(1):
            F(f'{rel}: datum ({d.get("datum")}) ska vara samma dag som i filnamnet')
        if d.get('dokumentdatum') not in (None, '') and not ar_datum(d['dokumentdatum']):
            F(f'{rel}: dokumentdatum ska vara ÅÅÅÅ-MM-DD')
        if d.get('slag') is not None and d['slag'] not in LV_SLAG:
            F(f'{rel}: slag ska vara en av {", ".join(sorted(LV_SLAG))}')
        listor = {}
        for k in ('bolag', 'innehav'):
            v = d.get(k) or []
            if not isinstance(v, list) or not all(isinstance(b, str) and BOLAG_RE.fullmatch(b) for b in v):
                F(f'{rel}: {k} ska vara en lista med bolagens id (gemener, siffror och bindestreck)')
                v = []
            listor[k] = v
        for b in listor['innehav']:
            if b not in innehav_ids:
                F(f'{rel}: innehav {b} finns inte i portföljfilerna')
        if listor['innehav'] and not str(d.get('brief') or '').strip():
            F(f'{rel}: brief saknas – morgonbriefen tar med det som rör innehaven med den raden')
        syn = d.get('syn')
        if syn is not None:
            if not isinstance(syn, dict) or not all(v in ('positiv', 'negativ', 'neutral') for v in syn.values()):
                F(f'{rel}: syn ska vara bolag: positiv, negativ eller neutral')
            elif any(k not in listor['bolag'] + listor['innehav'] for k in syn):
                F(f'{rel}: syn har bolag som inte står i bolag eller innehav')
        rek = d.get('rekommendation')
        if rek is not None and (not isinstance(rek, dict) or not all(isinstance(v, str) and v.strip() for v in rek.values())):
            F(f'{rel}: rekommendation ska vara bolag: text')
        dr = d.get('drive')
        if not isinstance(dr, dict) or not dr.get('id') or not str(dr.get('url') or '').startswith('https://'):
            F(f'{rel}: drive ska ha id och url (länken till dokumentet i Drive)')
        else:
            if dr['id'] in sedda:
                F(f'{rel}: dokumentet {dr["id"]} är redan sammanfattat i {sedda[dr["id"]]}')
            sedda[dr['id']] = rel
        pos = [body.find(a) for a in LV_AVSNITT]
        if any(x < 0 for x in pos):
            F(f'{rel}: texten ska ha avsnitten {", ".join(a[3:] for a in LV_AVSNITT)}')
        elif pos != sorted(pos):
            F(f'{rel}: avsnitten ska stå i ordningen {", ".join(a[3:] for a in LV_AVSNITT)}')
        if listor['innehav'] and '## För mina innehav' not in body:
            F(f'{rel}: avsnittet För mina innehav saknas – dokumentet rör {", ".join(listor["innehav"])}')
        if re.search(r'<(script|style|iframe|img)|<div[^>]*style=', body, re.I):
            F(f'{rel}: texten får inte ha skript, stilar, bilder eller <div> med stilar')


RAPPORTLASNING = 'rapportlasning/'  # rapporterna jag följer (prompter/rapportlasning.md): Claudes läsning och mina PDF-markeringar
RL_NAMN = re.compile(r'(\d{4}-\d{2}-\d{2})-([a-z0-9][a-z0-9-]*)')
RL_SLAG = {'kvartalsrapport', 'arsredovisning', 'presentation', 'analys', 'ovrigt'}
RL_FARG = {'gul', 'gron', 'rod'}
# Fälten i huvudet som en ny inläsning av PDF:en får ändra – allt annat, och Claudes läsning i texten, är låst.
RL_RORLIGA = {'markeringar', 'markeringar_lasta'}
RL_DRIVE_RORLIGA = {'andrad', 'storlek_mb'}


def rapportlasningsfiler(fran_head=False) -> list[str]:
    if fran_head:
        r = subprocess.run(['git', 'ls-tree', '-r', '--name-only', BAS, RAPPORTLASNING], cwd=ROT, capture_output=True, text=True)
        return [f for f in r.stdout.split() if f.endswith('.md') and not Path(f).name.startswith(('_', '.'))] if r.returncode == 0 else []
    mapp = ROT / RAPPORTLASNING
    return [str(p.relative_to(ROT)) for p in sorted(mapp.rglob('*.md')) if not p.name.startswith(('_', '.'))] if mapp.exists() else []


def pdf_markerings_ids() -> set[str]:
    """Id:na för mina markeringar i rapporternas PDF:er (också de borttagna) – Sparringpartnerns svar pekar på dem."""
    ids: set[str] = set()
    for rel in rapportlasningsfiler():
        try:
            d, _ = frontmatter((ROT / rel).read_text(encoding='utf-8'), rel)
        except Exception:
            continue
        for m in d.get('markeringar') or []:
            if isinstance(m, dict) and m.get('id'):
                ids.add(str(m['id']))
    return ids


def kontrollera_rapportlasning():
    """Rapporterna jag följer, rapportlasning/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<bolag>-<kortnamn>.md: fälten sajten bygger på och mina
    markeringar ur PDF:en (scripts/pdf_markeringar.py) – id, ändring, färg, sidan och det markerade."""
    sedda_pdf: dict[str, str] = {}
    sedda_mk: dict[str, str] = {}
    for rel in rapportlasningsfiler():
        p = ROT / rel
        d, body = frontmatter(p.read_text(encoding='utf-8'), rel)
        m = RL_NAMN.fullmatch(p.stem)
        if not m:
            F(f'{rel}: filnamnet ska vara ÅÅÅÅ-MM-DD-<bolag>-<kortnamn>.md')
        elif p.parent.name != m.group(1)[:4] or p.parent.parent != ROT / 'rapportlasning':
            F(f'{rel}: filen ska ligga i mappen rapportlasning/{m.group(1)[:4]}/')
        for k in ('titel', 'datum', 'slag'):
            if d.get(k) in (None, ''):
                F(f'{rel}: fältet {k} saknas')
        if d.get('datum') is not None and not ar_datum(d['datum']):
            F(f'{rel}: datum ska vara ÅÅÅÅ-MM-DD')
        elif m and d.get('datum') is not None and str(d['datum']) != m.group(1):
            F(f'{rel}: datum ({d.get("datum")}) ska vara samma dag som i filnamnet')
        if d.get('slag') and d['slag'] not in RL_SLAG:
            F(f'{rel}: slag ska vara en av {", ".join(sorted(RL_SLAG))}')
        bolag = d.get('bolag') or []
        if not isinstance(bolag, list) or not all(isinstance(b, str) and BOLAG_RE.fullmatch(b) for b in bolag):
            F(f'{rel}: bolag ska vara en lista med bolagens id (gemener, siffror och bindestreck)')
        drive = d.get('drive') or {}
        if not isinstance(drive, dict) or (not drive.get('id') and (d.get('markeringar') or drive)):
            F(f'{rel}: drive.id saknas (filens id i Drive-mappen Rapporter) – det krävs när markeringarna kommer ur en PDF')
        elif not drive.get('id'):
            pass
        elif drive['id'] in sedda_pdf:
            F(f'{rel}: PDF:en {drive["id"]} är redan inläst i {sedda_pdf[drive["id"]]}')
        else:
            sedda_pdf[drive['id']] = rel
        mk = d.get('markeringar') or []
        if not isinstance(mk, list):
            F(f'{rel}: markeringar ska vara en lista')
            mk = []
        for x in mk:
            if not isinstance(x, dict):
                F(f'{rel}: varje markering ska vara en post med id, andring, farg, sida och citat')
                continue
            mid = str(x.get('id') or '')
            if not re.fullmatch(r'pdf-[0-9a-f]{10}', mid):
                F(f'{rel}: markeringens id {mid!r} ska vara pdf- och tio tecken (scripts/pdf_markeringar.py)')
            elif mid in sedda_mk:
                F(f'{rel}: markeringen {mid} finns redan i {sedda_mk[mid]}')
            sedda_mk[mid] = rel
            if not x.get('andring'):
                F(f'{rel}: markeringen {mid} saknar andring')
            if x.get('farg') not in RL_FARG:
                F(f'{rel}: markeringen {mid} har färgen {x.get("farg")!r} (gul, gron eller rod)')
            if not isinstance(x.get('sida'), int) or x['sida'] < 1:
                F(f'{rel}: markeringen {mid} ska ha sida = sidnumret i PDF:en')
            if not isinstance(x.get('citat', ''), str) or (not x.get('citat') and not x.get('kommentar')):
                F(f'{rel}: markeringen {mid} saknar både det markerade och kommentaren')
            if x.get('kommentar') is not None and not isinstance(x.get('kommentar'), str):
                F(f'{rel}: markeringen {mid} – kommentaren ska vara text')
        if not body.strip() and not mk:
            V(f'{rel}: varken Claudes läsning eller markeringar ännu')
        if re.search(r'<(script|style|iframe)|<div[^>]*style=', body, re.I):
            F(f'{rel}: texten får inte ha skript, stilar eller <div> med stilar')


RAPPORTDOKUMENT = 'rapportdokument/'  # bolagens egna rapporter och presentationer som text (scripts/rapporter_hamta.py)
RD_NAMN = re.compile(r'(\d{4}-\d{2}-\d{2}-[a-z0-9][a-z0-9-]*)-(rapport|presentation)')


def kontrollera_rapportdokument():
    """Rapportdokumenten, rapportdokument/ÅÅÅÅ/<rapportens id>-rapport.md och -presentation.md: fälten sajten bygger
    på, och att presentationens bilder pekar på grenen filer (/filer/…) och inte ligger i repot."""
    mapp = ROT / RAPPORTDOKUMENT
    if not mapp.exists():
        return
    for p in sorted(mapp.rglob('*.md')):
        if p.name.startswith(('_', '.')):
            continue
        rel = str(p.relative_to(ROT))
        d, body = frontmatter(p.read_text(encoding='utf-8'), rel)
        m = RD_NAMN.fullmatch(p.stem)
        if not m:
            F(f'{rel}: filnamnet ska vara <rapportens id>-rapport.md eller -presentation.md')
            continue
        if p.parent.name != m.group(1)[:4]:
            F(f'{rel}: filen ska ligga i mappen rapportdokument/{m.group(1)[:4]}/')
        if d.get('rapport') != m.group(1) or d.get('slag') != m.group(2):
            F(f'{rel}: rapport och slag ska stämma med filnamnet ({m.group(1)}, {m.group(2)})')
        for k in ('bolag', 'period', 'titel', 'url', 'kalla', 'publicerad'):
            if d.get(k) in (None, ''):
                F(f'{rel}: fältet {k} saknas')
        if d.get('bolag') and not BOLAG_RE.fullmatch(str(d['bolag'])):
            F(f'{rel}: bolag ska vara bolagets id')
        if not body.strip():
            F(f'{rel}: texten saknas')
        for src in re.findall(r'!\[[^\]]*\]\(([^)\s]+)', body):
            if not src.startswith('/filer/rapportdokument/'):
                F(f'{rel}: bilden {src} ska ligga i grenen filer (/filer/rapportdokument/…)')
        if re.search(r'<(script|style|iframe)|<div[^>]*style=', body, re.I):
            F(f'{rel}: texten får inte ha skript, stilar eller <div> med stilar')


TRANSKRIPT = 'transkript/'  # rapportcallens transkript ur Quartr (scripts/transkript.py), låsta när de sparats
TR_NAMN = re.compile(r'(\d{4})-\d{2}-\d{2}-[a-z0-9][a-z0-9-]*')


def kontrollera_transkript():
    """Rapportcallens transkript, transkript/ÅÅÅÅ/<rapportens id>.md: fälten sajten bygger på, och att det är Quartrs
    färdiga version (talarna har namn) och inte livetexten."""
    for rel in mappfiler(TRANSKRIPT):
        p = ROT / rel
        d, body = frontmatter(p.read_text(encoding='utf-8'), rel)
        m = TR_NAMN.fullmatch(p.stem)
        if not m:
            F(f'{rel}: filnamnet ska vara <rapportens id>.md (ÅÅÅÅ-MM-DD-<bolag>-<period>)')
            continue
        if p.parent.name != m.group(1) or p.parent.parent != ROT / 'transkript':
            F(f'{rel}: filen ska ligga i mappen transkript/{m.group(1)}/')
        if d.get('rapport') != p.stem:
            F(f'{rel}: rapport ska vara samma som filnamnet ({p.stem})')
        for k in ('bolag', 'period', 'titel', 'datum', 'url'):
            if d.get(k) in (None, ''):
                F(f'{rel}: fältet {k} saknas')
        if d.get('bolag') and not BOLAG_RE.fullmatch(str(d['bolag'])):
            F(f'{rel}: bolag ska vara bolagets id')
        if d.get('datum') is not None and not ar_datum(d['datum']):
            F(f'{rel}: datum ska vara ÅÅÅÅ-MM-DD')
        talare = d.get('talare') or []
        if not isinstance(talare, list) or not talare:
            F(f'{rel}: talare saknas – filen skrivs av scripts/transkript.py')
        elif any(not isinstance(t, dict) or not str(t.get('namn') or '').strip() or str(t.get('namn')).strip().isdigit() for t in talare):
            F(f'{rel}: talarna saknar namn – det är livetexten, inte Quartrs färdiga transkript')
        if not body.strip():
            F(f'{rel}: texten saknas')
        if re.search(r'<(script|style|iframe|img)|<div[^>]*style=|!\[', body, re.I):
            F(f'{rel}: texten får inte ha skript, stilar, bilder eller <div> med stilar')


def kontrollera_bolagslage():
    """Läget i mitt huvud, bolagslage/<bolag>.md: fälten sajten bygger på. Filen skrivs om av körningen Bolagsläget."""
    mapp = ROT / 'bolagslage'
    if not mapp.exists():
        return
    for p in sorted(mapp.glob('*.md')):
        if p.name.startswith(('_', '.')):
            continue
        rel = str(p.relative_to(ROT))
        d, body = frontmatter(p.read_text(encoding='utf-8'), rel)
        if d.get('bolag') != p.stem:
            F(f'{rel}: bolag ska vara samma som filnamnet ({p.stem})')
        if d.get('datum') is None or not ar_datum(d['datum']):
            F(f'{rel}: datum ska vara ÅÅÅÅ-MM-DD')
        if not d.get('underlag_till'):
            F(f'{rel}: underlag_till saknas (den senaste postens tid ur kön)')
        if not body.strip():
            F(f'{rel}: texten saknas')
        elif len(body.split()) > 220:
            V(f'{rel}: läget är {len(body.split())} ord – det ska vara kort (högst 130)')


GILLAR = 'gillar/'  # Gillar · Gillar inte (prompter/bolagslaget.md, del C): mina röda och gröna markeringar per tema
GILLAR_TEMAN = ('bransch', 'affarsmodell', 'ledning', 'balans', 'vardering', 'ovrigt')
GILLAR_KRAFTER = {'rivalitet', 'nya', 'substitut', 'leverantorer', 'kunder', 'kapital', 'reglering'}
FARGORD = {'gron': 'grön', 'rod': 'röd', 'gul': 'gul'}


def markeringar_nu() -> dict[str, dict]:
    """Mina markeringar som de ser ut nu: på sajten (dagboken – det senaste inlägget per markering gäller, en borttagen
    räknas inte; samma ordning som src/lib/markeringar.ts) och i rapporternas PDF:er (rapportlasning/, inte de
    borttagna) – färgen och kommentaren per id."""
    poster = []
    for rel in dagboksfiler():
        try:
            d, _ = frontmatter((ROT / rel).read_text(encoding='utf-8'), rel)
        except Exception:
            continue
        if d.get('typ') != 'markering':
            continue
        t = d.get('skriven')
        poster.append((t.timestamp() if hasattr(t, 'timestamp') else 0.0, Path(rel).stem, d))
    nu: dict[str, dict] = {}
    for _, _, d in sorted(poster, key=lambda x: (x[0], x[1])):
        for m in d.get('markeringar') or []:
            if not isinstance(m, dict) or not m.get('id'):
                continue
            if m.get('borttagen'):
                nu.pop(str(m['id']), None)
            elif m.get('farg'):
                nu[str(m['id'])] = {'farg': m.get('farg'), 'kommentar': str(m.get('kommentar') or '')}
    for rel in rapportlasningsfiler():
        try:
            d, _ = frontmatter((ROT / rel).read_text(encoding='utf-8'), rel)
        except Exception:
            continue
        for m in d.get('markeringar') or []:
            if isinstance(m, dict) and m.get('id') and not m.get('borttagen'):
                nu[str(m['id'])] = {'farg': m.get('farg'), 'kommentar': str(m.get('kommentar') or '')}
    return nu


AN_MARKERING = re.compile(r'(an-[a-z0-9]+)-m[a-z0-9]+')


def anteckningar_nu() -> set[str]:
    """Anteckningarnas id (an-…) i dagboken – de som inte är borttagna i sin senaste version. Det jag färgat grönt och
    rött i en anteckning är en markering med id:t <anteckningens id>-m<hash> (src/lib/anteckningskopplingar.ts); hashen
    räknas av sajten ur texten, så kontrollen prövar bara att anteckningen finns – inte färgen."""
    senast: dict[str, tuple] = {}
    for rel in dagboksfiler():
        try:
            d, _ = frontmatter((ROT / rel).read_text(encoding='utf-8'), rel)
        except Exception:
            continue
        if d.get('typ') != 'anteckning' or not d.get('anteckning'):
            continue
        t = d.get('skriven')
        nyckel = (t.timestamp() if hasattr(t, 'timestamp') else 0.0, Path(rel).stem)
        if str(d['anteckning']) not in senast or nyckel > senast[str(d['anteckning'])][0]:
            senast[str(d['anteckning'])] = (nyckel, bool(d.get('borttagen')))
    return {i for i, (_, borta) in senast.items() if not borta}


def kontrollera_gillar():
    """Gillar · Gillar inte, gillar/<bolag>.md (prompter/bolagslaget.md, del C, körningen Bolagsläget): fälten sajten
    bygger på, att varje rad pekar på markeringar som finns – gröna under gillar och röda under gillar_inte, var och en
    en gång – och att kontentan står ordagrant i markeringens kommentar (mina ord ändras aldrig). Markeringarna kan
    ändras på sajten efter att blocket skrivits – då är det bara en varning (blocket skrivs om nästa kväll); i ett block
    som skrivs i den här commiten är det ett fel."""
    mapp = ROT / GILLAR.rstrip('/')
    if not mapp.exists():
        return
    andrade: set[str] = set()
    for cmd in (['git', 'diff', '--name-only', BAS, '--', GILLAR], ['git', 'ls-files', '--others', '--exclude-standard', '--', GILLAR]):
        r = subprocess.run(cmd, cwd=ROT, capture_output=True, text=True)
        if r.returncode == 0:
            andrade |= set(r.stdout.split())
    nu = None
    for p in sorted(mapp.glob('*.md')):
        if p.name.startswith(('_', '.')):
            continue
        rel = str(p.relative_to(ROT))
        A = F if rel in andrade else V
        d, body = frontmatter(p.read_text(encoding='utf-8'), rel)
        if d.get('bolag') != p.stem:
            F(f'{rel}: bolag ska vara samma som filnamnet ({p.stem})')
        if d.get('datum') is None or not ar_datum(d['datum']):
            F(f'{rel}: datum ska vara ÅÅÅÅ-MM-DD')
        if not d.get('signatur'):
            F(f'{rel}: signatur saknas (bolagets signatur ur kön dist/bolag/gillar.json)')
        if body.strip():
            V(f'{rel}: texten under huvudet visas inte på sajten – allt står i YAML-huvudet')
        if nu is None:
            nu = markeringar_nu()
            _an = anteckningar_nu()
            _nu = nu

            class _Nu(dict):
                # en markering i en anteckning finns när anteckningen finns (färgen prövas inte – se anteckningar_nu)
                def get(self, i, default=None):
                    m = _nu.get(i)
                    if m is None:
                        t = AN_MARKERING.fullmatch(str(i))
                        if t and t.group(1) in _an:
                            return {'farg': None, 'kommentar': ''}
                    return m if m is not None else default

                def __contains__(self, i):
                    return self.get(i) is not None
            nu = _Nu()
        sedda: dict[str, str] = {}

        def ids_ok(ids, var: str, farg: str | None = None):
            if not isinstance(ids, list) or not ids:
                F(f'{rel}: {var} saknar markeringar (listan med markeringarnas id)')
                return []
            for i in ids:
                m = nu.get(str(i))
                if not m:
                    A(f'{rel}: {var} pekar på markeringen {i}, som inte finns (eller är borttagen)')
                elif farg and m['farg'] and m['farg'] != farg:
                    A(f'{rel}: {var} – markeringen {i} är {FARGORD.get(m["farg"], m["farg"])}, inte {FARGORD[farg]}')
            return [str(i) for i in ids]

        def en_gang(ids: list[str], var: str):
            for i in ids:
                if i in sedda:
                    A(f'{rel}: markeringen {i} står två gånger ({sedda[i]} och {var}) – varje markering på en rad')
                sedda[i] = var

        teman = d.get('teman') or {}
        if not isinstance(teman, dict):
            F(f'{rel}: teman ska vara en lista per tema (bransch, affarsmodell, ledning, balans, vardering, ovrigt)')
            teman = {}
        for t, delen in teman.items():
            if t not in GILLAR_TEMAN:
                F(f'{rel}: okänt tema {t} – temana är {", ".join(GILLAR_TEMAN)}')
                continue
            if not isinstance(delen, dict):
                F(f'{rel}: teman.{t} ska ha gillar och/eller gillar_inte')
                continue
            for k in delen:
                if k not in ('gillar', 'gillar_inte'):
                    F(f'{rel}: teman.{t}.{k} – bara gillar och gillar_inte')
            for sida, farg in (('gillar', 'gron'), ('gillar_inte', 'rod')):
                for n, rad in enumerate(delen.get(sida) or [], 1):
                    var = f'teman.{t}.{sida}[{n}]'
                    if not isinstance(rad, dict) or not str(rad.get('text') or '').strip():
                        F(f'{rel}: {var} saknar text')
                        continue
                    kraft = rad.get('kraft')
                    if kraft is not None:
                        if kraft not in GILLAR_KRAFTER:
                            F(f'{rel}: {var}: okänd kraft {kraft} – {", ".join(sorted(GILLAR_KRAFTER))}')
                        elif t != 'bransch':
                            V(f'{rel}: {var}: kraft visas bara under bransch')
                    en_gang(ids_ok(rad.get('markeringar'), var, farg), var)
        for falt in ('uppsida', 'risk'):
            v = d.get(falt)
            if v is None:
                continue
            if not isinstance(v, dict) or not str(v.get('text') or '').strip():
                F(f'{rel}: {falt} ska ha text och markeringar')
                continue
            ids_ok(v.get('markeringar'), falt)
        k = d.get('kontentan')
        if k is not None:
            if not isinstance(k, dict) or not str(k.get('text') or '').strip() or not k.get('markering'):
                F(f'{rel}: kontentan ska ha text (min kommentar ordagrant) och markering')
            else:
                m = nu.get(str(k['markering']))
                if not m:
                    A(f'{rel}: kontentan pekar på markeringen {k["markering"]}, som inte finns')
                elif str(k['text']).strip() not in m['kommentar']:
                    A(f'{rel}: kontentan står inte ordagrant i min kommentar till markeringen {k["markering"]} – mina ord ändras aldrig')
        for n, u in enumerate(d.get('utanfor') or [], 1):
            var = f'utanfor[{n}]'
            if not isinstance(u, dict) or not u.get('markering') or not str(u.get('skal') or '').strip():
                F(f'{rel}: {var} ska ha markering och skal')
                continue
            if str(u['markering']) not in nu:
                A(f'{rel}: {var} pekar på markeringen {u["markering"]}, som inte finns')
            en_gang([str(u['markering'])], var)
        if not sedda:
            F(f'{rel}: blocket har inga rader')


RAPPORTSASONG = 'bevakning/rapportsasong/'  # agenten rapportsasongen: en syntes per kvartal
RS_NAMN = re.compile(r'(\d{4})-Q([1-4])(?:-(\d+))?')
RS_DOM = ('bekraftar', 'utmanar', 'neutral', 'kommande')


def rapportsasongfiler(fran_head=False) -> list[str]:
    if fran_head:
        r = subprocess.run(['git', 'ls-tree', '-r', '--name-only', BAS, RAPPORTSASONG], cwd=ROT, capture_output=True, text=True)
        filer = r.stdout.split('\n') if r.returncode == 0 else []
    else:
        mapp = ROT / RAPPORTSASONG
        filer = [str(q.relative_to(ROT)) for q in sorted(mapp.rglob('*')) if q.is_file()] if mapp.exists() else []
    return [f for f in filer if f.endswith('.md') and not Path(f).name.startswith(('.', '_'))]


DCF_GRANSKNING = 'dcf/granskning/'  # Claudes granskningar av DCF:erna (knappen Granska med Claude, Workern)
DG_NAMN = re.compile(r'\d{4}-\d{2}-\d{2}-\d{4}(?:-\d+)?')
DG_PUNKTER = {'data', 'tillvaxt', 'ebitda', 'marginal', 'ppa', 'capex', 'leasing', 'forvarv', 'rorelsekapital', 'skatt', 'avskrivningar', 'roic',
              'aterinvestering', 'avkastningskrav', 'g', 'terminal', 'terminal_roic'}
DG_BEDOMNING = {'rimligt', 'overvag', 'andra'}


def granskningsfiler(fran_head=False) -> list[str]:
    if fran_head:
        r = subprocess.run(['git', 'ls-tree', '-r', '--name-only', BAS, DCF_GRANSKNING], cwd=ROT, capture_output=True, text=True)
        filer = r.stdout.split('\n') if r.returncode == 0 else []
    else:
        mapp = ROT / DCF_GRANSKNING
        filer = [str(q.relative_to(ROT)) for q in sorted(mapp.rglob('*')) if q.is_file()] if mapp.exists() else []
    return [f for f in filer if f and not Path(f).name.startswith(('.', '_'))]


def kontrollera_dcf_granskning():
    """Claudes granskningar i dcf/granskning/<bolag>/ÅÅÅÅ-MM-DD-HHMM.yaml (Workern, prompter/dcf-granskning.md): fälten
    sajten bygger på – fel stoppar bygget, så att en trasig fil inte tar ned sajten."""
    for rel in granskningsfiler():
        p = ROT / rel
        delar = Path(rel).parts
        if len(delar) != 4 or p.suffix != '.yaml' or not DG_NAMN.fullmatch(p.stem) or not re.fullmatch(r'[a-z0-9][a-z0-9-]{0,59}', delar[2]):
            F(f'{rel}: en granskning heter {DCF_GRANSKNING}<bolag>/ÅÅÅÅ-MM-DD-HHMM.yaml')
            continue
        try:
            d = yaml.safe_load(p.read_text(encoding='utf-8')) or {}
        except yaml.YAMLError as e:
            F(f'{rel}: YAML-fel: {e}')
            continue
        if not isinstance(d, dict):
            F(f'{rel}: granskningen ska vara fält med värden')
            continue
        if d.get('bolag') != delar[2]:
            F(f'{rel}: bolag ({d.get("bolag")}) ska vara {delar[2]}, som mappen')
        for k in ('skriven', 'modell'):
            if not isinstance(d.get(k), str) or not d[k]:
                F(f'{rel}: fältet {k} saknas')
        punkter = d.get('punkter')
        if not isinstance(punkter, list) or not punkter:
            F(f'{rel}: punkter saknas')
            continue
        for i, pk in enumerate(punkter):
            if not isinstance(pk, dict) or pk.get('id') not in DG_PUNKTER:
                F(f'{rel}: punkt {i + 1} har ett okänt id ({pk.get("id") if isinstance(pk, dict) else pk})')
            elif pk.get('bedomning') not in DG_BEDOMNING:
                F(f'{rel}: punkten {pk["id"]} har bedömningen {pk.get("bedomning")} – den ska vara {", ".join(sorted(DG_BEDOMNING))}')
            elif not isinstance(pk.get('kommentar'), str):
                F(f'{rel}: punkten {pk["id"]} saknar kommentar')


DCF_MODELLER = 'dcf/modeller/'  # posterna för mina uppladdade Excelmodeller (Workern, POST /api/modell) – filerna ligger i grenen filer
DM_NAMN = re.compile(r'\d{4}-\d{2}-\d{2}-\d{4}')


def modellfiler(fran_head=False) -> list[str]:
    if fran_head:
        r = subprocess.run(['git', 'ls-tree', '-r', '--name-only', BAS, DCF_MODELLER], cwd=ROT, capture_output=True, text=True)
        filer = r.stdout.split('\n') if r.returncode == 0 else []
    else:
        mapp = ROT / DCF_MODELLER
        filer = [str(q.relative_to(ROT)) for q in sorted(mapp.rglob('*')) if q.is_file()] if mapp.exists() else []
    return [f for f in filer if f and not Path(f).name.startswith(('.', '_'))]


def kontrollera_dcf_modeller():
    """Posterna för mina uppladdade Excelmodeller i dcf/modeller/<bolag>/ÅÅÅÅ-MM-DD-HHMM.yaml (Workern, POST /api/modell;
    dcf/modeller/_om-modeller.md): fälten sajten och djupdykningens kö bygger på – fel stoppar bygget, så att en trasig
    post inte tar ned sajten. Excelfilen själv ligger i grenen filer och prövas inte här."""
    for rel in modellfiler():
        p = ROT / rel
        delar = Path(rel).parts
        if len(delar) != 4 or p.suffix != '.yaml' or not DM_NAMN.fullmatch(p.stem) or not re.fullmatch(r'[a-z0-9][a-z0-9-]{0,59}', delar[2]):
            F(f'{rel}: en modellpost heter {DCF_MODELLER}<bolag>/ÅÅÅÅ-MM-DD-HHMM.yaml')
            continue
        try:
            d = yaml.safe_load(p.read_text(encoding='utf-8')) or {}
        except yaml.YAMLError as e:
            F(f'{rel}: YAML-fel: {e}')
            continue
        if not isinstance(d, dict):
            F(f'{rel}: posten ska vara fält med värden')
            continue
        if d.get('bolag') != delar[2]:
            F(f'{rel}: bolag ({d.get("bolag")}) ska vara {delar[2]}, som mappen')
        for k in ('namn', 'uppladdad', 'fil', 'gren', 'filnamn'):
            if not isinstance(d.get(k), str) or not d[k]:
                F(f'{rel}: fältet {k} saknas')
        if isinstance(d.get('fil'), str) and not re.fullmatch(rf'modeller/{re.escape(delar[2])}/{re.escape(p.stem)}\.xls[mx]', d['fil']):
            F(f'{rel}: fil ({d["fil"]}) ska vara modeller/{delar[2]}/{p.stem}.xlsm eller .xlsx – Excelfilens plats i grenen filer')
        if not isinstance(d.get('storlek'), int) or isinstance(d.get('storlek'), bool) or d['storlek'] <= 0:
            F(f'{rel}: storlek ska vara filens storlek i byte')


def kontrollera_rapportsasong(innehav_ids):
    """Rapportsäsongens synteser i bevakning/rapportsasong/ÅÅÅÅ-Qn.md (agenten rapportsasongen): fälten sajten bygger
    på – fel stoppar bygget, så att en trasig fil från körningen inte tar ned sajten."""
    for rel in rapportsasongfiler():
        p = ROT / rel
        d, body = frontmatter(p.read_text(encoding='utf-8'), rel)
        m = RS_NAMN.fullmatch(p.stem)
        if not m or p.parent != ROT / RAPPORTSASONG.rstrip('/'):
            F(f'{rel}: filen ska heta {RAPPORTSASONG}ÅÅÅÅ-Qn.md (en ny körning samma kvartal: ÅÅÅÅ-Qn-2.md)')
        for k in ('period', 'datum', 'rubrik'):
            if d.get(k) in (None, ''):
                F(f'{rel}: fältet {k} saknas')
        if m and d.get('period') and str(d['period']).strip() != f'Q{m.group(2)} {m.group(1)}':
            F(f'{rel}: period ({d["period"]}) ska vara Q{m.group(2)} {m.group(1)}, som i filnamnet')
        if d.get('datum') is not None and not ar_datum(d['datum']):
            F(f'{rel}: datum ska vara ÅÅÅÅ-MM-DD')
        for k in ('rubrik', 'ingress'):
            if d.get(k) is not None and not isinstance(d[k], str):
                F(f'{rel}: {k} ska vara text (inom enkla citattecken)')
        inn = d.get('innehav')
        if inn is not None:
            if not isinstance(inn, dict) or any(k not in RS_DOM for k in inn):
                F(f'{rel}: innehav ska ha listorna {", ".join(RS_DOM)}')
            else:
                sedda: dict[str, str] = {}
                for k, v in inn.items():
                    if v is None:
                        continue
                    if not isinstance(v, list) or not all(isinstance(x, str) for x in v):
                        F(f'{rel}: innehav.{k} ska vara en lista med bolagens id')
                        continue
                    for b in v:
                        if b in sedda:
                            F(f'{rel}: {b} står både under innehav.{sedda[b]} och innehav.{k}')
                        sedda[b] = k
                        if b not in innehav_ids:
                            V(f'{rel}: {b} under innehav.{k} finns inte i portföljfilerna')
        u = d.get('universum')
        if u is not None and (not isinstance(u, dict) or any(isinstance(x, bool) or not isinstance(x, int) or x < 0 for x in u.values())):
            F(f'{rel}: universum ska ha antalet bolag (heltal) per nivå')
        forra = d.get('forra')
        if forra is not None and not (isinstance(forra, str) and RS_NAMN.fullmatch(forra)):
            F(f'{rel}: forra ska vara förra syntesens filnamn utan .md (ÅÅÅÅ-Qn) eller null')
        if re.search(r'<(script|style|iframe)|<div[^>]*style=|<[a-z][^>]*\son[a-z]+\s*=', body, re.I):
            F(f'{rel}: texten får inte ha skript, stilar, händelseattribut eller <div> med stilar')
        if not body.strip():
            F(f'{rel}: texten saknas')

# ---------------------------------------------------------------- Sparringen

SPARRING = 'sparring/'  # agenten sparringpartnern: en fil per körning med Claudes svar på mina markeringar och tankar
SP_NAMN = re.compile(r'(\d{4})-\d{2}-\d{2}(?:-\d+)?')
SP_SLAG = {'fraga', 'tes', 'asikt', 'syntes'}
SP_STATUS = {'besvarad', 'haller', 'haller-inte', 'oavgjort', 'utmanad', 'oppen'}
SP_AVSER_TYP = {'markering', 'tanke', 'sida', 'anteckning'}


def sparringfiler(fran_head=False) -> list[str]:
    if fran_head:
        r = subprocess.run(['git', 'ls-tree', '-r', '--name-only', BAS, SPARRING], cwd=ROT, capture_output=True, text=True)
        filer = r.stdout.split('\n') if r.returncode == 0 else []
    else:
        mapp = ROT / SPARRING
        filer = [str(q.relative_to(ROT)) for q in sorted(mapp.rglob('*')) if q.is_file()] if mapp.exists() else []
    return [f for f in filer if f.endswith('.md') and not Path(f).name.startswith(('.', '_'))]


SPARRING_BILDER = 'public/bilder/sparring/'  # graferna: en mapp per svar, länkade som ![…](/bilder/sparring/<svarets id>/<namn>.png)


def kontrollera_sparringbilder(rel: str, body: str):
    """Graferna i ett sparringsvar (agentens avsnitt Grafer): länkade som ![…](/bilder/sparring/<svarets id>/<namn>.png)
    i svarets egen del, filen finns, inga <img>, inga inbäddade bilder, högst två per svar och under 2 MB."""
    if re.search(r'<img\b', body, re.I):
        F(f'{rel}: bilder länkas med ![…](/bilder/sparring/<svarets id>/…), inte med <img>')
    if 'data:image' in body:
        F(f'{rel}: bilder inbäddade som data-URI – spara dem i public/bilder/sparring/ i stället')
    # Delarna: från "## … {#id}" till nästa "## ".
    delar = re.split(r'^(?=##\s)', body, flags=re.M)
    for del_ in delar:
        m = re.match(r'##\s+.*\{#([a-z0-9][a-z0-9-]*)\}\s*$', del_.split('\n', 1)[0])
        bilder = FS_BILD.findall(del_)
        if not bilder:
            continue
        sid = m.group(1) if m else None
        if len(bilder) > 2:
            V(f'{rel}: svaret {sid or "(utan id)"} har {len(bilder)} bilder – högst två grafer per svar')
        for src in bilder:
            if not src.startswith('/bilder/sparring/'):
                F(f'{rel}: bilden {src} ska vara en fil i public/bilder/sparring/<svarets id>/ – inga externa bilder')
                continue
            if sid and not src.startswith(f'/bilder/sparring/{sid}/'):
                F(f'{rel}: svaret {sid} länkar {src} – svarets grafer ligger i /bilder/sparring/{sid}/')
            fil = ROT / 'public' / src.lstrip('/')
            if not fil.is_file():
                F(f'{rel}: bilden {src} finns inte (public{src})')
            elif fil.stat().st_size > 2_000_000:
                F(f'{rel}: bilden {src} är {fil.stat().st_size // 1024} kB – håll graferna under 2 MB')


def kontrollera_sparring():
    """Sparringen i sparring/ÅÅÅÅ/ÅÅÅÅ-MM-DD.md (agenten sparringpartnern): fälten sajten bygger på, och att varje svar
    pekar på en markering, en tanke eller en anteckning som finns i dagboken. Fel stoppar bygget."""
    markerings_ids: set[str] = set()
    dagboks_ids: set[str] = set()
    antecknings_ids: set[str] = set()  # anteckningarnas id (an-…) – ett svar på en anteckning pekar på den
    for rel in dagboksfiler():
        p = ROT / rel
        dagboks_ids.add(p.stem)
        try:
            d, _ = frontmatter(p.read_text(encoding='utf-8'), rel)
        except Exception:
            continue
        if d.get('typ') == 'markering':
            for m in d.get('markeringar') or []:
                if isinstance(m, dict) and m.get('id'):
                    markerings_ids.add(str(m['id']))
        if d.get('typ') == 'anteckning' and d.get('anteckning'):
            antecknings_ids.add(str(d['anteckning']))
    # Mina markeringar i rapporternas PDF:er (rapportlasning/) besvaras som markeringarna på sajten.
    markerings_ids |= pdf_markerings_ids()
    oversikt, _ = frontmatter(las_text('tesbank/oversikt.md') or '', 'tesbank/oversikt.md')
    forslag_ids = {f.get('id') for f in oversikt.get('forslag') or []}
    alla_ids: set[str] = set()
    for rel in sparringfiler():
        p = ROT / rel
        d, body = frontmatter(p.read_text(encoding='utf-8'), rel)
        m = SP_NAMN.fullmatch(p.stem)
        if not m or p.parent != ROT / SPARRING.rstrip('/') / m.group(1):
            F(f'{rel}: filen ska heta {SPARRING}ÅÅÅÅ/ÅÅÅÅ-MM-DD.md (en andra körning samma dag: ÅÅÅÅ-MM-DD-2.md)')
        if d.get('datum') is None or not ar_datum(d['datum']):
            F(f'{rel}: datum ska vara ÅÅÅÅ-MM-DD')
        elif str(d['datum'])[:10] != p.stem[:10]:
            F(f'{rel}: datum ({str(d["datum"])[:10]}) ska vara dagen i filnamnet')
        svar = d.get('svar')
        if not isinstance(svar, list):
            F(f'{rel}: svar ska vara en lista')
            continue
        if d.get('antal') is not None and d.get('antal') != len(svar):
            F(f'{rel}: antal ({d.get("antal")}) stämmer inte med antalet svar ({len(svar)})')
        rubrik_ids = set(re.findall(r'^##\s+.*\{#([a-z0-9][a-z0-9-]*)\}\s*$', body, re.M))
        kontrollera_sparringbilder(rel, body)
        for s in svar:
            if not isinstance(s, dict):
                F(f'{rel}: varje svar ska vara en post med id, avser, avser_typ, slag, status och rubrik')
                continue
            sid = str(s.get('id') or '')
            if not re.fullmatch(r'[a-z0-9][a-z0-9-]*', sid):
                F(f'{rel}: svarets id {sid!r} ska vara gemener, siffror och bindestreck')
            if sid in alla_ids:
                F(f'{rel}: svarets id {sid} finns redan i en annan fil')
            alla_ids.add(sid)
            if sid not in rubrik_ids:
                F(f'{rel}: svaret {sid} saknar sin del i texten ("## <rubrik> {{#{sid}}}")')
            for k in ('avser', 'rubrik'):
                if not s.get(k):
                    F(f'{rel}: svaret {sid} saknar {k}')
            if s.get('avser_typ') not in SP_AVSER_TYP:
                F(f'{rel}: svaret {sid} har okänd avser_typ {s.get("avser_typ")!r} (markering, tanke, anteckning eller sida)')
            elif s.get('avser_typ') == 'sida':
                if not str(s.get('avser') or '').startswith('/') or s.get('slag') != 'syntes':
                    F(f'{rel}: svaret {sid} är en syntes (avser_typ sida): avser ska vara sidans adress (/…/) och slag syntes')
            elif s.get('avser_typ') == 'anteckning':
                if s.get('avser') not in antecknings_ids:
                    F(f'{rel}: svaret {sid} pekar på anteckningen {s.get("avser")!r}, som inte finns i dagboken')
                if s.get('andring') and s['andring'] not in dagboks_ids:
                    V(f'{rel}: svaret {sid}: andring ska vara versionens inlägg i dagboken – {s["andring"]!r} finns inte')
            elif s.get('avser_typ') == 'markering':
                if s.get('avser') not in markerings_ids:
                    F(f'{rel}: svaret {sid} pekar på markeringen {s.get("avser")!r}, som inte finns i dagboken')
                for k in ('sida', 'andring'):
                    if not s.get(k):
                        V(f'{rel}: svaret {sid} saknar {k} – sajten kan då inte visa svaret under markeringen')
            elif s.get('avser') not in dagboks_ids:
                F(f'{rel}: svaret {sid} pekar på dagboksinlägget {s.get("avser")!r}, som inte finns')
            # Ett samlat svar (agentens version 1.6): fler markeringar eller tankar med samma fråga, i ocksa.
            ocksa = s.get('ocksa')
            if ocksa is not None and not isinstance(ocksa, list):
                F(f'{rel}: svaret {sid}: ocksa ska vara en lista med avser, avser_typ, andring och sida')
            for o in ocksa if isinstance(ocksa, list) else []:
                if not isinstance(o, dict) or not o.get('avser'):
                    F(f'{rel}: svaret {sid}: varje post i ocksa ska ha avser')
                    continue
                if o.get('avser_typ', 'markering') not in SP_AVSER_TYP:
                    F(f'{rel}: svaret {sid}: ocksa har okänd avser_typ {o.get("avser_typ")!r}')
                elif o.get('avser_typ') == 'anteckning':
                    if o['avser'] not in antecknings_ids:
                        F(f'{rel}: svaret {sid}: ocksa pekar på anteckningen {o["avser"]!r}, som inte finns i dagboken')
                elif o.get('avser_typ', 'markering') == 'markering':
                    if o['avser'] not in markerings_ids:
                        F(f'{rel}: svaret {sid}: ocksa pekar på markeringen {o["avser"]!r}, som inte finns i dagboken')
                    for k in ('sida', 'andring'):
                        if not o.get(k):
                            V(f'{rel}: svaret {sid}: ocksa {o["avser"]} saknar {k}')
                elif o['avser'] not in dagboks_ids:
                    F(f'{rel}: svaret {sid}: ocksa pekar på dagboksinlägget {o["avser"]!r}, som inte finns')
            if s.get('slag') not in SP_SLAG:
                F(f'{rel}: svaret {sid} har okänt slag {s.get("slag")!r} ({", ".join(sorted(SP_SLAG))})')
            if s.get('status') not in SP_STATUS:
                F(f'{rel}: svaret {sid} har okänd status {s.get("status")!r} ({", ".join(sorted(SP_STATUS))})')
            if s.get('forslag') and s['forslag'] not in forslag_ids:
                F(f'{rel}: svaret {sid} pekar på förslaget {s["forslag"]}, som inte finns i tesbank/oversikt.md')
            b = s.get('bolag')
            if b is not None and (not isinstance(b, list) or not all(isinstance(x, str) for x in b)):
                F(f'{rel}: svaret {sid}: bolag ska vara en lista med bolagens id')
        for sid in rubrik_ids - {str(s.get('id')) for s in svar if isinstance(s, dict)}:
            F(f'{rel}: texten har delen {{#{sid}}} utan rad i svar')
        if re.search(r'<(script|style|iframe)|<div[^>]*style=|<[a-z][^>]*\son[a-z]+\s*=', body, re.I):
            F(f'{rel}: texten får inte ha skript, stilar, händelseattribut eller <div> med stilar')
        if not body.strip() and svar:
            F(f'{rel}: texten saknas')


# ---------------------------------------------------------------- Skydd mot föregående version

def skydd(tillat: set[str]):
    r = subprocess.run(['git', 'rev-parse', '--verify', BAS], cwd=ROT, capture_output=True)
    if r.returncode != 0:
        V('ingen tidigare commit att jämföra med – skyddskontrollen hoppas över')
        return
    r = subprocess.run(['git', 'ls-tree', '--name-only', BAS, 'portfolj/'], cwd=ROT, capture_output=True, text=True)
    grundfiler = [f for f in r.stdout.split() if f.endswith(('.yaml', '.yml'))] if r.returncode == 0 else []
    for rel in grundfiler + ['tesbank/oversikt.md', 'beslutslogg/beslut.yaml']:
        if las_text(rel, True) is not None and las_text(rel) is None and rel not in tillat:
            F(f'{rel} har tagits bort – den ska finnas kvar (tillåt med --tillat {rel} om jag bett om det)')
    fore = teser(fran_head=True)
    nu = teser()
    nu_punkter = {p['id']: (rel, p) for rel, (d, _) in nu.items() for p in d.get('punkter') or []}
    for rel, (d, body) in fore.items():
        if rel not in nu:
            F(f'{rel} har tagits bort – teser stängs, de raderas aldrig')
            continue
        for p in d.get('punkter') or []:
            pid = p['id']
            if pid in tillat:
                continue
            if pid not in nu_punkter:
                F(f'{pid} har försvunnit – punkter stängs, de raderas aldrig')
                continue
            ny = nu_punkter[pid][1]
            if (p.get('citat') or '') != (ny.get('citat') or ''):
                F(f'{pid}: mitt citat har ändrats – det står alltid ordagrant (tillåt med --tillat {pid} om jag bett om det)')
            if (p.get('nivaer') or '') != (ny.get('nivaer') or '') and p.get('nivaer'):
                F(f'{pid}: nivåerna ur analysen har ändrats (tillåt med --tillat {pid} om jag bett om det)')
            if p.get('atgard') and (p.get('atgard') or '') != (ny.get('atgard') or ''):
                F(f'{pid}: åtgärden jag bestämt i förväg har ändrats – den står ordagrant (tillåt med --tillat {pid} om jag bett om det)')
        nu_hist = set(historik(nu[rel][1]))
        slug = Path(rel).stem
        for rad in historik(body):
            if rad not in nu_hist and slug not in tillat:
                F(f'{rel}: en historikrad har ändrats eller tagits bort: {rad[:70]}… (tillåt med --tillat {slug} om jag bett om det)')
        if d.get('ingress') and d.get('ingress') != nu[rel][0].get('ingress') and rel not in tillat:
            V(f'{rel}: tesens ingress har bytts – se till att den gamla står i Historik')
    t = las_text('tesbank/oversikt.md', True)
    if t:
        o, _ = frontmatter(t, 'tesbank/oversikt.md')
        o_nu, _ = frontmatter(las_text('tesbank/oversikt.md') or '', 'tesbank/oversikt.md')
        ids_nu = {f.get('id') for f in o_nu.get('forslag') or []}
        for f in o.get('forslag') or []:
            if f.get('id') not in ids_nu and f.get('id') not in tillat:
                F(f'förslag {f.get("id")} har tagits bort – godkända och avvisade förslag får status, de raderas inte')
    n_fore = yaml_fil(NIVAER, fran_head=True) or {}
    n_nu = {n.get('id'): n for n in (yaml_fil(NIVAER) or {}).get('nivaer') or []}
    for n in n_fore.get('nivaer') or []:
        nid = n.get('id')
        if nid in tillat:
            continue
        if nid not in n_nu:
            F(f'kursnivån {nid} har tagits bort – en nivå som inte gäller får stangd, den raderas inte')
        elif n.get('niva') != n_nu[nid].get('niva'):
            F(f'kursnivån {nid}: nivån har ändrats – stäng den gamla och lägg till en ny (tillåt med --tillat {nid} om jag bett om det)')
    # Dagboken: det som sparats låses. Ändringar blir tillägg; inget inlägg tas bort.
    for rel in dagboksfiler(fran_head=True):
        id_ = Path(rel).stem
        if id_ in tillat:
            continue
        nu_text = las_text(rel)
        if nu_text is None:
            F(f'{rel} har tagits bort – dagboksinlägg raderas aldrig')
        elif nu_text != las_text(rel, True):
            F(f'{rel} har ändrats – ett sparat inlägg ändras aldrig, skriv ett tillägg (tillåt med --tillat {id_} om jag bett om det)')
    # Dagbokens bilder (public/bilder/dagbok/): inläggen länkar dem, så en sparad bild ändras eller tas aldrig bort.
    r = subprocess.run(['git', 'diff', '--name-status', '--no-renames', BAS, '--', 'public/bilder/dagbok/'], cwd=ROT, capture_output=True, text=True)
    for rad in r.stdout.splitlines() if r.returncode == 0 else []:
        status, _, rel = rad.partition('\t')
        if status[:1] in ('D', 'M') and Path(rel).stem not in tillat:
            F(f'{rel} har {"tagits bort" if status[:1] == "D" else "ändrats"} – dagbokens bilder ändras aldrig (tillåt med --tillat {Path(rel).stem} om jag bett om det)')
    # Analyserna som bifogats på skrivsidan: originalet ändras eller tas aldrig bort, och sidan som dagboken länkar
    # till (analyser/<bolag>/<id>.md med uppladdad i huvudet) finns kvar – den får läsas in, ändras och flyttas
    # till ett annat bolags mapp, men inte byta namn.
    r = subprocess.run(['git', 'diff', '--name-status', '--no-renames', BAS, '--', UPPLADDADE], cwd=ROT, capture_output=True, text=True)
    for rad in r.stdout.splitlines() if r.returncode == 0 else []:
        status, _, rel = rad.partition('\t')
        if status[:1] in ('D', 'M') and Path(rel).stem not in tillat:
            F(f'{rel} har {"tagits bort" if status[:1] == "D" else "ändrats"} – originalet till en bifogad analys ändras aldrig (tillåt med --tillat {Path(rel).stem} om jag bett om det)')
    nu_analyser = {Path(f).stem for f in analysfiler()}
    for rel in analysfiler(fran_head=True):
        id_ = Path(rel).stem
        if id_ in nu_analyser or id_ in tillat:
            continue
        d_fore, _ = frontmatter(las_text(rel, True) or '', rel)
        if d_fore.get('uppladdad'):
            F(f'{rel} har tagits bort eller bytt namn – dagboken länkar till /analyser/{id_}/ (tillåt med --tillat {id_} om jag bett om det)')
    # Rapportsäsongens synteser: en sparad syntes ändras eller tas aldrig bort – en ny körning samma kvartal blir en ny fil.
    for rel in rapportsasongfiler(fran_head=True):
        id_ = Path(rel).stem
        if id_ in tillat:
            continue
        nu_text = las_text(rel)
        if nu_text is None:
            F(f'{rel} har tagits bort – en sparad syntes raderas aldrig')
        elif nu_text != las_text(rel, True):
            F(f'{rel} har ändrats – en sparad syntes ändras aldrig, en ny körning blir en ny fil (tillåt med --tillat {id_} om jag bett om det)')
    # Texterna: Claudes utkast ändras eller tas aldrig bort när det sparats – en ny version blir en ny fil, och mina ord
    # (den slutliga versionen) står i dagboken.
    for rel in textfiler(fran_head=True):
        id_ = Path(rel).stem
        if id_ in tillat:
            continue
        nu_text = las_text(rel)
        if nu_text is None:
            F(f'{rel} har tagits bort – texterna raderas aldrig (tillåt med --tillat {id_} om jag bett om det)')
        elif nu_text != las_text(rel, True):
            F(f'{rel} har ändrats – ett sparat utkast ändras aldrig, en ny version blir en ny fil (tillåt med --tillat {id_} om jag bett om det)')
    # AI-analyserna: Claudes analys ändras eller tas aldrig bort när den sparats – en ny version blir en ny fil – och inte
    # heller dess grafer och original (public/bilder/ai-analyser/, public/ai-analyser/).
    for rel in aianalysfiler(fran_head=True):
        id_ = Path(rel).stem
        if id_ in tillat:
            continue
        nu_text = las_text(rel)
        if nu_text is None:
            F(f'{rel} har tagits bort – AI-analyserna raderas aldrig (tillåt med --tillat {id_} om jag bett om det)')
        elif nu_text != las_text(rel, True):
            F(f'{rel} har ändrats – en sparad AI-analys ändras aldrig, en ny version blir en ny fil (tillåt med --tillat {id_} om jag bett om det)')
    r = subprocess.run(['git', 'diff', '--name-status', '--no-renames', BAS, '--', *AI_PUBLIKT], cwd=ROT, capture_output=True, text=True)
    for rad in r.stdout.splitlines() if r.returncode == 0 else []:
        status, _, rel = rad.partition('\t')
        if status[:1] in ('D', 'M') and Path(rel).stem not in tillat:
            F(f'{rel} har {"tagits bort" if status[:1] == "D" else "ändrats"} – AI-analysernas grafer och original ändras aldrig (tillåt med --tillat {Path(rel).stem} om jag bett om det)')
    # Annat läsvärt: en sparad sammanfattning ändras eller tas aldrig bort – en ny version av dokumentet blir en ny fil.
    for rel in mappfiler(LASVART, fran_head=True):
        id_ = Path(rel).stem
        if id_ in tillat:
            continue
        nu_text = las_text(rel)
        if nu_text is None:
            F(f'{rel} har tagits bort – sammanfattningarna i Annat läsvärt raderas aldrig (tillåt med --tillat {id_} om jag bett om det)')
        elif nu_text != las_text(rel, True):
            F(f'{rel} har ändrats – en sparad sammanfattning ändras aldrig, en ny blir en ny fil (tillåt med --tillat {id_} om jag bett om det)')
    # Transkripten: ett sparat transkript ändras eller tas aldrig bort – markeringarna i texten ska hitta tillbaka.
    for rel in mappfiler(TRANSKRIPT, fran_head=True):
        id_ = Path(rel).stem
        if id_ in tillat:
            continue
        nu_text = las_text(rel)
        if nu_text is None:
            F(f'{rel} har tagits bort – rapportcallens transkript raderas aldrig (tillåt med --tillat {id_} om jag bett om det)')
        elif nu_text != las_text(rel, True):
            F(f'{rel} har ändrats – ett sparat transkript ändras aldrig (tillåt med --tillat {id_} om jag bett om det)')
    # Mötena: ett sparat möte (mina anteckningar ordagrant) ändras eller tas aldrig bort – ett nytt blir en ny fil.
    for rel in motesfiler(fran_head=True):
        id_ = Path(rel).stem
        if id_ in tillat:
            continue
        nu_text = las_text(rel)
        if nu_text is None:
            F(f'{rel} har tagits bort – inlästa möten raderas aldrig (tillåt med --tillat {id_} om jag bett om det)')
        elif nu_text != las_text(rel, True):
            F(f'{rel} har ändrats – ett inläst möte ändras aldrig, läs in det på nytt som en ny fil (tillåt med --tillat {id_} om jag bett om det)')
    # Analysdatabanken: Claudes utkast och Sparringpartnerns granskningar ändras eller tas aldrig bort – en ny omgång eller
    # granskning blir en ny fil, och mina versioner står i dagboken.
    for mapp, vad in ((ANALYSUTKAST, 'ett sparat analysutkast'), (ANALYSGRANSKNING, 'en sparad granskning av en analys')):
        for rel in mappfiler(mapp, fran_head=True):
            id_ = Path(rel).stem
            if id_ in tillat:
                continue
            nu_text = las_text(rel)
            if nu_text is None:
                F(f'{rel} har tagits bort – {vad} raderas aldrig (tillåt med --tillat {id_} om jag bett om det)')
            elif nu_text != las_text(rel, True):
                F(f'{rel} har ändrats – {vad} ändras aldrig, en ny blir en ny fil (tillåt med --tillat {id_} om jag bett om det)')
    # Analysutkastens bilder (public/bilder/analysdatabank/<utkastets id>/): utkasten länkar dem, så en sparad bild ändras
    # eller tas aldrig bort.
    r = subprocess.run(['git', 'diff', '--name-status', '--no-renames', BAS, '--', 'public/bilder/analysdatabank/'], cwd=ROT, capture_output=True, text=True)
    for rad in r.stdout.splitlines() if r.returncode == 0 else []:
        status, _, rel = rad.partition('\t')
        if status[:1] in ('D', 'M') and Path(rel).parent.name not in tillat:
            F(f'{rel} har {"tagits bort" if status[:1] == "D" else "ändrats"} – analysutkastens bilder ändras aldrig (tillåt med --tillat {Path(rel).parent.name} om jag bett om det)')
    # Mötesförberedelserna: Claudes frågeguide ändras eller tas aldrig bort – en ny förberedelse blir en ny fil.
    for rel in forberedelsefiler(fran_head=True):
        id_ = Path(rel).stem
        if id_ in tillat:
            continue
        nu_text = las_text(rel)
        if nu_text is None:
            F(f'{rel} har tagits bort – en sparad förberedelse raderas aldrig (tillåt med --tillat {id_} om jag bett om det)')
        elif nu_text != las_text(rel, True):
            F(f'{rel} har ändrats – en sparad förberedelse ändras aldrig, en ny blir en ny fil (tillåt med --tillat {id_} om jag bett om det)')
    # Rapportläsningen: Claudes läsning och huvudet är låsta när de sparats; en ny inläsning av PDF:en får bara ändra
    # listan markeringar (och när den lästes). En markering tas aldrig ur listan – borttagen i PDF:en blir borttagen: true –
    # och med samma ändring är mina ord och det markerade desamma (ordagrant).
    for rel in rapportlasningsfiler(fran_head=True):
        id_ = Path(rel).stem
        if id_ in tillat:
            continue
        nu_text = las_text(rel)
        if nu_text is None:
            F(f'{rel} har tagits bort – inlästa rapporter raderas aldrig (tillåt med --tillat {id_} om jag bett om det)')
            continue
        fore_text = las_text(rel, True)
        if nu_text == fore_text:
            continue
        try:
            nu, nu_body = frontmatter(nu_text, rel)
            fore, fore_body = frontmatter(fore_text or '', rel)
        except Exception:
            continue
        forsta_lasning = not fore_body.strip()  # läsningen skrivs första gången i en fil som bara hade markeringar
        if nu_body.strip() != fore_body.strip() and not forsta_lasning:
            F(f'{rel}: Claudes läsning har ändrats – den är låst när den sparats; en ny läsning blir en ny fil (tillåt med --tillat {id_} om jag bett om det)')
        for k in set(nu) | set(fore):
            if k in RL_RORLIGA or (forsta_lasning and k in ('lasning', 'ingress') and k not in fore):
                continue
            if k == 'drive':
                a = {x: y for x, y in (nu.get('drive') or {}).items() if x not in RL_DRIVE_RORLIGA}
                b = {x: y for x, y in (fore.get('drive') or {}).items() if x not in RL_DRIVE_RORLIGA}
                if a != b:
                    F(f'{rel}: drive har ändrats (bara andrad och storlek_mb får ändras vid en ny inläsning)')
            elif nu.get(k) != fore.get(k):
                F(f'{rel}: fältet {k} har ändrats – bara markeringarna läses in på nytt (tillåt med --tillat {id_} om jag bett om det)')
        nu_mk = {str(x.get('id')): x for x in nu.get('markeringar') or [] if isinstance(x, dict)}
        for x in fore.get('markeringar') or []:
            if not isinstance(x, dict):
                continue
            y = nu_mk.get(str(x.get('id')))
            if y is None:
                F(f'{rel}: markeringen {x.get("id")} har tagits ur listan – en markering som tagits bort i PDF:en ska stå kvar med borttagen: true')
            elif y.get('andring') == x.get('andring') and (y.get('kommentar') != x.get('kommentar') or y.get('citat') != x.get('citat')):
                F(f'{rel}: markeringen {x.get("id")} har ändrad text men samma andring – mina ord förs in ordagrant, och en ändring får ny andring')
    # Sparringen: ett sparat svar ändras eller tas aldrig bort – en ny körning blir en ny fil.
    for rel in sparringfiler(fran_head=True):
        id_ = Path(rel).stem
        if id_ in tillat:
            continue
        nu_text = las_text(rel)
        if nu_text is None:
            F(f'{rel} har tagits bort – sparade svar raderas aldrig')
        elif nu_text != las_text(rel, True):
            F(f'{rel} har ändrats – sparade svar ändras aldrig, en ny körning blir en ny fil (tillåt med --tillat {id_} om jag bett om det)')
    # Sparringens grafer (public/bilder/sparring/<svarets id>/): svaren länkar dem, så en sparad bild ändras eller tas aldrig bort.
    r = subprocess.run(['git', 'diff', '--name-status', '--no-renames', BAS, '--', SPARRING_BILDER], cwd=ROT, capture_output=True, text=True)
    for rad in r.stdout.splitlines() if r.returncode == 0 else []:
        status, _, rel = rad.partition('\t')
        if status[:1] in ('D', 'M') and Path(rel).parent.name not in tillat:
            F(f'{rel} har {"tagits bort" if status[:1] == "D" else "ändrats"} – sparringens grafer ändras aldrig (tillåt med --tillat {Path(rel).parent.name} om jag bett om det)')
    # Claudes granskningar av DCF:erna: en sparad granskning ändras eller tas aldrig bort – en ny blir en ny fil.
    for rel in granskningsfiler(fran_head=True):
        id_ = f'{Path(rel).parent.name}-{Path(rel).stem}'
        if id_ in tillat:
            continue
        nu_text = las_text(rel)
        if nu_text is None:
            F(f'{rel} har tagits bort – Claudes granskningar raderas aldrig (tillåt med --tillat {id_} om jag bett om det)')
        elif nu_text != las_text(rel, True):
            F(f'{rel} har ändrats – en sparad granskning ändras aldrig, en ny granskning blir en ny fil (tillåt med --tillat {id_} om jag bett om det)')
    # Posterna för mina uppladdade Excelmodeller: en sparad post ändras eller tas aldrig bort – en ny uppladdning blir en ny post.
    for rel in modellfiler(fran_head=True):
        id_ = f'{Path(rel).parent.name}-{Path(rel).stem}'
        if id_ in tillat:
            continue
        nu_text = las_text(rel)
        if nu_text is None:
            F(f'{rel} har tagits bort – posterna för mina Excelmodeller raderas aldrig (tillåt med --tillat {id_} om jag bett om det)')
        elif nu_text != las_text(rel, True):
            F(f'{rel} har ändrats – en sparad modellpost ändras aldrig, en ny uppladdning blir en ny post (tillåt med --tillat {id_} om jag bett om det)')
    # Agenternas signaler: en signal ändras eller tas aldrig bort; en rättelse blir en ny signal.
    for rel in signalfiler(fran_head=True):
        id_ = Path(rel).stem
        if id_ in tillat:
            continue
        nu_text = las_text(rel)
        if nu_text is None:
            F(f'{rel} har tagits bort – signaler raderas aldrig')
        elif nu_text != las_text(rel, True):
            F(f'{rel} har ändrats – en signal ändras aldrig, en rättelse blir en ny signal (tillåt med --tillat {id_} om jag bett om det)')
    # Beskeden från sidan Agenter: ett sparat besked ändras eller tas aldrig bort; ett nytt klick blir ett nytt besked.
    for rel in beskedfiler(fran_head=True):
        id_ = Path(rel).stem
        if id_ in tillat:
            continue
        nu_text = las_text(rel)
        if nu_text is None:
            F(f'{rel} har tagits bort – beskeden från sidan Agenter raderas aldrig')
        elif nu_text != las_text(rel, True):
            F(f'{rel} har ändrats – ett besked ändras aldrig, ett nytt klick blir ett nytt besked (tillåt med --tillat {id_} om jag bett om det)')
    b_fore = yaml_fil('beslutslogg/beslut.yaml', fran_head=True) or {}
    b_nu = {b.get('id'): b for b in (yaml_fil('beslutslogg/beslut.yaml') or {}).get('beslut', [])}
    for b in b_fore.get('beslut', []):
        bid = b.get('id')
        if bid in tillat:
            continue
        if bid not in b_nu:
            F(f'beslut {bid} har tagits bort – poster i Beslutsloggen raderas aldrig')
            continue
        for k in ('motivering', 'datum', 'bolag', 'atgard', 'flagga', 'datapunkt', 'portfolj'):
            if k == 'motivering' and str(b.get(k)).strip() in MOTIVERING_SAKNAS:
                continue  # motiveringen saknades och fylls nu i ur dagboken
            if b.get(k) is not None and str(b.get(k)) != str(b_nu[bid].get(k)):
                F(f'beslut {bid}: fältet {k} har ändrats – det skrivs bara en gång (tillåt med --tillat {bid} om jag bett om det)')


def tillatet_i_commit(ref: str = 'HEAD') -> set[str]:
    """ID:n som commit-meddelandet säger är tillåtna att ändra ("Tillåtet: A, B" eller "--tillat A")."""
    r = subprocess.run(['git', 'log', '-1', '--format=%B', ref], cwd=ROT, capture_output=True, text=True)
    text = r.stdout if r.returncode == 0 else ''
    ids = set(re.findall(r'--tillat[ =]([\w.-]+)', text))
    for rad in re.findall(r'^\s*Tillåtet:\s*(.+)$', text, re.M | re.I):
        ids |= {x for x in re.split(r'[,\s]+', rad.strip()) if x}
    return ids


def main():
    global BAS
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--tillat', action='append', default=[], help='punkt-ID, besluts-ID, förslag eller tesfil som får ändras')
    ap.add_argument('--ci', action='store_true', help='i bygget: jämför den pushade commiten med föregående commit')
    a = ap.parse_args()
    tillat = set(a.tillat)
    jamfor = True
    if a.ci:
        r = subprocess.run(['git', 'rev-parse', '--verify', '--quiet', 'HEAD~1'], cwd=ROT, capture_output=True)
        if r.returncode == 0:
            BAS = 'HEAD~1'
            tillat |= tillatet_i_commit('HEAD')
        else:
            jamfor = False
            V('bygget har ingen föregående commit att jämföra med – bara innehållet kontrolleras')
    kontrollera_karnan(a.ci)
    portfoljer, innehav_ids = kontrollera_innehav()
    alla_punkter = kontrollera_tesbank(innehav_ids)
    kontrollera_nivaer(innehav_ids, alla_punkter)
    kontrollera_kurser(innehav_ids)
    kontrollera_beslut(portfoljer)
    kontrollera_briefer(portfoljer, innehav_ids)
    analys_ids = kontrollera_analyser()
    kontrollera_forstudier()
    kontrollera_ai_analyser()
    kontrollera_rapportsasong(innehav_ids)
    kontrollera_sparring()
    kontrollera_moten()
    kontrollera_lasvart(innehav_ids)
    kontrollera_transkript()
    kontrollera_motesforberedelser()
    kontrollera_bevakningslista(innehav_ids)
    kontrollera_kluster(innehav_ids)
    kontrollera_rapportlasning()
    kontrollera_rapportdokument()
    kontrollera_bolagslage()
    kontrollera_gillar()
    kontrollera_dcf_granskning()
    kontrollera_dcf_modeller()
    kontrollera_texter(innehav_ids)
    kontrollera_analysdatabanken()
    signal_ids = kontrollera_bevakning(portfoljer, innehav_ids)
    transaktions_ids = kontrollera_transaktioner(portfoljer, innehav_ids)
    kontrollera_dagbok(portfoljer, alla_punkter, innehav_ids, signal_ids, transaktions_ids, analys_ids)
    if jamfor:
        skydd(tillat)
    for v in varningar:
        print(f'Varning: {v}')
    if fel:
        for f in fel:
            print(f'FEL: {f}')
        print(f'\n{len(fel)} fel. Rätta och kör igen.')
        sys.exit(1)
    print('Kontrollen gick igenom.')


if __name__ == '__main__':
    main()
