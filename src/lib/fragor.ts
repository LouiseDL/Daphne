// Mina frågor och teser om ett bolag: kommentarerna till mina markeringar på alla sidor (förstudier, analyser, briefer
// och brev, rapportsäsongen – src/lib/markeringar.ts, där varje markering har sitt bolag), mina tankar i dagboken och
// anteckningarna jag bett Sparringpartnern pröva och frågorna i mina andra anteckningar (src/lib/anteckningskopplingar.ts),
// med Sparringpartnerns senaste svar på var och en (src/lib/sparring.ts). Bara det som har ord – rena färgmarkeringar
// räknas inte. Bolagssidan visar dem under Mina frågor och teser (FragorOchTeser.astro); öppet först (väntar på svar,
// eller ett öppet svar), sedan senaste först.
import { forBolag, markeringHref } from './markeringar';
import { senastePerAvser, type Svar } from './sparring';
import { dagbokFor, url } from './data';
import { moten, moteUrl } from './moten';
import { anteckningarFor } from './anteckningar';
import { anteckningsfragor } from './anteckningskopplingar';
import { baraForm } from './formen';

export type Fraga = {
  /** Markeringens id (mk-…) eller dagboksinläggets id. */
  id: string;
  datum: Date;
  /** mote: en fråga som stod kvar efter ett möte (fragor_kvar i moten/) – öppen tills jag skriver om den.
   *  anteckningsfraga: en rad som slutar med frågetecken i en anteckning – öppen tills jag stryker den eller bockar av
   *  den (sedan 17 november 2026). Sparringpartnern svarar inte på dem – de är mina att ta upp. */
  slag: 'kommentar' | 'tanke' | 'mote' | 'anteckning' | 'anteckningsfraga';
  /** Mina ord: kommentaren eller tanken. */
  text: string;
  /** Den markerade texten, kortad – bara för en kommentar. */
  citat?: string;
  kalla: { href: string; text: string };
  svar?: Svar;
  /** Väntar på svar, eller har ett öppet svar. */
  oppen: boolean;
};

const kort = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const SIDSLAG: [RegExp, string][] = [
  [/^\/forstudie\//, 'Förstudie'],
  [/^\/djupdykning\//, 'Djupdykning'],
  [/^\/analyser\//, 'Analys'],
  [/^\/ai-analyser\//, 'AI-analys'],
  [/^\/dag\//, 'Morgonbrief'],
  [/^\/vecka\//, 'Veckobrev'],
  [/^\/manad\//, 'Månadsbrev'],
  [/^\/rapportsasong\//, 'Rapportsäsongen'],
  [/^\/sparring\//, 'Sparring'],
  [/^\/moten\//, 'Möte'],
  [/^\/lasvart\//, 'Läsvärt'],
  [/^\/rapportlasning\//, 'Rapport'],
  [/^\/anteckningar\//, 'Anteckning'],
];
/** Var markeringen står, som en kort rad: "Förstudie: Amazon", "Morgonbrief måndag 2 november 2026". */
export function sidText(sida: string, titel: string): string {
  const slag = SIDSLAG.find(([r]) => r.test(sida))?.[1];
  const rest = titel.replace(/^(Förstudie|Analys|AI-analys|Möte|Rapport|Läsvärt): /, '');
  if (!slag) return rest;
  return rest.toLowerCase().startsWith(slag.toLowerCase()) ? rest : `${slag}: ${rest}`;
}

const cache = new Map<string, Fraga[]>();

/** Bolagets frågor och teser, öppna först och sedan senaste först. */
export async function fragorFor(bolagId: string): Promise<Fraga[]> {
  const c = cache.get(bolagId);
  if (c) return c;
  const svar = await senastePerAvser();
  const rader: Fraga[] = [];
  for (const m of await forBolag(bolagId)) {
    if (!m.kommentar) continue;
    // En kommentar som bara handlade om formen ("Bra graf") är ingen fråga om bolaget – den står i Formen (src/lib/formen.ts).
    if (!svar.get(m.id) && baraForm(m.id, m.andring)) continue;
    const s = svar.get(m.id);
    rader.push({
      id: m.id,
      datum: new Date(m.andrad),
      slag: 'kommentar',
      text: m.kommentar,
      citat: kort(m.citat, 140),
      kalla: { href: markeringHref(m), text: sidText(m.sida, m.titel) },
      svar: s,
      oppen: !s || s.status === 'oppen',
    });
  }
  for (const p of (await dagbokFor(bolagId)).filter((p) => p.data.typ === 'tanke')) {
    const text = (p.body ?? '').replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const s = svar.get(p.id);
    rader.push({ id: p.id, datum: p.data.datum, slag: 'tanke', text, kalla: { href: url.dagbok(p.id), text: 'Tanke i dagboken' }, svar: s, oppen: !s || s.status === 'oppen' });
  }
  // Mina anteckningar som jag bett Sparringpartnern pröva (sedan 16 november 2026, src/lib/anteckningar.ts): rubriken
  // och början av texten. Öppen tills den senaste versionen jag bett om att pröva har fått svar.
  for (const a of await anteckningarFor(bolagId)) {
    if (!a.provaInlagg && !a.svar.length) continue;
    const s = a.svar[a.svar.length - 1];
    rader.push({
      id: a.id,
      datum: a.datum,
      slag: 'anteckning',
      text: kort([a.titel, a.ren].filter(Boolean).join(' – '), 400),
      kalla: { href: a.href, text: `Anteckning: ${a.titel}` },
      svar: s,
      oppen: a.vantarPaSvar || !s || s.status === 'oppen',
    });
  }
  // Frågorna i mina andra anteckningar om bolaget: raderna som slutar med frågetecken (inte i bolagsmötena och inte i
  // det jag bett Sparringpartnern pröva – src/lib/anteckningskopplingar.ts). Länken går till raden i anteckningen.
  for (const f of await anteckningsfragor(bolagId))
    rader.push({ id: f.id, datum: f.datum, slag: 'anteckningsfraga', text: f.text, kalla: { href: f.href, text: `Anteckning: ${f.anteckning.titel}` }, oppen: f.oppen });
  // Frågorna som stod kvar efter mötena om bolaget (Sparringpartnern svarar inte på dem – de är mina att ta upp).
  for (const m of (await moten()).filter((x) => x.data.bolag.includes(bolagId))) {
    m.data.fragor_kvar.forEach((f, i) =>
      rader.push({ id: `${m.id}-f${i + 1}`, datum: m.data.datum, slag: 'mote', text: f, kalla: { href: moteUrl(m.id), text: `Möte: ${m.data.titel}` }, oppen: true }),
    );
  }
  rader.sort((a, b) => Number(b.oppen) - Number(a.oppen) || b.datum.getTime() - a.datum.getTime());
  cache.set(bolagId, rader);
  return rader;
}
