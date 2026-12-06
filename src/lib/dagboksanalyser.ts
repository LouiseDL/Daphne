// Analyser i dagboken, på skrivsidan (/dagbok/skriv/). När en affär loggas (Beslut) eller kompletteras kan en egen
// analys bifogas – Word, PowerPoint, Excel eller PDF – med knappen Bifoga analys, eller dras in i textrutan. Filen
// sparas direkt (Workern, POST /api/analys): originalet i repot och en sida på /analyser/<id>/, och texten får raden
// [Analys: <titel>](/analyser/<id>/) där markören stod. Texten hänvisar då till analysen i stället för att skriva av
// den. Bolagets analyser på sajten går att hänvisa till med ett klick. Veckokörningen läser in analysens text och för
// in den i Tes-banken; adressen ändras inte, så länken i det låsta inlägget håller. Under rutan visas analyserna som
// texten länkar till; × tar bort länken ur texten (filen ligger kvar i repot, där inget raderas).

const MAX_BYTE = 20 * 1024 * 1024; // samma gräns som ANALYS_MAX i worker/analyser.js
const FORMAT: Record<string, string> = { pdf: 'PDF', docx: 'Word', doc: 'Word', pptx: 'PowerPoint', ppt: 'PowerPoint', xlsx: 'Excel', xlsm: 'Excel' };
const ACCEPT = Object.keys(FORMAT)
  .map((x) => `.${x}`)
  .join(',');
const LANK = /\[([^\]\n]*)\]\(\/analyser\/([a-z0-9][a-z0-9-]*)\/\)/;
const PLATS = /\[Laddar upp analys …\]\(#analys-([a-z0-9]+)\)/;
const BADA = new RegExp(`${LANK.source}|${PLATS.source}`, 'g');
const LOKALA = 'noterat-analyser'; // analyser som laddats upp här efter att sajten byggdes
const platshallare = (id: string) => `[Laddar upp analys …](#analys-${id})`;
const reEsc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const andelse = (namn: string) => (namn.match(/\.([a-z0-9]{2,5})$/i)?.[1] ?? '').toLowerCase();
const mb = (n: number) => `${(n / 1048576).toLocaleString('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;
const storlek = (n: number) => (n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} kB` : mb(n));
const MAN_KORT = ['jan', 'feb', 'mars', 'apr', 'maj', 'juni', 'juli', 'aug', 'sep', 'okt', 'nov', 'dec'];
const kortDatum = (d: string) => (d ? `${Number(d.slice(8, 10))} ${MAN_KORT[Number(d.slice(5, 7)) - 1] ?? ''} ${d.slice(0, 4)}` : '');

/** En analys på sajten (eller nyss uppladdad här). */
export type AnalysInfo = { id: string; titel: string; bolagId: string; datum: string; datumText: string; format: string; status: string };
export type AnalysBolag = { id: string; namn: string };
export type Analyser = {
  /** Pågår någon uppladdning? */
  pagar(): boolean;
  /** Väntar tills alla uppladdningar är klara (lyckade eller inte). */
  klara(): Promise<void>;
  /** Efter att rutornas text ändrats utan inmatning (utkast återställt, formuläret tömt): städa och rita om. */
  uppdatera(): void;
  /** Bolaget eller portföljen har ändrats: rita om bolagets analyser att hänvisa till. */
  visa(): void;
};

type Svar = { id: string; sida: string; original: string; titel: string; format: string; storlek: number; varning?: string };
type Ruta = { ta: HTMLTextAreaElement; lista: HTMLElement; hjalp: HTMLElement; befintliga: HTMLElement; status: HTMLElement; signatur: string };

/** Titeln ur filnamnet: "Valmet_SOTP.xlsx" blir "Valmet SOTP". Hakparenteser och radbrytningar tas bort – titeln står i länktexten. */
export function titelAv(namn: string): string {
  return (
    namn
      .replace(/\.[a-z0-9]{2,5}$/i, '')
      .replace(/[_]+/g, ' ')
      .replace(/[[\]\r\n]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 100) || 'Analys'
  );
}

function base64(fil: Blob): Promise<string> {
  return new Promise((ok, fel) => {
    const r = new FileReader();
    r.onload = () => {
      const s = String(r.result);
      ok(s.slice(s.indexOf(',') + 1));
    };
    r.onerror = () => fel(r.error ?? new Error('Filen gick inte att läsa.'));
    r.readAsDataURL(fil);
  });
}

/** Skickar filen till Workern som base64 – med förloppet, eftersom en stor analys kan ta en stund på mobilen. */
async function skicka(fil: File, b: AnalysBolag, titel: string, framsteg: (andel: number) => void): Promise<Svar> {
  const data = await base64(fil);
  const q = new URLSearchParams({ namn: fil.name, bolag: b.id, bolagnamn: b.namn, titel });
  return new Promise((ok, fel) => {
    const x = new XMLHttpRequest();
    x.open('POST', `/api/analys?${q}`);
    x.setRequestHeader('Content-Type', 'application/octet-stream');
    x.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total) framsteg(e.loaded / e.total);
    };
    x.onload = () => {
      let j: Partial<Svar> & { fel?: string } = {};
      try {
        j = JSON.parse(x.responseText);
      } catch {
        j = {};
      }
      if (x.status >= 200 && x.status < 300 && j.sida && j.id) ok(j as Svar);
      else fel(new Error(j.fel || `Servern svarade ${x.status}.`));
    };
    x.onerror = () => fel(new Error('Sajten svarar inte – kontrollera nätet, eller ladda om sidan om inloggningen gått ut.'));
    x.send(data);
  });
}

function lokalaAnalyser(iBygget: Set<string>): AnalysInfo[] {
  try {
    const alla = JSON.parse(localStorage.getItem(LOKALA) ?? '[]') as (AnalysInfo & { sparad: string })[];
    const grans = Date.now() - 14 * 86400000;
    return alla.filter((a) => (Date.parse(a.sparad) || 0) > grans && !iBygget.has(a.id));
  } catch {
    return [];
  }
}
function sparaLokal(a: AnalysInfo) {
  try {
    const alla = (JSON.parse(localStorage.getItem(LOKALA) ?? '[]') as (AnalysInfo & { sparad: string })[]).filter((x) => x.id !== a.id);
    alla.push({ ...a, sparad: new Date().toISOString() });
    localStorage.setItem(LOKALA, JSON.stringify(alla.slice(-50)));
  } catch {
    /* privat läge: analysen syns i listan när sajten byggts om */
  }
}

export function kopplaAnalyser(
  rutorna: HTMLTextAreaElement[],
  o: { bolag: () => AnalysBolag | null; befintliga: AnalysInfo[]; fond: () => boolean },
): Analyser {
  const rutor: Ruta[] = [];
  const pagaende = new Map<string, Promise<void>>();
  const forlopp = new Map<string, { titel: string; andel: number }>(); // platshållarens id → uppladdningen
  const titlar = new Map<string, string>(); // analysens id → titel, för listan under rutan
  const iBygget = new Set(o.befintliga.map((a) => a.id));
  for (const a of o.befintliga) titlar.set(a.id, a.titel);
  let nr = 0;

  for (const ta of rutorna) {
    if (!ta) continue;
    // Efter bildernas rad (src/lib/dagboksbilder.ts) om den finns, annars direkt efter rutan.
    let ankare: Element = ta;
    while (ankare.nextElementSibling && /\b(bildlista|bildrad|bildstatus)\b/.test(ankare.nextElementSibling.className)) ankare = ankare.nextElementSibling;
    const falt = document.createElement('div');
    falt.className = 'analysfalt';
    falt.innerHTML = `<ul class="analyslista" hidden></ul><div class="analysrad"><button type="button" class="analys-knapp">Bifoga analys</button><span class="analys-hjalp"></span><input type="file" accept="${ACCEPT}" hidden /></div><div class="analys-befintliga" hidden></div><p class="analysstatus" role="status" hidden></p>`;
    ankare.after(falt);
    const r: Ruta = {
      ta,
      lista: falt.querySelector('.analyslista')!,
      hjalp: falt.querySelector('.analys-hjalp')!,
      befintliga: falt.querySelector('.analys-befintliga')!,
      status: falt.querySelector('.analysstatus')!,
      signatur: '',
    };
    rutor.push(r);

    const val = falt.querySelector<HTMLInputElement>('input[type="file"]')!;
    falt.querySelector('.analys-knapp')!.addEventListener('click', () => {
      if (!o.bolag()) {
        visaStatus(r, 'Välj bolaget först – analysen sparas under bolaget.');
        return;
      }
      val.click();
    });
    val.addEventListener('change', () => {
      const filer = [...(val.files ?? [])];
      val.value = '';
      if (filer.length) hantera(r, filer);
    });
    // Dras eller klistras en analys in i rutan tas den om hand här; bilder sköts av dagboksbilder.ts.
    ta.addEventListener('drop', (e) => {
      const filer = dokument(e.dataTransfer);
      if (!filer.length) return;
      e.preventDefault();
      ta.classList.remove('bild-dra');
      hantera(r, filer);
    });
    ta.addEventListener('paste', (e) => {
      const filer = dokument(e.clipboardData);
      if (!filer.length) return;
      e.preventDefault();
      hantera(r, filer);
    });
    let timer: number | undefined;
    ta.addEventListener('input', () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        rita(r);
        ritaBefintliga(r);
      }, 150);
    });
    r.lista.addEventListener('click', (e) => {
      const knapp = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-bort]');
      if (!knapp) return;
      const re = new RegExp(`\\[[^\\]\\n]*\\]\\(/analyser/${reEsc(knapp.dataset.bort!)}/\\)\\n{0,2}`);
      if (byt(r, re, '')) r.ta.focus();
    });
    r.befintliga.addEventListener('click', (e) => {
      const knapp = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-hanvisa]');
      if (!knapp || knapp.disabled) return;
      infoga(r.ta, `[Analys: ${knapp.dataset.titel}](/analyser/${knapp.dataset.hanvisa}/)`);
      rita(r, true);
      ritaBefintliga(r);
    });
  }

  function dokument(dt: DataTransfer | null | undefined): File[] {
    if (!dt) return [];
    const filer = Array.from(dt.files ?? []);
    if (!filer.length) for (const it of Array.from(dt.items ?? [])) if (it.kind === 'file') filer.push(...[it.getAsFile()].filter((f): f is File => Boolean(f)));
    return filer.filter((f) => FORMAT[andelse(f.name)]);
  }

  /** Lägger in text där markören står, med en tom rad före och efter – så att länken blir ett eget stycke. */
  function infoga(ta: HTMLTextAreaElement, text: string) {
    const start = ta.selectionStart;
    const slut = ta.selectionEnd;
    const fore = ta.value.slice(0, start);
    const efter = ta.value.slice(slut);
    const ny = `${!fore || fore.endsWith('\n\n') ? '' : fore.endsWith('\n') ? '\n' : '\n\n'}${text}${efter.startsWith('\n\n') ? '' : efter.startsWith('\n') ? '\n' : '\n\n'}`;
    ta.focus();
    ta.setSelectionRange(start, slut);
    // execCommand håller Ångra (Ctrl+Z) i ordning; finns det inte läggs texten in direkt.
    let ok = false;
    try {
      ok = document.execCommand('insertText', false, ny);
    } catch {
      ok = false;
    }
    if (!ok || !ta.value.includes(text)) {
      ta.setRangeText(ny, start, slut, 'end');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }

  /** Byter text i rutan utan att flytta markören för den som skriver vidare, och ritar om listan. */
  function byt(r: Ruta, gammal: string | RegExp, ny: string): boolean {
    const ta = r.ta;
    let start = -1;
    let langd = 0;
    if (typeof gammal === 'string') {
      start = ta.value.indexOf(gammal);
      langd = gammal.length;
    } else {
      const m = gammal.exec(ta.value);
      if (m) {
        start = m.index;
        langd = m[0].length;
      }
    }
    if (start < 0) return false;
    ta.setRangeText(ny, start, start + langd, 'preserve');
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    rita(r, true);
    ritaBefintliga(r);
    return true;
  }

  function hantera(r: Ruta, filer: File[]) {
    gomStatus(r);
    const b = o.bolag();
    if (!b) {
      visaStatus(r, 'Välj bolaget först – analysen sparas under bolaget.');
      return;
    }
    for (const fil of filer) {
      if (!FORMAT[andelse(fil.name)]) {
        visaStatus(r, `${fil.name} går inte att bifoga – bara Word, PowerPoint, Excel och PDF.`);
        continue;
      }
      if (fil.size > MAX_BYTE) {
        visaStatus(r, `${fil.name} är för stor (${mb(fil.size)}) – högst 20 MB. Spara den som PDF, eller ta bort tunga bilder, och försök igen.`);
        continue;
      }
      if (!fil.size) {
        visaStatus(r, `${fil.name} är tom.`);
        continue;
      }
      const id = `${Date.now().toString(36)}${(nr++).toString(36)}`;
      const titel = titelAv(fil.name);
      forlopp.set(id, { titel, andel: 0 });
      infoga(r.ta, platshallare(id));
      const jobb = (async () => {
        try {
          const svar = await skicka(fil, b, titel, (andel) => {
            forlopp.set(id, { titel, andel });
            rita(r, true);
          });
          titlar.set(svar.id, svar.titel);
          sparaLokal({ id: svar.id, titel: svar.titel, bolagId: b.id, datum: new Date().toISOString().slice(0, 10), datumText: kortDatum(new Date().toISOString().slice(0, 10)), format: svar.format, status: 'uppladdad' });
          forlopp.delete(id);
          pagaende.delete(id);
          if (!byt(r, platshallare(id), `[Analys: ${svar.titel.replace(/[[\]]/g, ' ')}](${svar.sida})`)) rita(r, true);
          visaStatus(
            r,
            `Sparad: ${svar.titel} (${svar.format}, ${storlek(svar.storlek)}). Sidan finns om ungefär en minut; texten läses in i Tes-banken vid veckokörningen.${svar.varning ? ` ${svar.varning}` : ''}`,
          );
        } catch (err) {
          forlopp.delete(id);
          pagaende.delete(id);
          byt(r, new RegExp(`${reEsc(platshallare(id))}\\n{0,2}`), '');
          visaStatus(r, `Analysen kunde inte sparas: ${(err as Error).message} `, 'Försök igen', () => {
            r.ta.focus();
            hantera(r, [fil]);
          });
          rita(r, true);
        }
      })();
      pagaende.set(id, jobb);
    }
    rita(r, true);
  }

  function visaStatus(r: Ruta, text: string, knapp?: string, gor?: () => void) {
    r.status.replaceChildren(text);
    if (knapp && gor) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = knapp;
      b.addEventListener('click', () => {
        gomStatus(r);
        gor();
      });
      r.status.append(b);
    }
    r.status.hidden = false;
  }
  const gomStatus = (r: Ruta) => {
    r.status.hidden = true;
    r.status.replaceChildren();
  };

  /** Listan under rutan: analyserna som texten länkar till, i textens ordning, och de som laddas upp. */
  function rita(r: Ruta, tvinga = false) {
    const poster = [...r.ta.value.matchAll(BADA)].map((m) => (m[2] ? { id: m[2], text: m[1] } : { plats: m[3] }));
    const signatur = poster.map((p) => ('id' in p ? `${p.id}|${p.text}` : `#${p.plats}|${forlopp.get(p.plats!)?.andel ?? ''}`)).join('\n');
    if (!tvinga && signatur === r.signatur) return;
    r.signatur = signatur;
    const sedda = new Set<string>();
    r.lista.replaceChildren(
      ...poster
        .filter((p) => !('id' in p) || (!sedda.has(p.id!) && sedda.add(p.id!)))
        .map((p) => {
          const li = document.createElement('li');
          if ('id' in p) {
            const a = document.createElement('a');
            a.href = `/analyser/${p.id}/`;
            a.target = '_blank';
            a.rel = 'noopener';
            a.textContent = titlar.get(p.id!) ?? p.text!.replace(/^Analys:\s*/, '');
            const bort = document.createElement('button');
            bort.type = 'button';
            bort.className = 'analys-bort';
            bort.dataset.bort = p.id;
            bort.title = 'Ta bort länken ur texten';
            bort.setAttribute('aria-label', 'Ta bort länken ur texten');
            bort.textContent = '×';
            li.append(a, bort);
          } else {
            const f = forlopp.get(p.plats!);
            li.className = 'analys-laddar';
            li.textContent = f ? `${f.titel} – ${f.andel >= 1 ? 'sparar …' : `laddar upp ${Math.round(f.andel * 100)} %`}` : 'Förbereder …';
          }
          return li;
        }),
    );
    r.lista.hidden = !r.lista.children.length;
  }

  /** Bolagets analyser att hänvisa till med ett klick – de som redan länkas är markerade. */
  function ritaBefintliga(r: Ruta) {
    const b = o.bolag();
    const fond = o.fond();
    r.hjalp.textContent = `Word, PowerPoint, Excel eller PDF, högst 20 MB – sparas och länkas i texten, så att du kan hänvisa till analysen i stället för att skriva av den.${
      fond ? ' Fonden: bara det som arbetsgivaren tillåter på privata system.' : ''
    }`;
    const lankade = new Set([...r.ta.value.matchAll(new RegExp(LANK.source, 'g'))].map((m) => m[2]));
    const alla = b ? [...lokalaAnalyser(iBygget), ...o.befintliga].filter((a) => a.bolagId === b.id) : [];
    const lista = alla.sort((x, y) => y.datum.localeCompare(x.datum) || x.titel.localeCompare(y.titel, 'sv')).slice(0, 6);
    r.befintliga.replaceChildren();
    if (!lista.length) {
      r.befintliga.hidden = true;
      return;
    }
    const rubrik = document.createElement('span');
    rubrik.className = 'analys-befintliga-rubrik';
    rubrik.textContent = 'Hänvisa till:';
    r.befintliga.append(rubrik);
    for (const a of lista) {
      const knapp = document.createElement('button');
      knapp.type = 'button';
      knapp.dataset.hanvisa = a.id;
      knapp.dataset.titel = a.titel.replace(/[[\]]/g, ' ');
      const lankad = lankade.has(a.id);
      knapp.disabled = lankad;
      knapp.setAttribute('aria-pressed', String(lankad));
      knapp.textContent = `${lankad ? '✓ ' : ''}${a.titel}${a.datumText ? ` · ${a.datumText}` : ''}${a.status === 'uppladdad' ? ' · ej inläst' : ''}`;
      knapp.title = lankad ? 'Länkad i texten' : `Lägg in en länk till ${a.titel} (${a.format || 'analys'})`;
      r.befintliga.append(knapp);
    }
    r.befintliga.hidden = false;
  }

  function uppdatera() {
    for (const r of rutor) {
      // Platshållare utan uppladdning (t.ex. i ett utkast från innan sidan laddades om) tas bort.
      const v = r.ta.value.replace(new RegExp(`${PLATS.source}\\n{0,2}`, 'g'), (m, id) => (pagaende.has(id) ? m : ''));
      if (v !== r.ta.value) r.ta.value = v;
      if (!r.ta.value) gomStatus(r);
      rita(r, true);
      ritaBefintliga(r);
    }
  }

  return {
    pagar: () => pagaende.size > 0,
    klara: async () => {
      while (pagaende.size) await Promise.allSettled([...pagaende.values()]);
    },
    uppdatera,
    visa: () => {
      for (const r of rutor) ritaBefintliga(r);
    },
  };
}
