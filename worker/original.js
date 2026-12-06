// Noterat – Workern: Grenen filer (/filer/…) och originalen (/api/originalet): bolagens rapporter och presentationer som PDF, SEC:s
// HTML-dokument gjorda till PDF av Browser Run och förladdningen av dem.
// Ingången och vägvalet står i worker/index.js.

import { inloggad } from './access.js';
import { strom } from './claude.js';
import { spara } from './dagbok.js';
import { sha256Hex, svar } from './gemensamt.js';
import { githubAdress, githubHuvud } from './github.js';
import { text } from './inlaggsdelar.js';

// ---------------------------------------------------------------- Grenen filer (/filer/…)

/** Bilder i grenen filer – presentationernas sidor ur rapporthämtningen (scripts/rapporter_hamta.py), som är för
 *  många för main. Bara för den som är inloggad via Access; hämtas ur GitHub med GITHUB_TOKEN och sparas i Cloudflares
 *  cache, så att varje bild bara hämtas en gång (adresserna ändras aldrig – en ny presentation får en ny mapp). */
export async function filerFil(req, env, ctx, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Bara GET.', { status: 405 });
  if (!(await inloggad(req, env))) return new Response('Inte inloggad via Cloudflare Access – ladda om sidan.', { status: 401 });
  const sokvag = decodeURIComponent(url.pathname.slice('/filer/'.length));
  // Bilderna, och originalen jag laddat upp till rapporter som rapporthämtningen inte kan hämta (uppladdat/…/*.pdf).
  const pdf = /^uppladdat\/\d{4}\/[a-z0-9-]+-(rapport|presentation)\.pdf$/.test(sokvag);
  if ((!pdf && !/^[a-z0-9][a-z0-9/_.-]*\.(jpe?g|png|webp)$/i.test(sokvag)) || sokvag.includes('..')) return new Response('Okänd fil.', { status: 404 });
  return await hamtaFilerFil(env, ctx, sokvag, pdf);
}

/** En fil ur grenen filer: ur Cloudflares cache när den hämtats en gång, annars ur GitHub (och in i cachen). */
export async function hamtaFilerFil(env, ctx, sokvag, pdf = false) {
  const typ = pdf ? 'application/pdf' : /\.png$/i.test(sokvag) ? 'image/png' : /\.webp$/i.test(sokvag) ? 'image/webp' : 'image/jpeg';
  const nyckel = new Request(`https://filer.noterat.invalid/${sokvag}`);
  const cache = caches.default;
  const sparad = await cache.match(nyckel);
  const huvud = { 'Content-Type': typ, 'Cache-Control': 'private, max-age=31536000, immutable' };
  if (sparad) return new Response(sparad.body, { headers: huvud });
  const gh = await fetch(`${githubAdress(env, sokvag)}?ref=${encodeURIComponent(env.GITHUB_FILER || 'filer')}`, {
    headers: { ...githubHuvud(env), Accept: 'application/vnd.github.raw' },
  });
  if (!gh.ok) return new Response('Filen finns inte.', { status: gh.status === 404 ? 404 : 502 });
  const data = await gh.arrayBuffer();
  ctx.waitUntil(cache.put(nyckel, new Response(data, { headers: { 'Content-Type': typ, 'Cache-Control': 'public, max-age=31536000, immutable' } })));
  return new Response(data, { headers: huvud });
}


// ---------------------------------------------------------------- Originalen (/api/originalet)

// Bolagets egen rapport eller presentation som PDF – originalet som rapportsidan visar sida för sida, med texten att
// markera ovanpå (src/lib/originalet.ts). Bara för den som är inloggad via Access, och bara dokumenten i sajtens
// förteckning (/rapportdokument/originalen.json, byggd ur rapportdokument/ vid varje bygge): Workern hämtar aldrig en
// adress som inte står där. Varje original hämtas en gång från MFN, Cision eller bolagets IR-sida och sparas i
// Cloudflares cache, som bilderna i /filer/ – nyckeln har en kontrollsumma av adressen, så ett dokument som hämtats om
// med en ny adress får en ny. Ingenting sparas i repot.
export const ORIGINAL_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9][a-z0-9-]{0,100}-(rapport|presentation)$/;
// Byte. Rapporterna hittills är upp till ett par tiotal MB; filen strömmas, men kan i värsta fall ligga i Workerns minne.
export const ORIGINAL_MAX = 80 * 1024 * 1024;
// Samma avsändare som rapporthämtningen (EDGAR_KONTAKT i .github/workflows/rapporter.yml) – SEC kräver en kontaktadress.
// Sätts som variabeln EDGAR_KONTAKT i Cloudflare (Workers & Pages → daphne → Settings → Variables), t.ex.
// "Förnamn Efternamn namn@exempel.se"; utan den används texten nedan, som SEC kan neka.
export const ORIGINAL_AVSANDARE = 'Noterat (kontakt saknas – satt EDGAR_KONTAKT)';
/** Avsändaren till SEC: variabeln EDGAR_KONTAKT när den finns, annars texten ovan. */
export const avsandare = (env) => (env && env.EDGAR_KONTAKT) || ORIGINAL_AVSANDARE;
// SEC:s HTML-dokument – de amerikanska bolagens pressmeddelanden (EX-99.1) – har ingen PDF. Workern hämtar dokumentet,
// skalar bort EDGAR:s omslag och låter Browser Run göra en PDF i Letter-format, som dokumentet är tänkt att skrivas ut i;
// bilderna (logotypen, diagrammen) hämtar webbläsaren själv hos SEC med samma avsändare. PDF:en sparas i KV (SOK_KV,
// nyckeln original:<dok>:<kontrollsumma av adressen>:<version>) och i cachen, så att den görs en gång – Browser Runs
// webbläsartid räcker då till knappen PDF. Höj versionen när omvandlingen ändras, så görs PDF:erna om.
export const SEC_PDF_VERSION = 's1';
export const SEC_HTML_MAX = 20 * 1024 * 1024;
// KV tar värden upp till 25 MiB; en större PDF visas ändå men sparas bara i cachen.
export const SEC_PDF_MAX = 24 * 1024 * 1024;
// Lite stil för utskriften: bilder som är bredare än sidan krymps, och bakgrundsfärgerna i tabellerna följer med.
export const SEC_STIL = 'img{max-width:100%;height:auto}html{-webkit-print-color-adjust:exact;print-color-adjust:exact}';
// Windows-1252 för byten 0x80–0x9f (citattecken, tankstreck, euro …) – SEC:s äldre dokument; resten är som Latin-1.
export const CP1252 = [
  0x20ac, 0x81, 0x201a, 0x192, 0x201e, 0x2026, 0x2020, 0x2021, 0x2c6, 0x2030, 0x160, 0x2039, 0x152, 0x8d, 0x17d, 0x8f, 0x90, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013,
  0x2014, 0x2dc, 0x2122, 0x161, 0x203a, 0x153, 0x9d, 0x17e, 0x178,
];

/** Strömmen med de första byten lästa i förväg: är det en PDF (%PDF- inom den första kilobyten, som standarden
 *  tillåter)? Strömmen som kommer tillbaka ger samma byte från början och bryts om filen blir större än ORIGINAL_MAX. */
export async function pdfStrom(kropp) {
  const lasare = kropp.getReader();
  const delar = [];
  let langd = 0;
  while (langd < 1024) {
    const { done, value } = await lasare.read();
    if (done) break;
    delar.push(value);
    langd += value.byteLength;
  }
  const forsta = new Uint8Array(langd);
  let i = 0;
  for (const d of delar) {
    forsta.set(d, i);
    i += d.byteLength;
  }
  let huvud = '';
  for (let k = 0; k < Math.min(1024, forsta.length); k++) huvud += String.fromCharCode(forsta[k]);
  if (!huvud.includes('%PDF-')) {
    await lasare.cancel().catch(() => {});
    return null;
  }
  let summa = langd;
  return new ReadableStream({
    start(c) {
      if (forsta.length) c.enqueue(forsta);
    },
    async pull(c) {
      const { done, value } = await lasare.read();
      if (done) return c.close();
      summa += value.byteLength;
      if (summa > ORIGINAL_MAX) {
        await lasare.cancel().catch(() => {});
        return c.error(new Error('Originalet är för stort.'));
      }
      c.enqueue(value);
    },
    cancel(skal) {
      return lasare.cancel(skal);
    },
  });
}

/** Byten som text: UTF-8 (ASCII är också UTF-8), annars Windows-1252 – SEC:s äldre dokument. */
export function avkodaHtml(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    let s = '';
    for (let i = 0; i < bytes.length; i += 8192) {
      const del = bytes.subarray(i, i + 8192);
      s += String.fromCharCode.apply(
        null,
        Array.from(del, (b) => (b >= 0x80 && b <= 0x9f ? CP1252[b - 0x80] : b)),
      );
    }
    return s;
  }
}

/** SEC:s dokument redo för Browser Run: EDGAR:s omslag (<DOCUMENT><TYPE>EX-99.1<SEQUENCE>…<TEXT> före <html>, som
 *  annars står som text överst) och skript bort, och i <head> adressen som bilderna räknas från och stilen för
 *  utskriften. null när det inte är ett HTML-dokument. */
export function secHtml(text, adress) {
  let t = String(text || '');
  const start = t.search(/<html[\s>]/i);
  if (start >= 0) {
    t = t.slice(start);
    const slut = t.toLowerCase().lastIndexOf('</html>');
    if (slut >= 0) t = t.slice(0, slut + 7);
  } else {
    const inne = t.match(/<text>([\s\S]*?)<\/text>/i);
    if (inne) t = inne[1];
    if (!/<(body|table|p|div)[\s>]/i.test(t)) return null;
    t = `<html><head></head><body>${t}</body></html>`;
  }
  t = t.replace(/<script\b[\s\S]*?<\/script\s*>/gi, '');
  const huvud = `<base href="${adress.replace(/"/g, '%22')}"><style>${SEC_STIL}</style>`;
  if (/<head[\s>]/i.test(t)) return t.replace(/<head(\s[^>]*)?>/i, (h) => `${h}${huvud}`);
  return t.replace(/<html(\s[^>]*)?>/i, (h) => `${h}<head>${huvud}</head>`);
}

export function arPdf(data) {
  let huvud = '';
  for (let k = 0; k < Math.min(1024, data.length); k++) huvud += String.fromCharCode(data[k]);
  return huvud.includes('%PDF-');
}

/** Browser Runs nej när ett original görs till PDF: dagens webbläsartid eller för tätt mellan anropen (429). */
export function originalNej(status, meddelande) {
  const m = String(meddelande || '');
  if (/time limit|limit exceeded|for today/i.test(m))
    return svar(429, { fel: 'SEC:s dokument görs till PDF av Browser Run, och dagens webbläsartid är slut – försök i morgon.' });
  if (status === 429 || /\b429\b|rate limit|too many/i.test(m))
    return svar(429, { fel: 'Browser Run gör en PDF i taget med tio sekunders mellanrum – försök igen om en stund.' });
  return null;
}

/** Nyckeln i KV för PDF:en av ett SEC-dokument: dokumentet, en kontrollsumma av adressen och versionen. */
export async function secNyckel(dok, adress) {
  return `original:${dok}:${(await sha256Hex(adress.href)).slice(0, 16)}:${SEC_PDF_VERSION}`;
}

/** Ett SEC-dokument hämtat hos SEC och utskrivet som PDF av Browser Run: { data } – PDF:ens byte – eller { fel }, ett
 *  svar att ge sidan. Används när sidan öppnar dokumentet (secPdf) och av förladdningen (forladda). */
export async function gorSecPdf(env, adress) {
  if (!env.BROWSER || typeof env.BROWSER.quickAction !== 'function')
    return { fel: svar(503, { fel: 'SEC:s dokument görs till PDF av Browser Run, som inte är påkopplad i Workern – bindningen BROWSER i wrangler.jsonc saknas.' }) };
  let r;
  try {
    r = await fetch(adress.href, { headers: { 'User-Agent': avsandare(env), Accept: 'text/html, */*;q=0.8' }, redirect: 'follow' });
  } catch (e) {
    return { fel: svar(502, { fel: `Originalet gick inte att hämta från ${adress.hostname} (${e && e.message ? e.message : e}).` }) };
  }
  if (!r.ok || !r.body) return { fel: svar(502, { fel: `Originalet gick inte att hämta – ${adress.hostname} svarade ${r.status}.` }) };
  if ((Number(r.headers.get('Content-Length')) || 0) > SEC_HTML_MAX) {
    await r.body.cancel().catch(() => {});
    return { fel: svar(413, { fel: 'Originalet är för stort att göra till PDF här – öppna det på originalets adress.' }) };
  }
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (bytes.byteLength > SEC_HTML_MAX) return { fel: svar(413, { fel: 'Originalet är för stort att göra till PDF här – öppna det på originalets adress.' }) };
  const html = secHtml(avkodaHtml(bytes), r.url || adress.href);
  if (!html) return { fel: svar(502, { fel: `Originalets adress gav inget HTML-dokument (${adress.hostname}).` }) };

  const alternativ = {
    html,
    userAgent: avsandare(env),
    gotoOptions: { waitUntil: 'load', timeout: 45_000 },
    pdfOptions: {
      format: 'letter',
      printBackground: true,
      preferCSSPageSize: false,
      margin: { top: '0.5in', right: '0.5in', bottom: '0.6in', left: '0.5in' },
      timeout: 60_000,
    },
  };
  let pdf;
  try {
    pdf = await env.BROWSER.quickAction('pdf', alternativ);
    // Tar Browser Run inte emot avsändaren görs PDF:en ändå – utan den kan bilderna utebli, texten finns.
    if (pdf && pdf.status === 400) {
      const t = await pdf.clone().text().catch(() => '');
      if (/useragent|unrecognized|unknown|not allowed/i.test(t)) {
        const { userAgent: _bort, ...utan } = alternativ;
        pdf = await env.BROWSER.quickAction('pdf', utan);
      }
    }
  } catch (e) {
    const m = e && e.message ? e.message : String(e);
    return { fel: originalNej(0, m) || svar(502, { fel: `Browser Run gjorde ingen PDF av originalet (${m.slice(0, 200)}).` }) };
  }
  if (!pdf || !pdf.ok) {
    const t = pdf ? (await pdf.text().catch(() => '')).slice(0, 200) : '';
    return { fel: (pdf && originalNej(pdf.status, t)) || svar(502, { fel: `Browser Run gjorde ingen PDF av originalet (svarade ${pdf ? pdf.status : 'inte'}${t ? `: ${t}` : ''}).` }) };
  }
  const data = new Uint8Array(await pdf.arrayBuffer());
  if (!arPdf(data)) return { fel: svar(502, { fel: 'Browser Run gav ingen PDF av originalet.' }) };
  return { data };
}

/** PDF:en i KV, med adressen, dagen och versionen som metadata – större än KV tar sparas den inte. */
export function sparaSecPdf(kv, kvNyckel, adress, data) {
  if (!kv || data.byteLength > SEC_PDF_MAX) return Promise.resolve(false);
  return kv
    .put(kvNyckel, data, { metadata: { url: adress.href, gjord: new Date().toISOString(), version: SEC_PDF_VERSION } })
    .then(() => true)
    .catch(() => false);
}

/** Ett SEC-dokument som PDF: ur KV när det gjorts en gång (oftast i förväg av förladdningen), annars gjort nu. */
export async function secPdf(req, env, ctx, { adress, nyckel, kvNyckel, cache, tillWebblasaren }) {
  const skicka = (data) => new Response(req.method === 'HEAD' ? null : data, { headers: tillWebblasaren(data.byteLength) });
  const tillCachen = (data) =>
    cache
      ? cache
          .put(nyckel, new Response(data, { headers: { 'Content-Type': 'application/pdf', 'Cache-Control': 'public, max-age=31536000, immutable', 'Content-Length': String(data.byteLength) } }))
          .catch(() => {})
      : Promise.resolve();
  const vanta = (p) => (ctx && typeof ctx.waitUntil === 'function' ? ctx.waitUntil(p) : p);

  const kv = env.SOK_KV && typeof env.SOK_KV.get === 'function' ? env.SOK_KV : null;
  if (kv) {
    const sparad = await kv.get(kvNyckel, { type: 'arrayBuffer' }).catch(() => null);
    if (sparad && sparad.byteLength) {
      const data = new Uint8Array(sparad);
      vanta(tillCachen(data.slice()));
      return skicka(data);
    }
  }
  const { data, fel } = await gorSecPdf(env, adress);
  if (fel) return fel;
  vanta(Promise.all([tillCachen(data.slice()), sparaSecPdf(kv, kvNyckel, adress, data.slice())]));
  return skicka(data);
}

// ---------------------------------------------------------------- Förladdningen av SEC:s PDF:er

// Den schemalagda delen (varje minut) gör PDF:erna av SEC:s HTML-rapporter i förväg, så att en amerikansk rapport öppnas
// direkt från tabellen på /rapportlasning/ i stället för att göras när jag trycker: ur förteckningen
// /rapportdokument/originalen.json de SEC-rapporter som saknar PDF i KV – nyaste först, en per minut (Browser Run gör en
// PDF per tio sekunder och har en daglig tid, som knappen PDF också behöver). En ny rapport får alltså sin PDF minuten
// efter att sajten byggts med den. Listan över de färdiga står i KV (original:klara), så att en minut utan något att
// göra kostar en läsning; ett dokument som inte gick att göra prövas igen efter tio minuter (original:forsok:<nyckel>).
export const FORLADDA_VILA = 600;

export async function forladda(env) {
  const kv = env.SOK_KV && typeof env.SOK_KV.get === 'function' ? env.SOK_KV : null;
  if (!kv || !env.ASSETS || !env.BROWSER || typeof env.BROWSER.quickAction !== 'function') return { gjord: null };
  const f = await env.ASSETS.fetch(new Request('https://noterat.invalid/rapportdokument/originalen.json'));
  const lista = f.ok ? await f.json().catch(() => null) : null;
  if (!lista || typeof lista !== 'object' || Array.isArray(lista)) return { gjord: null };
  const sec = Object.entries(lista)
    .filter(([dok, p]) => ORIGINAL_ID.test(dok) && dok.endsWith('-rapport') && p && p.format === 'html' && p.kalla === 'SEC' && typeof p.url === 'string')
    .sort(([a], [b]) => b.localeCompare(a));
  if (!sec.length) return { gjord: null };
  const klara = new Set(String((await kv.get('original:klara')) || '').split('\n').filter(Boolean));
  const fore = klara.size;
  let gjord = null;
  let fel = null;
  for (const [dok, post] of sec) {
    let adress;
    try {
      adress = new URL(post.url);
    } catch {
      continue;
    }
    if (adress.protocol !== 'https:' && adress.protocol !== 'http:') continue;
    const kvNyckel = await secNyckel(dok, adress);
    if (klara.has(kvNyckel)) continue;
    // Gjord redan – när jag öppnade rapporten innan förladdningen hann: bara in i listan.
    const finns = await kv.get(kvNyckel, { type: 'stream' }).catch(() => null);
    if (finns) {
      if (typeof finns.cancel === 'function') await finns.cancel().catch(() => {});
      klara.add(kvNyckel);
      continue;
    }
    if (await kv.get(`original:forsok:${kvNyckel}`).catch(() => null)) continue;
    await kv.put(`original:forsok:${kvNyckel}`, new Date().toISOString(), { expirationTtl: FORLADDA_VILA }).catch(() => {});
    const svaret = await gorSecPdf(env, adress);
    if (svaret.fel) {
      const j = await svaret.fel.json().catch(() => ({}));
      fel = `${dok}: ${j.fel || svaret.fel.status}`;
    } else if (await sparaSecPdf(kv, kvNyckel, adress, svaret.data)) {
      klara.add(kvNyckel);
      gjord = dok;
    }
    break;
  }
  if (klara.size !== fore) await kv.put('original:klara', [...klara].join('\n')).catch(() => {});
  if (gjord) console.log(`Förladdningen: PDF:en av ${gjord} gjord och sparad.`);
  if (fel) console.log(`Förladdningen: ${fel}`);
  return { gjord, fel };
}

export async function originalet(req, env, ctx, url, { forteckning = '/rapportdokument/originalen.json', kollaInloggning = true } = {}) {
  if (kollaInloggning && !(await inloggad(req, env))) return svar(401, { fel: 'Inte inloggad via Cloudflare Access – ladda om sidan.' });
  const dok = url.searchParams.get('dok') || '';
  if (!ORIGINAL_ID.test(dok)) return svar(400, { fel: 'Ange dokumentet, t.ex. ?dok=2026-11-03-verisure-q3-2026-rapport.' });
  // delade dokumenten (lensOriginalet).
  const f = await env.ASSETS.fetch(new Request(new URL(forteckning, url.origin)));
  const lista = f.ok ? await f.json().catch(() => null) : null;
  if (!lista || typeof lista !== 'object' || Array.isArray(lista)) return svar(503, { fel: 'Förteckningen över originalen saknas – sajten har inte byggts med den.' });
  const post = Object.hasOwn(lista, dok) ? lista[dok] : null;
  if (!post || typeof post.url !== 'string') return svar(404, { fel: 'Dokumentet finns inte i förteckningen.' });
  // SEC:s HTML-dokument görs till PDF (secPdf); andra HTML-original visas som text.
  const sec = post.format === 'html' && post.kalla === 'SEC';
  if (post.format !== 'pdf' && !sec) return svar(404, { fel: 'Originalet är ingen PDF – sidan visar texten.' });
  let adress;
  try {
    adress = new URL(post.url);
  } catch {
    adress = null;
  }
  if (!adress || (adress.protocol !== 'https:' && adress.protocol !== 'http:')) return svar(404, { fel: 'Originalets adress är ogiltig.' });

  // Till webbläsaren: privat, och oföränderlig – sidan lägger adressens kontrollsumma i frågan (v), så ett dokument som
  // hämtats om får en ny adress. Cachens kopia: offentlig, annars sparar Cloudflare den inte.
  const tillWebblasaren = (langd) => ({
    'Content-Type': 'application/pdf',
    'Content-Disposition': `inline; filename="${dok}.pdf"`,
    'Cache-Control': 'private, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
    ...(langd ? { 'Content-Length': String(langd) } : {}),
  });
  const summa = (await sha256Hex(adress.href)).slice(0, 16);
  const nyckel = new Request(`https://originalet.noterat.invalid/${dok}/${summa}${sec ? `-${SEC_PDF_VERSION}` : ''}`);
  const cache = globalThis.caches ? globalThis.caches.default : null;
  const sparad = cache ? await cache.match(nyckel) : null;
  if (sparad) return new Response(req.method === 'HEAD' ? null : sparad.body, { headers: tillWebblasaren(sparad.headers.get('Content-Length')) });
  if (sec) return await secPdf(req, env, ctx, { adress, nyckel, kvNyckel: await secNyckel(dok, adress), cache, tillWebblasaren });

  let r;
  // Ett original jag laddat upp (sajtens egen /filer/uppladdat/…) hämtas ur grenen filer, inte över nätet.
  const egen = adress.host === url.host && adress.pathname.startsWith('/filer/uppladdat/');
  try {
    r = egen
      ? await fetch(`${githubAdress(env, decodeURIComponent(adress.pathname.slice('/filer/'.length)))}?ref=${encodeURIComponent(env.GITHUB_FILER || 'filer')}`, {
          headers: { ...githubHuvud(env), Accept: 'application/vnd.github.raw' },
        })
      : await fetch(adress.href, { headers: { 'User-Agent': avsandare(env), Accept: 'application/pdf, */*;q=0.8' }, redirect: 'follow' });
  } catch (e) {
    return svar(502, { fel: `Originalet gick inte att hämta från ${adress.hostname} (${e && e.message ? e.message : e}).` });
  }
  if (!r.ok || !r.body) return svar(502, { fel: `Originalet gick inte att hämta – ${adress.hostname} svarade ${r.status}.` });
  // Packad på vägen (Content-Encoding) stämmer inte längden med det som kommer ut ur fetch – då anges ingen.
  const langd = r.headers.get('Content-Encoding') ? 0 : Number(r.headers.get('Content-Length')) || 0;
  if (langd > ORIGINAL_MAX) {
    await r.body.cancel().catch(() => {});
    return svar(413, { fel: 'Originalet är för stort att visa här – öppna det på originalets adress.' });
  }
  const strom = await pdfStrom(r.body);
  if (!strom) return svar(502, { fel: `Originalets adress gav ingen PDF (${adress.hostname}).` });
  if (!cache) return new Response(req.method === 'HEAD' ? null : strom, { headers: tillWebblasaren(langd) });
  // En gren till webbläsaren och en till cachen; cachen fylls färdigt även om sidan stängs mitt i.
  const [webblasaren, cachen] = strom.tee();
  const spara = cache
    .put(nyckel, new Response(cachen, { headers: { 'Content-Type': 'application/pdf', 'Cache-Control': 'public, max-age=31536000, immutable', ...(langd ? { 'Content-Length': String(langd) } : {}) } }))
    .catch(() => {});
  if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(spara);
  if (req.method === 'HEAD') {
    webblasaren.cancel().catch(() => {});
    return new Response(null, { headers: tillWebblasaren(langd) });
  }
  return new Response(webblasaren, { headers: tillWebblasaren(langd) });
}
