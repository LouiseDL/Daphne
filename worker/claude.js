// Noterat – Workern: Claude-API:t: anropet, strömmen till webbläsaren medan Claude arbetar och kostnaden – delat av granskningarna
// och sökningens svar (claudeStrom och radStrom: Claudes text strömmas ord för ord till sidan).
// Ingången och vägvalet står i worker/index.js.

import { svar } from './gemensamt.js';
import { runda } from './inlaggsdelar.js';

// ---------------------------------------------------------------- Claudes granskning av DCF:n

// Knappen Granska med Claude på /dcf/<bolag>/ (prompten i prompter/dcf-granskning.md, som bygget lägger i
// /dcf/granskning.json). Sidan anropar i två steg:
//   steg "mal":     bolagets kommunicerade mål – Claude med webbsökning; texten och källorna går tillbaka till sidan
//                   (steget hoppas över när målen söktes nyligen)
//   steg "granska": granskningen av sidans underlag och målen – Claude svarar i JSON-schemat ur /dcf/granskning.json;
//                   Workern sparar svaret i dcf/granskning/<bolag>/ÅÅÅÅ-MM-DD-HHMM.yaml och skickar det till sidan
// Nyckeln ANTHROPIC_API_KEY är en hemlighet i Cloudflare (som GITHUB_TOKEN) och står aldrig i repot. Svaret strömmas:
// ett blanksteg var tionde sekund medan Claude arbetar (JSON tål inledande blanksteg), så att anslutningen hålls öppen;
// därför kommer ett fel efter starten som { fel } i ett svar med status 200.

/** USD per miljon tokens, in och ut (Claude-API:ts prislista 1 november 2026), och per webbsökning. */
export const CLAUDE_PRIS = { 'claude-opus-5-5': [4, 20], 'claude-sonnet-5-5': [2, 10], 'claude-haiku-5-5': [0.1, 0.5], 'claude-fable-5-1': [10, 50] };
export const SOKNING_USD = 0.01;
export const NYCKEL = /^[0-9a-f]{8}$/;
export const PULS_MS = 10_000;

/** {namn} i promptens text byts mot värdet. */
export const fyll = (mall, varden) => mall.replace(/\{(\w+)\}/g, (m, k) => (k in varden ? varden[k] : m));

export class ClaudeFel extends Error {}

/** Huvudet till Claude-API:t. */
function claudeHuvud(env) {
  return {
    authorization: `Bearer ${env.ANTHROPIC_API_KEY}`,
    'anthropic-version': '2023-06-01',
    'content-type': 'application/json',
    // En nyckel som inte är knuten till en arbetsyta i Claude Console behöver arbetsytans id (frivillig variabel).
    ...(env.ANTHROPIC_WORKSPACE_ID ? { 'anthropic-workspace-id': env.ANTHROPIC_WORKSPACE_ID } : {}),
  };
}

/** Ett anrop till Claude. Fel blir ClaudeFel med ett meddelande som går att visa. */
export async function claudeAnrop(env, body) {
  let r;
  try {
    r = await fetch(`${env.ANTHROPIC_API || 'https://api.anthropic.com'}/v1/messages`, { method: 'POST', headers: claudeHuvud(env), body: JSON.stringify(body) });
  } catch (e) {
    throw new ClaudeFel(`Claude gick inte att nå (${e && e.message ? e.message : e}).`);
  }
  const j = await r.json().catch(() => ({}));
  if (r.ok) return j;
  throw claudeFel(r.status, j);
}

/** Ett felsvar från Claude-API:t som ett ClaudeFel med ett meddelande som går att visa. */
function claudeFel(status, j) {
  const text_ = j && j.error && j.error.message ? String(j.error.message) : '';
  const msg = text_ ? `: ${text_}` : '';
  if (/credit balance/i.test(text_)) return new ClaudeFel('Krediterna i Claude Console är slut – fyll på under Billing (platform.claude.com/settings/billing).');
  if (/not scoped to a workspace|anthropic-workspace-id/i.test(text_))
    return new ClaudeFel('Nyckeln är inte knuten till en arbetsyta – skapa en ny nyckel i Claude Console och välj Default Workspace, och byt värdet på ANTHROPIC_API_KEY i Cloudflare.');
  if (status === 401) return new ClaudeFel('Claude godtog inte nyckeln (ANTHROPIC_API_KEY) – den kan vara fel, utgången eller återkallad.');
  if (status === 403) return new ClaudeFel(`Nyckeln får inte göra det här${msg}.`);
  if (status === 429) return new ClaudeFel('För många anrop till Claude just nu – försök igen om en minut.');
  if (status === 529 || status === 503 || (j && j.error && j.error.type === 'overloaded_error')) return new ClaudeFel('Claude är överbelastad just nu – försök igen om en stund.');
  if (status === 400) return new ClaudeFel(`Claude tog inte emot anropet${msg}.`);
  if (!status) return new ClaudeFel(`Claude avbröt svaret${msg}.`);
  return new ClaudeFel(`Claude svarade ${status}${msg}.`);
}

/** Ett anrop som Claude får arbeta klart med: ett långt sökpass kan pausas (stop_reason pause_turn) och fortsätter då
 *  med det som redan sagts. Returnerar sista svaret, alla delar i turen och förbrukningen. */
export async function claudeKlart(env, body, varv = 4) {
  const delar = [];
  const anvandning = { in: 0, ut: 0, sokningar: 0 };
  let svar = null;
  for (let i = 0; i < varv; i++) {
    const messages = delar.length ? [...body.messages, { role: 'assistant', content: delar }] : body.messages;
    svar = await claudeAnrop(env, { ...body, messages });
    const u = svar.usage || {};
    anvandning.in += (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
    anvandning.ut += u.output_tokens || 0;
    anvandning.sokningar += (u.server_tool_use && u.server_tool_use.web_search_requests) || 0;
    delar.push(...(Array.isArray(svar.content) ? svar.content : []));
    if (svar.stop_reason !== 'pause_turn') break;
  }
  return { svar, delar, anvandning };
}

/** Vad anropen kostade i USD, eller null för en modell som inte står i prislistan. */
export function kostnadUsd(modell, a) {
  const p = CLAUDE_PRIS[modell];
  return p ? runda((a.in / 1e6) * p[0] + (a.ut / 1e6) * p[1] + a.sokningar * SOKNING_USD, 4) : null;
}

/** Svaret strömmas: blanksteg medan arbetet pågår, sedan JSON:en. */
export function strom(ctx, arbete, pulsMs = PULS_MS) {
  const { readable, writable } = new TransformStream();
  const skrivare = writable.getWriter();
  const kod = new TextEncoder();
  const jobb = (async () => {
    const puls = setInterval(() => skrivare.write(kod.encode(' ')).catch(() => {}), pulsMs);
    let ut;
    try {
      ut = await arbete();
    } catch (e) {
      ut = { fel: e instanceof ClaudeFel ? e.message : `Något gick fel i Workern: ${e && e.message ? e.message : e}` };
    } finally {
      clearInterval(puls);
    }
    try {
      await skrivare.write(kod.encode(JSON.stringify(ut)));
      await skrivare.close();
    } catch {
      // Sidan har stängts – inget att göra.
    }
  })();
  if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(jobb);
  return new Response(readable, { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}

/** Ett anrop där Claudes text strömmas: varje textbit går till nyText(bit) så fort den kommer (Claude-API:ts
 *  server-sent events). Returnerar { stopp, anvandning }. Fel – också mitt i strömmen – blir ClaudeFel. */
export async function claudeStrom(env, body, nyText) {
  let r;
  try {
    r = await fetch(`${env.ANTHROPIC_API || 'https://api.anthropic.com'}/v1/messages`, { method: 'POST', headers: claudeHuvud(env), body: JSON.stringify({ ...body, stream: true }) });
  } catch (e) {
    throw new ClaudeFel(`Claude gick inte att nå (${e && e.message ? e.message : e}).`);
  }
  if (!r.ok || !r.body) throw claudeFel(r.status, await r.json().catch(() => ({})));
  const anvandning = { in: 0, ut: 0, sokningar: 0 };
  let stopp = null;
  const hantera = (data) => {
    let h;
    try {
      h = JSON.parse(data);
    } catch {
      return;
    }
    if (h.type === 'content_block_delta' && h.delta && h.delta.type === 'text_delta' && h.delta.text) nyText(h.delta.text);
    else if (h.type === 'message_start' && h.message && h.message.usage) {
      const u = h.message.usage;
      anvandning.in += (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
      anvandning.ut += u.output_tokens || 0;
    } else if (h.type === 'message_delta') {
      if (h.usage && typeof h.usage.output_tokens === 'number') anvandning.ut = h.usage.output_tokens;
      if (h.delta && h.delta.stop_reason) stopp = h.delta.stop_reason;
    } else if (h.type === 'error') throw claudeFel(0, h);
  };
  const lasare = r.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = '';
  for (;;) {
    const { value, done } = await lasare.read();
    if (done) break;
    buf += value;
    let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const handelse = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const data = handelse
        .split('\n')
        .filter((rad) => rad.startsWith('data:'))
        .map((rad) => rad.slice(5).trimStart())
        .join('\n');
      if (data) hantera(data);
    }
  }
  return { stopp, anvandning };
}

/** Ett svar i rader (NDJSON): arbete(skicka) skickar ett objekt per rad medan det pågår; en tom rad var tionde sekund
 *  håller anslutningen öppen. Ett fel blir raden { fel }. no-transform: Cloudflare komprimerar och buffrar inte. */
export function radStrom(ctx, arbete, pulsMs = PULS_MS) {
  const { readable, writable } = new TransformStream();
  const skrivare = writable.getWriter();
  const kod = new TextEncoder();
  const skicka = (obj) => skrivare.write(kod.encode(JSON.stringify(obj) + '\n')).catch(() => {});
  const jobb = (async () => {
    const puls = setInterval(() => skrivare.write(kod.encode('\n')).catch(() => {}), pulsMs);
    try {
      await arbete(skicka);
    } catch (e) {
      await skicka({ fel: e instanceof ClaudeFel ? e.message : `Något gick fel i Workern: ${e && e.message ? e.message : e}` });
    } finally {
      clearInterval(puls);
    }
    try {
      await skrivare.close();
    } catch {
      // Sidan har stängts – inget att göra.
    }
  })();
  if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(jobb);
  return new Response(readable, {
    status: 200,
    headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no' },
  });
}
