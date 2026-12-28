import { buildIndex } from '../../../lib/photo';
export const dynamic = 'force-dynamic';
export const maxDuration = 60; // la requête Wikidata prend ~40 s

// Mise à jour de l'annuaire des photos de joueurs de tennis (lib/photo.js).
// Lancée chaque lundi par la tâche planifiée Vercel (vercel.json), qui envoie « Authorization: Bearer <CRON_SECRET> ».
// À la main : https://<ton-site>/api/photo-index?key=<CRON_SECRET>
export async function GET(req) {
  const secret = process.env.CRON_SECRET, u = new URL(req.url);
  if (!secret || (u.searchParams.get('key') !== secret && req.headers.get('authorization') !== `Bearer ${secret}`))
    return Response.json({ error: 'non autorisé' }, { status: 401 });
  try { return Response.json({ joueurs: await buildIndex() }, { headers: { 'Cache-Control': 'no-store' } }); }
  catch (e) { return Response.json({ error: e.message }, { status: 502 }); }
}
