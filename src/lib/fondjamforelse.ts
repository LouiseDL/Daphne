// Fondjämförelsen (sedan 6 december 2026): de tre fonderna sida vid sida – hur mycket de överlappar, vilka bolag som
// står i alla, vilka som bara finns i en, och var de skiljer sig mot jämförelseindexet. Räknas vid bygget ur
// portföljfilerna (portfolj/*.yaml) och indexvikterna på bevakningslistan (bevakningslista/lista.yaml, index:).
// Inget skrivs. Bara de innehav som har en vikt räknas in i talen; ett innehav utan vikt räknas som ägt. Detaljerna:
// docs/sajten.md, Fondjämförelsen.
import { existsSync, readFileSync } from 'node:fs';
import YAML from 'yaml';
import { data } from './data';

export type Fond = { id: string; namn: string; index: string; per: string; tackning: number; antal: number };
export type Rad = { id: string; namn: string; vikter: Record<string, number | null>; antal: number; snitt: number | null };
export type Par = { a: string; b: string; overlapp: number; gemensamma: number };
export type IndexRad = { id: string; namn: string; indexvikt: number; vikter: Record<string, number | null> };
export type Jamforelse = {
  fonder: Fond[];
  rader: Rad[];
  par: Par[];
  iAlla: Rad[];
  baraI: Record<string, Rad[]>;
  index: { namn: string; per: string; kalla: string; rader: IndexRad[] } | null;
};

const dag = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? ''));

function indexvikter(namn: string): { namn: string; per: string; kalla: string; vikter: Record<string, number> } | null {
  if (!existsSync('bevakningslista/lista.yaml')) return null;
  const l = YAML.parse(readFileSync('bevakningslista/lista.yaml', 'utf-8')) ?? {};
  const alla = (l.index ?? {}) as Record<string, { namn?: string; per?: unknown; kalla?: string; vikter?: Record<string, number> }>;
  const hit = Object.values(alla).find((x) => (x.namn ?? '').toLowerCase() === namn.toLowerCase()) ?? Object.values(alla)[0];
  if (!hit?.vikter) return null;
  return { namn: hit.namn ?? namn, per: dag(hit.per), kalla: hit.kalla ?? '', vikter: hit.vikter };
}

export async function fondjamforelse(): Promise<Jamforelse> {
  const d = await data();
  const pf = d.portfoljer.filter((p) => !(p.data as any).avslutad);
  const innehav = d.innehav.filter((i) => !i.data.salt);
  const fonder: Fond[] = pf.map((p) => {
    const mina = innehav.filter((i) => i.data.portfolj === p.id);
    const tackning = mina.reduce((s, i) => s + (typeof i.data.vikt === 'number' ? i.data.vikt : 0), 0);
    return { id: p.id, namn: p.data.namn, index: String((p.data as any).index ?? ''), per: dag((p.data as any).per), tackning, antal: mina.length };
  });

  const bolag = new Map<string, Rad>();
  for (const i of innehav) {
    const r = bolag.get(i.data.bolag_id) ?? { id: i.data.bolag_id, namn: i.data.bolag, vikter: {}, antal: 0, snitt: null };
    r.vikter[i.data.portfolj] = typeof i.data.vikt === 'number' ? i.data.vikt : null;
    bolag.set(i.data.bolag_id, r);
  }
  const rader = [...bolag.values()].map((r) => {
    const v = fonder.map((f) => r.vikter[f.id]).filter((x): x is number => typeof x === 'number');
    return { ...r, antal: fonder.filter((f) => f.id in r.vikter).length, snitt: v.length ? v.reduce((s, x) => s + x, 0) / fonder.length : null };
  });
  rader.sort((a, b) => b.antal - a.antal || (b.snitt ?? 0) - (a.snitt ?? 0) || a.namn.localeCompare(b.namn, 'sv'));

  const par: Par[] = [];
  for (let x = 0; x < fonder.length; x++)
    for (let y = x + 1; y < fonder.length; y++) {
      const a = fonder[x].id;
      const b = fonder[y].id;
      let overlapp = 0;
      let gemensamma = 0;
      for (const r of rader) {
        if (!(a in r.vikter) || !(b in r.vikter)) continue;
        gemensamma++;
        const va = r.vikter[a];
        const vb = r.vikter[b];
        if (typeof va === 'number' && typeof vb === 'number') overlapp += Math.min(va, vb);
      }
      par.push({ a, b, overlapp, gemensamma });
    }

  const iAlla = fonder.length > 1 ? rader.filter((r) => r.antal === fonder.length) : [];
  const baraI: Record<string, Rad[]> = {};
  for (const f of fonder) baraI[f.id] = rader.filter((r) => r.antal === 1 && f.id in r.vikter);

  const indexNamn = fonder.find((f) => f.index)?.index ?? '';
  const iv = indexNamn ? indexvikter(indexNamn) : null;
  const index = iv
    ? {
        namn: iv.namn,
        per: iv.per,
        kalla: iv.kalla,
        rader: Object.entries(iv.vikter)
          .map(([id, vikt]) => ({
            id,
            namn: bolag.get(id)?.namn ?? id.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()),
            indexvikt: vikt,
            vikter: Object.fromEntries(fonder.map((f) => [f.id, bolag.get(id)?.vikter[f.id] ?? (bolag.get(id) && f.id in (bolag.get(id)?.vikter ?? {}) ? null : 0)])),
          }))
          .sort((a, b) => b.indexvikt - a.indexvikt),
      }
    : null;

  return { fonder, rader, par, iAlla, baraI, index };
}
