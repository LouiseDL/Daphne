// Sista steget när sajten byggs: punkterna i Tes-banken skrivs ut på varje sida. Där en text säger "VSURE-1" visar
// sajten punktens namn ("Anskaffningskostnaden"), och ett tryck på namnet visar bolaget, läget och tröskeln
// (Base.astro). Det gäller allt som står kvar efter komponenterna – rubriker, utdrag ur briefer, flaggor, fält i
// Beslutsloggen. Texterna i repot har kvar sina ID:n.
//
// Undantag: prompterna, handboken och agenternas sidor (där ID:n är exempel i instruktioner) och mina analyser
// (mina ord, som de står). Inom en sida rörs aldrig länkar, kod, skript, stilar, formulärfält eller grafer.
// Samtidigt ritas nyckelpeernas ◆ om till en liten markör i mässing (markeraPeers) – tecknet står kvar i texten.
import { defineMiddleware } from 'astro:middleware';
import { lankaPunkterHtml, markeraPeers } from './lib/md';
import { punktKarta } from './lib/punkter';

const UNDANTAG = ['/prompter/', '/handbok/', '/agenter/', '/analyser/'];

export const onRequest = defineMiddleware(async (ctx, next) => {
  const svar = await next();
  if (!(svar.headers.get('content-type') ?? '').includes('text/html')) return svar;
  if (UNDANTAG.some((u) => ctx.url.pathname.startsWith(u))) {
    const html = await svar.text();
    return new Response(html, { status: svar.status, statusText: svar.statusText, headers: svar.headers });
  }
  const html = await svar.text();
  const karta = await punktKarta();
  return new Response(markeraPeers(lankaPunkterHtml(html, karta)), { status: svar.status, statusText: svar.statusText, headers: svar.headers });
});
