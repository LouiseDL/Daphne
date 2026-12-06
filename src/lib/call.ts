// Rapportcallet: var och när jag lyssnar på bolagets telefonkonferens eller webcast – live och i efterhand.
// Tre källor, lagda ihop per rapport:
//   • raden i rapportkalendern (bevakning/rapporter.yaml): call_tid, call_datum, call_lank – det bolaget angett för
//     just den rapporten (agenten Rapportkalendern fyller i dem);
//   • bolagets sida hos Quartr (bevakning/quartr.yaml) – gäller bolagets alla rapporter, också i mobilappen;
//   • bolagets IR-sida (bevakning/kallor/rapporter.yaml, första adressen under ir utan platshållare) – där webcasten
//     och reprisen ligger när raden inte har en egen länk.
// Tabellen Rapporter, Rapportkalendern och kalenderfilerna läser härifrån (src/components/CallTagg.astro).
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import YAML from 'yaml';

export type Call = {
  /** Klockslaget i svensk tid, 'HH.MM', när bolaget angett det. */
  tid: string | null;
  /** Callets dag (ISO) när den är en annan än rapportdagen. */
  datum: string | null;
  /** Bolagets webcast för just den här rapporten. */
  lank: string | null;
  /** Bolagets sida hos Quartr. */
  quartr: string | null;
  /** Bolagets IR-sida. */
  ir: string | null;
};

function las(fil: string): Record<string, unknown> {
  const p = join(process.cwd(), fil);
  if (!existsSync(p)) return {};
  return (YAML.parse(readFileSync(p, 'utf8'))?.bolag ?? {}) as Record<string, unknown>;
}
let quartr: Record<string, unknown> | null = null;
let kallor: Record<string, unknown> | null = null;

/** Bolagets sida hos Quartr och dess IR-sida. */
export function callLankar(bolag: string): { quartr: string | null; ir: string | null } {
  quartr ??= las('bevakning/quartr.yaml');
  kallor ??= las('bevakning/kallor/rapporter.yaml');
  const q = quartr[bolag];
  const ir = ((kallor[bolag] as { ir?: unknown } | undefined)?.ir as unknown[] | undefined)?.find((u) => typeof u === 'string' && /^https:\/\//.test(u) && !u.includes('{'));
  return { quartr: typeof q === 'string' ? q : null, ir: typeof ir === 'string' ? ir : null };
}

type Kalenderrad = { datum: Date; call_tid?: string; call_datum?: Date; call_lank?: string };

/** Rapportens call: kalenderradens uppgifter och bolagets länkar. Null när ingenting är känt. */
export function callAv(bolag: string, k?: Kalenderrad): Call | null {
  const l = callLankar(bolag);
  const dag = k?.call_datum ? k.call_datum.toISOString().slice(0, 10) : null;
  const c: Call = { tid: k?.call_tid ?? null, datum: dag && k && dag !== k.datum.toISOString().slice(0, 10) ? dag : null, lank: k?.call_lank ?? null, ...l };
  return c.tid || c.lank || c.quartr || c.ir ? c : null;
}

/** Länkarna som text i en kalenderhändelse: "Webcast: … Quartr: …". */
export function callLankText(c: Call | null): string {
  if (!c) return '';
  const webb = c.lank ?? c.ir;
  return [webb ? `${c.lank ? 'Webcast' : 'Bolagets IR-sida'}: ${webb}` : '', c.quartr ? `Quartr: ${c.quartr}` : ''].filter(Boolean).join(' · ');
}
