// Semantisk sökning – sökning på betydelse i stället för ord ("vad har jag tänkt om prissättningsmakt?").
//
// Indexet byggs ur sajtens egna filer: vid varje bygge skriver sajten korpusen i bitar (src/lib/korpus.ts) till
// /sokindex/manifest.json och delfilerna /sokindex/00.json … ff.json. Workern (schemalagt varje minut, se
// wrangler.jsonc) jämför manifestets version med den senast indexerade (KV-nyckeln version_klar). Är något nytt
// embeddas högst SOK_BATCH nya bitar per körning med Workers AI (MODELL) och läggs i Vectorize-indexet daphne-sok;
// bitar som försvunnit (en ändrad text får ett nytt id) tas bort. Listan över indexerade id står i KV (indexerade).
//
// Sökningen: GET /api/sok?q=…[&bolag=<id>][&kalla=egen,mote][&fran=ÅÅÅÅ-MM-DD] – frågan embeddas, de närmaste bitarna
// hämtas och högst två per sida visas. GET /api/sok/status – hur långt indexeringen kommit. POST /api/sok/svar
// { q, bolag?, kalla? } – samma sökning, och Claude svarar ur utdragen med prompten i prompter/sok-svar.md, strömmat
// rad för rad (NDJSON) medan Claude skriver (bara Louise;
// nyckeln ANTHROPIC_API_KEY som knappen Granska med Claude). Inget sparas i repot.

export const MODELL = '@cf/qwen/qwen3-embedding-0.6b';
const INSTRUKTION = 'Givet en fråga från en aktieförvaltare, hitta anteckningar, beslut, möten och analyser som svarar på den';
// Bara värdnamnet behövs för att bygga adressen till sajtens egna filer (ASSETS); den riktiga adressen spelar ingen roll.
const BAS = 'https://noterat.example';
const AI_BATCH = 8;
const KALLOR = new Set(['egen', 'mote', 'claude', 'agent']);
const BOLAG_ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
const ISO_DAG = /^\d{4}-\d{2}-\d{2}$/;
export const KALLA_NAMN = { egen: 'Mina ord', mote: 'Möte', claude: 'Claude', agent: 'Agent' };

export async function hamtaJson(env, sokvag) {
  const r = await env.ASSETS.fetch(new Request(new URL(sokvag, BAS)));
  if (!r.ok) return null;
  return r.json().catch(() => null);
}

const harBindningar = (env) => Boolean(env.SOK_INDEX && env.AI && env.SOK_KV);

/** En omgång indexering. Returnerar vad som gjordes; kastar bara vid fel i Workers AI eller Vectorize. */
export async function indexera(env, { max } = {}) {
  if (!harBindningar(env)) return { fel: 'Bindningarna SOK_INDEX, AI och SOK_KV saknas i wrangler.jsonc.' };
  const man = await hamtaJson(env, '/sokindex/manifest.json');
  if (!man || !Array.isArray(man.ids)) return { fel: 'Sajten saknar /sokindex/manifest.json – den behöver byggas om.' };
  if ((await env.SOK_KV.get('version_klar')) === man.version) return { klar: true, antal: man.antal };
  const lista = (await env.SOK_KV.get('indexerade')) || '';
  const indexerade = new Set(lista ? lista.split('\n') : []);
  const iManifestet = new Set(man.ids);

  // Bitar som inte längre finns (en ändrad eller borttagen text) tas bort ur indexet.
  const bort = [...indexerade].filter((id) => !iManifestet.has(id));
  for (let i = 0; i < bort.length; i += 100) await env.SOK_INDEX.deleteByIds(bort.slice(i, i + 100));
  for (const id of bort) indexerade.delete(id);

  // De nya, högst max per omgång, hämtade ur sina delfiler.
  const batch = Math.max(1, Math.min(200, Number(max ?? env.SOK_BATCH ?? 16) || 16));
  const nya = man.ids.filter((id) => !indexerade.has(id)).slice(0, batch);
  const perDel = new Map();
  for (const id of nya) {
    const del = id.slice(0, 2);
    if (!perDel.has(del)) perDel.set(del, new Set());
    perDel.get(del).add(id);
  }
  const bitar = [];
  for (const [del, ids] of perDel) {
    const j = await hamtaJson(env, `/sokindex/${del}.json`);
    for (const b of (j && j.bitar) || []) if (ids.has(b.id)) bitar.push(b);
  }
  let lagda = 0;
  for (let i = 0; i < bitar.length; i += AI_BATCH) {
    const grupp = bitar.slice(i, i + AI_BATCH);
    const r = await env.AI.run(MODELL, { documents: grupp.map((b) => b.in) });
    const data = (r && r.data) || [];
    if (data.length !== grupp.length) throw new Error(`Workers AI gav ${data.length} vektorer för ${grupp.length} bitar.`);
    await env.SOK_INDEX.upsert(grupp.map((b, k) => ({ id: b.id, values: data[k], metadata: b.m })));
    lagda += grupp.length;
  }
  // Också id som saknades i delfilen räknas som klara – annars skulle samma omgång göras om varje minut.
  for (const id of nya) indexerade.add(id);
  if (bort.length || nya.length) await env.SOK_KV.put('indexerade', [...indexerade].join('\n'));
  const kvar = man.ids.filter((id) => !indexerade.has(id)).length;
  if (kvar === 0) await env.SOK_KV.put('version_klar', man.version);
  return { lagda, borttagna: bort.length, saknades: nya.length - bitar.length, kvar, antal: man.antal };
}

/** Den schemalagda omgången: indexerar och sparar utfallet (eller felet) i KV-nyckeln senaste, som /api/sok/status
 *  visar – så att ett fel syns på sidan Sök utan att leta i loggarna. Bara ett utfall som gjort något sparas. */
export async function schemalagd(env) {
  let r;
  try {
    r = await indexera(env);
  } catch (e) {
    r = { fel: e && e.message ? e.message : String(e) };
  }
  if (r && (r.lagda || r.borttagna || r.fel)) {
    console.log('Sökindexet', JSON.stringify(r));
    if (env.SOK_KV) await env.SOK_KV.put('senaste', JSON.stringify({ ...r, tid: new Date().toISOString() })).catch(() => {});
  }
  return r;
}

/** Hur långt indexeringen kommit. */
export async function status(env) {
  if (!harBindningar(env)) return { fel: 'Sökningen är inte uppsatt (bindningarna saknas).' };
  const man = await hamtaJson(env, '/sokindex/manifest.json');
  const lista = (await env.SOK_KV.get('indexerade')) || '';
  const indexerade = new Set(lista ? lista.split('\n') : []);
  const klara = man ? man.ids.filter((id) => indexerade.has(id)).length : 0;
  const senaste = JSON.parse((await env.SOK_KV.get('senaste')) || 'null');
  return { antal: man ? man.antal : 0, indexerade: klara, klar: Boolean(man) && klara === man.antal, byggd: man ? man.byggd : null, senaste };
}

/** Sökningens parametrar ur adressen eller kroppen: { q, bolag, kalla, fran } eller { fel }. */
export function parametrar(v) {
  const q = typeof v.q === 'string' ? v.q.replace(/\s+/g, ' ').trim().slice(0, 500) : '';
  if (q.length < 2) return { fel: 'Skriv en fråga eller några ord.' };
  const bolag = typeof v.bolag === 'string' && BOLAG_ID.test(v.bolag) ? v.bolag : null;
  const kalla = (Array.isArray(v.kalla) ? v.kalla : String(v.kalla || '').split(','))
    .map((k) => String(k).trim())
    .filter((k) => KALLOR.has(k));
  const fran = typeof v.fran === 'string' && ISO_DAG.test(v.fran) ? v.fran : null;
  return { q, bolag, kalla: [...new Set(kalla)], fran };
}

/** De närmaste bitarna, högst perSida per sida, i ordning. */
export async function sok(env, { q, bolag, kalla, fran }, { topK = 40, antal = 20, perSida = 2, tillat = null } = {}) {
  const e = await env.AI.run(MODELL, { queries: [q], instruction: INSTRUKTION });
  const vektor = e && e.data && e.data[0];
  if (!vektor) throw new Error('Workers AI gav ingen vektor för frågan.');
  const filter = {};
  if (bolag) filter.bolag = { $eq: bolag };
  if (kalla && kalla.length === 1) filter.kalla = { $eq: kalla[0] };
  else if (kalla && kalla.length > 1) filter.kalla = { $in: kalla };
  if (fran) filter.datum = { $gte: fran };
  const r = await env.SOK_INDEX.query(vektor, { topK: Math.min(50, topK), returnMetadata: 'all', ...(Object.keys(filter).length ? { filter } : {}) });
  const perUrl = new Map();
  const ut = [];
  for (const m of r.matches || []) {
    const md = { ...(m.metadata || {}) };
    if (tillat) {
      if (!tillat[m.id]) continue;
      md.url = tillat[m.id];
    }
    const sida = String(md.url || '').split('#')[0];
    const n = perUrl.get(sida) || 0;
    if (n >= perSida) continue;
    perUrl.set(sida, n + 1);
    ut.push({
      id: m.id,
      poang: Math.round(m.score * 1000) / 1000,
      url: md.url || '',
      titel: md.titel || '',
      rubrik: md.rubrik || '',
      datum: md.datum || '',
      bolag: md.bolag_alla ? String(md.bolag_alla).split(',').filter(Boolean) : md.bolag ? [md.bolag] : [],
      typ: md.typ || '',
      kalla: md.kalla || '',
      text: md.text || '',
    });
    if (ut.length >= antal) break;
  }
  return ut;
}

/** Utdragen som Claude får: numrerade, med källa, typ, dag och bolag. */
export function utdragText(traffar) {
  return traffar
    .map((t, i) => {
      const huvud = [KALLA_NAMN[t.kalla] || t.kalla, t.typ, t.datum, t.bolag.join(', ')].filter(Boolean).join(' · ');
      return `[${i + 1}] (${huvud}) ${t.rubrik || t.titel}\n${t.text}`;
    })
    .join('\n\n');
}

/** {namn} i promptens text byts mot värdet. */
const fyll = (mall, varden) => mall.replace(/\{(\w+)\}/g, (m, k) => (k in varden ? varden[k] : m));

/**
 * Svar från Claude ur utdragen, strömmat: skicka(obj) skickar en rad till sidan – först { kallor, modell }, sedan
 * { text } för varje bit av svaret medan Claude skriver, sist { klart, kostnad } (eller { fel }).
 * verktyg: claudeStrom och kostnadUsd ur worker/claude.js.
 */
export async function svaraMedClaude(env, p, idag, verktyg, skicka, { tillat = null } = {}) {
  const k = await hamtaJson(env, '/sokindex/svar.json');
  if (!k || typeof k.prompt !== 'string') return skicka({ fel: 'Sökningens prompt (/sokindex/svar.json) gick inte att läsa – sajten behöver byggas om.' });
  const traffar = await sok(env, p, { topK: 50, antal: Math.min(40, k.bitar || 24), perSida: 3, tillat });
  const kallor = traffar.map((t, i) => ({ n: i + 1, url: t.url, titel: t.titel, rubrik: t.rubrik, datum: t.datum, kalla: t.kalla, typ: t.typ }));
  await skicka({ kallor, modell: k.modell });
  if (!traffar.length) {
    await skicka({ text: 'Inget i arkivet ligger nära frågan ännu.' });
    return skicka({ klart: true, kostnad: null });
  }
  const text = fyll(k.prompt, {
    fraga: p.q,
    bolag: p.bolag ? `Sökningen gäller bolaget med id ${p.bolag}.` : '',
    idag,
    utdrag: utdragText(traffar),
  });
  const { stopp, anvandning } = await verktyg.claudeStrom(env, { model: k.modell, max_tokens: k.max_tokens || 3000, messages: [{ role: 'user', content: text }] }, (bit) => {
    skicka({ text: bit });
  });
  return skicka({ klart: true, avbrutet: stopp === 'max_tokens', kostnad: verktyg.kostnadUsd(k.modell, anvandning) });
}
