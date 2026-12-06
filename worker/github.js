// Noterat – Workern: GitHub: läsa och lägga filer i repot (bara nya filer), och kontrollen av en skrivbegäran (inloggning, ursprung, storlek).
// Ingången och vägvalet står i worker/index.js.

import { farSkriva, inloggad } from './access.js';
import { ANALYS_STOPP, osakraTecken } from './analyser.js';
import { strom } from './claude.js';
import { svar } from './gemensamt.js';

export function base64(s) {
  const b = new TextEncoder().encode(s);
  let bin = '';
  for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(bin);
}

export const githubAdress = (env, sokvag) =>
  `${env.GITHUB_API || 'https://api.github.com'}/repos/${env.GITHUB_REPO}/contents/${sokvag.split('/').map(encodeURIComponent).join('/')}`;
export const githubHuvud = (env) => ({
  Authorization: `Bearer ${env.GITHUB_TOKEN}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'noterat-dagbok',
});

/** Skapar en ny fil i repot (finns den redan svarar GitHub 422). Innehållet är text, eller { base64 } för en bild –
 *  kontrollerad base64 (bara A–Z, a–z, 0–9, +, / och =), som läggs in i anropet som den är i stället för att gå
 *  igenom JSON.stringify: det sparar processortid för stora bilder. */
export async function laggIRepot(env, sokvag, innehall, meddelande) {
  const gren = env.GITHUB_GREN || 'main';
  const r = await fetch(githubAdress(env, sokvag), {
    method: 'PUT',
    headers: { ...githubHuvud(env), 'Content-Type': 'application/json' },
    body:
      typeof innehall === 'string'
        ? JSON.stringify({ message: meddelande, content: base64(innehall), branch: gren })
        : `{"message":${JSON.stringify(meddelande)},"branch":${JSON.stringify(gren)},"content":"${innehall.base64}"}`,
  });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, j };
}

/** En fil i repot (storlek och sha), för att se om den som redan finns är samma bild. */
export async function filIRepot(env, sokvag) {
  const r = await fetch(`${githubAdress(env, sokvag)}?ref=${encodeURIComponent(env.GITHUB_GREN || 'main')}`, { headers: githubHuvud(env) });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, j };
}

/** Gemensamt för allt som skrivs: bara från sajten själv, bara Louise, i rätt format (JSON, eller en fil som
 *  application/octet-stream – typer som en annan sajt inte kan skicka utan att webbläsaren först frågar). Returnerar
 *  ett felsvar, eller null när anropet får gå vidare. */
export async function skrivkontroll(req, env, url, { typ = 'application/json', max, forLangt = 'Inlägget är för långt.', github = true, nekad = 'Bara sajtens ägare kan skriva i dagboken.' }) {
  // Bara anrop från sajten själv: rätt format och samma ursprung.
  const origin = req.headers.get('Origin');
  if (origin && origin !== url.origin) return svar(403, { fel: 'Fel ursprung.' });
  const site = req.headers.get('Sec-Fetch-Site');
  if (site && site !== 'same-origin') return svar(403, { fel: 'Fel ursprung.' });
  if (!(req.headers.get('Content-Type') || '').includes(typ)) return svar(415, { fel: typ === 'application/json' ? 'Inlägget ska skickas som JSON.' : 'Filen ska skickas från skrivsidan.' });
  if (Number(req.headers.get('Content-Length') || 0) > max) return svar(413, { fel: forLangt });

  const email = await inloggad(req, env);
  if (!email) return svar(401, { fel: 'Inte inloggad via Cloudflare Access – ladda om sidan.' });
  if (!farSkriva(email, env)) return svar(403, { fel: nekad });
  if (github && !env.GITHUB_TOKEN) return svar(503, { fel: 'GitHub-nyckeln saknas i Workern (hemligheten GITHUB_TOKEN).' });
  return null;
}

/** Gemensamt för allt som skrivs som JSON. Returnerar { in_ } eller { fel: Response }. */
export async function skrivbegaran(req, env, url, maxLangd, forLangt = 'Inlägget är för långt.') {
  const k = await skrivkontroll(req, env, url, { max: maxLangd, forLangt });
  if (k) return { fel: k };
  try {
    return { in_: await req.json() };
  } catch {
    return { fel: svar(400, { fel: 'Inlägget gick inte att läsa.' }) };
  }
}

export function githubFel(status, j) {
  if (status === 401) return svar(502, { fel: 'GitHub godtog inte nyckeln – den kan ha gått ut.' });
  if (status === 403 || status === 404) return svar(502, { fel: 'GitHub-nyckeln får inte skriva i repot noterat (behörigheten Contents: Read and write).' });
  return svar(502, { fel: `GitHub svarade ${status}${j && j.message ? `: ${j.message}` : ''}.` });
}

/** Namnen på filerna i en mapp i repot – tomt när mappen inte finns – eller { status, j } när GitHub sa nej. */
export async function filerIMapp(env, sokvag) {
  const r = await fetch(`${githubAdress(env, sokvag)}?ref=${encodeURIComponent(env.GITHUB_GREN || 'main')}`, { headers: githubHuvud(env) });
  if (r.status === 404) return { namn: new Set() };
  const j = await r.json().catch(() => null);
  if (r.status === 200 && Array.isArray(j)) return { namn: new Set(j.map((x) => x && x.name).filter(Boolean)) };
  return { status: r.status, j: j || {} };
}

/** Skapar en ny fil i repot med innehållet direkt ur anropets kropp (base64), bit för bit. kalla = { reader, forsta,
 *  langd }: läsaren för resten av kroppen, de bitar som redan lästs och kroppens längd (Content-Length). Returnerar
 *  { status, j, storlek } – storlek är filens byte – eller { stopp } när kroppen inte höll måttet. */
export async function laggStromIRepot(env, sokvag, kalla, meddelande) {
  const kod = new TextEncoder();
  const fore = kod.encode(`{"message":${JSON.stringify(meddelande)},"branch":${JSON.stringify(env.GITHUB_GREN || 'main')},"content":"`);
  const efter = kod.encode('"}');
  // I Workers ger FixedLengthStream anropet till GitHub en Content-Length; i testerna (Node) räcker en TransformStream.
  const fast = typeof FixedLengthStream === 'function';
  const strom = fast ? new FixedLengthStream(fore.length + kalla.langd + efter.length) : new TransformStream();
  const skrivare = strom.writable.getWriter();
  // Avbryts strömmen avvisas skrivarens löften; felet hanteras nedan, så de ska inte räknas som ohanterade.
  skrivare.closed.catch(() => {});
  // Stoppas filen avbryts anropet till GitHub först – då når aldrig en halv fil fram, och strömmen stängs utan fel.
  const avbryt = new AbortController();
  let stopp = null;
  let sett = 0;
  let svans = [0, 0]; // de två sista tecknen: utfyllnaden (=) ger filens exakta storlek
  const pump = (async () => {
    try {
      await skrivare.write(fore);
      const vidare = async (b) => {
        if (!b || !b.length) return;
        sett += b.length;
        if (sett > kalla.langd) throw new Error('lang');
        if (osakraTecken(b)) throw new Error('tecken');
        svans = b.length >= 2 ? [b[b.length - 2], b[b.length - 1]] : [svans[1], b[0]];
        await skrivare.write(b);
      };
      for (const b of kalla.forsta) await vidare(b);
      for (;;) {
        const { done, value } = await kalla.reader.read();
        if (done) break;
        await vidare(value);
      }
      if (sett !== kalla.langd) throw new Error('kort');
      await skrivare.write(efter);
      await skrivare.close();
    } catch (e) {
      stopp = ANALYS_STOPP[e && e.message] ? e.message : 'kort';
      avbryt.abort();
      skrivare.ready.catch(() => {});
      skrivare.abort(e).catch(() => {});
      kalla.reader.cancel().catch(() => {});
    }
  })();
  let r;
  try {
    r = await fetch(githubAdress(env, sokvag), {
      method: 'PUT',
      headers: { ...githubHuvud(env), 'Content-Type': 'application/json' },
      body: strom.readable,
      signal: avbryt.signal,
      ...(fast ? {} : { duplex: 'half' }),
    });
  } catch {
    await pump;
    return { stopp: stopp || 'natet' };
  }
  if (r.status === 201) await pump;
  else {
    // GitHub tog inte emot filen (eller svarade innan den kommit fram): stoppa strömmen.
    kalla.reader.cancel().catch(() => {});
    skrivare.abort(new Error('svar')).catch(() => {});
  }
  const j = await r.json().catch(() => ({}));
  if (stopp) return { stopp, status: r.status, j };
  const pad = svans[1] === 0x3d ? (svans[0] === 0x3d ? 2 : 1) : 0;
  return { status: r.status, j, storlek: (kalla.langd / 4) * 3 - pad };
}
