#!/usr/bin/env python3
"""Veckans portföljläge i morgonbriefen.

En gång i veckan tar morgonbriefen en portfölj – PA, Globalfond och PA-Mini i tur och ordning – och visar vilka innehav
som sticker ut i värdering mot tillväxt, egen historik och estimat, med ett par spridningsgrafer. Skriptet väljer
portföljen, räknar vad som sticker ut med fasta regler och ritar graferna; briefen skriver analysen och bedömningen.

    python3 scripts/portfoljlage.py behovs ÅÅÅÅ-MM-DD      # ja / nej – utan bygge
    python3 scripts/portfoljlage.py veckans ÅÅÅÅ-MM-DD /tmp/portfoljlage.json [--portfolj pa]

`veckans` kräver `npm run build` först: talen läses ur dist/bolag/vardering.json (src/pages/bolag/vardering.json.ts), samma tal
som graferna på Innehav. Svaret: {"portfolj": null, "skal": …} när veckans läge redan stått i en brief eller talen
saknas; annars portföljen, graferna (sparade i public/bilder/dag/<dag>/), portföljens och index tal och listan
`sticker_ut` – ett innehav per rad med vikten, talen och skälen, det tyngsta först. Reglerna står i REGLER nedan och
ändras bara på ägarens ord.
"""
import datetime as dt
import glob
import json
import os
import statistics
import sys

ROT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ORDNING = ['fond1', 'fond2', 'fond3', 'pa', 'globalfond', 'pa-mini']
RUBRIK = '## Portföljen i grafer'
KALLA = 'Bloomberg via screenfilen, egna beräkningar'

# Vad som räknas som att sticka ut. Varje regel ger ett skäl i klartext; ett innehav kan få flera.
REGLER = {
    'dyr_mot_tillvaxt': 'P/E över portföljens median och vinsttillväxten under medianen, med P/E delat med tillväxten över 2',
    'billig_mot_tillvaxt': 'P/E under portföljens median och vinsttillväxten över medianen, med P/E delat med tillväxten under 1',
    'over_historik': 'P/E minst 25 procent över bolagets egen median över tio år',
    'under_historik': 'P/E minst 25 procent under bolagets egen median över tio år',
    'estimat_ned': 'vinstestimaten sänkta minst 5 procent på tre månader',
    'estimat_upp': 'vinstestimaten höjda minst 5 procent på tre månader',
    'lag_yield': 'FCF-yield efter aktieersättning under 2 procent och väntad försäljningstillväxt under 10 procent (inte finans och fastigheter)',
}


def _sv(v, d=1):
    return ('%.*f' % (d, v)).replace('.', ',').replace('-', '−')


def _las():
    fil = os.path.join(ROT, 'dist', 'bolag', 'vardering.json')
    if not os.path.exists(fil):
        sys.exit('dist/bolag/vardering.json saknas – kör npm run build först')
    with open(fil, encoding='utf-8') as f:
        return json.load(f)


def _redan(dag: dt.date):
    """Brief i samma ISO-vecka som redan har avsnittet – då görs inget i dag."""
    ar, vecka, _ = dag.isocalendar()
    for fil in sorted(glob.glob(os.path.join(ROT, 'briefer', 'dag', '*', '*.md'))):
        namn = os.path.basename(fil)[:10]
        try:
            d = dt.date.fromisoformat(namn)
        except ValueError:
            continue
        if d < dag and d.isocalendar()[:2] == (ar, vecka):
            with open(fil, encoding='utf-8') as f:
                if RUBRIK in f.read():
                    return os.path.relpath(fil, ROT)
    return None


def _vagd(innehav, nyckel, harmonisk=False, utan_finans=False):
    """Portföljens tal: multiplar harmoniskt (under 2 räknas inte), övrigt vägt medelvärde; vinsttillväxten vägs med
    andelen av portföljens vinst. None när innehav med under 60 procent av vikten har talet."""
    alla = [i for i in innehav if i['vikt'] and not (utan_finans and i['finans'])]
    tot = sum(i['vikt'] for i in alla)
    w = s = dl = 0.0
    for i in alla:
        t = i['tal'] or {}
        v = t.get(nyckel)
        if v is None or (harmonisk and v < 2):
            continue
        vikt = i['vikt'] / t['pe'] if nyckel == 'epsTillv' and (t.get('pe') or 0) >= 2 else (0 if nyckel == 'epsTillv' else i['vikt'])
        if not vikt:
            continue
        w += i['vikt']
        dl += vikt
        s += vikt / v if harmonisk else vikt * v
    if not tot or w / tot < 0.6 or not s:
        return None
    return dl / s if harmonisk else s / dl


def _sticker_ut(innehav):
    t = lambda i, k: (i['tal'] or {}).get(k)  # noqa: E731
    pe = [t(i, 'pe') for i in innehav if t(i, 'pe')]
    tv = [t(i, 'epsTillv') for i in innehav if t(i, 'epsTillv') is not None and t(i, 'pe')]
    mpe = statistics.median(pe) if pe else None
    mtv = statistics.median(tv) if tv else None
    ut = []
    for i in innehav:
        skal = []
        p, g, h = t(i, 'pe'), t(i, 'epsTillv'), t(i, 'peMedian')
        if p and g is not None and mpe is not None and mtv is not None:
            peg = p / g if g > 0 else None
            if p > mpe and g < mtv and (peg is None or peg > 2):
                skal.append(('dyr_mot_tillvaxt', f'P/E {_sv(p)} mot portföljens median {_sv(mpe)}, väntad vinsttillväxt {_sv(g)} % mot {_sv(mtv)} %'))
            if p < mpe and g > mtv and peg is not None and peg < 1:
                skal.append(('billig_mot_tillvaxt', f'P/E {_sv(p)} mot portföljens median {_sv(mpe)}, väntad vinsttillväxt {_sv(g)} % mot {_sv(mtv)} %'))
        if p and h:
            mot = (p / h - 1) * 100
            if mot >= 25:
                skal.append(('over_historik', f'P/E {_sv(p)} mot egen median över tio år {_sv(h)} ({_sv(mot, 0)} % över)'))
            if mot <= -25:
                skal.append(('under_historik', f'P/E {_sv(p)} mot egen median över tio år {_sv(h)} ({_sv(-mot, 0)} % under)'))
        r = t(i, 'rev3m')
        if r is not None and r <= -5:
            skal.append(('estimat_ned', f'vinstestimaten sänkta {_sv(-r)} % på tre månader'))
        if r is not None and r >= 5:
            skal.append(('estimat_upp', f'vinstestimaten höjda {_sv(r)} % på tre månader'))
        y, s = t(i, 'fcfYield'), t(i, 'salesTillv')
        if not i['finans'] and y is not None and s is not None and y < 2 and s < 10:
            skal.append(('lag_yield', f'FCF-yield {_sv(y)} %{"" if t(i, "fcfSbc") else " (ojusterad – aktieersättningen saknas)"} och väntad försäljningstillväxt {_sv(s)} %'))
        if skal:
            ut.append({'id': i['id'], 'namn': i['namn'], 'vikt': i['vikt'], 'finans': i['finans'], 'regler': [a for a, _ in skal], 'skal': [b for _, b in skal],
                       'tal': i['tal'], 'sida': f"/bolag/{i['id']}/"})
    # Tyngst först: antalet skäl gånger vikten (minst en halv procent, så att små innehav med flera skäl kommer med).
    ut.sort(key=lambda x: -len(x['regler']) * max(x['vikt'] or 0, 0.5))
    return ut


BLA, ORANGE, GRA = '#2f76d2', '#e8662c', '#b3b8c1'


def _zoom(varden, extra, yttre):
    """Skalan som på sajten (src/components/Spridning.astro): zooma in på bolagen, lämna bara enstaka uteliggare utanför
    (staket 2,5 kvartilavstånd ut, högst en tiondel – minst två – per sida) och håll dig innanför de yttre gränserna."""
    l = sorted(v for v in varden if v is not None)
    if len(l) < 4:
        return yttre
    q = statistics.quantiles(l, n=4, method='inclusive')
    ka = (q[2] - q[0]) or abs(q[2]) * 0.2 or 1
    far = max(2, len(l) // 10)
    lo = min(next(v for v in l if v >= q[0] - 2.5 * ka), l[min(far, len(l) - 1)])
    hi = max(next(v for v in reversed(l) if v <= q[2] + 2.5 * ka), l[max(len(l) - 1 - far, 0)])
    for e in extra:
        if e is not None and q[0] - 3 * ka <= e <= q[2] + 3 * ka:
            lo, hi = min(lo, e), max(hi, e)
    luft = ((hi - lo) or abs(hi) * 0.2 or 1) * 0.08
    lo, hi = max(yttre[0], lo - luft), min(yttre[1], hi + luft)
    return (lo, hi) if hi > lo else yttre


def _spridning(innehav, index, vagd, markta, fil, kx, ky, titel, xnamn, ynamn, xg, yg, xpct, ypct, god_under, mot_diagonal=False, utan_finans=False, namn=''):
    """Samma form som graferna på Innehav: cirkelns storlek är vikten, linjen är sambandet bland innehaven (eller
    diagonalen y = x), blå ligger längst från linjen på den attraktiva sidan och orange längst på den andra; ett bolag
    utanför skalan är en pil på kanten med talet i namnet. Namn i fetstil är innehaven som sticker ut (markta)."""
    sys.path.insert(0, os.path.join(ROT, 'scripts'))
    import graf

    p = [(i, (i['tal'] or {}).get(kx), (i['tal'] or {}).get(ky)) for i in innehav if not (utan_finans and i['finans'])]
    p = [(i, x, y) for i, x, y in p if x is not None and y is not None]
    if len(p) < 6:
        return None
    refx = [vagd[0]] + [(ix['tal'] or {}).get(kx) for ix in index]
    refy = [vagd[1]] + [(ix['tal'] or {}).get(ky) for ix in index]
    xg, yg = _zoom([x for _, x, _ in p], refx, xg), _zoom([y for _, _, y in p], refy, yg)
    inne = [(i, x, y) for i, x, y in p if xg[0] <= x <= xg[1] and yg[0] <= y <= yg[1]]
    if mot_diagonal:
        a, b = 0.0, 1.0
    else:
        mx, my = statistics.fmean(x for _, x, _ in inne), statistics.fmean(y for _, _, y in inne)
        sxx = sum((x - mx) ** 2 for _, x, _ in inne) or 1
        b = sum((x - mx) * (y - my) for _, x, y in inne) / sxx
        a = my - b * mx
    avst = lambda x, y: (y - (a + b * x)) * (-1 if god_under else 1)  # noqa: E731
    sigma = (sum(avst(x, y) ** 2 for _, x, y in inne) / len(inne)) ** 0.5 or 1
    farg = lambda x, y: BLA if avst(x, y) > 0.5 * sigma else ORANGE if avst(x, y) < -0.5 * sigma else GRA  # noqa: E731
    maxv = max((i['vikt'] or 0) for i, _, _ in p) or 1
    kap = lambda v, g: min(max(v, g[0]), g[1])  # noqa: E731
    fig, ax = graf.ny(titel, (10, 6.4))
    ax.plot([xg[0], xg[1]], [a + b * xg[0], a + b * xg[1]], color=graf.GRAFIT, lw=1.1, ls='--', alpha=0.6, zorder=1)
    for n, (i, x, y) in enumerate(sorted(p, key=lambda t: -(t[0]['vikt'] or 0))):
        ute = not (xg[0] <= x <= xg[1] and yg[0] <= y <= yg[1])
        c = farg(x, y)
        text = i['namn']
        if ute:
            dx, dy = (1 if x > xg[1] else -1 if x < xg[0] else 0), (1 if y > yg[1] else -1 if y < yg[0] else 0)
            mark = {(1, 0): '>', (-1, 0): '<', (0, 1): '^', (0, -1): 'v'}.get((dx, dy), '>' if dx > 0 else '<')
            ax.scatter([kap(x, xg)], [kap(y, yg)], marker=mark, s=90, color=c, zorder=4, clip_on=False)
            text += ' (' + ', '.join(t for t in [f'{_sv(x, 0)}{" %" if xpct else ""}' if dx else '', f'{_sv(y, 0)}{" %" if ypct else ""}' if dy else ''] if t) + ')'
        else:
            ax.scatter([x], [y], s=40 + 420 * ((i['vikt'] or 0) / maxv), color=c, edgecolor='white', linewidth=1.1, zorder=3)
        hoger = kap(x, xg) > xg[0] + (xg[1] - xg[0]) * 0.8
        ax.annotate(text, (kap(x, xg), kap(y, yg)), xytext=(-9 if hoger else 9, 4 if n % 2 else -10), textcoords='offset points', ha='right' if hoger else 'left',
                    fontsize=8.5, color=graf.GRAFIT, fontweight='bold' if i['id'] in markta else 'normal', zorder=5)
    medx, medy = statistics.median(x for _, x, _ in p), statistics.median(y for _, _, y in p)
    ax.scatter([kap(medx, xg)], [kap(medy, yg)], marker='D', s=95, facecolor='white', edgecolor=graf.GRAFIT, linewidth=1.4, zorder=6, label=f'{namn}, median')
    if vagd and vagd[0] is not None and vagd[1] is not None:
        ax.scatter([kap(vagd[0], xg)], [kap(vagd[1], yg)], marker='D', s=95, color=graf.GRAFIT, edgecolor='white', linewidth=1.2, zorder=6, label=f'{namn}, vägt snitt')
    for ix in index:
        x, y = (ix['tal'] or {}).get(kx), (ix['tal'] or {}).get(ky)
        if x is not None and y is not None:
            ax.scatter([kap(x, xg)], [kap(y, yg)], marker='s', s=85, color=graf.GRAFIT, edgecolor='white', linewidth=1.2, zorder=6, label=ix['namn'])
    sida = ('under', 'över') if god_under else ('över', 'under')
    for c, t in ((BLA, f'Längst {sida[0]} linjen'), (GRA, 'Övriga'), (ORANGE, f'Längst {sida[1]} linjen')):
        ax.scatter([], [], s=70, color=c, label=t)
    ax.set_xlabel(xnamn)
    ax.set_ylabel(ynamn)
    if xpct:
        ax.xaxis.set_major_formatter(lambda v, _: f'{_sv(v, 0)} %')
    if ypct:
        ax.yaxis.set_major_formatter(lambda v, _: f'{_sv(v, 0)} %')
    ax.set_xlim(*xg)
    ax.set_ylim(*yg)
    ax.grid(True, axis='y', color=graf.LINJE, lw=0.6)
    ax.legend(loc='upper center', bbox_to_anchor=(0.5, -0.13), ncol=3, fontsize=9, frameon=False)
    return graf.spara(fig, fil, KALLA + '. Cirkelns storlek = vikt i portföljen; fetstil = sticker ut; pil = utanför skalan')


def veckans(dag_text, ut=None, portfolj=None):
    dag = dt.date.fromisoformat(dag_text)
    d = _las()
    svar = {'dag': dag_text, 'tal_fran': d.get('dag'), 'portfolj': None, 'regler': REGLER}
    redan = None if portfolj else _redan(dag)
    if redan:
        svar['skal'] = f'veckans portföljläge står redan i {redan}'
    elif not d.get('dag'):
        svar['skal'] = 'Bloombergs tal är inte inlästa'
    else:
        finns = [p for p in ORDNING if any(q['id'] == p and q['innehav'] for q in d['portfoljer'])]
        pid = portfolj or finns[dag.isocalendar()[1] % len(finns)]
        p = next(q for q in d['portfoljer'] if q['id'] == pid)
        inn = p['innehav']
        sticker = _sticker_ut(inn)
        markta = {s['id'] for s in sticker[:8]}
        mapp = os.path.join(ROT, 'public', 'bilder', 'dag', dag_text)
        os.makedirs(mapp, exist_ok=True)
        v = lambda k, h=False, uf=False: _vagd(inn, k, h, uf)  # noqa: E731
        grafer = [
            _spridning(inn, d['index'], (v('epsTillv'), v('pe', True)), markta, os.path.join(mapp, 'portfolj-1.png'), 'epsTillv', 'pe',
                       f'{p["namn"]}: P/E mot väntad vinsttillväxt', 'Väntad tillväxt i vinst per aktie', 'P/E, tolv månader fram', (-10, 50), (0, 50), True, False,
                       god_under=True, namn=p['namn']),
            _spridning(inn, [], (v('peMedian', True), v('pe', True)), markta, os.path.join(mapp, 'portfolj-2.png'), 'peMedian', 'pe',
                       f'{p["namn"]}: P/E i dag mot bolagets egen median över tio år', 'P/E, median tio år (estimat tolv månader fram)', 'P/E, tolv månader fram i dag', (0, 50), (0, 50), False, False,
                       god_under=True, mot_diagonal=True, namn=p['namn']),
            _spridning(inn, [], (v('salesTillv', False, True), v('fcfYield', False, True)), markta, os.path.join(mapp, 'portfolj-3.png'), 'salesTillv', 'fcfYield',
                       f'{p["namn"]}: FCF-yield efter aktieersättning mot väntad tillväxt', 'Väntad försäljningstillväxt', 'FCF-yield efter aktieersättning', (-10, 40), (-2, 12), True, True,
                       god_under=False, utan_finans=True, namn=p['namn']),
        ]
        svar.update({
            'portfolj': pid, 'namn': p['namn'], 'antal_innehav': len(inn), 'utan_tal': [i['namn'] for i in inn if not i['tal']],
            'grafer': [{'fil': os.path.relpath(g, os.path.join(ROT, 'public')), 'visar': t} for g, t in zip(grafer, ['P/E mot väntad vinsttillväxt', 'P/E mot egen historik', 'FCF-yield efter aktieersättning mot tillväxt (utan finans och fastigheter)']) if g],
            'portfoljens_tal': {'pe': v('pe', True), 'peMedian': v('peMedian', True), 'epsTillv': v('epsTillv'), 'salesTillv': v('salesTillv'), 'fcfYield_utan_finans': v('fcfYield', False, True), 'rev3m': v('rev3m')},
            'index': d['index'], 'sticker_ut': sticker, 'sida': f'/bolag/#grafer-{pid}',
        })
    text = json.dumps(svar, ensure_ascii=False, indent=1)
    if ut:
        with open(ut, 'w', encoding='utf-8') as f:
            f.write(text)
    else:
        print(text)
    return svar


if __name__ == '__main__':
    a = [x for x in sys.argv[1:] if not x.startswith('--')]
    pf = sys.argv[sys.argv.index('--portfolj') + 1] if '--portfolj' in sys.argv else None
    if len(a) >= 2 and a[0] == 'behovs':
        # Utan bygge: ska veckans läge skrivas i dag? "ja" eller "nej: <skäl>".
        _r = _redan(dt.date.fromisoformat(a[1]))
        print(f'nej: veckans portföljläge står redan i {_r}' if _r else 'ja')
    elif len(a) >= 2 and a[0] == 'veckans':
        veckans(a[1], a[2] if len(a) > 2 else None, pf)
    else:
        sys.exit(__doc__)
