// En anteckning för anteckningsboken (/anteckningar/, src/lib/bok.ts): texten som HTML, fälten för Ändra,
// Sparringpartnerns svar och de tidigare versionerna – hämtas när sidan öppnas i boken. Också de borttagna, så att
// en länk till en borttagen sida visar den med Återställ. src/lib/anteckningsbok.ts.
import type { APIRoute } from 'astro';
import { allaAnteckningar, type Anteckning } from '../../lib/anteckningar';
import { bokSidan } from '../../lib/anteckningsbok';

export async function getStaticPaths() {
  return (await allaAnteckningar()).map((a) => ({ params: { id: a.id }, props: { a } }));
}

export const GET: APIRoute = async ({ props }) => {
  const sidan = await bokSidan((props as { a: Anteckning }).a);
  return new Response(JSON.stringify(sidan), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
