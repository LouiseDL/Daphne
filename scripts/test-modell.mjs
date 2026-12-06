// Test av uppladdningen av Excelmodellen (worker/modell.js) utan nätet: en låtsad fetch spelar GitHub. Kör från repots rot:
//   node scripts/test-modell.mjs
// Prövar uppgifterna i adressen, var filen och posten hamnar, att Excelfilen går till grenen filer och posten till main,
// att en fil som finns aldrig skrivs över, och att en trasig eller avbruten fil aldrig sparas.
import assert from 'node:assert/strict';
import YAML from 'yaml';
import { lagraModell, modellPost, modellSokvagar, modellUppgifter } from '../worker/modell.js';

const q = (o) => new URLSearchParams(o);
let antal = 0;
const ok = (namn) => {
  antal++;
  console.log(`  ok  ${namn}`);
};

// ---------- Uppgifterna i adressen ----------
assert.deepEqual(modellUppgifter(q({ bolag: 'veeva', namn: 'Veeva  Systems', fil: 'C:\\Modeller\\Veeva 2026-11-22.xlsm' })), {
  bolag: 'veeva',
  namn: 'Veeva Systems',
  filnamn: 'Veeva 2026-11-22.xlsm',
  andelse: 'xlsm',
});
assert.equal(modellUppgifter(q({ bolag: 'veeva', fil: 'modell.XLSX' })).andelse, 'xlsx');
assert.equal(modellUppgifter(q({ bolag: 'veeva', fil: 'modell.xlsx' })).namn, 'veeva');
ok('uppgifterna: bolaget, namnet och filnamnet utan sökväg');
for (const fel of [{ bolag: 'Veeva Systems', fil: 'm.xlsm' }, { bolag: '../x', fil: 'm.xlsm' }, { fil: 'm.xlsm' }]) assert.match(modellUppgifter(q(fel)).fel, /Bolaget saknas/);
for (const fil of ['m.pdf', 'm.xls', 'm', '', 'm.xlsm.exe']) assert.match(modellUppgifter(q({ bolag: 'veeva', fil })).fel, /Excelfil/);
ok('uppgifterna: ett okänt bolag och andra filtyper än .xlsm och .xlsx avvisas');

// ---------- Var modellen sparas, och posten ----------
const tid = { dag: '2026-11-22', hhmm: '1542', klockslag: '15.42', iso: '2026-11-22T15:42:10+01:00' };
const u = modellUppgifter(q({ bolag: 'veeva', namn: 'Veeva Systems', fil: 'Veeva 2026-11-22.xlsm' }));
assert.deepEqual(modellSokvagar(u, tid), { id: '2026-11-22-1542', fil: 'modeller/veeva/2026-11-22-1542.xlsm', post: 'dcf/modeller/veeva/2026-11-22-1542.yaml' });
const post = modellPost({ bolag: 'veeva', namn: 'Veeva Systems', uppladdad: tid.iso, fil: 'modeller/veeva/2026-11-22-1542.xlsm', gren: 'filer', filnamn: 'Veeva: 2026 #1.xlsm', storlek: 12 });
assert.deepEqual(YAML.parse(post), { bolag: 'veeva', namn: 'Veeva Systems', uppladdad: tid.iso, fil: 'modeller/veeva/2026-11-22-1542.xlsm', gren: 'filer', filnamn: 'Veeva: 2026 #1.xlsm', storlek: 12 });
assert.match(post, /uppladdad: '2026-11-22T15:42:10\+01:00'/);
ok('sökvägarna och posten: giltig YAML, tiden som text');

// ---------- GitHub, låtsat ----------
const filer = new Map(); // "gren:sökväg" -> innehållet (base64)
const anrop = [];
let nekaPost = false;
const riktigFetch = globalThis.fetch;
globalThis.fetch = async (adress, init) => {
  const sokvag = decodeURIComponent(String(adress).split('/contents/')[1]);
  let kropp = init.body;
  if (kropp && typeof kropp !== 'string') kropp = await new Response(kropp).text();
  const j = JSON.parse(kropp);
  anrop.push({ sokvag, gren: j.branch, meddelande: j.message, auth: init.headers.Authorization });
  const nyckel = `${j.branch}:${sokvag}`;
  if (nekaPost && sokvag.startsWith('dcf/modeller/')) return new Response(JSON.stringify({ message: 'nej' }), { status: 500 });
  if (filer.has(nyckel)) return new Response(JSON.stringify({ message: 'finns' }), { status: 422 });
  filer.set(nyckel, j.content);
  return new Response(JSON.stringify({ commit: { sha: 'abc' } }), { status: 201 });
};
const env = { GITHUB_TOKEN: 'test-nyckel' };
const kod = new TextEncoder();
/** En källa som laggStromIRepot vill ha den: de första bitarna lästa, resten i en läsare. */
const kalla = (base64, { langd = base64.length, delar = 3 } = {}) => {
  const b = kod.encode(base64);
  const n = Math.ceil(b.length / delar);
  const bitar = [];
  for (let i = 0; i < b.length; i += n) bitar.push(b.subarray(i, i + n));
  const forsta = bitar.splice(0, 1);
  const reader = new ReadableStream({
    start(c) {
      for (const x of bitar) c.enqueue(x);
      c.close();
    },
  }).getReader();
  return { reader, forsta, langd };
};
const innehall = Buffer.from('PK\u0003\u0004 en låtsad Excelfil som är lite längre än en rad'.repeat(40), 'utf-8');
const b64 = innehall.toString('base64');

let r = await lagraModell(env, u, kalla(b64), tid);
assert.equal(r.status, 201);
assert.deepEqual(r.data, {
  id: '2026-11-22-1542',
  bolag: 'veeva',
  namn: 'Veeva Systems',
  fil: 'modeller/veeva/2026-11-22-1542.xlsm',
  gren: 'filer',
  filnamn: 'Veeva 2026-11-22.xlsm',
  storlek: innehall.length,
  klockslag: '15.42',
  uppladdad: tid.iso,
  post: 'dcf/modeller/veeva/2026-11-22-1542.yaml',
});
assert.equal(anrop.length, 2);
assert.deepEqual(
  anrop.map((a) => [a.gren, a.sokvag]),
  [
    ['filer', 'modeller/veeva/2026-11-22-1542.xlsm'],
    ['main', 'dcf/modeller/veeva/2026-11-22-1542.yaml'],
  ],
);
assert.ok(anrop.every((a) => a.auth === 'Bearer test-nyckel'));
assert.equal(filer.get('filer:modeller/veeva/2026-11-22-1542.xlsm'), b64);
assert.deepEqual(YAML.parse(Buffer.from(filer.get('main:dcf/modeller/veeva/2026-11-22-1542.yaml'), 'base64').toString('utf-8')), {
  bolag: 'veeva',
  namn: 'Veeva Systems',
  uppladdad: tid.iso,
  fil: 'modeller/veeva/2026-11-22-1542.xlsm',
  gren: 'filer',
  filnamn: 'Veeva 2026-11-22.xlsm',
  storlek: innehall.length,
});
ok('Excelfilen sparas oförändrad i grenen filer och posten i main');

// Samma minut en gång till: filen finns redan och skrivs inte över, och ingen ny post skapas.
anrop.length = 0;
r = await lagraModell(env, u, kalla(b64), tid);
assert.equal(r.status, 409);
assert.match(r.data.fel, /samma minut/);
assert.equal(anrop.length, 1);
assert.equal(filer.size, 2);
ok('en modell som redan finns skrivs aldrig över');

// Posten kan inte skapas: filen är sparad, svaret säger att den inte syns på sajten än.
nekaPost = true;
r = await lagraModell(env, u, kalla(b64), { ...tid, hhmm: '1543', klockslag: '15.43' });
assert.equal(r.status, 201);
assert.match(r.data.varning, /syns inte på sajten/);
assert.equal(r.data.post, undefined);
assert.ok(filer.has('filer:modeller/veeva/2026-11-22-1543.xlsm') && !filer.has('main:dcf/modeller/veeva/2026-11-22-1543.yaml'));
nekaPost = false;
ok('går posten inte att skapa sägs det i svaret, och filen står kvar');

// En fil med tecken som inte hör hemma i base64 sparas aldrig, och inte heller en som bryts på vägen.
const fore = filer.size;
r = await lagraModell(env, u, kalla(`${b64.slice(0, 200)}"${b64.slice(201)}`), { ...tid, hhmm: '1544' });
assert.equal(r.status, 400);
r = await lagraModell(env, u, kalla(b64, { langd: b64.length + 400 }), { ...tid, hhmm: '1545' });
assert.equal(r.status, 400);
assert.equal(filer.size, fore);
ok('en trasig eller avbruten fil sparas inte');

// Ett annat bolag och en .xlsx-fil hamnar i sin egen mapp, i grenen som GITHUB_FILER anger.
const u2 = modellUppgifter(q({ bolag: 'lseg', namn: 'London Stock Exchange Group', fil: 'LSEG.xlsx' }));
r = await lagraModell({ ...env, GITHUB_FILER: 'filer-test' }, u2, kalla(b64, { delar: 1 }), tid);
assert.equal(r.status, 201);
assert.equal(r.data.fil, 'modeller/lseg/2026-11-22-1542.xlsx');
assert.ok(filer.has('filer-test:modeller/lseg/2026-11-22-1542.xlsx') && filer.has('main:dcf/modeller/lseg/2026-11-22-1542.yaml'));
ok('ett annat bolag och .xlsx: egen mapp, och grenen går att ställa in');

globalThis.fetch = riktigFetch;
console.log(`Alla ${antal} kontroller av modelluppladdningen gick igenom.`);
