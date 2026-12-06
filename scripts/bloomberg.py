#!/usr/bin/env python3
"""Bloomberg-datan i screenfilen (Screen_Idegenerering.xlsx) – datakörningarna för mina bolag.

Sedan 25 november 2026 bär screenfilen, utöver screenerna, fem datablad för bolagen jag äger och följer (bladet
Mina bolag): nuläget med konsensus, revideringar och rapportdatum, tio års fundamenta, tio års värderingshistorik,
60 dagars kurshistorik och rapportutfallen. ägaren öppnar filen på en dator med Bloomberg, väntar tills hämtningen är
klar och sparar den i Drive; körningen Idélistan hämtar den varje morgon och läser in databladen härifrån.

  python3 scripts/bloomberg.py bygg <screenfil> <ut-screenfil> <ut-datafil> [befintlig datafil]
                                                             bygger datafilen Mina bolag (Mina_bolag_Bloomberg.xlsx) och
                                                             screenfilen som två filer (sedan 5 december 2026) – det ägaren
                                                             skrivit i gula celler behålls; kör bygget av sajten först,
                                                             analyslistan läses ur dist/forstudie/ko.json
  python3 scripts/bloomberg.py bygg <in.xlsx> <ut.xlsx>      som förut: allt i en fil
  python3 scripts/bloomberg.py dela <hel.xlsx> <ut-screenfil> <ut-datafil>   delar en fil med datablad i två
  python3 scripts/bloomberg.py import <fil.xlsx> [ändrad]    läser de sparade värdena och skriver bevakning/data/bloomberg/
                                                             och det som saknas i kurser/ (ändrad = filens ändringstid i
                                                             Drive, ISO); skriver ingenting över som Börsdata lämnat
  python3 scripts/bloomberg.py saknas <fil.xlsx>             bolagen på sajten som inte står i Mina bolag
  python3 scripts/bloomberg.py saknas-lista <fil.xlsx> [ut]   reservlistan som Excel (public/filer/screenfilen-saknade-bolag.xlsx) –
                                                             skrivs också av import, varje gång filen läses in
  python3 scripts/bloomberg.py lagg-till <in.xlsx> <ut.xlsx> skriver bolagen som saknas på tomma rader i Mina bolag – bara de
                                                             cellerna ändras, allt annat (också Bloombergs sparade värden) står kvar

Detaljerna: bevakning/data/bloomberg/_om-bloomberg.md.
"""
import datetime as dt
import json
import re
import sys
from pathlib import Path

import yaml

ROT = Path(__file__).resolve().parent.parent
UT = ROT / 'bevakning' / 'data' / 'bloomberg'

# ---------------------------------------------------------------- uppläggets fasta mått (bygg och import delar dem)
MB, BF = 'Mina bolag', 'Bloombergfält'
NU, FU, VA, KH, RU = 'D Nuläge', 'D Fundamenta', 'D Värdering', 'D Kurshistorik', 'D Rapportutfall'
RAD0 = 6                 # första bolagsraden i Mina bolag och databladen
N1, N2 = 160, 500        # plats för nivå 1 (innehav och analyslistan: allt) och nivå 2 (bevakning, index, valutor) – nivå 2 utökad från 300 den 5 december 2026, när bevakningslistan fick klustren
PERIODER = ['0FY'] + [f'-{n}FY' for n in range(1, 10)]
BLOCK0, BLOCKRAD = 4, 7  # första blockets kolumn och raden där BDH/BDS börjar skriva
VA_RADER, KH_RADER, RU_RADER, RU_BREDD = 60, 60, 34, 9
START_RAD = 67           # avsnittet Datakörningar i bladet Start

# (blad, nyckel, vad fältet ger, Bloomberg-fält, överstyrning, värde, provkört i Erics fil)
FALT = [
    ('nu', 'name', 'Bolagets namn', 'NAME', '', '', 'Ja'),
    ('nu', 'ccy', 'Kursens valuta', 'CRNCY', '', '', 'Nej'),
    ('nu', 'fccy', 'Rapportvaluta', 'EQY_FUND_CRNCY', '', '', 'Ja'),
    ('nu', 'px', 'Senaste kurs', 'PX_LAST', '', '', 'Ja'),
    ('nu', 'mcap', 'Börsvärde, miljoner i kursens valuta', 'CUR_MKT_CAP', '', '', 'Nej'),
    ('nu', 'ev', 'Rörelsevärde (EV), miljoner', 'CURR_ENTP_VAL', '', '', 'Nej'),
    ('nu', 'volm', 'Omsatt antal aktier per dag, snitt sex månader', 'VOLUME_AVG_6M', '', '', 'Ja'),
    ('nu', 'tr1m', 'Totalavkastning en månad, %', 'CURRENT_TRR_1MO', '', '', 'Ja'),
    ('nu', 'tr3m', 'Totalavkastning tre månader, %', 'CURRENT_TRR_3MO', '', '', 'Ja'),
    ('nu', 'trytd', 'Totalavkastning i år, %', 'CURRENT_TRR_YTD', '', '', 'Nej'),
    ('nu', 'tr1y', 'Totalavkastning ett år, %', 'CURRENT_TRR_1YR', '', '', 'Ja'),
    ('nu', 'si', 'Blankning, % av fritt handlade aktier', 'SI_PERCENT_EQUITY_FLOAT', '', '', 'Ja'),
    ('nu', 'sales_1fy', 'Konsensus: försäljning, innevarande räkenskapsår', 'BEST_SALES', 'BEST_FPERIOD_OVERRIDE', '1FY', 'Nej'),
    ('nu', 'sales_2fy', 'Konsensus: försäljning, nästa räkenskapsår', 'BEST_SALES', 'BEST_FPERIOD_OVERRIDE', '2FY', 'Nej'),
    ('nu', 'sales_3fy', 'Konsensus: försäljning, året därefter', 'BEST_SALES', 'BEST_FPERIOD_OVERRIDE', '3FY', 'Nej'),
    ('nu', 'ebitda_1fy', 'Konsensus: EBITDA, innevarande räkenskapsår', 'BEST_EBITDA', 'BEST_FPERIOD_OVERRIDE', '1FY', 'Nej'),
    ('nu', 'ebitda_2fy', 'Konsensus: EBITDA, nästa räkenskapsår', 'BEST_EBITDA', 'BEST_FPERIOD_OVERRIDE', '2FY', 'Nej'),
    ('nu', 'ebit_1fy', 'Konsensus: rörelseresultat, innevarande räkenskapsår', 'BEST_EBIT', 'BEST_FPERIOD_OVERRIDE', '1FY', 'Nej'),
    ('nu', 'ebit_2fy', 'Konsensus: rörelseresultat, nästa räkenskapsår', 'BEST_EBIT', 'BEST_FPERIOD_OVERRIDE', '2FY', 'Nej'),
    ('nu', 'ebit_3fy', 'Konsensus: rörelseresultat, året därefter', 'BEST_EBIT', 'BEST_FPERIOD_OVERRIDE', '3FY', 'Nej'),
    ('nu', 'eps_1fy', 'Konsensus: vinst per aktie, innevarande räkenskapsår', 'BEST_EPS', 'BEST_FPERIOD_OVERRIDE', '1FY', 'Nej'),
    ('nu', 'eps_2fy', 'Konsensus: vinst per aktie, nästa räkenskapsår', 'BEST_EPS', 'BEST_FPERIOD_OVERRIDE', '2FY', 'Nej'),
    ('nu', 'eps_3fy', 'Konsensus: vinst per aktie, året därefter', 'BEST_EPS', 'BEST_FPERIOD_OVERRIDE', '3FY', 'Nej'),
    ('nu', 'eps_bf', 'Konsensus: vinst per aktie, tolv månader framåt', 'BEST_EPS', 'BEST_FPERIOD_OVERRIDE', '1BF', 'Nej'),
    ('nu', 'rev4v_eps_1fy', 'Revidering av vinst per aktie på fyra veckor, innevarande år, %', 'BEST_EPS_4WK_PCT_CHG', 'BEST_FPERIOD_OVERRIDE', '1FY', 'Nej'),
    ('nu', 'rev3m_eps_1fy', 'Revidering av vinst per aktie på tre månader, innevarande år, %', 'BEST_EPS_3MO_PCT_CHG', 'BEST_FPERIOD_OVERRIDE', '1FY', 'Nej'),
    ('nu', 'rev3m_eps_2fy', 'Revidering av vinst per aktie på tre månader, nästa år, %', 'BEST_EPS_3MO_PCT_CHG', 'BEST_FPERIOD_OVERRIDE', '2FY', 'Ja'),
    ('nu', 'rev3m_sales_2fy', 'Revidering av försäljningen på tre månader, nästa år, %', 'BEST_SALES_3MO_PCT_CHG', 'BEST_FPERIOD_OVERRIDE', '2FY', 'Ja'),
    ('nu', 'rev3m_ebit_2fy', 'Revidering av rörelseresultatet på tre månader, nästa år, %', 'BEST_EBIT_3MO_PCT_CHG', 'BEST_FPERIOD_OVERRIDE', '2FY', 'Nej'),
    ('nu', 'pe_bf', 'P/E på estimat, tolv månader framåt', 'BEST_PE_RATIO', 'BEST_FPERIOD_OVERRIDE', '1BF', 'Ja'),
    ('nu', 'evebit_bf', 'EV/EBIT på estimat, tolv månader framåt', 'BEST_EV_TO_BEST_EBIT', 'BEST_FPERIOD_OVERRIDE', '1BF', 'Nej'),
    ('nu', 'evebitda_bf', 'EV/EBITDA på estimat, tolv månader framåt', 'BEST_EV_TO_BEST_EBITDA', 'BEST_FPERIOD_OVERRIDE', '1BF', 'Nej'),
    ('nu', 'sales_bf', 'Konsensus: försäljning, tolv månader framåt', 'BEST_SALES', 'BEST_FPERIOD_OVERRIDE', '1BF', 'Nej'),
    ('nu', 'ebit_bf', 'Konsensus: rörelseresultat, tolv månader framåt', 'BEST_EBIT', 'BEST_FPERIOD_OVERRIDE', '1BF', 'Nej'),
    ('nu', 'fcf_bf', 'Konsensus: fritt kassaflöde, tolv månader framåt', 'BEST_ESTIMATE_FCF', 'BEST_FPERIOD_OVERRIDE', '1BF', 'Nej'),
    ('nu', 'eps_12m', 'Vinst per aktie, senaste tolv månaderna', 'TRAIL_12M_EPS', '', '', 'Nej'),
    ('nu', 'sales_12m', 'Försäljning, senaste tolv månaderna', 'TRAIL_12M_NET_SALES', '', '', 'Nej'),
    ('nu', 'fcf_yield', 'Fritt kassaflöde / börsvärde, senaste tolv månaderna, %', 'FREE_CASH_FLOW_YIELD', '', '', 'Nej'),
    ('nu', 'riktkurs', 'Analytikernas riktkurs, snitt', 'BEST_TARGET_PRICE', '', '', 'Nej'),
    ('nu', 'betyg', 'Analytikernas samlade betyg (5 = köp, 1 = sälj)', 'BEST_ANALYST_RATING', '', '', 'Nej'),
    ('nu', 'n_analytiker', 'Antal analytiker', 'TOT_ANALYST_REC', '', '', 'Ja'),
    ('nu', 'n_kop', 'Antal köprekommendationer', 'TOT_BUY_REC', '', '', 'Nej'),
    ('nu', 'n_behall', 'Antal behåll', 'TOT_HOLD_REC', '', '', 'Nej'),
    ('nu', 'n_salj', 'Antal säljrekommendationer', 'TOT_SELL_REC', '', '', 'Nej'),
    ('nu', 'nasta_rapport', 'Nästa rapport väntas', 'EXPECTED_REPORT_DT', '', '', 'Ja'),
    ('nu', 'nasta_rapport_tid', 'Nästa rapport, klockslag', 'EXPECTED_REPORT_TIME', '', '', 'Nej'),
    ('nu', 'senaste_rapport', 'Senaste rapporten kom', 'LATEST_ANNOUNCEMENT_DT', '', '', 'Nej'),
    ('nu', 'call_dag', 'Rapportcallet, dag', 'EARNINGS_CONFERENCE_CALL_DT', '', '', 'Nej'),
    ('nu', 'call_tid', 'Rapportcallet, klockslag', 'EARNINGS_CONFERENCE_CALL_TIME', '', '', 'Nej'),
    ('fu', 'period', 'Räkenskapsårets sista dag', 'LATEST_PERIOD_END_DT_FULL_RECORD', '', '', 'Nej'),
    ('fu', 'sales', 'Försäljning', 'SALES_REV_TURN', '', '', 'Ja'),
    ('fu', 'gp', 'Bruttoresultat', 'GROSS_PROFIT', '', '', 'Nej'),
    ('fu', 'ebitda', 'EBITDA', 'EBITDA', '', '', 'Nej'),
    ('fu', 'ebita', 'EBITA', 'EBITA', '', '', 'Ja'),
    ('fu', 'ebit', 'Rörelseresultat', 'IS_OPER_INC', '', '', 'Ja'),
    ('fu', 'ni', 'Nettovinst', 'NET_INCOME', '', '', 'Nej'),
    ('fu', 'eps', 'Vinst per aktie efter utspädning', 'IS_DILUTED_EPS', '', '', 'Nej'),
    ('fu', 'cfo', 'Kassaflöde från rörelsen', 'CF_CASH_FROM_OPER', '', '', 'Nej'),
    ('fu', 'capex', 'Investeringar', 'CAPITAL_EXPEND', '', '', 'Ja'),
    ('fu', 'fcf', 'Fritt kassaflöde', 'CF_FREE_CASH_FLOW', '', '', 'Nej'),
    ('fu', 'sbc', 'Aktiebaserad ersättning', 'CF_STOCK_BASED_COMPENSATION', '', '', 'Ja'),
    ('fu', 'ppa', 'Förvärvsrelaterade avskrivningar', 'IS_AMORT_OF_INTANG_ACQUIS_REL', '', '', 'Ja'),
    ('fu', 'roic', 'ROIC enligt Bloomberg, %', 'RETURN_ON_INV_CAPITAL', '', '', 'Ja'),
    ('fu', 'nd', 'Nettoskuld', 'NET_DEBT', '', '', 'Ja'),
    ('fu', 'sh', 'Antal aktier vid årets slut, miljoner', 'BS_SH_OUT', '', '', 'Ja'),
    ('fu', 'ta', 'Totala tillgångar', 'BS_TOT_ASSET', '', '', 'Ja'),
    ('va', 'pe_bf', 'P/E på estimat, tolv månader framåt', 'BEST_PE_RATIO', 'BEST_FPERIOD_OVERRIDE', '1BF', 'Nej'),
    ('va', 'evebit_bf', 'EV/EBIT på estimat, tolv månader framåt', 'BEST_EV_TO_BEST_EBIT', 'BEST_FPERIOD_OVERRIDE', '1BF', 'Nej'),
    ('va', 'evebit_12m', 'EV/EBIT, senaste tolv månaderna', 'EV_TO_T12M_EBIT', '', '', 'Nej'),
    ('va', 'fcf_yield', 'Fritt kassaflöde / börsvärde, %', 'FREE_CASH_FLOW_YIELD', '', '', 'Nej'),
    ('kh', 'px', 'Stängningskurs per dag', 'PX_LAST', '', '', 'Ja'),
    ('ru', 'utfall', 'Rapporterna bakåt: dag, utfall och estimat för vinst per aktie', 'EARN_ANN_DT_TIME_HIST_WITH_EPS', '', '', 'Nej'),
]
BF_RAD0 = 6
FALT_RAD = {(b, k): BF_RAD0 + n for n, (b, k, *_r) in enumerate(FALT)}


def nycklar(blad):
    return [k for b, k, *_r in FALT if b == blad]


def kol(n):
    from openpyxl.utils import get_column_letter
    return get_column_letter(n)


# ---------------------------------------------------------------- bolagen
def bbg_ur_yahoo(t, y):
    t = str(t).strip()
    if '.' in t:
        bas, and_ = t.rsplit('.', 1)
        kod = y.get(and_.upper())
        if not kod:
            return ''
        if kod == 'HK':
            bas = bas.lstrip('0')
        if kod in ('SS', 'FH', 'NO', 'DC'):
            bas = bas.replace('-', '')
        return f'{bas} {kod}'
    return f'{t} US'


def universum():
    """Bolagen som ska stå i Mina bolag: [(id, namn, ticker med Equity/Index/Curncy, grupp, nivå)] – nivå 1 först."""
    m = yaml.safe_load((ROT / 'scripts' / 'bloomberg_tickers.yaml').read_text(encoding='utf-8'))
    fasta, ut, sedda = m.get('bolag') or {}, [], set()

    def lagg(i, namn, t, grupp, niva):
        if i in sedda:
            return
        sedda.add(i)
        ut.append((i, namn, (t + ' Equity') if t else '', grupp, niva))

    for f in sorted(p.stem for p in (ROT / 'portfolj').glob('*.yaml') if not p.name.startswith(('_', '.'))):
        for x in yaml.safe_load((ROT / 'portfolj' / f'{f}.yaml').read_text(encoding='utf-8')).get('innehav') or []:
            if x.get('salt'):
                continue
            t = fasta.get(x['id'])
            if not t and x.get('ticker'):
                kod = (m.get('borser') or {}).get(x.get('bors'))
                t = f"{str(x['ticker']).replace(' ', '').replace('.', '/')} {kod}" if kod else ''
            lagg(x['id'], x.get('bolag') or x.get('namn') or x['id'], t, 'Innehav', 1)
    ko = ROT / 'dist' / 'forstudie' / 'ko.json'
    if ko.exists():
        for x in json.loads(ko.read_text(encoding='utf-8')).get('lista') or []:
            tk = fasta.get(x['id'], '')
            for inl in x.get('inlagg') or []:   # idégenereringens inlägg bär tickern i Yahoos form
                if tk:
                    break
                try:
                    mm = re.search(r'^ticker:\s*(\S+)', (ROT / inl).read_text(encoding='utf-8').split('\n---', 1)[0], re.M)
                except OSError:
                    mm = None
                if mm:
                    tk = bbg_ur_yahoo(mm.group(1).strip('\'"'), m.get('yahoo') or {})
            lagg(x['id'], x.get('namn') or x['id'], tk, 'Analyslista', 1)
    else:
        print('Varning: dist/forstudie/ko.json saknas – analyslistan kom inte med (bygg sajten först).', file=sys.stderr)
    bl = yaml.safe_load((ROT / 'bevakningslista' / 'lista.yaml').read_text(encoding='utf-8'))
    for x in bl.get('bolag') or []:
        lagg(x['id'], x.get('namn') or x['id'], fasta.get(x['id']) or bbg_ur_yahoo(x.get('ticker') or '', m.get('yahoo') or {}), 'Bevakning', 2)
    for x in m.get('index') or []:
        if x['id'] not in sedda:
            sedda.add(x['id'])
            ut.append((x['id'], x['namn'], x['ticker'], x['grupp'], 2))
    return ut


# ---------------------------------------------------------------- bygg
def bygg(in_fil, ut_fil, ut_data=None, in_data=None):
    """Bygger databladen i screenfilen. Med ut_data (sedan 5 december 2026) delas resultatet i två filer – screenfilen
    (ut_fil) och datafilen Mina bolag (ut_data) – och in_data är den befintliga datafilen, vars gula celler behålls."""
    import copy
    import openpyxl
    from openpyxl.styles import Alignment, Font, PatternFill

    wb = openpyxl.load_workbook(in_fil)
    kalla = openpyxl.load_workbook(in_data) if in_data else wb
    gul, fet = PatternFill('solid', fgColor='FFF2CC'), Font(bold=True)
    gron, gra = Font(color='006100'), Font(color='7F7F7F', italic=True)

    # Det Louise skrivit i de gula cellerna behålls när bladen byggs om.
    egna_tickrar, egna_rader, egna_falt = {}, [], {}
    if MB in kalla.sheetnames:
        for r in kalla[MB].iter_rows(min_row=RAD0, max_row=RAD0 + N1 + N2 - 1, min_col=2, max_col=6, values_only=True):
            if r[0] and r[1]:
                egna_tickrar[str(r[1])] = str(r[0])
            elif r[0]:
                egna_rader.append((str(r[0]), r[2] or '', r[4] or 2))
    if BF in kalla.sheetnames:
        for r in kalla[BF].iter_rows(min_row=BF_RAD0, max_row=BF_RAD0 + len(FALT) + 20, min_col=1, max_col=9, values_only=True):
            if r[0] and r[8]:
                egna_falt[(str(r[8]), str(r[0]))] = (r[2] or '', r[3] or '', r[4] or '')
    for n in (MB, BF, NU, FU, VA, KH, RU):
        if n in wb.sheetnames:
            del wb[n]

    rader1 = [x for x in universum() if x[4] == 1]
    rader2 = [x for x in universum() if x[4] == 2]
    if len(rader1) > N1 or len(rader2) > N2:
        sys.exit(f'För många bolag: {len(rader1)} på nivå 1 (plats {N1}), {len(rader2)} på nivå 2 (plats {N2}).')

    # --- Mina bolag
    ws = wb.create_sheet(MB)
    ws['A1'], ws['A1'].font = 'Mina bolag: innehaven, analyslistan och bevakningslistan', Font(bold=True, size=14)
    ws['A2'] = ('Bolagen datakörningarna hämtar för. Raderna 6–165 (nivå 1: innehav och analyslistan) får allt – nuläge, tio års '
                f'fundamenta, värderingshistorik, kurshistorik och rapportutfall. Raderna {RAD0 + N1}–{RAD0 + N1 + N2 - 1} (nivå 2: bevakningslistan, index '
                'och valutor) får nuläge och kurshistorik.')
    ws['A3'] = ('Gula celler kan ändras: rätta en ticker som inte ger svar (kolumn H), eller lägg till ett bolag på en tom rad – '
                'hela tickern, t.ex. VSURE SS Equity. Id på sajten fylls i av Claude; lämna det tomt för ett bolag du lägger till själv.')
    for c, t in enumerate(['Nr', 'Bloomberg-ticker', 'Id på sajten', 'Bolag', 'Grupp', 'Nivå', 'Bloombergs namn', 'Status'], 1):
        ws.cell(5, c, t).font = fet

    def skriv_zon(rader, start, plats, niva):
        egna = [e for e in egna_rader if int(e[2] or 2) == niva]
        for n in range(plats):
            r = start + n
            ws.cell(r, 1, r - RAD0 + 1)
            ws.cell(r, 2).fill = gul
            if n < len(rader):
                i, namn, t, grupp, _ = rader[n]
                ws.cell(r, 2, egna_tickrar.get(i, t) or None)
                ws.cell(r, 3, i), ws.cell(r, 4, namn), ws.cell(r, 5, grupp)
            elif n - len(rader) < len(egna):
                t, namn, _ = egna[n - len(rader)]
                ws.cell(r, 2, t), ws.cell(r, 4, namn), ws.cell(r, 5, 'Eget')
            ws.cell(r, 6, niva)
            ws.cell(r, 7, f'=IF($B{r}="","",IFERROR(_xll.BDP($B{r},"NAME"),""))').font = gron
            ws.cell(r, 8, f'=IF($B{r}="",IF($C{r}="","","Ticker saknas"),IF($G{r}="","Väntar eller tomt",IF(LEFT($G{r}&"",1)="#","Inget svar","OK")))')
    skriv_zon(rader1, RAD0, N1, 1)
    skriv_zon(rader2, RAD0 + N1, N2, 2)
    for k, b in zip('ABCDEFGH', (6, 24, 26, 34, 13, 7, 30, 18)):
        ws.column_dimensions[k].width = b
    ws.freeze_panes = 'C6'
    sista = RAD0 + N1 + N2 - 1

    # --- Bloombergfält
    ws = wb.create_sheet(BF)
    ws['A1'], ws['A1'].font = 'Bloombergs fältnamn för datakörningarna', Font(bold=True, size=14)
    ws['A2'] = ('Gula celler kan ändras. Testkolumnen hämtar fältet för testbolaget i bladet Fält (cell C63). Fält märkta Nej under '
                'Provkört är inte provade i din Bloomberg: står det Inget svar, byt fältnamnet här – formlerna i databladen följer med.')
    for c, t in enumerate(['Nyckel', 'Vad fältet ger', 'Bloomberg-fält', 'Överstyrning', 'Värde', 'Provkört', 'Test: svar för testbolaget', 'Status', 'Blad'], 1):
        ws.cell(4, c, t).font = fet
    for n, (blad, k, vad, falt, ovr, val, prov) in enumerate(FALT):
        r = BF_RAD0 + n
        falt, ovr, val = egna_falt.get((blad, k), (falt, ovr, val))
        for c, v in enumerate([k, vad, falt, ovr or None, val or None, prov], 1):
            ws.cell(r, c, v)
        for c in (3, 4, 5):
            ws.cell(r, c).fill = gul
        if blad in ('nu', 'fu'):
            ws.cell(r, 7, f'=IF($C{r}="","",IFERROR(IF($D{r}="",_xll.BDP(Fält!$C$63,$C{r}),_xll.BDP(Fält!$C$63,$C{r},$D{r},$E{r})),""))').font = gron
            ws.cell(r, 8, f'=IF($C{r}="","Inget fält",IF($G{r}="","Väntar eller tomt",IF(LEFT($G{r}&"",1)="#","Inget svar","OK")))')
        else:
            ws.cell(r, 8, 'Se bladet')
        ws.cell(r, 9, blad)
    for k, b in zip('ABCDEFGHI', (18, 58, 36, 28, 10, 10, 26, 18, 6)):
        ws.column_dimensions[k].width = b
    ws.freeze_panes = 'A5'
    bf_sista = BF_RAD0 + len(FALT) - 1

    def bf(blad, k, c):
        return f"'{BF}'!${c}${FALT_RAD[(blad, k)]}"

    # --- D Nuläge
    ws = wb.create_sheet(NU)
    ws['A1'], ws['A1'].font = 'Nuläget: kurs, konsensus, revideringar, rekommendationer och rapportdatum', Font(bold=True, size=14)
    ws['A2'] = 'En rad per bolag i Mina bolag. Ändra inget här: fältnamnen byts i bladet Bloombergfält.'
    for c, t in enumerate(['Nr', 'Bloomberg-ticker', 'Id på sajten'], 1):
        ws.cell(5, c, t).font = fet
    nu = nycklar('nu')
    for n, k in enumerate(nu):
        ws.cell(4, 4 + n, k).font = gra
        c = ws.cell(5, 4 + n, FALT[FALT_RAD[('nu', k)] - BF_RAD0][2])
        c.font, c.alignment = fet, Alignment(wrap_text=True, vertical='top')
        ws.column_dimensions[kol(4 + n)].width = 14
    for r in range(RAD0, sista + 1):
        ws.cell(r, 1, r - RAD0 + 1)
        ws.cell(r, 2, f"=IF('{MB}'!$B{r}=\"\",\"\",'{MB}'!$B{r})")
        ws.cell(r, 3, f"=IF('{MB}'!$C{r}=\"\",\"\",'{MB}'!$C{r})")
        for n, k in enumerate(nu):
            f, o, v = bf('nu', k, 'C'), bf('nu', k, 'D'), bf('nu', k, 'E')
            ws.cell(r, 4 + n, f'=IF(OR($B{r}="",{f}=""),"",IFERROR(IF({o}="",_xll.BDP($B{r},{f}),_xll.BDP($B{r},{f},{o},{v})),""))').font = gron
    ws.column_dimensions['B'].width, ws.column_dimensions['C'].width = 22, 24
    ws.row_dimensions[5].height = 62
    ws.freeze_panes = 'D6'
    nu_slut = kol(3 + len(nu))

    # --- D Fundamenta
    ws = wb.create_sheet(FU)
    ws['A1'], ws['A1'].font = 'Fundamenta: tio räkenskapsår per bolag (nivå 1)', Font(bold=True, size=14)
    ws['A2'] = ('0FY är det senaste hela räkenskapsåret, -1FY året före och så vidare. Beloppen står i bolagets rapportvaluta, i miljoner. '
                'Hämtas bara när Hämta tioårshistorik står på Ja i Start.')
    for c, t in enumerate(['Nr', 'Bloomberg-ticker', 'Id på sajten'], 1):
        ws.cell(5, c, t).font = fet
    fu = nycklar('fu')
    for n, k in enumerate(fu):
        for p, per in enumerate(PERIODER):
            c = 4 + n * len(PERIODER) + p
            ws.cell(3, c, k).font = gra
            ws.cell(4, c, per).font = gra
            ws.cell(5, c, f"{FALT[FALT_RAD[('fu', k)] - BF_RAD0][2]} {per}").alignment = Alignment(wrap_text=True, vertical='top')
            ws.column_dimensions[kol(c)].width = 12
    for r in range(RAD0, RAD0 + N1):
        ws.cell(r, 1, r - RAD0 + 1)
        ws.cell(r, 2, f"=IF('{MB}'!$B{r}=\"\",\"\",'{MB}'!$B{r})")
        ws.cell(r, 3, f"=IF('{MB}'!$C{r}=\"\",\"\",'{MB}'!$C{r})")
        for n, k in enumerate(fu):
            f = bf('fu', k, 'C')
            for p in range(len(PERIODER)):
                c = 4 + n * len(PERIODER) + p
                per = f'{kol(c)}$4'
                ws.cell(r, c, f'=IF(OR($B{r}="",Start!$D${START_RAD + 1}<>"Ja",{f}=""),"",IFERROR(IF({per}="0FY",_xll.BDP($B{r},{f}),'
                              f'_xll.BDP($B{r},{f},"EQY_FUND_RELATIVE_PERIOD",{per})),""))').font = gron
    ws.column_dimensions['B'].width, ws.column_dimensions['C'].width = 22, 24
    ws.row_dimensions[5].height = 48
    ws.freeze_panes = 'D6'
    fu_slut = kol(3 + len(fu) * len(PERIODER))

    # --- blocken (värdering, kurshistorik, rapportutfall): ett block per bolag, BDH/BDS skriver nedåt med datum
    def blockblad(namn, rubrik, text, blad, antal, bredd, rader, start_formel, formel):
        ws = wb.create_sheet(namn)
        ws['A1'], ws['A1'].font = rubrik, Font(bold=True, size=14)
        ws['A2'] = text
        ws['A3'], ws['A4'], ws['A5'] = 'Bloomberg-ticker', 'Id på sajten', 'Fält'
        ws['A6'], ws['B6'] = 'Från', start_formel
        ws['A7'], ws['B7'] = 'Till', '=TODAY()'
        ws['B6'].number_format = ws['B7'].number_format = 'yyyy-mm-dd'
        ks = nycklar(blad)
        for j in range(antal):
            c0, r = BLOCK0 + j * bredd, RAD0 + j
            ws.cell(3, c0, f"=IF('{MB}'!$B{r}=\"\",\"\",'{MB}'!$B{r})").font = fet
            ws.cell(4, c0, f"=IF('{MB}'!$C{r}=\"\",\"\",'{MB}'!$C{r})")
            tk = f'{kol(c0)}$3'
            for n, k in enumerate(ks):
                c = c0 + (2 * n if blad != 'ru' else 0)
                ws.cell(5, c, k).font = gra
                if blad != 'ru':
                    ws.cell(6, c, 'Datum'), ws.cell(6, c + 1, 'Värde')
                ws.cell(BLOCKRAD, c, formel(tk, bf(blad, k, 'C'), bf(blad, k, 'D'), bf(blad, k, 'E'))).font = gron
                if blad != 'ru':
                    for rr in range(BLOCKRAD, BLOCKRAD + rader):
                        ws.cell(rr, c).number_format = 'yyyy-mm-dd'
        ws.freeze_panes = ws.cell(BLOCKRAD, BLOCK0)
        return ws

    hist = f'Start!$D${START_RAD + 1}<>"Ja"'
    blockblad(VA, 'Värderingshistorik: tio år per bolag (nivå 1)',
              'Ett block per bolag och fält: datum och värde, ett värde per kvartal. Hämtas bara när Hämta tioårshistorik står på Ja i Start. Skriv inget här.',
              'va', N1, 2 * len(nycklar('va')) + 1, VA_RADER, f'=EDATE(TODAY(),-12*Start!$D${START_RAD + 3})',
              lambda tk, f, o, v: f'=IF(OR({tk}="",{hist},{f}=""),"",_xll.BDH({tk},{f},$B$6,$B$7,"Per="&Start!$D${START_RAD + 4},"Fill=P",IF({o}="","Dts=S",{o}&"="&{v})))')
    blockblad(KH, 'Kurshistorik: stängningskurser de senaste dagarna (alla bolag, index och valutor)',
              'Ett block per bolag: datum och stängningskurs i kursens valuta. Det är reserven när filen inte uppdateras varje dag. Skriv inget här.',
              'kh', N1 + N2, 3, KH_RADER, f'=TODAY()-Start!$D${START_RAD + 2}',
              lambda tk, f, o, v: f'=IF(OR({tk}="",{f}=""),"",_xll.BDH({tk},{f},$B$6,$B$7))')
    blockblad(RU, 'Rapportutfall: de senaste rapporterna per bolag (nivå 1)',
              'Ett block per bolag med det Bloomberg lämnar om rapporterna bakåt: dag, utfall och estimat. Fältet är inte provkört – blir det Invalid Field, byt det i Bloombergfält. Skriv inget här.',
              'ru', N1, RU_BREDD, RU_RADER, '=TODAY()',
              lambda tk, f, o, v: f'=IF(OR({tk}="",{f}=""),"",_xll.BDS({tk},{f}))')

    screenportfolj(wb, gul)
    finanspoang(wb, gul)

    # --- Start: avsnittet Datakörningar och Klar att spara
    ws = wb['Start']

    def stil(cell, forlaga):
        cell._style = copy.copy(ws[forlaga]._style)
    r0 = START_RAD
    ws.cell(r0, 2, 'Datakörningar för mina bolag')
    stil(ws.cell(r0, 2), 'B49')
    vantar = '+'.join(f"COUNTIF('{n}'!{omr},\"*Requesting*\")" for n, omr in (
        (MB, f'$G${RAD0}:$G${sista}'), (NU, f'$D${RAD0}:${nu_slut}${sista}'), (FU, f'$D${RAD0}:${fu_slut}${RAD0 + N1 - 1}'),
        (VA, f'$D${BLOCKRAD}:${kol(BLOCK0 + N1 * (2 * len(nycklar("va")) + 1))}${BLOCKRAD}'),
        (KH, f'$D${BLOCKRAD}:${kol(BLOCK0 + (N1 + N2) * 3)}${BLOCKRAD}'), (RU, f'$D${BLOCKRAD}:${kol(BLOCK0 + N1 * RU_BREDD)}${BLOCKRAD}')))
    rader = [
        ('Hämta tioårshistorik (Ja eller Nej)', 'Ja', 'Fundamenta och värderingshistorik för nivå 1. Med Nej hämtas de inte och sajten behåller det den senast läste – sätt Nej om Bloomberg säger att datagränsen är nådd.', True),
        ('Kurshistorik, dagar bakåt', 60, 'Så långt bakåt fyller filen i kurser som saknas på sajten. Reserven när filen bara uppdateras ibland.', True),
        ('Värderingshistorik, år bakåt', 10, 'Antal år i bladet D Värdering.', True),
        ('Värderingshistorik, period', 'CQ', 'CQ är ett värde per kvartal, CM per månad, CW per vecka.', True),
        ('Bolag i Mina bolag', f"=COUNTIF('{MB}'!$B${RAD0}:$B${sista},\"?*\")", 'Innehaven, analyslistan, bevakningslistan, index och valutor.', False),
        ('Bolag med svar från Bloomberg', f"=COUNTIF('{MB}'!$H${RAD0}:$H${sista},\"OK\")", '', False),
        ('Tickrar utan svar (rätta i Mina bolag)', f"=COUNTIF('{MB}'!$H${RAD0}:$H${sista},\"Inget svar\")+COUNTIF('{MB}'!$H${RAD0}:$H${sista},\"Ticker saknas\")", 'Raderna har Inget svar eller Ticker saknas i kolumn H.', False),
        ('Datafält utan svar (rätta i Bloombergfält)', f"=COUNTIF('{BF}'!$H${BF_RAD0}:$H${bf_sista},\"Inget svar\")", 'Fältnamn som din Bloomberg inte känner – byt dem i den gula cellen.', False),
        ('Datablad: celler som väntar på Bloomberg', f'={vantar}', 'Ska vara 0 innan filen sparas.', False),
    ]
    for n, (namn, varde, forkl, inmat) in enumerate(rader, 1):
        ws.cell(r0 + n, 2, namn), ws.cell(r0 + n, 4, varde), ws.cell(r0 + n, 5, forkl)
        stil(ws.cell(r0 + n, 2), 'B26' if inmat else 'B51')
        stil(ws.cell(r0 + n, 4), 'D26' if inmat else 'D51')
        stil(ws.cell(r0 + n, 5), 'E26')
    vant_cell = f'$D${r0 + len(rader)}'
    gammal = str(ws['D50'].value or '')
    if 'databladen hämtar' not in gammal and gammal.startswith('='):
        ws['D50'] = f'=IF({vant_cell}>0,"Vänta – databladen hämtar fortfarande",{gammal[1:]})'
    ws.cell(r0 + len(rader) + 2, 2, 'Så här gör du med datakörningarna')
    stil(ws.cell(r0 + len(rader) + 2, 2), 'B49')
    steg = [
        'Öppna filen som vanligt på en dator med Bloomberg. Databladen (D Nuläge, D Fundamenta, D Värdering, D Kurshistorik och D Rapportutfall) hämtas samtidigt som screenerna; första gången tar det flera minuter.',
        'Spara först när raden KLAR ATT SPARA ovan visar Klar – den väntar nu också på databladen.',
        'Titta i Mina bolag (kolumn H) och Bloombergfält (kolumn H) första gången: en ticker eller ett fält med Inget svar rättas i den gula cellen.',
        'Uppdaterar du inte filen varje dag gör det inget: kurshistoriken fyller i dagarna som saknas nästa gång, och sajten behåller de senaste värdena och säger hur gamla de är.',
        'Köper du ett nytt bolag eller lägger något på analyslistan: skriv tickern på en tom gul rad i Mina bolag, eller be Claude om en ny fil.',
    ]
    for n, t in enumerate(steg, 1):
        ws.cell(r0 + len(rader) + 2 + n, 2, f'{n}.'), ws.cell(r0 + len(rader) + 2 + n, 3, t)
        stil(ws.cell(r0 + len(rader) + 2 + n, 2), 'B5'), stil(ws.cell(r0 + len(rader) + 2 + n, 3), 'C5')

    # Databladen sist, Mina bolag och Bloombergfält före dem
    if ut_data:
        import tempfile
        with tempfile.TemporaryDirectory() as tmp:
            hel = str(Path(tmp) / 'hel.xlsx')
            wb.save(hel)
            dela(hel, ut_fil, ut_data)
    else:
        wb.save(ut_fil)
    utan = [f'{i} ({namn})' for i, namn, t, *_ in rader1 + rader2 if not egna_tickrar.get(i, t)]
    print(f'Byggd: {ut_fil} – {len(rader1)} bolag på nivå 1, {len(rader2)} på nivå 2, {len(FALT)} fält.')
    if utan:
        print('Utan ticker (fyll i den gula cellen i Mina bolag): ' + ', '.join(utan))


DATAFIL = 'Mina_bolag_Bloomberg.xlsx'     # datafilen sedan 5 december 2026 – screenfilen heter som förut
DATABLAD = (MB, BF, NU, FU, VA, KH, RU)


def utan_datavantan(formel):
    """KLAR ATT SPARA i screenfilen utan väntan på databladen: tar bort varje IF($D$n>0,"Vänta – databladen hämtar
    fortfarande",X) och lämnar X – var i formeln det än står (bygget lade den ibland flera gånger)."""
    m = re.compile(r'IF\(\$D\$\d+>0,"Vänta – databladen hämtar fortfarande",')
    while (t := m.search(formel)):
        i = j = t.end()
        djup, slut = 1, None
        while j < len(formel):
            ch = formel[j]
            if ch == '"':
                j = formel.find('"', j + 1)
                if j < 0:
                    break
            elif ch == '(':
                djup += 1
            elif ch == ')':
                djup -= 1
                if djup == 0:
                    slut = j
                    break
            j += 1
        if slut is None:
            break
        formel = formel[:t.start()] + formel[i:slut] + formel[slut + 1:]
    return formel


def dela(hel, ut_screen, ut_data):
    """Delar en screenfil med datablad i två:
    screenfilen (screenerna, Översikt, Lista, Beräkning, Data, Fält … – utan databladen och utan avsnittet
    Datakörningar i Start) och datafilen Mina bolag (Mina bolag, Bloombergfält och de fem D-bladen, med ett eget Start
    som bär inställningarna på samma celler som förut och KLAR ATT SPARA, och ett litet Fält med testbolaget i C63).
    Databladens formler pekar på Start!D68–D71 och Fält!C63 med namn, så de gäller oförändrade i datafilen."""
    import copy
    import openpyxl

    # --- screenfilen
    wb = openpyxl.load_workbook(hel)
    for n in DATABLAD:
        if n in wb.sheetnames:
            del wb[n]
    st = wb['Start']
    # Avsnittet Datakörningar (raderna START_RAD till före Finans och fastigheter) flyttar till datafilen.
    for r in range(START_RAD, FIN_START_RAD):
        for c in range(1, 6):
            st.cell(r, c).value = None
    st['D50'] = utan_datavantan(str(st['D50'].value or ''))
    wb.save(ut_screen)
    wb.close()

    # --- datafilen
    wb = openpyxl.load_workbook(hel)
    st = wb['Start']
    rader = [[(c.value, copy.copy(c._style)) for c in rad] for rad in st.iter_rows(min_row=START_RAD, max_row=FIN_START_RAD - 1, max_col=5)]
    stil_rubrik = copy.copy(st['B49']._style)
    stil_klar = copy.copy(st['D50']._style)
    stil_text = copy.copy(st['C5']._style)
    test = wb['Fält']['C63'].value if 'Fält' in wb.sheetnames else None
    for n in list(wb.sheetnames):
        if n not in DATABLAD:
            del wb[n]
    ns = wb.create_sheet('Start', 0)
    ns['A1'] = 'Mina bolag – Bloombergs datakörningar för bolagen jag äger och följer'
    ns['A1'].font = openpyxl.styles.Font(bold=True, size=14)
    ns['A2'] = ('Datafilen bredvid screenfilen (Screen_Idegenerering.xlsx). Öppna den på en dator med Bloomberg, vänta tills '
                'KLAR ATT SPARA visar Klar, spara och ladda upp den i chatten. Screenfilen öppnas för sig.')
    vant = None
    for i, rad in enumerate(rader):
        for j, (v, sty) in enumerate(rad):
            c = ns.cell(START_RAD + i, j + 1, v)
            c._style = sty
            if j == 1 and isinstance(v, str) and v.startswith('Datablad: celler som väntar'):
                vant = f'$D${START_RAD + i}'
    ns['B4'], ns['B4']._style = 'KLAR ATT SPARA', stil_rubrik
    ns['D4'] = f'=IF({vant}>0,"Vänta – databladen hämtar fortfarande","Klar")' if vant else 'Klar'
    ns['D4']._style = stil_klar
    steg = [
        'Öppna filen på en dator med Bloomberg. Databladen hämtas när filen öppnas; första gången tar det flera minuter.',
        'Spara först när KLAR ATT SPARA överst visar Klar.',
        'Titta i Mina bolag (kolumn H) och Bloombergfält (kolumn H): en ticker eller ett fält med Inget svar rättas i den gula cellen.',
        'Uppdaterar du inte filen varje dag gör det inget: kurshistoriken fyller i dagarna som saknas nästa gång, och sajten behåller de senaste värdena och säger hur gamla de är.',
        'Nya bolag på sajten skrivs in i Mina bolag av sig själva (kvällsuppgiften), eller be Claude om en ny fil.',
    ]
    for i in range(START_RAD, ns.max_row + 1):
        if ns.cell(i, 2).value == 'Så här gör du med datakörningarna':
            for n, t in enumerate(steg, 1):
                ns.cell(i + n, 3, t)._style = stil_text
            break
    for k, b in zip('ABCDE', (4, 44, 4, 22, 90)):
        ns.column_dimensions[k].width = b
    fa = wb.create_sheet('Fält')
    fa['A1'] = 'Testbolaget för bladet Bloombergfält (kolumn G hämtar varje fält för det). Byt tickern i C63 om du vill prova ett annat bolag.'
    fa['B63'], fa['C63'] = 'Testbolag', test or 'VSURE SS Equity'
    fa['C63'].fill = openpyxl.styles.PatternFill('solid', fgColor='FFF2CC')
    wb.active = 0
    wb.save(ut_data)
    wb.close()


def screenportfolj(wb, gul):
    """Portfölj och positionsstorlek per screen (25 november 2026): en screen märkt PA (min privata portfölj) i Start får sin egen, mindre
    positionsstorlek i likviditetsflaggan, och bolag som bara kommer ur PA-screens märks PA i Översikt – sajten
    flaggar då idén som en idé för den privata portföljen. Ett bolag som också står i en fondscreen (eller i Egna bolag
    eller HOLT) bedöms som förut, mot fondens positionsstorlek. Gör ingenting om filen redan har kolumnerna."""
    import copy
    from openpyxl.styles import Font
    st, be, ov = wb['Start'], wb['Beräkning'], wb['Översikt']
    if be['CE4'].value == 'pos':
        return
    # Start: två nya kolumner i tabellen Screens (rad 14–20)
    for c, rubrik in ((7, 'Portfölj'), (8, 'Positionsstorlek, miljoner')):
        st.cell(14, c, rubrik)._style = copy.copy(st['F14']._style)
        for r in range(15, 21):
            st.cell(r, c)._style = copy.copy(st['D15']._style)
            st.cell(r, c).fill = gul
    for r in range(15, 21):
        namn = str(st.cell(r, 3).value or '')
        privat = 'microcap' in namn.lower()
        st.cell(r, 7, 'PA' if privat else ('Fond' if namn else None))
        st.cell(r, 8, 1 if privat else None)
    st.column_dimensions['G'].width, st.column_dimensions['H'].width = 12, 24
    st['C22'] = ('Portfölj: Fond eller PA (min privata portfölj). En screen märkt PA bedöms mot sin egen positionsstorlek i likviditetsflaggan (tom cell: '
                 'storleken under Inställningar), och bolag som bara kommer ur PA-screens märks PA i Översikt och på sajten. '
                 'Värdet 1 miljon för Quality Microcaps är ett antagande – ändra till din egen storlek.')
    st['C22']._style = copy.copy(st['C21']._style)
    # Beräkning: positionsstorleken som gäller för bolaget, och märket Privat
    fond, priv = [], []
    for n in range(6):
        r, omr = 15 + n, f'Lista!$C${6 + 300 * n}:$C${305 + 300 * n}'
        fond.append(f'IF(AND(Start!$C${r}<>"",Start!$G${r}<>"PA",COUNTIF({omr},$B{{r}})>0),1,0)')
        priv.append(f'IF(AND(Start!$C${r}<>"",Start!$G${r}="PA",COUNTIF({omr},$B{{r}})>0),IF(ISNUMBER(Start!$H${r}),Start!$H${r},Start!$D$26),9E+99)')
    i_fond = '(' + '+'.join(fond) + '+IF(COUNTIF(Lista!$C$1806:$C$2135,$B{r})>0,1,0))'
    i_priv = 'MIN(' + ','.join(priv) + ')'
    for c, nyckel, rubrik in ((83, 'pos', 'Positionsstorlek som gäller'), (84, 'portf', 'Portfölj')):
        be.cell(4, c, nyckel)._style = copy.copy(be['CD4']._style)
        be.cell(5, c, rubrik)._style = copy.copy(be['CD5']._style)
    for r in range(6, 1006):
        be.cell(r, 83, f'=IF($B{r}="","",IF({i_fond.format(r=r)}>0,Start!$D$26,IF({i_priv.format(r=r)}<9E+99,{i_priv.format(r=r)},Start!$D$26)))')
        be.cell(r, 84, f'=IF($B{r}="","",IF(AND({i_fond.format(r=r)}=0,{i_priv.format(r=r)}<9E+99),"PA",""))')
        f = str(be.cell(r, 73).value or '')          # BU: likviditetsflaggan
        if f.count('Start!$D$26') == 2:
            be.cell(r, 73).value = f.replace('Start!$D$26', f'$CE{r}')
    # Översikt: kolumnen Portfölj sist
    ov.cell(7, 56, 'Portfölj')._style = copy.copy(ov['BC7']._style)
    ov.cell(6, 56)._style = copy.copy(ov['BC6']._style)
    for r in range(8, 1008):
        ov.cell(r, 56, f'=IFERROR(INDEX(Beräkning!$CF$6:$CF$1005,$A{r}),"")')._style = copy.copy(ov.cell(r, 4)._style)
    ov.column_dimensions['BD'].width = 11
    if ov.auto_filter.ref:
        ov.auto_filter.ref = 'A7:BD1007'
    de = wb['Definitioner']
    rad = de.max_row + 1
    for c, txt in enumerate(['Portfölj', 'PA när bolaget bara kommer ur screens märkta PA i Start (i dag Quality Microcaps) – en idé för min privata portfölj. Likviditetsflaggan räknas då mot screenens egen positionsstorlek i stället för fondens.',
                             'Mina privata positioner är mindre än fondens, så ett bolag kan vara för litet för fonden men gå att äga privat.'], 1):
        de.cell(rad, c, txt)._style = copy.copy(de.cell(rad - 1, c)._style)


FINANSFALT = [  # nyckel, vad fältet ger, Bloomberg-fält, överstyrning, värde – hämtas bara för Financials och Real Estate
    ('roe', 'Avkastning på eget kapital, %', 'RETURN_COM_EQY', '', ''),
    ('roe1', 'Avkastning på eget kapital ett räkenskapsår tillbaka, %', 'RETURN_COM_EQY', 'EQY_FUND_RELATIVE_PERIOD', '-1FY'),
    ('roe2', 'Avkastning på eget kapital två räkenskapsår tillbaka, %', 'RETURN_COM_EQY', 'EQY_FUND_RELATIVE_PERIOD', '-2FY'),
    ('roe3', 'Avkastning på eget kapital tre räkenskapsår tillbaka, %', 'RETURN_COM_EQY', 'EQY_FUND_RELATIVE_PERIOD', '-3FY'),
    ('roe4', 'Avkastning på eget kapital fyra räkenskapsår tillbaka, %', 'RETURN_COM_EQY', 'EQY_FUND_RELATIVE_PERIOD', '-4FY'),
    ('pb', 'Kurs / eget kapital per aktie', 'PX_TO_BOOK_RATIO', '', ''),
    ('ptbv', 'Kurs / materiellt eget kapital per aktie', 'PX_TO_TANG_BV_PER_SH', '', ''),
    ('bv0', 'Eget kapital per aktie, senaste räkenskapsår', 'BOOK_VAL_PER_SH', '', ''),
    ('bv5', 'Eget kapital per aktie fem räkenskapsår tillbaka', 'BOOK_VAL_PER_SH', 'EQY_FUND_RELATIVE_PERIOD', '-5FY'),
    ('dy', 'Direktavkastning, tolv månader, %', 'EQY_DVD_YLD_12M', '', ''),
    ('tier1', 'Primärkapitalrelation (banker), %', 'BS_TIER1_CAP_RATIO', '', ''),
    ('npl', 'Problemlån / utlåning (banker), %', 'NPLS_TO_TOTAL_LOANS', '', ''),
]
FIN_FALT_RAD = 68          # finansfälten i bladet Fält: rubrik på raden före testbolaget, testbolaget på raden före
FIN_START_RAD = 86         # avsnittet Finans och fastigheter i bladet Start


def finanspoang(wb, gul):
    """Poäng för finans och fastigheter .
    Bolagen delas i fyra grupper – Bank, Försäkring, Övrig finans, Fastigheter – och får Kvalitet, Värdering och Tillväxt
    ur egna mått, rangordnade inom gruppen; Samlat räknas som för alla andra. Fälten hämtas bara för de två sektorerna.
    Skuld-, resultatkvalitets- och lånad tillväxt-flaggorna, som bygger på EBITDA och kassaflöde, byts för grupperna.
    Gör ingenting om filen redan har kolumnerna."""
    import copy
    from openpyxl.utils import get_column_letter as L
    st, fa, da, be, ov, de = wb['Start'], wb['Fält'], wb['Data'], wb['Beräkning'], wb['Översikt'], wb['Definitioner']
    if be.cell(4, 85).value == 'grupp':
        return
    if be['CF4'].value != 'portf' or da['BF4'].value != 'ebit0' or ov['BD7'].value != 'Portfölj':
        sys.exit('Finanspoängen: bladen ser inte ut som väntat (Beräkning CF, Data BF eller Översikt BD) – inget ändrat.')

    def som(cell, forlaga):
        cell._style = copy.copy(forlaga._style)
        return cell

    # --- Fält: finansfälten under de vanliga, med eget testbolag (en bank, så att bankfälten ger svar)
    r0 = FIN_FALT_RAD
    som(fa.cell(r0 - 2, 1, 'Finans och fastigheter: hämtas bara för bolag i sektorerna Financials och Real Estate. '
                           'Fälten är inte provkörda i din Bloomberg – ger ett Inget svar, byt det i den gula cellen.'), fa['A2'])
    for c, t in enumerate(['probe_fin', 'Testbolag för finansfälten (hel ticker)', 'JPM US Equity'], 1):
        som(fa.cell(r0 - 1, c, t), fa.cell(63, c))
    for n, (k, vad, falt, o, v) in enumerate(FINANSFALT):
        r = r0 + n
        for c, t in enumerate([k, vad, falt, o or None, v or None, 'Nej',
                               f'=IF($C{r}="","",IFERROR(IF($D{r}="",_xll.BDP($C${r0 - 1},$C{r}),_xll.BDP($C${r0 - 1},$C{r},$D{r},$E{r})),""))',
                               f'=IF($C{r}="","Inget fält",IF($G{r}="","Väntar eller tomt",IF(LEFT($G{r}&"",1)="#","Inget svar","OK")))'], 1):
            som(fa.cell(r, c, t), fa.cell(46, c))
    fr1 = r0 + len(FINANSFALT) - 1
    frad = {k: r0 + n for n, (k, *_r) in enumerate(FINANSFALT)}

    # --- Data: en kolumn per finansfält efter BF, hämtad bara för de två sektorerna
    dk = {}
    for n, (k, vad, *_r) in enumerate(FINANSFALT):
        c, fr = 59 + n, frad[k]
        dk[k] = L(c)
        som(da.cell(4, c, k), da['BF4']), som(da.cell(5, c, vad), da['BF5'])
        da.column_dimensions[L(c)].width = da.column_dimensions['BF'].width
        for r in range(6, 1006):
            som(da.cell(r, c, f'=IF(OR($B{r}="",Fält!$C${fr}="",AND($E{r}<>"Financials",$E{r}<>"Real Estate")),"",'
                              f'IFERROR(IF(Fält!$D${fr}="",_xll.BDP($B{r},Fält!$C${fr}),_xll.BDP($B{r},Fält!$C${fr},Fält!$D${fr},Fält!$E${fr})),""))'),
                da.cell(r, 58))
    d_slut = L(58 + len(FINANSFALT))

    # --- Start: inställningar och läge
    s0 = FIN_START_RAD
    som(st.cell(s0, 2, 'Finans och fastigheter'), st['B49'])
    rader = [
        ('Bank: flagga primärkapitalrelation under', 0.12, 'Flaggan Skuld för banker. Ett antagande som utgångspunkt, inte ett myndighetskrav – ändra till din egen gräns.', True),
        ('Fastigheter: flagga belåning över (nettoskuld / tillgångar)', 0.55, 'Flaggan Skuld för fastighetsbolag, i stället för nettoskuld/EBITDA. Ett antagande som utgångspunkt.', True),
        ('Fastigheter: flagga räntetäckning under', 2, 'Flaggan Skuld för fastighetsbolag. Ett antagande som utgångspunkt.', True),
        ('Finans- och fastighetsbolag i listan', '=COUNTIF(Beräkning!$CG$6:$CG$1005,"?*")', 'Bank, Försäkring, Övrig finans och Fastigheter – gruppen står i Översikt.', False),
        ('… med samlad poäng', '=COUNTIFS(Beräkning!$CG$6:$CG$1005,"?*",Beräkning!$BT$6:$BT$1005,"<1E+300")', 'Kräver Ja på raden Poängsätt finans och fastigheter ovan och svar på finansfälten.', False),
        ('Finansfält utan svar (rätta i Fält)', f'=COUNTIF(Fält!$H${r0}:$H${fr1},"Inget svar")', 'Fältnamn som din Bloomberg inte känner – byt dem i den gula cellen i Fält.', False),
        ('Finansfält: celler som väntar på Bloomberg', f'=COUNTIF(Data!${L(59)}$6:${d_slut}$1005,"*Requesting*")', 'Ska vara 0 innan filen sparas.', False),
    ]
    for n, (namn, varde, forkl, inmat) in enumerate(rader, 1):
        som(st.cell(s0 + n, 2, namn), st['B26' if inmat else 'B51'])
        som(st.cell(s0 + n, 4, varde), st['D26' if inmat else 'D51'])
        som(st.cell(s0 + n, 5, forkl), st['E26'])
    st.cell(s0 + 1, 4).number_format = st.cell(s0 + 2, 4).number_format = '0%'
    t1, ltv_g, ic_g, vant = (f'Start!$D${s0 + n}' for n in (1, 2, 3, 7))
    st['D31'] = 'Ja'
    st['E31'] = ('Med Ja får banker, försäkring, övrig finans och fastigheter poäng ur egna mått (avkastning på eget kapital, kurs mot eget kapital, '
                 'belåning med flera – se Definitioner), rangordnade inom den egna gruppen. Med Nej får de inga poäng, som förut.')
    gammal = str(st['D50'].value or '')
    if gammal.startswith('=') and 'finansfälten' not in gammal:
        st['D50'] = f'=IF({vant[6:]}>0,"Vänta – finansfälten hämtar fortfarande",{gammal[1:]})'

    # --- Beräkning: grupp, mått, platser inom gruppen, poäng
    kolumner, bk = [], {}

    def ny(nyckel, rubrik, formel):
        bk[nyckel] = L(85 + len(kolumner))
        kolumner.append((nyckel, rubrik, formel))

    def D(k):
        return f'Data!${dk[k]}{{r}}'

    def B(k):
        return f'${bk[k]}{{r}}'

    def plats(nyckel, matt, rubrik):
        x, g = (bk[matt] if matt in bk else matt), bk['grupp']
        o_g, o_x = f'${g}$6:${g}$1005', f'${x}$6:${x}$1005'
        ny(nyckel, rubrik,
           f'=IFERROR(IF(AND(${g}{{r}}<>"",ISNUMBER(${x}{{r}})),IF(COUNTIFS({o_g},${g}{{r}},{o_x},"<1E+300")>=Start!$D$35,'
           f'(COUNTIFS({o_g},${g}{{r}},{o_x},"<"&${x}{{r}})+0.5*(COUNTIFS({o_g},${g}{{r}},{o_x},${x}{{r}})-1))/MAX(1,COUNTIFS({o_g},${g}{{r}},{o_x},"<1E+300")-1),'
           f'(COUNTIFS({o_g},"?*",{o_x},"<"&${x}{{r}})+0.5*(COUNTIFS({o_g},"?*",{o_x},${x}{{r}})-1))/MAX(1,COUNTIFS({o_g},"?*",{o_x},"<1E+300")-1))*100,""),"")')

    ny('grupp', 'Grupp (finans och fastigheter)',
       '=IF($B{r}="","",IF($F{r}="Real Estate","Fastigheter",IF($F{r}="Financials",IF(ISNUMBER(SEARCH("Insurance",Data!$F{r}&"")),"Försäkring",'
       'IF(OR(ISNUMBER(SEARCH("Bank",Data!$F{r}&"")),ISNUMBER(SEARCH("Thrift",Data!$F{r}&"")),ISNUMBER(SEARCH("Consumer Finance",Data!$F{r}&"")),'
       'ISNUMBER(SEARCH("Mortgage",Data!$F{r}&""))),"Bank","Övrig finans")),"")))')
    roe_alla = ','.join(D(k) for k in ('roe', 'roe1', 'roe2', 'roe3', 'roe4'))
    ny('roe', 'Avkastning på eget kapital', f'=IFERROR(IF(ISNUMBER({D("roe")}),{D("roe")}/100,""),"")')
    ny('roe5', 'Avkastning på eget kapital, snitt 5 år', f'=IFERROR(IF(COUNT({roe_alla})>=3,AVERAGE({roe_alla})/100,""),"")')
    ny('roemin', 'Avkastning på eget kapital, lägst 5 år', f'=IFERROR(IF(COUNT({roe_alla})>=3,MIN({roe_alla})/100,""),"")')
    ny('pb', 'Kurs / eget kapital (materiellt för banker)',
       f'=IFERROR(IF(AND({B("grupp")}="Bank",ISNUMBER({D("ptbv")}),{D("ptbv")}>0),{D("ptbv")},IF(AND(ISNUMBER({D("pb")}),{D("pb")}>0),{D("pb")},"")),"")')
    ny('nyield', 'Snittavkastning / kurs mot eget kapital', f'=IFERROR(IF(AND(ISNUMBER({B("roe5")}),ISNUMBER({B("pb")})),{B("roe5")}/{B("pb")},""),"")')
    ny('ey', 'Vinst / kurs på estimat', '=IFERROR(IF(AND({g}<>"",ISNUMBER(Data!$X{r}),Data!$X{r}>0),1/Data!$X{r},""),"")'.replace('{g}', B('grupp')))
    ny('eyt', 'Vinst / börsvärde, 12 mån', '=IFERROR(IF(AND({g}<>"",ISNUMBER(Data!$AI{r}),ISNUMBER(Data!$J{r}),Data!$J{r}>0),Data!$AI{r}/Data!$J{r},""),"")'.replace('{g}', B('grupp')))
    ny('dy', 'Direktavkastning', f'=IFERROR(IF(ISNUMBER({D("dy")}),{D("dy")}/100,""),"")')
    ny('bvg', 'Eget kapital per aktie, per år 5 år',
       f'=IFERROR(IF(AND(ISNUMBER({D("bv0")}),ISNUMBER({D("bv5")})),IF(AND({D("bv0")}>0,{D("bv5")}>0),({D("bv0")}/{D("bv5")})^(1/5)-1,""),""),"")')
    ny('navret', 'Eget kapital per aktie per år plus direktavkastning',
       f'=IFERROR(IF(ISNUMBER({B("bvg")}),{B("bvg")}+IF(ISNUMBER({B("dy")}),{B("dy")},0),""),"")')
    ny('tier1', 'Primärkapitalrelation', f'=IFERROR(IF(AND({B("grupp")}="Bank",ISNUMBER({D("tier1")})),{D("tier1")}/100,""),"")')
    ny('npl', 'Problemlån / utlåning', f'=IFERROR(IF(AND({B("grupp")}="Bank",ISNUMBER({D("npl")})),{D("npl")}/100,""),"")')
    ny('nplneg', 'Problemlån, omvänt', f'=IF(ISNUMBER({B("npl")}),-{B("npl")},"")')
    fast = B('grupp') + '="Fastigheter"'
    ny('ebas', 'EBITDA / tillgångar (fastigheter)',
       f'=IFERROR(IF(AND({fast},ISNUMBER(Data!$AG{{r}}),ISNUMBER(Data!$AL{{r}}),Data!$AL{{r}}>0),Data!$AG{{r}}/Data!$AL{{r}},""),"")')
    ny('ltv', 'Nettoskuld / tillgångar (fastigheter)',
       f'=IFERROR(IF(AND({fast},ISNUMBER(Data!$AM{{r}}),ISNUMBER(Data!$AL{{r}}),Data!$AL{{r}}>0),Data!$AM{{r}}/Data!$AL{{r}},""),"")')
    ny('ltvneg', 'Belåning, omvänt', f'=IF(ISNUMBER({B("ltv")}),-{B("ltv")},"")')
    ny('ebev', 'EBITDA / EV (fastigheter)',
       f'=IFERROR(IF(AND({fast},ISNUMBER(Data!$AG{{r}}),ISNUMBER($K{{r}}),$K{{r}}>0),Data!$AG{{r}}/$K{{r}},""),"")')
    ny('by', 'Eget kapital / kurs (fastigheter)', f'=IFERROR(IF(AND({fast},ISNUMBER({B("pb")})),1/{B("pb")},""),"")')
    for nyckel, matt in (('roe5', 'roe5'), ('roemin', 'roemin'), ('npl', 'nplneg'), ('nyield', 'nyield'), ('ey', 'ey'), ('eyt', 'eyt'),
                         ('navret', 'navret'), ('g5', 'AJ'), ('ebas', 'ebas'), ('ltv', 'ltvneg'), ('icov', 'AP'), ('ebev', 'ebev'), ('by', 'by')):
        plats('pf_' + nyckel, matt, 'Plats i gruppen: ' + nyckel)

    def medel(minst, *ks):
        a = ','.join(B('pf_' + k) for k in ks)
        return f'IF(COUNT({a})>={minst},AVERAGE({a}),"")'
    g = B('grupp')
    ny('fq', 'Kvalitet, finans och fastigheter',
       f'=IF({g}="Fastigheter",{medel(2, "ebas", "ltv", "icov")},IF({g}="Bank",{medel(2, "roe5", "roemin", "npl")},IF({g}<>"",{medel(2, "roe5", "roemin")},"")))')
    ny('fv', 'Värdering, finans och fastigheter',
       f'=IF({g}="Fastigheter",{medel(1, "by", "ebev")},IF(OR({g}="Bank",{g}="Försäkring"),{medel(1, "nyield", "ey")},IF({g}<>"",{medel(1, "ey", "eyt")},"")))')
    ny('fg', 'Tillväxt, finans och fastigheter',
       f'=IF({g}="Övrig finans",{medel(1, "g5", "navret")},IF({g}<>"",{medel(1, "navret")},""))')
    for n, (nyckel, rubrik, _f) in enumerate(kolumner):
        c = 85 + n
        som(be.cell(4, c, nyckel), be['CF4']), som(be.cell(5, c, rubrik), be['CF5'])
        be.column_dimensions[L(c)].width = 13
    procent = {'roe', 'roe5', 'roemin', 'nyield', 'ey', 'eyt', 'dy', 'bvg', 'navret', 'tier1', 'npl', 'ebas', 'ltv', 'ebev', 'by'}
    gamla = {67: ('fq', 'COUNT($BC{r},$BD{r},$BE{r})>=2,AVERAGE($BC{r},$BD{r},$BE{r})'),
             68: ('fv', 'COUNT($BF{r},$BG{r})>=1,AVERAGE($BF{r},$BG{r})'),
             71: ('fg', 'COUNT($BH{r},$BI{r})>=1,AVERAGE($BH{r},$BI{r})')}
    fore, efter = '=IF($B{r}="","",IF(IFERROR(', ',FALSE),1,0))'
    for r in range(6, 1006):
        for n, (nyckel, _rub, formel) in enumerate(kolumner):
            som(be.cell(r, 85 + n, formel.replace('{r}', str(r))), be.cell(r, 12 if nyckel in procent else (4 if nyckel == 'grupp' else (29 if nyckel == 'pb' else 55))))
        for c, (k, vanlig) in gamla.items():
            vantad = f'=IF(AND(Start!$D$31<>"Ja",OR($F{r}="Financials",$F{r}="Real Estate")),"",IF({vanlig.replace("{r}", str(r))},""))'
            if be.cell(r, c).value != vantad:
                sys.exit(f'Finanspoängen: formeln i Beräkning {L(c)}{r} är inte den väntade – inget ändrat.')
            be.cell(r, c).value = (f'=IF(OR($F{r}="Financials",$F{r}="Real Estate"),IF(Start!$D$31="Ja",${bk[k]}{r},""),'
                                   f'IF({vanlig.replace("{r}", str(r))},""))')
        # flaggorna: skuld per grupp; resultatkvalitet och lånad tillväxt gäller inte banker och försäkring
        villkor = {}
        for c in (74, 76, 77):
            f, a, o = str(be.cell(r, c).value or ''), fore.replace('{r}', str(r)), efter
            if not (f.startswith(a) and f.endswith(o)):
                sys.exit(f'Finanspoängen: flaggan i Beräkning {L(c)}{r} är inte den väntade – inget ändrat.')
            villkor[c] = f[len(a):-len(o)]
        gr, t, l = f'${bk["grupp"]}{r}', f'${bk["tier1"]}{r}', f'${bk["ltv"]}{r}'
        be.cell(r, 74).value = (f'{fore.replace("{r}", str(r))}IF({gr}="Bank",AND(ISNUMBER({t}),{t}<{t1}),IF(OR({gr}="Försäkring",{gr}="Övrig finans"),FALSE,'
                                f'IF({gr}="Fastigheter",OR(AND(ISNUMBER({l}),{l}>{ltv_g}),AND(ISNUMBER($AP{r}),$AP{r}<{ic_g})),{villkor[74]}))){efter}')
        for c in (76, 77):
            be.cell(r, c).value = f'{fore.replace("{r}", str(r))}AND({gr}<>"Bank",{gr}<>"Försäkring",{villkor[c]}){efter}'

    # --- Översikt: gruppen och nyckeltalen sist
    visa = [('grupp', 'Grupp (finans och fastigheter)', 4, 16), ('roe', 'Avkastning på eget kapital', 23, 11), ('roe5', 'Avkastning på eget kapital, snitt 5 år', 23, 13),
            ('roemin', 'Avkastning på eget kapital, lägst 5 år', 23, 13), ('pb', 'Kurs / eget kapital (materiellt för banker)', 32, 12),
            ('ey', 'Vinst / kurs på estimat', 23, 10), ('dy', 'Direktavkastning', 23, 11), ('bvg', 'Eget kapital per aktie, per år 5 år', 23, 13),
            ('tier1', 'Primärkapitalrelation (banker)', 23, 12), ('npl', 'Problemlån / utlåning (banker)', 23, 12),
            ('ltv', 'Nettoskuld / tillgångar (fastigheter)', 23, 12), ('ebas', 'EBITDA / tillgångar (fastigheter)', 23, 12)]
    for n, (k, rubrik, forlaga, bredd) in enumerate(visa):
        c = 57 + n
        som(ov.cell(6, c, 'Finans och fastigheter' if n == 0 else None), ov['BD6'])
        som(ov.cell(7, c, rubrik), ov['BD7'])
        ov.column_dimensions[L(c)].width = bredd
        for r in range(8, 1008):
            som(ov.cell(r, c, f'=IFERROR(INDEX(Beräkning!${bk[k]}$6:${bk[k]}$1005,$A{r}),"")'), ov.cell(r, forlaga))
    if ov.auto_filter.ref:
        ov.auto_filter.ref = f'A7:{L(56 + len(visa))}1007'

    # --- Definitioner
    rad = de.max_row + 1
    for namn, hur, varfor in [
        ('Grupp (finans och fastigheter)', 'Fastigheter: sektorn Real Estate. Försäkring, Bank (banker, konsumentkredit, bolåneinstitut) och Övrig finans (börser, kapitalförvaltare, betalbolag med flera) ur GICS-branschen i sektorn Financials.',
         'ROIC och EV-multiplarna säger inget om bolag vars råvara är pengar eller fastigheter. De mäts därför med egna mått, mot den egna gruppen.'),
        ('Poängen för finans och fastigheter', 'Platsen räknas inom gruppen (har gruppen färre bolag än gränsen i Start: mot alla finans- och fastighetsbolag). '
         'Kvalitet – Bank: avkastning på eget kapital i snitt och som lägst över fem år, och problemlån (lågt är bra). Försäkring och Övrig finans: avkastning på eget kapital i snitt och som lägst. '
         'Fastigheter: EBITDA / tillgångar, belåning (lågt är bra) och räntetäckning. '
         'Värdering – Bank och Försäkring: snittavkastningen delad med kurs mot eget kapital, och vinst / kurs på estimat. Övrig finans: vinst / kurs på estimat och på tolv månader. '
         'Fastigheter: eget kapital / kurs och EBITDA / EV. '
         'Tillväxt – eget kapital per aktie per år över fem år plus direktavkastning; Övrig finans också försäljningstillväxt. Samlat räknas som för övriga bolag.',
         'Det dåliga året väger tungt i de här sektorerna, därför lägsta året i kvaliteten. Kurs mot eget kapital ska ses mot avkastningen: en bank till 0,8 gånger med 6 % avkastning är inte billigare än en till 1,5 gånger med 15 %.'),
        ('Avkastning på eget kapital', 'Bloombergs avkastning på eget kapital: senaste värdet, och snitt och lägsta över senaste värdet och fyra räkenskapsår bakåt (minst tre värden).', 'Motsvarar ROIC för bolag där skulden är en del av rörelsen.'),
        ('Kurs / eget kapital', 'Kurs mot eget kapital per aktie; för banker mot materiellt eget kapital när det finns. För fastighetsbolag en uppskattning av kurs mot substansvärde – den stämmer när fastigheterna redovisas till verkligt värde (IFRS), inte för amerikanska REIT:ar som redovisar till anskaffningsvärde.', 'Det vanliga värderingsmåttet i sektorerna.'),
        ('Eget kapital per aktie, per år 5 år', 'Årlig tillväxt i eget kapital per aktie mellan fem räkenskapsår tillbaka och det senaste. I poängen läggs direktavkastningen till.', 'Det ägaren fått: tillväxt i substansen plus det som delats ut.'),
        ('Primärkapitalrelation och problemlån (banker)', 'Bloombergs primärkapitalrelation och problemlån i förhållande till utlåningen.', 'Bankens buffert och kreditkvalitet. Låg primärkapitalrelation ger flaggan Skuld (gränsen står i Start).'),
        ('Nettoskuld / tillgångar och EBITDA / tillgångar (fastigheter)', 'Nettoskuld respektive EBITDA senaste tolv månaderna delat med totala tillgångar – uppskattningar av belåningsgrad och direktavkastning på fastigheterna.', 'Hög belåning eller låg räntetäckning ger flaggan Skuld för fastighetsbolag, i stället för nettoskuld/EBITDA (gränserna står i Start).'),
        ('Flaggorna för finans och fastigheter', 'Skuld: banker på primärkapitalrelationen, fastigheter på belåning och räntetäckning; försäkring och övrig finans får den inte. Resultatkvalitet och Lånad tillväxt gäller inte banker och försäkring.', 'Flaggorna bygger annars på EBITDA och kassaflöde från rörelsen, som inte betyder samma sak i en bank eller ett försäkringsbolag.'),
    ]:
        for c, txt in enumerate([namn, hur, varfor], 1):
            som(de.cell(rad, c, txt), de.cell(rad - 1, c))
        rad += 1


# ---------------------------------------------------------------- import
def tal(v):
    if isinstance(v, bool) or v is None:
        return None
    if isinstance(v, (int, float)):
        return None if v != v else round(float(v), 6)
    return None


def dag(v):
    if isinstance(v, dt.datetime):
        return v.date().isoformat()
    if isinstance(v, dt.date):
        return v.isoformat()
    if isinstance(v, (int, float)) and 20000 < v < 80000:   # Excels dagnummer
        return (dt.date(1899, 12, 30) + dt.timedelta(days=int(v))).isoformat()
    m = re.match(r'(\d{4})-(\d{2})-(\d{2})', str(v or ''))
    return m.group(0) if m else None


def varde(v):
    """Ett cellvärde som det ska sparas: tal, datum eller text – aldrig Bloombergs väntan eller fel."""
    if v is None or (isinstance(v, str) and (not v.strip() or v.strip().startswith('#') or 'Requesting' in v)):
        return None
    if isinstance(v, (dt.datetime, dt.date)):
        return dag(v)
    if isinstance(v, (int, float)):
        return tal(v)
    return str(v).strip()


def las_blad(wb, namn, max_rad, max_kol=None):
    if namn not in wb.sheetnames:
        return []
    return [list(r) for r in wb[namn].iter_rows(min_row=1, max_row=max_rad, max_col=max_kol, values_only=True)]


def skriv(namn, data):
    UT.mkdir(parents=True, exist_ok=True)
    (UT / namn).write_text(yaml.safe_dump(data, allow_unicode=True, sort_keys=False, width=4000, default_flow_style=None), encoding='utf-8')


def las_gammal(namn):
    p = UT / namn
    return (yaml.safe_load(p.read_text(encoding='utf-8')) or {}) if p.exists() else {}


def importera(fil, andrad=None):
    import openpyxl
    wb = openpyxl.load_workbook(fil, data_only=True, read_only=True)
    if MB not in wb.sheetnames or NU not in wb.sheetnames:
        print('Filen har inga datablad (Mina bolag, D Nuläge) – inget läst.')
        return 2
    nu_tid = dt.datetime.now(dt.timezone(dt.timedelta(hours=1))).replace(microsecond=0).isoformat()
    huvud = {'fil_andrad': andrad or None, 'last': nu_tid}
    sista = RAD0 + N1 + N2 - 1
    luckor, vantar = [], 0

    # bolagen
    mb = las_blad(wb, MB, sista, 8)
    bolag = {}   # rad -> (id, ticker, namn, grupp, nivå)
    utan_svar = []
    for r in range(RAD0 - 1, len(mb)):
        t, i, namn, grupp, niva, bnamn = (mb[r] + [None] * 8)[1:7]
        if not t:
            continue
        i = str(i) if i else re.sub(r'[^a-z0-9]+', '-', str(t).rsplit(' ', 1)[0].lower()).strip('-')
        bolag[r + 1] = (i, str(t), str(namn or ''), str(grupp or ''), int(niva or 2))
        if varde(bnamn) is None:
            utan_svar.append(i)

    # nuläget
    nu = las_blad(wb, NU, sista)
    ks = [k for k in (nu[3][3:] if len(nu) > 3 else []) if k]
    ut_nu, fyllda = {}, 0
    for rad, (i, t, namn, grupp, niva) in bolag.items():
        rv = nu[rad - 1] if rad - 1 < len(nu) else []
        d = {'ticker': t, 'namn': namn, 'grupp': grupp}
        for n, k in enumerate(ks):
            v = rv[3 + n] if 3 + n < len(rv) else None
            if isinstance(v, str) and 'Requesting' in v:
                vantar += 1
            v = varde(v)
            if v is not None and k != 'name':
                d[k] = v
                fyllda += 1
        ut_nu[i] = d
    har_kurs = sum(1 for d in ut_nu.values() if 'px' in d)
    if har_kurs < max(5, len(bolag) // 4):
        luckor.append(f'nuläget: bara {har_kurs} av {len(bolag)} bolag har kurs – filen är inte uppdaterad i Bloomberg eller sparades för tidigt; det som fanns behålls')
    else:
        skriv('nulage.yaml', {**huvud, 'bolag': ut_nu})

    # fundamenta
    fu = las_blad(wb, FU, RAD0 + N1 - 1)
    ut_fu = {}
    if len(fu) > 4:
        hk, hp = fu[2], fu[3]
        for rad, (i, t, namn, grupp, niva) in bolag.items():
            if niva != 1 or rad - 1 >= len(fu):
                continue
            rv, d = fu[rad - 1], {}
            for c in range(3, len(hk)):
                if not hk[c] or hp[c] not in PERIODER:
                    continue
                v = varde(rv[c] if c < len(rv) else None)
                d.setdefault(str(hk[c]), [None] * len(PERIODER))[PERIODER.index(hp[c])] = v
            if any(v is not None for k, l in d.items() if k != 'period' for v in l):
                ut_fu[i] = {'valuta': ut_nu.get(i, {}).get('fccy'), **d}
    if ut_fu:
        skriv('fundamenta.yaml', {**huvud, 'perioder': PERIODER, 'bolag': ut_fu})
    else:
        luckor.append('fundamenta: inga värden i filen (historiken avstängd eller inte hämtad) – det som fanns behålls')

    # blocken
    def block(namn, antal, bredd, rader, nycklar_, par=True):
        b = las_blad(wb, namn, BLOCKRAD + rader)
        ut = {}
        if len(b) < BLOCKRAD:
            return ut
        for j in range(antal):
            rad, c0 = RAD0 + j, BLOCK0 - 1 + j * bredd
            if rad not in bolag:
                continue
            i = bolag[rad][0]
            if par:
                d = {}
                for n, k in enumerate(nycklar_):
                    serie = []
                    for r in range(BLOCKRAD - 1, len(b)):
                        rv = b[r]
                        dd, v = (dag(rv[c0 + 2 * n]) if c0 + 2 * n < len(rv) else None), (tal(rv[c0 + 2 * n + 1]) if c0 + 2 * n + 1 < len(rv) else None)
                        if dd and v is not None:
                            serie.append([dd, v])
                    if serie:
                        d[k] = serie
                if d:
                    ut[i] = d
            else:
                rader_ = []
                for r in range(BLOCKRAD - 1, len(b)):
                    rv = [varde(x) for x in b[r][c0:c0 + bredd - 1]] if c0 < len(b[r]) else []
                    if any(x is not None for x in rv):
                        rader_.append(rv)
                if rader_:
                    ut[i] = rader_
        return ut

    ut_va = block(VA, N1, 2 * len(nycklar('va')) + 1, VA_RADER, nycklar('va'))
    if ut_va:
        skriv('vardering.yaml', {**huvud, 'bolag': ut_va})
    else:
        luckor.append('värderingshistoriken: inga värden i filen – det som fanns behålls')
    ut_kh = {i: d['px'] for i, d in block(KH, N1 + N2, 3, KH_RADER, ['px']).items()}
    if ut_kh:
        skriv('kurshistorik.yaml', {**huvud, 'valutor': {i: ut_nu.get(i, {}).get('ccy') for i in ut_kh}, 'bolag': ut_kh})
    else:
        luckor.append('kurshistoriken: inga värden i filen – det som fanns behålls')
    ut_ru = block(RU, N1, RU_BREDD, RU_RADER, [], par=False)
    if ut_ru:
        skriv('rapportutfall.yaml', {**huvud, 'bolag': ut_ru})

    # fälten utan svar
    bfb = las_blad(wb, BF, BF_RAD0 + len(FALT) + 20, 9)
    falt_fel = [f'{r[0]} ({r[2]})' for r in bfb[BF_RAD0 - 1:] if r and r[0] and str(r[7] or '') == 'Inget svar']

    # kurserna som saknas på sajten
    fyllt = fyll_kurser(ut_kh, ut_nu, (andrad or dt.date.today().isoformat())[:10]) if ut_kh else {}

    pa_sajten = {x[0] for x in universum()}
    saknas = sorted(pa_sajten - {v[0] for v in bolag.values()})
    if vantar:
        luckor.append(f'{vantar} celler i nuläget väntade på Bloomberg när filen sparades')
    status = {**huvud, 'bolag': len(bolag), 'med_kurs': har_kurs, 'fundamenta': len(ut_fu), 'vardering': len(ut_va),
              'kurshistorik': len(ut_kh), 'rapportutfall': len(ut_ru),
              'kurser_ifyllda': sum(len(v) for v in fyllt.values()), 'kursfiler': sorted(fyllt),
              'kurser_avviker': list(AVVIKER), 'tickrar_utan_svar': utan_svar, 'falt_utan_svar': falt_fel, 'saknas_i_filen': saknas, 'luckor': luckor or None}
    skriv_saknade(saknade_bolag(wb), fil_andrad=andrad)
    skriv('status.yaml', status)
    print(yaml.safe_dump(status, allow_unicode=True, sort_keys=False, width=200))
    return 0


SAKNADE = ROT / 'public' / 'filer' / 'screenfilen-saknade-bolag.xlsx'


def saknade_bolag(wb):
    """Bolagen på sajten som inte står i Mina bolag: [(ticker, id, namn, grupp, nivå)] – samma urval som lagg-till."""
    rader = las_blad(wb, MB, RAD0 + N1 + N2 - 1, 8)[RAD0 - 1:] if MB in wb.sheetnames else []
    har_id = {str(r[2]) for r in rader if r[1] and r[2]}
    har_tk = {str(r[1]).strip().upper() for r in rader if r[1]}
    return [(t, i, namn, grupp, niva) for i, namn, t, grupp, niva in universum()
            if i not in har_id and not (t and t.strip().upper() in har_tk)]


def skriv_saknade(bolag, ut=None, fil_andrad=None):
    """Reservlistan som Excel: bolagen som saknas i Mina bolag, i bladets kolumnordning (B–E) så att raderna går att
    klistra in på tomma gula rader. Skrivs bara om när listan ändrats, så att filen inte ändras varje morgon."""
    import openpyxl
    from openpyxl.styles import Font, PatternFill, Alignment
    ut = Path(ut) if ut else SAKNADE
    rader = [[t, i, namn, grupp, f'Rad {RAD0}–{RAD0 + N1 - 1}' if niva == 1 else f'Rad {RAD0 + N1}–{RAD0 + N1 + N2 - 1}',
              '' if t else 'Ticker saknas – slå upp Bloomberg-tickern'] for t, i, namn, grupp, niva in bolag]
    if ut.exists():
        try:
            gb = openpyxl.load_workbook(ut, read_only=True)
            gamla = [[('' if v is None else v) for v in r] for r in gb.worksheets[0].iter_rows(min_row=6, max_col=6, values_only=True)]
            gb.close()
            if [r for r in gamla if any(r)] == rader:
                return False
        except Exception:
            pass
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = 'Saknas i screenfilen'
    ws['A1'] = 'Bolag på sajten som saknas i bladet Mina bolag i datafilen (Mina_bolag_Bloomberg.xlsx)'
    ws['A1'].font = Font(bold=True, size=13)
    ws['A2'] = (f'{len(rader)} bolag saknas' if rader else 'Inget bolag saknas') + f' · screenfilen sparad {str(fil_andrad or "okänt")[:10]}'
    ws['A3'] = ('Lägg till för hand: markera kolumnerna A–D på raderna nedan, kopiera, och klistra in som värden i kolumn B–E '
                'på tomma gula rader i Mina bolag – i det radintervall kolumn E anger. Bloomberg hämtar datan när filen räknas om.')
    ws['A3'].alignment = Alignment(wrap_text=True, vertical='top')
    ws.merge_cells('A3:F3')
    ws.row_dimensions[3].height = 46
    for k, rubrik in enumerate(['Ticker (B)', 'Id på sajten (C)', 'Namn (D)', 'Grupp (E)', 'Läggs i', 'Anmärkning'], 1):
        c = ws.cell(row=5, column=k, value=rubrik)
        c.font = Font(bold=True, color='FFFFFF')
        c.fill = PatternFill('solid', start_color='1F3864')
    for r in rader:
        ws.append(r)
    for bokstav, bredd in zip('ABCDEF', (22, 26, 36, 14, 14, 44)):
        ws.column_dimensions[bokstav].width = bredd
    ws.freeze_panes = 'A6'
    ut.parent.mkdir(parents=True, exist_ok=True)
    wb.save(ut)
    return True


AVVIKER = []   # bolag vars kurs i filen avviker för mycket från sajtens – tickern är troligen fel


def fyll_kurser(historik, nulage, fore):
    """Kurserna Börsdata och Yahoo inte lämnat: fylls i ur filens kurshistorik, bara där posten saknas – inget skrivs över.
    Dagen filen sparades och senare tas inte med (fore): kursen den dagen kan vara mitt i handeln."""
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from kurser_borsdata import skriv_kursfil, runda
    innehav = set()
    for f in sorted(p.stem for p in (ROT / 'portfolj').glob('*.yaml') if not p.name.startswith(('_', '.'))):
        innehav |= {x['id'] for x in yaml.safe_load((ROT / 'portfolj' / f'{f}.yaml').read_text(encoding='utf-8')).get('innehav') or []}
    per_dag = {}
    for i, serie in historik.items():
        if i not in innehav:
            continue
        val = str(nulage.get(i, {}).get('ccy') or '')
        if not val:
            continue
        for d, v in serie:
            if d >= fore:
                continue
            per_dag.setdefault(d, {})[i] = (v, 'GBX' if val in ('GBp', 'GBX') else val.upper())
    ut = {}
    # Skydd mot en felaktig ticker: en kurs som avviker mer än 40 % från bolagets senast kända kurs på sajten fylls inte i.
    filer = sorted((ROT / 'kurser').glob('20??-??-??.yaml'))
    kanda = {}   # id -> [(dag, kurs)]
    for kp in filer[-80:]:
        ky = yaml.safe_load(kp.read_text(encoding='utf-8')) or {}
        for i, v in (ky.get('kurser') or {}).items():
            k = v.get('kurs') if isinstance(v, dict) else v
            if isinstance(k, (int, float)):
                kanda.setdefault(i, []).append((kp.stem, float(k)))
    AVVIKER.clear()
    for d, poster in sorted(per_dag.items()):
        p = ROT / 'kurser' / f'{d}.yaml'
        if not p.exists():
            continue
        y = yaml.safe_load(p.read_text(encoding='utf-8')) or {}
        kurser, nya = dict(y.get('kurser') or {}), []
        for i, (v, val) in sorted(poster.items()):
            if i in kurser:
                continue
            fore_ = [k for dd, k in kanda.get(i, []) if dd < d]
            if fore_ and not (0.6 <= v / fore_[-1] <= 1.4):
                if i not in AVVIKER:
                    AVVIKER.append(i)
                continue
            kurser[i] = runda(v, 4) if val == 'SEK' else {'kurs': runda(v, 4), 'valuta': val}
            nya.append(i)
        if not nya:
            continue
        y['kurser'] = kurser
        y['kalla'] = (str(y.get('kalla') or '').rstrip() + f' Kompletterat ur Bloomberg (screenfilen, scripts/bloomberg.py, {dt.date.today().isoformat()}): {", ".join(nya)}.').strip()
        skriv_kursfil(p, y)
        ut[d] = nya
    return ut


def lagg_till(in_fil, ut_fil):
    """Skriver bolagen som saknas i Mina bolag på tomma rader – i filen som den är sparad. Bara det bladets celler B–E på
    de raderna ändras; alla andra blad, formler och Bloombergs sparade värden står kvar byte för byte (filen byggs inte om
    med openpyxl, som skulle tappa de sparade värdena). Excel räknar om allt när filen öppnas nästa gång."""
    import zipfile
    import openpyxl
    from lxml import etree

    wb = openpyxl.load_workbook(in_fil, data_only=True, read_only=True)
    # Sedan 5 december 2026 två filer: datafilen har Mina bolag, screenfilen Egna bolag (avknoppningarna). Filen som
    # saknar ett av bladen får bara det andra skrivet.
    if MB not in wb.sheetnames and EGNA not in wb.sheetnames:
        sys.exit('Filen har varken Mina bolag eller Egna bolag – fel fil?')
    rader = las_blad(wb, MB, RAD0 + N1 + N2 - 1, 8) if MB in wb.sheetnames else []
    wb.close()
    har_id = {str(r[2]) for r in rader[RAD0 - 1:] if r[2]}
    har_tk = {str(r[1]).strip().upper() for r in rader[RAD0 - 1:] if r[1]}
    lediga = {1: [n + 1 for n in range(RAD0 - 1, RAD0 - 1 + N1) if n < len(rader) and not rader[n][1] and not rader[n][2]],
              2: [n + 1 for n in range(RAD0 - 1 + N1, RAD0 - 1 + N1 + N2) if n < len(rader) and not rader[n][1] and not rader[n][2]]}
    nya, utan, fullt = [], [], []
    vantar_tk = {str(r[2]): n + 1 for n, r in enumerate(rader) if n >= RAD0 - 1 and r[2] and not r[1]}   # id utan ticker
    for i, namn, tk, grupp, niva in (universum() if rader else []):
        if i in vantar_tk and tk and tk.strip().upper() not in har_tk:
            nya.append((vantar_tk[i], tk, i, namn, grupp))    # tickern har blivit känd: fyll i den på bolagets rad
            har_tk.add(tk.strip().upper())
            continue
        if i in har_id:
            continue
        if not tk:
            utan.append(i)
            continue
        if tk.strip().upper() in har_tk:      # samma ticker står redan (ett bolag jag lagt till själv, eller en dubblett på sajten)
            continue
        if not lediga[niva]:
            fullt.append(i)
            continue
        nya.append((lediga[niva].pop(0), tk, i, namn, grupp))
        har_tk.add(tk.strip().upper())
    egna, egna_ut, egna_fullt = avknoppningar_egna(in_fil)
    if not nya and not egna:
        print(json.dumps({'tillagda': [], 'utan_ticker': utan, 'fullt': fullt, 'avknoppningar': [], 'avknoppningar_fullt': egna_fullt}, ensure_ascii=False))
        return 0

    NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
    RNS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
    zin = zipfile.ZipFile(in_fil)
    bok = etree.fromstring(zin.read('xl/workbook.xml'))
    rel = etree.fromstring(zin.read('xl/_rels/workbook.xml.rels'))

    def oppna_blad(namn):
        rid = next(s.get(f'{{{RNS}}}id') for s in bok.iter(f'{{{NS}}}sheet') if s.get('name') == namn)
        mal = next(r.get('Target') for r in rel if r.get('Id') == rid)
        fil = mal.lstrip('/') if mal.startswith('/') else 'xl/' + mal
        b = etree.fromstring(zin.read(fil))
        return fil, b, {int(r.get('r')): r for r in b.iter(f'{{{NS}}}row')}

    andrade = {}

    def kolnr(ref):
        n = 0
        for ch in re.match(r'[A-Z]+', ref).group(0):
            n = n * 26 + ord(ch) - 64
        return n

    def skriv(bladnamn, rader):
        """rader: [(rad, {kolumnbokstav: text eller None})] – None tömmer cellen (formatet står kvar)."""
        fil, b, radnoder = oppna_blad(bladnamn)
        for rad, celler in rader:
            rn = radnoder[rad]
            for bokstav, text in celler.items():
                ref = f'{bokstav}{rad}'
                cell = next((c for c in rn if c.get('r') == ref), None)
                if cell is None:
                    if text is None:
                        continue
                    cell = etree.Element(f'{{{NS}}}c', r=ref)
                    efter = [c for c in rn if kolnr(c.get('r')) < kolnr(ref)]
                    rn.insert((list(rn).index(efter[-1]) + 1) if efter else 0, cell)
                for barn in list(cell):
                    cell.remove(barn)
                if text is None:
                    cell.attrib.pop('t', None)
                    continue
                cell.set('t', 'inlineStr')
                tt = etree.SubElement(etree.SubElement(cell, f'{{{NS}}}is'), f'{{{NS}}}t')
                tt.text = text
        andrade[fil] = etree.tostring(b, xml_declaration=True, encoding='UTF-8', standalone=True)

    if nya:
        skriv(MB, [(rad, dict(zip('BCDE', (tk, i, namn, grupp)))) for rad, tk, i, namn, grupp in nya])
    if egna:
        skriv(EGNA, [(rad, {'B': tk, 'C': kommentar}) for rad, tk, kommentar in egna])
    # Excel ska räkna om allt när filen öppnas, så att de nya raderna hämtas
    cp = bok.find(f'{{{NS}}}calcPr')
    if cp is None:
        cp = etree.SubElement(bok, f'{{{NS}}}calcPr')
    cp.set('fullCalcOnLoad', '1')
    with zipfile.ZipFile(ut_fil, 'w', zipfile.ZIP_DEFLATED) as zut:
        for info in zin.infolist():
            data = zin.read(info.filename)
            if info.filename in andrade:
                data = andrade[info.filename]
            elif info.filename == 'xl/workbook.xml':
                data = etree.tostring(bok, xml_declaration=True, encoding='UTF-8', standalone=True)
            zut.writestr(info, data)
    print(json.dumps({'tillagda': [{'rad': r, 'ticker': tk, 'id': i, 'namn': n, 'grupp': g} for r, tk, i, n, g in nya],
                      'utan_ticker': utan, 'fullt': fullt, 'avknoppningar': egna_ut, 'avknoppningar_fullt': egna_fullt}, ensure_ascii=False))
    return 0


EGNA, EGNA_RAD0, EGNA_N = 'Egna bolag', 6, 30     # screenfilens blad för bolag utöver screenerna: ticker i B, kommentar i C
AVK_MARKE = 'Avknoppning'                         # så börjar kommentaren på raderna som skrivits härifrån


def avknoppningar_vill():
    """Det som ska stå i Egna bolag ur bevakning/data/avknoppningar.yaml: [(ticker, kommentar)] – det avknoppade bolaget
    för genomförda fall, moderbolaget för aviserade."""
    try:
        d = yaml.safe_load((ROT / 'bevakning' / 'data' / 'avknoppningar.yaml').read_text(encoding='utf-8')) or {}
    except (OSError, yaml.YAMLError):
        return []
    ut = []
    for f in d.get('fall') or []:
        gen = f.get('slag') == 'genomford'
        b, m, n = (f.get('ny') if gen else f.get('moder')) or {}, f.get('moder') or {}, f.get('ny') or {}
        if not b.get('ticker'):
            continue
        nar = f"genomförd {f.get('dag')}" if gen else 'aviserad'
        vantas = '' if gen or not f.get('vantas') else f" ({str(f['vantas']).rstrip('.')})"
        ut.append((str(b['ticker']).strip(), f"{AVK_MARKE}, {nar}: {n.get('namn')} ur {m.get('namn')}{vantas}"))
    return ut


def avknoppningar_egna(fil):
    """Vad som ska ändras i bladet Egna bolag: nya avknoppningar på tomma rader, och rader härifrån (kommentaren börjar
    med Avknoppning) vars fall lämnat urvalet töms. Rader ägaren skrivit själv rörs aldrig.
    → ([(rad, ticker eller None, kommentar eller None)], [det som lagts till eller tagits bort], [tickrar utan plats])"""
    import openpyxl
    wb = openpyxl.load_workbook(fil, data_only=True, read_only=True)
    if EGNA not in wb.sheetnames:
        return [], [], []
    rader = las_blad(wb, EGNA, EGNA_RAD0 + EGNA_N - 1, 3)
    wb.close()

    def norm_tk(t):
        return re.sub(r'\s+EQUITY$', '', str(t or '').strip().upper())
    vill = avknoppningar_vill()
    vill_tk = {norm_tk(t) for t, _k in vill}
    andra, ut, lediga, har = [], [], [], set()
    for n in range(EGNA_RAD0 - 1, EGNA_RAD0 - 1 + EGNA_N):
        r = rader[n] if n < len(rader) else (None, None, None)
        tk, kom = norm_tk(r[1]), str(r[2] or '')
        if not tk:
            lediga.append(n + 1)
        elif kom.startswith(AVK_MARKE) and tk not in vill_tk:
            andra.append((n + 1, None, None))
            ut.append({'rad': n + 1, 'ticker': tk, 'borttagen': True})
            lediga.append(n + 1)
        else:
            har.add(tk)
    lediga.sort()
    fullt = []
    for t, kom in vill:
        if norm_tk(t) in har:
            continue
        if not lediga:
            fullt.append(t)
            continue
        rad = lediga.pop(0)
        andra = [a for a in andra if a[0] != rad] + [(rad, t, kom)]
        ut.append({'rad': rad, 'ticker': t, 'kommentar': kom})
        har.add(norm_tk(t))
    return andra, ut, fullt


def saknas(fil):
    import openpyxl
    wb = openpyxl.load_workbook(fil, data_only=True, read_only=True)
    har = {str(r[2]) for r in las_blad(wb, MB, RAD0 + N1 + N2 - 1, 8)[RAD0 - 1:] if r[1] and r[2]} if MB in wb.sheetnames else set()
    for i, namn, t, grupp, niva in (universum() if MB in wb.sheetnames else []):
        if i not in har:
            print(f'{i}\t{namn}\t{t}\t{grupp}')
    for x in avknoppningar_egna(fil)[1]:      # avknoppningar som ska in i (eller ut ur) bladet Egna bolag – lagg-till gör det
        print(f"avknoppning\t{x.get('kommentar') or 'lämnat urvalet'}\t{x['ticker']}\tEgna bolag")


if __name__ == '__main__':
    a = sys.argv[1:]
    if len(a) >= 4 and a[0] == 'bygg':
        bygg(a[1], a[2], a[3], a[4] if len(a) > 4 else None)
    elif len(a) == 3 and a[0] == 'bygg':
        bygg(a[1], a[2])
    elif len(a) == 4 and a[0] == 'dela':
        dela(a[1], a[2], a[3])
    elif len(a) >= 2 and a[0] == 'import':
        sys.exit(importera(a[1], a[2] if len(a) > 2 else None))
    elif len(a) == 3 and a[0] == 'lagg-till':
        sys.exit(lagg_till(a[1], a[2]))
    elif len(a) in (2, 3) and a[0] == 'saknas-lista':
        import openpyxl
        _wb = openpyxl.load_workbook(a[1], data_only=True, read_only=True)
        _b = saknade_bolag(_wb)
        skriv_saknade(_b, a[2] if len(a) == 3 else None)
        print(f'{len(_b)} bolag saknas – listan: {a[2] if len(a) == 3 else SAKNADE}')
    elif len(a) == 2 and a[0] == 'saknas':
        saknas(a[1])
    else:
        sys.exit(__doc__)
