// Signalernas värde: ledde en agents signal till något jag gjorde? Räknas vid bygget ur signalerna
// (bevakning/signaler/), dagboken och Beslutsloggen; fönstren och tröskeln för märket står i bevakning/regler.yaml
// (signalvarde). Sidan Agenter visar en rad per agent, sidan Bevakning vad varje signal ledde till.
//
// Direkt verkan: en översyn som svarar på just signalen (fältet signal = signalens id – knappen Följ upp på signalen
// eller påminnelsen). Det enda säkra.
// Sannolik verkan: något i samma bolag inom fönstret efter signalen (från och med signalens dag) –
//   en översyn, en målkurs (satt direkt, eller i en DCF eller bedömning), ett besked på ett förslag i Tes-banken,
//   en åtgärd på signalens tespunkt (utan tespunkt: på en punkt i bolaget), ett inlägg om bolaget på analyslistan
//   (för bolag utanför portföljerna) eller en affär i Beslutsloggen.
//   Affärerna som signalen själv gäller (avser, avser_ocksa – Djävulens advokats beslut) räknas inte, och inte
//   heller deras speglingar i en annan portfölj. Dagboksinläggen räknas från dagen de skrevs (svensk tid), affärerna
//   från affärsdagen.
// Läst: jag har markerat signalens text där den står (morgonbriefen återger den) eller sparat den – en markering
//   vars citat står i signalens text, eller något sparat på /bevakning/ med signalens id som ankare. Räknas skilt
//   och är ingen verkan.
import { getCollection, type CollectionEntry } from 'astro:content';
import { data, dagStart, plusDagar, idag, dagarMellan } from './data';

type Signal = CollectionEntry<'signaler'>;
type Post = CollectionEntry<'dagbok'>;

export type VerkanTyp = 'oversyn' | 'malkurs' | 'forslag' | 'atgard' | 'analyslista' | 'affar';
export const VERKAN_NAMN: Record<VerkanTyp, string> = {
  oversyn: 'översyn',
  malkurs: 'målkurs',
  forslag: 'besked på förslag',
  atgard: 'åtgärd',
  analyslista: 'analyslistan',
  affar: 'affär',
};

export interface Verkan {
  typ: VerkanTyp;
  dag: Date;
  /** Inläggets id i dagboken, eller affärens id i Beslutsloggen. */
  id: string;
  href: string;
}

export interface SignalVerkan {
  signal: Signal;
  /** Översynerna som svarar på just den här signalen. */
  direkt: Verkan[];
  /** Det som hänt i bolaget inom fönstret – utom de direkta översynerna. */
  sannolik: Verkan[];
  /** Markeringar eller sparat som visar att jag läst signalen. */
  last: boolean;
}

export type Niva = 'agera' | 'bevaka' | 'info' | 'utan';
export type Marke = 'ger' | 'sallan' | 'ny' | 'fa';

export interface Andelar {
  antal: number;
  direkt: number;
  /** Sannolik men inte direkt – så att direkt och sannolik aldrig räknas två gånger. */
  sannolik: number;
  last: number;
}

export interface AgentVarde extends Andelar {
  agent: string;
  forsta: Date;
  senaste: Date;
  /** Dagar sedan agentens första signal. */
  alder: number;
  perNiva: Record<Niva, Andelar>;
  dagar30: Andelar;
  dagar90: Andelar;
  marke: Marke;
}

export interface SignalvardeRegler {
  fonster: Record<'oversyn' | 'malkurs' | 'forslag' | 'atgard' | 'analyslista' | 'beslut', number>;
  ny_dagar: number;
  min_signaler: number;
  andel_direkt: number;
}

/** Fönstren och tröskeln i bevakning/regler.yaml (signalvarde), med standardvärden för det som saknas. */
export async function signalvardeRegler(): Promise<SignalvardeRegler> {
  const r = ((await getCollection('regler'))[0]?.data as Record<string, any> | undefined)?.signalvarde ?? {};
  const n = (v: unknown, standard: number) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : standard);
  const f = r.fonster ?? {};
  return {
    fonster: { oversyn: n(f.oversyn, 7), malkurs: n(f.malkurs, 7), forslag: n(f.forslag, 7), atgard: n(f.atgard, 7), analyslista: n(f.analyslista, 7), beslut: n(f.beslut, 14) },
    ny_dagar: n(r.ny_dagar, 14),
    min_signaler: n(r.min_signaler, 8),
    andel_direkt: n(r.andel_direkt, 20),
  };
}

/** Dagen ett inlägg skrevs, i svensk tid (UTC-midnatt som resten av sajten). */
const skrivenDag = (p: Post) => {
  const s = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit' }).format(p.data.skriven);
  return new Date(s + 'T00:00:00Z');
};
const normal = (s: string) => s.replace(/[*_`”"'’]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

/** Nivån på den gemensamma skalan; äldre signaler utan nivå: viktig = agera, annars utan nivå (som på sidan Agenter). */
export const nivaAv = (s: Signal): Niva => s.data.niva ?? (s.data.viktig ? 'agera' : 'utan');

let cache: { verkan: Map<string, SignalVerkan>; agenter: AgentVarde[]; regler: SignalvardeRegler } | null = null;

export async function signalvarde() {
  if (cache) return cache;
  const regler = await signalvardeRegler();
  const { dagbok, beslut } = await data();
  const signaler = (await getCollection('signaler')).sort((a, b) => a.data.datum.getTime() - b.data.datum.getTime() || a.id.localeCompare(b.id));
  const F = regler.fonster;

  const oversyner = dagbok.filter((p) => p.data.typ === 'oversyn');
  const malkurser = dagbok.filter((p) => p.data.typ === 'malkurs' || ((p.data.typ === 'dcf' || p.data.typ === 'bedomning') && p.data.malkurs != null));
  const beskeden = dagbok.filter((p) => p.data.typ === 'forslag' && p.data.besked && p.data.besked !== 'angrat');
  const atgarder = dagbok.filter((p) => p.data.typ === 'atgard');
  // Analyslistan: ett bolag lagt på listan, till djupanalysen, avfärdat eller investerat – med mina ord, inte en flytt,
  // ett klick (snabb) eller en radering.
  const analyslistan = dagbok.filter((p) => p.data.typ === 'pipeline' && !p.data.flytt && !p.data.snabb && p.data.steg !== 'raderad');
  const affarer = beslut.filter((b) => !b.data.hedge);
  // Läst: markeringarnas citat (minst 30 tecken – kortare träffar av en slump) och det sparade på /bevakning/.
  const citat: { text: string; dag: Date }[] = [];
  for (const p of dagbok.filter((x) => x.data.typ === 'markering'))
    for (const m of (p.data.markeringar ?? []) as { citat?: string; borttagen?: boolean }[])
      if (!m.borttagen && m.citat && normal(m.citat).length >= 30) citat.push({ text: normal(m.citat).slice(0, 120), dag: skrivenDag(p) });
  const sparadeAnkare = new Set(
    dagbok.filter((p) => p.data.typ === 'sparat' && !p.data.borttagen && String(p.data.sida ?? '').startsWith('/bevakning')).map((p) => p.data.ankare),
  );

  const verkan = new Map<string, SignalVerkan>();
  for (const s of signaler) {
    const dag = dagStart(s.data.datum);
    const inom = (x: Date, n: number) => x >= dag && x <= plusDagar(dag, n);
    const iBolaget = (p: Post) => p.data.bolag.includes(s.data.bolag);
    const dagboksVerkan = (typ: VerkanTyp, p: Post): Verkan => ({ typ, dag: skrivenDag(p), id: p.id, href: `/dagbok/#${p.id}` });

    const direkt = oversyner.filter((p) => p.data.signal === s.id).map((p) => dagboksVerkan('oversyn', p));
    const direktaId = new Set(direkt.map((v) => v.id));
    const sannolik: Verkan[] = [
      ...oversyner.filter((p) => !direktaId.has(p.id) && iBolaget(p) && inom(skrivenDag(p), F.oversyn)).map((p) => dagboksVerkan('oversyn', p)),
      ...malkurser.filter((p) => iBolaget(p) && inom(skrivenDag(p), F.malkurs)).map((p) => dagboksVerkan('malkurs', p)),
      ...beskeden.filter((p) => iBolaget(p) && inom(skrivenDag(p), F.forslag)).map((p) => dagboksVerkan('forslag', p)),
      ...atgarder
        .filter((p) => (s.data.tespunkt ? p.data.punkt === s.data.tespunkt : iBolaget(p)) && inom(skrivenDag(p), F.atgard))
        .map((p) => dagboksVerkan('atgard', p)),
      ...analyslistan.filter((p) => iBolaget(p) && inom(skrivenDag(p), F.analyslista)).map((p) => dagboksVerkan('analyslista', p)),
    ];
    // Affärerna signalen själv gäller räknas inte – inte heller deras speglingar i en annan portfölj.
    const egna = new Set([s.data.avser, ...(s.data.avser_ocksa ?? [])].filter(Boolean));
    const egnaAffarer = new Set(affarer.filter((b) => b.data.dagbok && egna.has(b.data.dagbok)).map((b) => b.id));
    for (const b of affarer) {
      if (b.data.bolag_id !== s.data.bolag || !inom(dagStart(b.data.datum), F.beslut)) continue;
      if (egnaAffarer.has(b.id) || (b.data.speglar && egnaAffarer.has(b.data.speglar))) continue;
      sannolik.push({ typ: 'affar', dag: dagStart(b.data.datum), id: b.id, href: `/beslut/#${b.id}` });
    }
    sannolik.sort((a, b) => a.dag.getTime() - b.dag.getTime());

    const signalText = normal(`${s.data.rubrik} ${s.data.text ?? ''}`);
    const last = sparadeAnkare.has(s.id) || citat.some((c) => c.dag >= dag && signalText.includes(c.text));
    verkan.set(s.id, { signal: s, direkt, sannolik, last });
  }

  // Per agent.
  const nu = idag();
  const raknaUt = (lista: SignalVerkan[]): Andelar => ({
    antal: lista.length,
    direkt: lista.filter((v) => v.direkt.length > 0).length,
    sannolik: lista.filter((v) => v.direkt.length === 0 && v.sannolik.length > 0).length,
    last: lista.filter((v) => v.last).length,
  });
  const perAgent = new Map<string, SignalVerkan[]>();
  for (const v of verkan.values()) perAgent.set(v.signal.data.agent, [...(perAgent.get(v.signal.data.agent) ?? []), v]);
  const agenter: AgentVarde[] = [...perAgent].map(([agent, lista]) => {
    const forsta = dagStart(lista[0].signal.data.datum);
    const senaste = dagStart(lista.at(-1)!.signal.data.datum);
    const alder = dagarMellan(forsta, nu);
    const sedan = (n: number) => lista.filter((v) => dagStart(v.signal.data.datum) >= plusDagar(nu, -n));
    const totalt = raknaUt(lista);
    const marke: Marke =
      alder < regler.ny_dagar
        ? 'ny'
        : totalt.antal >= regler.min_signaler && (100 * totalt.direkt) / totalt.antal < regler.andel_direkt
          ? 'sallan'
          : (100 * totalt.direkt) / totalt.antal >= regler.andel_direkt
            ? 'ger'
            : 'fa';
    return {
      agent,
      ...totalt,
      forsta,
      senaste,
      alder,
      perNiva: {
        agera: raknaUt(lista.filter((v) => nivaAv(v.signal) === 'agera')),
        bevaka: raknaUt(lista.filter((v) => nivaAv(v.signal) === 'bevaka')),
        info: raknaUt(lista.filter((v) => nivaAv(v.signal) === 'info')),
        utan: raknaUt(lista.filter((v) => nivaAv(v.signal) === 'utan')),
      },
      dagar30: raknaUt(sedan(30)),
      dagar90: raknaUt(sedan(90)),
      marke,
    };
  });
  agenter.sort((a, b) => b.antal - a.antal || a.agent.localeCompare(b.agent, 'sv'));
  cache = { verkan, agenter, regler };
  return cache;
}

/** Procent, avrundat – "–" när det inte finns något att räkna på. */
export const procent = (del: number, av: number) => (av > 0 ? `${Math.round((100 * del) / av)} %` : '–');
