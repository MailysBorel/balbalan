'use client';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { fmtTime, statusText } from '../../../../../components/ui';
import { useFavs, StandingsTable } from '../../../../../components/extra';
import { MatchCard, localYmd } from '../../../../../components/ui';
import Link from 'next/link';
import { RaceDetail } from '../../../../../components/f1';
import { ScoreFlow } from '../../../../../components/flow';
import { TennisPhoto } from '../../../../../components/photo';
import { StatGroups, Momentum, ShotMap, KeyPlayers } from '../../../../../components/matchviz';

export default function Match() {
  const { sport, league, id } = useParams();
  const router = useRouter();
  const [d, setD] = useState(null);
  const [tab, setTab] = useState('stats');
  const [side, setSide] = useState(0); // équipe affichée dans « Compos »
  const { has, toggle } = useFavs();
  useEffect(() => {
    let on = true;
    const date = new URLSearchParams(location.search).get('d') || '';
    const load = () => fetch(`/api/match?sport=${sport}&league=${league}&id=${id}&date=${date}`).then(r => r.json())
      .then(x => on && setD(x)).catch(() => on && setD({ error: 1 }));
    load();
    const t = setInterval(() => document.visibilityState === 'visible' && load(), 20000);
    const wake = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', wake);
    return () => { on = false; clearInterval(t); document.removeEventListener('visibilitychange', wake); };
  }, [sport, league, id]);
  // classement de la compétition (foot, basket), chargé une fois : l'onglet n'apparaît que s'il existe (pas pour les amicaux)
  const [table, setTable] = useState(null);
  useEffect(() => {
    if (sport !== 'foot' && sport !== 'basket') return;
    let on = true;
    fetch(`/api/standings?sport=${sport}&league=${league}`).then(r => r.json()).then(x => on && setTable(x.groups || [])).catch(() => on && setTable([]));
    return () => { on = false; };
  }, [sport, league]);

  const m = d?.match;
  const back = <button className="back" onClick={() => (history.length > 1 ? router.back() : router.push('/'))}>← <span className="mono">{m?.leagueName || 'Retour'}</span></button>;
  if (sport === 'f1') return ( // séance de F1 : classement au lieu du score
    <div className="app" data-sport={sport}>{back}
      {d?.error ? <div className="empty">Séance introuvable ou données indisponibles.</div>
        : !m ? <div className="skel big" /> : <RaceDetail m={m} has={has} toggle={toggle} />}
    </div>);
  const grid = m && m.state !== 'pre' && m.home.lines.length > 0;

  return (
    <div className="app" data-sport={sport}>
      {back}
      {d?.error ? <div className="empty">Match introuvable ou données indisponibles.</div>
        : !m ? <div className="skel big" />
        : <div className="mlay">{/* ordinateur : score à gauche (reste visible), contenu à droite ; téléphone : l'un sous l'autre */}
          <div className="mlay-l">
          <div className="board" data-wide={sport === 'basket' ? '' : undefined}>
            {m.state === 'live' ? <span className="badge">LIVE · {m.status}</span>
              : <span className="mono">{m.state === 'pre' ? [new Date(m.start).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }), m.round].filter(Boolean).join(' · ') : statusText(m)}</span>}
            {m.state === 'pre' && <div className="score">{fmtTime(m.start)}</div>}
            {(() => {
              const Side = ({ t }) => (
                <div className="side">
                  <Avatar t={t} sport={sport} />
                  {/* nom complet, ou nom court sur les petits écrans (« Philadelphia 76ers » → « 76ers ») */}
                  <span className="nm"><span className="full">{t.name}</span><span className="short">{t.short || t.name}</span></span>
                  {!t.tbd && <button className={'fav ' + (has(sport, t.name) ? 'on' : '')} onClick={() => toggle(sport, t)}>{has(sport, t.name) ? '★ Suivi' : '☆ Suivre'}</button>}
                </div>);
              const a = m.home.score ?? 0, b = m.away.score ?? 0;
              // score (sets gagnés au tennis) en gros entre les deux équipes, le plus haut en couleur
              return <div className="sides"><Side t={m.home} />
                {m.state !== 'pre' && <div className="vs"><b className={+a > +b ? 'w' : ''}>{a}</b><i>–</i><b className={+b > +a ? 'w' : ''}>{b}</b></div>}
                <Side t={m.away} /></div>;
            })()}
            {grid && <PeriodGrid m={m} sport={sport} />}
          </div>
          </div>
          <div className="mlay-r">
          {/* tennis : ESPN ne fournit ni stats ni temps forts → pas d'onglets, juste le tableau du tournoi */}
          {sport === 'tennis' && (d.bracket ? <Bracket rounds={d.bracket} cur={m} /> : <Draw list={d.draw} cur={m} />)}
          {sport !== 'tennis' && <>
          <div className="seg">{[['stats', 'Stats'], ['resume', 'Temps forts'], ...(sport === 'foot' ? [['compos', 'Compos']] : []),
            // basket : pas de compos → les joueurs clés ont leur propre onglet
            ...(sport === 'basket' && d.players?.length && m.state !== 'pre' ? [['joueurs', 'Joueurs']] : []),
            ...(table?.length ? [['classement', 'Classement']] : [])].map(([k, n]) =>
            <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{n}</button>)}</div>
          {tab === 'classement' && table?.length ? <MatchTable groups={table} m={m} sport={sport} />
          : tab === 'joueurs' ? <KeyPlayers players={d.players} m={m} />
          : tab === 'compos' ? <>{/* foot : joueurs clés du match, puis les compositions */}
            {m.state !== 'pre' && <KeyPlayers players={d.players} m={m} />}
            <Lineups l={d.lineups} side={side} setSide={setSide} pre={m.state === 'pre'} /></>
          : tab === 'stats' ? <>
            {/* stats par thème en haut, puis les graphiques (courbe du match au basket ; domination et carte des tirs au foot) */}
            {d.groups?.length ? <StatGroups groups={d.groups} /> : d.stats?.length ? <div className="panel">{d.stats.map(s => {
              const a = parseFloat(s.home) || 0, b = parseFloat(s.away) || 0, r = a + b ? a / (a + b) : 0.5;
              return <div className="stat" key={s.label}><div className="r">{s.home}<span>{s.label}</span>{s.away}</div>
                <div className="bar"><i style={{ flex: r }} /><i style={{ flex: 1 - r }} /></div></div>;
            })}</div> : <div className="empty">Statistiques pas encore disponibles.</div>}
            {d.flow && m.state !== 'pre' && <ScoreFlow flow={d.flow} m={m} />}
            {sport === 'foot' && m.state !== 'pre' && d.plays?.length > 0 && <><Momentum plays={d.plays} m={m} /><ShotMap plays={d.plays} m={m} /></>}
          </>
          : (d.events?.length ? <div className="panel">{d.events.map((e, i) =>
            <div className={'ev' + (e.kind === 'goal' ? ' goal' : '')} key={i}><b>{e.time}</b>{e.icon && <i aria-hidden="true">{e.icon}</i>}<span>{e.text}</span></div>)}</div>
            : <div className="empty">Aucun temps fort pour l’instant.</div>)}
          </>}
          </div>
        </div>}
    </div>
  );
}

// Compositions : terrain (attaque en haut, gardien en bas) + remplaçants.
function Lineups({ l, side, setSide, pre }) {
  if (!l?.length) return <div className="empty">{pre ? 'Compositions pas encore annoncées (en général 1 h avant le coup d’envoi).' : 'Compositions indisponibles pour ce match.'}</div>;
  const t = l[side] || l[0];
  const P = ({ p }) => (
    <div className="pl"><span className="num">{p.n}</span>
      <span className="pn">{p.short}</span>
      {(p.marks || p.out) && <span className="pm">{p.marks}{p.out && <b title="Remplacé">↓</b>}</span>}</div>);
  return (<>
    {l.length > 1 && <div className="seg">{l.map((x, i) => <button key={i} className={i === side ? 'on' : ''} onClick={() => setSide(i)}>{x.team}</button>)}</div>}
    <div className="pitch">
      {t.formation && <span className="mono form">{t.formation}</span>}
      {[...t.lines].reverse().map((row, i) => <div className="prow" key={i}>{row.map(p => <P key={p.n + p.name} p={p} />)}</div>)}
    </div>
    {t.subs.length > 0 && <section className="sec"><h2 className="mono">Remplaçants · {t.subs.length}</h2>
      <div className="panel subs">{t.subs.map(p => (
        <div className="sub" key={p.n + p.name}><span className="num">{p.n}</span><span className="sn">{p.name}</span>
          <span className="pm">{p.marks}{p.in && <b className="in" title="Entré en jeu">↑</b>}</span></div>))}</div></section>}
  </>);
}

// Onglet « Classement » : seulement le(s) groupe(s) / conférence(s) des deux équipes, elles-mêmes en couleur.
// Si aucune n'est trouvée (identifiants différents), on montre tout.
function MatchTable({ groups, m, sport }) {
  const hl = [m.home.id, m.away.id].filter(Boolean);
  const mine = groups.filter(g => g.rows.some(r => hl.includes(r.id)));
  const show = mine.length ? mine : groups;
  return show.map(g => (
    <section className="sec" key={g.name}>{show.length > 1 && <h2 className="mono">{g.name}</h2>}
      <StandingsTable g={g} sport={sport} hl={hl} /></section>));
}

// Tennis : tableau en arbre, 2 tours à la fois (« Tour précédent » / « Tour suivant »), en commençant par celui du match.
// Les matchs d'un tour sont reliés par des traits au match du tour suivant ; toucher un match ouvre sa page.
function Bracket({ rounds, cur }) {
  const SHOW = 2, last = Math.max(0, rounds.length - SHOW);
  const here = rounds.findIndex(r => r.games.some(g => g.id === cur.id));
  const [start, setStart] = useState(Math.min(Math.max(here, 0), last));
  const from = Math.min(start, last), visible = rounds.slice(from, from + SHOW); // ordinateur ↔ téléphone : on reste dans les bornes
  const Player = ({ p, g }) => p
    ? <div className={'br-p' + (p.winner ? ' w' : '')}>{p.flag && <img src={p.flag} alt="" loading="lazy" />}
        <span className="nm">{p.name}{p.seed && <em> ({p.seed})</em>}</span>{g.state !== 'pre' && <b>{p.won ?? ''}</b>}</div>
    : <div className="br-p tbd"><span className="nm">À déterminer</span></div>;
  const Game = ({ g }) => {
    const box = <div className={'br-game ' + (g.state || 'pre') + (g.id && g.id === cur.id ? ' this' : '')}>
      <Player p={g.players[0]} g={g} /><Player p={g.players[1]} g={g} /></div>;
    return g.id ? <Link href={`/match/tennis/${g.league}/${g.id}?d=${localYmd(g.start)}`}>{box}</Link> : box;
  };
  return (
    <section className="sec"><h2 className="mono">Tableau · {cur.tournament}{cur.draw && cur.draw !== 'Simple' ? ` · ${cur.draw}` : ''}</h2>
      <div className="br-nav">
        <button disabled={from === 0} onClick={() => setStart(from - 1)}>‹ Tour précédent</button>
        <button disabled={from >= last} onClick={() => setStart(from + 1)}>Tour suivant ›</button>
      </div>
      <div className="br-heads" style={{ "--n": visible.length }}>{visible.map(r => <span key={r.name}>{r.name}</span>)}</div>
      <div className="br" style={{ "--n": visible.length }}>{visible.map((r, ci) => (
        <div className={'br-col' + (ci === visible.length - 1 ? ' last' : '') + (ci ? ' next' : '')} key={r.name}>
          {r.games.map(g => <div className="br-slot" key={g.order}><Game g={g} /></div>)}
        </div>))}
      </div>
    </section>);
}

// Tennis (secours si le tableau ESPN est illisible) : liste des matchs, tour par tour ; le tour du match est ouvert
function Draw({ list, cur }) {
  if (!list?.length) return null;
  const rounds = [];
  for (const x of list) { const k = x.round || 'Tableau'; let r = rounds.find(y => y.k === k); if (!r) rounds.push(r = { k, list: [] }); r.list.push(x); }
  return (
    <section className="sec"><h2 className="mono">Tableau · {cur.tournament}{cur.draw && cur.draw !== 'Simple' ? ` · ${cur.draw}` : ''}</h2>
      {rounds.map(r => (
        <details className="round" key={r.k} open={r.k === (cur.round || 'Tableau')}>
          <summary><span>{r.k}</span><span className="mono">{r.list.length}</span></summary>
          <div className="sec">{r.list.map(x => <div key={x.id} className={x.id === cur.id ? 'this' : ''}><MatchCard m={x} label="" /></div>)}</div>
        </details>))}
    </section>);
}

// Libellé des colonnes : sets (tennis), mi-temps puis prolongations (foot), quart-temps puis prolongations (basket).
const period = (sport, i) => sport === 'tennis' ? `S${i + 1}`
  : sport === 'foot' ? 'MT'
  : i < 4 ? `Q${i + 1}` : `P${i - 3}`;
// Tableau du score par période (la plus haute valeur en surbrillance, période en cours encadrée).
// puis le score final (sets gagnés au tennis), aussi affiché en gros entre les deux équipes. Vainqueur en couleur.
function PeriodGrid({ m, sport }) {
  // foot : seulement le score à la mi-temps (1re période) ; sinon toutes les périodes
  const all = Math.max(m.home.lines.length, m.away.lines.length), n = sport === 'foot' ? 1 : all;
  const cur = m.state === 'live' && all - 1 < n ? all - 1 : -1; // période en cours (encadrée) si elle est affichée
  const sets = [...Array(n).keys()];
  const Row = ({ me, op }) => {
    const won = +me.score > +op.score; // tennis : sets gagnés ; foot / basket : score final
    return (
      <div className={'tg-row' + (m.state === 'post' && won ? ' win' : '')}>
        <span className="tg-nm">{me.logo && <img src={me.logo} alt="" />}{me.short}</span>
        {sets.map(i => {
          const v = me.lines[i], w = i !== cur && +v > +(op.lines[i] ?? -1);
          return <span key={i} className={'tg-c' + (i === cur ? ' cur' : w ? ' w' : '')}>{v ?? ''}</span>;
        })}
        <span className={'tg-t' + (won ? ' w' : '')}>{me.score ?? 0}</span>
      </div>);
  };
  return (
    <div className={'tgrid' + (sport === 'basket' ? ' wide' : '')} style={{ '--n': n }}>
      <div className="tg-row tg-h"><span />{sets.map(i => <span key={i} className={'tg-c' + (i === cur ? ' cur' : '')}>{period(sport, i)}</span>)}
        <span className="tg-t">{sport === 'tennis' ? 'Sets' : 'Score'}</span></div>
      <Row me={m.home} op={m.away} />
      <Row me={m.away} op={m.home} />
    </div>);
}

// Photo du joueur (tennis) avec son drapeau en pastille ; sinon drapeau(x) ou logo de l'équipe ; sinon initiales.
function Avatar(props) {
  // tennis en simple : photo ESPN, sinon Wikipédia, sinon drapeau
  if (props.sport === 'tennis' && !props.t.tbd && !props.t.logo2) return <TennisPhoto t={props.t} />;
  return <TeamAvatar {...props} />;
}
function TeamAvatar({ t, sport }) {
  const [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [t.photo]);
  const initials = (t.name || '?').split(/[\s/]+/).filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  if (t.photo && !bad) return (
    <span className="av photo"><img src={t.photo} alt="" onError={() => setBad(true)} />
      {t.logo && <img className="flag-badge" src={t.logo} alt="" />}</span>);
  if (t.logo) return (
    <span className={'av ' + (sport === 'tennis' ? 'flag' : 'logo')}>
      <img src={t.logo} alt="" />{t.logo2 && <img src={t.logo2} alt="" />}</span>);
  return <span className="av initials">{t.tbd ? '?' : initials}</span>;
}
