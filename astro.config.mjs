import { readFileSync } from 'node:fs';
// Noterat – statisk sajt byggd ur repots innehåll, bara för mig (Cloudflare Access).
// Innehållet ligger i briefer/, analyser/, tesbank/, beslutslogg/, portfolj/ (en fil per portfölj:
// PA och Globalfond) och prompter/; koden för sajten ligger i src/. Se README.md.
import { cp } from 'node:fs/promises';
import { defineConfig } from 'astro/config';

// Originalet som PDF på rapportsidan (src/lib/originalet.ts) ritas med PDF.js, som behöver sina datafiler på sajten:
// typsnitten för PDF:er som inte bäddar in sina, CMap-tabellerna för asiatiska typsnitt, wasm-avkodarna (JPEG 2000,
// JBIG2, färghantering) och färgprofilen. De kopieras ur node_modules/pdfjs-dist till dist/pdfjs/ vid varje bygge –
// inget av det står i repot. (PDF.js eget skriptspråk, quickjs, behövs inte.)
const pdfjsFiler = {
  name: 'pdfjs-filer',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      const kalla = new URL('./node_modules/pdfjs-dist/', import.meta.url);
      for (const mapp of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
        await cp(new URL(`${mapp}/`, kalla), new URL(`pdfjs/${mapp}/`, dir), { recursive: true, filter: (f) => !/quickjs/i.test(String(f)) });
      }
    },
  },
};

/** Sajtens adress ur sajt.yaml (adress), för länkarna som byggs med site. */
function sajtAdress() {
  try {
    const m = readFileSync(new URL('./sajt.yaml', import.meta.url), 'utf-8').match(/^adress:\s*['"]?([^'"\s#]+)/m);
    return m ? m[1].replace(/\/+$/, '') : 'https://noterat.example.se';
  } catch {
    return 'https://noterat.example.se';
  }
}

export default defineConfig({
  site: sajtAdress(),
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory' },
  devToolbar: { enabled: false },
  integrations: [pdfjsFiler],
  markdown: {
    // Arkivtexterna från Google Drive har egna tabeller och länkar; inga extra plugins behövs.
    gfm: true,
    shikiConfig: { theme: 'github-light', wrap: true },
  },
});
