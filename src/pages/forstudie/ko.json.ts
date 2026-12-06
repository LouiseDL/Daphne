// Kön för förstudien (prompter/forstudie.md). Körningen bygger sajten och läser dist/forstudie/ko.json:
// "nasta" är bolagen att analysera i dag (högst per_dag, bara prioritet 1; tom när alla bolag med prioritet 1 har en förstudie), "lista" hela
// analyslistan i listans ordning. Varje rad pekar ut det repot har om bolaget – mina inlägg på listan, HOLT-bilderna,
// tesen, analyserna, affärerna och agenternas signaler – så att analysen börjar i mitt eget underlag. Samma räkning
// som sidan Analyslistan. Sedan prompt v2.5 ingen paus (pausen i v2.4 är borttagen) –
// bara bolag med prioritet 1 ("prioritet"), aldrig 2 eller 3, och högst två om dagen.
// Sedan 6 november 2026 också mina frågor och teser om bolaget från andra sidor (fragor_och_teser) – förstudien tar
// med dem bland frågorna till djupanalysen, eftersom jag tar bolag dit med ett klick, utan formulär.
// Sedan 17 november 2026 också mina anteckningar om bolaget (anteckningar – src/lib/anteckningskopplingar.ts): texten,
// det jag färgat grönt och rött och mina öppna frågor, ordagrant.
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { data } from '../../lib/data';
import { ko, type KoRad } from '../../lib/forstudie';
import { fragorFor } from '../../lib/fragor';
import { anteckningsunderlag } from '../../lib/anteckningskopplingar';
import { analysFil } from '../../lib/analysversioner';

const iso = (d: Date) => d.toISOString().slice(0, 10);

export const GET: APIRoute = async () => {
  const d = await data();
  // Mina egna analyser som de står nu – en analys jag skrivit om i anteckningsboken är den senaste versionen i dagboken.
  const analysfiler = new Map(await Promise.all(d.analyser.map(async (a) => [a.id, await analysFil(a)] as const)));
  const { lista, nasta, kvar, vantande, inst } = await ko();
  const signaler = await getCollection('signaler');
  const rad = async ({ post: x, senast }: KoRad) => ({
    id: x.id,
    namn: x.namn,
    /** Bolaget som det står i inläggen – det skrivsidan skickar. */
    bolag: x.bolag,
    prioritet: x.prioritet,
    innehav: x.innehav,
    portfoljer: [...new Set(d.innehav.filter((i) => i.data.bolag_id === x.id && !i.data.salt).map((i) => i.data.portfolj))],
    pa_listan_sedan: iso(x.forst),
    inlagg: x.inlagg.map((p) => p.filePath ?? p.id),
    holt_bilder: x.bilder.map((b) => `public${b.src}`),
    tes: d.teser.find((t) => t.id === x.id || t.data.innehav_id === x.id)?.filePath ?? null,
    analyser: d.analyser.filter((a) => a.data.bolag_id === x.id).map((a) => analysfiler.get(a.id) ?? a.filePath ?? a.id),
    beslut: d.beslut.filter((b) => b.data.bolag_id === x.id).map((b) => b.id),
    signaler: signaler.filter((s) => s.data.bolag === x.id).map((s) => s.filePath ?? s.id),
    senaste_forstudie: senast ? { fil: senast.filePath ?? senast.id, datum: iso(senast.data.datum), slutsats: senast.data.slutsats } : null,
    /** Mina frågor och teser om bolaget – kommentarer till markeringar, tankar och frågor kvar efter möten – ordagrant. */
    fragor_och_teser: (await fragorFor(x.id)).map((q) => ({ slag: q.slag, datum: iso(q.datum), text: q.text, ...(q.citat ? { citat: q.citat } : {}), kalla: q.kalla.href, oppen: q.oppen })),
    /** Mina anteckningar om bolaget, senaste först – texten, det jag färgat grönt och rött och mina öppna frågor. */
    anteckningar: await anteckningsunderlag(x.id),
  });
  const ut = {
    prompt: inst.version,
    per_dag: inst.perDag,
    /** Förstudier som väntar på mitt beslut: bolag på listan som har en förstudie. */
    vantande,
    /** Bara bolag med den här prioriteten (1 Nu) får förstudier av körningen. */
    prioritet: inst.prioritet,
    /** Bolag med prioritet 1 som ännu saknar förstudie. */
    kvar_prioritet: kvar.length,
    nasta: await Promise.all(nasta.map(rad)),
    lista: await Promise.all(lista.map(rad)),
  };
  return new Response(JSON.stringify(ut, null, 2) + '\n', { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
