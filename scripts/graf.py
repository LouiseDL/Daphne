"""Grafer i sajtens stil – för förstudierna (prompter/forstudie.md) och annat som vill se ut som sajten.

Används från repots rot:

    import sys; sys.path.insert(0, 'scripts'); import graf
    graf.staplar_och_linje(
        ['2021', '2022', '2023'], [470, 514, 575], [5.3, 2.4, 6.4],
        titel='Omsättning och rörelsemarginal', enhet_staplar='mdr USD', enhet_linje='Rörelsemarginal, %',
        kalla='Årsredovisningarna 2021–2023', fil='public/bilder/forstudie/2026-11-01-amazon/omsattning.png')

Funktionerna: staplar_och_linje (en serie staplar och en linje på egen axel), linjer (en eller flera serier,
gärna med en referenslinje som 15 % ROIC), staplar (grupperade staplar, t.ex. segmenten), scenarier (de tre
fallen mot dagens kurs – den äldre stapelgrafen; används inte sedan 5 december 2026, ägaren: den säger inget för den som
inte vet hur fallen är räknade – visa räkningen med scripts/fall.py rakning), riskreward (kursen historiskt och de tre fallen
fram till horisonten, med avkastningen totalt och per år – grafen med de tre fallen sedan 19 november 2026), inprisat (vad kursen kräver av tillväxten och marginalen – den omvända DCF:n i
analysutkastet), flode (rutor med pilar – affärsmodellen, värdekedjan, kapitalets väg), vattenfall
(tillväxtens delar, resultatbryggan) och tidsserier (veckovärden över flera år som rena linjer – värderingen över tid mot
sitt snitt, kursen mot estimaten – ur min Excelmodell, scripts/modell_las.py). För breven (prompter/manadsbrev.md, Grafer och bilder): liggande_staplar (innehavens
månad eller facit per beslut, störst överst), kurs_med_affarer (kursen med mina köp och försäljningar, nivåer och
händelser) och kurs_mot_varden (var kursen står mot golv, basvärde och målkurs). För något annat:
fig, ax = graf.ny(titel) och graf.spara(fig, fil, kalla).
Varje graf får titel, enhet och källa i bilden, vit bakgrund och sajtens färger, och sparas som PNG.
"""
from __future__ import annotations

import os
from typing import Iterable, Sequence

import matplotlib

matplotlib.use('Agg')
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.ticker import Formatter  # noqa: E402

# Sajtens färger (src/styles/global.css): grön, mässing, grafit och dämpat – rött och gult bara för nedsida och varning.
GRON = '#1f3d31'
MASSING = '#b08d57'
GRAFIT = '#232620'
DAMPAT = '#83857d'
LJUSGRON = '#2a7448'
ROD = '#a8321f'
GUL = '#bf7700'
LINJE = '#d6d1c9'
SERIER = [GRON, MASSING, DAMPAT, LJUSGRON, GUL, ROD]
MAX_BYTE = 1_500_000


def _stil():
    plt.rcParams.update(
        {
            'font.family': 'DejaVu Sans',
            'font.size': 11,
            'axes.titlesize': 14,
            'axes.titleweight': 'bold',
            'axes.titlelocation': 'left',
            'axes.titlepad': 14,
            'axes.edgecolor': LINJE,
            'axes.labelcolor': GRAFIT,
            'axes.spines.top': False,
            'axes.spines.right': False,
            'axes.grid': True,
            'axes.grid.axis': 'y',
            'axes.axisbelow': True,
            'grid.color': '#ebe8e2',
            'grid.linewidth': 0.8,
            'xtick.color': GRAFIT,
            'ytick.color': GRAFIT,
            'legend.frameon': False,
            'figure.facecolor': 'white',
            'axes.facecolor': 'white',
            'savefig.facecolor': 'white',
        }
    )


def _tal(x: float, decimaler: int = 0) -> str:
    """Svenska siffror: mellanslag som tusentalsavgränsare och kommatecken som decimaltecken."""
    if abs(x) < 1e-9:
        x = 0.0  # inget "−0"
    s = f'{x:,.{decimaler}f}'.replace(',', ' ').replace('.', ',')
    return s.replace('-', '−')


def ny(titel: str, storlek: tuple[float, float] = (10, 5.6)):
    """En tom graf med titel i sajtens stil: (fig, ax)."""
    _stil()
    fig, ax = plt.subplots(figsize=storlek, dpi=160)
    ax.set_title(titel, color=GRAFIT)
    return fig, ax


def spara(fig, fil: str, kalla: str) -> str:
    """Sparar grafen som PNG med källan nere till vänster; krymper upplösningen om filen blir för stor."""
    if not kalla:
        raise ValueError('Varje graf behöver en källa.')
    os.makedirs(os.path.dirname(fil) or '.', exist_ok=True)
    fig.text(0.01, 0.01, f'Källa: {kalla}', fontsize=8.5, color=DAMPAT, ha='left', va='bottom')
    fig.tight_layout(rect=(0, 0.04, 1, 0.94 if getattr(fig, '_suptitle', None) is not None else 1))
    for dpi in (160, 130, 100):
        fig.savefig(fil, dpi=dpi)
        if os.path.getsize(fil) <= MAX_BYTE:
            break
    plt.close(fig)
    return fil


class _Axeltal(Formatter):
    """Axelns tal på svenska, med så många decimaler som stegen kräver – 10 % och 10,5 % blir inte två "10 %"."""

    def __init__(self, procent: bool = False):
        self.procent = procent

    def __call__(self, x, pos=None):
        decimaler = 0
        locs = getattr(self, 'locs', None)
        for v in (list(locs) if locs is not None else []):
            while decimaler < 2 and abs(v * 10**decimaler - round(v * 10**decimaler)) > 1e-6:
                decimaler += 1
        return _tal(x, decimaler) + (' %' if self.procent else '')


def _axelformat(ax, procent: bool = False, decimaler: int = 0):  # noqa: ARG001 – decimaler räknas ur stegen
    ax.yaxis.set_major_formatter(_Axeltal(procent))


def staplar_och_linje(
    etiketter: Sequence[str],
    staplar: Sequence[float | None],
    linje: Sequence[float | None],
    *,
    titel: str,
    enhet_staplar: str,
    enhet_linje: str,
    kalla: str,
    fil: str,
    linje_procent: bool = True,
    referens: float | None = None,
    referens_text: str = '',
) -> str:
    """Staplar (t.ex. omsättning) och en linje på egen axel (t.ex. rörelsemarginal eller ROIC), med frivillig
    referenslinje på linjens axel (t.ex. 15 % ROIC)."""
    fig, ax = ny(titel)
    x = range(len(etiketter))
    ax.bar(x, [v if v is not None else 0 for v in staplar], color=GRON, width=0.62, label=enhet_staplar)
    ax.set_xticks(list(x), list(etiketter))
    ax.set_ylabel(enhet_staplar)
    _axelformat(ax)
    ax2 = ax.twinx()
    ax2.grid(False)
    ax2.spines['right'].set_visible(True)
    punkter = [(i, v) for i, v in zip(x, linje) if v is not None]
    if punkter:
        ax2.plot([p[0] for p in punkter], [p[1] for p in punkter], color=MASSING, linewidth=2.4, marker='o', markersize=4, label=enhet_linje)
    if referens is not None:
        ax2.axhline(referens, color=DAMPAT, linestyle='--', linewidth=1)
        if referens_text:
            ax2.text(len(etiketter) - 0.5, referens, f' {referens_text}', color=DAMPAT, fontsize=9, va='bottom', ha='right')
    ax2.set_ylabel(enhet_linje)
    _axelformat(ax2, procent=linje_procent, decimaler=0)
    h1, l1 = ax.get_legend_handles_labels()
    h2, l2 = ax2.get_legend_handles_labels()
    ax.legend(h1 + h2, l1 + l2, loc='upper left')
    return spara(fig, fil, kalla)


def linjer(
    etiketter: Sequence[str],
    serier: dict[str, Sequence[float | None]],
    *,
    titel: str,
    enhet: str,
    kalla: str,
    fil: str,
    procent: bool = False,
    referens: float | None = None,
    referens_text: str = '',
) -> str:
    """En eller flera serier över tid (t.ex. ROIC, marginaler eller kassaflöde mot resultat)."""
    fig, ax = ny(titel)
    x = list(range(len(etiketter)))
    for i, (namn, varden) in enumerate(serier.items()):
        punkter = [(xi, v) for xi, v in zip(x, varden) if v is not None]
        ax.plot([p[0] for p in punkter], [p[1] for p in punkter], color=SERIER[i % len(SERIER)], linewidth=2.4, marker='o', markersize=3.5, label=namn)
    if referens is not None:
        ax.axhline(referens, color=DAMPAT, linestyle='--', linewidth=1)
        if referens_text:
            ax.text(x[-1], referens, f'{referens_text} ', color=DAMPAT, fontsize=9, va='bottom', ha='right')
    steg = max(1, len(etiketter) // 12)
    ax.set_xticks(x[::steg], list(etiketter)[::steg])
    ax.set_ylabel(enhet)
    _axelformat(ax, procent=procent, decimaler=0)
    if len(serier) > 1:
        ax.legend(loc='best')
    return spara(fig, fil, kalla)


def staplar(
    etiketter: Sequence[str],
    serier: dict[str, Sequence[float | None]],
    *,
    titel: str,
    enhet: str,
    kalla: str,
    fil: str,
    procent: bool = False,
    staplade: bool = False,
) -> str:
    """Grupperade (eller staplade) staplar – t.ex. omsättning och rörelseresultat per segment, eller tillväxtens delar."""
    fig, ax = ny(titel)
    n = len(serier)
    x = list(range(len(etiketter)))
    bredd = 0.8 / (1 if staplade else n)
    botten = [0.0] * len(etiketter)
    for i, (namn, varden) in enumerate(serier.items()):
        v = [y if y is not None else 0 for y in varden]
        if staplade:
            ax.bar(x, v, bottom=botten, color=SERIER[i % len(SERIER)], width=0.62, label=namn)
            botten = [b + y for b, y in zip(botten, v)]
        else:
            ax.bar([xi - 0.4 + bredd * (i + 0.5) for xi in x], v, width=bredd, color=SERIER[i % len(SERIER)], label=namn)
    ax.axhline(0, color=LINJE, linewidth=1)
    ax.set_xticks(x, list(etiketter))
    ax.set_ylabel(enhet)
    _axelformat(ax, procent=procent, decimaler=0)
    if n > 1:
        ax.legend(loc='best')
    return spara(fig, fil, kalla)


def scenarier(
    kurs: float,
    fall: dict[str, float],
    *,
    valuta: str,
    titel: str,
    kalla: str,
    fil: str,
    per_ar: dict[str, float] | None = None,
) -> str:
    """De tre fallen – värdet per aktie i nedsidan, basfallet och uppsidan – mot dagens kurs, med avkastningen per
    år under staplarna när den anges. fall = {'Nedsida': 95, 'Basfall': 240, 'Uppsida': 412}."""
    fig, ax = ny(titel, storlek=(10, 5.2))
    namn = list(fall.keys())
    varden = list(fall.values())
    # Rött under dagens kurs, grönt klart över (mer än 15 %), mässing däremellan.
    farger = [ROD if v < kurs * 0.97 else (GRON if v > kurs * 1.15 else MASSING) for v in varden]
    ax.bar(namn, varden, color=farger, width=0.55)
    ax.axhline(kurs, color=GRAFIT, linestyle='--', linewidth=1.2)
    ax.text(-0.42, kurs, f' Kurs i dag {_tal(kurs, 2 if kurs < 100 else 0)} {valuta} ', ha='left', va='bottom', fontsize=10, color=GRAFIT,
            bbox={'facecolor': 'white', 'edgecolor': 'none', 'pad': 1.5})
    for i, v in enumerate(varden):
        andring = round((v / kurs - 1) * 100)
        tecken = '±' if andring == 0 else ('+' if andring > 0 else '')
        rad = f'{_tal(v, 0)} {valuta}\n({tecken}{_tal(andring, 0)} %)'
        ax.text(i, v, rad, ha='center', va='bottom', fontsize=10, color=GRAFIT)
    if per_ar:
        ax.set_xticks(range(len(namn)), [f'{n}\n{_tal(per_ar[n], 0)} % per år' if n in per_ar else n for n in namn])
    ax.set_ylabel(f'Värde per aktie, {valuta}')
    ax.set_ylim(0, max(varden + [kurs]) * 1.22)
    _axelformat(ax)
    return spara(fig, fil, kalla)


def krav_ur_wacc(wacc: float, nettoskuld: float, borsvarde: float, laneranta: float = 5, skatt: float = 22) -> float:
    """Avkastningskravet på eget kapital i procent ur en WACC – samma formel som DCF:n (src/lib/dcf.ts):
    WACC = (1 − D/V) × kravet + D/V × låneräntan × (1 − skatten), D/V = nettoskulden / (börsvärdet + nettoskulden).
    Nettoskulden och börsvärdet i samma valuta och enhet; en nettokassa är en negativ nettoskuld (kravet blir då lägre än
    WACC). Låneräntan och skatten i procent – standard som i dcf/regler.yaml (5 och 22)."""
    dv = nettoskuld / (borsvarde + nettoskuld)
    if dv >= 0.9:
        raise ValueError(f'Nettoskulden är {dv:.0%} av rörelsevärdet – WACC säger inget om kravet på eget kapital; sätt kravet direkt.')
    return (wacc - dv * laneranta * (1 - skatt / 100)) / (1 - dv)


def riskreward(
    historik: Sequence[tuple],
    kurs: float,
    fall: dict[str, dict | float],
    *,
    valuta: str,
    horisont_ar: float,
    titel: str,
    kalla: str,
    fil: str,
    idag=None,
    krav: float | None = None,
    wacc: float | None = None,
    drivare: dict[str, dict] | None = None,
    marginal_historik: tuple[float, float] | None = None,
    ribba: float | None = None,
    historik_ar: float = 5,
) -> str:
    """Risk/reward över tid: kursen historiskt och de tre fallen fram till horisonten – en solfjäder från dagens kurs,
    grön över kursen och röd under, med kursen vid horisonten, avkastningen totalt och per år och fallets drivare i
    en spalt till höger – och under den avkastningen per år i varje fall uppdelad i avkastningskravet på eget kapital
    och omvärderingen (prompter/forstudie.md och prompter/djupdykning.md, del 4).
      historik – [(datum, stängning)], äldst först: veckokurserna ur bevakning/data/veckokurser.yaml; de senaste
                 historik_ar åren visas. Tom lista: bara fallen.
      fall     – {'Uppsida': {'varde': 130, 'text': 'P/E 22 · vinst +18 % per år'}, 'Basfall': {...}, 'Nedsida': {...}}:
                 varde = kursen vid horisonten i fallet; text = en rad om multipeln och vinsttillväxten (frivillig).
                 utdelning = summan av utdelningarna per aktie under horisonten i fallet, och kassa = det fria
                 kassaflödet per aktie som varken delats ut, köpt tillbaka aktier eller gått till förvärv och som
                 ligger kvar som kassa (eller lägre skuld) vid horisonten utan att ligga i kursen (båda frivilliga,
                 sedan djupdykningsprompten v2.9): med dem räknas avkastningen totalt och per år, omvärderingen och
                 värdet i dag på kursen vid horisonten plus det ägaren fått på vägen.
      krav     – avkastningskravet på eget kapital i procent per år (krav_ur_wacc ur WACC 8 % om inget annat sagts):
                 den streckade linjen och panelen krav + omvärdering. wacc – bara för texten ("WACC 8 %").
      drivare  – vinstens drivare per fall (med krav): {'Basfall': {'oms': 5, 'marginal_idag': 10.0, 'marginal_horisont': 13.0,
                 'aterkop': 2, 'ovrigt': -0.5}, ...} – procent per år, marginalen i procent; en panel visar vinsttillväxten
                 per aktie uppdelad i försäljning, marginal, återköp och finansnetto och skatt (log-uppdelning, summerar
                 exakt) och marginalen i dag och vid horisonten, och under varje fall multipeln – avkastningen per år minus
                 vinsttillväxten – som tar vinsttillväxten till avkastningen. marginal_historik = (lägsta, högsta) de tio åren.
      ribba    – äldre anrop: en streckad linje utan panel, när krav saknas.
    Avkastningen per år = (slutvärdet / kursen)^(1 / horisont_ar) − 1, där slutvärdet är kursen vid horisonten plus
    fallets utdelning och kassa (utan återinvestering; saknas de är det kursen ensam, utdelningar oräknade);
    omvärderingen per år = avkastningen per år − kravet, och värdet i dag = slutvärdet / (1 + kravet)^horisont_ar."""
    import datetime as _dt

    import matplotlib.dates as mdates
    import numpy as np
    from matplotlib.colors import to_rgb
    from matplotlib.patches import PathPatch
    from matplotlib.path import Path

    def datum(d):
        if isinstance(d, _dt.datetime):
            return d.date()
        if isinstance(d, _dt.date):
            return d
        return _dt.date.fromisoformat(str(d)[:10])

    idag = datum(idag) if idag else (datum(historik[-1][0]) if historik else _dt.date.today())
    slut = idag + _dt.timedelta(days=round(365.25 * horisont_ar))
    start = idag - _dt.timedelta(days=round(365.25 * historik_ar))
    hist = [(datum(d), float(c)) for d, c in historik if c is not None and start <= datum(d) <= idag]
    fallen = {n: (v if isinstance(v, dict) else {'varde': v}) for n, v in fall.items()}
    varden = {n: float(f['varde']) for n, f in fallen.items()}
    # Det ägaren får på vägen (utdelningar) och det som ligger kvar som kassa vid horisonten, per aktie.
    pa_vagen = {n: float(f.get('utdelning') or 0) + float(f.get('kassa') or 0) for n, f in fallen.items()}
    med_kassa = any(abs(v) > 1e-9 for v in pa_vagen.values())
    slutvarde = {n: varden[n] + pa_vagen[n] for n in varden}
    linje = krav if krav is not None else ribba
    farg = {}
    for n, v in varden.items():
        farg[n] = ROD if v < kurs * 0.99 else (LJUSGRON if slutvarde[n] > kurs * (1 + (linje or 0) / 100) ** horisont_ar else MASSING)
    if 'Basfall' in varden and farg['Basfall'] != ROD:
        farg['Basfall'] = GRON

    _stil()
    cx = None
    if krav is not None and drivare:
        fig = plt.figure(figsize=(11.5, 11.4), dpi=160)
        gs = fig.add_gridspec(3, 2, width_ratios=[3.25, 1.35], height_ratios=[3.2, 1.85, 1.15], wspace=0.0, hspace=0.42)
        cx = fig.add_subplot(gs[1, :])
        bx = fig.add_subplot(gs[2, :])
    elif krav is not None:
        fig = plt.figure(figsize=(11.5, 8.4), dpi=160)
        gs = fig.add_gridspec(2, 2, width_ratios=[3.25, 1.35], height_ratios=[3.2, 1.15], wspace=0.0, hspace=0.38)
        bx = fig.add_subplot(gs[1, :])
    else:
        fig = plt.figure(figsize=(11.5, 6.2), dpi=160)
        gs = fig.add_gridspec(1, 2, width_ratios=[3.25, 1.35], wspace=0.0)
        bx = None
    ax = fig.add_subplot(gs[0, 0])
    sid = fig.add_subplot(gs[0, 1], sharey=ax)
    ax.set_title(titel, loc='left', color=GRAFIT, pad=26)

    x_idag = mdates.date2num(idag)
    x_slut = mdates.date2num(slut)
    t = np.linspace(0, horisont_ar, 120)
    xt = x_idag + t * 365.25

    def bana(v):
        return kurs * (v / kurs) ** (t / horisont_ar)

    # Solfjädern: grön över dagens kurs, röd under, starkare färg ju längre fram.
    upp = bana(max(varden.values()))
    ned = bana(min(varden.values()))
    alla_y = [kurs] + list(varden.values()) + [c for _, c in hist]
    if linje:
        alla_y.append(kurs * (1 + linje / 100) ** horisont_ar)
    y0, y1 = min(alla_y), max(alla_y)
    spann = y1 - y0 or kurs
    ylim = (max(0.0, y0 - spann * 0.08), y1 + spann * 0.1)
    for farg_yta, ovre, undre in ((LJUSGRON, upp, np.maximum(ned, kurs)), (ROD, np.minimum(upp, kurs), ned)):
        mask = ovre > undre + 1e-9
        if not mask.any():
            continue
        xs, o, u = xt[mask], ovre[mask], undre[mask]
        verts = np.concatenate([np.column_stack([xs, o]), np.column_stack([xs[::-1], u[::-1]])])
        yta = PathPatch(Path(verts, closed=True), transform=ax.transData, facecolor='none', edgecolor='none')
        ax.add_patch(yta)
        r, g, b = to_rgb(farg_yta)
        bild = np.zeros((2, 256, 4))
        bild[..., 0], bild[..., 1], bild[..., 2], bild[..., 3] = r, g, b, np.linspace(0.05, 0.36, 256)
        im = ax.imshow(bild, extent=(x_idag, x_slut, ylim[0], ylim[1]), aspect='auto', origin='lower', zorder=1, interpolation='bilinear')
        im.set_clip_path(yta)

    # Historiken, dagens kurs och skiljelinjen mellan det som varit och det som kan bli.
    if hist:
        ax.plot([mdates.date2num(d) for d, _ in hist], [c for _, c in hist], color=GRAFIT, linewidth=1.5, zorder=3)
    ax.axvline(x_idag, color=LINJE, linewidth=1.0, zorder=0)
    ax.axhline(kurs, color=DAMPAT, linewidth=0.8, linestyle=(0, (1, 3)), zorder=2)
    if linje:
        ax.plot(xt, kurs * (1 + linje / 100) ** t, color=DAMPAT, linewidth=1.0, linestyle=(0, (5, 4)), zorder=2)
    for n, v in varden.items():
        ax.plot(xt, bana(v), color=farg[n], linewidth=1.6 if n == 'Basfall' else 1.2, linestyle=(0, (2, 2)), zorder=3)
        ax.scatter([x_slut], [v], s=34, color=farg[n], zorder=5, edgecolor='white', linewidth=0.8)
    ax.scatter([x_idag], [kurs], s=46, color=GRAFIT, zorder=6, edgecolor='white', linewidth=1)
    dec = 2 if kurs < 100 else 0
    ax.annotate(f'{_tal(kurs, dec)} {valuta}\n{idag.day} {_MANAD[idag.month - 1]} {idag.year}', (x_idag, kurs), xytext=(8, 18),
                textcoords='offset points', ha='left', va='bottom', fontsize=9.5, fontweight='bold', color=GRAFIT, zorder=7)

    ax.set_xlim(mdates.date2num(start if hist else idag - _dt.timedelta(days=365)), x_slut)
    ax.set_ylim(*ylim)
    ax.xaxis.set_major_locator(mdates.YearLocator())
    ax.xaxis.set_major_formatter(mdates.DateFormatter('%Y'))
    ax.set_ylabel(f'Kurs, {valuta}')
    _axelformat(ax)
    ax.text(x_idag, ylim[0], ' I dag', ha='left', va='bottom', fontsize=8.5, color=DAMPAT)
    ax.text(x_slut, ylim[0], f'Om {_tal(horisont_ar, 0)} år ', ha='right', va='bottom', fontsize=8.5, color=DAMPAT)

    # Underrubriken: horisonten, kvoten uppsida mot nedsida och den streckade linjen.
    rad = [f'Kurs i dag {_tal(kurs, dec)} {valuta}', f'horisont {_tal(horisont_ar, 0)} år, till {_MANAD[slut.month - 1]} {slut.year}']
    hogst, lagst = max(slutvarde.values()), min(slutvarde.values())  # med utdelning och kassa när fallen har dem
    if lagst < kurs and hogst > kurs and (kurs - lagst) / kurs < 0.05:
        rad.append(f'nedsidan bara {_procent((lagst / kurs - 1) * 100, 0)} mot dagens kurs')
    elif lagst < kurs and hogst > kurs:
        rad.append(f'uppsida mot nedsida {_tal((hogst - kurs) / (kurs - lagst), 1)} till 1')
    elif lagst >= kurs:
        rad.append('ingen förlust mot dagens kurs ens i nedsidan')
    if krav is not None:
        rad.append(f'streckad linje: avkastningskravet {_tal(krav, 1)} % per år' + (f' (WACC {_tal(wacc, 0)} %)' if wacc is not None else '')
                   + (' – kravet gäller kursen och utdelningarna tillsammans' if med_kassa else ''))
    elif ribba:
        rad.append(f'streckad grå linje: ribban {_tal(ribba, 0)} % per år')
    text = ' · '.join(rad)
    if len(text) > 115:  # två rader hellre än en som går utanför bilden
        text = ' · '.join(rad[:-1]) + '\n' + rad[-1][0].upper() + rad[-1][1:]
        ax.set_title(titel, loc='left', color=GRAFIT, pad=40)
    ax.annotate(text, (0, 1), xycoords='axes fraction', xytext=(0, 8), textcoords='offset points', ha='left',
                va='bottom', fontsize=10, color=DAMPAT, linespacing=1.5)

    # Spalten till höger: ett block per fall, i höjd med fallets slutpunkt, utan att blocken krockar.
    sid.axis('off')
    sid.set_xlim(0, 1)
    ordning = sorted(varden, key=lambda n: -varden[n])
    span = ylim[1] - ylim[0]
    gap, golv, tak = span * 0.2, ylim[0] + span * 0.13, ylim[1] - span * 0.04
    pos, forra = {}, None
    for n in sorted(varden, key=lambda n: varden[n]):  # nedifrån: inte under axeln, inte i blocket under
        y = max(varden[n], golv if forra is None else forra + gap)
        pos[n] = forra = y
    forra = None
    for n in ordning:  # uppifrån: inte över axeln, inte i blocket över
        y = min(pos[n], tak if forra is None else forra - gap)
        pos[n] = forra = y
    per_ar, kurs_ar = {}, {}
    for n in ordning:
        v, y, f = varden[n], pos[n], fallen[n]
        tot = (slutvarde[n] / kurs - 1) * 100
        kurs_ar[n] = ((v / kurs) ** (1 / horisont_ar) - 1) * 100 if v > 0 else -100.0
        per_ar[n] = ((slutvarde[n] / kurs) ** (1 / horisont_ar) - 1) * 100 if slutvarde[n] > 0 else -100.0
        sid.plot([0, 0.05], [v, y], color=farg[n], linewidth=0.9, clip_on=False)
        sid.text(0.07, y, n.upper(), ha='left', va='bottom', fontsize=9, fontweight='bold', color=farg[n])
        sid.text(0.07, y, f'{_tal(v, 0 if v >= 20 else (1 if v >= 2 else 2))} {valuta}', ha='left', va='top', fontsize=13, fontweight='bold', color=GRAFIT)
        sid.annotate(f'{_procent(tot, 0)} totalt  ·  {_procent(per_ar[n], 1)} per år', (0.07, y), xycoords='data',
                     xytext=(0, -20), textcoords='offset points', ha='left', va='top', fontsize=9.5, color=GRAFIT)
        under = -34
        if med_kassa:
            u, k = float(f.get('utdelning') or 0), float(f.get('kassa') or 0)
            bitar = [f'kursen {_procent((v / kurs - 1) * 100, 0)}']
            if abs(u) > 1e-9:
                bitar.append(f'utdelning {_tal(u, 1 if abs(u) >= 1 else 2)}')
            if abs(k) > 1e-9:
                bitar.append(f'kassa {_tal(k, 1 if abs(k) >= 1 else 2)}')
            sid.annotate(' · '.join(bitar) + f' {valuta}' * (len(bitar) > 1), (0.07, y), xycoords='data', xytext=(0, under),
                         textcoords='offset points', ha='left', va='top', fontsize=8.5, color=GRAFIT)
            under -= 13
        if f.get('text'):
            sid.annotate(str(f['text']), (0.07, y), xycoords='data', xytext=(0, under), textcoords='offset points',
                         ha='left', va='top', fontsize=8.5, color=DAMPAT)

    # Mittpanelen: vinsttillväxten per aktie per år och vad den består av – försäljning, marginal, återköp och
    # finansnetto och skatt – med log-uppdelning så att delarna summerar exakt, och marginalen i dag och vid horisonten.
    if cx is not None:
        import math

        cx.set_title('Vinsttillväxt per aktie per år, och multipeln', loc='left', fontsize=11, pad=8)
        delnamn = [('oms', 'Försäljning', GRON), ('marg', 'Marginal', MASSING), ('aterkop', 'Återköp', DAMPAT), ('ovrigt', 'Finansnetto och skatt', '#c9c6bf')]
        hoger_max = 0.0

        def _delar(d):
            g = {'oms': d['oms'] / 100, 'marg': (d['marginal_horisont'] / d['marginal_idag']) ** (1 / horisont_ar) - 1,
                 'aterkop': d.get('aterkop', 0) / 100, 'ovrigt': d.get('ovrigt', 0) / 100}
            tot = math.prod(1 + v for v in g.values()) - 1
            L = math.log1p(tot)
            return tot, {k: (math.log1p(v) / L * tot * 100 if abs(L) > 1e-12 else v * 100) for k, v in g.items()}

        # En stapeldel får sin siffra bara när den ryms: smala delar på en bred axel skrev annars över varandra
        #. Bredden uppskattas som axeln sätts nedan.
        _bredd = max(max(sum(v for v in _delar(drivare[n])[1].values() if v > 0), _delar(drivare[n])[0] * 100, 0.0) for n in ordning)
        _minst = max(1.5, 0.032 * (_bredd + max(16.0, _bredd * 1.45) + 8))
        for i, n in enumerate(ordning):
            d = drivare[n]
            tot, delar = _delar(d)
            pos_, neg_ = 0.0, 0.0
            for k, _namn, c in delnamn:
                v = delar[k]
                if abs(v) < 1e-9:
                    continue
                if v > 0:
                    cx.barh(i, v, left=pos_, color=c, height=0.6)
                    xm, pos_ = pos_ + v / 2, pos_ + v
                else:
                    cx.barh(i, v, left=neg_, color=c, height=0.6, alpha=0.55)
                    xm, neg_ = neg_ + v / 2, neg_ + v
                if abs(v) >= _minst:
                    cx.text(xm, i, _tal(v, 1), ha='center', va='center', fontsize=8.5, fontweight='bold',
                            color='white' if c in (GRON, DAMPAT, MASSING) and v > 0 else GRAFIT)
            t = tot * 100
            cx.plot([t, t], [i - 0.38, i + 0.38], color=GRAFIT, linewidth=2.4)
            m0, m1 = d['marginal_idag'], d['marginal_horisont']
            om_hist = ''
            if marginal_historik:
                lo_h, hi_h = marginal_historik
                om_hist = f' (över {_tal(lo_h, 1)}–{_tal(hi_h, 1)} % historiskt)' if m1 > hi_h + 0.05 else (f' (under {_tal(lo_h, 1)}–{_tal(hi_h, 1)} % historiskt)' if m1 < lo_h - 0.05 else ' (inom historiken)')
            rad1 = f'= {_procent(t, 1)} per år · marginal {_tal(m0, 1)} → {_tal(m1, 1)} %{om_hist}'
            if t > 0.5 and all(v > -0.05 for v in delar.values()):
                andel = {k: delar[k] / t * 100 for k in delar}
                rad2 = f"{_tal(andel['oms'], 0)} % ur försäljningen · {_tal(andel['marg'], 0)} % ur marginalen · {_tal(andel['aterkop'] + andel['ovrigt'], 0)} % ur återköp och övrigt"
            elif any(abs(v) >= 0.05 for v in delar.values()):
                # Drar en del åt andra hållet säger andelar i procent ingenting (”221 % ur försäljningen”): skriv då
                # delarna i procentenheter, som de står i staplarna – de summerar till vinsttillväxten.
                bitar = [f"{namn} {'+' if delar[k] > 0 else ''}{_tal(delar[k], 1)}" for k, namn in
                         (('oms', 'försäljning'), ('marg', 'marginal'), ('aterkop', 'återköp'), ('ovrigt', 'finansnetto och skatt')) if abs(delar[k]) >= 0.05]
                rad2 = 'procentenheter: ' + ' · '.join(bitar)
            else:
                rad2 = 'vinsten per aktie står still'
            xr = max(pos_, t, 0)
            hoger_max = max(hoger_max, xr)
            cx.annotate(rad1, (xr, i), xytext=(7, 1.5), textcoords='offset points', ha='left', va='bottom', fontsize=9.5, fontweight='bold', color=GRAFIT)
            cx.annotate(rad2, (xr, i), xytext=(7, -2.5), textcoords='offset points', ha='left', va='top', fontsize=8.5, color=DAMPAT)
            # Från vinsttillväxten till avkastningen: resten är multipeln (20 november 2026 – hur mycket av avkastningen
            # som kommer ur vinsttillväxten och hur mycket ur multipeln ska synas i grafen, inte bara i tabellen).
            if n in varden and kurs > 0 and varden[n] > 0:
                ar_ = round(((varden[n] / kurs) ** (1 / horisont_ar) - 1) * 100, 1)
                mult = round(ar_ - round(t, 1), 1)
                rad3 = f"multipeln {'+' if mult > 0 else ''}{_tal(mult, 1)}  →  avkastningen {_procent(ar_, 1)} per år"
                if med_kassa:
                    tot_ = round(per_ar[n], 1)
                    del_ = round(tot_ - ar_, 1)
                    rad3 = (f"multipeln {'+' if mult > 0 else ''}{_tal(mult, 1)} · utdelning och kassa {'+' if del_ > 0 else ''}{_tal(del_, 1)}"
                            f"  →  avkastningen {_procent(tot_, 1)} per år")
                cx.annotate(rad3, (xr, i), xytext=(7, -13.5), textcoords='offset points', ha='left', va='top', fontsize=8.5, color=GRAFIT)
        cx.set_yticks(range(len(ordning)), list(ordning), fontsize=10)
        for tl, n in zip(cx.get_yticklabels(), ordning):
            tl.set_color(farg[n])
            tl.set_fontweight('bold')
        cx.set_ylim(len(ordning) - 0.5 + 0.18, -0.5)  # omvänd axel, med plats för den tredje textraden under sista fallet
        cx.axvline(0, color=GRAFIT, linewidth=0.8)
        cx.grid(axis='y', visible=False)
        cx.grid(axis='x', visible=True)
        lo_c = min(0.0, *[sum(min(0, x) for x in [drivare[n]['oms'], drivare[n].get('aterkop', 0), drivare[n].get('ovrigt', 0)]) - 8 for n in ordning])
        cx.set_xlim(min(-2.0, lo_c), hoger_max + max(16.0, hoger_max * 1.45))
        cx.xaxis.set_major_formatter(_Axeltal(True))
        from matplotlib.patches import Patch

        cx.legend(handles=[Patch(color=c, label=nm) for _, nm, c in delnamn], loc='lower right', fontsize=8, ncol=4, frameon=False,
                  bbox_to_anchor=(1.0, 1.01), handlelength=1.2, columnspacing=1.0)

    # Panelen under: avkastningen per år = kravet + omvärderingen (kursen mot värdet i dag, utslagen på horisonten).
    if bx is not None:
        bx.set_title(f'Avkastningen per år = avkastningskravet + omvärderingen (gapet mot värdet i dag, utslaget på {_tal(horisont_ar, 0)} år)',
                     loc='left', fontsize=11, pad=8)
        for i, n in enumerate(ordning):
            pa = per_ar[n]
            om = pa - krav
            v0 = slutvarde[n] / (1 + krav / 100) ** horisont_ar
            bx.barh(i, krav, color='#d3d0c9', height=0.62)
            if om >= 0:
                bx.barh(i, om, left=krav, color=LJUSGRON, height=0.62)
                bx.text(krav / 2, i, f'krav {_tal(krav, 1)} %', ha='center', va='center', fontsize=8.5, color=GRAFIT)
            else:  # minus: en smalare röd stapel i nedre halvan, från kravet och bakåt
                bx.barh(i + 0.15, om, left=krav, color=ROD, height=0.26, alpha=0.95)
                bx.text(krav / 2, i - 0.15, f'krav {_tal(krav, 1)} %', ha='center', va='center', fontsize=8.5, color=GRAFIT)
            bx.plot([pa, pa], [i - 0.4, i + 0.4], color=GRAFIT, linewidth=2.4)
            hoger = max(krav, pa)
            bx.annotate(f"{'+' if om >= 0 else '−'} omvärdering {_tal(abs(om), 1)} %  =  {_procent(pa, 1)} per år", (hoger, i),
                        xytext=(7, 1.5), textcoords='offset points', ha='left', va='bottom', fontsize=9.5, fontweight='bold', color=GRAFIT)
            bx.annotate(f'värdet i dag {_tal(v0, 0 if v0 >= 20 else 2)} {valuta}, {_procent((v0 / kurs - 1) * 100, 0)} mot kursen', (hoger, i),
                        xytext=(7, -2.5), textcoords='offset points', ha='left', va='top', fontsize=8.5, color=DAMPAT)
        bx.set_yticks(range(len(ordning)), [n for n in ordning], fontsize=10)
        for tl, n in zip(bx.get_yticklabels(), ordning):
            tl.set_color(farg[n])
            tl.set_fontweight('bold')
        bx.invert_yaxis()
        bx.axvline(0, color=GRAFIT, linewidth=0.8)
        bx.grid(axis='y', visible=False)
        bx.grid(axis='x', visible=True)
        lo = min(0.0, min(per_ar.values())) - 1.5
        hi = max(krav, max(per_ar.values()))
        bx.set_xlim(lo, hi + max(9.0, (hi - lo) * 0.62))
        bx.xaxis.set_major_formatter(_Axeltal(True))
        bx.set_xlabel('Procent per år – det svarta strecket är avkastningen per år' + (', med utdelningarna och kassan vid horisonten' if med_kassa else ''), fontsize=9.5)
    return spara(fig, fil, kalla)

_MANAD = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec']


def inprisat(
    kurva: Sequence[dict],
    *,
    mina: dict | None = None,
    kraver: dict | None = None,
    historik: dict[str, tuple[float, float]] | None = None,
    mal: dict[str, tuple[float, float]] | None = None,
    fall: dict[str, tuple[float, float]] | None = None,
    marginalrad: str = 'EBIT',
    titel: str,
    kalla: str,
    fil: str,
) -> str:
    """Vad kursen prisar in (prompter/analysutkast.md, avsnittet Vad kursen prisar in): kombinationerna av snittillväxt
    år 1–10 och marginal år 10 som tillsammans ger dagens kurs – kurvan i fältet inprisat i dist/analysdatabank/ko.json
    (src/lib/inprisat.ts). Till höger om och ovanför kurvan är aktien billig, till vänster om och under den dyr.
    Punkterna, alla som (tillväxt, marginal) i procent och i samma marginalmått som kurvan:
      mina      – mina antaganden ({'tillvaxt_1_10', 'marginal_ar10'} ur inprisat.mina),
      kraver    – marginalen kursen kräver med min tillväxt (inprisat.kraver),
      historik  – bolagets snitt, t.ex. {'Snitt 5 år (2021 till 2025)': (8.4, 10.6)} ur inprisat.snitt,
      mal       – bolagets finansiella mål, t.ex. {'Bolagets mål 2028': (6.0, 11.5)} (ett mål för EBITDA-marginalen
                  räknas om till EBIT med snittets avskrivningar och sägs i bildtexten),
      fall      – fallen ur analysen, t.ex. {'Bas': (3.5, 10.0)}."""
    import numpy as np

    fig, ax = ny(titel, storlek=(10, 6))
    punkter = []  # (x, y) för axlarna
    for d in (historik or {}, mal or {}, fall or {}):
        punkter += [(float(t), float(m)) for t, m in d.values()]
    if mina:
        punkter.append((float(mina['tillvaxt_1_10']), float(mina['marginal_ar10'])))
    if kraver and kraver.get('marginal_ar10') is not None:
        punkter.append((float(mina['tillvaxt_1_10']) if mina else 0.0, float(kraver['marginal_ar10'])))
    ref_y = [p[1] for p in punkter]
    # Kurvan där marginalerna är rimliga för bolaget: punkterna ±4 procentenheter.
    k = sorted(((float(p['tillvaxt']), float(p['marginal'])) for p in kurva), key=lambda t: t[1])
    if ref_y:
        k = [t for t in k if min(ref_y) - 4 <= t[1] <= max(ref_y) + 4]
    if len(k) < 2:
        raise ValueError('Kurvan behöver minst två punkter i bolagets marginalspann.')
    xs = [t[0] for t in k]
    ys = [t[1] for t in k]
    alla_x = xs + [p[0] for p in punkter]
    alla_y = ys + ref_y
    x0, x1 = min(alla_x) - 1.5, max(alla_x) + 1.5 + 0.25 * (max(alla_x) - min(alla_x) + 3)  # plats för etiketterna till höger
    y0, y1 = max(0.0, min(alla_y) - 1.5), max(alla_y) + 1.5
    # Ytorna på var sin sida av kurvan, över hela höjden (kurvan förlängd rakt upp och ner utanför sitt spann).
    yy = np.linspace(y0, y1, 200)
    xx = np.interp(yy, ys, xs)
    # Utanför kurvans spann: förlängd rakt med lutningen i ändarna, så att ytorna följer kurvans riktning.
    if ys[1] != ys[0]:
        lag = yy < ys[0]
        xx[lag] = xs[0] + (yy[lag] - ys[0]) * (xs[1] - xs[0]) / (ys[1] - ys[0])
    if ys[-1] != ys[-2]:
        hog = yy > ys[-1]
        xx[hog] = xs[-1] + (yy[hog] - ys[-1]) * (xs[-1] - xs[-2]) / (ys[-1] - ys[-2])
    xx = np.clip(xx, x0, x1)
    ax.fill_betweenx(yy, xx, x1, color=LJUSGRON, alpha=0.13, linewidth=0)
    ax.fill_betweenx(yy, x0, xx, color=ROD, alpha=0.07, linewidth=0)
    ax.plot(xs, ys, color=GRAFIT, linewidth=2.6, label='Det kursen prisar in', zorder=2)
    ax.text(x1 - 0.2, y1 - 0.25, 'Aktien billig', ha='right', va='top', fontsize=10, color=LJUSGRON, fontweight='bold')
    ax.text(x0 + 0.2, y0 + 0.25, 'Aktien dyr', ha='left', va='bottom', fontsize=10, color=ROD, fontweight='bold')

    def etikett(x, y, text, farg=GRAFIT):
        ax.annotate(text, (x, y), xytext=(7, 4), textcoords='offset points', fontsize=9, color=farg)

    for namn, (t, m) in (historik or {}).items():
        ax.scatter([t], [m], s=40, color=DAMPAT, zorder=3)
        etikett(t, m, namn, DAMPAT)
    for namn, (t, m) in (mal or {}).items():
        ax.scatter([t], [m], s=110, marker='*', color=GRON, zorder=4)
        etikett(t, m, namn, GRON)
    for i, (namn, (t, m)) in enumerate((fall or {}).items()):
        ax.scatter([t], [m], s=50, marker='s', color=[ROD, MASSING, LJUSGRON][i % 3], zorder=4)
        etikett(t, m, namn)
    if mina:
        ax.scatter([mina['tillvaxt_1_10']], [mina['marginal_ar10']], s=90, marker='D', color=MASSING, zorder=5)
        etikett(mina['tillvaxt_1_10'], mina['marginal_ar10'], 'Mina antaganden', MASSING)
        if kraver and kraver.get('marginal_ar10') is not None:
            ax.scatter([mina['tillvaxt_1_10']], [kraver['marginal_ar10']], s=60, facecolors='white', edgecolors=GRAFIT, linewidths=1.6, zorder=5)
            ax.annotate('Kursen kräver', (mina['tillvaxt_1_10'], kraver['marginal_ar10']), xytext=(-8, -14), ha='right', textcoords='offset points', fontsize=9, color=GRAFIT)
    ax.set_xlim(x0, x1)
    ax.set_ylim(y0, y1)
    ax.grid(True, axis='both')
    ax.set_xlabel('Omsättningstillväxt per år, snitt år 1 till 10 (%)')
    ax.set_ylabel(f'{marginalrad}-marginal år 10 (%)')
    ax.xaxis.set_major_formatter(_Axeltal(True))
    _axelformat(ax, procent=True)
    return spara(fig, fil, kalla)


def _procent(v: float, decimaler: int = 1) -> str:
    """+1,2 % / −3,4 % / ±0,0 % – som i breven."""
    tecken = '±' if abs(v) < 0.05 else ('+' if v > 0 else '')
    return f'{tecken}{_tal(v, decimaler)} %'


def _titel_over_figuren(fig, ax, titel: str):
    """Titeln längst till vänster i figuren – inte över axeln – så att långa etiketter till vänster inte skjuter
    ut den över kanten."""
    ax.set_title('')
    fig.suptitle(titel, x=0.012, ha='left', fontsize=14, fontweight='bold', color=GRAFIT)


def _datumtext(d) -> str:
    """2026-10-06 → 6/10."""
    import datetime as _dt

    if isinstance(d, str):
        d = _dt.date.fromisoformat(d[:10])
    return f'{d.day}/{d.month}'


def liggande_staplar(
    etiketter: Sequence[str],
    varden: Sequence[float],
    *,
    titel: str,
    enhet: str,
    kalla: str,
    fil: str,
    farger: Sequence[str] | None = None,
    sortera: bool = True,
    referens: float | None = None,
    referens_text: str = '',
    procent: bool = True,
    decimaler: int = 1,
    forklaring: dict[str, str] | None = None,
) -> str:
    """Liggande staplar, störst överst – t.ex. innehavens kursutveckling i månaden (grönt upp, rött ned) med
    jämförelseindex som streckad referenslinje, eller facit per beslut (farger: grönt rätt, rött fel).
    forklaring = {'Rätt': GRON, 'Fel': ROD} ritar en teckenförklaring."""
    rader = list(zip(etiketter, varden, farger or [GRON if v >= 0 else ROD for v in varden]))
    if sortera:
        rader.sort(key=lambda r: r[1])
    else:
        rader.reverse()  # den första i listan överst
    n = len(rader)
    fig, ax = ny(titel, storlek=(10, max(3.6, 0.36 * n + 1.6)))
    _titel_over_figuren(fig, ax, titel)
    y = list(range(n))
    ax.barh(y, [r[1] for r in rader], color=[r[2] for r in rader], height=0.66)
    ax.set_yticks(y, [r[0] for r in rader])
    ax.grid(axis='y', visible=False)
    ax.grid(axis='x', visible=True)
    ax.axvline(0, color=GRAFIT, linewidth=0.8)
    spann = max(abs(r[1]) for r in rader) or 1
    for yi, (_, v, _f) in zip(y, rader):
        text = _procent(v, decimaler) if procent else _procent(v, decimaler)[:-2]
        ax.text(v + (spann * 0.015 if v >= 0 else -spann * 0.015), yi, text, va='center', ha='left' if v >= 0 else 'right', fontsize=9.5, color=GRAFIT)
    ax.set_xlim(min(0, min(r[1] for r in rader)) - spann * 0.22, max(0, max(r[1] for r in rader)) + spann * 0.22)
    if referens is not None:
        ax.axvline(referens, color=MASSING, linestyle='--', linewidth=1.4)
        if referens_text:
            ax.text(referens, n - 0.35, f' {referens_text}', color=MASSING, fontsize=9.5, va='bottom', ha='left' if referens >= 0 else 'right')
    ax.xaxis.set_major_formatter(_Axeltal(procent))
    ax.set_xlabel(enhet)
    if forklaring:
        from matplotlib.patches import Patch

        ax.legend(handles=[Patch(color=f, label=t) for t, f in forklaring.items()], loc='lower right')
    return spara(fig, fil, kalla)


def kurs_med_affarer(
    datum: Sequence[str],
    kurser: Sequence[float | None],
    *,
    titel: str,
    enhet: str,
    kalla: str,
    fil: str,
    affarer: Sequence[tuple] = (),
    nivaer: dict[str, float] | None = None,
    handelser: Sequence[tuple[str, str]] = (),
    jamforelse: tuple[str, Sequence[float | None]] | None = None,
    decimaler: int = 2,
) -> str:
    """Kursen dag för dag med mina affärer inritade – köp ▲ grönt, försäljning ▼ rött, på affärskursen –
    och frivilligt mina nivåer som vågräta linjer (nivaer = {'Målkurs': 33, 'Golv': 8.5}), händelser som
    lodräta markeringar (handelser = [('2026-10-21', 'FT: CVC')]) och en jämförelse indexerad till aktiens
    första kurs (jamforelse = ('OMXSPI', serie)). affarer = [('2026-10-09', 26.62, 'kop'), ...]."""
    fig, ax = ny(titel)
    x = list(range(len(datum)))
    pos = {str(d)[:10]: i for i, d in enumerate(datum)}
    punkter = [(xi, v) for xi, v in zip(x, kurser) if v is not None]
    ax.plot([p[0] for p in punkter], [p[1] for p in punkter], color=GRON, linewidth=2.4, label='Kursen')
    if jamforelse:
        namn, serie = jamforelse
        bas_aktie = next(v for v in kurser if v is not None)
        bas_j = next(v for v in serie if v is not None)
        jp = [(xi, v / bas_j * bas_aktie) for xi, v in zip(x, serie) if v is not None]
        ax.plot([p[0] for p in jp], [p[1] for p in jp], color=DAMPAT, linewidth=1.4, linestyle='--', label=f'{namn}, samma start')
    kop = [(pos[str(d)[:10]], k) for d, k, typ, *_ in affarer if str(d)[:10] in pos and typ == 'kop']
    salj = [(pos[str(d)[:10]], k) for d, k, typ, *_ in affarer if str(d)[:10] in pos and typ != 'kop']
    if kop:
        ax.scatter([p[0] for p in kop], [p[1] for p in kop], marker='^', s=90, color=LJUSGRON, edgecolor='white', linewidth=0.8, zorder=5, label='Köp')
    if salj:
        ax.scatter([p[0] for p in salj], [p[1] for p in salj], marker='v', s=90, color=ROD, edgecolor='white', linewidth=0.8, zorder=5, label='Försäljning')
    for namn, niva in (nivaer or {}).items():
        ax.axhline(niva, color=MASSING, linestyle='--', linewidth=1.2)
        ax.text(x[0], niva, f' {namn} {_tal(niva, decimaler if niva < 100 else 0)}', color=MASSING, fontsize=9.5, va='bottom', ha='left',
                bbox={'facecolor': 'white', 'edgecolor': 'none', 'pad': 1, 'alpha': 0.85})
    ymax = ax.get_ylim()[1]
    for d, text in handelser:
        if str(d)[:10] in pos:
            xi = pos[str(d)[:10]]
            ax.axvline(xi, color=LINJE, linewidth=1.2, zorder=0)
            ax.text(xi, ymax, f' {text} ', rotation=90, va='top', ha='right', fontsize=8.5, color=DAMPAT,
                    bbox={'facecolor': 'white', 'edgecolor': 'none', 'pad': 0.5, 'alpha': 0.85})
    steg = max(1, len(datum) // 10)
    ax.set_xticks(x[::steg], [_datumtext(d) for d in list(datum)[::steg]])
    ax.set_ylabel(enhet)
    _axelformat(ax)
    ax.legend(loc='best')
    return spara(fig, fil, kalla)


def kurs_mot_varden(
    rader: Sequence[dict],
    *,
    titel: str,
    kalla: str,
    fil: str,
    tak: float = 100,
) -> str:
    """Var kursen står mot mina egna nivåer – en rad per bolag, kursen i mitten (0 %) och nivåerna som punkter på
    avståndet från kursen: rött under, grönt över. rader = [{'namn': 'Verisure', 'kurs': 10.86, 'valuta': 'EUR',
    'nivaer': {'Golv': 8.5, 'Bas': 14.6, 'Målkurs': 14}}, ...] – sorteras efter största uppsidan. En nivå längre bort
    än tak procent ritas vid taket med en pil och sitt verkliga avstånd i texten."""
    def uppsida(r):
        return max(((v / r['kurs'] - 1) * 100 for v in r['nivaer'].values()), default=0)

    rader = sorted(rader, key=uppsida)
    n = len(rader)
    fig, ax = ny(titel, storlek=(10, max(3.6, 0.8 * n + 1.6)))
    _titel_over_figuren(fig, ax, titel)
    alla = [0.0]
    for yi, r in enumerate(rader):
        avst = {k: (v / r['kurs'] - 1) * 100 for k, v in r['nivaer'].items()}
        ritat = {k: max(-tak, min(tak, a)) for k, a in avst.items()}
        alla += list(ritat.values())
        lo, hi = min([0, *ritat.values()]), max([0, *ritat.values()])
        ax.plot([lo, hi], [yi, yi], color=LINJE, linewidth=5, solid_capstyle='round', zorder=1)
        # Etiketterna läggs växelvis över och under linjen, så att närliggande nivåer inte skriver över varandra.
        for j, (k, a) in enumerate(sorted(avst.items(), key=lambda kv: kv[1])):
            x = ritat[k]
            farg = ROD if a < 0 else GRON
            utanfor = abs(a) > tak
            ax.scatter([x], [yi], s=70 if utanfor else 60, color=farg, zorder=3, marker=('>' if a > 0 else '<') if utanfor else 'o')
            over = j % 2 == 0
            ax.text(x, yi + (0.2 if over else -0.22), f'{k} {_procent(a, 0)}', ha='center', va='bottom' if over else 'top', fontsize=8.5, color=farg,
                    bbox={'facecolor': 'white', 'edgecolor': 'none', 'pad': 0.6, 'alpha': 0.85}, zorder=6)
        ax.scatter([0], [yi], s=110, color=GRAFIT, marker='D', zorder=4)
    def kurstext(k):
        return _tal(k, 2 if k < 100 else (1 if k < 1000 else 0))

    ax.set_yticks(list(range(n)), [f"{r['namn']}\n{kurstext(r['kurs'])} {r.get('valuta', 'kr')}" for r in rader])
    ax.grid(axis='y', visible=False)
    ax.grid(axis='x', visible=True)
    ax.axvline(0, color=GRAFIT, linewidth=0.8)
    spann = max(abs(a) for a in alla) or 10
    ax.set_xlim(min(alla) - spann * 0.15, max(alla) + spann * 0.15)
    ax.set_ylim(-0.6, n - 0.2)
    ax.xaxis.set_major_formatter(_Axeltal(True))
    ax.set_xlabel('Avstånd från kursen (◆ = kursen i dag)')
    return spara(fig, fil, kalla)


def flode(
    steg: Sequence[tuple[str, Sequence[str]]],
    titel: str,
    kalla: str,
    fil: str,
    *,
    under: str | None = None,
    markera: Sequence[int] = (),
) -> str:
    """Ett flöde i rutor med pilar – affärsmodellen, värdekedjan, hur bolaget tjänar pengar, kapitalets väg. Varje steg
    är (rubrik, rader) med högst tre korta rader; markera pekar ut rutorna där bolaget står (fylls i grönt).
    under: en rad under flödet (t.ex. vem som betalar vem). Högst sex steg, så att rutorna förblir läsbara."""
    if not 1 <= len(steg) <= 6:
        raise ValueError('Ett flöde har ett till sex steg.')
    _stil()
    n = len(steg)
    fig, ax = plt.subplots(figsize=(10, 3.4 if under else 3.0), dpi=160)
    ax.set_axis_off()
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    fig.suptitle(titel, x=0.01, ha='left', fontsize=14, fontweight='bold', color=GRAFIT)
    mellanrum = 0.035
    bredd = (1 - mellanrum * (n - 1)) / n
    y0, h = 0.22 if under else 0.14, 0.62
    for i, (rubrik, rader) in enumerate(steg):
        x = i * (bredd + mellanrum)
        vald = i in markera
        ax.add_patch(plt.Rectangle((x, y0), bredd, h, facecolor=GRON if vald else '#ffffff', edgecolor=GRON if vald else LINJE, linewidth=1.2))
        farg = '#ffffff' if vald else GRAFIT
        ax.text(x + bredd / 2, y0 + h - 0.1, rubrik, ha='center', va='top', fontsize=11, fontweight='bold', color=farg, wrap=True)
        for j, rad in enumerate(list(rader)[:3]):
            ax.text(x + bredd / 2, y0 + h - 0.3 - j * 0.14, rad, ha='center', va='top', fontsize=9, color=farg if vald else DAMPAT)
        if i < n - 1:
            ax.annotate('', xy=(x + bredd + mellanrum - 0.004, y0 + h / 2), xytext=(x + bredd + 0.004, y0 + h / 2),
                        arrowprops={'arrowstyle': '-|>', 'color': MASSING, 'lw': 1.6, 'mutation_scale': 14})
    if under:
        ax.text(0.5, 0.06, under, ha='center', va='bottom', fontsize=9.5, color=DAMPAT, style='italic')
    return spara(fig, fil, kalla)


def vattenfall(
    etiketter: Sequence[str],
    varden: Sequence[float],
    titel: str,
    enhet: str,
    kalla: str,
    fil: str,
    *,
    start: tuple[str, float] | None = None,
    slut_etikett: str = 'Summa',
    decimaler: int = 1,
) -> str:
    """Ett vattenfall – tillväxtens delar (organiskt, förvärv, valuta), resultatbryggan från ett år till nästa, eller
    värdet från basfallet till uppsidan: varje del som ett steg upp (grönt) eller ned (rött) och summan sist i grafit.
    start: (etikett, värde) för en första stapel från noll (t.ex. fjolårets resultat)."""
    _stil()
    fig, ax = plt.subplots(figsize=(10, 5.2), dpi=160)
    fig.suptitle(titel, x=0.01, ha='left', fontsize=14, fontweight='bold', color=GRAFIT)
    namn: list[str] = []
    niva = 0.0
    x = 0
    if start:
        ax.bar(x, start[1], color=DAMPAT, width=0.62)
        ax.text(x, start[1], f' {_tal(start[1], decimaler)}', ha='center', va='bottom', fontsize=9.5, color=GRAFIT)
        namn.append(start[0])
        niva = start[1]
        x += 1
    for et, v in zip(etiketter, varden):
        ax.bar(x, v, bottom=niva, color=LJUSGRON if v >= 0 else ROD, width=0.62)
        topp = niva + max(v, 0)
        ax.text(x, topp, f' {"+" if v >= 0 else "−"}{_tal(abs(v), decimaler)}', ha='center', va='bottom', fontsize=9.5, color=GRAFIT)
        ax.plot([x - 0.31, x + 0.69], [niva + v, niva + v], color=LINJE, lw=0.8)
        niva += v
        namn.append(et)
        x += 1
    ax.bar(x, niva, color=GRAFIT, width=0.62)
    ax.text(x, niva, f' {_tal(niva, decimaler)}', ha='center', va='bottom', fontsize=9.5, color=GRAFIT, fontweight='bold')
    namn.append(slut_etikett)
    ax.set_xticks(range(len(namn)))
    ax.set_xticklabels(namn)
    ax.set_ylabel(enhet)
    _axelformat(ax)
    return spara(fig, fil, kalla)


def tidsserier(
    serier: dict[str, Sequence[tuple[str, float | None]]],
    *,
    titel: str,
    enhet: str,
    kalla: str,
    fil: str,
    procent: bool = False,
    fran: str | None = None,
    index100: bool = False,
    framhav: str | None = None,
    medel: dict[str, float] | None = None,
    referens: float | None = None,
    referens_text: str = '',
    decimaler: int = 1,
) -> str:
    """Tidsserier med många punkter – veckovärden över flera år – som rena linjer: värderingen över tid mot sitt snitt,
    kursen mot estimaten, kursen mot index, konsensus över tid (serierna i min Excelmodell, scripts/modell_las.py).
    serier: namn -> [(ÅÅÅÅ-MM-DD, värde), …]; ett värde som saknas (None) bryter linjen.
      fran      första dagen som visas, t.ex. fem år före sista datum,
      index100  varje serie räknas om till 100 där den börjar – en serie som börjar senare startar på linjen framhav,
                så att avståndet mellan linjerna är förändringen i kvoten mellan dem (kursen mot estimatet = multipeln),
      framhav   serien som ritas kraftigast (kursen); utan den första serien,
      medel     namn -> nivå: en streckad linje i seriens färg (multipelns snitt i fönstret),
      referens  en vågrät linje för alla (t.ex. 100, eller 15 %).
    Varje linje får sitt namn och sitt sista värde vid linjens slut i stället för en förklaringsruta."""
    import datetime as _dt
    import math as _m

    import matplotlib.dates as mdates

    if not serier:
        raise ValueError('Inga serier att rita.')
    start = _dt.date.fromisoformat(fran[:10]) if fran else None
    data: dict[str, list[tuple[_dt.date, float | None]]] = {}
    for namn, punkter in serier.items():
        rad = []
        for d, v in punkter:
            dag = d if isinstance(d, _dt.date) else _dt.date.fromisoformat(str(d)[:10])
            if start is None or dag >= start:
                rad.append((dag, None if v is None or (isinstance(v, float) and _m.isnan(v)) else float(v)))
        rad.sort(key=lambda t: t[0])
        if any(v is not None for _, v in rad):
            data[namn] = rad
    if not data:
        raise ValueError('Serierna har inga värden i fönstret.')
    huvud = framhav if framhav in data else None
    if index100:
        bas_namn = huvud or next(iter(data))
        h = data[bas_namn]
        bas = next(v for _, v in h if v is not None)
        hix = [(d, None if v is None else v / bas * 100) for d, v in h]

        def niva(dag):  # huvudseriens index den dagen (senaste värdet på eller före dagen) – där en senare serie tar vid
            n = 100.0
            for d, v in hix:
                if d > dag:
                    break
                if v is not None:
                    n = v
            return n

        om = {bas_namn: hix}
        for namn, rad in data.items():
            if namn == bas_namn:
                continue
            d0, v0 = next((d, v) for d, v in rad if v is not None)
            ankare = niva(d0)
            om[namn] = [(d, None if v is None or not v0 else v / v0 * ankare) for d, v in rad]
        data = {namn: om[namn] for namn in data}
    fig, ax = ny(titel)
    forsta = min(r[0][0] for r in data.values())
    sista = max(r[-1][0] for r in data.values())
    slut = []
    # Serien som lyfts fram är grafitgrå när den har sällskap; de andra får sajtens färger i den ordning de står.
    ovriga = [namn for namn in data if namn != huvud]
    vit = {'boxstyle': 'round,pad=0.15', 'facecolor': 'white', 'edgecolor': 'none', 'alpha': 0.9}
    for namn, rad in data.items():
        farg = GRAFIT if namn not in ovriga else SERIER[ovriga.index(namn) % len(SERIER)]
        x = [mdates.date2num(d) for d, _ in rad]
        y = [float('nan') if v is None else v for _, v in rad]
        ax.plot(x, y, color=farg, linewidth=2.4 if namn == huvud else 1.7, zorder=3 if namn == huvud else 2, solid_capstyle='round')
        sist = next(((d, v) for d, v in reversed(rad) if v is not None), None)
        if sist:
            slut.append([sist[1], namn, farg, sist[0]])
        if medel and namn in medel and medel[namn] is not None:
            ax.axhline(medel[namn], color=farg, linestyle=(0, (4, 3)), linewidth=1, zorder=1)
            ax.text(mdates.date2num(forsta), medel[namn], f' snitt {_tal(medel[namn], decimaler)}{" %" if procent else ""}', color=farg, fontsize=8.5, va='bottom', ha='left', bbox=vit, zorder=4)
    if referens is not None:
        ax.axhline(referens, color=DAMPAT, linestyle='--', linewidth=1, zorder=1)
        if referens_text:
            ax.text(mdates.date2num(forsta), referens, f' {referens_text}', color=DAMPAT, fontsize=8.5, va='bottom', ha='left', bbox=vit, zorder=4)
    # Namnet och sista värdet där linjen slutar; etiketter som hamnar för nära varandra flyttas isär.
    lo, hi = ax.get_ylim()
    steg = (hi - lo) * 0.052
    slut.sort(key=lambda t: t[0])
    plats = []
    for v, *_ in slut:
        y = v if not plats else max(v, plats[-1] + steg)
        plats.append(y)
    over = max(0.0, (plats[-1] if plats else hi) - (hi - steg * 0.4))
    plats = [y - over for y in plats]
    langst = max((len(f'{namn} {_tal(v, decimaler)}') for v, namn, *_ in slut), default=0)
    dagar = max(1, (sista - forsta).days)
    ax.set_xlim(mdates.date2num(forsta), mdates.date2num(sista) + dagar * min(0.5, 0.03 + 0.011 * langst))
    for (v, namn, farg, dag), y in zip(slut, plats):
        ax.annotate(f'{namn} {_tal(v, decimaler)}{" %" if procent else ""}', xy=(mdates.date2num(dag), v), xytext=(mdates.date2num(dag) + dagar * 0.012, y),
                    color=farg, fontsize=9.5, va='center', ha='left', fontweight='bold' if namn == huvud else 'normal', bbox=vit, zorder=5)
    # Skalstrecken står bara där det finns data – utrymmet för etiketterna till höger får inga årtal.
    if dagar > 900:
        hopp = 1 if dagar < 365 * 9 else 2
        ar = [a for a in range(forsta.year + (0 if (forsta.month, forsta.day) == (1, 1) else 1), sista.year + 1) if (a - forsta.year) % hopp == 0 or hopp == 1]
        ax.set_xticks([mdates.date2num(_dt.date(a, 1, 1)) for a in ar], [str(a) for a in ar])
    else:
        hopp = 3 if dagar > 400 else 1
        manader, d = [], _dt.date(forsta.year, forsta.month, 1)
        while d <= sista:
            if d >= forsta and (d.month - 1) % hopp == 0:
                manader.append(d)
            d = _dt.date(d.year + (d.month == 12), d.month % 12 + 1, 1)
        ax.set_xticks([mdates.date2num(m_) for m_ in manader], [f'{_MANAD[m_.month - 1]} {m_.year % 100:02d}' for m_ in manader])
    ax.set_ylabel(enhet)
    _axelformat(ax, procent=procent, decimaler=0)
    return spara(fig, fil, kalla)


def _prov(mapp: str) -> Iterable[str]:
    """Provbilder för att se stilen: python3 scripts/graf.py <mapp>."""
    ar = [str(a) for a in range(2016, 2026)]
    yield staplar_och_linje(ar, [136, 178, 233, 281, 386, 470, 514, 575, 638, 717], [3.1, 2.3, 5.3, 5.2, 5.9, 5.3, 2.4, 6.4, 10.8, 11.2],
                            titel='Exempel: omsättning och rörelsemarginal', enhet_staplar='Omsättning, mdr USD', enhet_linje='Rörelsemarginal, %',
                            kalla='Exempeldata', fil=f'{mapp}/staplar.png')
    yield linjer(ar, {'ROIC': [9, 8, 14, 13, 14, 11, 4, 12, 17, 18]}, titel='Exempel: ROIC', enhet='%', procent=True, referens=15,
                 referens_text='15 %', kalla='Exempeldata', fil=f'{mapp}/linjer.png')
    yield scenarier(240.35, {'Nedsida': 95, 'Basfall': 240, 'Uppsida': 412}, valuta='USD', per_ar={'Nedsida': -9, 'Basfall': 9, 'Uppsida': 21},
                    titel='Exempel: de tre fallen mot dagens kurs', kalla='Exempeldata', fil=f'{mapp}/scenarier.png')
    import datetime as _dt
    import math as _m
    hist = [((_dt.date(2021, 11, 19) + _dt.timedelta(days=7 * i)).isoformat(), round(30 * _m.exp(0.004 * i + 0.25 * _m.sin(i / 20)), 2)) for i in range(262)]
    yield riskreward(hist, hist[-1][1], {'Uppsida': {'varde': hist[-1][1] * 2.4, 'text': 'P/E 22 · vinst +17 % per år'},
                                         'Basfall': {'varde': hist[-1][1] * 1.6, 'text': 'P/E 17 · vinst +11 % per år'},
                                         'Nedsida': {'varde': hist[-1][1] * 0.65, 'text': 'P/E 11 · vinst +1 % per år'}},
                     valuta='USD', horisont_ar=5, krav=krav_ur_wacc(8, 120, 1000), wacc=8, titel='Exempel: risk/reward på fem års sikt',
                     drivare={'Uppsida': {'oms': 9, 'marginal_idag': 18, 'marginal_horisont': 22, 'aterkop': 2},
                              'Basfall': {'oms': 6, 'marginal_idag': 18, 'marginal_horisont': 19.5, 'aterkop': 2, 'ovrigt': -0.5},
                              'Nedsida': {'oms': 1, 'marginal_idag': 18, 'marginal_horisont': 15, 'aterkop': 1, 'ovrigt': -1}},
                     marginal_historik=(14.0, 20.5),
                     kalla='Exempeldata',
                     fil=f'{mapp}/riskreward.png')
    yield flode([('Tillverkare', ['Jost, SAF-Holland', 'tillverkar kopplingar']), ('Lastbilstillverkare', ['Daimler, Volvo, Paccar', 'monterar på fabrik']),
                 ('Återförsäljare', ['verkstäder och', 'reservdelsgrossister']), ('Åkerier', ['köper och byter ut', 'var 5–7 år'])],
                titel='Exempel: var bolaget står i värdekedjan', kalla='Exempeldata', fil=f'{mapp}/flode.png', markera=[0],
                under='Bolaget får betalt av lastbilstillverkarna (60 %) och av eftermarknaden (40 %).')
    yield vattenfall(['Organiskt', 'Förvärv', 'Valuta'], [4.1, 5.2, -1.3], titel='Exempel: tillväxtens delar 2025', enhet='Tillväxt, %',
                     kalla='Exempeldata', fil=f'{mapp}/vattenfall.png', slut_etikett='Rapporterat')
    pe = [(d, round(18 + 5 * _m.sin(i / 30) + 0.01 * i, 1)) for i, (d, _) in enumerate(hist)]
    ev = [(d, round(13 + 3 * _m.sin(i / 26 + 1), 1)) for i, (d, _) in enumerate(hist)]
    yield tidsserier({'P/E': pe, 'EV/EBIT': ev}, titel='Exempel: värderingen på kommande tolv månaders estimat', enhet='Multipel, gånger',
                     medel={'P/E': sum(v for _, v in pe) / len(pe), 'EV/EBIT': sum(v for _, v in ev) / len(ev)}, kalla='Exempeldata',
                     fil=f'{mapp}/tidsserier.png')
    yield tidsserier({'Kurs': hist, 'Vinst per aktie': [(d, round(2 * _m.exp(0.003 * i), 3)) for i, (d, _) in enumerate(hist)],
                      'Omsättning': [(d, round(500 * _m.exp(0.0018 * i), 1)) for i, (d, _) in enumerate(hist) if i > 60]}, index100=True, framhav='Kurs',
                     referens=100, titel='Exempel: kursen mot estimaten (start = 100)', enhet='Index', kalla='Exempeldata', fil=f'{mapp}/tidsserier-index.png', decimaler=0)


if __name__ == '__main__':
    import sys

    for f in _prov(sys.argv[1] if len(sys.argv) > 1 else 'graf-prov'):
        print(f, os.path.getsize(f))
