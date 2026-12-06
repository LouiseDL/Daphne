// Noterat – Workern: Inloggningen: Cloudflare Access-tokenet kontrolleras (signatur, aud, iss, giltighetstid) och bara SKRIVARE får skriva.
// Ingången och vägvalet står i worker/index.js.

import { svar } from './gemensamt.js';

// ---------------------------------------------------------------- Inloggning (Cloudflare Access)

export let certCache = { tid: 0, nycklar: [] };

export async function accessNycklar(env, tvinga = false) {
  if (!tvinga && certCache.nycklar.length && Date.now() - certCache.tid < 3600_000) return certCache.nycklar;
  const adress = env.ACCESS_CERTS || `https://${env.ACCESS_TEAM}/cdn-cgi/access/certs`;
  const r = await fetch(adress);
  if (!r.ok) throw new Error(`Access-nycklarna gick inte att hämta (${r.status})`);
  const j = await r.json();
  certCache = { tid: Date.now(), nycklar: j.keys || [] };
  return certCache.nycklar;
}

export function b64urlBytes(s) {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '='));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}
export const b64urlJson = (s) => JSON.parse(new TextDecoder().decode(b64urlBytes(s)));

export function kaka(req, namn) {
  const m = (req.headers.get('Cookie') || '').match(new RegExp(`(?:^|;\\s*)${namn}=([^;]+)`));
  return m ? m[1] : null;
}

/** E-postadressen i ett giltigt Access-token, annars null. aud är Access-applikationens id (ACCESS_AUD). */
export async function inloggad(req, env, aud = env.ACCESS_AUD) {
  const jwt = req.headers.get('Cf-Access-Jwt-Assertion') || kaka(req, 'CF_Authorization');
  if (!jwt || !aud || !env.ACCESS_TEAM) return null;
  const delar = jwt.split('.');
  if (delar.length !== 3) return null;
  let huvud, last;
  try {
    huvud = b64urlJson(delar[0]);
    last = b64urlJson(delar[1]);
  } catch {
    return null;
  }
  if (huvud.alg !== 'RS256') return null;
  let jwk = (await accessNycklar(env)).find((k) => k.kid === huvud.kid);
  if (!jwk) jwk = (await accessNycklar(env, true)).find((k) => k.kid === huvud.kid);
  if (!jwk) return null;
  const nyckel = await crypto.subtle.importKey(
    'jwk',
    { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', nyckel, b64urlBytes(delar[2]), new TextEncoder().encode(`${delar[0]}.${delar[1]}`));
  if (!ok) return null;
  const nu = Date.now() / 1000;
  if (typeof last.exp !== 'number' || last.exp < nu - 30) return null;
  if (typeof last.nbf === 'number' && last.nbf > nu + 30) return null;
  const auds = Array.isArray(last.aud) ? last.aud : [last.aud];
  if (!auds.includes(aud)) return null;
  if (last.iss !== `https://${env.ACCESS_TEAM}`) return null;
  return typeof last.email === 'string' ? last.email.toLowerCase() : null;
}

export const farSkriva = (email, env) =>
  Boolean(email) &&
  String(env.SKRIVARE || '')
    .toLowerCase()
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .includes(email);

export async function vem(req, env) {
  const email = await inloggad(req, env);
  if (!email) return svar(401, { fel: 'Inte inloggad via Cloudflare Access.' });
  return svar(200, { inloggad: email, kanSkriva: farSkriva(email, env), nyckel: Boolean(env.GITHUB_TOKEN) });
}
