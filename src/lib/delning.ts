// Delningen med en annan sajt (sedan 6 december 2026): inställningen i delning.yaml, mina utskick i delat/ut/ (Workern,
// POST /api/dela), vad arbetsflödet Dela gjort med dem i delat/skickat.yaml och det andra skickat till mig i delat/in/
// (skrivet av den andras arbetsflöde). Läses vid bygget med node:fs. Detaljerna: docs/delning.md.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import YAML from 'yaml';

export type DelningsTyp = 'analys' | 'forstudie' | 'djupdykning' | 'onepager' | 'tanke';
export const TYPNAMN: Record<DelningsTyp, string> = {
  analys: 'Egen analys',
  forstudie: 'Förstudie',
  djupdykning: 'Djupdykning',
  onepager: 'One-pager',
  tanke: 'Tanke',
};

export type Installning = { med: string; repo: string; fran: string; adress: string; aktiv: boolean };
export type Utskick = { fil: string; typ: DelningsTyp; id?: string; titel?: string; text?: string; till: string; skriven: string; status?: string; orsak?: string };
export type Inkommet = { fil: string; typ: DelningsTyp; fran: string; titel: string; text?: string; lank?: string; delat: string };

const las = (p: string) => (existsSync(p) ? readFileSync(p, 'utf-8') : '');

export function installning(): Installning {
  const d = YAML.parse(las('delning.yaml')) ?? {};
  const med = String(d.med ?? '').trim();
  const repo = String(d.repo ?? '').trim();
  return { med, repo, fran: String(d.fran ?? '').trim(), adress: String(d.adress ?? '').trim(), aktiv: Boolean(med && /^[\w.-]+\/[\w.-]+$/.test(repo)) };
}

function yamlFiler(rot: string): string[] {
  if (!existsSync(rot)) return [];
  const ut: string[] = [];
  for (const n of readdirSync(rot, { withFileTypes: true })) {
    if (n.isDirectory()) ut.push(...yamlFiler(`${rot}/${n.name}`));
    else if (/\.ya?ml$/.test(n.name)) ut.push(`${rot}/${n.name}`);
  }
  return ut;
}

const tid = (x: unknown) => (x instanceof Date ? x.toISOString() : String(x ?? ''));

/** Mina utskick, nyast först, med arbetsflödets status (skickat, stoppat) när det kört. */
export function utskick(): Utskick[] {
  const skickat = (YAML.parse(las('delat/skickat.yaml')) ?? {}) as Record<string, { status?: string; orsak?: string }>;
  return yamlFiler('delat/ut')
    .map((f) => {
      const d = YAML.parse(las(f)) ?? {};
      const nyckel = f.replace(/^delat\/ut\//, '').replace(/\.ya?ml$/, '');
      return { fil: nyckel, ...d, skriven: tid(d.skriven), status: skickat[nyckel]?.status, orsak: skickat[nyckel]?.orsak } as Utskick;
    })
    .sort((a, b) => b.skriven.localeCompare(a.skriven));
}

/** Det senaste utskicket av en sak (typ och id) – för raden under knappen. */
export function senastDelad(typ: DelningsTyp, id: string): Utskick | null {
  return utskick().find((u) => u.typ === typ && u.id === id) ?? null;
}

/** Det som delats med mig, nyast först. */
export function inkorg(): Inkommet[] {
  return yamlFiler('delat/in')
    .map((f) => {
      const d = YAML.parse(las(f)) ?? {};
      return { fil: f, ...d, delat: tid(d.delat) } as Inkommet;
    })
    .sort((a, b) => b.delat.localeCompare(a.delat));
}
