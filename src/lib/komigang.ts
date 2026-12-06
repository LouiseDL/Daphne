// Kom igång – checklistan på startsidan (sedan 6 december 2026, mallen). Varje punkt räknas vid bygget ur filerna i
// repot och bockas av sig själv när det som behövs finns: sajt.yaml, wrangler.jsonc, fondfilerna, kursfilerna,
// agenterna, körningarna och briefen. Rutan står överst på startsidan tills allt är klart, och /kom-igang.json ger
// samma läge till Claude (rutinen "hjälp mig komma igång", docs/kom-igang.md). Inga hemligheter läses – bara om
// platshållarna i wrangler.jsonc är ersatta.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import YAML from 'yaml';
import { SAJTEN } from './sajt';

/** Dagen mallen lämnades över – briefer till och med den dagen är mallens exempel. */
export const MALL_DATUM = '2026-12-06';

export type Punkt = {
  id: string;
  titel: string;
  klar: boolean;
  /** Läget i en mening – vad som finns och vad som saknas. */
  lage: string;
  /** Det Louise säger till Claude för att ta steget. */
  sag: string;
  /** Handbokens avsnitt för steget. */
  lank: string;
};

const las = (p: string) => (existsSync(p) ? readFileSync(p, 'utf-8') : '');
const platshallare = (v: unknown) => typeof v !== 'string' || !v.trim() || /<[^>]+>/.test(v);

function wranglerVars(): Record<string, string> {
  const t = las('wrangler.jsonc');
  const m = t.match(/"vars"\s*:\s*\{([^}]*)\}/);
  const ut: Record<string, string> = {};
  for (const r of (m?.[1] ?? '').matchAll(/"([A-Z_]+)"\s*:\s*"([^"]*)"/g)) ut[r[1]] = r[2];
  return ut;
}

function fonder() {
  if (!existsSync('portfolj')) return [];
  return readdirSync('portfolj')
    .filter((f) => /\.ya?ml$/.test(f))
    .map((f) => ({ id: f.replace(/\.ya?ml$/, ''), d: YAML.parse(las(`portfolj/${f}`)) ?? {} }))
    .filter((x) => !x.d.avslutad)
    .map((x) => {
      const inn = ((x.d.innehav ?? []) as { vikt?: number | null; salt?: unknown }[]).filter((i) => !i.salt);
      const summa = inn.reduce((s, i) => s + (typeof i.vikt === 'number' ? i.vikt : 0), 0);
      return { id: x.id, namn: String(x.d.namn ?? x.id), antal: inn.length, summa };
    });
}

function senasteKursfil(): string | null {
  if (!existsSync('kurser')) return null;
  const f = readdirSync('kurser').filter((n) => /^\d{4}-\d{2}-\d{2}\.yaml$/.test(n)).sort();
  return f.length ? f[f.length - 1].slice(0, 10) : null;
}

function agenter() {
  const mapp = 'bevakning/agenter';
  if (!existsSync(mapp)) return { aktiva: [] as string[], alla: 0 };
  const filer = readdirSync(mapp).filter((f) => /^[a-z].*\.md$/.test(f));
  const aktiva = filer.filter((f) => {
    const huvud = las(`${mapp}/${f}`).split('\n---')[0];
    return !/^aktiv:\s*false/m.test(huvud) && !/^borttagen:/m.test(huvud);
  });
  return { aktiva: aktiva.map((f) => f.replace(/\.md$/, '')), alla: filer.length };
}

function korningar() {
  const d = YAML.parse(las('bevakning/korningar.yaml')) ?? {};
  const lista = (Array.isArray(d) ? d : (d.korningar ?? [])) as { namn: string; aktiv?: boolean }[];
  return lista.filter((k) => k.aktiv === true).map((k) => k.namn);
}

function egnaBriefer(): number {
  const rot = 'briefer/dag';
  if (!existsSync(rot)) return 0;
  let n = 0;
  for (const ar of readdirSync(rot).filter((x) => /^\d{4}$/.test(x)))
    for (const f of readdirSync(`${rot}/${ar}`)) if (/^\d{4}-\d{2}-\d{2}/.test(f) && f.slice(0, 10) > MALL_DATUM) n++;
  return n;
}

const tal = (x: number) => Math.round(x).toLocaleString('sv-SE');

export function komIgang(idag = new Date()): { punkter: Punkt[]; klara: number; alla: number; klart: boolean } {
  const v = wranglerVars();
  const f = fonder();
  const kurs = senasteKursfil();
  const ag = agenter();
  const ko = korningar();
  const briefer = egnaBriefer();
  const sajtKlar = !platshallare(SAJTEN.epost) && !/example\./.test(SAJTEN.adress) && !!SAJTEN.adress;
  const accessKlar = ['SKRIVARE', 'ACCESS_TEAM', 'ACCESS_AUD', 'GITHUB_REPO'].every((k) => !platshallare(v[k]));
  const dbKlar = /"d1_databases"/.test(las('wrangler.jsonc'));
  const fondKlar = f.length > 0 && f.every((x) => x.summa >= 90);
  const kursDagar = kurs ? Math.round((idag.getTime() - new Date(`${kurs}T12:00:00`).getTime()) / 86_400_000) : null;
  const kursKlar = kursDagar !== null && kursDagar <= 7;

  const punkter: Punkt[] = [
    {
      id: 'uppgifter',
      titel: 'Sajtens uppgifter',
      klar: sajtKlar,
      lage: sajtKlar ? `${SAJTEN.namn} på ${SAJTEN.adress}, mail till ${SAJTEN.epost}.` : 'Adressen eller e-posten saknas i sajt.yaml.',
      sag: 'Fyll i sajt.yaml: min e-post är … och adressen är …',
      lank: '/handbok/kom-igang/#4-gör-sajten-till-din',
    },
    {
      id: 'inloggning',
      titel: 'Publicerad och låst med Access',
      klar: accessKlar,
      lage: accessKlar ? 'Inloggningen och skrivrätten är inställda.' : 'SKRIVARE, ACCESS_TEAM, ACCESS_AUD eller GITHUB_REPO står kvar som platshållare i wrangler.jsonc.',
      sag: 'Sätt SKRIVARE till min e-post, ACCESS_TEAM till … och ACCESS_AUD till … i wrangler.jsonc, och GITHUB_REPO till …',
      lank: '/handbok/kom-igang/#6-publicera-sajten',
    },
    {
      id: 'databaser',
      titel: 'Databaserna i Cloudflare',
      klar: dbKlar,
      lage: dbKlar ? 'D1, KV och Vectorize är kopplade.' : 'Arbetsflödet Cloudflare-uppsättning har inte körts – sökningen på betydelse saknas.',
      sag: 'Jag har lagt in CLOUDFLARE_API_TOKEN och CLOUDFLARE_ACCOUNT_ID i GitHub – kör Cloudflare-uppsättning.',
      lank: '/handbok/kom-igang/#5-skapa-databaserna-i-cloudflare',
    },
    {
      id: 'innehav',
      titel: 'Fondernas hela innehav',
      klar: fondKlar,
      lage: f.length
        ? f.map((x) => `${x.namn} ${tal(x.summa)} % (${x.antal} bolag)`).join(', ') + (fondKlar ? '.' : ' – mallen har bara de största innehaven.')
        : 'Inga fonder i portfolj/.',
      sag: 'Här är innehaven i Global: … (en bild, en Excelfil eller inklistrat)',
      lank: '/handbok/kom-igang/#4-gör-sajten-till-din',
    },
    {
      id: 'kurser',
      titel: 'Kurserna',
      klar: kursKlar,
      lage: kurs ? `Senaste kursfilen ${kurs}${kursKlar ? '.' : ' – kursjobbet har inte gått på över en vecka.'}` : 'Inga kursfiler än – kursjobbet har inte gått.',
      sag: 'Kör kursjobbet.',
      lank: '/handbok/kom-igang/#9-kurser-och-andra-datajobb',
    },
    {
      id: 'agenter',
      titel: 'Valda agenter',
      klar: ag.aktiva.length > 0,
      lage: ag.aktiva.length ? `${ag.aktiva.length} av ${ag.alla} agenter valda.` : `Ingen av ${ag.alla} agenter vald än.`,
      sag: 'Välj agenter: … (eller "jag tar de rekommenderade")',
      lank: '/handbok/agentnatverket/#välj-dina-agenter',
    },
    {
      id: 'korningar',
      titel: 'Startade körningar',
      klar: ko.includes('Morgonbriefen'),
      lage: ko.length ? `Igång: ${ko.join(', ')}.` : 'Ingen körning startad – inget går av sig självt än.',
      sag: 'Starta körningen Morgonbriefen.',
      lank: '/handbok/kom-igang/#8-välj-agenter-och-starta-körningarna',
    },
    {
      id: 'brief',
      titel: 'Första egna morgonbriefen',
      klar: briefer > 0,
      lage: briefer ? `${briefer} egna briefer.` : 'Bara mallens exempelbrief finns.',
      sag: 'Kör morgonbriefen.',
      lank: '/handbok/vad-jag-sager-i-chatten/',
    },
  ];
  const klara = punkter.filter((p) => p.klar).length;
  return { punkter, klara, alla: punkter.length, klart: klara === punkter.length };
}
