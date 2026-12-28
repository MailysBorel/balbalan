// Stats d'équipe regroupées par thème, en français, et actions du match (foot) pour les graphiques.
// Entrée : les « statistics » ESPN des deux équipes (domicile, extérieur).

// Une ligne de stats : label, valeur affichée pour chaque équipe, et nombre utilisé pour la barre de comparaison.
// kind : 'n' (nombre), 'pct' (pourcentage), 'ratio' (réussis/tentés · %), 'sum' (somme de plusieurs stats)
const GROUPS = {
  basket: [
    ['Tirs', [
      ['Tirs', 'ratio', 'fieldGoalsMade-fieldGoalsAttempted'],
      ['Tirs à 3 points', 'ratio', 'threePointFieldGoalsMade-threePointFieldGoalsAttempted'],
      ['Lancers francs', 'ratio', 'freeThrowsMade-freeThrowsAttempted'],
    ]],
    ['Points', [
      ['Points dans la raquette', 'n', 'pointsInPaint'],
      ['Points en contre-attaque', 'n', 'fastBreakPoints'],
    ]],
    ['Rebonds', [
      ['Rebonds', 'n', 'totalRebounds'],
      ['Rebonds offensifs', 'n', 'offensiveRebounds'],
      ['Rebonds défensifs', 'n', 'defensiveRebounds'],
    ]],
    ['Jeu', [
      ['Passes décisives', 'n', 'assists'],
      ['Interceptions', 'n', 'steals'],
      ['Contres', 'n', 'blocks'],
      ['Balles perdues', 'n', 'totalTurnovers'],
      ['Fautes', 'n', 'fouls'],
    ]],
    ['En tête', [
      ['Plus grande avance', 'n', 'largestLead'],
      ['Temps passé en tête', 'pct', 'leadPercentage'],
    ]],
  ],
  foot: [
    ['Général', [
      ['Possession', 'pct', 'possessionPct'],
      ['Tirs', 'n', 'totalShots'],
      ['Tirs cadrés', 'n', 'shotsOnTarget'],
      ['Tirs contrés', 'n', 'blockedShots'],
      ['Corners', 'n', 'wonCorners'],
      ['Hors-jeu', 'n', 'offsides'],
    ]],
    ['Passes', [
      ['Passes réussies', 'ratio', 'accuratePasses', 'totalPasses'],
      ['Centres réussis', 'ratio', 'accurateCrosses', 'totalCrosses'],
      ['Longs ballons réussis', 'ratio', 'accurateLongBalls', 'totalLongBalls'],
    ]],
    ['Défense', [
      ['Tacles réussis', 'ratio', 'effectiveTackles', 'totalTackles'],
      ['Interceptions', 'n', 'interceptions'],
      ['Dégagements', 'n', 'totalClearance'],
      ['Arrêts du gardien', 'n', 'saves'],
    ]],
    ['Discipline', [
      ['Fautes', 'n', 'foulsCommitted'],
      ['Cartons jaunes', 'n', 'yellowCards'],
      ['Cartons rouges', 'n', 'redCards'],
    ]],
  ],
};

function cell(stats, kind, a, b) {
  const get = n => stats.find(s => s.name === n);
  if (kind === 'ratio') {
    // « 38-76 » dans une seule stat (basket) ou réussis / tentés dans deux stats (foot)
    let made, tried;
    if (b) { made = +get(a)?.displayValue; tried = +get(b)?.displayValue; }
    else { const v = String(get(a)?.displayValue || '').split('-'); made = +v[0]; tried = +v[1]; }
    if (!Number.isFinite(made) || !Number.isFinite(tried)) return null;
    const pct = tried ? Math.round((made / tried) * 100) : 0;
    return { text: `${made}/${tried}`, sub: `${pct} %`, v: made, pct };
  }
  const raw = get(a)?.displayValue;
  if (raw == null || raw === '') return null;
  const v = parseFloat(raw);
  if (!Number.isFinite(v)) return null;
  return kind === 'pct' ? { text: `${Math.round(v)} %`, v } : { text: String(v), v };
}

// [{ name, rows: [{ label, home: {text, sub, v}, away: {…} }] }] — seulement les lignes présentes pour les deux équipes
export function statGroups(sport, home, away) {
  const def = GROUPS[sport]; if (!def || !home?.length || !away?.length) return [];
  return def.map(([name, rows]) => ({
    name,
    rows: rows.map(([label, kind, a, b]) => {
      const h = cell(home, kind, a, b), w = cell(away, kind, a, b);
      // tirs au basket : la barre compare l'adresse (%), pas le nombre de paniers
      if (h && w && kind === 'ratio' && sport === 'basket') { h.v = h.pct; w.v = w.pct; }
      return h && w ? { label, home: h, away: w } : null;
    }).filter(Boolean),
  })).filter(g => g.rows.length);
}

// ---------- Foot : actions du match (commentaire ESPN) ----------
// Tirs, buts, corners avec minute, équipe et position. ESPN donne les positions « en attaque vers la droite »
// pour les deux équipes (x : 0 → 100 vers le but adverse, y : 0 → 100 en largeur).
const KINDS = {
  'Goal': 'goal', 'Penalty - Scored': 'goal', 'Own Goal': 'own',
  'Shot On Target': 'on', 'Penalty - Saved': 'on',
  'Shot Off Target': 'off', 'Penalty - Missed': 'off', 'Shot Hit Woodwork': 'post',
  'Shot Blocked': 'blocked', 'Corner Awarded': 'corner',
};
// « Attempt saved. Vitinha (Paris Saint Germain) right footed… » → « Vitinha »
const who = t => (t || '').match(/(?:^|[.!]\s)([^.!()]+?)\s\(/)?.[1]?.trim() || '';

export function footPlays(commentary, homeName) {
  const out = [];
  for (const c of commentary || []) {
    const p = c.play, kind = KINDS[p?.type?.text];
    if (!kind || !p.team?.displayName) continue;
    const per = +p.period?.number || 1;
    let t = (+p.clock?.value || 0) / 60;
    if (per === 2 && t < 45) t += 45;
    out.push({
      kind, side: p.team.displayName === homeName ? 'home' : 'away',
      t: Math.round(t * 10) / 10, min: p.clock?.displayValue || '', per,
      x: Number.isFinite(+p.fieldPositionX) ? +p.fieldPositionX : null,
      y: Number.isFinite(+p.fieldPositionY) ? +p.fieldPositionY : null,
      who: kind === 'corner' ? '' : who(c.text || p.text),
      pen: /penalty/i.test(p.type.text),
    });
  }
  return out.sort((a, b) => a.t - b.t);
}

// ---------- Joueurs clés du match ----------
// Une note par joueur, les 5 meilleurs des deux équipes. Ce n'est pas un classement officiel : une estimation à partir des stats.
// Foot : but 5, passe décisive 4, tir cadré 1,2, tir non cadré 0,4, arrêt 1,2, carton rouge −3, but contre son camp −3.
// Basket : « Game Score » (John Hollinger), la formule classique pour noter une performance sur un match.
const POSTE = p => /^G/.test(p) ? 'Gardien' : /^(CB|LB|RB|D|WB|LWB|RWB|CD|SW)/.test(p) ? 'Défenseur' : /^(F|ST|CF|LW|RW|SS|A)/.test(p) ? 'Attaquant' : p ? 'Milieu' : '';
const POSTE_NBA = { PG: 'Meneur', SG: 'Arrière', G: 'Arrière', SF: 'Ailier', PF: 'Ailier fort', F: 'Ailier', C: 'Pivot', FC: 'Ailier fort', GF: 'Arrière-ailier' };
const plural = (n, w, ws = w + 's') => `${n} ${n > 1 ? ws : w}`;

export function keyPlayers(sport, d, homeId) {
  const out = [];
  if (sport === 'foot') {
    for (const r of d.rosters || []) {
      const side = r.homeAway === 'home' ? 'home' : 'away';
      for (const p of r.roster || []) {
        const raw = Object.fromEntries((p.stats || []).map(x => [x.name, +x.value || 0]));
        const s = new Proxy(raw, { get: (o, k) => o[k] || 0 }); // stat absente = 0
        if (!s.appearances && !p.starter && !p.subbedIn) continue; // n'a pas joué
        const goals = s.totalGoals, ast = s.goalAssists, sot = s.shotsOnTarget, shots = s.totalShots, saves = s.saves;
        const score = goals * 5 + ast * 4 + sot * 1.2 + (shots - sot) * 0.4 + saves * 1.2 - s.redCards * 3 - s.ownGoals * 3;
        if (score <= 0) continue;
        out.push({
          side, score, name: p.athlete?.displayName || '?', short: p.athlete?.shortName || p.athlete?.displayName || '?',
          jersey: p.jersey || '', pos: POSTE(p.position?.abbreviation || ''), photo: null,
          line: [goals && plural(goals, 'but'), ast && plural(ast, 'passe décisive', 'passes décisives'),
            shots && `${plural(shots, 'tir')} (${sot} cadré${sot > 1 ? 's' : ''})`, saves && plural(saves, 'arrêt'),
            s.yellowCards && plural(s.yellowCards, 'carton jaune', 'cartons jaunes'), s.redCards && 'carton rouge'].filter(Boolean),
        });
      }
    }
  }
  if (sport === 'basket') {
    for (const t of d.boxscore?.players || []) {
      const side = String(t.team?.id) === String(homeId) ? 'home' : 'away', st = t.statistics?.[0];
      if (!st) continue;
      const k = n => st.keys.indexOf(n);
      for (const a of st.athletes || []) {
        if (!a.stats?.length || a.didNotPlay) continue;
        const v = n => a.stats[k(n)] ?? '', num = n => +v(n) || 0, pair = n => String(v(n)).split('-').map(x => +x || 0);
        const [fgm, fga] = pair('fieldGoalsMade-fieldGoalsAttempted'), [tpm, tpa] = pair('threePointFieldGoalsMade-threePointFieldGoalsAttempted'), [ftm, fta] = pair('freeThrowsMade-freeThrowsAttempted');
        const pts = num('points'), reb = num('rebounds'), ast = num('assists'), stl = num('steals'), blk = num('blocks'), tov = num('turnovers');
        const score = pts + 0.4 * fgm - 0.7 * fga - 0.4 * (fta - ftm) + 0.7 * num('offensiveRebounds') + 0.3 * num('defensiveRebounds')
          + stl + 0.7 * ast + 0.7 * blk - 0.4 * num('fouls') - tov;
        if (!num('minutes') && !pts) continue;
        const pm = v('plusMinus');
        out.push({
          side, score, name: a.athlete?.displayName || '?', short: a.athlete?.shortName || a.athlete?.displayName || '?',
          jersey: a.athlete?.jersey || '', pos: POSTE_NBA[a.athlete?.position?.abbreviation] || '', photo: a.athlete?.headshot?.href || null,
          line: [`${pts} pts`, `${reb} reb`, `${ast} pd`, stl >= 2 && `${stl} int`, blk >= 2 && `${blk} ctr`].filter(Boolean),
          sub: [`${fgm}/${fga} aux tirs`, tpa && `${tpm}/${tpa} à 3 pts`, pm !== '' && `${+pm > 0 && !String(pm).startsWith('+') ? '+' : ''}${pm}`, v('minutes') && `${v('minutes')} min`].filter(Boolean).join(' · '),
        });
      }
    }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 5).map(({ score, ...p }) => ({ ...p, note: Math.round(score * 10) / 10 }));
}
