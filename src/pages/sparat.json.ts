// Det jag sparat som JSON (dist/sparat.json): samma poster som sidan /sparat/ och temasidorna, räknade i
// src/lib/sparat.ts, och texterna i texter/ (src/lib/texter.ts). Månadsbrevet och texterna (prompter/manadsbrev.md,
// prompter/text.md) bygger sajten och läser filen:
//  - vantar: det som är märkt Att skriva om och inte använt i något månadsbrev, mail eller blogginlägg än, äldst först –
//    med min kommentar ordagrant, innehållet ur källan och var det står;
//  - alla: allt sparat och tankarna märkta Att skriva om, senast först, med var det använts (anvant);
//  - tankar: alla tankar i dagboken med ett tema eller märkta Att skriva om, senast först;
//  - teman: varje tema med postens id i trådens ordning (äldst först) och texterna på temat;
//  - texter: mail och blogginlägg, senast först, med mitt senaste besked (utkast, skickad, publicerad).
import type { APIRoute } from 'astro';
import { SAJT } from '../lib/sajt';
import { sparade, vantar, tankar, temaLista, temaTrad, SLAG_NAMN, type Sparad } from '../lib/sparat';
import { texter } from '../lib/texter';



const post = (s: Sparad) => ({
  id: s.id,
  slag: s.slag,
  slag_namn: SLAG_NAMN[s.slag],
  titel: s.titel,
  ...(s.rubrik ? { rubrik: s.rubrik } : {}),
  /** Platsen: på sajten (sidan#ankaret, med sajtens adress) eller länken utanför. */
  adress: s.extern ? s.href : `${SAJT}${s.href}`,
  /** Mina ord, ordagrant: varför jag sparade det – ofta vad jag vill skriva om det. */
  kommentar: s.kommentar ?? null,
  tema: s.tema ?? null,
  bolag: s.bolag,
  /** Att skriva om: märket (för en tanke märkningen manadsbrev). Förbrukas inte. */
  skriva: s.skriva,
  sparad: s.sparad.toISOString(),
  andrad: s.andrad.toISOString(),
  /** Inlägget i dagboken med det senaste läget. */
  inlagg: `dagbok/${s.inlagg.slice(0, 4)}/${s.inlagg}.md`,
  innehall: {
    /** claude = Claudes ord (ett sparringsvar – ett utkast, inte en källa), egen = mina, annan = sajtens eller en annans text. */
    vems: s.innehall.vems,
    text: s.innehall.text,
    ...(s.innehall.mkKommentar ? { min_kommentar_i_markeringen: s.innehall.mkKommentar } : {}),
    ...(s.innehall.fil ? { fil: s.innehall.fil } : {}),
    ...(s.innehall.saknas ? { kallan_saknas: true } : {}),
  },
  /** Var posten använts: månadsbrev, mail eller blogginlägg, äldst först. Tom: inte använd än. */
  anvant: s.anvant.map((a) => ({ slag: a.slag, id: a.id, titel: a.titel, adress: `${SAJT}${a.href}` })),
});

export const GET: APIRoute = async () => {
  const alla = await sparade();
  const v = await vantar();
  const t = await tankar();
  const txt = await texter();
  const teman = await Promise.all(
    (await temaLista()).map(async (x) => {
      const trad = await temaTrad(x.slug);
      return { namn: x.namn, slug: x.slug, adress: `${SAJT}${x.href}`, poster: trad.poster.map((p) => p.id), texter: trad.texter.map((y) => y.id) };
    }),
  );
  const ut = {
    /** Märkt Att skriva om och inte använt i något månadsbrev, mail eller blogginlägg än, äldst först. */
    vantar: v.map(post),
    /** Allt sparat och tankarna märkta Att skriva om, senast först. */
    alla: alla.map(post),
    /** Alla tankar med ett tema eller märkta Att skriva om, senast först (de märkta står också under alla). */
    tankar: t.map(post),
    /** Temana, senast använda först: postens id i trådens ordning (äldst först, ur alla och tankar) och texterna. */
    teman,
    /** Mail och blogginlägg, senast först, med mitt senaste besked. */
    texter: txt.map((x) => ({
      id: x.id,
      titel: x.titel,
      slag: x.slag,
      datum: x.datum.toISOString().slice(0, 10),
      ...(x.till ? { till: x.till } : {}),
      tema: x.tema ?? null,
      bolag: x.bolag,
      portfoljer: x.portfoljer,
      status: x.status,
      ...(x.nar ? { besked: x.nar.toISOString() } : {}),
      /** Jag har lämnat den slutliga versionen (mina ord) i dagboken. */
      slutlig: x.slutlig ? `dagbok/${x.slutlig.inlagg.slice(0, 4)}/${x.slutlig.inlagg}.md` : null,
      adress: `${SAJT}${x.href}`,
      fil: x.fil,
      underlag: x.underlag,
      beslut: x.beslut,
      dagbok: x.dagbok,
    })),
  };
  return new Response(JSON.stringify(ut, null, 2) + '\n', { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
