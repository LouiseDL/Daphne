// Övertygelse och risk/reward i anteckningsrutan (sedan 17 november 2026, src/components/AnteckningRuta.astro,
// [data-an-bedomning]): för varje innehav i anteckningen en rad med övertygelse 1–5 och risk/reward 1–5, där det som
// gäller nu är valt – min senaste bedömning eller affär (/anteckningar/bedomningar.json, src/lib/anteckningsbedomning.ts).
// Det jag ändrar står i mässing tills anteckningen sparas (src/lib/anteckna.ts): då skickas en bedömning per bolag och
// portfölj till dagboken (typ bedomning, POST /api/dagbok) med en länk till anteckningen och med korgen, värdedrivarna och
// faktorerna ur min senaste bedömning, så att de står kvar. Ett klick på det jag valt, eller på det som gällde, ångrar.
//
// Kvittensen (noterat-bedomningar) visar det jag sparat tills sajten byggts om – i raden och i talet Bedömning överst på
// bolagssidan (data-bed-tal) – och kön Bedömningar på Att göra döljer bolaget under tiden (noterat-klart, som skrivsidan).

export type Andring = { ov: number | null; rr: number | null };
/** Ändringarna som inte sparats: platsen (bolag:portfölj) → det nya värdet, null där inget ändrats. */
export type Vantande = Record<string, Andring>;
type Plats = { pf: string; namn: string; ov: number | null; rr: number | null; kalla: string | null; kallaTitel?: string; korg?: string; vd?: string[]; fk?: string[] };
type Data = { ankare: { ov: Record<string, string>; rr: Record<string, string> }; bolag: Record<string, Plats[]> };
type Kvitto = { ov: number; rr: number; tid: string; kl: string };
type Dim = 'ov' | 'rr';

const LAGRING = 'noterat-bedomningar';
const KLART = 'noterat-klart';
const NAMN: Record<Dim, string> = { ov: 'Övertygelse', rr: 'Risk/reward' };
const DIM: Dim[] = ['ov', 'rr'];

const byggd = () => Date.parse(document.body.dataset.byggd ?? '') || 0;
const idag = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const klockslag = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit' }).format(new Date()).replace(':', '.');
const bolagAv = (n: string) => n.slice(0, n.lastIndexOf(':'));
const pfAv = (n: string) => n.slice(n.lastIndexOf(':') + 1);
/** Rubriken som länktext i dagboken (Markdown). */
const escMd = (s: string) => s.replace(/[\\[\]*_`<>]/g, (c) => `\\${c}`);
export const ochLista = (x: string[]) => (x.length > 1 ? `${x.slice(0, -1).join(', ')} och ${x[x.length - 1]}` : (x[0] ?? ''));

function las<T>(nyckel: string, reserv: T): T {
  try {
    const v = localStorage.getItem(nyckel);
    return v ? (JSON.parse(v) as T) : reserv;
  } catch {
    return reserv;
  }
}
function skriv(nyckel: string, v: unknown) {
  try {
    localStorage.setItem(nyckel, JSON.stringify(v));
  } catch {
    /* privat läge: inget sparas i webbläsaren */
  }
}
/** Kvittenserna efter bygget: platsen → det jag sparade. */
function kvitton(): Record<string, Kvitto> {
  const b = byggd();
  return Object.fromEntries(Object.entries(las<Record<string, Kvitto>>(LAGRING, {})).filter(([, k]) => (Date.parse(k.tid) || 0) > b));
}
function sparaKvitto(n: string, k: Kvitto) {
  const alla = las<Record<string, Kvitto>>(LAGRING, {});
  alla[n] = k;
  skriv(LAGRING, Object.fromEntries(Object.entries(alla).sort((a, b) => b[1].tid.localeCompare(a[1].tid)).slice(0, 100)));
}
/** Kön Bedömningar (Att göra, skrivsidan) döljer bolaget tills sajten byggts om – samma kvittens som skrivsidans. */
function kvitteraKon(nyckel: string) {
  const k = las<Record<string, string>>(KLART, {});
  k[nyckel] = new Date().toISOString();
  skriv(KLART, Object.fromEntries(Object.entries(k).sort((a, b) => b[1].localeCompare(a[1])).slice(0, 200)));
}

let lofte: Promise<Data | null> | null = null;
function hamta(): Promise<Data | null> {
  if (!lofte)
    lofte = fetch('/anteckningar/bedomningar.json', { credentials: 'same-origin' })
      .then((r) => (r.ok ? (r.json() as Promise<Data>) : null))
      .catch(() => null);
  return lofte;
}

/** Talet Bedömning överst på bolagssidan (data-bed-tal="bolag:portfölj") visar det jag sparat i anteckningarna direkt. */
export function visaSparadeTal(): void {
  const kv = kvitton();
  for (const el of document.querySelectorAll<HTMLElement>('[data-bed-tal]')) {
    const k = kv[el.dataset.bedTal ?? ''];
    if (!k) continue;
    el.textContent = `${k.ov} × ${k.rr} = ${k.ov * k.rr}`;
    el.classList.add('siffra', 'bs-stark');
    el.title = `Sparad ${k.kl} i anteckningarna – målvikten och resten räknas om när sajten byggts om, om ett par minuter`;
  }
}

/** Ett sparat: bolaget och det nya. */
export type Sparad = { namn: string; ov: number; rr: number };
export type Bedomningsrad = {
  /** Ritar raderna för bolagen i anteckningen (platserna hämtas första gången). */
  rita(): void;
  /** Ändringarna som inte sparats – en kopia. */
  vantande(): Vantande;
  /** Ändringarna ur ett utkast, eller inga. */
  satt(v: Vantande | undefined): void;
  /** Det som fattas för att en ändring ska kunna sparas: "risk/reward för Hoist Finance". */
  saknas(v: Vantande): string[];
  /** Finns det en ändring att spara – med både övertygelse och risk/reward? */
  attSpara(v: Vantande): boolean;
  /** Sparar ändringarna i v som har båda – en bedömning per plats, en i taget. */
  spara(v: Vantande, o: { anteckning: { id: string; titel: string } | null; keepalive?: boolean }): Promise<Sparad[]>;
};

/** Ordningen i en kopia, så att två lika ändringar ger samma text (rutans jämförelse med det som sparats). */
export const vantandeNyckel = (v?: Vantande) =>
  Object.entries(v ?? {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([n, a]) => `${n}=${a.ov ?? ''}/${a.rr ?? ''}`)
    .join(';');

const namnMinne = new Map<string, string>();

export function kopplaBedomning(o: {
  el: HTMLElement;
  bolag: () => { id: string; namn: string }[];
  /** Säger till rutan att något ändrats (utkastet och sparandet). */
  andrat: () => void;
  /** Sidan i anteckningsboken, som sparar själv. */
  sida: () => boolean;
  posta: (body: Record<string, unknown>, keepalive?: boolean) => Promise<{ id: string; klockslag?: string }>;
}): Bedomningsrad {
  let data: Data | null = null;
  let vant: Vantande = {};
  let vaktar: MutationObserver | null = null;
  const plats = (n: string): Plats | null => data?.bolag[bolagAv(n)]?.find((p) => p.pf === pfAv(n)) ?? null;
  /** Det som gäller nu: det jag sparat efter bygget, annars sajtens. */
  const nu = (n: string, p: Plats, kv = kvitton()): Andring => {
    const k = kv[n];
    return k ? { ov: k.ov, rr: k.rr } : { ov: p.ov, rr: p.rr };
  };
  const namn = (n: string) => namnMinne.get(bolagAv(n)) ?? bolagAv(n);
  const knapp = (tag: string, klass: string, text?: string) => {
    const e = document.createElement(tag);
    e.className = klass;
    if (text !== undefined) e.textContent = text;
    return e;
  };

  /** En rad: bolaget (när anteckningen har flera rader – annars Bedömning) och portföljen, de två skalorna och beskedet. */
  function rad(n: string, bolagsnamn: string, p: Plats, kv: Record<string, Kvitto>, flera: boolean): HTMLElement {
    const x = nu(n, p, kv);
    const a = vant[n];
    const val: Andring = { ov: a?.ov ?? x.ov, rr: a?.rr ?? x.rr };
    const div = knapp('div', 'an-bed');
    div.dataset.plats = n;
    const rubrik = knapp('span', 'an-bed-namn', flera ? bolagsnamn : 'Bedömning');
    rubrik.append(knapp('span', 'an-bed-pf', ` · ${p.namn}`));
    rubrik.title = `Min bedömning av ${bolagsnamn} i ${p.namn} – Portföljkonstruktion räknar målvikten ur övertygelse × risk/reward`;
    div.append(rubrik);
    for (const d of DIM) {
      const g = knapp('span', 'an-bed-skala');
      g.setAttribute('role', 'group');
      g.setAttribute('aria-label', `${NAMN[d]} för ${bolagsnamn}`);
      g.append(knapp('span', 'an-bed-etikett', NAMN[d]));
      for (let i = 1; i <= 5; i++) {
        const k = knapp('button', 'an-bed-val', String(i)) as HTMLButtonElement;
        k.type = 'button';
        k.dataset.dim = d;
        k.dataset.n = String(i);
        k.setAttribute('aria-pressed', String(val[d] === i));
        if (val[d] === i && x[d] !== i) k.classList.add('an-bed-val--ny');
        if (x[d] === i && val[d] !== i) k.classList.add('an-bed-val--var');
        const lage = x[d] === i ? (val[d] === i ? ' – gäller nu' : ' – gällde, klicka för att ångra') : val[d] === i ? ' – ändrat, klicka för att ångra' : '';
        k.title = `${i}: ${data!.ankare[d][i] ?? ''}${lage}`;
        g.append(k);
      }
      div.append(g);
    }
    // Raden förklarar sig: ändrat och inte sparat, sparat nyss, eller var det som gäller kommer ifrån.
    const fattas = a ? DIM.filter((d) => val[d] == null) : [];
    const k = kv[n];
    const not = knapp('span', 'an-bed-not');
    if (a && fattas.length) {
      not.textContent = `välj också ${NAMN[fattas[0]].toLowerCase()}`;
      not.classList.add('an-bed-not--saknas');
    } else if (a) {
      not.textContent = `${DIM.filter((d) => a[d] != null)
        .map((d) => `${NAMN[d].toLowerCase()} ${x[d] ?? '–'} → ${a[d]}`)
        .join(' · ')} – sparas med ${o.sida() ? 'sidan' : 'anteckningen'}`;
      not.classList.add('an-bed-not--andrad');
    } else if (k) {
      not.textContent = `sparad ${k.kl} – syns i Portföljkonstruktion när sajten byggts om`;
      not.classList.add('an-bed-not--sparad');
    } else if (x.ov == null && x.rr == null) not.textContent = 'ingen bedömning än';
    else if (p.kalla) {
      not.textContent = p.kalla;
      if (p.kallaTitel) not.title = p.kallaTitel;
    }
    div.append(not);
    return div;
  }

  function rita(): void {
    if (!data) {
      o.el.hidden = true;
      // Platserna hämtas när rutan syns: en stängd ruta (på bolagssidan) hämtar inget förrän den öppnas.
      const dold = o.el.parentElement?.closest<HTMLElement>('[hidden]');
      if (dold) {
        if (!vaktar) {
          vaktar = new MutationObserver(() => {
            if (dold.hidden) return;
            vaktar?.disconnect();
            vaktar = null;
            rita();
          });
          vaktar.observe(dold, { attributes: true, attributeFilter: ['hidden'] });
        }
        return;
      }
      void hamta().then((d) => {
        if (d && !data) {
          data = d;
          rita();
        }
      });
      return;
    }
    const kv = kvitton();
    const bolag = o.bolag();
    for (const b of bolag) namnMinne.set(b.id, b.namn);
    const synliga = new Set(bolag.flatMap((b) => (data!.bolag[b.id] ?? []).map((p) => `${b.id}:${p.pf}`)));
    // Ändringar för bolag som inte längre står i anteckningen faller bort, och så det som redan gäller.
    let rensat = false;
    for (const [n, a] of Object.entries(vant)) {
      const p = synliga.has(n) ? plats(n) : null;
      const x = p ? nu(n, p, kv) : null;
      const ny: Andring = { ov: x && a.ov !== x.ov ? a.ov : null, rr: x && a.rr !== x.rr ? a.rr : null };
      if (ny.ov == null && ny.rr == null) delete vant[n];
      else if (ny.ov === a.ov && ny.rr === a.rr) continue;
      else vant[n] = ny;
      rensat = true;
    }
    const flera = synliga.size > 1;
    const rader = bolag.flatMap((b) => (data!.bolag[b.id] ?? []).map((p) => rad(`${b.id}:${p.pf}`, b.namn, p, kv, flera)));
    o.el.replaceChildren(...rader);
    o.el.hidden = rader.length === 0;
    if (rensat) o.andrat();
  }

  o.el.addEventListener('click', (e) => {
    const k = (e.target as HTMLElement).closest<HTMLButtonElement>('button.an-bed-val');
    const r = k?.closest<HTMLElement>('.an-bed');
    if (!k || !r || !data) return;
    const n = r.dataset.plats ?? '';
    const p = plats(n);
    if (!p) return;
    const d = k.dataset.dim as Dim;
    const i = Number(k.dataset.n);
    const x = nu(n, p);
    const a: Andring = { ...(vant[n] ?? { ov: null, rr: null }) };
    // Det som gäller nu, eller ett klick till på det jag nyss valt, ångrar ändringen.
    a[d] = i === x[d] || a[d] === i ? null : i;
    if (a.ov == null && a.rr == null) delete vant[n];
    else vant[n] = a;
    rita();
    o.el.querySelector<HTMLButtonElement>(`.an-bed[data-plats="${CSS.escape(n)}"] .an-bed-val[data-dim="${d}"][data-n="${i}"]`)?.focus({ preventScroll: true });
    o.andrat();
  });

  return {
    rita,
    vantande: () => JSON.parse(JSON.stringify(vant)) as Vantande,
    satt: (v) => {
      vant = v ? (JSON.parse(JSON.stringify(v)) as Vantande) : {};
    },
    saknas: (v) => {
      if (!data) return [];
      const kv = kvitton();
      return Object.entries(v).flatMap(([n, a]) => {
        const p = plats(n);
        if (!p) return [];
        const x = nu(n, p, kv);
        const fattas = DIM.filter((d) => (a[d] ?? x[d]) == null);
        return fattas.length ? [`${NAMN[fattas[0]].toLowerCase()} för ${namn(n)}`] : [];
      });
    },
    attSpara: (v) => {
      if (!data) return false;
      const kv = kvitton();
      return Object.entries(v).some(([n, a]) => {
        const p = plats(n);
        if (!p) return false;
        const x = nu(n, p, kv);
        const ov = a.ov ?? x.ov;
        const rr = a.rr ?? x.rr;
        return ov != null && rr != null && (ov !== x.ov || rr !== x.rr);
      });
    },
    spara: async (v, s) => {
      const sparade: Sparad[] = [];
      if (!data) return sparade;
      for (const [n, a] of Object.entries(v)) {
        const p = plats(n);
        if (!p) continue;
        const x = nu(n, p);
        const ov = a.ov ?? x.ov;
        const rr = a.rr ?? x.rr;
        // En ändring som saknar det ena väntar kvar; en som redan gäller behöver inte sparas.
        if (ov == null || rr == null || (ov === x.ov && rr === x.rr)) continue;
        const b = bolagAv(n);
        const tal = (d: Dim, varde: number) => `${NAMN[d]} ${varde}${x[d] != null && x[d] !== varde ? ` (var ${x[d]})` : ''}`;
        const titel = s.anteckning ? s.anteckning.titel.replace(/[.!?…:;,\s]+$/, '') || 'utan rubrik' : '';
        const dar = s.anteckning ? `anteckningen [${escMd(titel)}](/anteckningar/${s.anteckning.id}/)` : 'anteckningarna';
        const j = await o.posta(
          {
            typ: 'bedomning',
            datum: idag(),
            bolag: [b],
            portfolj: p.pf,
            overtygelse: ov,
            risk_reward: rr,
            ...(p.korg ? { korg: p.korg } : {}),
            ...(p.vd?.length ? { vardedrivare: p.vd } : {}),
            ...(p.fk?.length ? { faktorer: p.fk } : {}),
            text: `${tal('ov', ov)} · ${tal('rr', rr)} – satt i ${dar}.`,
          },
          s.keepalive,
        );
        sparaKvitto(n, { ov, rr, tid: new Date().toISOString(), kl: j.klockslag ?? klockslag() });
        kvitteraKon(`bedomning:${b}:${p.pf}`);
        // Står samma ändring kvar i rutan är den sparad nu – har jag ändrat igen under tiden står den nya kvar.
        const l = vant[n];
        if (l && l.ov === a.ov && l.rr === a.rr) delete vant[n];
        sparade.push({ namn: namn(n), ov, rr });
        document.dispatchEvent(new CustomEvent('anteckning:bedomning', { detail: { plats: n, ov, rr } }));
      }
      rita();
      return sparade;
    },
  };
}
