// Noterat – Workern: POST /api/bild: bilderna i dagboken (public/bilder/dagbok/ÅÅÅÅ/).
// Ingången och vägvalet står i worker/index.js.

import { stockholm, svar } from './gemensamt.js';
import { filIRepot, laggIRepot, skrivbegaran } from './github.js';

// ---------------------------------------------------------------- Bilderna i dagboken

// En bild som klistrats in, dragits in eller valts på skrivsidan – en skärmdump, en graf, ett foto. Webbläsaren
// krymper den först (längsta sidan högst 2400 px, helst under 1,5 MB) och skickar den som base64; inlägget länkar
// sedan bilden med ![…](/bilder/dagbok/ÅÅÅÅ/…). Typen avgörs av filens första byte – aldrig av vad webbläsaren
// påstår – och SVG, som kan bära skript, tas aldrig emot. Filnamnet är dagen och en kontrollsumma av innehållet:
// samma bild två gånger blir samma fil, och en sparad bild skrivs aldrig över. Base64-texten kontrolleras och går
// vidare till GitHub som den är, så processortiden blir liten också för stora bilder (några ms för en skärmdump).
export const BILD_MAX = 3 * 1024 * 1024; // byte
export const mb = (n) => `${(n / 1048576).toFixed(1).replace('.', ',')} MB`;

/** Bildens typ ur de första byten: png, jpg, gif eller webp – annars null. */
export function bildTyp(b) {
  const ascii = (fran, till) => String.fromCharCode(...b.subarray(fran, till));
  if (b.length >= 8 && b[0] === 0x89 && ascii(1, 4) === 'PNG' && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return 'png';
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.length >= 6 && /^GIF8[79]a$/.test(ascii(0, 6))) return 'gif';
  if (b.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'webp';
  return null;
}

/** Kontrollerar bilden från skrivsidan ({ data: base64 }). Returnerar { base64, storlek, typ, fil, sokvag } eller { fel }. */
export async function byggBild(in_, tid) {
  const data = typeof in_.data === 'string' ? in_.data.replace(/^data:[^,]{0,100},/, '') : '';
  if (!data) return { fel: 'Bilden saknas.' };
  const pad = data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0;
  if (data.length % 4 || data.length > Math.ceil((BILD_MAX * 4) / 3) + 8) {
    if (data.length % 4 === 0) return { fel: `Bilden är för stor (${mb((data.length / 4) * 3 - pad)}) – högst ${mb(BILD_MAX)}.` };
    return { fel: 'Bilden gick inte att läsa.' };
  }
  // atob kontrollerar hela texten (snabbare än ett reguljärt uttryck). Stämmer längden är det ren base64 – inga
  // mellanslag eller radbrytningar, som atob annars hoppar över – och den kan läggas i anropet till GitHub som den är.
  let bin;
  try {
    bin = atob(data);
  } catch {
    return { fel: 'Bilden gick inte att läsa.' };
  }
  if (bin.length !== (data.length / 4) * 3 - pad) return { fel: 'Bilden gick inte att läsa.' };
  const storlek = bin.length;
  if (storlek > BILD_MAX) return { fel: `Bilden är för stor (${mb(storlek)}) – högst ${mb(BILD_MAX)}.` };
  const typ = bildTyp(Uint8Array.from(bin.slice(0, 16), (c) => c.charCodeAt(0)));
  if (!typ) return { fel: 'Bara bilder i PNG, JPEG, WebP eller GIF kan sparas.' };
  const summa = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data)));
  const namn = `${tid.dag}-${[...summa.subarray(0, 8)].map((x) => x.toString(16).padStart(2, '0')).join('')}.${typ}`;
  const ar = tid.dag.slice(0, 4);
  return { base64: data, storlek, typ, fil: `public/bilder/dagbok/${ar}/${namn}`, sokvag: `/bilder/dagbok/${ar}/${namn}` };
}

export async function sparaBild(req, env, url) {
  const beg = await skrivbegaran(req, env, url, Math.ceil((BILD_MAX * 4) / 3) + 10_000, `Bilden är för stor – högst ${mb(BILD_MAX)}.`);
  if (beg.fel) return beg.fel;
  const tid = stockholm();
  const b = await byggBild(beg.in_ || {}, tid);
  if (b.fel) return svar(400, { fel: b.fel });
  const ut = { sokvag: b.sokvag, fil: b.fil, storlek: b.storlek, typ: b.typ };
  const r = await laggIRepot(env, b.fil, { base64: b.base64 }, `Dagbok ${tid.dag} ${tid.klockslag}: bild ${b.fil.split('/').pop()}`);
  if (r.status === 201) return svar(201, { ...ut, ny: true, commit: r.j.commit && r.j.commit.sha });
  if (r.status === 422) {
    // Filen finns redan. Samma dag, samma kontrollsumma och samma storlek är samma bild – den används igen.
    const f = await filIRepot(env, b.fil);
    if (f.status === 200 && f.j && f.j.size === b.storlek) return svar(200, { ...ut, ny: false });
    if (f.status === 200) return svar(409, { fel: 'Det finns redan en annan fil med samma namn i repot.' });
    return svar(502, { fel: `GitHub tog inte emot bilden${r.j.message ? `: ${r.j.message}` : ''}.` });
  }
  if (r.status === 401) return svar(502, { fel: 'GitHub godtog inte nyckeln – den kan ha gått ut.' });
  if (r.status === 403 || r.status === 404) return svar(502, { fel: 'GitHub-nyckeln får inte skriva i repot noterat (behörigheten Contents: Read and write).' });
  return svar(502, { fel: `GitHub svarade ${r.status}${r.j.message ? `: ${r.j.message}` : ''}.` });
}
