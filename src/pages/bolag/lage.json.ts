// Kön för Läget i mitt huvud (prompter/bolagslaget.md, körningen Bolagsläget). Körningen bygger sajten och läser
// dist/bolag/lage.json: "att_skriva" är bolagen vars läge saknas eller där något nytt tillkommit sedan det skrevs –
// innehaven först, sedan de med nyast underlag – högst max_per_korning, med underlaget: bolagets poster i korpusen
// (src/lib/korpus.ts), nyast först, med texten. Ett bolag får ett läge när det är ett innehav eller när jag själv
// skrivit, markerat eller mött något om det minst två gånger – ett bolag med bara Claudes texter väntar tills jag tänkt
// något själv. Läget skrivs om när något annat än signaler och dagsbriefer tillkommit, eller när fem nya samlats.
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { data } from '../../lib/data';
import { korpus, KALLA_NAMN, type Post } from '../../lib/korpus';
import { bolagskandidater } from '../../lib/markeringar';

const MAX_PER_KORNING = 12;
const MAX_POSTER = 40;
const MAX_TEXT = 2500;
const iso = (d: Date) => d.toISOString();

export const GET: APIRoute = async () => {
  const d = await data();
  const alla = await korpus();
  const lagen = new Map((await getCollection('bolagslage')).map((l) => [l.data.bolag, l]));
  const kandidater = await bolagskandidater();
  const namn = new Map(kandidater.map((k) => [k.id, k.namn]));
  const innehav = new Set(d.innehav.filter((i) => !i.data.salt).map((i) => i.data.bolag_id));
  for (const i of d.innehav) if (!namn.has(i.data.bolag_id)) namn.set(i.data.bolag_id, i.data.bolag);
  const per = new Map<string, Post[]>();
  for (const p of alla) {
    if (p.typ === 'lage' || p.id.startsWith('omn:')) continue;
    for (const b of p.bolag) {
      if (!per.has(b)) per.set(b, []);
      per.get(b)!.push(p);
    }
  }
  const rader = [...per].map(([id, poster]) => {
    const l = lagen.get(id);
    const senaste = poster.reduce((m, p) => (p.tid > m ? p.tid : m), new Date(0));
    const nyaPoster = l ? poster.filter((p) => p.tid > l.data.underlag_till) : poster;
    // Signaler och dagsbriefer kommer varje dag – de ensamma skriver bara om läget när fem samlats.
    const viktiga = nyaPoster.filter((p) => p.typ !== 'signal' && p.typ !== 'brief').length;
    const egna = poster.filter((p) => p.kalla === 'egen' || p.kalla === 'mote').length;
    const aktuell = innehav.has(id) || egna >= 2;
    const behover = aktuell && (!l || viktiga > 0 || nyaPoster.length >= 5);
    return { id, namn: namn.get(id) ?? id, innehav: innehav.has(id), egna, lage: l ? { datum: iso(l.data.datum).slice(0, 10), underlag_till: iso(l.data.underlag_till) } : null, senaste: iso(senaste), antal: poster.length, nya: nyaPoster.length, behover, poster };
  });
  const att = rader
    .filter((r) => r.behover)
    .sort((a, b) => Number(b.innehav) - Number(a.innehav) || b.senaste.localeCompare(a.senaste))
    .slice(0, MAX_PER_KORNING)
    .map(({ poster, ...r }) => ({
      ...r,
      underlag: poster.slice(0, MAX_POSTER).map((p) => ({
        typ: p.typNamn,
        kalla: KALLA_NAMN[p.kalla],
        datum: p.datum.getTime() > 0 ? iso(p.datum).slice(0, 10) : null,
        skriven: iso(p.tid),
        titel: p.titel,
        href: p.href,
        tagg: p.tagg ?? null,
        text: (p.delar.length ? p.delar.map((x) => (x.kalla && x.kalla !== p.kalla ? `[${KALLA_NAMN[x.kalla]}] ` : '') + x.text).join('\n\n') : p.utdrag).slice(0, MAX_TEXT),
      })),
    }));
  const ut = {
    byggd: new Date().toISOString(),
    max_per_korning: MAX_PER_KORNING,
    vantar: rader.filter((r) => r.behover).length,
    att_skriva: att,
    alla: rader.map(({ poster, ...r }) => r).sort((a, b) => a.namn.localeCompare(b.namn, 'sv')),
    // Bolagen sajten känner (innehaven, teserna, analyslistan) med namnen och aliasen – för att para ett möte med bolag.
    kandidater: kandidater.map(({ id, namn, alias }) => ({ id, namn, alias: alias ?? [] })),
    // Mötena som redan lästs in (granola_id) – de läses aldrig in igen.
    inlasta: (await getCollection('moten')).map((m) => m.data.granola_id).filter(Boolean),
  };
  return new Response(JSON.stringify(ut, null, 2) + '\n', { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
