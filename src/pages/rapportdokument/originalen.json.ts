// Förteckningen över originalen till rapportdokumenten (rapportdokument/) för Workern: dokumentets id (<rapportens id>-
// <slag>) → adressen till originalet, formatet och en kontrollsumma av adressen. Workern (GET /api/originalet) hämtar bara
// adresser som står här – ingen öppen proxy – och rapportsidan visar PDF:en den ger (src/lib/originalet.ts); SEC:s
// HTML-dokument (kalla SEC) gör Workern till PDF. Byggs om vid varje bygge, så ett nytt dokument kan visas när sajten byggts.
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { originalId, originalVersion } from '../../lib/rapportlasning';

export const GET: APIRoute = async () => {
  const dokument = (await getCollection('rapportdokument')).sort((a, b) => originalId(a).localeCompare(originalId(b)));
  const ut: Record<string, { url: string; format: string; kalla?: string; v: string; sidor?: number; storlek_mb?: number }> = {};
  for (const d of dokument) {
    ut[originalId(d)] = {
      url: d.data.url,
      format: d.data.format,
      // SEC:s HTML-dokument gör Workern till PDF (worker/original.js, secPdf); andra HTML-original visas som text.
      ...(d.data.kalla ? { kalla: d.data.kalla } : {}),
      v: originalVersion(d),
      ...(d.data.sidor ? { sidor: d.data.sidor } : {}),
      ...(d.data.storlek_mb ? { storlek_mb: d.data.storlek_mb } : {}),
    };
  }
  return new Response(JSON.stringify(ut, null, 1) + '\n', { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
