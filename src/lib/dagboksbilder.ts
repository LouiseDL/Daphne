// Bilder i dagboken, på skrivsidan (/dagbok/skriv/): en skärmdump eller graf klistras in i textrutan (Ctrl+V),
// dras in i den eller väljs med knappen Lägg till bild. Webbläsaren krymper bilden vid behov (längsta sidan högst
// 2400 bildpunkter, helst under 1,5 MB) och tar bort metadata som platsen i ett mobilfoto. Workern sparar den som en
// fil i repot (POST /api/bild → public/bilder/dagbok/ÅÅÅÅ/…).
// Textrutan visar bara mina egna ord (sedan 3 november 2026). Bilderna står som små bilder under rutan, i den ordning
// de lades in, och × tar bort en (filen ligger kvar i repot, där inget raderas). När formuläret läses – utkastet i
// webbläsaren och inlägget som sparas, båda med new FormData(form), som utlöser händelsen formdata – läggs bilderna
// sist i rutans text, en rad ![…](/bilder/dagbok/ÅÅÅÅ/…) per bild. Inlägget i repot ser alltså ut som förut, och på
// sajten blir raderna bilder i inlägget, efter texten. Står en sådan rad i rutan – ett återställt utkast, en
// motivering som används igen – flyttas den ned till bilderna under rutan; inget går förlorat om sidan laddas om.
// En ruta kan få en text som läggs i den när en bild läggs in och rutan är tom (ordForBild) – analyslistan får
// Holt-screen; den går att skriva om innan inlägget sparas.

import { sparaBildLokalt } from './bildforhands';

const MAX_SIDA = 2400; // bildpunkter på längsta sidan – en skärmdump från en vanlig skärm ryms oförändrad
const MAL_BYTE = 1_500_000; // webbläsaren krymper bilden till under det här …
const MAX_BYTE = 3 * 1024 * 1024; // … och Workern tar inte emot större (BILD_MAX i worker/bilder.js)
const LANK = /!\[([^\]\n]*)\]\((\/bilder\/dagbok\/[^)\s]+)\)/;
// Platshållaren som stod i texten medan en bild laddades upp, före 3 november 2026 – kan finnas kvar i ett gammalt utkast.
const PLATS = /!\[Laddar upp bild …\]\(#uppladdning-([a-z0-9]+)\)/;
const BADA = new RegExp(`${LANK.source}|${PLATS.source}`, 'g');

export type Bilder = {
  /** Pågår någon uppladdning? */
  pagar(): boolean;
  /** Väntar tills alla uppladdningar är klara (lyckade eller inte). */
  klara(): Promise<void>;
  /** Efter att rutornas text ändrats utan inmatning (utkast återställt, formuläret tömt): flytta bildraderna ned till bilderna och rita om. */
  uppdatera(): void;
};

export type BildVal = {
  /**
   * Texten som läggs i en ruta när en bild läggs in och rutan är tom – null när rutan inte ska få någon. Går att
   * skriva om eller ta bort; läggs inte in igen förrän nästa bild.
   */
  ordForBild?: (ta: HTMLTextAreaElement) => string | null;
};

/** En bild under rutan: sparad (sökvägen på sajten) eller på väg upp (platshållarens id). */
type Post = { url: string; alt: string } | { id: string };
type Ruta = { ta: HTMLTextAreaElement; lista: HTMLElement; status: HTMLElement; signatur: string; bilder: Post[] };

// ---------------------------------------------------------------- Bildraderna i en text

/**
 * Hur bildraden [s, e) tas ur texten: [från, till, det som sätts in i stället]. Står bilden på en egen rad följer
 * radbrytningarna med, så att orden före och efter står med samma avstånd som förut (ingen tom rad först eller sist);
 * står den bland ord på en rad följer ett mellanslag intill med.
 */
function bortMed(v: string, s: number, e: number): [number, number, string] {
  let fore = 0;
  while (s - fore > 0 && v[s - fore - 1] === '\n') fore++;
  let efter = 0;
  while (e + efter < v.length && v[e + efter] === '\n') efter++;
  const egenRad = (s === 0 || fore > 0) && (e === v.length || efter > 0);
  if (egenRad) {
    if (s - fore === 0) return [0, e + efter, ''];
    if (e + efter === v.length) return [s - fore, v.length, ''];
    return [s - fore, e + efter, '\n'.repeat(Math.max(fore, efter))];
  }
  if (v[e] === ' ') return [s, e + 1, ''];
  if (s > 0 && v[s - 1] === ' ') return [s - 1, e, ''];
  return [s, e, ''];
}

/** Texten utan dagbokens bildrader – mina ord, som de står i rutan. */
export function utanBilder(text: string): string {
  let t = text;
  for (;;) {
    const m = [...t.matchAll(BADA)].at(-1);
    if (!m) return t;
    const [a, b, ny] = bortMed(t, m.index!, m.index! + m[0].length);
    t = t.slice(0, a) + ny + t.slice(b);
  }
}

/** Antalet bilder (dagbokens bildrader) i en text. */
export function antalBilder(text: string): number {
  return [...text.matchAll(new RegExp(LANK.source, 'g'))].length;
}

// ---------------------------------------------------------------- Krympa

async function lasBild(fil: Blob): Promise<{ bild: CanvasImageSource; bredd: number; hojd: number; stang: () => void }> {
  try {
    const b = await createImageBitmap(fil);
    return { bild: b, bredd: b.width, hojd: b.height, stang: () => b.close() };
  } catch {
    // Äldre webbläsare, och SVG: via ett img-element (SVG blir då en vanlig bild – skript följer aldrig med).
    const url = URL.createObjectURL(fil);
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
    } catch {
      URL.revokeObjectURL(url);
      throw new Error('Bildformatet går inte att läsa här – spara bilden som PNG eller JPEG och försök igen.');
    }
    return { bild: img, bredd: img.naturalWidth, hojd: img.naturalHeight, stang: () => URL.revokeObjectURL(url) };
  }
}

const tillBlob = (c: HTMLCanvasElement, typ: string, kvalitet?: number) => new Promise<Blob | null>((ok) => c.toBlob(ok, typ, kvalitet));

/** Bilden att ladda upp: originalet när det redan är lagom (skarpast för skärmdumpar), annars krympt och omkodat. */
export async function forbered(fil: File): Promise<Blob> {
  const typ = fil.type;
  if (typ === 'image/gif' && fil.size <= MAL_BYTE) return fil; // behåller en animering
  const { bild, bredd, hojd, stang } = await lasBild(fil);
  try {
    if (!bredd || !hojd) throw new Error('Bilden gick inte att läsa.');
    const skala = Math.min(1, MAX_SIDA / Math.max(bredd, hojd));
    if ((typ === 'image/png' || typ === 'image/webp') && skala === 1 && fil.size <= MAL_BYTE) return fil;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bredd * skala));
    c.height = Math.max(1, Math.round(hojd * skala));
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    // Foton (JPEG, HEIC …) blir JPEG; skärmdumpar och grafer (PNG, WebP, GIF, SVG) helst PNG – skarp text.
    const foto = !['image/png', 'image/webp', 'image/gif', 'image/svg+xml'].includes(typ);
    if (foto) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
    }
    ctx.drawImage(bild, 0, 0, c.width, c.height);
    // JPEG har ingen genomskinlighet: vit botten i stället för svart.
    const vit = () => {
      const v = document.createElement('canvas');
      v.width = c.width;
      v.height = c.height;
      const x = v.getContext('2d')!;
      x.fillStyle = '#ffffff';
      x.fillRect(0, 0, v.width, v.height);
      x.drawImage(c, 0, 0);
      return v;
    };
    const forsok: [string, number | undefined][] = foto
      ? [
          ['image/jpeg', 0.88],
          ['image/jpeg', 0.78],
          ['image/jpeg', 0.65],
        ]
      : [
          ['image/png', undefined],
          ['image/webp', 0.92],
          ['image/webp', 0.8],
          ['image/jpeg', 0.85],
        ];
    let sista: Blob | null = null;
    for (const [t, q] of forsok) {
      const blob = await tillBlob(t === 'image/jpeg' && !foto ? vit() : c, t, q);
      if (!blob || blob.type !== t) continue; // webbläsaren kan inte skriva typen (t.ex. WebP i äldre Safari)
      sista = blob;
      if (blob.size <= MAL_BYTE) return blob;
    }
    if (sista && sista.size <= MAX_BYTE) return sista;
    throw new Error('Bilden är för stor även krympt – beskär den och försök igen.');
  } finally {
    stang();
  }
}

// ---------------------------------------------------------------- Ladda upp

function base64(blob: Blob): Promise<string> {
  return new Promise((ok, fel) => {
    const r = new FileReader();
    r.onload = () => {
      const s = String(r.result);
      ok(s.slice(s.indexOf(',') + 1));
    };
    r.onerror = () => fel(r.error ?? new Error('Bilden gick inte att läsa.'));
    r.readAsDataURL(blob);
  });
}

/** Laddar upp en förberedd bild (POST /api/bild) – också anteckningsrutan (src/lib/anteckna.ts) och analysen i
 *  anteckningsboken (src/lib/analysruta.ts) använder den. */
export async function laddaUpp(blob: Blob): Promise<{ sokvag: string }> {
  let svar: Response;
  try {
    svar = await fetch('/api/bild', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ data: await base64(blob) }),
    });
  } catch {
    throw new Error('Sajten svarar inte – kontrollera nätet, eller ladda om sidan om inloggningen gått ut.');
  }
  const j = await svar.json().catch(() => ({}));
  if (!svar.ok || !j.sokvag) throw new Error(j.fel || `Servern svarade ${svar.status}.`);
  // Bilden syns direkt – också efter en omladdning – tills sajten byggts om och har den (src/lib/bildforhands.ts).
  void sparaBildLokalt(j.sokvag, blob);
  return j;
}

/** Bildtexten (alt-texten) ur filnamnet – "Bild" för skärmdumpar och inklistrade bilder utan riktigt namn. */
export function bildtext(fil: File): string {
  const namn = fil.name
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[[\]()\r\n]+/g, ' ')
    .replace(/_+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!namn || /^(image|img|bild|blob|clipboard|pasted|unnamed|screenshot|screen shot|skärmbild|skärmavbild|skärmklipp|capture|snip)/i.test(namn)) return 'Bild';
  return namn.slice(0, 80);
}

// ---------------------------------------------------------------- Rutorna

export function kopplaBilder(form: HTMLFormElement, val: BildVal = {}): Bilder {
  const rutor: Ruta[] = [];
  const pagaende = new Map<string, Promise<void>>();
  const lokala = new Map<string, string>(); // sajtens sökväg eller platshållarens id → bilden i webbläsaren (förhandsvisning)
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const pekskarm = matchMedia('(pointer: coarse)').matches;
  let nr = 0;

  const textrutor = [...form.querySelectorAll<HTMLTextAreaElement>('textarea[name="text"]')];
  for (const ta of textrutor) {
    const lista = document.createElement('div');
    lista.className = 'bildlista';
    lista.hidden = true;
    const rad = document.createElement('div');
    rad.className = 'bildrad';
    rad.innerHTML = `<button type="button" class="bild-knapp">Lägg till bild</button><span class="bild-hjalp">${
      pekskarm ? 'Skärmdumpar, grafer och foton.' : `Skärmdumpar och grafer går också att klistra in (${mac ? '⌘V' : 'Ctrl+V'}) eller dra in i rutan.`
    }</span><input type="file" accept="image/*" multiple hidden />`;
    const status = document.createElement('p');
    status.className = 'bildstatus';
    status.setAttribute('role', 'status');
    status.hidden = true;
    ta.after(lista, rad, status);
    const r: Ruta = { ta, lista, status, signatur: '', bilder: [] };
    rutor.push(r);

    const valj = rad.querySelector<HTMLInputElement>('input[type="file"]')!;
    rad.querySelector('button')!.addEventListener('click', () => valj.click());
    valj.addEventListener('change', () => {
      const filer = [...(valj.files ?? [])];
      valj.value = '';
      if (filer.length) hantera(r, filer);
    });

    ta.addEventListener('paste', (e) => klistra(r, e));
    ta.addEventListener('dragover', (e) => {
      if (![...(e.dataTransfer?.types ?? [])].includes('Files')) return;
      e.preventDefault();
      e.dataTransfer!.dropEffect = 'copy';
      ta.classList.add('bild-dra');
    });
    ta.addEventListener('dragleave', () => ta.classList.remove('bild-dra'));
    ta.addEventListener('drop', (e) => {
      ta.classList.remove('bild-dra');
      const filer = bildfiler(e.dataTransfer);
      if (!filer.length) return;
      e.preventDefault();
      hantera(r, filer);
    });
    // En bildrad som hamnat i rutan – en motivering som används igen, inklistrad text – flyttas ned till bilderna.
    ta.addEventListener('input', (e) => {
      if ((e as InputEvent).isComposing) return;
      if (flyttaNed(r)) rita(r);
    });
    lista.addEventListener('click', (e) => {
      const knapp = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-bort]');
      if (knapp) taBort(r, knapp.dataset.bort!);
    });
  }

  // Formuläret läses – utkastet sparas eller inlägget skickas (new FormData(form) utlöser formdata): varje textruta
  // som skickas med får sina bilder sist i texten, i formulärets ordning. Rutan själv visar bara orden.
  form.addEventListener('formdata', (e) => {
    const aktiva = rutor.filter((r) => r.ta.form === form && !r.ta.matches(':disabled'));
    if (!aktiva.some((r) => r.bilder.some((b) => 'url' in b))) return;
    e.formData.delete('text');
    for (const r of aktiva) e.formData.append('text', medBilder(r));
  });
  // Formuläret töms (efter ett sparat inlägg): bilderna under rutorna töms med det.
  form.addEventListener('reset', () => {
    for (const r of rutor) {
      r.bilder = [];
      gomStatus(r);
      rita(r, true);
    }
  });

  // Inklistrat eller släppt utanför textrutorna: till textrutan för typen som visas, i stället för att sidan byts
  // mot bilden (webbläsarens vanliga sätt när en fil släpps på en sida).
  const aktiv = () => rutor.find((r) => !r.ta.disabled && r.ta.offsetParent !== null);
  document.addEventListener('paste', (e) => {
    if (rutor.some((r) => r.ta === e.target)) return;
    const filer = bildfiler(e.clipboardData);
    if (!filer.length || e.clipboardData?.getData('text/plain').trim()) return;
    const r = aktiv();
    if (!r) return;
    e.preventDefault();
    r.ta.focus();
    hantera(r, filer);
  });
  document.addEventListener('dragover', (e) => {
    if ([...(e.dataTransfer?.types ?? [])].includes('Files')) e.preventDefault();
  });
  document.addEventListener('drop', (e) => {
    if (e.defaultPrevented || ![...(e.dataTransfer?.types ?? [])].includes('Files')) return;
    e.preventDefault();
    const filer = bildfiler(e.dataTransfer);
    const r = aktiv();
    if (r && filer.length) hantera(r, filer);
  });

  function bildfiler(dt: DataTransfer | null | undefined): File[] {
    if (!dt) return [];
    const filer = Array.from(dt.files ?? []).filter((f) => f.type.startsWith('image/'));
    if (filer.length) return filer;
    for (const it of Array.from(dt.items ?? [])) {
      if (it.kind !== 'file' || !it.type.startsWith('image/')) continue;
      const f = it.getAsFile();
      if (f) filer.push(f);
    }
    return filer;
  }

  function klistra(r: Ruta, e: ClipboardEvent) {
    const filer = bildfiler(e.clipboardData);
    if (!filer.length) return;
    const text = (e.clipboardData?.getData('text/plain') ?? '').replace(/\r\n?/g, '\n');
    if (text.trim()) {
      // Celler ur Excel, text ur PowerPoint eller en webbsida har ofta en bild med sig. Texten klistras in som
      // vanligt – bilden finns ett klick bort.
      const start = r.ta.selectionStart;
      visaStatus(r, 'Inklistrat som text. ', 'Använd bilden i stället', () => {
        if (r.ta.value.slice(start, start + text.length) === text) {
          r.ta.setRangeText('', start, start + text.length, 'start');
          r.ta.dispatchEvent(new Event('input', { bubbles: true }));
        }
        r.ta.focus();
        hantera(r, filer);
      });
      return;
    }
    e.preventDefault();
    hantera(r, filer);
  }

  /** Lägger ordForBild i rutan när den är tom (Ångra – Ctrl+Z – tar bort den igen). */
  function ordForst(r: Ruta) {
    const ta = r.ta;
    if (ta.value.trim()) return;
    const ord = val.ordForBild?.(ta)?.trim();
    if (!ord) return;
    ta.focus();
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('insertText', false, ord);
    } catch {
      ok = false;
    }
    if (!ok || ta.value !== ord) {
      ta.value = ord;
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }

  function hantera(r: Ruta, filer: File[]) {
    gomStatus(r);
    ordForst(r);
    for (const fil of filer) {
      const id = `${Date.now().toString(36)}${(nr++).toString(36)}`;
      r.bilder.push({ id });
      const jobb = (async () => {
        try {
          const blob = await forbered(fil);
          lokala.set(id, URL.createObjectURL(blob));
          rita(r, true);
          const { sokvag } = await laddaUpp(blob);
          lokala.set(sokvag, lokala.get(id)!);
          const i = r.bilder.findIndex((b) => 'id' in b && b.id === id);
          if (i < 0) return; // formuläret har tömts under tiden
          // Samma bild två gånger blir samma fil (namnet är bildens kontrollsumma) – den behövs bara en gång.
          if (r.bilder.some((b) => 'url' in b && b.url === sokvag)) r.bilder.splice(i, 1);
          else r.bilder[i] = { url: sokvag, alt: bildtext(fil) };
          pagaende.delete(id);
          andrat(r);
        } catch (err) {
          pagaende.delete(id);
          r.bilder = r.bilder.filter((b) => !('id' in b && b.id === id));
          visaStatus(r, `Bilden kunde inte sparas: ${(err as Error).message} `, 'Försök igen', () => hantera(r, [fil]));
          rita(r, true);
        } finally {
          pagaende.delete(id);
        }
      })();
      pagaende.set(id, jobb);
    }
    rita(r, true);
  }

  function taBort(r: Ruta, url: string) {
    r.bilder = r.bilder.filter((b) => !('url' in b && b.url === url));
    andrat(r);
  }

  /** Bilderna under rutan har ändrats: rita om, och låt formuläret veta det (utkastet sparas, en markering för det som saknas försvinner). */
  function andrat(r: Ruta) {
    rita(r, true);
    r.ta.dispatchEvent(new Event('input', { bubbles: true }));
  }

  /**
   * Flyttar bildraderna som står i rutan ned till bilderna under den, efter dem som redan finns där och en gång per
   * bild. Rutan behåller bara orden och markören står kvar vid dem; platshållare ur ett gammalt utkast tas bort.
   */
  function flyttaNed(r: Ruta): boolean {
    const ta = r.ta;
    const hittade: { url: string; alt: string }[] = [];
    let andrad = false;
    for (;;) {
      const m = [...ta.value.matchAll(BADA)].at(-1);
      if (!m) break;
      const [a, b, ny] = bortMed(ta.value, m.index!, m.index! + m[0].length);
      ta.setRangeText(ny, a, b, 'preserve');
      if (m[2]) hittade.unshift({ url: m[2], alt: m[1] });
      andrad = true;
    }
    for (const h of hittade) if (!r.bilder.some((x) => 'url' in x && x.url === h.url)) r.bilder.push(h);
    return andrad;
  }

  /** Rutans text som den sparas: mina ord, och sedan bilderna – en rad per bild, med en tom rad emellan. */
  function medBilder(r: Ruta): string {
    const lankar = r.bilder.flatMap((b) => ('url' in b ? [`![${b.alt}](${b.url})`] : []));
    if (!lankar.length) return r.ta.value;
    const ord = r.ta.value.replace(/\s+$/, '');
    return (ord ? [ord, ...lankar] : lankar).join('\n\n');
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

  /** Förhandsvisningen under rutan: bilderna, i den ordning de lades in. */
  function rita(r: Ruta, tvinga = false) {
    const poster = r.bilder;
    const signatur = poster.map((p) => ('url' in p ? `${p.url}|${p.alt}` : `#${p.id}|${lokala.has(p.id) ? 1 : 0}`)).join('\n');
    if (!tvinga && signatur === r.signatur) return;
    r.signatur = signatur;
    r.lista.hidden = !poster.length;
    r.lista.replaceChildren(
      ...poster.map((p) => {
        const fig = document.createElement('figure');
        fig.className = 'bildruta';
        if ('url' in p) {
          const a = document.createElement('a');
          a.href = p.url;
          a.target = '_blank';
          a.rel = 'noopener';
          const img = document.createElement('img');
          img.alt = p.alt;
          img.src = lokala.get(p.url) ?? p.url;
          // Bilden är sparad i repot men sajten har inte byggts om än (t.ex. i ett återställt utkast).
          img.addEventListener('error', () => {
            const s = document.createElement('span');
            s.className = 'bild-vantar';
            s.textContent = 'Sparad – syns när sajten byggts om';
            img.replaceWith(s);
          });
          a.append(img);
          const bort = document.createElement('button');
          bort.type = 'button';
          bort.className = 'bild-bort';
          bort.dataset.bort = p.url;
          bort.title = 'Ta bort bilden';
          bort.setAttribute('aria-label', 'Ta bort bilden');
          bort.textContent = '×';
          fig.append(a, bort);
        } else {
          fig.classList.add('bildruta--laddar');
          const forhand = lokala.get(p.id);
          if (forhand) {
            const img = document.createElement('img');
            img.alt = '';
            img.src = forhand;
            fig.append(img);
          }
          const s = document.createElement('span');
          s.className = 'bild-vantar';
          s.textContent = forhand ? 'Laddar upp …' : 'Förbereder …';
          fig.append(s);
        }
        return fig;
      }),
    );
  }

  function uppdatera() {
    for (const r of rutor) {
      flyttaNed(r);
      if (!r.ta.value && !r.bilder.length) gomStatus(r);
      rita(r, true);
    }
  }

  return {
    pagar: () => pagaende.size > 0,
    klara: async () => {
      while (pagaende.size) await Promise.allSettled([...pagaende.values()]);
    },
    uppdatera,
  };
}
