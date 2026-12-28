import { matchDetail, scoreboard } from '../../../lib/espn';
import { f1Detail } from '../../../lib/f1';
import { tennisBracket } from '../../../lib/bracket';
export const dynamic = 'force-dynamic';

// Tableau ESPN (positions, têtes de série) + nos scores en direct (plus frais) : on retrouve chaque match par ses joueurs,
// puis on ajoute son id (lien vers la page du match), son état, et les jeux / sets gagnés à jour.
const ids = s => String(s || '').split('-').filter(Boolean);
function withLive(rounds, list) {
  if (!rounds) return null;
  const key = a => a.sort().join(',');
  const byKey = new Map(list.map(x => [key([...ids(x.home.id), ...ids(x.away.id)]), x]));
  for (const r of rounds) for (const g of r.games) {
    const [a, b] = g.players;
    const x = a && b ? byKey.get(key([...a.ids, ...b.ids])) : null;
    if (x) {
      Object.assign(g, { id: x.id, league: x.league, state: x.state, start: x.start });
      for (const p of g.players) {
        const s = ids(x.home.id).includes(p.ids[0]) ? x.home : x.away;
        if (s.lines.length) { p.sets = s.lines.map(Number); p.tbs = []; }
      }
    } else g.state = /final/i.test(g.status) ? 'post' : 'pre';
    // sets gagnés (le set en cours ne compte pas) ; gagnant à la fin du match
    if (a && b) {
      const n = Math.max(a.sets.length, b.sets.length), live = g.state === 'live';
      a.won = 0; b.won = 0;
      for (let i = 0; i < n - (live ? 1 : 0); i++) { if (a.sets[i] > b.sets[i]) a.won++; else if (b.sets[i] > a.sets[i]) b.won++; }
      if (g.state === 'post' && x) { a.winner = a.won > b.won; b.winner = b.won > a.won; }
    }
  }
  return rounds;
}
export async function GET(req) {
  const p = new URL(req.url).searchParams, sport = p.get('sport'), league = p.get('league'), id = p.get('id'), date = p.get('date');
  try {
    let r = null;
    // pas de page « summary » ESPN pour le tennis ni la F1 : on part du tableau des scores
    if (sport !== 'tennis' && sport !== 'f1') { try { r = await matchDetail(sport, league, id); } catch {} }
    if (!r?.match) {
      const list = await scoreboard(sport, /^\d{8}$/.test(date || '') ? date : null), m = list.find(x => x.id === id);
      if (!m) return Response.json({ error: 'Match introuvable' }, { status: 404 });
      r = { match: sport === 'f1' ? await f1Detail(m) : m, stats: r?.stats || [], events: r?.events || [], lineups: r?.lineups || null };
      // tennis : tableau du tournoi = les autres matchs du même tournoi et du même tableau (simple / double), par date
      if (sport === 'tennis') r.draw = list.filter(x => x.tournament === m.tournament && x.draw === m.draw)
        .sort((a, b) => new Date(a.start) - new Date(b.start));
      // … et en arbre (1er tour → finale) quand la page « bracket » d'ESPN est lisible
      if (sport === 'tennis') r.bracket = withLive(await tennisBracket(m.eventId, m.drawId), r.draw);
    }
    // séance de F1 terminée : les résultats ne bougent plus → cache plus long
    const age = sport === 'f1' && r.match.state === 'post' ? 'public, s-maxage=300, stale-while-revalidate=600' : 'public, s-maxage=15, stale-while-revalidate=10';
    return Response.json(r, { headers: { 'Cache-Control': age } });
  } catch (e) { return Response.json({ error: e.message }, { status: 502 }); }
}
