// Ett nytt bygge medan sidan står öppen. Sajten byggs om många gånger om dagen – rapporterna och siffrorna, kurserna,
// dagboken – och en flik som stått öppen sedan morgonen visar annars ett äldre läge. Sidan bär sitt bygges id
// (<body data-bygge>, src/lib/bygge.ts) och frågar /bygge.json vilket bygge som är ute: strax efter att den öppnats,
// när jag kommer tillbaka till fliken och var femte minut medan den syns. Är ett nyare ute laddar sidor som bara visar
// (<Base laddaOm>, i dag tabellen Rapporter) om sig själva när jag kommer tillbaka till fliken – aldrig medan jag
// tittar på dem; annars, och på alla andra sidor (där jag kan ha något på gång), visas en rad överst med Ladda om.
const INTERVALL = 5 * 60_000;
const LADDAT = 'noterat-bygge-laddat';

function lasLaddat(): string | null {
  try {
    return sessionStorage.getItem(LADDAT);
  } catch {
    return null;
  }
}

function minnsLaddat(bygge: string) {
  try {
    sessionStorage.setItem(LADDAT, bygge);
  } catch {
    /* utan minne: raden i stället nästa gång, se nedan */
  }
}

export function nyttBygge() {
  const mitt = document.body.dataset.bygge;
  if (!mitt) return;
  const sjalv = document.body.dataset.laddaOm === 'sjalv';
  let ute: string | null = null; // ett nyare bygge än sidans, när ett sådant setts
  let fragar = false;
  let rad: HTMLElement | null = null;
  let stangd = false;

  const visaRad = () => {
    if (rad || stangd) return;
    rad = document.createElement('div');
    rad.className = 'nytt-bygge ej-utskrift';
    rad.setAttribute('role', 'status');
    rad.title = 'Sajten har byggts om sedan sidan öppnades – ladda om för att se det senaste.';
    rad.dataset.ejMarkera = '';
    const text = document.createElement('span');
    text.textContent = 'Sajten har uppdaterats.';
    const knapp = document.createElement('button');
    knapp.type = 'button';
    knapp.className = 'nytt-bygge-knapp';
    knapp.textContent = 'Ladda om';
    knapp.addEventListener('click', () => location.reload());
    const stang = document.createElement('button');
    stang.type = 'button';
    stang.className = 'nytt-bygge-stang';
    stang.setAttribute('aria-label', 'Stäng');
    stang.textContent = '×';
    stang.addEventListener('click', () => {
      rad?.remove();
      stangd = true;
    });
    rad.append(text, knapp, stang);
    document.body.append(rad);
  };

  const kolla = async (tillbaka: boolean) => {
    if (document.visibilityState !== 'visible') return;
    if (!ute) {
      if (fragar) return;
      fragar = true;
      try {
        const svar = await fetch('/bygge.json', { cache: 'no-store' });
        if (svar.ok) {
          const { bygge } = (await svar.json()) as { bygge?: string };
          // Bara ett nyare bygge räknas (tiden i ISO-form går att jämföra som text).
          if (typeof bygge === 'string' && bygge > mitt) ute = bygge;
        }
      } catch {
        /* utan nät, eller inloggningen har gått ut – nästa gång */
      } finally {
        fragar = false;
      }
      if (!ute) return;
    }
    // En gång per nytt bygge: visar sidan fortfarande det äldre efter omladdningen blir det raden, aldrig en slinga.
    if (tillbaka && sjalv && lasLaddat() !== ute) {
      minnsLaddat(ute);
      location.reload();
    } else visaRad();
  };

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') kolla(true);
  });
  // Sidan ur webbläsarens minne (bakåt, framåt, en flik som väckts): som att komma tillbaka.
  addEventListener('pageshow', (e) => {
    if ((e as PageTransitionEvent).persisted) kolla(true);
  });
  setTimeout(() => kolla(true), 1500);
  setInterval(() => kolla(false), INTERVALL);
}
