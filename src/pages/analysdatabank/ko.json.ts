// Kön för analysutkasten (prompter/analysutkast.md, körningen Analysutkastet). Körningen bygger sajten och läser
// dist/analysdatabank/ko.json: "nasta" är bolagen som väntar på ett utkast (min dom Investera eller steget Investerat
// från och med 7 november 2026, utan utkast sedan dess – äldst dom först, högst per_dag), "lista" alla bolag som har en
// analys, så att "skriv analysutkastet för <bolag>" hittar underlaget också när bolaget inte står i kön. Varje rad pekar ut
// det repot har om bolaget och har mina markeringar, kommentarer och frågor ordagrant – utkastet bygger på dem. Sedan
// 17 november 2026 också mina anteckningar om bolaget (anteckningar – src/lib/anteckningskopplingar.ts); det jag färgat
// grönt och rött i dem står också bland markeringarna, och det röda i att_bemota. Sedan 19 november 2026 står också de
// avfärdade där jag bad om en säljanalys i kön; raden har inriktningen körningen skriver (neutral eller salj) och, för
// dem, avfärdandet med mina ord (avfardad). Sedan 20 november 2026 står bara bolag med min sparade DCF i "nasta" – de
// andra står i "vantar_dcf" tills jag sparat en.
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { data, url } from '../../lib/data';
import { analyslista } from '../../lib/analyslista';
import { utkastKo, analyser, kursNu } from '../../lib/analysdatabank';
import { djupdykningar } from '../../lib/djupdykning';
import { forstudier } from '../../lib/forstudie';
import { forBolag, attBemota, type Markering } from '../../lib/markeringar';
import { fragorFor } from '../../lib/fragor';
import { anteckningsunderlag } from '../../lib/anteckningskopplingar';
import { analysFil } from '../../lib/analysversioner';
import { existsSync } from 'node:fs';
import { inprisat } from '../../lib/inprisat';

const iso = (d: Date) => d.toISOString().slice(0, 10);

export const GET: APIRoute = async () => {
  const d = await data();
  // Mina egna analyser som de står nu – en analys jag skrivit om i anteckningsboken är den senaste versionen i dagboken.
  const analysfiler = new Map(await Promise.all(d.analyser.map(async (a) => [a.id, await analysFil(a)] as const)));
  const p = (await getCollection('prompter')).find((x) => x.id === 'analysutkast');
  const pd = (p?.data ?? {}) as Record<string, unknown>;
  const perDag = typeof pd.per_dag === 'number' && pd.per_dag > 0 ? Math.round(pd.per_dag) : 2;
  const ko = await utkastKo();
  const lista = await analyslista();
  const dd = await djupdykningar();
  const fs = await forstudier();
  const moten = await getCollection('moten');
  const an = await analyser();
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
  const rad = async (id: string, dom: { fil: string; datum: string } | null) => {
    const x = lista.find((l) => l.id === id) ?? null;
    const namn = x?.namn ?? an.find((a) => a.bolag === id)?.namn ?? d.innehav.find((i) => i.data.bolag_id === id)?.data.bolag ?? id;
    const n = dd.find((y) => y.data.bolag === id) ?? null;
    const f = fs.find((y) => y.data.bolag === id) ?? null;
    const mina = (await forBolag(id)).sort((a, b) => a.skapad.localeCompare(b.skapad));
    const fragor = await fragorFor(id);
    const tidigare = an.find((a) => a.bolag === id) ?? null;
    return {
      id,
      namn,
      /** Bolaget som det står i inläggen – det sidan skickar. */
      bolag: x?.bolag ?? id,
      portfoljer: [...new Set(d.innehav.filter((i) => i.data.bolag_id === id && !i.data.salt).map((i) => i.data.portfolj))],
      dom,
      kurs_nu: await kursNu(id),
      /** Mina ord på analyslistan – tesen, frågan, lutningen och skälen. */
      tes: x?.tes ?? null,
      fraga: x?.fraga ?? null,
      lutning: x?.lutning ?? null,
      inlagg: (x?.inlagg ?? []).map((q) => q.filePath ?? q.id),
      djupdykning: n
        ? {
            fil: n.filePath ?? n.id,
            datum: iso(n.data.datum),
            slutsats: n.data.slutsats,
            kurs: n.data.kurs ?? null,
            forvantad: n.data.forvantad ?? null,
            uppsida: n.data.uppsida ?? null,
            nedsida: n.data.nedsida ?? null,
            avbrott: n.data.avbrott,
            har_dcf: Boolean(n.data.dcf),
          }
        : null,
      forstudie: f ? { fil: f.filePath ?? f.id, datum: iso(f.data.datum), slutsats: f.data.slutsats } : null,
      /** Alla mina markeringar om bolaget, i den ordning jag gjorde dem – citatet och kommentaren ordagrant. */
      markeringar: mina.map(mk),
      /** Spåret (prompt 1.3): markeringarna analysen ska bemöta – alla röda och alla avgörande – med id:t som utkastets
       *  fält sparet hänvisar till. Kontrollen stoppar ett utkast som tappar en. */
      att_bemota: mina.filter(attBemota).map((m) => m.id),
      /** Mina frågor och teser om bolaget med Sparringpartnerns svar. */
      fragor_och_teser: fragor.map((q) => ({
        id: q.id,
        slag: q.slag,
        datum: q.datum.toISOString().slice(0, 10),
        text: q.text,
        ...(q.citat ? { citat: q.citat } : {}),
        oppen: q.oppen,
        ...(q.svar ? { svar: { status: q.svar.status, rubrik: q.svar.rubrik, fil: `sparring/${q.svar.fil.slice(0, 4)}/${q.svar.fil}.md` } } : {}),
      })),
      /** Mina anteckningar om bolaget, senaste först – texten, det jag färgat grönt och rött och mina öppna frågor. */
      anteckningar: await anteckningsunderlag(id),
      gillar_fil: existsSync(`gillar/${id}.md`) ? `gillar/${id}.md` : null,
      bolagslage_fil: existsSync(`bolagslage/${id}.md`) ? `bolagslage/${id}.md` : null,
      tes_fil: d.teser.find((t) => t.id === id || t.data.innehav_id === id)?.filePath ?? null,
      analyser: d.analyser.filter((a) => a.data.bolag_id === id).map((a) => analysfiler.get(a.id) ?? a.filePath ?? a.id),
      beslut: d.beslut.filter((b) => b.data.bolag_id === id).map((b) => b.id),
      moten: moten.filter((m) => m.data.bolag.includes(id)).map((m) => m.filePath ?? m.id),
      /** Mina DCF:er, målkurser och bedömningar om bolaget i dagboken – den senaste gäller. */
      dcf: d.dagbok.filter((q) => q.data.typ === 'dcf' && q.data.bolag.includes(id)).map((q) => q.filePath ?? q.id),
      malkurser: d.dagbok.filter((q) => (q.data.typ === 'malkurs' || q.data.typ === 'oversyn') && q.data.bolag.includes(id) && q.data.malkurs).map((q) => q.filePath ?? q.id),
      bedomningar: d.dagbok.filter((q) => q.data.typ === 'bedomning' && q.data.bolag.includes(id)).map((q) => q.filePath ?? q.id),
      dcf_granskning: existsSync(`dcf/granskning/${id}`) ? `dcf/granskning/${id}/` : null,
      /** Vad kursen prisar in – den omvända DCF:n med dagens kurs (src/lib/inprisat.ts), till avsnittet Vad kursen prisar in. */
      inprisat: await inprisat(id),
      /** Ett tidigare utkast eller en godkänd analys av bolaget – en ny omgång bygger på den. */
      tidigare: tidigare
        ? { utkast: tidigare.utkast.filePath ?? tidigare.utkast.id, status: tidigare.status, godkand: tidigare.godkand ? (tidigare.godkand.filePath ?? tidigare.godkand.id) : null }
        : null,
      sida: url.bolag(id),
    };
  };
  const ut = {
    prompt: String(pd.version ?? ''),
    per_dag: perDag,
    nasta: await Promise.all(
      ko.filter((r) => r.dcf.klar).slice(0, perDag).map(async (r) => ({
        ...(await rad(r.post.id, { fil: r.dom.filePath ?? r.dom.id, datum: iso(r.dom.data.datum) })),
        /** Inriktningen körningen skriver: neutral efter Gå vidare, salj (säljanalys) när jag avfärdat och bett om en. */
        inriktning: r.inriktning,
        /** Avfärdandet med mina ord – varför inte och vad som skulle väcka bolaget – när inriktningen är salj. */
        avfardad: r.inriktning === 'salj' ? { text: (r.dom.body ?? '').trim(), vaknar: r.dom.data.vaknar ?? null } : null,
      })),
    ),
    ko: ko.map((r) => r.post.id),
    /** Bolagen som väntar på min DCF: utkastet skrivs först när jag sparat en DCF för bolaget på
     *  sajten, så att Vad kursen prisar in räknas på mina antaganden. Länken öppnar DCF:n med basfallet ur studien. */
    vantar_dcf: ko
      .filter((r) => !r.dcf.klar)
      .map((r) => ({ id: r.post.id, namn: r.post.namn, inriktning: r.inriktning, dom: iso(r.dom.data.datum), skal: r.dcf.skal, dcf: r.dcf.href })),
    lista: await Promise.all(an.map((a) => rad(a.bolag, null))),
  };
  return new Response(JSON.stringify(ut, null, 2) + '\n', { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
