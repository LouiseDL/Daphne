// Kön som JSON (dist/koer.json): samma köer och tal som startsidans Väntar på mig och Att göra, räknade i
// src/lib/koer.ts. Morgonbriefen bygger sajten och läser filen för raden Väntar på mig (prompter/morgonbrief.md),
// så att briefen, startsidan och Att göra alltid säger samma sak.
import type { APIRoute } from 'astro';
import { koerna } from '../lib/koer';
import { veckoplan, dennaVecka, type Plan } from '../lib/analyslista';
import { renRad } from '../lib/anteckningmd';
import { idag } from '../lib/data';

/** Veckoplanen i kort form: punkterna som ren text och om de är klara. */
const planen = (p: Plan | null) =>
  p
    ? {
        vecka: p.vecka,
        kalla: p.kalla,
        href: p.href,
        mal: p.mal.map((x) => ({ text: renRad(x.text), klar: x.klar })),
        gora: p.gora.map((x) => ({ text: renRad(x.text), klar: x.klar })),
      }
    : null;

export const GET: APIRoute = async () => {
  const ko = await koerna();
  const nu = dennaVecka();
  const nasta = dennaVecka(new Date(idag().getTime() + 7 * 86400000));
  const sak = (x: (typeof ko.saker)[number]) => ({ ko: x.ko, titel: x.titel, href: x.href, minuter: x.minuter, poang: x.poang, skal: x.skal });
  const ut = {
    /** Talet Väntar på mig: allt som väntar, utan backloggen (det som legat orört länge, första översynen,
     *  bedömningarna, målkurserna, bevakningslistan) och utan texterna och veckoplanen. */
    vantar: ko.antalVantar,
    /** Den uppskattade tiden för allt som väntar, i minuter (bevakning/regler.yaml, kon.minuter). */
    minuter: ko.minuter,
    /** Köerna som har något i, i kort form och brådskeordning – som i läget på startsidan. */
    delar: ko.delar,
    /** Dagens fem: de viktigaste sakerna just nu, med tid och poäng, och tiden för dem. */
    fem: ko.fem.map(sak),
    fem_minuter: ko.femMinuter,
    /** Backloggen: antalet saker och per kö – räknas inte i vantar. */
    backlogg: {
      antal: ko.antalBacklogg,
      koer: ko.backlogg.map((g) => ({ id: g.ko.id, namn: g.ko.namn, antal: g.saker.length })),
    },
    /** Alla köer: id, namn, antal (utan backloggen), backloggen, tiden, kort form, vart den leder och om den räknas i talet. */
    koer: ko.koer.map((k) => ({ id: k.id, namn: k.namn, antal: k.antal, backlogg: k.backlogg, minuter: k.minuter, kort: k.kort, text: k.text, href: k.href, vantar: k.vantar })),
    /** Veckoplanen för den här veckan och nästa – sedan 18 november 2026 veckosidan i anteckningsboken (fliken
     *  Veckoplanering), före det inlägget veckoplan: målen och att göra som ren text, klara eller inte; null utan plan. */
    veckoplan: { denna: planen(await veckoplan(nu)), nasta: planen(await veckoplan(nasta)) },
  };
  return new Response(JSON.stringify(ut, null, 2) + '\n', { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
