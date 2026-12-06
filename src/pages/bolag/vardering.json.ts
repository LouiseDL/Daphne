// Innehavens värderingstal per portfölj, för veckans portföljläge i morgonbriefen (scripts/portfoljlage.py, prompten
// prompter/morgonbrief.md, avsnittet Portföljen i grafer). Samma tal som graferna under tabellerna på Innehav ritar
// (src/components/Bolagsgrafer.astro) – Bloombergs ur screenfilen genom bbg(id) – så att briefen och sajten visar
// samma sak. Skriptet bygger sajten och läser dist/bolag/vardering.json.
import type { APIRoute } from 'astro';
import { data } from '../../lib/data';
import { bbg, bbgDag, finansEllerFastighet } from '../../lib/bloomberg';

const INDEX: [string, string][] = [['msci-world-netto-usd', 'MSCI World'], ['msci-acwi-netto-usd', 'MSCI ACWI']];

export const GET: APIRoute = async () => {
  const d = await data();
  const tal = (id: string) => {
    const b = bbg(id);
    return b
      ? { pe: b.pe, peMedian: b.peMedian, epsTillv: b.epsTillv, salesTillv: b.salesTillv, fcfYield: b.fcfYield, fcfSbc: b.fcfSbc, evebit: b.evebit, roicSnitt: b.roicSnitt, rev3m: b.rev3m, tr3m: b.tr3m, uppsida: b.uppsida }
      : null;
  };
  const portfoljer = d.portfoljer.map((p) => ({
    id: p.id,
    namn: p.data.namn,
    innehav: d.innehav
      .filter((i) => i.data.portfolj === p.id && !i.data.salt)
      .sort((a, b) => (b.data.vikt ?? -1) - (a.data.vikt ?? -1))
      .map((i) => ({ id: i.data.bolag_id, namn: i.data.bolag, vikt: typeof i.data.vikt === 'number' ? i.data.vikt : null, finans: finansEllerFastighet(i.data.bolag, i.data.sektor), tal: tal(i.data.bolag_id) })),
  }));
  const index = INDEX.map(([id, namn]) => ({ id, namn, tal: tal(id) })).filter((x) => x.tal);
  return new Response(JSON.stringify({ dag: bbgDag, portfoljer, index }, null, 1), { headers: { 'content-type': 'application/json' } });
};
