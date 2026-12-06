// Övertygelse och risk/reward i anteckningarna (sedan 17 november 2026): när jag skriver om ett innehav ändrar jag min
// bedömning i samma ruta (raden under bolagen, src/lib/bedomningsrad.ts), och den sparas som en bedömning i dagboken
// (typ bedomning) – samma som skrivsidans, så att Portföljkonstruktion, bolagssidan, Möjligheter, simuleringen och kön
// Bedömningar räknar med den när sajten byggts om.
//
// Här är det rutan behöver, per bolag som ägs: platserna där bedömningen skrivs (portföljen – PA för ett bolag som
// PA-Mini ärver bedömningen för, bedomsPlats i src/lib/konstruktion.ts), det som gäller nu och var det kommer ifrån –
// och korgen, värdedrivarna och faktorerna ur min senaste bedömning, som följer med den nya så att de står kvar
// (bara mina egna: Claudes utkast följer inte med). Sidan /anteckningar/bedomningar.json.
import { konstruktion, bedomsPlats, type Kalla, type Rad } from './konstruktion';
import { OVERTYGELSE_ANKARE, RISK_REWARD_ANKARE } from './data';

export type Bedomningsplats = {
  /** Portföljen bedömningen skrivs i. */
  pf: string;
  /** Portföljerna den gäller för: den egna först, sedan de som ärver den ("PA och PA-Mini"). */
  namn: string;
  ov: number | null;
  rr: number | null;
  /** Var det som gäller nu kommer ifrån: "från bedömning 31 okt", "övertygelse från köp 4 aug" – den senaste av de två,
   *  och båda i kallaTitel när de kommer från olika affärer eller bedömningar. */
  kalla: string | null;
  kallaTitel?: string;
  korg?: string;
  vd?: string[];
  fk?: string[];
};
export type Bedomningsdata = {
  /** Ankarna för 1–5 (samma som skrivsidans), som förklaring på knapparna. */
  ankare: { ov: Record<number, string>; rr: Record<number, string> };
  bolag: Record<string, Bedomningsplats[]>;
};

const forsta = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const lista = (namn: string[]) => (namn.length > 1 ? `${namn.slice(0, -1).join(', ')} och ${namn[namn.length - 1]}` : (namn[0] ?? ''));

/** Var övertygelsen och risk/reward kommer ifrån, i raden: den senaste källan, och båda i titeln när de skiljer sig. */
function kallText(ov: Kalla | null, rr: Kalla | null): { kalla: string | null; kallaTitel?: string } {
  if (!ov && !rr) return { kalla: null };
  if (!rr) return { kalla: `övertygelse från ${forsta(ov!.text)}` };
  if (!ov) return { kalla: `risk/reward från ${forsta(rr.text)}` };
  if (ov.id === rr.id) return { kalla: `från ${forsta(ov.text)}` };
  const nyast = ov.datum.getTime() >= rr.datum.getTime() ? ov : rr;
  return { kalla: `från ${forsta(nyast.text)}`, kallaTitel: `Övertygelse från ${forsta(ov.text)}, risk/reward från ${forsta(rr.text)}` };
}

let cache: Promise<Bedomningsdata> | null = null;
export function bedomningsplatser(): Promise<Bedomningsdata> {
  if (!cache) cache = rakna();
  return cache;
}

async function rakna(): Promise<Bedomningsdata> {
  const K = await konstruktion();
  // Bolaget → platsen → raderna (en per portfölj som bedömningen gäller för).
  const grupper = new Map<string, Map<string, { r: Rad; namn: string }[]>>();
  for (const p of K.portfoljer)
    for (const r of p.rader) {
      const pf = bedomsPlats(r);
      const perBolag = grupper.get(r.id) ?? new Map<string, { r: Rad; namn: string }[]>();
      grupper.set(r.id, perBolag);
      const rader = perBolag.get(pf) ?? [];
      perBolag.set(pf, rader);
      rader.push({ r, namn: p.portfolj.data.namn });
    }
  const bolag: Record<string, Bedomningsplats[]> = {};
  for (const [id, perBolag] of [...grupper.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    bolag[id] = [...perBolag.entries()].map(([pf, rader]) => {
      const hem = rader.find((x) => x.r.portfolj === pf) ?? rader[0];
      const r = hem.r;
      const bed = r.bedomning;
      // Korgen, värdedrivarna och faktorerna står kvar: den nya bedömningen får dem som gäller nu, när de är mina.
      const harTaggar = Boolean(bed && (bed.data.korg || bed.data.vardedrivare.length || bed.data.faktorer.length));
      const { kalla, kallaTitel } = kallText(r.overtygelseKalla, r.riskRewardKalla);
      return {
        pf,
        namn: lista([hem, ...rader.filter((x) => x !== hem)].map((x) => x.namn)),
        ov: r.overtygelse,
        rr: r.riskReward,
        kalla,
        ...(kallaTitel ? { kallaTitel } : {}),
        ...(harTaggar && bed!.data.korg ? { korg: bed!.data.korg } : {}),
        ...(harTaggar && r.vardedrivare.length ? { vd: r.vardedrivare } : {}),
        ...(harTaggar && bed!.data.faktorer.length ? { fk: bed!.data.faktorer } : {}),
      };
    });
  }
  return { ankare: { ov: OVERTYGELSE_ANKARE, rr: RISK_REWARD_ANKARE }, bolag };
}
