import { playerPhoto } from '../../../lib/photo';
export const dynamic = 'force-dynamic';
// ?name=Rafael Jodar → { url, credit, page } (photo Wikimedia) ou {} si aucune ; gardé longtemps en cache
export async function GET(req) {
  const name = (new URL(req.url).searchParams.get('name') || '').slice(0, 80);
  const p = await playerPhoto(name);
  return Response.json(p || {}, { headers: { 'Cache-Control': p ? 'public, s-maxage=2592000, stale-while-revalidate=604800' : 'public, s-maxage=86400' } });
}
