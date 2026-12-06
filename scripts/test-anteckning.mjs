// Test av anteckningarna i Workern (typ anteckning, worker/inlagg.js) utan nätet: byggInlagg, filnamnet och filen för en
// anteckning – ny, ändrad, borttagen – och det som ska stoppas. Kör från repots rot:  node scripts/test-anteckning.mjs
// Anteckningarna sparas direkt i repot (mina ord), aldrig genom bufferten. Workern byggs med npx wrangler deploy --dry-run.
import assert from 'node:assert/strict';
import YAML from 'yaml';
import { byggInlagg, filnamn, fil } from '../worker/inlagg.js';
import { BUFFRADE } from '../worker/buffert.js';
import { ANTECKNING_LANG, TYPER } from '../worker/gemensamt.js';

const tid = { dag: '2026-11-16', hhmm: '2310', klockslag: '23.10', iso: '2026-11-16T23:10:00+01:00' };
let antal = 0;
function test(namn, f) {
  f();
  antal++;
  console.log(`ok – ${namn}`);
}
const huvud = (d, kropp) => YAML.parse(fil(d, kropp).split('---\n')[1]);

test('typen finns och går aldrig genom bufferten', () => {
  assert.ok(TYPER.includes('anteckning'));
  assert.ok(!BUFFRADE.includes('anteckning'));
});

test('en ny anteckning: id, sort, bolag, titel ur första raden och texten ordagrant', () => {
  const text = '## Möte med CFO\n\nMarginalen i Europa **pressas** av priskriget.\n\n![Bild](/bilder/dagbok/2026/2026-11-16-abc123.png)';
  const b = byggInlagg({ typ: 'anteckning', datum: '2026-11-14', anteckning: 'an-k3j9x2m1q7', sort: 'mote', bolag: ['verisure'], text }, tid);
  assert.equal(b.fel, undefined, b.fel);
  assert.equal(b.data.typ, 'anteckning');
  assert.equal(b.data.datum, '2026-11-14');
  assert.equal(b.data.anteckning, 'an-k3j9x2m1q7');
  assert.equal(b.data.sort, 'mote');
  assert.deepEqual(b.data.bolag, ['verisure']);
  assert.equal(b.data.titel, 'Möte med CFO');
  assert.equal(b.data.prova, undefined);
  assert.equal(b.kropp, text);
  const { id, sokvag } = filnamn(b.data, tid);
  assert.equal(id, '2026-11-16-2310-anteckning-verisure');
  assert.equal(sokvag, 'dagbok/2026/2026-11-16-2310-anteckning-verisure.md');
  const d = huvud(b.data, b.kropp);
  assert.equal(d.anteckning, 'an-k3j9x2m1q7');
  assert.equal(d.sort, 'mote');
  assert.ok(fil(b.data, b.kropp).endsWith(`---\n${text}\n`));
});

test('egen titel, Pröva med Sparringpartnern och namnen på okända bolag', () => {
  const b = byggInlagg(
    { typ: 'anteckning', datum: '2026-11-16', anteckning: 'an-a8b7c6d5e4', sort: 'tanke', bolag: ['atlas-copco', 'verisure'], bolagsnamn: { 'atlas-copco': 'Atlas Copco', annat: 'Inte med' }, titel: '  Cykeln\nvänder ', prova: true, text: 'Orderingången vänder före marginalen.' },
    tid,
  );
  assert.equal(b.fel, undefined, b.fel);
  assert.equal(b.data.titel, 'Cykeln vänder');
  assert.equal(b.data.prova, true);
  // Bara namnen på anteckningens egna bolag följer med.
  assert.deepEqual(b.data.bolagsnamn, { 'atlas-copco': 'Atlas Copco' });
  assert.deepEqual(huvud(b.data, b.kropp).bolagsnamn, { 'atlas-copco': 'Atlas Copco' });
  // prova som text ('true') från ett formulär tas också emot.
  const c = byggInlagg({ typ: 'anteckning', datum: '2026-11-16', anteckning: 'an-a8b7c6d5e4', sort: 'spontan', prova: 'true', text: 'x' }, tid);
  assert.equal(c.data.prova, true);
  // Utan bolag går bra – en anteckning om marknaden.
  assert.equal(c.data.bolag, undefined);
  assert.equal(filnamn(c.data, tid).id, '2026-11-16-2310-anteckning');
});

test('titeln ur en lista eller efter en bild, och sortens namn när texten bara är en bild', () => {
  const l = byggInlagg({ typ: 'anteckning', datum: '2026-11-16', anteckning: 'an-q1w2e3r4t5', sort: 'kvartal', text: '![Bild](/bilder/dagbok/2026/x.png)\n- Organiskt +7 %\n- EBITA 18 %' }, tid);
  assert.equal(l.data.titel, 'Organiskt +7 %');
  const bild = byggInlagg({ typ: 'anteckning', datum: '2026-11-16', anteckning: 'an-q1w2e3r4t5', sort: 'kvartal', text: '![Bild](/bilder/dagbok/2026/x.png)' }, tid);
  assert.equal(bild.data.titel, 'Kvartalsuppföljning');
  const lang = byggInlagg({ typ: 'anteckning', datum: '2026-11-16', anteckning: 'an-q1w2e3r4t5', sort: 'analys', text: 'a'.repeat(300) }, tid);
  assert.equal(lang.data.titel.length, 120);
  assert.ok(lang.data.titel.endsWith('…'));
});

test('ta bort: bara id:t, titeln och sajtens text', () => {
  const b = byggInlagg({ typ: 'anteckning', datum: '2026-11-16', anteckning: 'an-k3j9x2m1q7', borttagen: true, titel: 'Möte med CFO', bolag: ['verisure'] }, tid);
  assert.equal(b.fel, undefined, b.fel);
  assert.equal(b.data.borttagen, true);
  assert.equal(b.data.sort, undefined);
  assert.equal(b.kropp, 'Tog bort anteckningen: Möte med CFO.');
  // En rubrik som slutar med punkt får inte två.
  const p = byggInlagg({ typ: 'anteckning', datum: '2026-11-16', anteckning: 'an-k3j9x2m1q7', borttagen: true, titel: 'Räntorna styr.' }, tid);
  assert.equal(p.kropp, 'Tog bort anteckningen: Räntorna styr.');
});

test('det som stoppas: id, sort, tom text, för lång text, bolag som inte är id:n, inbäddade bilder och skript', () => {
  const bas = { typ: 'anteckning', datum: '2026-11-16', anteckning: 'an-k3j9x2m1q7', sort: 'tanke', text: 'Text.' };
  assert.match(byggInlagg({ ...bas, anteckning: 'sp-k3j9x2m1q7' }, tid).fel, /id/);
  assert.match(byggInlagg({ ...bas, anteckning: undefined }, tid).fel, /id/);
  assert.match(byggInlagg({ ...bas, sort: 'dagbok' }, tid).fel, /Välj vad det är/);
  assert.match(byggInlagg({ ...bas, text: '   ' }, tid).fel, /Skriv anteckningen/);
  assert.match(byggInlagg({ ...bas, text: 'x'.repeat(ANTECKNING_LANG + 1) }, tid).fel, /för lång/);
  assert.equal(byggInlagg({ ...bas, text: 'x'.repeat(ANTECKNING_LANG) }, tid).fel, undefined);
  assert.match(byggInlagg({ ...bas, bolag: ['Atlas Copco'] }, tid).fel, /id/);
  assert.match(byggInlagg({ ...bas, text: 'Se ![x](data:image/png;base64,AAAA)' }, tid).fel, /inbäddad bild/);
  assert.match(byggInlagg({ ...bas, text: '<script>alert(1)</script>' }, tid).fel, /HTML/);
  assert.match(byggInlagg({ ...bas, datum: '16 nov' }, tid).fel, /Datum/);
});

console.log(`\n${antal} test av anteckningarna gick igenom.`);
