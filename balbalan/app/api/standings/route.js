import { standings } from '../../../lib/espn';
export const dynamic = 'force-dynamic';
// ?sport=foot (onglet Classements) ou ?sport=foot&league=fra.1 (onglet « Classement » d'une page match)
export async function GET(req) {
  const q = new URL(req.url).searchParams, sport = q.get('sport') || 'foot', league = q.get('league');
  const one = league && /^[\w.-]{1,40}$/.test(league) && (sport === 'foot' || sport === 'basket') ? league : null;
  try { return Response.json({ groups: await standings(sport, one) }, { headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=1200' } }); }
  catch (e) { return Response.json({ error: e.message }, { status: 502 }); }
}
