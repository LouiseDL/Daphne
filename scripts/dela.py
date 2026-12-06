#!/usr/bin/env python3
"""Delningen: kopierar det jag delat (delat/ut/, Workern POST /api/dela) till mottagarens repo (sedan 6 december 2026).

Körs av arbetsflödet Dela (.github/workflows/dela.yml) när ett utskick kommit. För varje utskick som inte står i
delat/skickat.yaml:

- analys, forstudie, djupdykning: filen kopieras till samma sorts mapp hos mottagaren med id:t `<id>-fran-<namn>`, med
  bilderna och PDF:en, och får `fran`, `delat` och `delat_text` i huvudet – mottagarens sajt visar den som vanligt,
  märkt "Delat av …". En rad i mottagarens delat/in/ pekar på den. Har mottagaren `ta_emot: separat` i sin
  delning.yaml läggs kopian i stället i delat/kopior/ (bilderna i public/mottaget/) och syns bara under Delat.
- onepager: delningslänken ur onepager/delat.yaml (PDF:en som går att läsa utan inloggning) skickas som en rad i
  mottagarens delat/in/.
- tanke: texten blir en rad i mottagarens delat/in/.

Ett utskick som innehåller något av orden i `stoppord` (delning.yaml) skickas inte – det står som stoppat. Mottagarens
kontroll (scripts/kontroll.py i hennes eller hans repo) körs före push; går den inte igenom skickas inget och felet
står i delat/skickat.yaml. Inställningen och nyckeln: delning.yaml och hemligheten DELA_TOKEN. Detaljerna: docs/delning.md.

Miljövariabler: DELA_TOKEN (krävs), PROVKORNING=true (gör allt utom push och sparar inget).
"""
import datetime as dt
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

import yaml

ROT = Path(__file__).resolve().parent.parent
UT = ROT / 'delat' / 'ut'
SKICKAT = ROT / 'delat' / 'skickat.yaml'
MOTTAGARE = Path('/tmp/dela-mottagare')
PROV = os.environ.get('PROVKORNING', '').strip().lower() in ('1', 'true', 'ja', 'yes')
RADER = []


def logg(s=''):
    print(s, flush=True)
    RADER.append(s)
    p = os.environ.get('GITHUB_STEP_SUMMARY')
    if p:
        with open(p, 'a', encoding='utf-8') as f:
            f.write(s + '\n')


def slug(s):
    s = str(s).lower().replace('å', 'a').replace('ä', 'a').replace('ö', 'o')
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')[:30] or 'okand'


def huvud_och_text(text):
    """(huvudet som dict, resten) ur en Markdown-fil med YAML-huvud."""
    if not text.startswith('---\n'):
        return {}, text
    slut = text.index('\n---\n', 4)
    return yaml.safe_load(text[4:slut]) or {}, text[slut + 5:]


def skriv_md(p, huvud, text):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text('---\n' + yaml.safe_dump(huvud, allow_unicode=True, sort_keys=False, width=1000) + '---\n' + text, encoding='utf-8')


def stoppat(text, stoppord):
    for o in stoppord:
        if o and re.search(r'(?<!\w)' + re.escape(o) + r'(?!\w)', text):
            return o
    return None


def git(*args, cwd):
    return subprocess.run(['git', *args], cwd=cwd, check=True, capture_output=True, text=True).stdout


def hitta(mapp, id_):
    """Filen <id>.md någonstans under mappen (analyser/<bolag>/, forstudier/ÅÅÅÅ/ …)."""
    tr = list((ROT / mapp).glob(f'**/{id_}.md'))
    return tr[0] if tr else None


def kopiera_sak(u, inst, dag, separat=False):
    """Kopierar en analys, förstudie eller djupdykning. Returnerar raden i delat/in, eller kastar ValueError
    (PermissionError för ett stoppord). separat (mottagarens delning.yaml: ta_emot: separat): kopian läggs i
    delat/kopior/<nytt id>.md med bilderna och PDF:en i public/mottaget/<nytt id>/, och syns bara under Delat – inte
    bland mottagarens egna förstudier, djupdykningar och analyser."""
    typ, id_ = u['typ'], u['id']
    mapp = {'analys': 'analyser', 'forstudie': 'forstudier', 'djupdykning': 'djupdykningar'}[typ]
    bildrot = {'analys': 'bilder/analyser', 'forstudie': 'bilder/forstudie', 'djupdykning': 'bilder/djupdykning'}[typ]
    kalla = hitta(mapp, id_)
    if not kalla:
        raise ValueError(f'{mapp}/…/{id_}.md finns inte')
    text = kalla.read_text(encoding='utf-8')
    if (o := stoppat(text, inst['stoppord'])):
        raise PermissionError(f'innehåller "{o}"')
    nytt = f'{id_}-fran-{slug(inst["fran"])}'
    del_ = kalla.relative_to(ROT / mapp).parent  # bolaget (analyser) eller året (förstudier, djupdykningar)
    bilddel = (del_ / id_) if typ == 'analys' else Path(id_)
    pdf_gammal = f'/analyser/{del_.as_posix()}/{id_}.pdf'
    if separat:
        bild_ny, pdf_ny = f'/mottaget/{nytt}/bilder/', f'/mottaget/{nytt}/{nytt}.pdf'
    else:
        bild_ny = f'/{bildrot}/{((del_ / nytt) if typ == "analys" else Path(nytt)).as_posix()}/'
        pdf_ny = f'/analyser/{del_.as_posix()}/{nytt}.pdf'
    byt = lambda s: s.replace(f'/{bildrot}/{bilddel.as_posix()}/', bild_ny).replace(pdf_gammal, pdf_ny)  # noqa: E731
    huvud, kropp = huvud_och_text(text)
    kropp = byt(kropp)
    huvud = yaml.safe_load(byt(yaml.safe_dump(huvud, allow_unicode=True, sort_keys=False, width=1000))) or {}
    for k in ('tes', 'drive', 'markeringar'):
        huvud.pop(k, None)
    if isinstance(huvud.get('original'), dict) and not str(huvud['original'].get('url', '')).startswith('/'):
        huvud['original'].pop('url', None)
        if typ == 'analys' and huvud.get('pdf'):
            huvud['original']['url'] = huvud['pdf']
    huvud.update({'fran': inst['fran'], 'delat': dag})
    if u.get('text'):
        huvud['delat_text'] = u['text']
    if separat:
        huvud['slag'] = typ
        skriv_md(MOTTAGARE / 'delat' / 'kopior' / f'{nytt}.md', huvud, kropp)
        bild_mal = MOTTAGARE / 'public' / 'mottaget' / nytt / 'bilder'
        pdf_mal = MOTTAGARE / 'public' / 'mottaget' / nytt / f'{nytt}.pdf'
        lank = f'/delat-med-mig/{nytt}/'
    else:
        skriv_md(MOTTAGARE / mapp / del_ / f'{nytt}.md', huvud, kropp)
        bild_mal = MOTTAGARE / 'public' / bildrot / ((del_ / nytt) if typ == 'analys' else Path(nytt))
        pdf_mal = MOTTAGARE / 'public' / 'analyser' / del_ / f'{nytt}.pdf'
        lank = {'analys': f'/analyser/{nytt}/', 'forstudie': f'/forstudie/{nytt}/', 'djupdykning': f'/djupdykning/{nytt}/'}[typ]
    bild_fran = ROT / 'public' / bildrot / bilddel
    if bild_fran.is_dir():
        shutil.copytree(bild_fran, bild_mal, dirs_exist_ok=True)
    pdf = ROT / 'public' / 'analyser' / del_ / f'{id_}.pdf'
    if typ == 'analys' and pdf.exists():
        pdf_mal.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(pdf, pdf_mal)
    titel = u.get('titel') or huvud.get('titel') or huvud.get('namn') or id_
    return {'typ': typ, 'fran': inst['fran'], 'titel': str(titel), 'lank': lank, **({'text': u['text']} if u.get('text') else {})}


def onepager_rad(u, inst):
    """Delningslänken ur onepager/delat.yaml ({bolag: {lank, sedan}}) – PDF:en som går att läsa utan inloggning."""
    fil = ROT / 'onepager' / 'delat.yaml'
    lankar = (yaml.safe_load(fil.read_text(encoding='utf-8')) or {}) if fil.exists() else {}
    post = lankar.get(u['id']) if isinstance(lankar, dict) else None
    if not isinstance(post, dict) or not post.get('lank') or not inst['adress']:
        raise ValueError('one-pagern saknar delningslänk, eller adress saknas i delning.yaml')
    lank = f'{inst["adress"].rstrip("/")}/delat/{post["lank"]}/{u["id"]}-one-pager.pdf'
    return {'typ': 'onepager', 'fran': inst['fran'], 'titel': u.get('titel') or f'One-pager {u["id"]}', 'lank': lank, **({'text': u['text']} if u.get('text') else {})}


def main():
    inst = yaml.safe_load((ROT / 'delning.yaml').read_text(encoding='utf-8')) or {}
    inst = {'med': str(inst.get('med') or ''), 'repo': str(inst.get('repo') or ''), 'fran': str(inst.get('fran') or ''),
            'adress': str(inst.get('adress') or ''), 'stoppord': [str(x) for x in inst.get('stoppord') or []]}
    if not re.fullmatch(r'[\w.-]+/[\w.-]+', inst['repo']) or not inst['fran']:
        logg('Delningen är inte inställd (delning.yaml: repo och fran).')
        return
    token = os.environ.get('DELA_TOKEN', '').strip()
    skickat = yaml.safe_load(SKICKAT.read_text(encoding='utf-8')) if SKICKAT.exists() else {}
    skickat = skickat or {}
    nya = sorted(p for p in UT.glob('**/*.yaml') if p.relative_to(UT).with_suffix('').as_posix() not in skickat)
    if not nya:
        logg('Inga nya utskick.')
        return
    if not token:
        logg('::error::Hemligheten DELA_TOKEN saknas – inget skickades.')
        for p in nya:
            skickat[p.relative_to(UT).with_suffix('').as_posix()] = {'status': 'fel', 'orsak': 'nyckeln DELA_TOKEN saknas'}
        spara(skickat)
        return

    if MOTTAGARE.exists():
        shutil.rmtree(MOTTAGARE)
    adress = os.environ.get('DELA_TEST_URL') or f'https://x-access-token:{token}@github.com/{inst["repo"]}.git'  # DELA_TEST_URL: en lokal kopia vid prov
    subprocess.run(['git', 'clone', '--quiet', '--depth', '5', adress, str(MOTTAGARE)], check=True)
    mott = MOTTAGARE / 'delning.yaml'
    separat = ((yaml.safe_load(mott.read_text(encoding='utf-8')) or {}).get('ta_emot') == 'separat') if mott.exists() else False
    idag = dt.date.today().isoformat()
    klara, titlar = [], []
    for p in nya:
        nyckel = p.relative_to(UT).with_suffix('').as_posix()
        u = yaml.safe_load(p.read_text(encoding='utf-8')) or {}
        dag = str(u.get('skriven') or idag)[:10]
        try:
            if u.get('typ') == 'tanke':
                if (o := stoppat(u.get('text', ''), inst['stoppord'])):
                    raise PermissionError(f'innehåller "{o}"')
                rad = {'typ': 'tanke', 'fran': inst['fran'], 'titel': u.get('titel') or 'En tanke', 'text': u.get('text', '')}
            elif u.get('typ') == 'onepager':
                rad = onepager_rad(u, inst)
            elif u.get('typ') in ('analys', 'forstudie', 'djupdykning'):
                rad = kopiera_sak(u, inst, dag, separat)
            else:
                raise ValueError(f'okänd typ {u.get("typ")!r}')
            rad['delat'] = str(u.get('skriven') or idag)
            mal = MOTTAGARE / 'delat' / 'in' / dag[:4] / f'{Path(nyckel).name}-fran-{slug(inst["fran"])}.yaml'
            mal.parent.mkdir(parents=True, exist_ok=True)
            mal.write_text(yaml.safe_dump(rad, allow_unicode=True, sort_keys=False, width=1000), encoding='utf-8')
            klara.append(nyckel)
            titlar.append(rad['titel'])
            logg(f'- {nyckel}: {rad["titel"]}')
        except PermissionError as e:
            skickat[nyckel] = {'status': 'stoppat', 'orsak': str(e), 'dag': idag}
            logg(f'- {nyckel}: stoppat – {e}')
        except Exception as e:  # noqa: BLE001
            skickat[nyckel] = {'status': 'fel', 'orsak': str(e)[:200], 'dag': idag}
            logg(f'- {nyckel}: fel – {e}')

    if klara:
        kontroll = subprocess.run([sys.executable, 'scripts/kontroll.py'], cwd=MOTTAGARE, capture_output=True, text=True)
        if kontroll.returncode != 0:
            orsak = 'mottagarens kontroll stoppade: ' + (kontroll.stdout.strip().splitlines() or ['okänt'])[-1][:160]
            logg(f'::error::{orsak}\n{kontroll.stdout[-3000:]}')
            for n in klara:
                skickat[n] = {'status': 'fel', 'orsak': orsak, 'dag': idag}
        elif not PROV:
            git('config', 'user.name', f'Delning från {inst["fran"]}', cwd=MOTTAGARE)
            git('config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com', cwd=MOTTAGARE)
            git('add', '-A', cwd=MOTTAGARE)
            git('commit', '--quiet', '-m', f'Delat från {inst["fran"]}: {", ".join(titlar)[:180]}', cwd=MOTTAGARE)
            for forsok in range(3):
                try:
                    git('pull', '--rebase', '--quiet', cwd=MOTTAGARE)
                    git('push', '--quiet', cwd=MOTTAGARE)
                    break
                except subprocess.CalledProcessError as e:
                    if forsok == 2:
                        for n in klara:
                            skickat[n] = {'status': 'fel', 'orsak': 'push till mottagarens repo misslyckades', 'dag': idag}
                        logg(f'::error::Push misslyckades: {e.stderr[-500:] if e.stderr else e}')
                        klara = []
            for n in klara:
                skickat[n] = {'status': 'skickat', 'dag': idag}
    if not PROV:
        spara(skickat)
    logg(f'{len(klara)} skickade till {inst["med"]} ({inst["repo"]}).')


def spara(skickat):
    SKICKAT.parent.mkdir(parents=True, exist_ok=True)
    SKICKAT.write_text('# Vad arbetsflödet Dela gjort med varje utskick i delat/ut/ – skrivs av scripts/dela.py, aldrig för hand.\n'
                       + yaml.safe_dump(skickat, allow_unicode=True, sort_keys=True, width=1000), encoding='utf-8')


if __name__ == '__main__':
    main()
