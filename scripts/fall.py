#!/usr/bin/env python3
"""De tre fallen ur en sifferfil – räknade en gång och skrivna ut som tabell, YAML-huvud och risk/reward-graf.

Texten, tabellen, huvudet och grafen i ett analysutkast ska ha samma tal (prompter/analysutkast.md v2.0, avsnittet
Siffrorna). Därför räknas fallen på ett ställe – sifferfilens
`fall` (formen i prompter/analysutkast/gemensamt.md, samma som förstudiens) – och allt annat skrivs ut härifrån:

  python3 scripts/fall.py rakna  <siffror.json>              räknar om fallen, säger vad som inte går ihop och skriver
                                                             de härledda talen i filen (totalt, per_ar, omvardering,
                                                             varde_per_aktie, pe, ur_vinst, ur_multipel, bidrag)
  python3 scripts/fall.py tabell <siffror.json>              tabellen under Värdering och riktkurs, som Markdown
  python3 scripts/fall.py huvud  <siffror.json>              fälten kurs, valuta, horisont_ar, krav, fall, riktkurs,
                                                             bear och bull till utkastets YAML-huvud
  python3 scripts/fall.py graf   <siffror.json> <fil.png>    risk/reward-grafen med vinstens drivare (graf.riskreward)
        [--titel "…"] [--kalla "…"]
  python3 scripts/fall.py utkast <siffror.json> <utkast.md>  prövar att utkastets huvud har sifferfilens tal
  python3 scripts/fall.py rakning <siffror.json> <fil.png>    räkningen bakom de tre fallen som en tabell i bild –
        [--titel "…"] [--kalla "…"]                          vinst per aktie × P/E = kursen vid horisonten,
                                                             + utdelningar och kassa = avkastningen totalt och per år,
                                                             och värdet i dag; till sammanfattningen och mail

Formlerna är förstudiens och djupdykningens (del 4). Sedan analysutkastprompten v2.3 (ägaren 30 november 2026:
riktkursen först ur min DCF, multipeln som rimlighetskontroll, och kassaflödet fram till horisonten alltid med):
slutvärdet = kursen vid horisonten + utdelningarna + kassan vid horisonten (per aktie; `utdelning` ska stå i varje
fall, 0 när bolaget inte delar ut), avkastningen totalt = slutvärdet / kursen − 1, per år = (slutvärdet /
kursen)^(1/horisonten) − 1, omvärderingen = per år − kravet, värdet i dag = slutvärdet / (1 + kravet)^horisonten.
Riktkursen står i `fall.riktkurs`: {"grund": "min-dcf" | "enkel-dcf" | "multipel", "varde": …} – med en DCF som
grund ska basfallets värde i dag vara riktkursen, dvs. basfallets multipel vid horisonten väljs inte utan följer av
den (kurs_horisont = riktkursen × (1 + kravet)^horisonten − utdelning − kassa); med "multipel" krävs skälet i `skal`.
Basfallets `multipel.historik` ({"snitt", "lagst", "hogst"}, bolagets tio år) är rimlighetskontrollen: ligger multipeln
vid horisonten utanför intervallet krävs `multipel.forklaring`. Tabellen skriver ut vilka multiplar riktkursen
motsvarar. Avkastningen per år delas i vinsttillväxten per aktie, multipeln (P/E i dag → vid horisonten) och
utdelningarna och kassan: vinsttillväxten som den står, multipeln som resten av kursavkastningen. Vinsttillväxten räknas ur vinsten per aktie i dag
och vid horisonten, och dess delar (`bidrag`: försäljning, marginal, återköp, finansnetto och skatt) delas som i grafen
(log-uppdelning, summerar till vinsttillväxten) – tabellens rader och grafens staplar är samma tal."""
from __future__ import annotations

import json
import math
import re
import sys
from pathlib import Path

ROT = Path(__file__).resolve().parent.parent
FALLEN = (('nedsida', 'Nedsida'), ('basfall', 'Basfall'), ('uppsida', 'Uppsida'))


def v(x):
    """Talet i ett par {"v": tal, "k": källa} eller talet självt."""
    return x.get('v') if isinstance(x, dict) else x


def sv(x: float, dec: int = 0, tecken: bool = False) -> str:
    """Svenskt tal: decimalkomma, mellanslag som tusentalsavgränsare och riktigt minustecken (aldrig tankstreck)."""
    if x is None:
        return 'saknas'
    r = round(float(x), dec)
    if r == 0:
        r = 0.0
    s = f'{abs(r):,.{dec}f}'.replace(',', ' ').replace('.', ',')
    return ('−' if r < 0 else ('+' if tecken and r > 0 else '')) + s


def dec_kurs(kurs: float) -> int:
    """Decimalerna för kursen vid horisonten och värdet i dag – hela tal utom för låga kurser (som grafen)."""
    return 0 if kurs >= 20 else 2


def dec_idag(kurs: float) -> int:
    """Decimalerna för dagens kurs – som den noteras."""
    return 2 if kurs < 1000 else 0


def las(fil: str) -> dict:
    d = json.loads(Path(fil).read_text(encoding='utf-8'))
    if not isinstance(d.get('fall'), dict):
        sys.exit(f'{fil}: fältet fall saknas – de tre fallen förs in först (prompter/analysutkast/gemensamt.md)')
    return d


def rakna(d: dict) -> tuple[dict, list[str]]:
    """Räknar de härledda talen per fall och listar det som inte går ihop med det som står i filen."""
    f = d['fall']
    kurs = float(v(d['kurs']))
    h = float(f.get('horisont_ar') or 5)
    krav = f.get('krav')
    fel: list[str] = []
    if krav is None:
        fel.append('fall.krav saknas – avkastningskravet på eget kapital i procent (prompter/analysutkast.md, Siffrorna)')
        krav = 8.0
    krav = float(krav)
    ut = {}
    for nyckel, namn in FALLEN:
        c = f.get(nyckel)
        if not isinstance(c, dict) or c.get('kurs_horisont') is None:
            fel.append(f'{namn}: fallet eller kurs_horisont saknas')
            continue
        kh = float(c['kurs_horisont'])
        if c.get('utdelning') is None:
            fel.append(f'{namn}: utdelning saknas – utdelningarna per aktie under horisonten (0 när bolaget inte delar ut); kassaflödet fram till horisonten ska alltid med')
        utd, kassa = float(c.get('utdelning') or 0), float(c.get('kassa') or 0)
        slut = kh + utd + kassa
        r = {
            'kurs_horisont': kh,
            'utdelning': utd,
            'kassa': kassa,
            'slutvarde': slut,
            'totalt': (slut / kurs - 1) * 100,
            'per_ar': ((slut / kurs) ** (1 / h) - 1) * 100,
            'kurs_per_ar': ((kh / kurs) ** (1 / h) - 1) * 100,
            'varde_per_aktie': slut / (1 + krav / 100) ** h,
        }
        r['omvardering'] = r['per_ar'] - krav
        vpa = c.get('vpa') or {}
        vi, vh = vpa.get('idag'), vpa.get('horisont')
        g = c.get('vinsttillvaxt')
        if vi and vh and vi > 0 and vh > 0:
            g_vpa = ((vh / vi) ** (1 / h) - 1) * 100
            if g is not None and abs(g - g_vpa) > 0.15:
                fel.append(f'{namn}: vinsttillvaxt {sv(g, 1)} % stämmer inte med vinsten per aktie {sv(vi, 2)} → {sv(vh, 2)} ({sv(g_vpa, 1)} % per år)')
            # Vinsten per aktie i dag och vid horisonten avgör – talet avrundas en gång, så att tabellen, huvudet och
            # grafen visar samma decimal (ett redan avrundat 18,15 blev annars 18,1 i tabellen och 18,2 i grafen).
            g = g_vpa
            r['pe'] = {'idag': kurs / vi, 'horisont': kh / vh}
        dr = c.get('drivare') or {}
        if all(dr.get(k) is not None for k in ('oms', 'marginal_idag', 'marginal_horisont')) and g is not None:
            oms, marg = dr['oms'] / 100, (dr['marginal_horisont'] / dr['marginal_idag']) ** (1 / h) - 1
            ater, ovr = (dr.get('aterkop') or 0) / 100, (dr.get('ovrigt') or 0) / 100
            g_dr = ((1 + oms) * (1 + marg) * (1 + ater) * (1 + ovr) - 1) * 100
            if abs(g - g_dr) > 0.15:
                fel.append(f'{namn}: drivarna ger {sv(g_dr, 1)} % per år, vinsttillvaxt säger {sv(g, 1)} % – de ska gå ihop exakt (försäljning × marginal × återköp × övrigt)')
            elif g > -99:
                # Övrigt är resten, så att drivarna ger vinsttillväxten exakt – och bidragen delas som i grafen
                # (graf.riskreward: log-uppdelning, delarna summerar till vinsttillväxten).
                ovr = (1 + g / 100) / ((1 + oms) * (1 + marg) * (1 + ater)) - 1
                r['ovrigt_exakt'] = ovr * 100
                L = math.log1p(g / 100)
                delar = {'oms': oms, 'marginal': marg, 'aterkop': ater, 'ovrigt': ovr}
                r['bidrag'] = {k: (math.log1p(x) / L * g if abs(L) > 1e-12 else x * 100) for k, x in delar.items()}
        mu = c.get('multipel') or {}
        if str(mu.get('matt', '')).upper().replace(' ', '') == 'P/E' and vh and mu.get('horisont'):
            if abs(vh * mu['horisont'] / kh - 1) > 0.01:
                fel.append(f'{namn}: vinsten per aktie {sv(vh, 2)} × P/E {sv(mu["horisont"], 1)} = {sv(vh * mu["horisont"], 0)}, kurs_horisont säger {sv(kh, 0)}')
        if all(c.get(k) is not None for k in ('ebit_horisont', 'aktier_horisont')) and mu.get('horisont'):
            ur_ev = (c['ebit_horisont'] * mu['horisont'] - (c.get('nettoskuld_horisont') or 0)) / c['aktier_horisont']
            if abs(ur_ev / kh - 1) > 0.01:
                fel.append(f'{namn}: (rörelseresultatet × multipeln − nettoskulden) / aktierna = {sv(ur_ev, 0)}, kurs_horisont säger {sv(kh, 0)}')
        if g is not None:
            # Avkastningen per år = vinsttillväxten per aktie + multipeln (resten: P/E i dag → vid horisonten).
            r['vinsttillvaxt'] = g
            r['ur_vinst'] = g
            r['ur_multipel'] = r['kurs_per_ar'] - g
            r['ur_kassaflode'] = r['per_ar'] - r['kurs_per_ar']
        for k, tol in (('totalt', 1.0), ('per_ar', 0.15), ('omvardering', 0.15)):
            if c.get(k) is not None and abs(float(c[k]) - r[k]) > tol:
                fel.append(f'{namn}: {k} står som {sv(c[k], 1)} men räkningen ger {sv(r[k], 1)}')
        # Det sparade värdet är avrundat (hela tal, eller två decimaler för låga kurser) – tål avrundningen.
        if c.get('varde_per_aktie') is not None and abs(float(c['varde_per_aktie']) - r['varde_per_aktie']) > max(0.01 * r['varde_per_aktie'], 0.51 * 10 ** -dec_kurs(kurs)):
            fel.append(f'{namn}: varde_per_aktie står som {sv(c["varde_per_aktie"], 0)} men räkningen ger {sv(r["varde_per_aktie"], 0)}')
        ut[nyckel] = r
    ordning = [ut[n]['kurs_horisont'] for n, _ in FALLEN if n in ut]
    if len(ordning) == 3 and not ordning[0] < ordning[1] < ordning[2]:
        fel.append('kursen vid horisonten ska vara lägst i nedsidan och högst i uppsidan')
    fel += prova_riktkurs(f, ut, krav, h)
    return ut, fel


GRUNDER = {'min-dcf': 'min DCF', 'enkel-dcf': 'enkel DCF på basfallets antaganden (preliminär)', 'multipel': 'multipel med kassaflödet fram till horisonten'}


def prova_riktkurs(f: dict, ut: dict, krav: float, h: float) -> list[str]:
    """Riktkursen först ur kassaflödet (min DCF, annars en enkel), multipeln som rimlighetskontroll."""
    fel: list[str] = []
    rk = f.get('riktkurs')
    if not isinstance(rk, dict) or rk.get('grund') not in GRUNDER or not isinstance(rk.get('varde'), (int, float)) or rk['varde'] <= 0:
        return ['fall.riktkurs saknas eller är ofullständig – {"grund": "min-dcf" | "enkel-dcf" | "multipel", "varde": värdet per aktie i dag} (prompter/analysutkast.md, Siffrorna)']
    bas, c = ut.get('basfall'), f.get('basfall') or {}
    if rk['grund'] == 'multipel' and not str(rk.get('skal') or '').strip():
        fel.append('fall.riktkurs: grunden multipel kräver skälet till att ingen DCF går att räkna (skal)')
    if bas and abs(bas['varde_per_aktie'] / rk['varde'] - 1) > 0.01:
        if rk['grund'] == 'multipel':
            fel.append(f'fall.riktkurs.varde ({sv(rk["varde"], 1)}) ska vara basfallets värde i dag ({sv(bas["varde_per_aktie"], 1)})')
        else:
            kh = rk['varde'] * (1 + krav / 100) ** h - bas['utdelning'] - bas['kassa']
            vh = (c.get('vpa') or {}).get('horisont')
            fel.append(f'Basfall: värdet i dag ({sv(bas["varde_per_aktie"], 1)}) ska vara riktkursen ur DCF:n ({sv(rk["varde"], 1)}) – multipeln vid horisonten väljs inte, '
                       f'den följer av riktkursen: kurs_horisont = {sv(rk["varde"], 1)} × (1 + {sv(krav, 1)} %)^{sv(h, 0)} − utdelning − kassa = {sv(kh, 1)}'
                       + (f', dvs. P/E {sv(kh / vh, 1)} på vinsten per aktie {sv(vh, 2)}' if vh else ''))
    mu = c.get('multipel') or {}
    hist = mu.get('historik')
    if not isinstance(hist, dict) or not all(isinstance(hist.get(k), (int, float)) for k in ('snitt', 'lagst', 'hogst')):
        fel.append('Basfall: multipel.historik saknas – {"snitt", "lagst", "hogst"} för samma multipel i bolagets tio år, så att riktkursens multipel kan prövas (rimlighetskontrollen)')
    elif mu.get('horisont') is not None and not hist['lagst'] <= mu['horisont'] <= hist['hogst'] and not str(mu.get('forklaring') or '').strip():
        fel.append(f'Basfall: multipeln vid horisonten ({sv(mu["horisont"], 1)}) ligger utanför bolagets tioårsintervall ({sv(hist["lagst"], 1)}–{sv(hist["hogst"], 1)}) – pröva om antagandena eller skriv skälet i multipel.forklaring')
    return fel


def skriv_tillbaka(fil: str, d: dict, ut: dict):
    kurs = float(v(d['kurs']))
    dk = dec_kurs(kurs)
    for nyckel, r in ut.items():
        c = d['fall'][nyckel]
        c['totalt'] = round(r['totalt'], 0)
        c['per_ar'] = round(r['per_ar'], 1)
        c['omvardering'] = round(r['omvardering'], 1)
        c['varde_per_aktie'] = round(r['varde_per_aktie'], dk)
        c['slutvarde'] = round(r['slutvarde'], dk)
        c['kurs_per_ar'] = round(r['kurs_per_ar'], 1)
        if 'pe' in r:
            c['pe'] = {'idag': round(r['pe']['idag'], 1), 'horisont': round(r['pe']['horisont'], 1)}
        if 'ur_vinst' in r:
            c['ur_vinst'] = round(r['ur_vinst'], 1)
            c['ur_multipel'] = round(round(r['kurs_per_ar'], 1) - round(r['ur_vinst'], 1), 1)
            c['ur_kassaflode'] = round(round(r['per_ar'], 1) - round(r['kurs_per_ar'], 1), 1)
        if 'bidrag' in r:
            c['bidrag'] = {k: round(x, 1) for k, x in r['bidrag'].items()}
    Path(fil).write_text(json.dumps(d, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def tabell(d: dict, ut: dict) -> str:
    f = d['fall']
    kurs = float(v(d['kurs']))
    valuta = (d['kurs'].get('valuta') if isinstance(d['kurs'], dict) else None) or d.get('valuta', '')
    h = float(f.get('horisont_ar') or 5)
    krav = float(f.get('krav') or 8)
    dk = dec_kurs(kurs)
    fall = [(n, namn, f[n], ut[n]) for n, namn in FALLEN if n in ut]
    rad = lambda titel, celler: f'| {titel} | ' + ' | '.join(celler) + ' |'
    rader = [rad('', [namn for _, namn, _, _ in fall]), '| --- | ' + ' | '.join('---' for _ in fall) + ' |']
    dr = lambda c, k: (c.get('drivare') or {}).get(k)
    if all(dr(c, 'oms') is not None for _, _, c, _ in fall):
        rader.append(rad('Omsättningstillväxt, % per år', [sv(dr(c, 'oms'), 1) for _, _, c, _ in fall]))
    if all(dr(c, 'marginal_idag') is not None and dr(c, 'marginal_horisont') is not None for _, _, c, _ in fall):
        matt = str(f.get('drivare_matt') or 'rörelsemarginal').capitalize()
        rader.append(rad(f'{matt} i dag → horisont, %', [f'{sv(dr(c, "marginal_idag"), 1)} → {sv(dr(c, "marginal_horisont"), 1)}' for _, _, c, _ in fall]))
    med_bidrag = all('bidrag' in r for _, _, _, r in fall)
    if not med_bidrag:
        if any(dr(c, 'aterkop') for _, _, c, _ in fall):
            rader.append(rad('Återköp, % per år', [sv(dr(c, 'aterkop') or 0, 1) for _, _, c, _ in fall]))
        if any(dr(c, 'ovrigt') for _, _, c, _ in fall):
            rader.append(rad('Finansnetto och skatt, % per år', [sv(dr(c, 'ovrigt') or 0, 1) for _, _, c, _ in fall]))
    if all('vinsttillvaxt' in r for _, _, _, r in fall):
        rader.append(rad('Vinsttillväxt per aktie, % per år', [sv(r['vinsttillvaxt'], 1) for _, _, _, r in fall]))
    if med_bidrag:
        # Bidragen i procentenheter – samma tal som staplarna i risk/reward-grafen; de summerar till vinsttillväxten.
        for k, titel in (('oms', 'varav försäljningen, procentenheter'), ('marginal', 'varav marginalen, procentenheter'),
                         ('aterkop', 'varav återköpen, procentenheter'), ('ovrigt', 'varav finansnettot och skatten, procentenheter')):
            if any(abs(r['bidrag'][k]) >= 0.05 for _, _, _, r in fall):
                rader.append(rad(titel, [sv(r['bidrag'][k], 1, True) for _, _, _, r in fall]))
    if all((c.get('vpa') or {}).get('idag') and (c.get('vpa') or {}).get('horisont') for _, _, c, _ in fall):
        dv = 0 if fall[0][2]['vpa']['idag'] >= 100 else 2
        rader.append(rad(f'Vinst per aktie i dag → horisont, {valuta}', [f'{sv(c["vpa"]["idag"], dv)} → {sv(c["vpa"]["horisont"], dv)}' for _, _, c, _ in fall]))
    mu = lambda c: c.get('multipel') or {}
    if all(mu(c).get('horisont') is not None for _, _, c, _ in fall):
        matt = mu(fall[0][2]).get('matt') or 'Multipel'
        rader.append(rad(f'{matt} i dag → horisont', [f'{sv(mu(c).get("idag"), 1)} → {sv(mu(c)["horisont"], 1)}' if mu(c).get('idag') is not None else sv(mu(c)['horisont'], 1) for _, _, c, _ in fall]))
        if str(matt).upper().replace(' ', '') != 'P/E' and all('pe' in r for _, _, _, r in fall):
            rader.append(rad('Motsvarar P/E i dag → horisont', [f'{sv(r["pe"]["idag"], 1)} → {sv(r["pe"]["horisont"], 1)}' for _, _, _, r in fall]))
    rader.append(rad(f'**Kurs vid horisonten, {valuta}**', [f'**{sv(r["kurs_horisont"], dk)}**' for _, _, _, r in fall]))
    med_kassa = any(abs(r['utdelning']) + abs(r['kassa']) > 0 for _, _, _, r in fall)
    if med_kassa:
        if any(r['utdelning'] for _, _, _, r in fall):
            rader.append(rad(f'Utdelningar till horisonten, {valuta}', [sv(r['utdelning'], 1 if abs(r['utdelning']) < 100 else 0) for _, _, _, r in fall]))
        if any(r['kassa'] for _, _, _, r in fall):
            rader.append(rad(f'Kassa kvar vid horisonten, {valuta}', [sv(r['kassa'], 1 if abs(r['kassa']) < 100 else 0) for _, _, _, r in fall]))
        rader.append(rad(f'**Slutvärde vid horisonten, {valuta}**', [f'**{sv(r["slutvarde"], dk)}**' for _, _, _, r in fall]))
    rader.append(rad('**Avkastning totalt, %**', [f'**{sv(round(r["totalt"]), 0, True)}**' for _, _, _, r in fall]))
    rader.append(rad('**Avkastning per år, %**', [f'**{sv(r["per_ar"], 1, True)}**' for _, _, _, r in fall]))
    if all('ur_vinst' in r for _, _, _, r in fall):
        rader.append(rad('varav vinsttillväxten, procentenheter', [sv(round(r['ur_vinst'], 1), 1, True) for _, _, _, r in fall]))
        rader.append(rad('varav multipeln, procentenheter', [sv(round(round(r['kurs_per_ar'], 1) - round(r['ur_vinst'], 1), 1), 1, True) for _, _, _, r in fall]))
        if med_kassa:
            rader.append(rad('varav utdelningarna och kassan, procentenheter', [sv(round(round(r['per_ar'], 1) - round(r['kurs_per_ar'], 1), 1), 1, True) for _, _, _, r in fall]))
    rader.append(rad('Avkastningskrav, % per år', [sv(krav, 1) for _ in fall]))
    rader.append(rad('Omvärdering, % per år', [sv(round(r['per_ar'], 1) - krav, 1, True) for _, _, _, r in fall]))
    rader.append(rad(f'Värde per aktie i dag, {valuta}', [sv(r['varde_per_aktie'], dk) for _, _, _, r in fall]))
    rader.append(rad(f'Värdet i dag mot kursen {sv(kurs, dec_idag(kurs))}, %', [sv(round((r['varde_per_aktie'] / kurs - 1) * 100), 0, True) for _, _, _, r in fall]))
    return '\n'.join(rader) + f'\n\nHorisont {sv(h, 0)} år. Kursen {sv(kurs, dec_idag(kurs))} {valuta}.' + riktkursrad(d, ut)


def riktkursrad(d: dict, ut: dict) -> str:
    """Raden under tabellen: riktkursen, dess grund och vilka multiplar den motsvarar mot bolagets historik."""
    f = d['fall']
    rk, bas, c = f.get('riktkurs') or {}, ut.get('basfall'), f.get('basfall') or {}
    if not rk or not bas:
        return ''
    kurs = float(v(d['kurs']))
    valuta = (d['kurs'].get('valuta') if isinstance(d['kurs'], dict) else None) or d.get('valuta', '')
    dk = dec_kurs(kurs)
    mu, vpa = c.get('multipel') or {}, c.get('vpa') or {}
    matt = mu.get('matt') or 'multipeln'
    delar = []
    if vpa.get('idag'):
        delar.append(f'P/E {sv(rk["varde"] / vpa["idag"], 1)} på dagens vinst per aktie')
    if mu.get('horisont') is not None:
        delar.append(f'{matt} {sv(mu["horisont"], 1)} vid horisonten' + (f' (P/E {sv(bas["pe"]["horisont"], 1)})' if str(matt).upper().replace(' ', '') != 'P/E' and 'pe' in bas else ''))
    hist = mu.get('historik') or {}
    mot = f' – mot {sv(mu["idag"], 1)} i dag' if mu.get('idag') is not None else ''
    if all(k in hist for k in ('snitt', 'lagst', 'hogst')):
        mot += f'{" och" if mot else " – mot"} {sv(hist["snitt"], 1)} i snitt på tio år (lägst {sv(hist["lagst"], 1)}, högst {sv(hist["hogst"], 1)})'
    return (f'\n\n**Riktkurs {sv(rk["varde"], dk)} {valuta}** – {GRUNDER[rk["grund"]]}. Multipeln är en rimlighetskontroll, inte grunden: riktkursen motsvarar '
            + ' och '.join(delar) + mot + '.')


def huvud(d: dict, ut: dict) -> str:
    f = d['fall']
    kurs = float(v(d['kurs']))
    valuta = (d['kurs'].get('valuta') if isinstance(d['kurs'], dict) else None) or d.get('valuta', '')
    dk = dec_kurs(kurs)
    tal = lambda x, n=0: (int(round(x)) if n == 0 else round(x, n))
    rader = [f'kurs: {tal(kurs, dec_idag(kurs))}', f'valuta: {valuta}', f'horisont_ar: {tal(float(f.get("horisont_ar") or 5))}',
             f'krav: {round(float(f.get("krav") or 8), 1)}', 'fall:']
    for n, _ in FALLEN:
        if n not in ut:
            continue
        r, c = ut[n], f[n]
        mu = c.get('multipel') or {}
        delar = [f'kurs_horisont: {tal(r["kurs_horisont"], dk)}', f'totalt: {tal(r["totalt"])}', f'per_ar: {round(r["per_ar"], 1)}']
        if 'vinsttillvaxt' in r:
            delar.append(f'vinsttillvaxt: {round(r["vinsttillvaxt"], 1)}')
        if mu.get('horisont') is not None:
            delar.append(f"multipel: '{mu.get('matt') or 'multipel'} {sv(mu['horisont'], 1)}'")
        if r['utdelning']:
            delar.append(f'utdelning: {round(r["utdelning"], 2)}')
        if r['kassa']:
            delar.append(f'kassa: {round(r["kassa"], 2)}')
        delar.append(f'varde_idag: {tal(r["varde_per_aktie"], dk)}')
        rader.append(f'  {n}: {{ {", ".join(delar)} }}')
    for falt, n in (('riktkurs', 'basfall'), ('bear', 'nedsida'), ('bull', 'uppsida')):
        if n in ut:
            rader.append(f'{falt}: {tal(ut[n]["varde_per_aktie"], dk)}')
    rk = f.get('riktkurs') or {}
    if rk.get('grund'):
        rader.append(f'riktkurs_grund: {rk["grund"]}')
    return '\n'.join(rader)


def graf_bild(d: dict, ut: dict, fil: str, titel: str | None, kalla: str | None):
    import datetime as dt

    import yaml

    sys.path.insert(0, str(ROT / 'scripts'))
    import graf

    f = d['fall']
    kurs = float(v(d['kurs']))
    valuta = (d['kurs'].get('valuta') if isinstance(d['kurs'], dict) else None) or d.get('valuta', '')
    h = float(f.get('horisont_ar') or 5)
    idag = (d['kurs'].get('datum') if isinstance(d['kurs'], dict) else None) or dt.date.today().isoformat()
    vk = yaml.safe_load((ROT / 'bevakning/data/veckokurser.yaml').read_text(encoding='utf-8')) or {}
    rad = (vk.get('bolag') or {}).get(d.get('bolag')) or (vk.get('innehav') or {}).get(d.get('bolag')) or {}
    historik = rad.get('veckor') or [] if (rad.get('valuta') or valuta) == valuta else []
    fallen, drivare = {}, {}
    for n, namn in reversed(FALLEN):
        if n not in ut:
            continue
        c, r = f[n], ut[n]
        mu, vpa = c.get('multipel') or {}, c.get('vpa') or {}
        text = []
        if mu.get('horisont') is not None:
            text.append(f'{mu.get("matt") or "Multipel"} {sv(mu["horisont"], 1).replace(",0", "")}')
        if vpa.get('idag') and vpa.get('horisont'):
            dv = 0 if vpa['idag'] >= 100 else 2
            text.append(f'vinst/aktie {sv(vpa["idag"], dv)} → {sv(vpa["horisont"], dv)}')
        fallen[namn] = {'varde': r['kurs_horisont'], 'text': ' · '.join(text)}
        if r['utdelning'] or r['kassa']:
            fallen[namn].update(utdelning=r['utdelning'], kassa=r['kassa'])
        dr = c.get('drivare') or {}
        if all(dr.get(k) is not None for k in ('oms', 'marginal_idag', 'marginal_horisont')):
            # Övrigt som resten (rakna), så att grafens vinsttillväxt blir exakt tabellens.
            drivare[namn] = {'oms': dr['oms'], 'marginal_idag': dr['marginal_idag'], 'marginal_horisont': dr['marginal_horisont'],
                             'aterkop': dr.get('aterkop') or 0, 'ovrigt': r.get('ovrigt_exakt', dr.get('ovrigt') or 0)}
    slutar = dt.date.fromisoformat(str(idag)[:10]).year + round(h)
    mh = f.get('marginal_historik')
    graf.riskreward(
        [tuple(x) for x in historik], kurs, fallen, valuta=valuta, horisont_ar=h, idag=idag,
        krav=float(f.get('krav') or 8), wacc=f.get('wacc') if str(f.get('krav_kalla') or '').lower().startswith('wacc') or f.get('krav_kalla') is None else None,
        drivare=drivare if len(drivare) == len(fallen) else None, marginal_historik=tuple(mh) if mh else None,
        titel=titel or f'Risk/reward: kursen och de tre fallen fram till {slutar}', kalla=kalla or 'Kurshistorik; egna beräkningar', fil=fil)
    if not historik:
        print('Obs: kurshistorik saknas i bevakning/data/veckokurser.yaml – grafen ritad utan historik; säg det i bildtexten.')
    print(fil)


def rakning_bild(d: dict, ut: dict, fil: str, titel: str | None, kalla: str | None):
    """Räkningen bakom de tre fallen som en tabell i bild – varje steg utskrivet, så att den som inte sett modellen ser
    hur talen hänger ihop: vinst per aktie i dag → vid horisonten, gånger P/E vid horisonten, blir kursen vid
    horisonten; plus utdelningar och kassa blir avkastningen totalt och per år; diskonterat med kravet blir värdet i
    dag. Uppsidan överst. Med en EV-multipel och utan vinst per aktie står multipeln i stället för P/E-räkningen."""
    import datetime as dt

    sys.path.insert(0, str(ROT / 'scripts'))
    import graf
    import matplotlib.pyplot as plt

    graf._stil()
    f = d['fall']
    kurs = float(v(d['kurs']))
    valuta = (d['kurs'].get('valuta') if isinstance(d['kurs'], dict) else None) or d.get('valuta', '')
    h = float(f.get('horisont_ar') or 5)
    krav = float(f.get('krav') or 8)
    idag = (d['kurs'].get('datum') if isinstance(d['kurs'], dict) else None) or dt.date.today().isoformat()
    slutar = dt.date.fromisoformat(str(idag)[:10]).year + round(h)
    dk = dec_kurs(kurs)
    rader = []
    for n, namn in reversed(FALLEN):
        if n not in ut:
            continue
        c, r = f[n], ut[n]
        mu, vpa = c.get('multipel') or {}, c.get('vpa') or {}
        if vpa.get('idag') and vpa.get('horisont') and 'pe' in r:
            dv = 0 if vpa['idag'] >= 100 else 2
            vinst = f'{sv(vpa["idag"], dv)} → {sv(vpa["horisont"], dv)}'
            vinst_per_ar = f'{sv(r["vinsttillvaxt"], 1, True)} % per år'
            mult = f'{sv(r["pe"]["idag"], 1)} → {sv(r["pe"]["horisont"], 1)}'
        else:
            vinst, vinst_per_ar = '–', ''
            mult = f'{mu.get("matt") or "Multipel"} {sv(mu["horisont"], 1)}' if mu.get('horisont') is not None else '–'
        rader.append({
            'namn': namn, 'vinst': vinst, 'vinst_per_ar': vinst_per_ar, 'mult': mult,
            'kurs_h': f'{sv(r["kurs_horisont"], dk)}', 'kurs_h_pct': f'{sv((r["kurs_horisont"] / kurs - 1) * 100, 0, True)} %',
            'utd': f'{sv(r["utdelning"] + r["kassa"], dk if r["utdelning"] + r["kassa"] < 100 else 0)}',
            'totalt': f'{sv(r["totalt"], 0, True)} %', 'per_ar': f'{sv(r["per_ar"], 1, True)} %',
            'varde': f'{sv(r["varde_per_aktie"], dk)}', 'varde_pct': f'{sv((r["varde_per_aktie"] / kurs - 1) * 100, 0, True)} %',
            'farg': graf.LJUSGRON if r['per_ar'] >= krav else (graf.ROD if r['per_ar'] < 0 else graf.MASSING),
        })
    kolumner = [
        ('', 0.0, 'left'),
        (f'Vinst per aktie\ni dag → {slutar}, {valuta}', 0.13, 'center'),
        (f'× P/E\ni dag → {slutar}', 0.30, 'center'),
        (f'= Kurs {slutar}\n{valuta}', 0.45, 'center'),
        (f'+ Utdelning\noch kassa', 0.585, 'center'),
        ('= Avkastning\ntotalt · per år', 0.735, 'center'),
        (f'Värdet i dag\nmed kravet {sv(krav, 1)} %', 0.9, 'center'),
    ]
    fig = plt.figure(figsize=(11, 1.9 + 0.62 * len(rader)), facecolor='white')
    ax = fig.add_axes([0.03, 0.1, 0.94, 0.66])
    ax.set_axis_off()
    ax.set_xlim(0, 1)
    ax.set_ylim(len(rader) - 0.5, -1.2)
    fig.text(0.03, 0.93, titel or f'Så är de tre fallen räknade – kursen i dag {sv(kurs, dk)} {valuta}', fontsize=14, fontweight='bold', color=graf.GRAFIT, va='top')
    fig.text(0.03, 0.865, f'Vinsten per aktie {slutar} gånger P/E då ger kursen {slutar}; med utdelningarna och kassan fram till dess blir det avkastningen.\n'
             f'Värdet i dag är samma belopp diskonterat med avkastningskravet {sv(krav, 1)} % per år i {sv(h, 0)} år.', fontsize=9.5, color=graf.DAMPAT, va='top', linespacing=1.4)
    for rubrik, x, ha in kolumner:
        ax.text(x + (0.06 if ha == 'center' else 0), -0.75, rubrik, ha=ha, va='center', fontsize=9, color=graf.DAMPAT, linespacing=1.25)
    ax.plot([0, 1], [-0.42, -0.42], color=graf.LINJE, lw=1)
    for i, r in enumerate(rader):
        y = i
        farg = {'Uppsida': graf.LJUSGRON, 'Basfall': graf.GRON, 'Nedsida': graf.ROD}[r['namn']]
        ax.text(0.0, y, r['namn'], ha='left', va='center', fontsize=12, fontweight='bold', color=farg)
        ax.text(0.19, y - 0.1, r['vinst'], ha='center', va='center', fontsize=12, color=graf.GRAFIT)
        if r['vinst_per_ar']:
            ax.text(0.19, y + 0.2, r['vinst_per_ar'], ha='center', va='center', fontsize=8.5, color=graf.DAMPAT)
        ax.text(0.36, y, r['mult'], ha='center', va='center', fontsize=12, color=graf.GRAFIT)
        ax.text(0.51, y - 0.1, r['kurs_h'], ha='center', va='center', fontsize=12, fontweight='bold', color=graf.GRAFIT)
        ax.text(0.51, y + 0.2, r['kurs_h_pct'] + ' mot i dag', ha='center', va='center', fontsize=8.5, color=graf.DAMPAT)
        ax.text(0.645, y, r['utd'], ha='center', va='center', fontsize=12, color=graf.GRAFIT)
        ax.text(0.795, y, f'{r["totalt"]}  ·  {r["per_ar"]}', ha='center', va='center', fontsize=12, fontweight='bold', color='white',
                bbox=dict(boxstyle='round,pad=0.35', fc=r['farg'], ec='none'))
        ax.text(0.96, y - 0.1, r['varde'], ha='center', va='center', fontsize=12, color=graf.GRAFIT)
        ax.text(0.96, y + 0.2, r['varde_pct'] + ' mot kursen', ha='center', va='center', fontsize=8.5, color=graf.DAMPAT)
        if i < len(rader) - 1:
            ax.plot([0, 1], [y + 0.5, y + 0.5], color=graf.LINJE, lw=0.6)
    import warnings

    with warnings.catch_warnings():
        warnings.simplefilter('ignore')
        graf.spara(fig, fil, kalla or f'Egna beräkningar; kursen {sv(kurs, dk)} {valuta} {str(idag)[:10]}')
    print(fil)


def prova_utkast(d: dict, ut: dict, utkast: str) -> list[str]:
    import yaml

    text = Path(utkast).read_text(encoding='utf-8')
    m = re.match(r'^---\n(.*?)\n---\n', text, re.S)
    if not m:
        return [f'{utkast}: YAML-huvudet saknas']
    hv = yaml.safe_load(m.group(1)) or {}
    f = d['fall']
    kurs = float(v(d['kurs']))
    dk = dec_kurs(kurs)
    fel = []
    nara = lambda a, b, tol: a is not None and b is not None and abs(float(a) - float(b)) <= tol
    if not nara(hv.get('kurs'), kurs, max(0.005, kurs * 0.0005)):
        fel.append(f'kurs i huvudet ({hv.get("kurs")}) är inte sifferfilens ({sv(kurs, dec_idag(kurs))})')
    if not nara(hv.get('krav'), f.get('krav'), 0.05):
        fel.append(f'krav i huvudet ({hv.get("krav")}) är inte sifferfilens ({f.get("krav")})')
    if not nara(hv.get('horisont_ar'), f.get('horisont_ar') or 5, 0.01):
        fel.append(f'horisont_ar i huvudet ({hv.get("horisont_ar")}) är inte sifferfilens ({f.get("horisont_ar")})')
    for n, namn in FALLEN:
        if n not in ut:
            continue
        hf = (hv.get('fall') or {}).get(n) or {}
        r = ut[n]
        for k, tol in (('kurs_horisont', max(0.5, r['kurs_horisont'] * 0.0005)), ('totalt', 0.6), ('per_ar', 0.06)):
            if not nara(hf.get(k), r[k], tol):
                fel.append(f'{namn}: {k} i huvudet ({hf.get(k)}) är inte sifferfilens ({sv(r[k], 1)})')
    for falt, n in (('riktkurs', 'basfall'), ('bear', 'nedsida'), ('bull', 'uppsida')):
        if n in ut and not nara(hv.get(falt), ut[n]['varde_per_aktie'], max(0.5, ut[n]['varde_per_aktie'] * 0.005)):
            fel.append(f'{falt} i huvudet ({hv.get(falt)}) är inte fallets värde i dag ({sv(ut[n]["varde_per_aktie"], dk)})')
    grund = (f.get('riktkurs') or {}).get('grund')
    if hv.get('riktkurs_grund') != grund:
        fel.append(f'riktkurs_grund i huvudet ({hv.get("riktkurs_grund")}) är inte sifferfilens ({grund})')
    return fel


def main(argv: list[str]) -> int:
    if len(argv) < 3 or argv[1] not in ('rakna', 'tabell', 'huvud', 'graf', 'rakning', 'utkast'):
        print(__doc__)
        return 2
    d = las(argv[2])
    ut, fel = rakna(d)
    if argv[1] == 'rakna':
        for rad in fel:
            print(f'FEL  {rad}')
        if not fel:
            skriv_tillbaka(argv[2], d, ut)
            print('Fallen går ihop. De härledda talen står nu i filen.')
        return 1 if fel else 0
    if fel:
        for rad in fel:
            print(f'FEL  {rad}', file=sys.stderr)
        print('Rätta sifferfilen först: python3 scripts/fall.py rakna <siffror.json>', file=sys.stderr)
        return 1
    if argv[1] == 'tabell':
        print(tabell(d, ut))
    elif argv[1] == 'huvud':
        print(huvud(d, ut))
    elif argv[1] in ('graf', 'rakning'):
        if len(argv) < 4:
            print(__doc__)
            return 2
        arg = argv[4:]
        hamta = lambda flagga: arg[arg.index(flagga) + 1] if flagga in arg and arg.index(flagga) + 1 < len(arg) else None
        (graf_bild if argv[1] == 'graf' else rakning_bild)(d, ut, argv[3], hamta('--titel'), hamta('--kalla'))
    elif argv[1] == 'utkast':
        if len(argv) < 4:
            print(__doc__)
            return 2
        fel = prova_utkast(d, ut, argv[3])
        for rad in fel:
            print(f'FEL  {rad}')
        if not fel:
            print('Utkastets huvud har sifferfilens tal.')
        return 1 if fel else 0
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
