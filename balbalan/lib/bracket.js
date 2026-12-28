// Tableau d'un tournoi de tennis (arbre : 1er tour → finale), lu sur la page « bracket » d'ESPN.
// ESPN n'a pas d'API pour la position des matchs dans le tableau : la page web la donne (data-draw-order).
// Si la page change ou ne répond pas, tennisBracket renvoie null et l'app affiche la liste des matchs par tour.
//
// Sortie : [{ name, games: [{ order, status, players: [{ ids: [..], name, flag, seed, winner, sets: [6, 7…], tbs: [null, 4…] }] }] }]

const ROUND = n => n === 1 ? 'Finale' : n === 2 ? 'Demi-finales' : n === 4 ? 'Quarts de finale' : `1/${n} de finale`;
const text = s => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, '’').replace(/&nbsp;/g, ' ').trim();
// « E Alexandrova » → « E. Alexandrova »
const nice = n => text(n).replace(/^([A-ZÀ-Ý])\s+/, '$1. ');

function team(html) {
  // place encore vide : pas de lien, ou lien « TBD » (identifiant 0)
  const links = [...html.matchAll(/\/player\/_\/id\/(\d+)[^>]*>([^<]*)<\/a>/g)].filter(l => l[1] !== '0' && !/^tbd$/i.test(text(l[2])));
  if (!links.length) return null;
  const sets = [...html.matchAll(/<span>(\d+)(?:<sup>(\d+)<\/sup>)?<\/span>/g)];
  return {
    ids: links.map(l => l[1]),
    name: links.map(l => nice(l[2])).join(' / '),
    flag: html.match(/<img src="([^"]+)" class="flag"/)?.[1]?.replace(/&amp;/g, '&') || null,
    seed: text(html.match(/<div class="seed">([^<]*)<\/div>/)?.[1] || '') || null,
    winner: /^<div class="team winner"/.test(html),
    sets: sets.map(s => +s[1]), tbs: sets.map(s => (s[2] ? +s[2] : null)),
  };
}

export function parseBracket(html) {
  const cols = html.split(/<li class="round\d+ column\d+"/).slice(1);
  const rounds = cols.map(col => {
    const games = col.split(/<div class="game [^"]*" data-draw-order="/).slice(1).map(g => {
      const order = +g.match(/^(\d+)/)[1];
      const status = text(g.match(/<div class="subheader[^"]*">([\s\S]*?)<\/div>/)?.[1] || '');
      const players = g.split(/(?=<div class="team(?: winner)?">)/).slice(1).map(team);
      return { order, status, players: [players[0] || null, players[1] || null] };
    }).sort((a, b) => a.order - b.order);
    return { name: ROUND(games.length), games };
  }).filter(r => r.games.length);
  // un vrai arbre : chaque tour a deux fois moins de matchs que le précédent
  const ok = rounds.length > 1 && rounds.every((r, i) => !i || r.games.length * 2 === rounds[i - 1].games.length);
  return ok ? rounds : null;
}

// eventId ESPN « 504-2026 » → tournoi 504, saison 2026 ; drawId = tableau (simple dames, double messieurs…)
export async function tennisBracket(eventId, drawId) {
  const [tid, year] = String(eventId || '').split('-');
  if (!/^\d+$/.test(tid || '') || !/^\d{4}$/.test(year || '') || !/^\d+$/.test(drawId || '')) return null;
  const url = `https://www.espn.com/tennis/bracket/_/year/${year}/tournamentId/${tid}/type/${drawId}`;
  const hit = memo.get(url);
  if (hit && Date.now() - hit.t < 60e3) return structuredClone(hit.v); // page lourde : gardée 1 min (les scores en direct viennent d'ailleurs)
  try {
    const r = await fetch(url, { cache: 'no-store', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Balbalan)' } });
    if (!r.ok) return null;
    const v = parseBracket(await r.text());
    memo.set(url, { t: Date.now(), v });
    if (memo.size > 50) memo.delete(memo.keys().next().value);
    return structuredClone(v);
  } catch { return null; }
}
const memo = new Map();
