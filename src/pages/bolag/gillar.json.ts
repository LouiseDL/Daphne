// Kön för Gillar · Gillar inte (prompter/bolagslaget.md, del C, körningen Bolagsläget). Körningen bygger sajten och läser
// dist/bolag/gillar.json: "att_skriva" är bolagen vars block saknas (minst min_markeringar röda och gröna markeringar)
// eller där markeringarna ändrats sedan det skrevs (signaturen stämmer inte) – innehaven först, sedan de med den senast
// ändrade markeringen – högst max_per_korning, med markeringarna: färg, den markerade texten, min kommentar, rubriken
// den står under och sidan, sida för sida och i textens ordning. Gula markeringar räknas inte. src/lib/gillar.ts.
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { data } from '../../lib/data';
import { bolagskandidater } from '../../lib/markeringar';
import { sidText } from '../../lib/fragor';
import { rodaGronaPerBolag, gillarFor, signatur, MIN_MARKERINGAR, MAX_PER_KORNING, TEMAN, KRAFTER } from '../../lib/gillar';

const MAX_CITAT = 1500;

export const GET: APIRoute = async () => {
  const d = await data();
  const block = new Map((await getCollection('gillar')).map((g) => [g.data.bolag, g]));
  const per = await rodaGronaPerBolag();
  const namn = new Map((await bolagskandidater()).map((k) => [k.id, k.namn]));
  for (const i of d.innehav) if (!namn.has(i.data.bolag_id)) namn.set(i.data.bolag_id, i.data.bolag);
  const innehav = new Set(d.innehav.filter((i) => !i.data.salt).map((i) => i.data.bolag_id));
  const rader = [];
  for (const [id, ms] of per) {
    const g = block.get(id);
    const sig = signatur(ms);
    const senast = ms.reduce((m, x) => (x.andrad > m ? x.andrad : m), '');
    // Samma regel som bolagssidan (gillarFor): blocket saknas och markeringarna räcker, signaturen stämmer inte längre,
    // eller en röd eller grön markering står inte i blocket.
    const behover = (await gillarFor(id)).vantar;
    rader.push({
      id,
      namn: namn.get(id) ?? id,
      innehav: innehav.has(id),
      gron: ms.filter((m) => m.farg === 'gron').length,
      rod: ms.filter((m) => m.farg === 'rod').length,
      signatur: sig,
      senast,
      block: g ? { fil: `gillar/${id}.md`, datum: g.data.datum.toISOString().slice(0, 10), signatur: g.data.signatur } : null,
      behover,
      ms,
    });
  }
  const att = rader
    .filter((r) => r.behover)
    .sort((a, b) => Number(b.innehav) - Number(a.innehav) || b.senast.localeCompare(a.senast))
    .slice(0, MAX_PER_KORNING)
    .map(({ ms, ...r }) => ({
      ...r,
      markeringar: ms.map((m) => ({
        id: m.id,
        farg: m.farg,
        citat: m.citat.length > MAX_CITAT ? m.citat.slice(0, MAX_CITAT) + ' …' : m.citat,
        kommentar: m.kommentar?.trim() || null,
        rubrik: m.rubrik ?? null,
        sida: m.sida,
        kalla: sidText(m.sida, m.titel),
        pdf: m.kalla === 'pdf',
        andrad: m.andrad,
        // Andra bolag markeringen också hör till – en markering om ett annat bolag läggs under utanfor.
        aven: m.bolag.filter((b) => b !== r.id),
      })),
    }));
  const ut = {
    byggd: new Date().toISOString(),
    min_markeringar: MIN_MARKERINGAR,
    max_per_korning: MAX_PER_KORNING,
    vantar: rader.filter((r) => r.behover).length,
    teman: TEMAN.map(({ id, namn, om }) => ({ id, namn, om })),
    krafter: KRAFTER,
    att_skriva: att,
    alla: rader
      .map(({ ms, ...r }) => r)
      .filter((r) => r.block || r.gron + r.rod >= MIN_MARKERINGAR)
      .sort((a, b) => a.namn.localeCompare(b.namn, 'sv')),
  };
  return new Response(JSON.stringify(ut, null, 2) + '\n', { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
