// Innehållssamlingar för sajten. Varje samling läser filer från repots innehållsmappar
// och kontrolleras mot ett schema vid bygget – ett fel i en fil stoppar bygget i stället
// för att publicera en trasig sida.
import { defineCollection } from 'astro:content';
import { glob, file, type Loader } from 'astro/loaders';
import { existsSync } from 'node:fs';
import { z } from 'astro/zod';
import YAML from 'yaml';
import { dokumentLoader, innehavLoader, portfoljerLoader } from './lib/loader';

const datum = z.coerce.date();
/** Ett datum som text (ÅÅÅÅ-MM-DD) – YAML kan läsa det som datum – eller null. */
const dagText = z.preprocess((v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v), z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional());

// ---------- Briefer och analyser (Markdown eller HTML med YAML-huvud) ----------

const flagga = z.looseObject({
  typ: z.enum(['atgard', 'bevaka', 'ljuspunkt']),
  bolag: z.array(z.string()).optional(),
  punkt: z.string().optional(),
  text: z.string(),
});

const driveKalla = z.looseObject({
  id: z.string(),
  namn: z.string(),
  skapad: z.string().optional(),
  storlek: z.number().optional(),
});

const brief = z.looseObject({
  typ: z.enum(['dag', 'vecka', 'manad']),
  datum: datum.optional(),
  vecka: z.string().optional(),
  manad: z.string().optional(),
  upplaga: z.string().optional(),
  rubrik: z.string().optional(),
  /** Omslagsrubriken (morgonbriefen v2.59): högst sju ord om det som avgör dagen – startsidans omslag och briefens
   *  huvud. Briefens namn (rubrik, annars "Morgonbrief <dag>") står då som etikett ovanför. */
  omslag: z.string().optional(),
  ingress: z.string().optional(),
  flaggor: z.array(flagga).optional(),
  bolag: z.array(z.string()).optional(),
  punkter: z.array(z.string()).optional(),
  kalla: z.string().optional(),
  artefakt: z.string().optional(),
  drive: z.array(driveKalla).optional(),
  tidigare_version: z.boolean().optional(),
  prompt: z.string().optional(),
  /** Satt när briefen eller brevet bara gäller en portfölj (t.ex. globalfond); annars gäller det båda. */
  portfolj: z.string().optional(),
  /** Arkivet från före 24 oktober 2026: filen flyttades från Drive och visas som den var. */
  migrerad: z.unknown().optional(),
  // Briefer och brev i Markdown (från morgonbrief v2.14, veckobrev v1.7 och månadsbrev v1.3):
  // huvudet bär det som sajten visar överst och som startsidan hämtar.
  /** Tidsfönstret eller perioden på en rad. */
  fonster: z.string().optional(),
  /** Underlaget på en rad: briefer, filer och källor som brevet bygger på. */
  underlag: z.string().optional(),
  /** "Fem saker att veta" (dag, vecka) eller "att minnas" (månad), viktigast först, med kort Markdown. */
  fem_saker: z.array(z.string()).optional(),
  fragor: z.array(z.string()).optional(),
  /** Morgonbriefen: innehaven som rapporterat i fönstret (bolagens id) – sajten påminner om en översyn. */
  rapporter: z.array(z.string()).optional(),
  /** Morgonbriefen (från v2.32): Väntar på mig när briefen skrevs – talet och de första köerna ur dist/koer.json. */
  vantar: z.string().optional(),
  /** Månadsbrevet (från v1.16): det jag sparat (sidan Sparat) som brevet använt – de sparade posternas id (sp-…), så
   *  att kortet visar brevet under Använt i och nästa brev inte tar dem igen. */
  sparat: z.array(z.string()).optional(),
  /** Morgonbriefen (från v2.43; två om dagen och en lista från v2.45 – en ensam idé läses som en lista med en): dagens
   *  idéer ur idégenereringen – körningen, bolaget och tickern som de står där, förslaget till prioritet och meningen om
   *  felprissättningen. Sajten sätter knapparna Till analyslistan och Avfärda i blocken ::: ide, i samma ordning, och scripts/ideer.py (dagens) pitchar inte samma bolag igen. */
  ide: z
    .preprocess(
      (v) => (v == null || Array.isArray(v) ? v : [v]),
      z.array(
        z.looseObject({
          korning: z.preprocess((v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v), z.string().regex(/^\d{4}-\d{2}-\d{2}(-[a-z0-9-]{1,30})?$/)),
          namn: z.string(),
          ticker: z.string(),
          prio: z.number().int().min(1).max(3).default(1),
          mening: z.string().optional(),
        }),
      ),
    )
    .optional(),
});

const dag = defineCollection({ loader: dokumentLoader('briefer/dag', { briefer: true }), schema: brief });
const vecka = defineCollection({ loader: dokumentLoader('briefer/vecka', { briefer: true }), schema: brief });
const manad = defineCollection({ loader: dokumentLoader('briefer/manad', { briefer: true }), schema: brief });

const analyser = defineCollection({
  loader: dokumentLoader('analyser'),
  schema: z.looseObject({
    titel: z.string(),
    bolag: z.string(),
    bolag_id: z.string(),
    datum: datum.optional().nullable(),
    datum_text: z.string().optional(),
    typ: z.string().optional(),
    original: z.looseObject({ namn: z.string(), url: z.string() }).optional(),
    tes: z.string().optional(),
    status: z.string().optional(),
    not: z.string().optional(),
  }),
});

// ---------- Förstudierna (prompter/forstudie.md) ----------
// Claudes korta sållning av bolagen på analyslistan, två om dagen i listans ordning (högst cirka fem A4-sidor sedan
// prompt v2.0) – underlaget för att avfärda ett bolag eller ta det till djupanalysen. Claudes analys, aldrig mina ord;
// beslutet tar jag på analyslistan.
const forstudier = defineCollection({
  loader: dokumentLoader('forstudier', { tabeller: true }),
  schema: z.looseObject({
    /** Bolagets id på analyslistan (innehavets id för ett innehav, annars namnet i gemener med bindestreck). */
    bolag: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
    namn: z.string(),
    datum,
    /** Promptens version. */
    prompt: z.coerce.string(),
    slutsats: z.enum(['djupanalys', 'bevaka', 'avfarda']),
    sammanfattning: z.string(),
    /** Den fristående granskarens egen dom (sedan prompt v2.6); skiljer den sig från slutsatsen står det sist i sammanfattningen. */
    granskarens_dom: z.enum(['djupanalys', 'bevaka', 'avfarda']).optional(),
    kurs: z.string().optional(),
    forvantad: z.string().optional(),
    uppsida: z.string().optional(),
    nedsida: z.string().optional(),
    vaknar: z.string().optional(),
    fragor: z.array(z.string()).default([]),
    sakerhet: z.enum(['hog', 'medel', 'lag']).optional(),
    underlag: z.string().optional(),
    luckor: z.string().optional(),
    /** Basfallet som DCF-scenario – utgångsläget och antagandena (src/lib/dcfscenario.ts); frivilligt. */
    dcf: z.unknown().optional(),
  }),
});

// ---------- Djupdykningarna (prompter/djupdykning.md, djupdykningar/_om-djupdykningar.md) ----------
// Claudes fullständiga genomgång av bolagen i Djupanalys på analyslistan, ett om dagen – hela processen med min tes och
// min fråga från kortet som utgångspunkt, och ett förslag till min dom: investera, fortsätt eller avfärda. Claudes
// analys, aldrig mina ord; domen tar jag på kortet.
const djupdykningar = defineCollection({
  loader: dokumentLoader('djupdykningar', { tabeller: true }),
  schema: z.looseObject({
    bolag: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
    namn: z.string(),
    datum,
    prompt: z.coerce.string(),
    slutsats: z.enum(['investera', 'fortsatt', 'avfarda']),
    sammanfattning: z.string(),
    /** Svaret på min fråga från kortet. */
    svar: z.string().optional(),
    /** Förstudiens id (forstudier/), när den finns. */
    forstudie: z.string().optional(),
    kurs: z.string().optional(),
    forvantad: z.string().optional(),
    uppsida: z.string().optional(),
    nedsida: z.string().optional(),
    /** Investera: storleken som förslag. Fortsätt: nästa fråga. Avfärda: vad som skulle väcka bolaget. */
    storlek: z.string().optional(),
    nasta_fraga: z.string().optional(),
    vaknar: z.string().optional(),
    /** Avbrottsvillkoren ur pre-mortem – mätbara, att föra in i Tes-banken. */
    avbrott: z.array(z.string()).default([]),
    sakerhet: z.enum(['hog', 'medel', 'lag']).optional(),
    underlag: z.string().optional(),
    luckor: z.string().optional(),
    /** Basfallet som DCF-scenario (djupdykningsprompten v1.4): utgångsläget och antagandena, som knappen DCF med
     *  basfallet fyller i (src/lib/dcfscenario.ts). Äldre djupdykningar: tabellen i texten läses i stället. */
    dcf: z.unknown().optional(),
  }),
});

// ---------- Analysdatabanken (analysdatabank/_om-analysdatabanken.md) ----------
// Claudes utkast till min analys av ett bolag jag dömt Investera i Djupanalys (prompter/analysutkast.md), en fil per utkast:
// analysdatabank/utkast/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<bolag>.md. Claudes ord, låsta när de sparats – mina versioner och den godkända
// analysen står i dagboken (typ databank).
const analysutkast = defineCollection({
  loader: dokumentLoader('analysdatabank/utkast', { tabeller: true }),
  schema: z.looseObject({
    bolag: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
    namn: z.string(),
    datum,
    prompt: z.coerce.string(),
    /** Inriktningen: köpanalys, säljanalys eller neutral – som jag bad om; utan
     *  fältet neutral. Styr vad som får mest plats, aldrig siffrorna. */
    inriktning: z.enum(['kop', 'salj', 'neutral']).optional(),
    /** Tesen i en mening – Claudes förslag, som jag skriver om. */
    tes: z.string(),
    djupdykning: z.string().optional(),
    forstudie: z.string().optional(),
    /** Kursen när utkastet skrevs och dess valuta (kursens, inte rapportens). */
    kurs: z.number().positive().optional(),
    valuta: z.string().optional(),
    /** Förslagen: riktkursen (basfallet i dag), bear och bull, och köpintervallet – i kursens valuta. */
    riktkurs: z.number().positive().optional(),
    bear: z.number().positive().optional(),
    bull: z.number().positive().optional(),
    kop_lag: z.number().positive().optional(),
    kop_hog: z.number().positive().optional(),
    /** Prompt 2.0 (20 november 2026): horisonten i år, avkastningskravet på eget kapital i procent och de tre fallen som
     *  kursen vid horisonten med avkastningen totalt och per år – utskrivna med scripts/fall.py huvud ur sifferfilen, så
     *  att huvudet, tabellen och risk/reward-grafen har samma tal. riktkurs, bear och bull ovan är fallens värde i dag. */
    horisont_ar: z.number().positive().optional(),
    krav: z.number().positive().optional(),
    /** Prompt 2.3 (30 november 2026): vad riktkursen bygger på – först min DCF, annars en enkel DCF på basfallets antaganden
     *  eller, med skäl, multipeln med kassaflödet fram till horisonten. Fallen kan ha utdelning och kassa (per aktie till
     *  horisonten); totalt, per_ar och värdet i dag räknas då på slutvärdet – kursen vid horisonten plus dem. */
    riktkurs_grund: z.enum(['min-dcf', 'enkel-dcf', 'multipel']).optional(),
    fall: z
      .record(
        z.string(),
        z.looseObject({ kurs_horisont: z.number().positive(), totalt: z.number(), per_ar: z.number(), vinsttillvaxt: z.number().optional(), multipel: z.string().optional(), varde_idag: z.number().optional() }),
      )
      .optional(),
    /** Antalet bilder i texten (Figur) och i bilagan (Bilaga – bilderna att välja bland när jag skriver om analysen). */
    bilder: z.number().int().nonnegative().optional(),
    bilagor: z.number().int().nonnegative().optional(),
    /** Det jag bör veta innan texten används och som inte hör hemma i analysen (prompt 2.0): tal som inte gick att pröva
     *  mot originalkällan, mina egna tal som inte gick ihop med källan, invändningar skrivaren inte höll med om. Visas
     *  ovanför utkastet, utanför texten, PDF:en och Word-filen. */
    att_kolla: z.array(z.string()).default([]),
    /** Det här skulle visa att jag har fel och att caset behöver omprövas – mätbart, att föra in som punkter i Tes-banken när analysen godkänts. */
    fel_om: z.array(z.string()).default([]),
    /** Mina markeringar och tankar som utkastet bygger på (antal), och de röda jag inte fått svar på. */
    markeringar: z.number().int().nonnegative().optional(),
    /** Spåret: var varje röd och varje avgörande markering bemöts – markeringarnas
     *  id (mk-…, flera när de säger samma sak), avsnittet (rubriken, eller Inte i analysen) och hur i en mening. */
    sparet: z
      .array(z.object({ mk: z.array(z.string()).min(1), avsnitt: z.string(), hur: z.string().optional() }))
      .default([]),
    underlag: z.string().optional(),
  }),
});
// Sparringpartnerns granskning – djävulens advokat – av en version av analysen (knappen Granska på
// /analysdatabank/<bolag>/, Workern POST /api/analysgranskning, prompter/analysgranskning.md):
// analysdatabank/granskning/ÅÅÅÅ/ÅÅÅÅ-MM-DD-HHMM-<bolag>.md. Claudes ord, låsta när de sparats.
const analysgranskningar = defineCollection({
  loader: dokumentLoader('analysdatabank/granskning'),
  schema: z.looseObject({
    bolag: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
    namn: z.string(),
    datum,
    skriven: z.coerce.date(),
    /** Utkastet analysen bygger på och versionen som granskades: dagboksinläggets id, eller utkastets när jag inte sparat någon. */
    utkast: z.string(),
    granskad: z.string(),
    /** Fingeravtryck av texten som granskades – sidan säger till när analysen ändrats sedan dess. */
    nyckel: z.string().optional(),
    /** Claudes besked: redo att godkänna, nästan eller inte än. */
    dom: z.enum(['redo', 'nastan', 'inte']).optional(),
    version: z.string().optional(),
    modell: z.string().optional(),
    kostnad_usd: z.number().optional(),
    sokningar: z.number().optional(),
  }),
});

// ---------- AI-analyserna (ai-analyser/_om-ai-analyser.md) ----------
// Analyser som Claude gjort när jag bett om det i chatten och publicerat här, en fil per analys
// (ai-analyser/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<bolag>-<kortnamn>.md): graferna i public/bilder/ai-analyser/<id>/, originalen (Word, Excel)
// i public/ai-analyser/<id>/. Claudes analys, aldrig mina ord – de står inte bland mina egna analyser och läses aldrig in i
// Tes-banken som min analys. Låsta när de sparats: en ny version blir en ny fil.
const aianalyser = defineCollection({
  loader: dokumentLoader('ai-analyser'),
  schema: z.looseObject({
    titel: z.string(),
    /** Bolagets id – samma som i portföljfilerna och på bolagssidan. */
    bolag: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
    namn: z.string(),
    datum,
    /** Vem som skrev analysen, och modellen. */
    av: z.string().default('Claude'),
    modell: z.string().optional(),
    /** Frågan analysen svarar på, med Claudes ord. */
    fraga: z.string().optional(),
    sammanfattning: z.string(),
    kurs: z.string().optional(),
    /** Det motiverade värdet, och scenarierna på en rad. */
    varde: z.string().optional(),
    scenarier: z.string().optional(),
    /** Vilken dag underlaget gäller (bolagets rapport, kurserna). */
    per: z.string().optional(),
    underlag: z.string().optional(),
    /** Originalen att ladda ner (Word, Excel), i public/ai-analyser/<id>/. */
    original: z.array(z.looseObject({ namn: z.string(), url: z.string() })).default([]),
  }),
});

// ---------- Rapportsäsongen (bevakning/agenter/rapportsasongen.md) ----------
// Claudes syntes av kvartalets rapportsäsong, en fil per kvartal (bevakning/rapportsasong/ÅÅÅÅ-Qn.md): teman,
// divergenser, sektormatris och makro, kalibrerat mot innehaven. Claudes analys, aldrig mina ord.
const bolagsIds = z.array(z.string()).nullable().optional().transform((v) => v ?? []);
const rapportsasong = defineCollection({
  loader: dokumentLoader('bevakning/rapportsasong'),
  schema: z.looseObject({
    /** Kvartalet, t.ex. 'Q3 2026'. */
    period: z.string(),
    datum,
    rubrik: z.string(),
    ingress: z.string().optional(),
    universum: z
      .looseObject({ totalt: z.number().optional(), tier_a: z.number().optional(), tier_b: z.number().optional(), tier_c: z.number().optional(), kommande: z.number().optional() })
      .optional(),
    /** Innehaven (bolagens id) efter domen mot tesen i avsnitt 5. */
    innehav: z
      .looseObject({ bekraftar: bolagsIds, utmanar: bolagsIds, neutral: bolagsIds, kommande: bolagsIds })
      .default({ bekraftar: [], utmanar: [], neutral: [], kommande: [] }),
    /** Förra syntesen (filnamnet utan .md), eller null för den första. */
    forra: z.string().nullable().optional(),
  }),
});

// ---------- Sparringen (bevakning/agenter/sparringpartnern.md) ----------
// Claudes svar på kommentarerna till mina markeringar och mina tankar, en fil per körning (sparring/ÅÅÅÅ/ÅÅÅÅ-MM-DD.md):
// en fråga besvaras, en tes prövas, en åsikt utmanas. Claudes ord, aldrig mina; fälten i sparring/_om-sparring.md.
const sparring = defineCollection({
  loader: dokumentLoader('sparring'),
  schema: z.looseObject({
    datum,
    agent: z.string().default('sparringpartnern'),
    version: z.coerce.string().optional(),
    antal: z.number().int().min(0).optional(),
    svar: z
      .array(
        z.looseObject({
          id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
          /** Markeringens id (mk-…), dagboksinläggets id, anteckningens id (an-…, andring = versionens inlägg) eller – för en syntes – sidans adress. */
          avser: z.string(),
          avser_typ: z.enum(['markering', 'tanke', 'sida', 'anteckning']),
          /** Markeringens ändrings-id när svaret skrevs. */
          andring: z.string().optional(),
          sida: z.string().optional(),
          titel: z.string().optional(),
          bolag: z.array(z.string()).nullable().optional().transform((v) => v ?? []),
          /** syntes (sedan agentens version 1.7): Vad mina markeringar i en text säger – avser_typ sida. */
          slag: z.enum(['fraga', 'tes', 'asikt', 'syntes']),
          status: z.enum(['besvarad', 'haller', 'haller-inte', 'oavgjort', 'utmanad', 'oppen']),
          rubrik: z.string(),
          /** Ett av kvällens högst tre viktigaste svar – morgonbriefen lyfter dem. */
          viktig: z.boolean().optional(),
          forslag: z.string().optional(),
          svar_pa: z.string().optional(),
          /** Ett återbesök: datapunkten som avgör har kommit, svar_pa är det gamla svaret ("Så blev det"). */
          aterbesok: z.boolean().optional(),
          /** Samlat svar (sedan agentens version 1.6): fler markeringar eller tankar som ställer samma eller nästan samma
           *  fråga och som svaret också besvarar – visas under var och en av dem. */
          ocksa: z
            .array(
              z.looseObject({
                avser: z.string(),
                avser_typ: z.enum(['markering', 'tanke', 'anteckning']).default('markering'),
                andring: z.string().optional(),
                sida: z.string().optional(),
                titel: z.string().optional(),
              }),
            )
            .default([]),
        }),
      )
      .default([]),
  }),
});

// ---------- Mötena (prompter/bolagslaget.md, körningen Bolagsläget) ----------
// Möten ur Granola, en fil per möte (moten/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<bolag>[-<slag>].md): Claudes läsning mot mina tankar,
// Granolas sammanfattning och mina anteckningar ordagrant – i tre avsnitt som hålls isär. Fälten i moten/_om-moten.md.
const moten = defineCollection({
  loader: dokumentLoader('moten', { farger: true }),
  schema: z.looseObject({
    titel: z.string(),
    datum,
    bolag: z.array(z.string().regex(/^[a-z0-9][a-z0-9-]*$/)).default([]),
    slag: z.enum(['ledning', 'ir', 'analytiker', 'expert', 'konferens', 'kollega', 'annat']).default('annat'),
    deltagare: z.array(z.string()).default([]),
    granola: z.string().optional(),
    granola_id: z.string().optional(),
    importerad: z.coerce.date().optional(),
    /** Min egen bedömning av vad mötet gör med tesen – bara när jag skrivit den i anteckningarna. */
    tes_effekt: z.record(z.string(), z.enum(['starkare', 'oforandrad', 'svagare'])).optional(),
    /** Analytikerns eller expertens syn per bolag (bara slag analytiker och expert): grönt eller rött bolagsnamn på sajten. */
    syn: z.record(z.string(), z.enum(['positiv', 'negativ', 'neutral'])).optional(),
    /** Frågor som står kvar efter mötet (mina eller ur sammanfattningen). */
    fragor_kvar: z.array(z.string()).default([]),
    folj_upp: z.array(z.looseObject({ text: z.string(), datum: datum.optional().nullable() })).default([]),
  }),
});

// ---------- Annat läsvärt (prompter/lasvart.md, körningen Läsvärt) ----------
// Det jag lagt i Drive-mappen Annat läsvärt – analyshusens rapporter, expertsamtal, artiklar – en fil per dokument
// (lasvart/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<kortnamn>.md): Claudes sammanfattning, med länken till dokumentet i Drive. Dokumentet stannar
// i Drive. Fälten i lasvart/_om-lasvart.md.
const lasvart = defineCollection({
  loader: dokumentLoader('lasvart', { farger: true }),
  schema: z.looseObject({
    titel: z.string(),
    /** Dagen dokumentet lades i mappen (Drive-filens createdTime, svensk tid). */
    datum,
    /** Dokumentets egen dag, när den står i dokumentet. */
    dokumentdatum: datum.optional().nullable(),
    slag: z.enum(['analys', 'expertsamtal', 'presentation', 'artikel', 'ovrigt']).default('ovrigt'),
    /** Analyshuset, expertnätverket, tidningen eller bolaget. */
    utgivare: z.string().optional(),
    bolag: z.array(z.string().regex(/^[a-z0-9][a-z0-9-]*$/)).default([]),
    /** Mina innehav (id i portföljfilerna) som dokumentet säger något om – direkt eller genom en peer, kund eller
     *  sektor. Morgonbriefen tar med dokumentet i innehavets block. */
    innehav: z.array(z.string().regex(/^[a-z0-9][a-z0-9-]*$/)).default([]),
    /** Kort för morgonbriefen: vad dokumentet säger om innehaven, högst två meningar (bara när innehav inte är tom). */
    brief: z.string().optional(),
    /** Utgivarens syn per bolag: grönt eller rött bolagsnamn på sajten. */
    syn: z.record(z.string(), z.enum(['positiv', 'negativ', 'neutral'])).optional(),
    /** Rekommendation och riktkurs när dokumentet anger dem, en rad per bolag: "Köp, riktkurs 220 kr (från 200)". */
    rekommendation: z.record(z.string(), z.string()).optional(),
    ingress: z.string(),
    sidor: z.number().int().optional(),
    drive: z.looseObject({ id: z.string(), namn: z.string().optional(), url: z.string(), skapad: z.string().optional(), storlek_mb: z.number().optional() }),
    importerad: z.coerce.date().optional(),
  }),
});

// ---------- Idégenereringen (ideer/_om-ideer.md) ----------
// Veckans idéer ur screenfilen (Bloomberg-screens och HOLT), en fil per körning (ideer/ÅÅÅÅ/ÅÅÅÅ-MM-DD.md): tratten från
// alla bolag i filen till idéerna, idéerna med vägen in och en mening om felprissättningen, de lästa men bortvalda och
// Claudes text med graferna i public/bilder/ideer/<id>/. Claudes ord, aldrig mina. Fälten i ideer/_om-ideer.md.
const betyg = z.number().int().min(1).max(5);
const ideer = defineCollection({
  loader: dokumentLoader('ideer'),
  schema: z.looseObject({
    titel: z.string(),
    datum,
    ingress: z.string(),
    /** Vad körningen byggde på: filen, screenarna och antalet bolag. */
    underlag: z.string(),
    /** Tratten, steg för steg: från bolagen i filen till idéerna. */
    tratt: z.array(z.looseObject({ steg: z.string(), antal: z.number().int() })).default([]),
    ideer: z
      .array(
        z.looseObject({
          namn: z.string(),
          ticker: z.string(),
          /** Vägen in på långlistan: sammanfall, toppen per typ, förändring eller avvikare. */
          vag: z.string(),
          typ: z.string(),
          /** Förslaget till prioritet på analyslistan: 1 Nu, 2 Snart, 3 Sen. */
          prio: z.number().int().min(1).max(3),
          /** Poängkortet: 1–5 på de fem sakerna rangordningen vilar på (ideer/_om-ideer.md, Poängkortet). */
          kort: z.looseObject({ kvalitet: betyg, pris: betyg, tillfalligt: betyg, provbar: betyg, drivare: betyg }).optional(),
          /** Sektorn och landet, och nyckeltalen bolagssidan visar: per tal [bolaget, sektorns median i filen] –
           *  ev_ebita, pe, fcf_ev, roic, tillvaxt, marginal, skuld, fall (procenttal i procent). scripts/ideer.py tal. */
          sektor: z.string().optional(),
          land: z.string().optional(),
          tal: z.record(z.string(), z.tuple([z.number(), z.number().nullable()])).optional(),
          /** Börsvärdet i miljarder kronor när körningen gjordes (ur screenfilen). */
          borsvarde: z.number().optional(),
          /** Vad bolaget gör, i en mening utan jargong: vad det säljer, till vem och hur det tar betalt. */
          gor: z.string().optional(),
          /** En mening: vad marknaden tror och vad Claude tror. */
          mening: z.string(),
          /** Beständigheten: false när det är tveksamt om bolaget finns om tio år – då med skälet, och idén pitchas
           *  inte i morgonbriefen. Saknas fältet har idén klarat frågan (eller skrevs före 24 november 2026). */
          bestandig: z.boolean().optional(),
          bestandig_not: z.string().optional(),
          /** pa: idén kommer bara ur en screen jag märkt PA i screenfilen (Quality Microcaps) – bolaget är
           *  bedömt mot min privata positionsstorlek och är en idé för den privata portföljen, inte fonden. */
          portfolj: z.enum(['pa', 'privat']).optional(),
        }),
      )
      .default([]),
    /** Lästa men bortvalda – med tickern (som idéernas) följer facit också dem. */
    /** Idéer som fallit vid en omprövning: de står inte längre på listan (den äldre körningens version gäller inte). */
    utgar: z.array(z.looseObject({ namn: z.string(), ticker: z.string(), skal: z.string() })).default([]),
    /** pafyllning = morgonens påfyllning av listan (några nya idéer, utan tratt); annars en hel körning. */
    slag: z.enum(['korning', 'pafyllning']).default('korning'),
    bortvalda: z.array(z.looseObject({ namn: z.string(), ticker: z.string().optional(), skal: z.string() })).default([]),
  }),
});

// ---------- Rapportläsningen (prompter/rapportlasning.md) ----------
// Rapporterna jag följer, ur Drive-mappen Investering/Rapporter, en fil per rapport
// (rapportlasning/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<bolag>-<kortnamn>.md): Claudes läsning i texten och mina markeringar ur PDF:en –
// överstrykningar och kommentarer gjorda i Acrobat eller Edge, inlästa ordagrant av scripts/pdf_markeringar.py.
// Rapporten själv stannar i Drive. Fälten i rapportlasning/_om-rapportlasning.md.
const rapportlasning = defineCollection({
  loader: dokumentLoader('rapportlasning'),
  schema: z.looseObject({
    titel: z.string(),
    /** Rapportens dag (när den publicerades). */
    datum,
    bolag: z.array(z.string().regex(/^[a-z0-9][a-z0-9-]*$/)).default([]),
    slag: z.enum(['kvartalsrapport', 'arsredovisning', 'presentation', 'analys', 'ovrigt']).default('ovrigt'),
    utgivare: z.string().optional(),
    period: z.string().optional(),
    sidor: z.number().int().optional(),
    ingress: z.string().optional(),
    /** PDF:en i Drive-mappen Rapporter, när rapporten lästs in därifrån med mina markeringar. */
    drive: z.looseObject({ id: z.string(), namn: z.string().optional(), url: z.string().optional(), andrad: z.string().optional(), storlek_mb: z.number().optional() }).optional(),
    importerad: z.coerce.date().optional(),
    /** Dagen Claudes läsning skrevs (saknas: läsningen väntar). */
    lasning: datum.optional().nullable(),
    markeringar_lasta: z.coerce.date().optional(),
    markeringar: z
      .array(
        z.looseObject({
          id: z.string(),
          andring: z.string(),
          farg: z.enum(['gul', 'gron', 'rod']),
          /** Sidan i PDF:en. */
          sida: z.number().int(),
          citat: z.string().default(''),
          kommentar: z.string().nullable().optional(),
          typ: z.enum(['overstrykning', 'notis']).optional(),
          skapad: z.string().optional(),
          andrad: z.string().optional(),
          bolag: z.array(z.string()).nullable().optional().transform((v) => v ?? []),
          borttagen: z.boolean().optional(),
        }),
      )
      .default([]),
  }),
});

// ---------- Rapportdokumenten (scripts/rapporter_hamta.py, arbetsflödet Rapporter) ----------
// Bolagens egna kvartalsrapporter och presentationer, hämtade ur MFN, Cision, SEC eller IR-sidan och konverterade
// till text – rapporten som Markdown, presentationen en bild per sida (grenen filer, /filer/…) med sidans text.
// En fil per dokument (rapportdokument/ÅÅÅÅ/<rapportens id>-rapport.md, -presentation.md); sidan
// /rapportlasning/<rapportens id>/ visar dem med Claudes läsning. Fälten i rapportdokument/_om-rapportdokument.md.
const rapportdokument = defineCollection({
  // Fältet format är originalets (pdf eller html), inte filens – därav egetFormat.
  loader: dokumentLoader('rapportdokument', { egetFormat: true }),
  schema: z.looseObject({
    rapport: z.string().regex(/^\d{4}-\d{2}-\d{2}-[a-z0-9][a-z0-9-]*$/),
    bolag: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
    period: z.string(),
    slag: z.enum(['rapport', 'presentation']),
    titel: z.string(),
    url: z.string(),
    kalla: z.string(),
    kalla_sida: z.string().nullable().optional(),
    publicerad: datum,
    hamtad: z.coerce.date().optional(),
    format: z.enum(['pdf', 'html']).default('pdf'),
    sidor: z.number().int().optional(),
    storlek_mb: z.number().optional(),
    bilder: z.number().int().optional(),
  }),
});

// ---------- Rapportcallens transkript (scripts/transkript.py, rutinen "hämta callet") ----------
// Quartrs färdiga transkript av rapportcallet, en fil per call (transkript/ÅÅÅÅ/<rapportens id>.md) – samma id som
// rapportsidan, som visar texten under Rapportcallet att läsa och markera. Sparas en gång och skrivs inte om.
// Fälten i transkript/_om-transkript.md.
const transkript = defineCollection({
  loader: dokumentLoader('transkript'),
  schema: z.looseObject({
    rapport: z.string().regex(/^\d{4}-\d{2}-\d{2}-[a-z0-9][a-z0-9-]*$/),
    bolag: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
    period: z.string(),
    /** Vad det är för händelse: rapportcallet, eller en annan händelse hos Quartr (transkript/_om-transkript.md). */
    slag: z.enum(['rapportcall', 'kapitalmarknadsdag', 'konferens', 'forvarv', 'uppdatering', 'ovrigt']).default('rapportcall'),
    titel: z.string(),
    datum,
    kalla: z.string().default('Quartr'),
    url: z.string(),
    quartr_event: z.number().int().optional(),
    hamtad: z.coerce.date().optional(),
    minuter: z.number().int().optional(),
    stycken: z.number().int().optional(),
    fragestund: z.boolean().default(false),
    talare: z.array(z.looseObject({ namn: z.string(), roll: z.string().default('') })).default([]),
  }),
});

// ---------- Läget i mitt huvud (prompter/bolagslaget.md) ----------
// En kort sammanfattning per bolag överst på bolagssidan: vad jag tror, senaste beslut och möte, öppna frågor, vad
// som skulle ändra bilden och nästa händelse. Claudes sammanställning, mina ord citerade; skrivs om av körningen
// Bolagsläget när något nytt tillkommit om bolaget (bolagslage/<bolag>.md, fälten i bolagslage/_om-bolagslage.md).
const bolagslage = defineCollection({
  loader: dokumentLoader('bolagslage'),
  schema: z.looseObject({
    bolag: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
    datum,
    /** Det nyaste underlaget som räknades med (korpusens senaste tidpunkt för bolaget, ISO-tid). */
    underlag_till: z.coerce.date(),
    underlag: z.number().int().min(0).optional(),
    version: z.coerce.string().optional(),
  }),
});

// ---------- Gillar · Gillar inte (prompter/bolagslaget.md, del C) ----------
// Mina röda och gröna markeringar om ett bolag sorterade per tema – det jag gillar och det jag inte gillar – med
// kontentan i mina ord, den största uppsidan och den största risken. Claudes sortering och korta rader; varje rad pekar
// på markeringarna den bygger på (deras id), och sajten lägger till länkarna, mina kommentarer och talen
// (src/lib/gillar.ts). Skrivs om av körningen Bolagsläget när markeringarna ändrats (gillar/<bolag>.md, fälten i
// gillar/_om-gillar.md).
const gillarRad = z.looseObject({
  text: z.string().min(1),
  /** Kraften raden gäller, bara under Bransch och konkurrens (Porters fem krafter, kapitalintensitet, reglering). */
  kraft: z.enum(['rivalitet', 'nya', 'substitut', 'leverantorer', 'kunder', 'kapital', 'reglering']).nullable().optional(),
  /** Markeringarna raden bygger på (deras id, mk-… eller pdf-…). */
  markeringar: z.array(z.string()).min(1),
});
const gillarDel = z.looseObject({ gillar: z.array(gillarRad).default([]), gillar_inte: z.array(gillarRad).default([]) });
const gillarKort = z.looseObject({ text: z.string().min(1), markeringar: z.array(z.string()).default([]) });
const gillar = defineCollection({
  loader: dokumentLoader('gillar'),
  schema: z.looseObject({
    bolag: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
    datum,
    /** Den senast ändrade markeringen som räknades med (ISO-tid). */
    underlag_till: z.coerce.date().optional(),
    /** Signaturen för bolagets röda och gröna markeringar ur kön – stämmer den inte längre skrivs blocket om. */
    signatur: z.coerce.string(),
    /** Antalet röda och gröna markeringar när blocket skrevs. */
    markeringar: z.number().int().min(0).optional(),
    version: z.coerce.string().optional(),
    /** Kontentan med mina egna ord – en kommentar ordagrant, med markeringen den står i. Bara när jag skrivit en. */
    kontentan: z.looseObject({ text: z.string().min(1), markering: z.string() }).nullable().optional(),
    uppsida: gillarKort.nullable().optional(),
    risk: gillarKort.nullable().optional(),
    teman: z
      .looseObject({
        bransch: gillarDel.optional(),
        affarsmodell: gillarDel.optional(),
        ledning: gillarDel.optional(),
        balans: gillarDel.optional(),
        vardering: gillarDel.optional(),
        ovrigt: gillarDel.optional(),
      })
      .default({}),
    iakttagelse: z.string().nullable().optional(),
    /** Röda och gröna markeringar som inte hör hit (t.ex. om ett annat bolag), med skälet. */
    utanfor: z.array(z.looseObject({ markering: z.string(), skal: z.string() })).default([]),
  }),
});

// ---------- Tes-banken ----------

const status = z.enum(['oppen', 'nara', 'utlost', 'bekraftad', 'stangd']);

const punkt = z.looseObject({
  id: z.string().regex(/^[A-ZÅÄÖ0-9]+(-[A-Za-zÅÄÖåäö0-9]+)*-\d+$/),
  namn: z.string(),
  grupp: z.string().optional(),
  status,
  citat: z.string().nullable().optional(),
  nivaer: z.string().optional(),
  lage: z.string(),
  inline: z.boolean().optional(),
  provas: z.array(datum).default([]),
  atgard_angiven: z.boolean().optional(),
  /** Åtgärden jag bestämt i förväg när den inte står i citatet – mina ord ur dagboken, ordagrant. */
  atgard: z.string().optional(),
  /** Dagboksinlägget som åtgärden kommer ur. */
  atgard_dagbok: z.string().optional(),
  /** Dagboksinlägget som punkten kommer ur ("Jag har fel om …" i ett beslut). */
  dagbok: z.string().optional(),
  kalla: z.enum(['egen', 'tolkning']).default('egen'),
  stangd: z.looseObject({ datum, skal: z.string() }).optional(),
});

const teser = defineCollection({
  loader: glob({ pattern: '*.md', base: './tesbank/teser' }),
  schema: z.looseObject({
    bolag: z.string(),
    innehav_id: z.string().optional(),
    status: z.enum(['innehav', 'bevakat', 'såld', 'stängd']),
    rubrikrad: z.string(),
    analysdatum: datum.optional().nullable(),
    omprovas: datum.optional().nullable(),
    omprovas_text: z.string().optional(),
    kallor: z
      .array(z.looseObject({ namn: z.string(), url: z.string().optional(), analys: z.string().optional(), roll: z.string().optional() }))
      .default([]),
    ingress: z.string(),
    grundplan: z.string().optional(),
    bevakar_not: z.string().optional(),
    grupper: z.array(z.looseObject({ id: z.string(), titel: z.string(), citat: z.string().optional() })).default([]),
    punkter: z.array(punkt),
  }),
});

const tesbank = defineCollection({
  loader: glob({ pattern: '*.md', base: './tesbank' }),
  schema: z.looseObject({
    titel: z.string(),
    uppdaterad: datum.optional(),
    lasanvisning: z.string().optional(),
    kalender: z
      .array(
        z.looseObject({
          datum: datum.nullable().optional(),
          datum_text: z.string().optional(),
          sortering: datum.optional(),
          rubrik: z.string().optional(),
          text: z.string(),
          punkter: z.array(z.string()).default([]),
        }),
      )
      .optional(),
    forslag: z
      .array(
        z.looseObject({
          id: z.string(),
          tes: z.string().optional(),
          /** Innehav utan tes som förslaget gäller (bolagets id i portföljfilerna). */
          bolag: z.string().optional(),
          titel: z.string(),
          datum,
          status: z.enum(['vantar', 'godkand', 'avvisad']),
          text: z.string(),
          notering: z.string().optional(),
          bradskande: z.boolean().optional(),
          beslutad: datum.optional(),
          /** Mitt besked i dagboken (typ forslag) som veckokörningen fört in – inläggets id. */
          dagbok: z.string().optional(),
          /** Agenten som lade förslaget (sparringpartnern) och svaret det kommer ur. */
          agent: z.string().optional(),
          sparring: z.string().optional(),
          /** Mina teser ur sparringen (agenten Sparringpartnern, version 1.3): slag tes, mina ord ordagrant (citat),
           *  datapunkten som avgör, agentens dom – och tesen som skapas när jag godkänner (ny_tes: filnamnet utan .md),
           *  för ett bolag utanför portföljfilerna (bolag + namn) eller ett tema utan bolag (tema: true + namn). */
          slag: z.enum(['tes', 'punkt', 'atgard', 'iforvag', 'form']).optional(),
          /** En regel till Formen (slag form, agenten Redaktören, sedan 19 november 2026 – formen/_om-formen.md): raden som
           *  den ska stå, avsnittet i prompter/formen.md, numret den får och de regler den ersätter. Godkänd förs den in i
           *  Formen av Redaktören vid nästa körning. */
          regel: z.string().optional(),
          avsnitt: z.string().optional(),
          form: z.string().optional(),
          ersatter: z.array(z.string()).optional(),
          /** Vad förslaget gör: ny regel, skärpt lydelse, ett exempel till en regel, sammanslagning eller borttagning. */
          forandring: z.enum(['ny', 'skarpt', 'exempel', 'sammanslagning', 'borttagning']).optional(),
          /** Vad som förväntas hända i texterna om jag godkänner – och vad som inte ändras. */
          forvantas: z.string().optional(),
          /** Ett förslag till åtgärd i förväg på en punkt som saknar en (slag iforvag, sedan 13 november 2026): punktens
           *  id. Texten efter "Förslag:" är åtgärden – Claudes ord; godkänner jag blir den punktens atgard, ändrar jag
           *  gäller min lydelse (docs/tesbank.md). */
          punkt: z.string().optional(),
          /** Ett åtgärdsförslag ur sparringen (slag atgard, agentens version 1.7): det jag bett om i en kommentar –
           *  agent = en ny bevakningsagent som Sparringpartnern skapar när jag godkänt, annat = något som görs i chatten. */
          atgard: z.enum(['agent', 'annat']).optional(),
          citat: z.string().optional(),
          datapunkt: z.string().optional(),
          provas: datum.optional(),
          dom: z.enum(['haller', 'haller-inte', 'oavgjort']).optional(),
          ny_tes: z.string().optional(),
          namn: z.string().optional(),
          tema: z.boolean().optional(),
        }),
      )
      .optional(),
    innehav_utan_tes: z.string().optional(),
  }),
});

// ---------- Beslutslogg ----------

const facit = z
  .looseObject({
    datum: datum.optional(),
    kurs: z.string().optional(),
    mot_index: z.string().optional(),
    datapunkt: z.string().optional(),
    text: z.string(),
  })
  .nullable();

const beslut = defineCollection({
  loader: file('beslutslogg/beslut.yaml', { parser: (text) => YAML.parse(text).beslut }),
  schema: z.looseObject({
    datum,
    bolag: z.string(),
    bolag_id: z.string(),
    /** Var affären gjordes: namnet på en portfölj i portfolj/ (pa eller globalfond). */
    portfolj: z.string(),
    typ: z.enum(['kop', 'salj']),
    atgard: z.string(),
    overtygelse: z.number().int().min(1).max(5).nullable(),
    storlek: z.string(),
    kurs: z.string(),
    motivering: z.string(),
    motivering_not: z.string().optional(),
    flagga: z.string(),
    datapunkt: z.string(),
    punkter: z.array(z.string()).optional(),
    facit: z.looseObject({ '1m': facit.optional(), '3m': facit.optional(), '12m': facit.optional() }),
    lardom: z.string().nullable(),
    /** Dagboksinlägget som affären och motiveringen kommer ur (id i dagbok/). */
    dagbok: z.string().optional(),
    /** Målkursen när affären lämnats i chatten ("affär: …"); i övrigt står den i dagboken (beslutet eller en komplettering). */
    malkurs: z.number().positive().optional(),
    valuta: z.string().optional(),
    /** En motvikt (t.ex. en indextermin för att hålla en fond marknadsneutral) – inte ett eget beslut; räknas inte i Skicklighet. */
    hedge: z.boolean().optional(),
    hedge_not: z.string().optional(),
    /** Samma beslut som en affär i en annan portfölj (PA-Mini efter PA: samma bolag, riktning och vecka) – motiveringen är
     *  den affärens, ordagrant, och övriga uppgifter hämtas därifrån. Räknas en gång i Skicklighet: i affären den speglar. */
    speglar: z.string().optional(),
    /** En äldre affär där ingen motivering begärs (motiveringen står som '–') – inte i kön Skriv motiveringarna. */
    ingen_motivering: z.boolean().optional(),
  }),
});

// ---------- Dagboken ----------

// Ett inlägg per fil i dagbok/ÅÅÅÅ/, skrivet på sajten (/dagbok/skriv/) och sparat av Workern.
// Texten under YAML-huvudet är mina ord och låses när inlägget sparats; ändringar blir tillägg.
const dagbok = defineCollection({
  // Inläggets id är filnamnet utan mapp och ändelse, t.ex. 2026-10-25-0815-hoist.
  loader: glob({ pattern: '**/[0-9]*.md', base: './dagbok', generateId: ({ entry }) => entry.split('/').pop()!.replace(/\.md$/, '') }),
  schema: z.looseObject({
    typ: z.enum(['beslut', 'oversyn', 'tanke', 'atgard', 'uppfoljning', 'tillagg', 'pipeline', 'veckoplan', 'avbock', 'komplettering', 'salt', 'bedomning', 'forslag', 'dcf', 'markering', 'sparring', 'simulering', 'rapport', 'malkurs', 'sparat', 'text', 'bevakningslista', 'databank', 'anteckning', 'ide']),
    /** När inlägget sparades (ISO-tid med tidszon). */
    skriven: z.coerce.date(),
    /** Dagen inlägget gäller – för ett beslut affärens dag. */
    datum,
    portfolj: z.string().optional(),
    bolag: z.array(z.string()).default([]),
    // Beslut
    atgard: z.string().optional(),
    storlek: z.string().optional(),
    kurs: z.string().optional(),
    overtygelse: z.number().int().min(1).max(5).nullable().optional(),
    /** Typ av skäl – det gamla valet, till och med 30 oktober 2026 (ersatt av varfor). */
    skal: z.array(z.string()).default([]),
    /** Varför nu – det som avgjorde att affären görs just då (sedan 30 oktober 2026). */
    varfor: z.enum(['bolaget', 'priset', 'analysen', 'portfoljen', 'byte']).optional(),
    /** Ett köp mot briefens 🟡/🔴 eller utan tes i Tes-banken: varför ändå, och vad det gick emot. */
    trots: z.string().optional(),
    trots_mot: z.array(z.enum(['bevaka', 'atgard', 'utan-tes'])).default([]),
    /** Ögonblicksbild som formuläret skickar med: vikten (procent av portföljen) och målvikten ur Portföljkonstruktion
     *  när beslutet skrevs – det enda i sammanhanget som inte går att räkna fram i efterhand. */
    kontext: z.looseObject({ vikt: z.number().nullable().optional(), malvikt: z.number().nullable().optional() }).optional(),
    forvantan: z.string().optional(),
    forvantan_datum: datum.optional().nullable(),
    fel_om: z.string().optional(),
    da: z.string().optional(),
    premortem: z.string().optional(),
    /** Rutan Nyinvestering i formuläret: ett bolag jag inte äger – då var alla uppgifter obligatoriska. */
    nyinvestering: z.boolean().optional(),
    /** Risk/reward 1–5, skild från övertygelsen (hur asymmetriskt utfallet är). Obligatorisk för affärer från 2026-10-29. */
    risk_reward: z.number().int().min(1).max(5).optional(),
    /** Beslutsloggens post som inlägget motiverar (en affär som stod med "–"). */
    avser_beslut: z.string().optional(),
    // Tanke
    tema: z.string().optional(),
    /** Märkningen: till måndagen, analyslistan, månadsbrevet – eller lärdomsbanken (lardom, sidan Lärdomar). */
    markning: z.array(z.enum(['mote', 'pipeline', 'manadsbrev', 'lardom'])).default([]),
    tes_effekt: z.record(z.string(), z.enum(['starkare', 'oforandrad', 'svagare'])).default({}),
    // Åtgärd
    punkt: z.string().optional(),
    val: z.enum(['foljer', 'avviker', 'andrar', 'i-forvag', 'stanger']).optional(),
    ny_troskel: z.string().optional(),
    // Översyn av tes och målkurs för ett innehav
    anledning: z.enum(['rapport', 'handelse', 'kurs', 'malkurs', 'regelbunden', 'signal', 'annat']).optional(),
    tesen: z.enum(['haller', 'starkare', 'svagare', 'bruten']).optional(),
    malkurs: z.number().positive().optional(),
    valuta: z.string().optional(),
    // En målkurs satt direkt (malkurs – rutan Sätt målkurs på bolagssidan, Innehav, Att göra och Möjligheter): bolaget,
    // målkursen med valuta (ovan), frivilligt hur den satts och ett spann – det låga och det höga fallet i samma valuta.
    metod: z.enum(['multipel', 'konsensus', 'delar', 'omdome']).optional(),
    malkurs_lag: z.number().positive().optional(),
    malkurs_hog: z.number().positive().optional(),
    /** Signalen från en agent (bevakning/signaler/) som översynen svarar på. */
    signal: z.string().optional(),
    // Uppföljning, tillägg och avbockning
    avser: z.string().optional(),
    bedomning: z.enum(['ratt-ratt', 'ratt-fel', 'fel-ratt', 'fel-fel']).optional(),
    /** Uppföljning av ett stort utfall: beslutet (avser_beslut, första affären), horisonten och utfallet mot index
     *  i procentenheter (plus = rätt) när uppföljningen skrevs. */
    horisont: z.enum(['3m', '6m', '12m']).optional(),
    utfall: z.number().optional(),
    /** Lärdomen i en mening (frivillig) – visas i lärdomsbanken och i beslutsformuläret vid liknande beslut. */
    lardom: z.string().optional(),
    // Analyslistan (pipeline): bolagets steg och det som hör till steget; senaste inlägget per bolag gäller.
    // raderad: borttaget från listan utan att avfärdas (knappen radera) – sajtens text, som en flytt.
    steg: z.enum(['lista', 'djup', 'analys', 'avfardad', 'investerad', 'raderad']).optional(),
    prioritet: z.number().int().min(1).max(3).optional(),
    /** En flytt på listan (dragen på sidan Analyslistan): bara en ny plats – prioriteten och fore, bolaget kortet
     *  lades ovanför (id på listan; saknas när kortet lades sist i gruppen). Texten är sajtens. Med steg: djup en
     *  flytt bland Djupanalys-korten – bara fore, utan prioritet. */
    flytt: z.boolean().optional(),
    /** Med ett klick (knappen Djupanalys, sedan 6 november 2026): till Djupanalys utan formulär – sajtens text, och
     *  djupdykningen utgår från mina markeringar och frågor i förstudien. Med steg: lista är det Ångra – tillbaka med
     *  prioriteten och fore. Sätter steget, men är inte mina ord (src/lib/analyslista.ts). */
    snabb: z.boolean().optional(),
    fore: z.string().optional(),
    tes: z.string().optional(),
    fraga: z.string().optional(),
    lutning: z.string().optional(),
    dom: z.enum(['investera', 'fortsatt', 'avfarda']).optional(),
    /** Avfärdat bolag: det som skulle göra det intressant igen – agenten Avfärdade bevakar det. */
    vaknar: z.string().optional(),
    /** Avfärdat bolag: jag vill också ha ett analysutkast – en säljanalys. Bara när jag kryssat
     *  i det; körningen Analysutkastet skriver det (utkastKo i src/lib/analysdatabank.ts). */
    saljanalys: z.boolean().optional(),
    /** Var idén kom ifrån när bolaget lades på listan (sedan 9 november 2026) – trattens statistik på Analysdatabanken. */
    kalla_ide: z.enum(['holt', 'screen', 'mote', 'innehav', 'rapport', 'sparring', 'analytiker', 'media', 'annat']).optional(),
    // Bevakningslistan (bevakningslista, knappen Bevaka): bolagets roll, vad den pekar på (innehaven, indexet eller tesen
    // i till) och nivån – följ eller följ noga; texten är varför, med mina ord. utan_ord: Workern skrev texten (bara
    // rollen eller nivån ändrad, eller en borttagning utan kommentar). borttagen (nedan) tar bort bolaget från listan.
    // Det senaste inlägget per bolag gäller, före startlistan i bevakningslista/lista.yaml (src/lib/bevakningslista.ts).
    roll: z.enum(['peer', 'kund', 'leverantor', 'index', 'tema', 'mote', 'lage']).optional(),
    till: z.array(z.string()).default([]),
    niva: z.enum(['folj', 'noga']).optional(),
    utan_ord: z.boolean().optional(),
    // Domen över en idé (typ ide, ideer/_om-ideer.md): körningens id, tickern och namnet som de står i körningen,
    // domen (nej eller angrat) och skälet. Det senaste per ticker gäller; utan_ord när Workern skrev texten.
    // (YAML läser körningens id utan citattecken som ett datum – det görs om till text.)
    ide: z.preprocess((v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v), z.string().regex(/^\d{4}-\d{2}-\d{2}(-[a-z0-9-]{1,30})?$/)).optional(),
    ide_ticker: z.string().optional(),
    ide_namn: z.string().optional(),
    ide_dom: z.enum(['nej', 'angrat']).optional(),
    ide_skal: z.enum(['dyr', 'kvalitet', 'kanner', 'utanfor', 'cyklisk', 'liten', 'annat']).optional(),
    // Sålt innehav (salt): vad som skulle göra det aktuellt igen; senaste inlägget per bolag och portfölj gäller.
    // vaknar (ovan) är händelsen med mina ord; kursnivån räknas av sajten ur kurserna.
    vaknar_kurs: z.number().positive().optional(),
    riktning: z.enum(['under', 'over']).optional(),
    /** Sluta bevaka det sålda bolaget. */
    slapp: z.boolean().optional(),
    // Veckoplanen: mål och att-göra; avbockningen (avbock) pekar på planen med avser och punktens text i klart
    vecka: z.string().optional(),
    mal: z.array(z.string()).default([]),
    gora: z.array(z.string()).default([]),
    klart: z.string().optional(),
    /** Ångrad avbockning: tar tillbaka den förra för samma punkt – det senaste inlägget gäller. */
    angrad: z.boolean().optional(),
    // Bedömning av ett innehav för Portföljkonstruktion (bedomning): övertygelse och risk_reward (ovan), korgen,
    // värdedrivarna och faktorerna – id:n ur konstruktion/regler.yaml. Senaste inlägget per bolag och portfölj gäller.
    korg: z.enum(['karna', 'tillvaxt', 'special']).optional(),
    vardedrivare: z.array(z.string()).default([]),
    faktorer: z.array(z.string()).default([]),
    /** Värdetillväxten per år i procent (bedömningen, Möjlighetstavlan): hur snabbt värdet per aktie växer de kommande
     *  åren, utdelningar inräknade. Målkursen (malkurs, valuta ovan) är värdet per aktie i dag. */
    vardetillvaxt: z.number().min(-20).max(50).optional(),
    // Besked om ett förslag i Tes-banken (forslag): förslagets id och beskedet – godkänt, ändrat (min lydelse är
    // texten), avvisat (texten är skälet) eller ångrat (tar tillbaka det förra). Det senaste per förslag gäller.
    forslag: z.string().optional(),
    besked: z.enum(['godkant', 'andrat', 'avvisat', 'angrat', 'last', 'olast', 'skickad', 'publicerad', 'struken', 'utkast', 'version', 'godkand', 'uppfoljd']).optional(),
    // Min avbockning av ett svar i sparringen (sparring): svarets id och beskedet – last (läst, hanterat) eller olast
    // (oläst igen). Det senaste per svar gäller (src/lib/sparring.ts, lasta).
    svar: z.string().optional(),
    // Min avbockning av en rapport (rapport): rapportsidans id (/rapportlasning/<id>/) och samma besked – last eller
    // olast. Det senaste per rapport gäller; kön Rapporter att läsa på Att göra räknas ur dem (src/lib/rapportlasning.ts).
    rapport: z.string().optional(),
    // Markeringar i en text på sajten (markering): sidan, dess titel och markeringarna från en läsning – färgen, den
    // markerade texten (citat) med några tecken före och efter, rubriken den står under och min kommentar. Varje
    // markering har ett id; det senaste inlägget per markering gäller, och borttagen tar bort den (src/lib/markeringar.ts).
    sida: z.string().optional(),
    titel: z.string().optional(),
    markeringar: z
      .array(
        z.looseObject({
          id: z.string(),
          andring: z.string(),
          farg: z.enum(['gul', 'gron', 'rod']).optional(),
          citat: z.string(),
          fore: z.string().optional(),
          efter: z.string().optional(),
          rubrik: z.string().optional(),
          kommentar: z.string().optional(),
          /** Bolaget markeringen hör till (sedan 2 november 2026): gissat ur rubriken, ändrat av mig i kommentarrutan. */
          bolag: z.array(z.string()).optional(),
          /** Avgörande för caset (sedan 9 november 2026, ◆ i kommentarrutan) – oberoende av färgen. */
          avgorande: z.boolean().optional(),
          borttagen: z.boolean().optional(),
        }),
      )
      .default([]),
    // Det jag sparat (sparat, sidan /sparat/): ett svar i sparringen, en markerad text, en hel sida, en länk utanför
    // sajten eller en anteckning – med varför (kommentar, mina ord), ett tema (tema ovan) och om det ska med i
    // månadsbrevet. Platsen på sajten är sidan och titeln (ovan) och ankaret. Varje sparad post har ett id; det senaste
    // inlägget per id gäller och borttagen tar bort posten (src/lib/sparat.ts).
    sparat: z.string().optional(),
    slag: z.enum(['sparring', 'markering', 'sida', 'lank', 'anteckning']).optional(),
    /** Platsen på sidan: svarets id i sparringen eller markeringens id (mk-…); saknas för en hel sida. */
    ankare: z.string().optional(),
    /** En länk utanför sajten. */
    url: z.string().optional(),
    /** Rubriken den markerade texten står under. */
    rubrik: z.string().optional(),
    /** Texten som den såg ut när den sparades: den markerade texten, början av sidan eller – för en länk – en kort mening. */
    utdrag: z.string().optional(),
    /** Mina ord: varför jag sparar det, eller hur det ska användas i månadsbrevet (för en anteckning: anteckningen). */
    kommentar: z.string().optional(),
    /** Att skriva om (sedan 4 november 2026): något jag vill skriva eller tänka vidare om – ett månadsbrev, ett mail
     *  eller ett blogginlägg. Förbrukas inte: texterna som använt posten står i deras huvud (sparat, underlag). */
    skriva: z.boolean().optional(),
    /** Det gamla märket Till månadsbrevet (3 november 2026) – läses som skriva. */
    manadsbrev: z.boolean().optional(),
    borttagen: z.boolean().optional(),
    // Mina anteckningar om bolagen (anteckning, sidan /anteckningar/ och fliken Anteckningar på bolagssidan, sedan 16
    // november 2026 – det som förut stod i OneNote): anteckningens id, sorten och titeln (titel ovan); texten är mina
    // ord. Det senaste inlägget per id gäller – en ändring är en ny version med samma id – och borttagen (ovan) tar bort
    // den. prova: Sparringpartnern prövar just den versionen. bolagsnamn: namnen på bolag sajten inte kände när jag
    // skrev (id → namnet).
    anteckning: z.string().optional(),
    sort: z.enum(['tanke', 'analys', 'mote', 'kvartal', 'spontan']).optional(),
    prova: z.boolean().optional(),
    bolagsnamn: z.record(z.string(), z.string()).optional(),
    // Mitt besked om en text i texter/ (text): avser = textens id, besked skickad, publicerad, struken (skickas inte – texten
    // är mitt skäl) eller utkast (tillbaka); slutlig när texten är den slutliga versionen jag skickade (mina ord). Det
    // senaste per text gäller (src/lib/texter.ts).
    slutlig: z.boolean().optional(),
    // Min analys i Analysdatabanken (databank, sidan /analysdatabank/<bolag>/, analysdatabank/_om-analysdatabanken.md):
    // avser = Claudes utkast (analysdatabank/utkast/), besked version (en sparad version – texten är hela analysen, mina
    // ord), godkand (godkänd och publicerad i banken – texten är den godkända analysen) eller struken (läggs inte i banken –
    // texten är mitt skäl). Vid godkand också riktkursen (malkurs, valuta ovan), köpintervallet (kop_lag, kop_hog) och
    // övertygelse och risk/reward (ovan). Det senaste per utkast gäller; versionerna står kvar.
    kop_lag: z.number().positive().optional(),
    kop_hog: z.number().positive().optional(),
    // DCF för ett bolag (dcf, sidan /dcf/<bolag>/): antagandena i procent, utgångsläget (senaste helåret, kursen) och
    // värdet när den sparades; målkursen (malkurs, valuta ovan) frivillig. Det senaste inlägget per bolag gäller.
    /** Bolagets namn och Yahoo-ticker – för ett bolag utanför portföljerna (kursjobbet letar upp det i Börsdata). */
    namn: z.string().optional(),
    ticker: z.string().optional(),
    // Två former: drivarna år 1–10 (version 2, en tom ruta = null = som året före) och den första formen – tillväxt och
    // EBIT-marginal år 1–3, ett tal för år 4–10 och avskrivningarna i procent. src/lib/dcf.ts (normalisera) läser båda.
    // Sedan 1 november 2026 också förvärven och förvärvsavskrivningarna (ppa) – frivilliga rader – marginalradens drivare
    // (EBIT eller EBITA) och om förvärvsavskrivningarna är avdragsgilla.
    antaganden: z
      .union([
        z.looseObject({
          version: z.literal(2),
          ...Object.fromEntries(
            ['tillvaxt', 'ebitda', 'marginal', 'capex', 'rorelsekapital', 'skatt', 'ovriga', 'sbc', 'leasing', 'brutto', 'ranta', 'utdelning', 'kortfristiga', 'skuldandel'].map((d) => [
              d,
              z.array(z.number().nullable()).length(10),
            ]),
          ),
          ppa: z.array(z.number().nullable()).length(10).optional(),
          forvarv: z.array(z.number().nullable()).length(10).optional(),
          drivare: z.enum(['ebit', 'ebita']).optional(),
          ppa_avdrag: z.boolean().optional(),
          avkastningskrav: z.number(),
          laneranta: z.number(),
          g: z.number(),
          terminal: z.union([z.literal(1), z.literal(2)]),
          terminal_roic: z.number().nullable().default(null),
          mitt_ar: z.boolean().default(true),
        }),
        z.looseObject({
          tillvaxt: z.array(z.number()).length(3),
          marginal: z.array(z.number()).length(3),
          tillvaxt_mellan: z.number(),
          marginal_mellan: z.number(),
          capex: z.number(),
          avskrivningar: z.number(),
          rorelsekapital: z.number(),
          skatt: z.number(),
          avkastningskrav: z.number(),
          laneranta: z.number(),
          g: z.number(),
          terminal: z.union([z.literal(1), z.literal(2)]),
          terminal_roic: z.number().nullable().default(null),
          mitt_ar: z.boolean().default(true),
        }),
      ])
      .optional(),
    bas: z
      .looseObject({
        ar: z.number().int(),
        omsattning: z.number(),
        rorelsekapital: z.number(),
        investerat: z.number().nullable().default(null),
        nettoskuld: z.number(),
        aktier: z.number(),
        kurs: z.number(),
        fx: z.number(),
        rapportvaluta: z.string(),
        kursvaluta: z.string(),
        kalla: z.enum(['borsdata', 'egen']).default('borsdata'),
        period: z.string().optional(),
        /** Drivarna senaste helåret (procent) – det år 1 fylls från – och balansräkningen (miljoner): prognosens
         *  utgångsläge, sparat så att DCF:n går att räkna om likadant. */
        utfall: z.record(z.string(), z.number()).optional(),
        balans: z
          .looseObject({ kassa: z.number(), ks: z.number(), mat: z.number(), fin: z.number(), imm: z.number(), ovriga: z.number(), ta: z.number(), ls: z.number(), ek: z.number() })
          .nullable()
          .optional(),
        /** Helårets slut och värderingsdagen (nettoskuldens balansdag; null = helårets slut, som Excel-modellen), helårets
         *  nettoskuld när nettoskulden är en senare rapports, förvärvsavskrivningarna senaste helåret och bryggan till
         *  aktievärdet (miljoner): minoriteter, intressebolag, preferensaktier, pensioner och övrigt. */
        slut: dagText,
        dag: dagText,
        nettoskuld0: z.number().nullable().optional(),
        ppa0: z.number().nullable().optional(),
        /** Förvärvsavskrivningarna åren före senaste helåret, miljoner per år ({ "2024": 98.2 }) – för EBITA-historiken. */
        ppa_hist: z.record(z.string().regex(/^\d{4}$/), z.number().min(0)).nullable().optional(),
        brygga: z
          .looseObject({
            minoritet: z.number().optional(),
            intressebolag: z.number().optional(),
            preferens: z.number().optional(),
            pension: z.number().optional(),
            ovrigt: z.number().optional(),
          })
          .nullable()
          .optional(),
      })
      .optional(),
    resultat: z
      .looseObject({ varde: z.number(), uppsida: z.number().optional(), wacc: z.number().optional(), irr: z.number().optional(), tv_andel: z.number().optional() })
      .optional(),
    // En sparad simulering (simulering, sidan /portfoljsimulering/): scenariots namn (namn ovan), målvikterna per bolag
    // och resten (kassan) i procent, dagens vikter när den sparades (nu – för skuggportföljen), de nya bolagen som lagts
    // in för hand och inställningarna (storleken i miljoner kronor, deltagandet i procent av dagsvolymen, ADV-basen,
    // ordningen) och sammanfattningen (risken och handeln före och efter) när den sparades.
    vikter: z.record(z.string(), z.number().min(0).max(100)).optional(),
    nu: z.record(z.string(), z.number().min(0).max(100)).optional(),
    rest: z.number().min(0).max(100).optional(),
    nya: z
      .array(
        z.looseObject({
          id: z.string(),
          namn: z.string(),
          ticker: z.string().optional(),
          sektor: z.string().optional(),
          land: z.string().optional(),
          valuta: z.string().optional(),
          kurs: z.number().optional(),
          malkurs: z.number().optional(),
          adv_msek: z.number().optional(),
          borsvarde_msek: z.number().optional(),
          overtygelse: z.number().int().min(1).max(5).optional(),
          risk_reward: z.number().int().min(1).max(5).optional(),
          vol: z.number().optional(),
        }),
      )
      .default([]),
    installningar: z
      .looseObject({
        storlek_msek: z.number().nullable().optional(),
        /** faktiskt = storleken var den faktiska portföljens värde när simuleringen sparades; eget = ett ifyllt värde. */
        varde: z.enum(['faktiskt', 'eget']).optional(),
        deltagande: z.number().optional(),
        adv_bas: z.string().optional(),
        ordning: z.string().optional(),
      })
      .optional(),
    sammanfattning: z.record(z.string(), z.number().nullable()).optional(),
  }),
});

// ---------- Portföljkonstruktion ----------

const namngiven = z.looseObject({ id: z.string(), namn: z.string(), kort: z.string().optional() });
/** Reglerna för sidan Portföljkonstruktion och Claudes utkast per innehav (konstruktion/regler.yaml). */
const konstruktion = defineCollection({
  loader: file('konstruktion/regler.yaml', { parser: (text) => [{ id: 'konstruktion', ...(YAML.parse(text) ?? {}) }] }),
  schema: z.looseObject({
    modell: z
      .looseObject({
        exponent: z.number().positive().default(1),
        tak: z.number().positive().default(10),
        golv: z.number().nonnegative().default(1.5),
        ager_inte_under: z.number().nonnegative().default(4),
        avvikelse_flagga: z.number().positive().default(2),
      })
      .default({}),
    band: z.array(z.looseObject({ fran: z.number(), namn: z.string(), text: z.string().optional() })).default([]),
    balans: z
      .looseObject({
        faktor_tak: z.number().positive().default(25),
        faktor_varning: z.number().positive().default(20),
        drivare_min: z.number().int().positive().default(4),
        topp5_tak: z.number().positive().default(45),
        n_eff_min: z.number().positive().default(12),
        storsta_tak: z.number().positive().default(12),
      })
      .default({}),
    vardedrivare: z.array(namngiven).default([]),
    faktorer: z.array(namngiven).default([]),
    korgar: z.array(namngiven).default([]),
    utkast: z
      .record(
        z.string(),
        z.looseObject({
          korg: z.enum(['karna', 'tillvaxt', 'special']).optional(),
          vardedrivare: z.array(z.string()).default([]),
          faktorer: z.array(z.string()).default([]),
        }),
      )
      .default({}),
  }),
});

// ---------- Portföljsimulering ----------

const SPREAD_STANDARD = { mega: 2, large: 4, mid: 10, small: 25, micro: 50 };
/** Vid vilka affärer valutan växlas: köp, sälj eller båda (ett ord räcker för en). */
const vaxlingVid = z.preprocess((v) => (typeof v === 'string' ? [v] : v), z.array(z.enum(['kop', 'salj'])));

/** Reglerna för sidan Portföljsimulering (simulering/regler.yaml): storleken, deltagandet i dagsvolymen, kostnaden,
 *  storleksklasserna, riskmodellen, resten och UCITS-reglerna. */
const simuleringregler = defineCollection({
  loader: file('simulering/regler.yaml', { parser: (text) => [{ id: 'simulering', ...(YAML.parse(text) ?? {}) }] }),
  schema: z.looseObject({
    storlek_msek: z.record(z.string(), z.number().positive().nullable()).default({}),
    // Portföljerna som simuleras på sidan – alla när fältet saknas (Globalfond i Excel sedan 4 december 2026).
    simuleras: z.array(z.string()).optional(),
    deltagande: z.number().positive().max(100).default(10),
    adv_bas: z.preprocess((v) => String(v), z.enum(['20', '60', 'lagsta'])).default('lagsta'),
    ordning: z.enum(['salj-forst', 'parallellt']).default('salj-forst'),
    langsam: z.number().positive().default(30),
    kostnad: z
      .looseObject({
        courtage_bp: z.number().nonnegative().default(5),
        spread_bp: z
          .looseObject({ mega: z.number().default(2), large: z.number().default(4), mid: z.number().default(10), small: z.number().default(25), micro: z.number().default(50) })
          .default(SPREAD_STANDARD),
        paverkan_k: z.number().nonnegative().default(0.7),
        /** Valutaväxlingen i baspunkter för en affär i annan valuta än kronor, och vid vilka affärer. */
        valutavaxling_bp: z.number().nonnegative().default(0),
        valutavaxling_vid: vaxlingVid.default(['kop', 'salj']),
        /** Per portfölj: det som skiljer sig från standarden ovan (spread_bp kan vara ett tal för alla storleksklasser). */
        portfoljer: z
          .record(
            z.string(),
            z.looseObject({
              courtage_bp: z.number().nonnegative().optional(),
              spread_bp: z
                .union([
                  z.number().nonnegative(),
                  z.looseObject({ mega: z.number().optional(), large: z.number().optional(), mid: z.number().optional(), small: z.number().optional(), micro: z.number().optional() }),
                ])
                .optional(),
              paverkan_k: z.number().nonnegative().optional(),
              valutavaxling_bp: z.number().nonnegative().optional(),
              valutavaxling_vid: vaxlingVid.optional(),
            }),
          )
          .default({}),
      })
      .default({ courtage_bp: 5, spread_bp: SPREAD_STANDARD, paverkan_k: 0.7, valutavaxling_bp: 0, valutavaxling_vid: ['kop', 'salj'], portfoljer: {} }),
    storlek_usd_mdr: z
      .looseObject({ mega: z.number().default(200), large: z.number().default(10), mid: z.number().default(2), small: z.number().default(0.3) })
      .default({ mega: 200, large: 10, mid: 2, small: 0.3 }),
    agarandel_flagga: z.number().positive().default(2),
    /** Röstfaktorn per bolag – röster per aktie i aktieslaget jag äger delat med bolagets genomsnitt. */
    roster: z.record(z.string(), z.looseObject({ faktor: z.number().positive(), kalla: z.string().optional() })).default({}),
    /** Beloppen i tusental kronor när portföljen är mindre än så här många miljoner kronor. */
    ksek_under_msek: z.number().positive().default(500),
    risk: z.looseObject({ min_veckor: z.number().int().positive().default(26), krympning: z.number().min(0).max(1).default(0.4) }).default({ min_veckor: 26, krympning: 0.4 }),
    rest: z.record(z.string(), z.looseObject({ namn: z.string(), kassa: z.boolean().default(true) })).default({}),
    ucits: z
      .looseObject({
        portfoljer: z.array(z.string()).default([]),
        max_bolag: z.number().default(10),
        grans: z.number().default(5),
        summa_over_grans: z.number().default(40),
      })
      .default({ portfoljer: [], max_bolag: 10, grans: 5, summa_over_grans: 40 }),
    /** Hur nära en gräns en regel får ligga innan den visas som nära (gult) – i procent av gränsen. */
    nara: z.number().min(0).max(50).default(10),
  }),
});

/** Likviditeten och kurshistoriken för Portföljsimulering (bevakning/data/likviditet.yaml), som kursjobbet skriver:
 *  dagsvolymen, börsvärdet och veckokurserna per bolag och index. */
const likviditet = defineCollection({
  loader: file('bevakning/data/likviditet.yaml', { parser: (text) => [{ id: 'likviditet', ...(YAML.parse(text) ?? {}) }] }),
  schema: z.looseObject({
    datum: z.preprocess((v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v), z.string().nullable().optional()),
    hamtat: z.preprocess((v) => (v == null ? null : String(v)), z.string().nullable().optional()),
    veckor: z.array(z.preprocess((v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v), z.string())).default([]),
    index: z.record(z.string(), z.looseObject({ kalla: z.string().optional(), valuta: z.string().default('SEK'), kurs_v: z.array(z.number().nullable()).default([]) })).default({}),
    bolag: z
      .record(
        z.string(),
        z.looseObject({
          kalla: z.string().optional(),
          valuta: z.string().default('SEK'),
          kurs: z.number().nullable().optional(),
          adv20: z.number().nullable().optional(),
          adv60: z.number().nullable().optional(),
          median60: z.number().nullable().optional(),
          oms20: z.number().nullable().optional(),
          oms60: z.number().nullable().optional(),
          /** Omsättningens valuta när volymen kommer ur Yahoo Finance i en annan valuta än kursen. */
          oms_valuta: z.string().optional(),
          /** Var volymen kommer ifrån när det inte är kursens källa (Yahoo Finance för London, Toronto, Milano, Frankfurt). */
          volym: z.string().optional(),
          borsvarde: z.number().nullable().optional(),
          namn: z.string().optional(),
          yahoo: z.string().optional(),
          kandidat: z.boolean().optional(),
          kurs_v: z.array(z.number().nullable()).default([]),
        }),
      )
      .default({}),
  }),
});

// ---------- DCF ----------

/** Reglerna för DCF:n (dcf/regler.yaml): standardvärdena för ett nytt bolag och chockerna i tornadon och känsligheten. */
const dcfregler = defineCollection({
  loader: file('dcf/regler.yaml', { parser: (text) => [{ id: 'dcf', ...(YAML.parse(text) ?? {}) }] }),
  schema: z.looseObject({
    standard: z
      .looseObject({
        avkastningskrav: z.number().min(1).max(30).default(9),
        laneranta: z.number().min(0).max(30).default(5),
        g: z.number().min(-5).max(10).default(2),
        skatt: z.number().min(0).max(60).default(22),
        terminal: z.union([z.literal(1), z.literal(2)]).default(2),
        mitt_ar: z.boolean().default(true),
        ppa_avdrag: z.boolean().default(false),
      })
      .default({}),
    chocker: z
      .looseObject({
        tillvaxt: z.number().positive().default(1),
        marginal: z.number().positive().default(1),
        capex: z.number().positive().default(0.5),
        rorelsekapital: z.number().positive().default(2),
        skatt: z.number().positive().default(2),
        wacc: z.number().positive().default(0.5),
        g: z.number().positive().default(0.5),
      })
      .default({}),
    kanslighet: z
      .looseObject({
        krav: z.array(z.number()).default([-2, -1, 0, 1, 2]),
        g: z.array(z.number()).default([-1, -0.5, 0, 0.5, 1]),
      })
      .default({}),
  }),
});

// ---------- Möjlighetstavlan ----------

/** Reglerna för sidan Möjligheter (mojligheter/regler.yaml): horisonten, WACC och det som kravet på eget kapital räknas
 *  med, kravet när det sätts direkt, och vad målkursen betyder. ribba och standard är kvar för äldre läsare, oanvända. */
const mojligheter = defineCollection({
  loader: file('mojligheter/regler.yaml', { parser: (text) => [{ id: 'mojligheter', ...(YAML.parse(text) ?? {}) }] }),
  schema: z.looseObject({
    horisont: z.number().int().min(1).max(15).default(5),
    /** WACC i procent – kravet på eget kapital räknas ur den med låneräntan, skatten och bolagets D/V. */
    wacc: z.number().min(0).max(30).default(8),
    laneranta: z.number().min(0).max(30).default(5),
    skatt: z.number().min(0).max(60).default(22),
    /** Kravet på eget kapital när D/V saknas eller ligger utanför dv_granser (banker, fastighets- och investmentbolag). */
    krav_direkt: z.number().min(0).max(40).default(8),
    dv_granser: z.tuple([z.number(), z.number()]).default([-0.5, 0.6]),
    /** Kravet satt för ett visst bolag: { bolag-id: procent }. */
    krav_bolag: z.record(z.string(), z.number()).default({}),
    ribba: z.number().min(0).max(30).default(8),
    /** idag = målkursen är värdet per aktie i dag; om-ett-ar = värdet om ett år (då räknas den tillbaka ett år). */
    malkursen: z.enum(['idag', 'om-ett-ar']).default('idag'),
    standard: z
      .looseObject({
        karna: z.number().default(8),
        tillvaxt: z.number().default(10),
        special: z.number().default(5),
        utan: z.number().default(7),
      })
      .default({ karna: 8, tillvaxt: 10, special: 5, utan: 7 }),
  }),
});

// ---------- Förvaltarbokslutet ----------

/** Kvartalets vikter per portfölj (bokslut/ÅÅÅÅ-Qn.yaml), sparade när kvartalet är slut – så att ett avslutat kvartal
 *  räknas med de vikter som gällde då och inte ändras när portföljfilerna ändras. Skrivs av kursjobbet
 *  (scripts/bokslut_vikter.py) och ändras inte. */
const bokslut = defineCollection({
  loader: glob({ pattern: '[0-9][0-9][0-9][0-9]-Q[1-4].yaml', base: './bokslut', generateId: ({ entry }) => entry.replace(/\.yaml$/, '') }),
  schema: z.looseObject({
    kvartal: z.string().regex(/^\d{4}-Q[1-4]$/),
    sparad: z.string().optional(),
    portfoljer: z
      .record(
        z.string(),
        z.looseObject({
          per: datum.nullable(),
          kalla: z.string().optional(),
          vikter: z.record(z.string(), z.number().nullable()).default({}),
        }),
      )
      .default({}),
  }),
});

const beslutsnoteringar = defineCollection({
  loader: glob({ pattern: '*.md', base: './beslutslogg' }),
  schema: z.looseObject({ titel: z.string() }),
});

// ---------- Bevakning: rapportkalendern och agenternas signaler ----------

/** Utdelningarna för innehaven ur Börsdata (bevakning/utdelningar.yaml), som kursjobbet skriver om vid varje körning. */
const utdelningar = defineCollection({
  loader: file('bevakning/utdelningar.yaml', {
    parser: (text) =>
      (YAML.parse(text)?.utdelningar ?? []).map((r: Record<string, unknown>, i: number) => ({ id: `${r.bolag}-${r.exdag}-${i}`, ...r })),
  }),
  schema: z.looseObject({
    bolag: z.string(),
    exdag: datum,
    belopp: z.number(),
    valuta: z.string().nullable().optional(),
    typ: z.string().optional(),
  }),
});

// ---------- Bevakningslistan (sidan /bevakningslista/, src/lib/bevakningslista.ts) ----------
// Startlistan (bevakningslista/lista.yaml – peerna ur drivare och de indextunga bolagen, Claudes utkast) och kursjobbets
// siffror för bolagen på listan och innehaven (bevakning/data/bevakningslista.yaml – kursen, utvecklingen, multiplarna,
// börsvärdet och nästa rapport). Det jag sparar på sajten står i dagboken (typ bevakningslista) och gäller före startlistan.
const bevakningsRad = z.looseObject({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
  namn: z.string(),
  ticker: z.string().optional(),
  roll: z.enum(['peer', 'kund', 'leverantor', 'index', 'tema', 'mote', 'lage']),
  till: z.array(z.string()).default([]),
  niva: z.enum(['folj', 'noga']).default('folj'),
  kalla: z.string().optional(),
  not: z.string().optional(),
  /** Mina ord ordagrant, för ett bolag jag lagt till i chatten ("bevaka …", kalla: chatten), och dagen det lades till. */
  varfor: z.string().optional(),
  datum: z.coerce.date().optional(),
});
const bevakningslista = defineCollection({
  loader: file('bevakningslista/lista.yaml', { parser: (text) => [{ id: 'lista', ...(YAML.parse(text) ?? {}) }] }),
  schema: z.looseObject({
    datum: z.coerce.date(),
    index: z
      .record(
        z.string(),
        z.looseObject({
          namn: z.string(),
          portfolj: z.string().optional(),
          per: z.coerce.date().optional(),
          kalla: z.string().optional(),
          url: z.string().optional(),
          vikter: z.record(z.string(), z.number()).default({}),
        }),
      )
      .default({}),
    bolag: z.array(bevakningsRad).default([]),
  }),
});
/** Kursjobbets siffror per bolag (delen bevakningslista i scripts/kurser_borsdata.py). */
const bevakningsTal = z.looseObject({
  namn: z.string().optional(),
  kalla: z.string().optional(),
  valuta: z.string().nullable().optional(),
  kurs: z.number().nullable().optional(),
  kursdag: dagText,
  utv_1m: z.number().nullable().optional(),
  utv_3m: z.number().nullable().optional(),
  utv_ar: z.number().nullable().optional(),
  utv_12m: z.number().nullable().optional(),
  borsvarde: z.number().nullable().optional(),
  pe: z.number().nullable().optional(),
  evebit: z.number().nullable().optional(),
  rapport: dagText,
  rapport_typ: z.string().nullable().optional(),
});
const bevakningsdata = defineCollection({
  loader: file('bevakning/data/bevakningslista.yaml', { parser: (text) => [{ id: 'data', ...(YAML.parse(text) ?? {}) }] }),
  schema: z.looseObject({
    uppdaterad: z.coerce.date().nullable().optional(),
    bolag: z.record(z.string(), bevakningsTal).nullable().optional().transform((v) => v ?? {}),
    innehav: z.record(z.string(), bevakningsTal).nullable().optional().transform((v) => v ?? {}),
    ej_hittade: z.array(z.string()).nullable().optional().transform((v) => v ?? []),
  }),
});
/** Bevakningslistans rapporter (delen bevakningslista i scripts/kurser_borsdata.py): rapportdagen ur Börsdatas
 *  rapportkalender och stängningarna kring den som [dag, kurs] – före, på och efter rapportdagen. Sidan Rapporter
 *  räknar kursreaktionen ur dem (src/lib/bevakningsrapporter.ts). Filen skrivs första gången kursjobbet kör delen;
 *  innan dess är samlingen tom. */
const stangningDag = z.preprocess((v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v), z.string().regex(/^\d{4}-\d{2}-\d{2}$/));
const stangning = z.tuple([stangningDag, z.number()]).nullable().optional();
/** En fil som ett jobb skriver första gången det kör: saknas den är samlingen tom (file() lämnar annars förra byggets
 *  poster kvar i Astros cache och loggar ett fel). */
function valfriFil(fil: string, parser: (text: string) => Record<string, unknown>[]): Loader {
  const bas = file(fil, { parser });
  return {
    name: 'valfri-fil',
    load: async (ctx) => {
      if (!existsSync(new URL(fil, ctx.config.root))) {
        ctx.store.clear();
        return;
      }
      return bas.load(ctx);
    },
  };
}
const bevakningsrapporter = defineCollection({
  loader: valfriFil('bevakning/data/bevakningsrapporter.yaml', (text) => [{ id: 'data', ...(YAML.parse(text) ?? {}) }]),
  schema: z.looseObject({
    rapporter: z
      .array(
        z.looseObject({
          bolag: z.string(),
          datum: z.coerce.date(),
          rapport: z.string().default('Rapport'),
          fore: stangning,
          dag: stangning,
          efter: stangning,
        }),
      )
      .nullable()
      .optional()
      .transform((v) => v ?? []),
  }),
});
/** De avfärdade på analyslistan (delen avfardade i scripts/kurser_borsdata.py): kursen den dag jag sa nej, efter 1, 3, 6 och
 *  12 månader och nu, mot OMXSPI eller MSCI ACWI i kronor – för Nejen i Analysdatabanken och på sidan Facit
 *  (src/lib/analysdatabank.ts, arkivet). Filen skrivs första gången kursjobbet kör delen; innan dess är samlingen tom. */
const avfardadPunkt = z
  .looseObject({
    dag: stangningDag,
    kurs: z.number(),
    utv: z.number().nullable().optional(),
    utv_kr: z.number().nullable().optional(),
    index_kr: z.number().nullable().optional(),
    mot_index: z.number().nullable().optional(),
  })
  .nullable()
  .optional();
const avfardadeTal = defineCollection({
  loader: valfriFil('bevakning/data/avfardade.yaml', (text) => {
    const d = YAML.parse(text) ?? {};
    return Object.entries(d.bolag ?? {}).map(([id, v]) => ({ id, ...(v as Record<string, unknown>) }));
  }),
  schema: z.looseObject({
    avfardad: stangningDag,
    valuta: z.string().nullable().optional(),
    index: z.string().nullable().optional(),
    kalla: z.string().nullable().optional(),
    da: avfardadPunkt,
    '1m': avfardadPunkt,
    '3m': avfardadPunkt,
    '6m': avfardadPunkt,
    '12m': avfardadPunkt,
    nu: avfardadPunkt,
  }),
});

/** Idégenereringens facit (delen ideer i scripts/kurser_borsdata.py): bolagen på långlistorna – föreslagna, bortvalda och
 *  olästa – med kursen sedan körningen mot index, räknad som för de avfärdade. Sidan /ideer/facit/ (src/lib/idefacit.ts). */
const ideTal = defineCollection({
  loader: valfriFil('bevakning/data/ideer.yaml', (text) => {
    const d = YAML.parse(text) ?? {};
    return Object.entries(d.bolag ?? {}).map(([id, v]) => ({ id, ...(v as Record<string, unknown>) }));
  }),
  schema: z.looseObject({
    namn: z.string(),
    foreslagen: stangningDag,
    slag: z.enum(['ide', 'bortvald', 'olast']),
    vagar: z.array(z.string()).default([]),
    typ: z.string().nullable().optional(),
    prio: z.number().int().nullable().optional(),
    kort: z.record(z.string(), z.number()).nullable().optional(),
    sektor: z.string().nullable().optional(),
    korning: z.string().nullable().optional(),
    valuta: z.string().nullable().optional(),
    index: z.string().nullable().optional(),
    da: avfardadPunkt,
    '1m': avfardadPunkt,
    '3m': avfardadPunkt,
    '6m': avfardadPunkt,
    '12m': avfardadPunkt,
    nu: avfardadPunkt,
  }),
});
/** Förberedelserna inför ett möte (knappen Förbered möte, prompter/motesforberedelse.md): Claudes frågeguide, en fil per
 *  förberedelse (motesforberedelser/ÅÅÅÅ/ÅÅÅÅ-MM-DD-HHMM-<bolag>.md). Fälten i motesforberedelser/_om-motesforberedelser.md. */
const motesforberedelser = defineCollection({
  loader: dokumentLoader('motesforberedelser'),
  schema: z.looseObject({
    bolag: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
    namn: z.string(),
    datum,
    skriven: z.coerce.date(),
    titel: z.string().optional(),
    version: z.string().optional(),
    modell: z.string().optional(),
  }),
});

/** Filerna under bevakning/data/ med ett bolag per post (nyckeltal, konsensus, estimatrevisioner): id = bolagets id. */
function perBolag(fil: string, nyckel = 'bolag') {
  return defineCollection({
    loader: file(fil, {
      parser: (text) => {
        const d = YAML.parse(text) ?? {};
        return Object.entries(d[nyckel] ?? {}).map(([id, v]) => ({ id, datum: d.datum, ...(v as Record<string, unknown>) }));
      },
    }),
    schema: z.looseObject({ datum: z.any().optional() }),
  });
}
/** Rapporterade nyckeltal ur Börsdata (bakåtblickande), per bolag. */
const nyckeltal = perBolag('bevakning/data/nyckeltal.yaml');
/** Modular Finances konsensus inför rapporterna (framåtblickande), per bolag: en lista av poster. */
const konsensus = defineCollection({
  loader: file('bevakning/data/konsensus.yaml', {
    parser: (text) => {
      const d = YAML.parse(text) ?? {};
      return Object.entries(d.bolag ?? {}).map(([id, v]) => ({ id, datum: d.datum, poster: v }));
    },
  }),
  schema: z.looseObject({ datum: z.any().optional(), poster: z.array(z.looseObject({ datum: z.any(), rubrik: z.string(), lank: z.string() })).default([]) }),
});
/** Agenten Estimatrevisioners bedömning per bolag (Claudes bedömning, inte konsensus). */
const estimatrevisioner = perBolag('bevakning/data/estimatrevisioner.yaml');
/** Siffrorna per rapport (bevakning/data/rapportutfall.yaml, agenten Rapportkortet): utfallet och guidningen mot
 *  konsensus och Claudes uppskattning av hur analytikernas estimat för de kommande tolv månaderna ändras efter
 *  rapporten. id = rapportsidans id (eller bolag och period); står samma rapport två gånger gäller den sista. Sidan
 *  Rapporter och bolagssidan läser dem (src/lib/rapportutfall.ts). */
const utfallTal = z.number().nullable().optional();
const rapportutfall = defineCollection({
  loader: file('bevakning/data/rapportutfall.yaml', {
    parser: (text) => {
      const per = new Map<string, Record<string, unknown>>();
      for (const r of (YAML.parse(text)?.rapporter ?? []) as Record<string, unknown>[]) per.set(String(r.rapport ?? `${r.bolag}-${r.period}`), r);
      return [...per].map(([id, r]) => ({ id, ...r }));
    },
  }),
  schema: z.looseObject({
    rapport: z.string().optional(),
    bolag: z.string(),
    period: z.string(),
    datum,
    skriven: datum.optional(),
    /** Dagen kursen reagerade, när den inte följer av rapportens dag och klockslag (src/lib/rapportutfall.ts). */
    kursdag: datum.optional(),
    utfall: z
      .array(
        z.looseObject({
          matt: z.string(),
          enhet: z.string().default(''),
          utfall: utfallTal,
          vantat: utfallTal,
          fjol: utfallTal,
          /** lagre för mått där lägre är bättre (kostnader, kreditförluster, CPA, bortfall). */
          battre: z.enum(['hogre', 'lagre']).optional(),
        }),
      )
      .default([]),
    konsensus: z.looseObject({ kalla: z.string().nullable().optional(), analytiker: z.number().int().nullable().optional() }).nullable().optional(),
    guidning: z
      .looseObject({
        andring: z.enum(['hojd', 'sankt', 'oforandrad', 'ny', 'ingen']).nullable().optional(),
        mot_konsensus: z.enum(['over', 'i-linje', 'under']).nullable().optional(),
        text: z.string().nullable().optional(),
      })
      .nullable()
      .optional(),
    revision: z
      .looseObject({
        omsattning: utfallTal,
        eps: utfallTal,
        osakerhet: z.enum(['låg', 'medel', 'hög']).nullable().optional(),
        grund: z.enum(['observerad', 'egen']).nullable().optional(),
        motivering: z.string().nullable().optional(),
      })
      .nullable()
      .optional(),
    kallor: z.string().nullable().optional(),
  }),
});
/** Årsrapporterna för DCF:n ur Börsdata (bakåtblickande), per bolag: tolv helår i rapportvalutan. */
const arsrapporter = perBolag('bevakning/data/arsrapporter.yaml');

/** Rapportkalendern för innehaven (bevakning/rapporter.yaml): sajten påminner om en översyn när dagen passerat. */
const rapporter = defineCollection({
  loader: file('bevakning/rapporter.yaml', {
    parser: (text) =>
      (YAML.parse(text)?.rapporter ?? []).map((r: Record<string, unknown>, i: number) => ({ id: `${r.bolag}-${r.datum}-${i}`, ...r })),
  }),
  schema: z.looseObject({
    bolag: z.string(),
    datum,
    rapport: z.string(),
    /** Klockslag i svensk tid, 'HH.MM', när bolaget angett ett. */
    tid: z.string().optional(),
    tid_kalla: z.string().optional(),
    /** Rapportcallet (telefonkonferensen/webcasten): klockslag i svensk tid 'HH.MM', dagen när den är en annan än
     *  rapportdagen, bolagets webcast-länk och källan. Bolagets sida hos Quartr står i bevakning/quartr.yaml. */
    call_tid: z.string().optional(),
    call_datum: datum.optional(),
    call_lank: z.string().url().optional(),
    call_kalla: z.string().optional(),
    bekraftad: z.boolean().default(true),
    kalla: z.string().optional(),
  }),
});

/** En fil per signal från en agent (bevakning/signaler/ÅÅÅÅ-MM-DD-<agent>-<bolag>.yaml). */
const signaler = defineCollection({
  loader: glob({ pattern: '**/[0-9]*.yaml', base: './bevakning/signaler', generateId: ({ entry }) => entry.split('/').pop()!.replace(/\.ya?ml$/, '') }),
  schema: z.looseObject({
    agent: z.string(),
    datum,
    bolag: z.string(),
    rubrik: z.string(),
    text: z.string().optional(),
    kalla: z.string().optional(),
    viktig: z.boolean().default(false),
    /** Nivån på den gemensamma skalan (bevakning/flode.yaml): info, bevaka eller agera. Äldre signaler saknar den. */
    niva: z.enum(['info', 'bevaka', 'agera']).optional(),
    /** Åt vilket håll signalen pekar för tesen – Sammanvägaren läser den. */
    riktning: z.enum(['positiv', 'negativ', 'blandad', 'neutral']).optional(),
    /** Punkten i Tes-banken som signalen rör. */
    tespunkt: z.string().optional(),
    /** Unik för händelsen, så att samma händelse aldrig signaleras två gånger. */
    nyckel: z.string().optional(),
    /** Dagboksinlägget som signalen gäller (t.ex. motargumentet till ett beslut) – visas under inlägget. */
    avser: z.string().optional(),
    /** Fler inlägg som signalen också gäller – t.ex. alla beslut i en serie delförsäljningar i samma bolag, som får ett
     *  gemensamt motargument i stället för ett var. Visas under vart och ett av dem. */
    avser_ocksa: z.array(z.string()).optional(),
  }),
});

/** Claudes granskningar av DCF:erna (knappen Granska med Claude på /dcf/<bolag>/, prompter/dcf-granskning.md): en fil per
 *  granskning i dcf/granskning/<bolag>/ÅÅÅÅ-MM-DD-HHMM.yaml, sparad av Workern och låst. Fälten i src/lib/dcfgranskning.ts;
 *  den senaste per bolag visas som infoknappar vid antagandena. */
const dcfgranskning = defineCollection({
  loader: glob({ pattern: '*/[0-9]*.yaml', base: './dcf/granskning', generateId: ({ entry }) => entry.replace(/\.yaml$/, '').replace('/', '-') }),
  schema: z.looseObject({
    bolag: z.string(),
    skriven: z.preprocess((v) => (v instanceof Date ? v.toISOString() : v), z.string()),
    modell: z.string(),
    punkter: z.array(z.looseObject({ id: z.string(), bedomning: z.string(), kommentar: z.string() })),
  }),
});

/** Mina Excelmodeller (DCF-mallen med Bloomberg-data), uppladdade på analyslistan när ett bolag tas till Djupanalys eller
 *  på Djupanalys-kortet (Workern POST /api/modell): en post per uppladdning i dcf/modeller/<bolag>/ÅÅÅÅ-MM-DD-HHMM.yaml.
 *  Excelfilen själv ligger i grenen filer (fältet fil). Fälten i dcf/modeller/_om-modeller.md; src/lib/modeller.ts. */
const dcfmodeller = defineCollection({
  loader: glob({ pattern: '*/[0-9]*.yaml', base: './dcf/modeller', generateId: ({ entry }) => entry.replace(/\.yaml$/, '').replace('/', '-') }),
  schema: z.looseObject({
    bolag: z.string(),
    namn: z.string(),
    uppladdad: z.preprocess((v) => (v instanceof Date ? v.toISOString() : v), z.string()),
    fil: z.string(),
    gren: z.string(),
    filnamn: z.string(),
    storlek: z.number(),
  }),
});

/** Agenternas prompter (bevakning/agenter/<namn>.md); mallen och de gemensamma reglerna (_…) räknas inte. */
const agenter = defineCollection({
  loader: glob({ pattern: '[!_]*.md', base: './bevakning/agenter' }),
  schema: z.looseObject({
    namn: z.string(),
    titel: z.string(),
    version: z.coerce.string().optional(),
    datum: datum.optional(),
    /** Den schemalagda körningen agenten ingår i (t.ex. Kvällsbevakningen). */
    korning: z.string().optional(),
    schema: z.string().optional(),
    /** false = pausad: körningen hoppar över agenten. */
    aktiv: z.boolean().default(true),
    /** Datum när agenten togs bort – den körs inte, men filen och signalerna står kvar. */
    borttagen: datum.optional(),
  }),
});

/** Uppladdade transaktionslistor (transaktioner/ÅÅÅÅ-MM-DD-HHMM.yaml), sparade av sajten. En fil per uppladdning;
 *  varje affär har ett id (ÅÅÅÅ-MM-DD-bolag, fonden -globalfond) som blir postens id i Beslutsloggen. */
const transaktioner = defineCollection({
  loader: glob({ pattern: '[0-9]*.yaml', base: './transaktioner', generateId: ({ entry }) => entry.replace(/\.ya?ml$/, '') }),
  schema: z.looseObject({
    uppladdad: z.coerce.date(),
    kalla: z.string(),
    antal: z.number(),
    not: z.string().optional(),
    affarer: z.array(
      z.looseObject({
        id: z.string(),
        datum,
        bolag: z.string(),
        namn: z.string(),
        portfolj: z.string(),
        typ: z.enum(['kop', 'salj']),
        antal: z.number(),
        kurs: z.number(),
        valuta: z.string().optional(),
        belopp: z.number().optional(),
        konto: z.string().optional(),
        not: z.string().optional(),
      }),
    ),
  }),
});

/** Körningarna (bevakning/korningar.yaml): en schemalagd uppgift i Claude per körning, i filens ordning. */
const korningar = defineCollection({
  loader: file('bevakning/korningar.yaml', {
    parser: (text) =>
      (YAML.parse(text)?.korningar ?? []).map((k: Record<string, unknown>, i: number) => ({
        id: String(k.namn ?? i).toLowerCase().replace(/[åä]/g, 'a').replace(/ö/g, 'o').replace(/[^a-z0-9]+/g, '-'),
        ordning: i,
        ...k,
      })),
  }),
  schema: z.looseObject({
    namn: z.string(),
    ordning: z.number(),
    typ: z.enum(['brev', 'bevakning', 'mail', 'analys']),
    prompt: z.string().optional(),
    schema: z.string(),
    text: z.string().optional(),
    /** Modellen i den schemalagda uppgiften (speglas här när den ändras). */
    modell: z.string().optional(),
    /** De tunga körningarna: modellen som skriver, vald på sidan Agenter (uppgiften startar på Opus 5.5 och låter
     *  underagenter skriva med den). Saknas fältet har körningen inget modellval. */
    arbetsmodell: z.enum(['fable', 'opus']).optional(),
    /** Det senaste beskedet från knapparna på sidan Agenter som förts in (id:t på filen i bevakning/besked/). */
    besked: z.string().optional(),
    aktiv: z.boolean().default(true),
    borttagen: datum.optional(),
    // Driften (src/lib/drift.ts, raden på startsidan): schemat som cron i fem fält i svensk tid – samma uttryck som den
    // schemalagda uppgiften –, vad körningen lämnar i repot, minuterna efter starten då det ska finnas, första dagen ett
    // tillfälle räknas och – för en reserv – körningen den är reserv för.
    cron: z
      .string()
      .regex(/^\s*([0-9*,/-]+\s+){4}[0-9*,/-]+\s*$/, 'cron ska ha fem fält, t.ex. "56 5 * * 1-5"')
      .optional(),
    lamnar: z.enum(['dagsbrief', 'veckobrev', 'manadsbrev', 'forstudie', 'djupdykning', 'status', 'inget']).optional(),
    /** Breven: serien körningen lämnar, när det finns flera; annars huvudbrevet. */
    serie: z.string().optional(),
    marginal: z.number().int().positive().optional(),
    sedan: datum.optional(),
    reserv_for: z.string().optional(),
  }),
});

/** Signalflödet (bevakning/flode.yaml): nivåskalan och per agent vad den bevakar, källorna, regeln för agera och var
 *  signalen hamnar – en post per agent. Sidan Agenter ritar flödet ur den. */
const flode = defineCollection({
  loader: file('bevakning/flode.yaml', {
    parser: (text) => Object.entries(YAML.parse(text)?.agenter ?? {}).map(([id, a]) => ({ id, ...(a as Record<string, unknown>) })),
  }),
  schema: z.looseObject({
    bevakar: z.string(),
    kallor: z.string(),
    agera: z.string().nullable().optional(),
    standard: z.enum(['info', 'bevaka', 'agera']),
    notis: z.boolean().default(true),
    hamnar: z.array(z.string()).default([]),
  }),
});

/** Senaste körningen per bevakningskörning (bevakning/status/<körning>.yaml), skriven av körningen själv. */
const korningstatus = defineCollection({
  loader: glob({ pattern: '*.yaml', base: './bevakning/status' }),
  schema: z.looseObject({
    korning: z.string(),
    senast: z.coerce.date(),
    agenter: z.record(z.string(), z.number().int().min(0)).default({}),
    luckor: z.string().nullable().optional(),
  }),
});

// Gränserna för påminnelserna (bevakning/regler.yaml). Saknas ett värde gäller standardvärdet i src/lib/oversyn.ts.
const tal = z.number().positive().nullable().optional();
const regler = defineCollection({
  loader: file('bevakning/regler.yaml', { parser: (text) => [{ id: 'regler', ...(YAML.parse(text) ?? {}) }] }),
  schema: z.looseObject({
    portfoljer: z.array(z.string()).nullable().optional(),
    rapport: z.looseObject({ dagar_bakat: tal }).nullable().optional(),
    handelse: z.looseObject({ flaggor: z.array(z.enum(['atgard', 'bevaka', 'ljuspunkt'])).nullable().optional(), dagar_bakat: tal }).nullable().optional(),
    kurs: z.looseObject({ sedan_oversyn: tal, jamfor_dagar: tal, en_dag: tal }).nullable().optional(),
    malkurs: z.looseObject({ nara: tal }).nullable().optional(),
    oversyn: z.looseObject({ senast_dagar: tal }).nullable().optional(),
    stora_utfall: z
      .looseObject({ grans: z.looseObject({ '3m': tal, '6m': tal, '12m': tal }).nullable().optional(), fonster_dagar: tal })
      .nullable()
      .optional(),
    /** Rapporterna att läsa (Att göra): innehaven i portföljerna, rapporter från och med fran. */
    rapportlasning: z.looseObject({ portfoljer: z.array(z.string()).nullable().optional(), fran: datum.nullable().optional() }).nullable().optional(),
    /** Kön (src/lib/koer.ts): Dagens fem, tiden per sak, viktigheten, backloggen och standarduppföljningen av besluten. */
    kon: z
      .looseObject({
        dagens: tal,
        per_ko: tal,
        ihop_fran: tal,
        minuter: z.record(z.string(), z.number()).nullable().optional(),
        vikt: z.record(z.string(), z.number()).nullable().optional(),
        bradskande: tal,
        passerat: tal,
        innehavsvikt: tal,
        backlogg_dagar: z.record(z.string(), z.number()).nullable().optional(),
        uppfoljning_manader: z.array(z.number()).nullable().optional(),
      })
      .nullable()
      .optional(),
  }),
});

// ---------- Kurser och kursnivåer ----------

// Ett tal är en kurs i kronor; annars kurs och valuta (EUR, USD … eller GBX för pence).
const kurs = z.union([z.number(), z.looseObject({ kurs: z.number(), valuta: z.string() })]);

/** En fil per handelsdag i kurser/: stängningskurser, valutor och jämförelseindex. */
const kurser = defineCollection({
  loader: glob({ pattern: '*.yaml', base: './kurser' }),
  schema: z.looseObject({
    datum,
    kalla: z.string().optional(),
    valutor: z.record(z.string(), z.number()).default({}),
    index: z.record(z.string(), z.number()).default({}),
    kurser: z.record(z.string(), kurs),
    harledda: z.array(z.string()).default([]),
  }),
});

/** Kursnivåer ur analyserna (tesbank/kursnivaer.yaml). */
const kursnivaer = defineCollection({
  loader: file('tesbank/kursnivaer.yaml', { parser: (text) => YAML.parse(text).nivaer }),
  schema: z.looseObject({
    bolag: z.string(),
    tes: z.string().optional(),
    punkt: z.string().optional(),
    typ: z.enum(['handling', 'varde']),
    niva: z.number(),
    valuta: z.string().default('SEK'),
    riktning: z.enum(['over', 'under']),
    namn: z.string(),
    kalla: z.string(),
    stangd: z.looseObject({ datum, skal: z.string() }).optional(),
  }),
});

// ---------- Portfölj och prompter ----------

const innehav = defineCollection({
  loader: innehavLoader(),
  schema: z.looseObject({
    portfolj: z.string(),
    bolag_id: z.string(),
    bolag: z.string(),
    ticker: z.string(),
    bors: z.string(),
    vikt: z.number().nullable(),
    vikt_text: z.string(),
    sektor: z.string(),
    drivare: z.string(),
    bevakning: z.string(),
    alias: z.array(z.string()).default([]),
    tes: z.string().optional(),
    utkast: z.boolean().optional(),
    salt: datum.optional(),
    /** Antalet aktier per portföljens antal_per (frivilligt) – Portföljsimulering räknar värdet och vikterna i dag ur det. */
    antal: z.number().int().nonnegative().nullable().optional(),
  }),
});

const portfoljer = defineCollection({
  loader: portfoljerLoader(),
  schema: z.looseObject({
    namn: z.string(),
    beskrivning: z.string().optional(),
    index: z.string().nullable().optional(),
    per: datum.nullable().optional(),
    /** Dagen innehavens antal aktier (antal) gäller; affärerna i transaktionslistorna efter den dagen läggs till. */
    antal_per: datum.nullable().optional(),
    /** Dagen portföljen avslutades (allt sålt) – statistiken mäts bara till den dagen. */
    avslutad: datum.nullable().optional(),
    /** Dagen jag började förvalta portföljen (frivillig) – förvaltarbokslutet räknar inget kvartal före den. */
    start: datum.nullable().optional(),
    /** Portföljen vars bedömningar (övertygelse, risk/reward, korg, värdedrivare, faktorer) gäller för ett innehav som
     *  saknar en egen bedömning här (PA-Mini → PA). En egen bedömning går före. */
    bedomning_fran: z.string().nullable().optional(),
    /** Facit och Skicklighet räknar bara affärerna från och med den dagen (PA-Mini: före 4 augusti 2026 fick jag inte
     *  handla som jag ville). */
    facit_fran: datum.nullable().optional(),
    /** Fondinnehaven (PA-Mini): värdet i kronor per fond på dagen per – Portföljsimulering räknar dem som en post. */
    fonder: z
      .object({ per: datum, lista: z.array(z.object({ namn: z.string(), varde: z.number().nonnegative() })) })
      .nullable()
      .optional(),
    /** Kassan (Globalfond): likvider och valutaterminer i kronor på dagen per – Portföljsimulering räknar den in i
     *  portföljens värde med antalet aktier, så att vikterna blir andelen av hela fondens värde (resten Kassa). */
    kassa: z.object({ per: datum, varde: z.number() }).nullable().optional(),
    not: z.string().optional(),
    ordning: z.number(),
    fil: z.string(),
  }),
});

// Texterna (texter/ÅÅÅÅ/ÅÅÅÅ-MM-DD-<slag>-<kortnamn>.md): Claudes utkast till ett mail eller ett blogginlägg
// (prompter/text.md) – till vem, temat, bolagen och underlaget (det sparade, besluten och dagboksinläggen texten bygger
// på). Om texten skickats eller publicerats står i dagboken (typ text), med den slutliga versionen när jag ändrat något.
const texter = defineCollection({
  loader: glob({ pattern: '**/[0-9]*.md', base: './texter', generateId: ({ entry }) => entry.split('/').pop()!.replace(/\.md$/, '') }),
  schema: z.looseObject({
    titel: z.string(),
    /** Dagen utkastet skrevs. */
    datum,
    slag: z.enum(['mail', 'blogg']),
    /** Mottagaren i klartext ("Kollegorna", "Bloggen"). */
    till: z.string().optional(),
    /** Mailets ämnesrad. */
    amne: z.string().optional(),
    ingress: z.string().optional(),
    /** Portföljerna texten tar upp (pa, globalfond) – ett blogginlägg bara pa. */
    portfoljer: z.array(z.string()).default([]),
    tema: z.string().optional(),
    bolag: z.array(z.string()).default([]),
    /** Det sparade texten bygger på (sparade posters id, sp-…), besluten (Beslutsloggens id) och dagboksinläggen. */
    underlag: z.array(z.string()).default([]),
    beslut: z.array(z.string()).default([]),
    dagbok: z.array(z.string()).default([]),
    prompt: z.string().optional(),
  }),
});

const prompter = defineCollection({
  loader: glob({ pattern: '*.md', base: './prompter' }),
  schema: z.looseObject({
    titel: z.string(),
    version: z.string(),
    datum,
    ersatter: z.string().optional(),
  }),
});

/** Handboken (handbok/NN-<kapitel>.md): en fil per kapitel sedan 13 november 2026, i ordningen `ordning`; 00 är
 *  inledningen. Sidorna /handbok/ (innehållsförteckningen), /handbok/<kapitel>/ och /handbok/hela/. */
const handbok = defineCollection({
  loader: glob({ pattern: '*.md', base: './handbok' }),
  schema: z.looseObject({
    titel: z.string(),
    ordning: z.number(),
  }),
});

/** Prompternas versionshistorik (prompter/historik/<prompt>.md): vad som ändrats i varje version, nyast först. Den står
 *  utanför prompten, så att körningarna inte läser den, och visas under prompten på /prompter/<id>/. */
const prompthistorik = defineCollection({
  loader: glob({ pattern: '*.md', base: './prompter/historik' }),
  schema: z.looseObject({ titel: z.string().optional() }),
});

export const collections = {
  prompthistorik,
  texter,
  bevakningslista,
  bevakningsdata,
  avfardadeTal,
  ideTal,
  bevakningsrapporter,
  motesforberedelser,
  dag,
  vecka,
  manad,
  analyser,
  forstudier,
  djupdykningar,
  aianalyser,
  analysutkast,
  analysgranskningar,
  rapportsasong,
  sparring,
  moten,
  lasvart,
  ideer,
  rapportlasning,
  rapportdokument,
  transkript,
  bolagslage,
  gillar,
  teser,
  tesbank,
  beslut,
  beslutsnoteringar,
  dagbok,
  rapporter,
  utdelningar,
  nyckeltal,
  arsrapporter,
  dcfregler,
  dcfgranskning,
  dcfmodeller,
  konsensus,
  estimatrevisioner,
  rapportutfall,
  signaler,
  flode,
  agenter,
  transaktioner,
  korningar,
  korningstatus,
  regler,
  innehav,
  portfoljer,
  prompter,
  handbok,
  kurser,
  kursnivaer,
  konstruktion,
  mojligheter,
  bokslut,
  simuleringregler,
  likviditet,
};
