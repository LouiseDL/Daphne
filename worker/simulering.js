// Noterat – Workern: Portföljsimuleringens utkast i KV (GET/POST /api/simulering).
// Ingången och vägvalet står i worker/index.js.

import { inloggad } from './access.js';
import { stockholm, svar } from './gemensamt.js';
import { skrivkontroll } from './github.js';
import { text } from './inlaggsdelar.js';

// ---------------------------------------------------------------- Portföljsimuleringens utkast (KV)

// Utkastet på /portfoljsimulering/ – målvikterna, de tillagda bolagen och inställningarna, en per portfölj – sparas i
// KV-namnrymden daphne-sok (bindningen SOK_KV, nyckeln simulering:<portfölj>) medan jag arbetar, så att det finns
// kvar tills jag ändrar det, också på en annan dator. Det är ett utkast och inget inlägg: det skrivs över varje gång,
// står aldrig i repot och ändrar ingenting på sajten. En simulering att följa upp sparas i dagboken (typ simulering).
export const UTKAST_MAX = 200_000;
export const PORTFOLJ_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
export const utkastNyckel = (portfolj) => `simulering:${portfolj}`;

export async function lasSimulering(req, env, url) {
  if (!(await inloggad(req, env))) return svar(401, { fel: 'Inte inloggad via Cloudflare Access – ladda om sidan.' });
  if (!env.SOK_KV) return svar(503, { fel: 'KV-namnrymden (SOK_KV) saknas i Workern.' });
  const lista = String(url.searchParams.get('portfolj') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!lista.length || lista.length > 10 || !lista.every((p) => PORTFOLJ_ID.test(p))) return svar(400, { fel: 'Ange portföljerna, t.ex. ?portfolj=pa,globalfond.' });
  const lagen = {};
  for (const p of lista) {
    const text = await env.SOK_KV.get(utkastNyckel(p));
    let v = null;
    try {
      v = text ? JSON.parse(text) : null;
    } catch {
      v = null;
    }
    lagen[p] = v && v.lage && typeof v.lage === 'object' && !Array.isArray(v.lage) ? { lage: v.lage, andrad: typeof v.andrad === 'string' ? v.andrad : null } : null;
  }
  return svar(200, { lagen });
}

export async function sparaSimulering(req, env, url) {
  const k = await skrivkontroll(req, env, url, { max: UTKAST_MAX, forLangt: 'Utkastet är för stort.', github: false, nekad: 'Bara sajtens ägare kan spara simuleringen.' });
  if (k) return k;
  if (!env.SOK_KV) return svar(503, { fel: 'KV-namnrymden (SOK_KV) saknas i Workern.' });
  let in_;
  try {
    in_ = await req.json();
  } catch {
    return svar(400, { fel: 'Utkastet gick inte att läsa.' });
  }
  const portfolj = in_ && typeof in_.portfolj === 'string' ? in_.portfolj : '';
  if (!PORTFOLJ_ID.test(portfolj)) return svar(400, { fel: 'Portföljen saknas eller är ogiltig.' });
  const lage = in_.lage;
  if (!lage || typeof lage !== 'object' || Array.isArray(lage)) return svar(400, { fel: 'Utkastet saknas.' });
  const andrad = new Date().toISOString();
  const text = JSON.stringify({ lage, andrad });
  if (text.length > UTKAST_MAX) return svar(413, { fel: 'Utkastet är för stort.' });
  await env.SOK_KV.put(utkastNyckel(portfolj), text);
  return svar(200, { andrad, klockslag: stockholm().klockslag });
}
