// Noterat – Workern: Sökningen på betydelse (/api/sok, /api/sok/status, /api/sok/svar) – själva sökningen står i worker/sok.js.
// Ingången och vägvalet står i worker/index.js.

import * as sok from './sok.js';
import { inloggad } from './access.js';
import { claudeStrom, kostnadUsd, radStrom } from './claude.js';
import { stockholm, svar } from './gemensamt.js';
import { skrivbegaran } from './github.js';

// ---------------------------------------------------------------- Semantisk sökning (worker/sok.js)

export async function sokApi(req, env, url) {
  if (!(await inloggad(req, env))) return svar(401, { fel: 'Inte inloggad via Cloudflare Access – ladda om sidan.' });
  if (!env.SOK_INDEX || !env.AI) return svar(503, { fel: 'Sökningen på betydelse är inte uppsatt i Workern.' });
  const p = sok.parametrar(Object.fromEntries(url.searchParams));
  if (p.fel) return svar(400, p);
  return svar(200, { traffar: await sok.sok(env, p) });
}

export async function sokStatus(req, env) {
  if (!(await inloggad(req, env))) return svar(401, { fel: 'Inte inloggad via Cloudflare Access – ladda om sidan.' });
  return svar(200, await sok.status(env));
}

export async function sokSvar(req, env, url, ctx) {
  const beg = await skrivbegaran(req, env, url, 4000, 'Frågan är för lång.');
  if (beg.fel) return beg.fel;
  if (!env.ANTHROPIC_API_KEY)
    return svar(503, { fel: 'Claude-nyckeln saknas i Workern – lägg in hemligheten ANTHROPIC_API_KEY i Cloudflare (Workers & Pages → daphne → Settings → Variables and Secrets).' });
  if (!env.SOK_INDEX || !env.AI) return svar(503, { fel: 'Sökningen på betydelse är inte uppsatt i Workern.' });
  const p = sok.parametrar(beg.in_ || {});
  if (p.fel) return svar(400, p);
  // Svaret strömmas i rader (NDJSON) så att texten syns medan Claude skriver.
  return radStrom(ctx, (skicka) => sok.svaraMedClaude(env, p, stockholm().dag, { claudeStrom, kostnadUsd }, skicka));
}
