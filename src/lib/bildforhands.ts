// Bilderna jag nyss klistrat in. Workern sparar filen i repot direkt, men sajten har den först
// när den byggts om – flera minuter senare när jag sparar ofta, eftersom varje sparning bygger om sajten. Tills dess
// visas bilden ur webbläsaren: i redigeraren (src/lib/redigerare.ts, bildens vy), i texten som visas direkt efter att
// anteckningen sparats (kvittensen – src/lib/anteckna.ts och src/lib/bok.ts) och i analysen (src/lib/analysruta.ts).
//
// Sedan 18 november 2026 (Eric: bilderna blev grå rutor medan jag skrev) sparas bilden också i webbläsarens databas
// (IndexedDB, noterat-bilder) när den laddats upp (src/lib/dagboksbilder.ts, laddaUpp) – så att den syns också efter en
// omladdning, i en annan flik och när jag kommer tillbaka till sidan, på den dator eller mobil där jag klistrade in den.
// Bilderna står där i tre dagar (högst 80), sedan har sajten dem för länge sedan. På en annan enhet står rutan *Bilden
// syns när sajten byggts om* tills sajten har filen, och bilden provas igen var 15:e sekund i upp till 40 minuter.

/** Sökvägen på sajten → bilden i webbläsaren (blob:). */
const forhands = new Map<string, string>();
export const minnsBild = (sokvag: string, url: string): void => {
  forhands.set(sokvag, url);
};
export const forhandsBild = (sokvag: string): string | undefined => forhands.get(sokvag);
/** En bild sajten bör få när den byggts om – dagbokens egna. */
export const nyBild = (src: string): boolean => /^\/bilder\/dagbok\//.test(src);

const VANTA = 15000;
const FORSOK = 160;

// ---------------------------------------------------------------- Bilderna i webbläsarens databas

const DB_NAMN = 'noterat-bilder';
const FORRAD = 'bilder';
const DAGAR = 3;
const MAX_ANTAL = 80;
type Post = { sokvag: string; blob: Blob; tid: number };

let db: Promise<IDBDatabase | null> | null = null;
function databasen(): Promise<IDBDatabase | null> {
  if (db) return db;
  db = new Promise((ok) => {
    try {
      const r = indexedDB.open(DB_NAMN, 1);
      r.onupgradeneeded = () => {
        if (!r.result.objectStoreNames.contains(FORRAD)) r.result.createObjectStore(FORRAD, { keyPath: 'sokvag' });
      };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ok(null);
      r.onblocked = () => ok(null);
    } catch {
      // Privat läge eller en webbläsare utan databas: bilden syns bara på sidan som är öppen.
      ok(null);
    }
  });
  return db;
}

/** Bilden jag nyss laddat upp: den syns direkt och sparas i webbläsaren tills sajten har den. */
export async function sparaBildLokalt(sokvag: string, blob: Blob): Promise<void> {
  if (!nyBild(sokvag)) return;
  if (!forhands.has(sokvag)) forhands.set(sokvag, URL.createObjectURL(blob));
  const d = await databasen();
  if (!d) return;
  try {
    d.transaction(FORRAD, 'readwrite').objectStore(FORRAD).put({ sokvag, blob, tid: Date.now() });
  } catch {
    /* fullt eller otillgängligt: bilden syns ändå på sidan som är öppen */
  }
}

let inlast: Promise<void> | null = null;
/** Läser in bilderna som sparats i webbläsaren de senaste dagarna, rensar de äldre och säger till bildernas vyer
 *  (händelsen bilder:lokala) – en gång per sida. */
export function lasBilderLokalt(): Promise<void> {
  if (inlast) return inlast;
  inlast = (async () => {
    const d = await databasen();
    if (!d) return;
    const poster = await new Promise<Post[]>((ok) => {
      try {
        const r = d.transaction(FORRAD, 'readonly').objectStore(FORRAD).getAll();
        r.onsuccess = () => ok((r.result as Post[]) ?? []);
        r.onerror = () => ok([]);
      } catch {
        ok([]);
      }
    });
    const grans = Date.now() - DAGAR * 86400000;
    const behall = poster
      .filter((p) => p && p.blob && p.tid >= grans)
      .sort((a, b) => b.tid - a.tid)
      .slice(0, MAX_ANTAL);
    const bort = poster.filter((p) => !behall.includes(p));
    if (bort.length)
      try {
        const f = d.transaction(FORRAD, 'readwrite').objectStore(FORRAD);
        for (const p of bort) f.delete(p.sokvag);
      } catch {
        /* rensas nästa gång */
      }
    let nya = 0;
    for (const p of behall)
      if (!forhands.has(p.sokvag)) {
        forhands.set(p.sokvag, URL.createObjectURL(p.blob));
        nya++;
      }
    if (nya) document.dispatchEvent(new CustomEvent('bilder:lokala'));
  })();
  return inlast;
}

// Direkt när sidan laddas – innan redigeraren och texten behöver bilderna.
if (typeof window !== 'undefined' && typeof indexedDB !== 'undefined') void lasBilderLokalt();

// ---------------------------------------------------------------- Bilderna i texten

let bevakar = false;
/** Bilderna i anteckningarnas text (.an-text, inte redigeraren, som har sin egen vy): en som inte gick att visa visas
 *  ur webbläsaren om jag klistrat in den här, annars provas den igen om en stund. */
export function bevakaBilder(): void {
  if (bevakar) return;
  bevakar = true;
  document.addEventListener(
    'error',
    (e) => {
      const img = e.target;
      if (!(img instanceof HTMLImageElement) || !img.closest('.an-text') || img.closest('.an-redigera')) return;
      const src = (img.dataset.anSrc ?? img.getAttribute('src') ?? '').split('?')[0];
      if (!nyBild(src)) return;
      img.dataset.anSrc = src;
      const lokal = forhands.get(src);
      if (lokal && img.getAttribute('src') !== lokal) {
        img.src = lokal;
        return;
      }
      const n = Number(img.dataset.anForsok ?? 0);
      if (n >= FORSOK) return;
      img.dataset.anForsok = String(n + 1);
      img.classList.add('an-bild--vantar');
      img.title = 'Bilden syns när sajten byggts om – om ett par minuter';
      window.setTimeout(() => {
        // Har bilden kommit in ur webbläsarens databas under tiden visas den därifrån.
        img.src = forhands.get(src) ?? `${src}?v=${Date.now()}`;
      }, VANTA);
    },
    true,
  );
  document.addEventListener(
    'load',
    (e) => {
      const img = e.target;
      if (img instanceof HTMLImageElement && img.classList.contains('an-bild--vantar')) {
        img.classList.remove('an-bild--vantar');
        img.removeAttribute('title');
      }
    },
    true,
  );
  // Bilderna ur webbläsarens databas kom in efter att texten ritats: de som väntar visas direkt.
  document.addEventListener('bilder:lokala', () => {
    for (const img of document.querySelectorAll<HTMLImageElement>('.an-text img.an-bild--vantar')) {
      const lokal = forhands.get(img.dataset.anSrc ?? '');
      if (lokal) img.src = lokal;
    }
  });
}

export { VANTA as BILD_VANTA, FORSOK as BILD_FORSOK };
