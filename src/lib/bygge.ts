// Byggets id: tiden då bygget började, samma för alla sidor i ett bygge (modulen läses en gång per bygge). Sidorna bär
// det i <body data-bygge> och /bygge.json säger vilket bygge som är ute nu – skiljer de sig har sajten byggts om sedan
// sidan öppnades (src/lib/nyttbygge.ts).
export const BYGGE = new Date().toISOString();

// Innehållets tid: när den commit som bygget utgår från gjordes – det senaste som finns med i bygget. Kvittenserna
// (<body data-byggd>) jämför med den och inte med klockan då bygget kördes: ett bygge tar några minuter och utgår från
// repot som det såg ut när det startade, så det jag sparat under tiden finns inte med fast bygget är "nyare". Med
// byggets klocka kom samma bolag då tillbaka i kön och fick ses över en gång till. Utan git
// (en uppackad kopia) gäller byggets tid, som förut.
import { execSync } from 'node:child_process';
function commitTid(): string {
  try {
    const t = Date.parse(execSync('git log -1 --format=%cI', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim());
    // Aldrig senare än bygget självt (en klocka som går fel).
    if (Number.isFinite(t)) return new Date(Math.min(t, Date.parse(BYGGE))).toISOString();
  } catch {
    /* ingen git i byggmiljön */
  }
  return BYGGE;
}
export const INNEHALL = commitTid();
