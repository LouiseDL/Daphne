// Noterat – Workern: bufferten. Markeringar och kvittenser (Läst på ett sparringsvar eller en rapport, en avbockning i
// veckoplanen, ett besked om ett förslag) sparas först i databasen BUFFERT (Cloudflare D1) och läggs sedan i repot
// samlade – många inlägg i en commit – i stället för en commit och ett bygge av hela sajten per klick. Varje inlägg
// blir fortfarande en egen fil i dagbok/ÅÅÅÅ/, med samma namn och innehåll som förut, så att sajten, agenterna och
// scripts/kontroll.py läser dem som vanligt. Det jag skriver med ord – beslut, översyner, tankar – läggs i repot
// direkt, som förut, och tar då med sig det som väntar.
// Ingången och vägvalet står i worker/index.js.
//
// Bufferten töms (den schemalagda delen, varje minut):
//   – när inget nytt kommit på TYST_MIN minuter (läsningen är slut),
//   – när det äldsta väntat LANGST_MIN minuter (en lång läsning),
//   – när main har flyttat sig sedan bufferten började fyllas (något annat har byggt sajten – då ska nästa bygge ha allt),
//   – strax före en schemalagd körning (agenterna läser repot), och
//   – direkt efter att ett inlägg lagts i repot utan att gå genom bufferten.
// Ingenting tas ur bufferten förrän det står i repot; går en tömning fel försöker nästa minut igen. Saknas databasen
// (bindningen BUFFERT) eller går den inte att nå sparas inlägget direkt i repot, som före bufferten.

import { inloggad } from './access.js';
import { githubHuvud } from './github.js';
import { stockholm, svar } from './gemensamt.js';

/** Inläggstyperna som går genom bufferten: det som sparas med ett klick, utan egna ord. */
export const BUFFRADE = ['markering', 'sparring', 'rapport', 'avbock', 'forslag'];
export const TYST_MIN = 10;
export const LANGST_MIN = 45;
/** Så många minuter före en schemalagd körning som bufferten töms. */
export const FORE_KORNING_MIN = 6;
const MAX_PER_COMMIT = 400;

const SKAPA = [
  'CREATE TABLE IF NOT EXISTS vantande (sokvag TEXT PRIMARY KEY, id TEXT NOT NULL, typ TEXT NOT NULL, innehall TEXT NOT NULL, rad TEXT NOT NULL, skapad INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS lage (nyckel TEXT PRIMARY KEY, varde TEXT NOT NULL)',
];
let grundad = null;
/** Tabellerna skapas första gången bufferten används (en gång per Worker-instans). */
async function grund(env) {
  if (grundad !== env.BUFFERT) {
    await env.BUFFERT.batch(SKAPA.map((s) => env.BUFFERT.prepare(s)));
    grundad = env.BUFFERT;
  }
}

export const buffras = (env, typ) => Boolean(env.BUFFERT) && BUFFRADE.includes(typ);

const api = (env, vag) => `${env.GITHUB_API || 'https://api.github.com'}/repos/${env.GITHUB_REPO}/${vag}`;
async function gh(env, metod, vag, kropp) {
  const r = await fetch(api(env, vag), {
    method: metod,
    headers: { ...githubHuvud(env), ...(kropp ? { 'Content-Type': 'application/json' } : {}) },
    body: kropp ? JSON.stringify(kropp) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, j };
}
const gren = (env) => env.GITHUB_GREN || 'main';
async function huvud(env) {
  const r = await gh(env, 'GET', `git/ref/heads/${gren(env)}`);
  return r.status === 200 && r.j.object ? r.j.object.sha : null;
}
const lasLage = async (env, nyckel) => (await env.BUFFERT.prepare('SELECT varde FROM lage WHERE nyckel = ?').bind(nyckel).first())?.varde ?? null;
const sattLage = (env, nyckel, varde) =>
  env.BUFFERT.prepare('INSERT INTO lage (nyckel, varde) VALUES (?, ?) ON CONFLICT(nyckel) DO UPDATE SET varde = excluded.varde').bind(nyckel, String(varde)).run();

/** Lägger ett inlägg i bufferten. Finns namnet redan (två inlägg samma minut) tas nästa lediga nummer, som i repot.
 *  Svarar { id, sokvag } – eller null när bufferten inte gick att använda, och inlägget då ska läggas i repot direkt. */
export async function laggIBufferten(env, ctx, { id, sokvag, typ, innehall, rad }, nu = new Date()) {
  try {
    await grund(env);
    const tom = !(await env.BUFFERT.prepare('SELECT 1 AS x FROM vantande LIMIT 1').first());
    for (let n = 1; n <= 5; n++) {
      const nid = n === 1 ? id : `${id}-${n}`;
      const nsokvag = n === 1 ? sokvag : sokvag.replace(/\.md$/, `-${n}.md`);
      const r = await env.BUFFERT.prepare('INSERT OR IGNORE INTO vantande (sokvag, id, typ, innehall, rad, skapad) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(nsokvag, nid, typ, innehall, rad, nu.getTime())
        .run();
      if (r.meta && r.meta.changes === 1) {
        // Det första i en tom buffert: minns var main står, så att vakten ser när något annat flyttat den.
        if (tom && env.GITHUB_TOKEN) {
          const minns = huvud(env)
            .then((sha) => (sha ? sattLage(env, 'head', sha) : null))
            .catch(() => {});
          if (ctx && ctx.waitUntil) ctx.waitUntil(minns);
          else await minns;
        }
        return { id: nid, sokvag: nsokvag };
      }
    }
    return null;
  } catch (e) {
    console.log(`Bufferten: gick inte att spara (${e && e.message}) – inlägget läggs i repot direkt`);
    return null;
  }
}

/** Antalet som väntar, och när det första och det sista kom. */
export async function buffertLage(env) {
  await grund(env);
  const s = await env.BUFFERT.prepare('SELECT COUNT(*) AS antal, MIN(skapad) AS forst, MAX(skapad) AS sist FROM vantande').first();
  return { antal: Number(s?.antal ?? 0), forst: s?.forst ?? null, sist: s?.sist ?? null };
}

/** GET /api/buffert: det som väntar – för den som är inloggad. */
export async function buffertStatus(req, env) {
  if (!(await inloggad(req, env))) return svar(401, { fel: 'Inte inloggad via Cloudflare Access – ladda om sidan.' });
  if (!env.BUFFERT) return svar(200, { buffert: false, antal: 0 });
  const { antal, forst, sist } = await buffertLage(env);
  const typer = antal ? (await env.BUFFERT.prepare('SELECT typ, COUNT(*) AS antal FROM vantande GROUP BY typ ORDER BY typ').all()).results : [];
  return svar(200, { buffert: true, antal, forst: forst ? new Date(forst).toISOString() : null, sist: sist ? new Date(sist).toISOString() : null, typer, tyst_min: TYST_MIN, langst_min: LANGST_MIN });
}

/** Git:s id för en fil med det här innehållet – för att känna igen ett inlägg som redan står i repot. */
async function blobSha(text) {
  const kropp = new TextEncoder().encode(text);
  const huvudet = new TextEncoder().encode(`blob ${kropp.length}\0`);
  const allt = new Uint8Array(huvudet.length + kropp.length);
  allt.set(huvudet);
  allt.set(kropp, huvudet.length);
  return [...new Uint8Array(await crypto.subtle.digest('SHA-1', allt))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Filerna i en mapp i ett träd (namn → git-id), mappen angiven som dagbok/2026. Tom när mappen inte finns. */
async function mappen(env, rot, mapp) {
  let sha = rot;
  for (const del of mapp.split('/')) {
    const r = await gh(env, 'GET', `git/trees/${sha}`);
    if (r.status !== 200) throw new Error(`GitHub svarade ${r.status} på trädet ${sha.slice(0, 7)}`);
    const nasta = (r.j.tree || []).find((x) => x.path === del && x.type === 'tree');
    if (!nasta) return new Map();
    sha = nasta.sha;
  }
  const r = await gh(env, 'GET', `git/trees/${sha}`);
  if (r.status !== 200) throw new Error(`GitHub svarade ${r.status} på mappen ${mapp}`);
  if (r.j.truncated) throw new Error(`mappen ${mapp} är för stor att läsa`);
  return new Map((r.j.tree || []).filter((x) => x.type === 'blob').map((x) => [x.path, x.sha]));
}

const flera = (n, en, fl) => `${n} ${n === 1 ? en : fl}`;

/** Tömmer bufferten: allt som väntar läggs i repot i en commit, som nya filer – aldrig över en fil som finns. Ett
 *  inlägg som redan står i repot med samma innehåll (en tidigare tömning som inte hann städa) tas bara ur bufferten;
 *  ett annat inlägg med samma namn får nästa lediga nummer. Svarar { tomd, antal, commit } – för loggen och testerna. */
export async function tomBufferten(env, nu = new Date(), skal = '') {
  if (!env.BUFFERT || !env.GITHUB_TOKEN) return { tomd: false, antal: 0 };
  await grund(env);
  const rader = (await env.BUFFERT.prepare('SELECT sokvag, id, typ, innehall, rad FROM vantande ORDER BY skapad, sokvag LIMIT ?').bind(MAX_PER_COMMIT).all()).results || [];
  if (!rader.length) return { tomd: false, antal: 0 };

  const head = await huvud(env);
  if (!head) return { tomd: false, antal: rader.length, fel: 'grenen gick inte att läsa' };
  const c = await gh(env, 'GET', `git/commits/${head}`);
  if (c.status !== 200 || !c.j.tree) return { tomd: false, antal: rader.length, fel: `GitHub svarade ${c.status} på commiten` };
  const rot = c.j.tree.sha;

  // Det som redan finns i mapparna inläggen ska till.
  const mappar = new Map();
  for (const m of new Set(rader.map((r) => r.sokvag.slice(0, r.sokvag.lastIndexOf('/'))))) mappar.set(m, await mappen(env, rot, m));
  const nya = [];
  const klara = [];
  for (const r of rader) {
    const mapp = r.sokvag.slice(0, r.sokvag.lastIndexOf('/'));
    const finns = mappar.get(mapp);
    const namn = r.sokvag.slice(mapp.length + 1);
    const sha = await blobSha(r.innehall);
    let ledigt = null;
    let redan = false;
    for (let n = 1; n <= 9 && !ledigt && !redan; n++) {
      const kandidat = n === 1 ? namn : namn.replace(/(-\d+)?\.md$/, `-${n}.md`);
      if (!finns.has(kandidat)) ledigt = kandidat;
      else if (finns.get(kandidat) === sha) redan = true;
    }
    if (redan) klara.push(r.sokvag);
    else if (ledigt) {
      finns.set(ledigt, sha);
      nya.push({ rad: r, sokvag: `${mapp}/${ledigt}` });
    }
  }

  let commit = null;
  if (nya.length) {
    const t = await gh(env, 'POST', 'git/trees', {
      base_tree: rot,
      tree: nya.map((x) => ({ path: x.sokvag, mode: '100644', type: 'blob', content: x.rad.innehall })),
    });
    if (t.status !== 201) return { tomd: false, antal: rader.length, fel: `GitHub svarade ${t.status} på trädet${t.j.message ? `: ${t.j.message}` : ''}` };
    const tid = stockholm(nu);
    const per = new Map();
    for (const x of nya) per.set(x.rad.typ, (per.get(x.rad.typ) ?? 0) + 1);
    const delar = [...per].map(([typ, n]) => `${typ} ${n}`).join(', ');
    const rubrik = nya.length === 1 ? nya[0].rad.rad : `Dagbok ${tid.dag} ${tid.klockslag}: ${flera(nya.length, 'inlägg', 'inlägg')} (${delar})`;
    const kropp = nya.length === 1 ? '' : `\n\n${nya.map((x) => x.rad.rad).join('\n')}`;
    const k = await gh(env, 'POST', 'git/commits', { message: rubrik + kropp, tree: t.j.sha, parents: [head] });
    if (k.status !== 201) return { tomd: false, antal: rader.length, fel: `GitHub svarade ${k.status} på commiten${k.j.message ? `: ${k.j.message}` : ''}` };
    // Aldrig med tvång: har main flyttat sig under tiden nekar GitHub, och nästa minut försöker igen från det nya läget.
    const u = await gh(env, 'PATCH', `git/refs/heads/${gren(env)}`, { sha: k.j.sha, force: false });
    if (u.status !== 200) return { tomd: false, antal: rader.length, fel: `grenen flyttade sig under tömningen (GitHub svarade ${u.status})` };
    commit = k.j.sha;
    for (const x of nya) klara.push(x.rad.sokvag);
  }
  // Först nu, när inläggen står i repot, tas de ur bufferten.
  for (let i = 0; i < klara.length; i += 50) {
    const del = klara.slice(i, i + 50);
    await env.BUFFERT.prepare(`DELETE FROM vantande WHERE sokvag IN (${del.map(() => '?').join(', ')})`)
      .bind(...del)
      .run();
  }
  await sattLage(env, 'head', commit ?? head);
  console.log(`Bufferten: ${flera(nya.length, 'inlägg', 'inlägg')} lagda i repot${skal ? ` (${skal})` : ''}${commit ? `, commit ${commit.slice(0, 7)}` : ''}`);
  return { tomd: true, antal: nya.length, redan: klara.length - nya.length, commit, skal };
}

/** Går en schemalagd körning inom FORE_KORNING_MIN minuter? Körningarnas tider står i sajtens /korningar.json (cron,
 *  svensk tid): minuten och timmen räcker – en körning som inte går just i dag ger på sin höjd en tömning i onödan. */
export async function korningSnart(env, nu = new Date()) {
  if (!env.ASSETS) return false;
  try {
    const f = await env.ASSETS.fetch(new Request('https://noterat.invalid/korningar.json'));
    if (!f.ok) return false;
    const { korningar } = await f.json();
    const t = stockholm(nu);
    const minut = Number(t.hhmm.slice(0, 2)) * 60 + Number(t.hhmm.slice(2));
    for (const k of Array.isArray(korningar) ? korningar : []) {
      if (!k || !k.aktiv || k.borttagen || typeof k.cron !== 'string') continue;
      const [m, h] = k.cron.trim().split(/\s+/);
      if (!/^\d+$/.test(m)) continue;
      const timmar = h === '*' ? [...Array(24).keys()] : h.split(',').filter((x) => /^\d+$/.test(x)).map(Number);
      for (const tim of timmar) {
        const kvar = (tim * 60 + Number(m) - minut + 1440) % 1440;
        if (kvar > 0 && kvar <= FORE_KORNING_MIN) return true;
      }
    }
  } catch {
    /* utan tiderna gäller de andra reglerna */
  }
  return false;
}

/** En minut i buffertvakten (den schemalagda delen): tömmer bufferten när det är dags – se reglerna överst. */
export async function buffertvakt(env, nu = new Date()) {
  if (!env.BUFFERT || !env.GITHUB_TOKEN) return { tomd: false, antal: 0 };
  const { antal, forst, sist } = await buffertLage(env);
  if (!antal) return { tomd: false, antal: 0 };
  const t = nu.getTime();
  let skal = null;
  if (t - sist >= TYST_MIN * 60_000) skal = 'inget nytt';
  else if (t - forst >= LANGST_MIN * 60_000) skal = 'väntat länge';
  else if (await korningSnart(env, nu)) skal = 'före en körning';
  else {
    const [minns, head] = await Promise.all([lasLage(env, 'head'), huvud(env)]);
    if (head && minns && head !== minns) skal = 'main har flyttat sig';
    else if (head && !minns) await sattLage(env, 'head', head);
  }
  if (!skal) return { tomd: false, antal };
  return tomBufferten(env, nu, skal);
}
