// Sajtens uppgifter ur sajt.yaml i repots rot: namnet, ägaren, adressen och mottot. Läses vid bygget.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import YAML from 'yaml';

type Sajt = { namn: string; agare: string; adress: string; epost: string; github: string; motto: string[]; drive: Record<string, string> };

let fil: Partial<Sajt> = {};
try {
  fil = YAML.parse(readFileSync(join(process.cwd(), 'sajt.yaml'), 'utf-8')) ?? {};
} catch {
  fil = {};
}

export const SAJTEN: Sajt = {
  namn: fil.namn || 'Noterat',
  agare: fil.agare || '',
  adress: (fil.adress || 'https://noterat.example.se').replace(/\/+$/, ''),
  epost: fil.epost || '',
  github: fil.github || '',
  motto: Array.isArray(fil.motto) ? fil.motto : [],
  drive: (fil.drive && typeof fil.drive === 'object' ? fil.drive : {}) as Record<string, string>,
};
/** Sajtens adress utan / sist – för länkar som ska fungera utanför sajten (PDF, kalender, mail). */
export const SAJT = SAJTEN.adress;
/** Värdnamnet (för UID:n i kalenderfilerna). */
export const VARD = (() => {
  try {
    return new URL(SAJT).host;
  } catch {
    return 'noterat.example.se';
  }
})();
