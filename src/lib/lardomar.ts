// Lärdomsbanken: det jag tagit med mig från besluten, samlat på ett ställe – och tillbaka i formuläret nästa gång
// ett liknande beslut ska fattas.
//
// Lärdomarna kommer ur dagboken och Beslutsloggen – inget skrivs för hand här:
// - mina uppföljningar (typen uppfoljning): ett beslut vars förväntan passerat sitt datum, eller ett stort utfall efter
//   3, 6 eller 12 månader – med min bedömning (rätt eller fel, av rätt eller fel skäl), texten "vad jag tar med mig"
//   och, när jag skrivit den, lärdomen i en mening (lardom);
// - mina tankar märkta till lärdomsbanken (markning lardom) – lärdomar som inte hör till ett enskilt beslut;
// - raderna som börjar med "Lärdom:" i mina anteckningar (sedan 17 november 2026, src/lib/anteckningskopplingar.ts);
// - Claudes lärdomar vid 3-månadersfacit (lardom i Beslutsloggen, skrivna av veckokörningen) – märkta som Claudes.
// Varje lärdom får beslutets kännetecken – riktning, sort, Varför nu, övertygelse – och bolagets korg, värdedrivare och
// bransch, så att formuläret kan hitta lärdomar från liknande lägen (src/lib/lardomsmatch.ts).
import { data, url, kortLage, rentText, kortAr, iso, riktning, BEDOMNING, type DagbokPost } from './data';
import { skicklighet, utfall, type Affar } from './skicklighet';
import { konstruktion, konfig } from './konstruktion';
import { bransch, type LardomKort } from './lardomsmatch';
import { anteckningslardomar } from './anteckningskopplingar';

export type Bedomning = 'ratt-ratt' | 'ratt-fel' | 'fel-ratt' | 'fel-fel';

export type Lardom = {
  id: string;
  kalla: 'uppfoljning' | 'tanke' | 'facit' | 'anteckning';
  /** Lärdomen i en mening: min (lardom i uppföljningen), Claudes (facit), annars första meningen ur texten. */
  mening: string;
  /** Har jag själv skrivit meningen (lardom-fältet) – annars är den första meningen ur texten, eller Claudes. */
  egenMening: boolean;
  egen: boolean;
  /** Inlägget (uppföljningen eller tanken) – null för Claudes lärdomar ur Beslutsloggen och lärdomarna i anteckningarna. */
  post: DagbokPost | null;
  text: string;
  datum: Date;
  skriven: Date;
  bolag: string[];
  bolagNamn: string[];
  portfolj: string | null;
  beslut: {
    /** Postens id i Beslutsloggen, när beslutet står där. */
    logg: string | null;
    /** Beslutets inlägg i dagboken, när det finns. */
    inlagg: string | null;
    datum: Date;
    typ: 'kop' | 'salj';
    atgard: string;
    kategori: Affar['kategori'] | null;
    varfor: string | null;
    overtygelse: number | null;
    riskReward: number | null;
  } | null;
  horisont: '3m' | '6m' | '12m' | null;
  utfall: number | null;
  bedomning: Bedomning | null;
  korg: string | null;
  vardedrivare: string[];
  sektor: string | null;
  /** Var lärdomen står: inlägget i dagboken, posten i Beslutsloggen eller raden i anteckningen. */
  href: string;
};

let cache: Promise<Lardom[]> | null = null;

/** Alla lärdomar, nyast först. */
export function lardomar(): Promise<Lardom[]> {
  if (!cache) cache = las();
  return cache;
}

async function las(): Promise<Lardom[]> {
  const d = await data();
  const s = await skicklighet();
  const K = await konstruktion();
  const kf = await konfig();
  const affar = new Map(s.affarer.map((a) => [a.id, a]));
  const namn = new Map<string, string>();
  const sektor = new Map<string, string | null>();
  for (const i of d.innehav) {
    if (!namn.has(i.data.bolag_id)) namn.set(i.data.bolag_id, i.data.bolag);
    if (!sektor.get(i.data.bolag_id)) sektor.set(i.data.bolag_id, bransch(i.data.sektor));
  }
  // Korg och värdedrivare: min bedömning (eller Claudes utkast) i portföljen, annars i den andra, annars utkastet.
  const taggar = (bolagId: string, portfolj: string | null) => {
    const rader = K.portfoljer.flatMap((p) => p.rader).filter((r) => r.id === bolagId);
    const r = rader.find((x) => x.portfolj === portfolj) ?? rader[0];
    if (r) return { korg: r.korg, vardedrivare: r.vardedrivare };
    const u = kf.utkast[bolagId];
    return { korg: u?.korg ?? null, vardedrivare: u?.vardedrivare ?? [] };
  };
  // Beslutet bakom ett inlägg i dagboken: posten i Beslutsloggen som pekar på det, eller som det motiverar.
  const loggFor = (inlagg: DagbokPost) => d.beslut.find((b) => b.data.dagbok === inlagg.id || b.id === inlagg.data.avser_beslut);
  const fran = (a: Affar, atgard: string, inlagg: string | null): Lardom['beslut'] => ({
    logg: a.id,
    inlagg,
    datum: a.datum,
    typ: a.typ,
    atgard,
    kategori: a.kategori,
    varfor: a.varfor,
    overtygelse: a.overtygelse,
    riskReward: a.riskReward,
  });
  const text = (p: DagbokPost) => rentText(p.rendered?.html ?? '').replace(/\s+/g, ' ').trim();

  const ut: Lardom[] = [];
  for (const p of d.dagbok) {
    const tanke = p.data.typ === 'tanke' && p.data.markning.includes('lardom');
    if (p.data.typ !== 'uppfoljning' && !tanke) continue;
    // En uppföljning med ett klick utan egen mening (kön Följ upp, utan_ord) har Workerns rad som text – ingen lärdom.
    if (p.data.typ === 'uppfoljning' && p.data.utan_ord && !p.data.lardom) continue;
    let beslut: Lardom['beslut'] = null;
    if (p.data.typ === 'uppfoljning' && p.data.avser_beslut) {
      const a = affar.get(p.data.avser_beslut);
      const b = d.beslut.find((x) => x.id === p.data.avser_beslut);
      if (a) beslut = fran(a, b?.data.atgard ?? '', b?.data.dagbok ?? null);
    } else if (p.data.typ === 'uppfoljning' && p.data.avser) {
      const inlagg = d.dagbok.find((x) => x.id === p.data.avser);
      if (inlagg?.data.typ === 'beslut') {
        const logg = loggFor(inlagg);
        const a = logg ? affar.get(logg.id) : undefined;
        beslut = a
          ? fran(a, inlagg.data.atgard ?? logg!.data.atgard, inlagg.id)
          : {
              logg: logg?.id ?? null,
              inlagg: inlagg.id,
              datum: inlagg.data.datum,
              typ: riktning(inlagg.data.atgard ?? ''),
              atgard: inlagg.data.atgard ?? '',
              kategori: null,
              varfor: inlagg.data.varfor ?? null,
              overtygelse: inlagg.data.overtygelse ?? null,
              riskReward: inlagg.data.risk_reward ?? null,
            };
      }
    }
    const bolag = p.data.bolag.length ? p.data.bolag : [];
    const portfolj = p.data.portfolj ?? (beslut?.logg ? (affar.get(beslut.logg)?.portfolj ?? null) : null);
    const forsta = bolag[0] ?? null;
    const t = forsta ? taggar(forsta, portfolj) : { korg: null, vardedrivare: [] as string[] };
    const brodtext = text(p);
    const egenMening = Boolean(p.data.lardom);
    ut.push({
      id: p.id,
      kalla: tanke ? 'tanke' : 'uppfoljning',
      mening: p.data.lardom ?? kortLage(brodtext, 200),
      egenMening,
      egen: true,
      post: p,
      text: brodtext,
      datum: p.data.datum,
      skriven: p.data.skriven,
      bolag,
      bolagNamn: bolag.map((b) => namn.get(b) ?? b),
      portfolj,
      beslut,
      horisont: p.data.horisont ?? null,
      utfall: typeof p.data.utfall === 'number' ? p.data.utfall : null,
      bedomning: (p.data.bedomning as Bedomning | undefined) ?? null,
      korg: t.korg,
      vardedrivare: t.vardedrivare,
      sektor: forsta ? (sektor.get(forsta) ?? null) : null,
      href: url.dagbok(p.id),
    });
  }
  // Raderna som börjar med "Lärdom:" i mina anteckningar – mina ord, en mening per rad; länken går till raden.
  for (const x of await anteckningslardomar()) {
    const bolag = x.anteckning.bolag;
    const forsta = bolag[0] ?? null;
    const t = forsta ? taggar(forsta, null) : { korg: null, vardedrivare: [] as string[] };
    ut.push({
      id: x.id,
      kalla: 'anteckning',
      mening: x.mening,
      egenMening: true,
      egen: true,
      post: null,
      text: x.mening,
      datum: x.skriven,
      skriven: x.skriven,
      bolag,
      bolagNamn: bolag.map((b) => namn.get(b) ?? x.anteckning.bolagsnamn[b] ?? b),
      portfolj: null,
      beslut: null,
      horisont: null,
      utfall: null,
      bedomning: null,
      korg: t.korg,
      vardedrivare: t.vardedrivare,
      sektor: forsta ? (sektor.get(forsta) ?? null) : null,
      href: x.href,
    });
  }
  // Claudes lärdomar vid 3-månadersfacit (veckokörningen) – i Beslutsloggen, aldrig mina ord.
  for (const b of d.beslut) {
    if (!b.data.lardom) continue;
    const a = affar.get(b.id);
    const t = taggar(b.data.bolag_id, b.data.portfolj);
    const tre = b.data.facit?.['3m']?.datum;
    ut.push({
      id: `facit-${b.id}`,
      kalla: 'facit',
      mening: b.data.lardom,
      egenMening: false,
      egen: false,
      post: null,
      text: b.data.facit?.['3m']?.text ?? '',
      datum: tre ?? b.data.datum,
      skriven: tre ?? b.data.datum,
      bolag: [b.data.bolag_id],
      bolagNamn: [b.data.bolag],
      portfolj: b.data.portfolj,
      beslut: a ? fran(a, b.data.atgard, b.data.dagbok ?? null) : null,
      horisont: '3m',
      utfall: a ? utfall(a, '3m') : null,
      bedomning: null,
      korg: t.korg,
      vardedrivare: t.vardedrivare,
      sektor: sektor.get(b.data.bolag_id) ?? null,
      href: url.beslut(b.id),
    });
  }
  return ut.sort((a, b) => b.datum.getTime() - a.datum.getTime() || b.skriven.getTime() - a.skriven.getTime());
}

/** Lärdomarna som kort för formuläret (src/lib/lardomsmatch.ts) – bara det som behövs i webbläsaren. */
export function somKort(l: Lardom): LardomKort {
  return {
    id: l.id,
    kalla: l.kalla,
    mening: l.mening,
    egen: l.egen,
    datum: iso(l.datum),
    datumText: kortAr(l.datum),
    bolag: l.bolag,
    bolagNamn: l.bolagNamn.join(', '),
    portfolj: l.portfolj,
    typ: l.beslut?.typ ?? null,
    kategori: l.beslut?.kategori ?? null,
    varfor: l.beslut?.varfor ?? null,
    korg: l.korg,
    vardedrivare: l.vardedrivare,
    sektor: l.sektor,
    bedomning: l.bedomning,
    utfall: l.utfall === null ? null : Math.round(l.utfall * 10) / 10,
    horisont: l.horisont,
    href: l.href,
  };
}

/** Bedömningen i korthet, för taggarna: "Fel av fel skäl". */
export const BEDOMNING_KORT: Record<Bedomning, string> = {
  'ratt-ratt': 'Rätt av rätt skäl',
  'ratt-fel': 'Tur',
  'fel-ratt': 'Otur',
  'fel-fel': 'Fel av fel skäl',
};
export const BEDOMNING_KLASS: Record<Bedomning, string> = {
  'ratt-ratt': 'tagg--ljus',
  'ratt-fel': 'tagg--bevaka',
  'fel-ratt': 'tagg--massing',
  'fel-fel': 'tagg--varning',
};
export { BEDOMNING };
