// Driftfel som står kvar (bevakning/driftfel.yaml, agenten Driftvakten i Kvällsbevakningen, sedan 25 november 2026):
// det som hindrar en körning från att göra sitt jobb och har stått i dess luckor i minst tre körningar eller dagar.
// De öppna visas på Att göra, tills de är rättade. Listan räknas inte i kön – felen rättas i chatten, inte av
// mig på sajten.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import YAML from 'yaml';

export type Driftfel = { id: string; korning: string; text: string; behovs?: string; sedan: string; sedd: string; dagar: number };

const dag = (v: unknown): string => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? '').slice(0, 10));

/** De öppna driftfelen, äldst först. Går filen inte att läsa: inga. */
export function oppnaDriftfel(nu: Date = new Date()): Driftfel[] {
  try {
    const y = YAML.parse(readFileSync(join(process.cwd(), 'bevakning', 'driftfel.yaml'), 'utf-8')) as { fel?: Record<string, unknown>[] } | null;
    return (y?.fel ?? [])
      .filter((f) => f && f.status === 'oppen' && f.id && f.text)
      .map((f) => {
        const sedan = dag(f.sedan);
        const t = Date.parse(sedan);
        return {
          id: String(f.id),
          korning: String(f.korning ?? ''),
          text: String(f.text),
          ...(f.behovs ? { behovs: String(f.behovs) } : {}),
          sedan,
          sedd: dag(f.sedd),
          dagar: Number.isFinite(t) ? Math.max(0, Math.round((nu.getTime() - t) / 86_400_000)) : 0,
        };
      })
      .sort((a, b) => a.sedan.localeCompare(b.sedan));
  } catch {
    return [];
  }
}
