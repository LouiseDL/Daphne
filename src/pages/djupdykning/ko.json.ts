// Kön för djupdykningen (prompter/djupdykning.md). Körningen bygger sajten och läser dist/djupdykning/ko.json:
// "nasta" är bolagen att analysera i dag (högst per_dag; tom när inget bolag ligger i Djupanalys eller alla har en
// djupdykning från det här varvet), "lista" bolagen i Djupanalys, i kortens ordning – det första kortet först. Varje rad pekar ut
// det repot har om bolaget – min tes, min fråga, lutningen och domen från kortet, förstudien, mina inlägg på listan,
// HOLT-bilderna, tesen i Tes-banken, analyserna, affärerna, signalerna, mötena och de sparade DCF:erna – så att
// analysen börjar i mitt eget underlag. Samma räkning som Djupanalys-kortet på sidan Analyslistan.
// Sedan 6 november 2026 också mina markeringar ordagrant – i förstudierna (markeringar_forstudie) och på sajtens andra
// sidor (markeringar_ovrigt) – och mina frågor och teser om bolaget med Sparringpartnerns svar (fragor_och_teser).
// med_ett_klick: bolaget togs till Djupanalys med knappen, utan tes och fråga – då är markeringarna och frågorna
// utgångspunkten (prompter/djupdykning.md, Underlag). Sedan 17 november 2026 också mina anteckningar om bolaget
// (anteckningar – src/lib/anteckningskopplingar.ts); det jag färgat grönt och rött i dem står också bland markeringarna.
// Sedan 22 november 2026 också modell: min Excelmodell för bolaget (DCF-mallen med Bloomberg-data), när jag laddat upp en
// på analyslistan – Excelfilen ligger i grenen filer (src/lib/modeller.ts, dcf/modeller/_om-modeller.md). Frivillig.
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { data, url } from '../../lib/data';
import { ko, type KoRad } from '../../lib/djupdykning';
import { senastePerBolag as forstudiePerBolag } from '../../lib/forstudie';
import { forBolag, type Markering } from '../../lib/markeringar';
import { fragorFor } from '../../lib/fragor';
import { anteckningsunderlag } from '../../lib/anteckningskopplingar';
import { analysFil } from '../../lib/analysversioner';
import { senasteModeller } from '../../lib/modeller';

const iso = (d: Date) => d.toISOString().slice(0, 10);

export const GET: APIRoute = async () => {
  const d = await data();
  // Mina egna analyser som de står nu – en analys jag skrivit om i anteckningsboken är den senaste versionen i dagboken.
  const analysfiler = new Map(await Promise.all(d.analyser.map(async (a) => [a.id, await analysFil(a)] as const)));
  const { lista, nasta, inst } = await ko();
  const signaler = await getCollection('signaler');
  const moten = await getCollection('moten');
  const forstudier = await forstudiePerBolag();
  const modeller = await senasteModeller();
  const FARG = { gul: 'gul – noterat', gron: 'grön – gillar', rod: 'röd – gillar inte' } as const;
  const mk = (m: Markering) => ({
    id: m.id,
    farg: FARG[m.farg],
    citat: m.citat,
    ...(m.avgorande ? { avgorande: true } : {}),
    ...(m.kommentar ? { kommentar: m.kommentar } : {}),
    ...(m.rubrik ? { rubrik: m.rubrik } : {}),
    sida: m.sida,
    datum: m.andrad.slice(0, 10),
  });
  const rad = async ({ post: x, senast }: KoRad) => {
    const f = forstudier.get(x.id);
    const mina = await forBolag(x.id);
    // Markeringarna i förstudierna i sin helhet; på andra sidor de med kommentar eller färg som säger något (grön, röd),
    // senaste först, högst 60.
    const iForstudier = mina.filter((m) => m.sida.startsWith('/forstudie/')).sort((a, b) => a.skapad.localeCompare(b.skapad));
    const ovrigt = mina.filter((m) => !m.sida.startsWith('/forstudie/') && (m.kommentar || m.farg !== 'gul')).slice(0, 60);
    const fragor = await fragorFor(x.id);
    const modell = modeller.get(x.id) ?? null;
    return {
      id: x.id,
      namn: x.namn,
      /** Bolaget som det står i inläggen – det skrivsidan skickar. */
      bolag: x.bolag,
      innehav: x.innehav,
      portfoljer: [...new Set(d.innehav.filter((i) => i.data.bolag_id === x.id && !i.data.salt).map((i) => i.data.portfolj))],
      /** Till Djupanalys med ett klick, utan tes och fråga: mina markeringar och frågor är utgångspunkten. */
      med_ett_klick: x.medEttKlick,
      /** Mina ord på Djupanalys-kortet – utgångspunkten när jag skrivit dem. */
      tes: x.tes,
      fraga: x.fraga,
      lutning: x.lutning,
      dom: x.dom,
      i_djupanalys_sedan: iso(x.sedan),
      pa_listan_sedan: iso(x.forst),
      inlagg: x.inlagg.map((p) => p.filePath ?? p.id),
      holt_bilder: x.bilder.map((b) => `public${b.src}`),
      senaste_forstudie: f ? { id: f.id, fil: f.filePath ?? f.id, datum: iso(f.data.datum), slutsats: f.data.slutsats, fragor: f.data.fragor } : null,
      tes_fil: d.teser.find((t) => t.id === x.id || t.data.innehav_id === x.id)?.filePath ?? null,
      analyser: d.analyser.filter((a) => a.data.bolag_id === x.id).map((a) => analysfiler.get(a.id) ?? a.filePath ?? a.id),
      beslut: d.beslut.filter((b) => b.data.bolag_id === x.id).map((b) => b.id),
      signaler: signaler.filter((s) => s.data.bolag === x.id).map((s) => s.filePath ?? s.id),
      moten: moten.filter((m) => m.data.bolag.includes(x.id)).map((m) => m.filePath ?? m.id),
      dcf: d.dagbok.filter((p) => p.data.typ === 'dcf' && p.data.bolag.includes(x.id)).map((p) => p.filePath ?? p.id),
      /** Bolagssidan med mina frågor och teser om bolaget. */
      fragor_sida: `${url.bolag(x.id)}#fragor`,
      /** Mina markeringar i förstudierna av bolaget, i den ordning jag gjorde dem – citatet och kommentaren ordagrant. */
      markeringar_forstudie: iForstudier.map(mk),
      /** Mina markeringar om bolaget på andra sidor (briefer, analyser, rapporter, möten) – med kommentar eller grön/röd. */
      markeringar_ovrigt: ovrigt.map(mk),
      /** Mina frågor och teser om bolaget (kommentarer, tankar, frågor kvar efter möten) med Sparringpartnerns svar. */
      fragor_och_teser: fragor.map((q) => ({
        id: q.id,
        slag: q.slag,
        datum: q.datum.toISOString().slice(0, 10),
        text: q.text,
        ...(q.citat ? { citat: q.citat } : {}),
        kalla: q.kalla.href,
        oppen: q.oppen,
        ...(q.svar ? { svar: { slag: q.svar.slag, status: q.svar.status, rubrik: q.svar.rubrik, fil: `sparring/${q.svar.fil.slice(0, 4)}/${q.svar.fil}.md` } } : {}),
      })),
      senaste_djupdykning: senast ? { fil: senast.filePath ?? senast.id, datum: iso(senast.data.datum), slutsats: senast.data.slutsats } : null,
      /** Min Excelmodell för bolaget (DCF-mallen med Bloomberg-data), uppladdad på analyslistan – Excelfilen ligger i
       *  grenen som gren anger, inte i main. null när ingen är uppladdad: då letar djupdykningen i bolagets Drive-mapp. */
      modell: modell ? { fil: modell.fil, gren: modell.gren, uppladdad: modell.uppladdadIso, filnamn: modell.filnamn, post: modell.post } : null,
      /** Mina anteckningar om bolaget, senaste först – texten, det jag färgat grönt och rött och mina öppna frågor. */
      anteckningar: await anteckningsunderlag(x.id),
    };
  };
  const ut = {
    prompt: inst.version,
    per_dag: inst.perDag,
    nasta: await Promise.all(nasta.map(rad)),
    lista: await Promise.all(lista.map(rad)),
  };
  return new Response(JSON.stringify(ut, null, 2) + '\n', { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
