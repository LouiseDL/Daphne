// Kalendern som en .ics-fil att lägga in i Google Kalender eller Apple Kalender: Tes-bankens
// bevakningskalender, punkternas prövningsdatum, teser att ompröva, facit som förfaller och
// rapportdagarna och ex-dagarna för mina privata innehav (PA och PA-Mini). Filen ligger bakom Cloudflare Access, så den
// laddas ned och importeras – en kalendertjänst kan inte prenumerera på den. Bara de privata portföljerna och
// Tes-banken; Globalfondens innehav och affärer tas inte med.
import type { APIRoute } from 'astro';
import { SAJT, SAJTEN, VARD } from '../lib/sajt';
import { getCollection } from 'astro:content';
import { data, dagStart, plusDagar, plusManader, idag, rentText } from '../lib/data';
import { rapportNamn } from '../lib/oversyn';
import { skrivUtPunkter } from '../lib/md';
import { punktKarta } from '../lib/punkter';
import { arKapitalmarknadsdag } from '../lib/kalenderrad';
import { callAv, callLankText } from '../lib/call';


/** Mina privata portföljer – de som kalendern tar med (Globalfond, fonden, gör den aldrig). */
const PRIVATA = new Set(['pa', 'pa-mini']);

function datum(d: Date): string {
  return d.toISOString().slice(0, 10).replace(/-/g, '');
}
function text(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}
function ren(s: string): string {
  return rentText(s.replace(/\*\*|\*|==/g, '')).replace(/\s+/g, ' ').trim();
}
/** Viker rader längre än 75 byte (RFC 5545) utan att dela ett tecken. */
function vik(rad: string): string {
  const ut: string[] = [];
  let del = '';
  let byte = 0;
  for (const tecken of rad) {
    const n = Buffer.byteLength(tecken, 'utf8');
    if (byte + n > (ut.length ? 74 : 75)) {
      ut.push(del);
      del = '';
      byte = 0;
    }
    del += tecken;
    byte += n;
  }
  ut.push(del);
  return ut.join('\r\n ');
}

type Handelse = { uid: string; dag: Date; rubrik: string; beskrivning: string; lank: string };

export const GET: APIRoute = async () => {
  const d = await data();
  // Punkterna skrivs ut med namn i stället för ID:n, som på sajten.
  const karta = await punktKarta();
  const utskrivet = (s: string) => skrivUtPunkter(s, karta, false);
  const nu = idag();
  const fran = plusDagar(nu, -30);
  const handelser: Handelse[] = [];

  for (const k of d.oversikt.data.kalender ?? []) {
    if (!k.datum) continue;
    const dag = dagStart(k.datum);
    if (dag < fran) continue;
    const rubrik = k.rubrik ?? ren(k.text).slice(0, 60);
    handelser.push({
      uid: `kalender-${datum(dag)}-${rubrik.toLowerCase().replace(/[^a-z0-9åäö]+/g, '-').slice(0, 40).replace(/^-+|-+$/g, '')}`,
      dag,
      rubrik: `Tes-bank: ${utskrivet(rubrik)}`,
      beskrivning: `${utskrivet(ren(k.text))}${k.punkter.length ? ` Punkter: ${k.punkter.map((id) => karta.info?.get(id)?.namn ?? id).join(', ')}.` : ''}`,
      lank: `${SAJT}/folj-upp/`,
    });
  }

  for (const p of d.allaPunkter) {
    if (p.status === 'stangd') continue;
    for (const x of p.provas) {
      const dag = dagStart(x);
      if (dag < fran) continue;
      handelser.push({
        uid: `punkt-${p.id.toLowerCase()}-${datum(dag)}`,
        dag,
        rubrik: `Prövas: ${p.namn} (${p.tes.data.bolag})`,
        beskrivning: `${p.citat ? `Min tröskel: ”${ren(p.citat)}” ` : ''}Läge: ${utskrivet(ren(p.lage).replace(/^läge:?\s*/i, ''))}`,
        lank: `${SAJT}/tesbank/${p.tes.id}/#${p.id.toLowerCase()}`,
      });
    }
  }

  for (const t of d.teser) {
    if (!t.data.omprovas) continue;
    const dag = dagStart(t.data.omprovas);
    if (dag < fran) continue;
    handelser.push({
      uid: `omprova-${t.id}-${datum(dag)}`,
      dag,
      rubrik: `Ompröva tesen: ${t.data.bolag}`,
      beskrivning: `Tesen omprövas ${t.data.omprovas_text ?? ''}.`.replace(' .', '.'),
      lank: `${SAJT}/tesbank/${t.id}/`,
    });
  }

  for (const b of d.beslut) {
    // En speglad affär (PA-Mini som gjorde samma affär som PA samma vecka) får sitt facit i samma veckor som PA-affären –
    // den står en gång, där. En äldre affär utan begärd motivering tas inte med.
    if (!PRIVATA.has(b.data.portfolj) || b.data.speglar || b.data.ingen_motivering) continue;
    for (const [h, man, namn] of [
      ['1m', 1, '1 mån'],
      ['3m', 3, '3 mån'],
      ['12m', 12, '12 mån'],
    ] as const) {
      if (b.data.facit?.[h]?.text) continue;
      const dag = plusManader(dagStart(b.data.datum), man);
      if (dag < fran) continue;
      handelser.push({
        uid: `facit-${b.id}-${h}`,
        dag,
        rubrik: `Facit ${namn}: ${b.data.bolag} (${b.data.atgard.toLowerCase()} ${b.data.datum.toISOString().slice(0, 10)})`,
        beskrivning: `Bekräftande datapunkt: ${utskrivet(ren(b.data.datapunkt))}`,
        lank: `${SAJT}/beslut/#${b.id}`,
      });
    }
  }

  // Rapportcallet i rapportdagens beskrivning: klockslaget (svensk tid) och länkarna till webcasten och Quartr.
  const callRad = (bolag: string, k: Parameters<typeof callAv>[1]) => {
    const c = callAv(bolag, k);
    if (!c) return '';
    const nar = [c.datum ?? '', c.tid ? `kl ${c.tid} svensk tid` : ''].filter(Boolean).join(' ');
    return ` Rapportcall${nar ? ` ${nar}` : ''}: ${callLankText(c)}.`;
  };
  // Rapportdagar för de privata innehaven (bevakning/rapporter.yaml) – Globalfondens innehav tas inte med.
  const iPa = new Map(d.innehav.filter((i) => PRIVATA.has(i.data.portfolj) && !i.data.salt).map((i) => [i.data.bolag_id, i.data.bolag]));
  for (const x of await getCollection('rapporter')) {
    const namn = iPa.get(x.data.bolag);
    const dag = dagStart(x.data.datum);
    if (!namn || dag < fran) continue;
    const cmd = arKapitalmarknadsdag(x.data.rapport);
    handelser.push({
      uid: `${cmd ? 'cmd' : 'rapport'}-${x.data.bolag}-${datum(dag)}`,
      dag,
      rubrik: cmd
        ? `Kapitalmarknadsdag: ${namn}${/\(/.test(x.data.rapport) ? ` (${x.data.rapport.match(/\(([^)]*)\)/)![1]})` : ''}${x.data.tid ? ` kl. ${x.data.tid}` : ''}${x.data.bekraftad ? '' : ' – obekräftat'}`
        : `Rapport: ${namn} (${rapportNamn(x.data.rapport)})${x.data.bekraftad ? '' : ' – obekräftat'}`,
      beskrivning: `${cmd ? 'Se över tesen och målkursen efter kapitalmarknadsdagen.' : 'Se över tesen och målkursen när rapporten kommit.'}${callRad(x.data.bolag, x.data)}`,
      lank: `${SAJT}/bolag/${x.data.bolag}/#oversyn`,
    });
  }

  // Ex-dagar för de privata innehaven (bevakning/utdelningar.yaml, ur Börsdata) – Globalfondens innehav tas inte med.
  for (const x of await getCollection('utdelningar')) {
    const namn = iPa.get(x.data.bolag);
    const dag = dagStart(x.data.exdag);
    if (!namn || dag < fran) continue;
    const valuta = (x.data.valuta ?? 'SEK').toUpperCase();
    const belopp = `${String(x.data.belopp).replace('.', ',')} ${valuta === 'SEK' ? 'kr' : valuta}`;
    handelser.push({
      uid: `exdag-${x.data.bolag}-${datum(dag)}-${String(x.data.belopp).replace('.', '_')}`,
      dag,
      rubrik: `Ex-dag: ${namn} (${belopp}${x.data.typ === 'extra' ? ' extra' : ''})`,
      beskrivning: 'Första dagen utan rätt till utdelningen (Börsdata).',
      lank: `${SAJT}/bolag/${x.data.bolag}/`,
    });
  }

  handelser.sort((a, b) => a.dag.getTime() - b.dag.getTime());
  const stampel = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const rader = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//${SAJTEN.agare || 'Noterat'}//${SAJTEN.namn}//SV`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${SAJTEN.namn} – Tes-bank och facit`,
    'X-WR-TIMEZONE:Europe/Stockholm',
    ...handelser.flatMap((h) => [
      'BEGIN:VEVENT',
      `UID:${h.uid}@${VARD}`,
      `DTSTAMP:${stampel}`,
      `DTSTART;VALUE=DATE:${datum(h.dag)}`,
      `DTEND;VALUE=DATE:${datum(plusDagar(h.dag, 1))}`,
      `SUMMARY:${text(h.rubrik)}`,
      `DESCRIPTION:${text(`${h.beskrivning} ${h.lank}`)}`,
      `URL:${h.lank}`,
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
  ];
  return new Response(rader.map(vik).join('\r\n') + '\r\n', {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8' },
  });
};
