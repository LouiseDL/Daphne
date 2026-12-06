// Noterat – Workern: POST /api/pdf: PDF:en av en sida, gjord av Browser Run.
// Ingången och vägvalet står i worker/index.js.

import { inloggad } from './access.js';
import { base64Bytes, htmlEsc, svar } from './gemensamt.js';
import { text } from './inlaggsdelar.js';

// ---------------------------------------------------------------- PDF:en av en sida (Browser Run)
//
// Sidan (src/lib/pdf.ts) skickar sig själv som självförsörjande HTML – stilen och bilderna inlagda, inga skript –
// så att den huvudlösa webbläsaren inte behöver hämta något från sajten, som den inte når (Cloudflare Access).
// Typsnitten läggs in här: sidan når inte /fonter/ från Browser Run, så sajtens typsnitt – Bodoni Moda i rubrikerna,
// Source Serif 4 i texten och Inter i siffror och tabeller (public/fonter/, SIL Open Font License) – läses ur dist/ via
// ASSETS och bäddas in i stilen.
// Browser Run ingår i Workers-planen (tio minuters webbläsartid om dagen på den fria planen); en PDF tar några sekunder.

export const PDF_MAX = 40 * 1024 * 1024;
export const PDF_FONTER = [
  { fil: 'source-serif-4-latin-400-normal.woff2', familj: 'Source Serif 4', vikt: 400, stil: 'normal' },
  { fil: 'source-serif-4-latin-400-italic.woff2', familj: 'Source Serif 4', vikt: 400, stil: 'italic' },
  { fil: 'source-serif-4-latin-600-normal.woff2', familj: 'Source Serif 4', vikt: 600, stil: 'normal' },
  { fil: 'source-serif-4-latin-700-normal.woff2', familj: 'Source Serif 4', vikt: 700, stil: 'normal' },
  { fil: 'inter-latin-400-normal.woff2', familj: 'Inter', vikt: 400, stil: 'normal' },
  { fil: 'inter-latin-400-italic.woff2', familj: 'Inter', vikt: 400, stil: 'italic' },
  { fil: 'inter-latin-500-normal.woff2', familj: 'Inter', vikt: 500, stil: 'normal' },
  { fil: 'inter-latin-600-normal.woff2', familj: 'Inter', vikt: 600, stil: 'normal' },
  { fil: 'inter-latin-600-normal.woff2', familj: 'Inter', vikt: 700, stil: 'normal' },
  { fil: 'bodoni-moda-latin-400-normal.woff2', familj: 'Bodoni Moda', vikt: 400, stil: 'normal' },
  { fil: 'bodoni-moda-latin-400-italic.woff2', familj: 'Bodoni Moda', vikt: 400, stil: 'italic' },
  { fil: 'bodoni-moda-latin-600-normal.woff2', familj: 'Bodoni Moda', vikt: 600, stil: 'normal' },
];
/** Stilen med typsnitten inbäddade – byggs en gång per Worker-instans. */
export let pdfStilCache = null;

/** @font-face för typsnitten i public/fonter/ som data-adresser, och sajtens två typsnittsvariabler satta till dem. */
export async function pdfStil(env, origin) {
  if (pdfStilCache) return pdfStilCache;
  const regler = [];
  for (const f of PDF_FONTER) {
    try {
      const r = await env.ASSETS.fetch(new Request(new URL(`/fonter/${f.fil}`, origin)));
      if (!r.ok) continue;
      const b = base64Bytes(new Uint8Array(await r.arrayBuffer()));
      regler.push(`@font-face{font-family:'${f.familj}';font-style:${f.stil};font-weight:${f.vikt};font-display:block;src:url(data:font/woff2;base64,${b}) format('woff2')}`);
    } catch {
      /* typsnittet saknas – webbläsaren tar det den har */
    }
  }
  if (regler.length)
    regler.push(`:root{--display:'Bodoni Moda',Georgia,serif;--serif:'Source Serif 4','Palatino Linotype',Palatino,Georgia,serif;--sans:'Inter',-apple-system,'Segoe UI',Helvetica,Arial,sans-serif}`);
  pdfStilCache = regler.length ? `<style>${regler.join('\n')}</style>` : '';
  return pdfStilCache;
}

/** Sidfoten på varje sida i PDF:en: sidans namn och sidnumret (Chromiums mallar; typsnitten i sidan når inte hit). */
export function pdfSidfot(titel) {
  const stil = "font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;font-size:7.5pt;color:#5e5850;";
  return (
    `<div style="${stil}width:100%;padding:0 14mm;display:flex;justify-content:space-between;align-items:baseline;">` +
    `<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:70%;">${htmlEsc(titel)}</span>` +
    `<span>Sida <span class="pageNumber"></span> av <span class="totalPages"></span></span></div>`
  );
}

/** Anropets JSON: som den är (application/json) eller gzip-packad (application/octet-stream med X-Innehall: gzip –
 *  sidan packar den med CompressionStream, så att en förstudie på ett par hundra kilobyte blir några tiotal att
 *  skicka från mobilen). Större text än PDF_MAX efter uppackningen stoppas. */
export async function pdfAnrop(req) {
  const typ = req.headers.get('Content-Type') || '';
  const packad = (req.headers.get('X-Innehall') || '').toLowerCase() === 'gzip';
  if (packad ? !typ.includes('application/octet-stream') : !typ.includes('application/json')) return { fel: svar(415, { fel: 'Sidan ska skickas som JSON, packad eller inte.' }) };
  let text_;
  try {
    if (!packad) text_ = await req.text();
    else {
      const delar = [];
      let langd = 0;
      const lasare = req.body.pipeThrough(new DecompressionStream('gzip')).getReader();
      for (;;) {
        const { done, value } = await lasare.read();
        if (done) break;
        langd += value.byteLength;
        if (langd > PDF_MAX) {
          await lasare.cancel().catch(() => {});
          return { fel: svar(413, { fel: 'Sidan är för stor för PDF-tjänsten.' }) };
        }
        delar.push(value);
      }
      const allt = new Uint8Array(langd);
      let i = 0;
      for (const d of delar) {
        allt.set(d, i);
        i += d.byteLength;
      }
      text_ = new TextDecoder().decode(allt);
    }
  } catch {
    return { fel: svar(400, { fel: packad ? 'Sidan gick inte att packa upp.' : 'Sidan gick inte att läsa.' }) };
  }
  try {
    return { in_: JSON.parse(text_) };
  } catch {
    return { fel: svar(400, { fel: 'Sidan gick inte att läsa som JSON.' }) };
  }
}

/** Browser Runs nej: dagens webbläsartid (fria planen: tio minuter) eller för tätt mellan anropen (en PDF per tio
 *  sekunder) – båda kommer som 429, men bara det första är värt att vänta en dag på. */
export function pdfNej(status, meddelande) {
  const m = String(meddelande || '');
  if (/time limit|limit exceeded|for today/i.test(m)) return svar(429, { fel: 'Dagens webbläsartid i Browser Run är slut – försök i morgon, eller skriv ut som PDF.' });
  if (status === 429 || /\b429\b|rate limit|too many/i.test(m)) return svar(429, { fel: 'PDF-tjänsten tar en PDF i taget med tio sekunders mellanrum – vänta en stund och försök igen.' });
  return null;
}

export async function gorPdf(req, env, url) {
  // Bara från sajten själv, bara den som är inloggad via Access – men också den som bara får läsa.
  const origin = req.headers.get('Origin');
  if (origin && origin !== url.origin) return svar(403, { fel: 'Fel ursprung.' });
  const site = req.headers.get('Sec-Fetch-Site');
  if (site && site !== 'same-origin') return svar(403, { fel: 'Fel ursprung.' });
  const typ = req.headers.get('Content-Type') || '';
  if (!typ.includes('application/json') && !typ.includes('application/octet-stream')) return svar(415, { fel: 'Sidan ska skickas som JSON, packad eller inte.' });
  if (Number(req.headers.get('Content-Length') || 0) > PDF_MAX) return svar(413, { fel: 'Sidan är för stor för PDF-tjänsten.' });
  const email = await inloggad(req, env);
  if (!email) return svar(401, { fel: 'Inte inloggad via Cloudflare Access – ladda om sidan.' });
  if (!env.BROWSER || typeof env.BROWSER.quickAction !== 'function')
    return svar(503, { fel: 'PDF-tjänsten (Browser Run) är inte påkopplad i Workern – bindningen BROWSER i wrangler.jsonc saknas.' });

  const { in_, fel } = await pdfAnrop(req);
  if (fel) return fel;
  const html = in_ && typeof in_.html === 'string' ? in_.html : '';
  if (!html || !/<html[\s>]/i.test(html.slice(0, 2000))) return svar(400, { fel: 'Sidans HTML saknas.' });
  if (html.length > PDF_MAX) return svar(413, { fel: 'Sidan är för stor för PDF-tjänsten.' });
  const titel = text(in_.titel, 200) || 'Noterat';
  const lage = in_.lage === 'med' ? 'med' : 'utan';

  // Typsnitten läggs in sist i <head>, så att de gäller före sidans egen stil.
  const stil = await pdfStil(env, url.origin);
  const dokument = stil && /<\/head>/i.test(html) ? html.replace(/<\/head>/i, `${stil}</head>`) : html;

  let r;
  try {
    r = await env.BROWSER.quickAction('pdf', {
      html: dokument,
      gotoOptions: { waitUntil: 'load', timeout: 45_000 },
      pdfOptions: {
        format: 'a4',
        printBackground: true,
        preferCSSPageSize: false,
        displayHeaderFooter: true,
        headerTemplate: '<div></div>',
        footerTemplate: pdfSidfot(titel),
        margin: { top: '14mm', right: '14mm', bottom: '18mm', left: '14mm' },
        timeout: 60_000,
      },
    });
  } catch (e) {
    const m = e && e.message ? e.message : String(e);
    return pdfNej(0, m) || svar(502, { fel: `PDF-tjänsten svarade inte: ${m.slice(0, 300)}` });
  }
  if (!r || !r.ok) {
    const t = r ? (await r.text().catch(() => '')).slice(0, 300) : '';
    return (r && pdfNej(r.status, t)) || svar(502, { fel: `PDF-tjänsten svarade ${r ? r.status : 'inte'}${t ? `: ${t}` : ''}` });
  }
  const namn = `${titel.replace(/:\s*/g, ' ').replace(/[\\/*?"<>|]/g, '').replace(/\s+/g, ' ').trim() || 'Sida'} – Noterat${lage === 'med' ? ' (med markeringar)' : ''}.pdf`;
  const ascii = namn.replace(/[–—]/g, '-').normalize('NFKD').replace(/[^\x20-\x7e]/g, '').replace(/"/g, '').replace(/\s+/g, ' ') || 'noterat.pdf';
  return new Response(r.body, {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(namn)}`,
      'Cache-Control': 'no-store',
    },
  });
}
