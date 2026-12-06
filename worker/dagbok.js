// Noterat – Workern: POST /api/dagbok: sparar ett inlägg som en ny fil i dagbok/ÅÅÅÅ/ – direkt i repot, eller genom
// bufferten (worker/buffert.js) för markeringar och kvittenser, som läggs i repot samlade.
// Ingången och vägvalet står i worker/index.js.

import { BESKED_NAMN, DATABANK_BESKED_NAMN, SPARRING_BESKED_NAMN, TEXT_BESKED_NAMN, stockholm, svar } from './gemensamt.js';
import { buffras, laggIBufferten, tomBufferten } from './buffert.js';
import { laggIRepot, skrivbegaran } from './github.js';
import { byggInlagg, fil, filnamn } from './inlagg.js';
import { svTal } from './inlaggsdelar.js';

export async function spara(req, env, url, ctx) {
  const beg = await skrivbegaran(req, env, url, 200_000);
  if (beg.fel) return beg.fel;
  return sparaInlagg(env, ctx, beg.in_);
}

/** Bygger och sparar ett dagboksinlägg ur ett redan kontrollerat anrop. */
export async function sparaInlagg(env, ctx, in_) {
  const tid = stockholm();
  const b = byggInlagg(in_ || {}, tid);
  if (b.fel) return svar(400, { fel: b.fel });

  const { id, sokvag } = filnamn(b.data, tid);
  const innehall = fil(b.data, b.kropp);
  const vad =
    b.data.typ === 'atgard'
      ? b.data.punkt
      : b.data.typ === 'veckoplan'
        ? b.data.vecka
        : b.data.typ === 'forslag'
          ? `${b.data.forslag} ${BESKED_NAMN[b.data.besked].toLowerCase()}`
          : b.data.typ === 'sparring'
            ? `${b.data.svar} ${SPARRING_BESKED_NAMN[b.data.besked].toLowerCase()}`
          : b.data.typ === 'rapport'
            ? `${b.data.rapport} ${SPARRING_BESKED_NAMN[b.data.besked].toLowerCase()}`
          : b.data.typ === 'markering'
            ? `${b.data.titel} (${b.data.markeringar.length})`
          : b.data.typ === 'sparat'
            ? b.data.borttagen
              ? `${b.data.sparat} borttaget`
              : b.data.titel
          : b.data.typ === 'text'
            ? `${b.data.avser} ${TEXT_BESKED_NAMN[b.data.besked].toLowerCase()}`
          : b.data.typ === 'databank'
            ? `${b.data.bolag[0]} ${DATABANK_BESKED_NAMN[b.data.besked].toLowerCase()}`
          : b.data.typ === 'malkurs'
            ? `${b.data.bolag[0]} ${svTal(b.data.malkurs, 2)} ${b.data.valuta}`
          : b.data.typ === 'anteckning'
            ? b.data.borttagen
              ? `${b.data.anteckning} borttagen`
              : `${(b.data.bolag || []).length ? `${b.data.bolag.join(', ')} – ` : ''}${b.data.titel}`
            : (b.data.bolag || []).join(', ');
  const rad = `Dagbok ${tid.dag} ${tid.klockslag}: ${b.data.typ}${vad ? ` ${vad}` : ''}`;
  // Markeringar och kvittenser går genom bufferten och läggs i repot samlade. Går bufferten inte att använda sparas
  // inlägget direkt, som förut.
  if (buffras(env, b.data.typ)) {
    const p = await laggIBufferten(env, ctx, { id, sokvag, typ: b.data.typ, innehall, rad });
    if (p) return svar(201, { id: p.id, sokvag: p.sokvag, klockslag: tid.klockslag, skriven: tid.iso, buffrad: true });
  }
  // Finns filen redan (två inlägg samma minut): nästa lediga nummer.
  for (let n = 1; n <= 5; n++) {
    const nid = n === 1 ? id : `${id}-${n}`;
    const nsokvag = n === 1 ? sokvag : sokvag.replace(/\.md$/, `-${n}.md`);
    const r = await laggIRepot(env, nsokvag, innehall, rad);
    if (r.status === 201) {
      // Det som väntar i bufferten följer med direkt, så att bygget som nu startar inte saknar något.
      if (env.BUFFERT && ctx && ctx.waitUntil) ctx.waitUntil(tomBufferten(env, new Date(), 'ett inlägg sparades direkt').catch((e) => console.log(`Bufferten: ${e && e.message}`)));
      // skriven: commitens egen tid (GitHubs). Sidornas kvittenser sparas med den, så att bygget av just den här commiten
      // inte döljer det som sparats – webbläsarens klocka låg alltid någon sekund efter commiten.
      const skriven = (r.j.commit && r.j.commit.committer && r.j.commit.committer.date) || tid.iso;
      return svar(201, { id: nid, sokvag: nsokvag, klockslag: tid.klockslag, skriven, commit: r.j.commit && r.j.commit.sha });
    }
    if (r.status === 422) continue;
    if (r.status === 401) return svar(502, { fel: 'GitHub godtog inte nyckeln – den kan ha gått ut.' });
    if (r.status === 403 || r.status === 404) return svar(502, { fel: 'GitHub-nyckeln får inte skriva i repot noterat (behörigheten Contents: Read and write).' });
    return svar(502, { fel: `GitHub svarade ${r.status}${r.j.message ? `: ${r.j.message}` : ''}.` });
  }
  return svar(409, { fel: 'Det fanns redan inlägg med samma tid – försök igen om en minut.' });
}
