'use client';
// Page match, onglet Stats : stats par thème (foot, basket), domination et carte des tirs (foot).
// Couleurs des équipes : --home-c (couleur du sport) / --away-c (lavande de l'app), définies dans globals.css.
import { useRef, useState } from 'react';

// ---------- Joueurs clés : les 5 meilleures notes du match (calculées à partir des stats, voir lib/matchstats.js) ----------
export function KeyPlayers({ players, m }) {
  if (!players?.length) return null;
  return (
    <div className="panel kp">
      <div className="flow-head"><b>Joueurs clés</b><span className="mono">note</span></div>
      {players.map((p, i) => (
        <div className={'kp-row' + (i === 0 ? ' top' : '')} key={p.side + p.name}>
          <span className={'kp-av ' + p.side}>{p.photo ? <img src={p.photo} alt="" loading="lazy" /> : <b>{p.jersey || '?'}</b>}</span>
          <span className="kp-txt">
            <span className="kp-nm">{p.name}{i === 0 && <em>Joueur clé</em>}</span>
            <span className="mono">{[p.side === 'home' ? m.home.short : m.away.short, p.pos, p.jersey && '#' + p.jersey].filter(Boolean).join(' · ')}</span>
            <span className="kp-line">{p.line.join(' · ')}</span>
            {p.sub && <span className="kp-sub">{p.sub}</span>}
          </span>
          <b className="kp-note">{String(p.note).replace('.', ',')}</b>
        </div>))}
      <p className="viz-note">Note calculée à partir des stats du match ({m.sport === 'basket' ? 'Game Score : points, rebonds, passes, adresse…' : 'buts, passes décisives, tirs cadrés, arrêts…'}). Pas un classement officiel.</p>
    </div>
  );
}

// ---------- Stats par thème ----------
export function StatGroups({ groups }) {
  return groups.map(g => (
    <div className="panel stat-group" key={g.name}><h3>{g.name}</h3>
      {g.rows.map(r => {
        const a = r.home.v || 0, b = r.away.v || 0, k = a + b ? a / (a + b) : 0.5;
        const lead = a > b ? 'h' : b > a ? 'a' : '';
        return (
          <div className="stat" key={r.label}>
            <div className="r">
              <span className={'sv' + (lead === 'h' ? ' lead' : '')}>{r.home.text}{r.home.sub && <small>{r.home.sub}</small>}</span>
              <span>{r.label}</span>
              <span className={'sv' + (lead === 'a' ? ' lead' : '')}>{r.away.text}{r.away.sub && <small>{r.away.sub}</small>}</span>
            </div>
            {/* la barre de l'équipe qui a le meilleur chiffre prend la couleur du sport, l'autre reste grise */}
            <div className="bar duo"><i className={lead === 'h' ? 'w' : ''} style={{ flex: k }} /><i className={lead === 'a' ? 'w' : ''} style={{ flex: 1 - k }} /></div>
          </div>);
      })}
    </div>));
}

const Key = ({ m }) => (
  <span className="flow-key"><i style={{ background: 'var(--home-c)' }} />{m.home.short}<i style={{ background: 'var(--away-c)' }} />{m.away.short}</span>);

// ---------- Domination : qui pousse, tranche de 5 minutes par tranche de 5 minutes ----------
// Points par action : but 4, tir cadré / poteau 3, tir non cadré / contré 2, corner 1.
const WEIGHT = { goal: 4, on: 3, post: 3, off: 2, blocked: 2, corner: 1 };
const NAME = { goal: 'but', on: 'tir cadré', post: 'poteau', off: 'tir non cadré', blocked: 'tir contré', corner: 'corner' };

export function Momentum({ plays, m }) {
  const [hover, setHover] = useState(null);
  const end = Math.min(120, Math.max(90, Math.ceil(Math.max(...plays.map(p => p.t)) / 5) * 5));
  const n = end / 5;
  const bins = Array.from({ length: n }, (_, i) => ({ i, a: i * 5, home: 0, away: 0, list: [] }));
  for (const p of plays) {
    if (!WEIGHT[p.kind]) continue;
    // temps additionnel de la 1re mi-temps : rangé dans la dernière tranche de la mi-temps
    const t = p.per === 1 ? Math.min(p.t, 44.9) : p.per === 2 ? Math.min(p.t, 89.9) : p.t;
    const b = bins[Math.min(n - 1, Math.floor(t / 5))];
    b[p.side] += WEIGHT[p.kind]; b.list.push(p);
  }
  const top = Math.max(4, ...bins.map(b => Math.max(b.home, b.away)));
  const W = 340, H = 150, L = 8, R = 8, T = 14, B = 20, bw = (W - L - R) / n;
  const mid = T + (H - T - B) / 2, half = (H - T - B) / 2, h = v => (v / top) * (half - 2);
  const goals = plays.filter(p => p.kind === 'goal');
  const xT = t => L + (Math.min(t, end) / end) * (W - L - R);

  // plus forte période de chaque équipe (15 minutes glissantes)
  const best = side => { let v = -1, at = 0; for (let i = 0; i + 3 <= n; i++) { const s = bins[i][side] + bins[i + 1][side] + bins[i + 2][side]; if (s > v) { v = s; at = i * 5; } } return v > 0 ? `${at}e – ${at + 15}e` : '–'; };
  const count = (b, side) => {
    const l = b.list.filter(p => p.side === side), sh = l.filter(p => p.kind !== 'corner').length, co = l.length - sh;
    return [sh && `${sh} tir${sh > 1 ? 's' : ''}`, co && `${co} corner${co > 1 ? 's' : ''}`].filter(Boolean).join(', ') || 'rien';
  };

  return (
    <div className="panel flow">
      <div className="flow-head"><b>Domination</b><Key m={m} /></div>
      <div className="flow-plot" onPointerLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Domination par tranche de 5 minutes. Plus forte période : ${m.home.short} ${best('home')}, ${m.away.short} ${best('away')}.`}>
          <line x1={xT(45)} x2={xT(45)} y1={T - 4} y2={H - B} className="fl-grid" />
          {end > 90 && <line x1={xT(90)} x2={xT(90)} y1={T - 4} y2={H - B} className="fl-grid" />}
          {bins.map(b => {
            const x = L + b.i * bw + 1, w = bw - 2; // 2 px d'écart entre les barres
            return <g key={b.i}>
              {b.home > 0 && <rect x={x} y={mid - h(b.home)} width={w} height={h(b.home)} rx="2" className={'mo home' + (hover && hover.i !== b.i ? ' dim' : '')} />}
              {b.away > 0 && <rect x={x} y={mid} width={w} height={h(b.away)} rx="2" className={'mo away' + (hover && hover.i !== b.i ? ' dim' : '')} />}
              <rect x={L + b.i * bw} y={T} width={bw} height={H - T - B} fill="transparent"
                onPointerEnter={() => setHover(b)} onPointerDown={() => setHover(b)} />
            </g>;
          })}
          <line x1={L} x2={W - R} y1={mid} y2={mid} className="fl-zero" />
          {goals.map((g, i) => <circle key={i} cx={xT(g.t)} cy={g.side === 'home' ? T - 6 : H - B + 6} r="4" className={'mo-goal ' + g.side} />)}
          {[0, 15, 30, 45, 60, 75, 90].filter(t => t <= end).map(t => <text key={t} x={xT(t)} y={H - 3} className="fl-tick" textAnchor="middle">{t === 45 ? 'MT' : t + "'"}</text>)}
        </svg>
        {hover && <div className="fl-tip" style={{ left: `clamp(80px, ${((L + (hover.i + 0.5) * bw) / W) * 100}%, calc(100% - 80px))` }}>
          <span className="mono">{hover.a}e – {hover.a + 5}e</span>
          <span><b>{m.home.short}</b> : {count(hover, 'home')}</span>
          <span><b>{m.away.short}</b> : {count(hover, 'away')}</span></div>}
      </div>
      <div className="flow-facts two">
        <span><b>{best('home')}</b>temps fort · {m.home.short}</span>
        <span><b>{best('away')}</b>temps fort · {m.away.short}</span>
      </div>
      <p className="viz-note">Barres : tirs (cadrés comptent plus) et corners de chaque équipe, par tranche de 5 minutes. ● = but.</p>
    </div>
  );
}

// ---------- Carte des tirs : terrain entier, domicile attaque à droite, extérieur à gauche ----------
const OUT = { goal: 'But', on: 'Cadré', post: 'Poteau', off: 'Non cadré', blocked: 'Contré' };
function Pitch() { // dimensions réelles d'un terrain (105 × 68 m)
  return <g className="pitch">
    <rect x="0" y="0" width="105" height="68" rx="1" />
    <line x1="52.5" x2="52.5" y1="0" y2="68" /><circle cx="52.5" cy="34" r="9.15" /><circle cx="52.5" cy="34" r=".5" className="spot" />
    {[0, 1].map(s => { const X = v => (s ? 105 - v : v); return <g key={s}>
      <rect x={s ? 105 - 16.5 : 0} y={13.84} width="16.5" height="40.32" />
      <rect x={s ? 105 - 5.5 : 0} y={24.84} width="5.5" height="18.32" />
      <circle cx={X(11)} cy="34" r=".5" className="spot" />
      <path d={s ? 'M88.5,26.7 A9.15,9.15 0 0,0 88.5,41.3' : 'M16.5,26.7 A9.15,9.15 0 0,1 16.5,41.3'} />
    </g>; })}
  </g>;
}

export function ShotMap({ plays, m }) {
  const [side, setSide] = useState('all');
  const [sel, setSel] = useState(null);
  const box = useRef(null);
  const shots = plays.filter(p => OUT[p.kind] && p.x != null && p.y != null);
  if (!shots.length) return null;
  const shown = shots.filter(p => side === 'all' || p.side === side);
  // domicile tel quel (attaque à droite), extérieur retourné (attaque à gauche)
  const pos = p => p.side === 'home' ? [p.x * 1.05, p.y * 0.68] : [(100 - p.x) * 1.05, (100 - p.y) * 0.68];
  const sum = s => { const l = shots.filter(p => p.side === s); return { n: l.length, on: l.filter(p => p.kind === 'on' || p.kind === 'goal').length, g: l.filter(p => p.kind === 'goal').length }; };
  const H = sum('home'), A = sum('away');
  return (
    <div className="panel flow">
      <div className="flow-head"><b>Carte des tirs</b><Key m={m} /></div>
      <div className="chips shot-f">{[['all', 'Les deux'], ['home', m.home.short], ['away', m.away.short]].map(([k, l]) =>
        <button key={k} className={'chip' + (side === k ? ' on' : '')} onClick={() => { setSide(k); setSel(null); }}>{l}</button>)}</div>
      <div className="flow-plot" ref={box}>
        <svg viewBox="-2 -2 109 72" role="img" aria-label={`Carte des tirs. ${m.home.short} : ${H.n} tirs, ${H.on} cadrés, ${H.g} buts. ${m.away.short} : ${A.n} tirs, ${A.on} cadrés, ${A.g} buts.`}>
          <Pitch />
          <text x="103" y="-0.4" className="pitch-dir" textAnchor="end">{m.home.short} →</text>
          <text x="2" y="-0.4" className="pitch-dir">← {m.away.short}</text>
          {shown.map((p, i) => { const [x, y] = pos(p), on = sel === p; return <g key={i}>
            <circle cx={x} cy={y} r={p.kind === 'goal' ? 2.2 : 1.6} className={`shot ${p.side} ${p.kind}${on ? ' sel' : ''}`} />
            <circle cx={x} cy={y} r="3.4" fill="transparent" onPointerEnter={() => setSel(p)} onPointerDown={() => setSel(p)} />
          </g>; })}
        </svg>
        {sel && (() => { const [x, y] = pos(sel); return (
          <div className="fl-tip" style={{ left: `clamp(80px, ${((x + 2) / 109) * 100}%, calc(100% - 80px))`, top: `${((y + 2) / 72) * 100}%`, transform: 'translate(-50%, calc(-100% - 10px))' }}>
            <span className="mono">{sel.min} · {sel.side === 'home' ? m.home.short : m.away.short}</span>
            <b>{sel.who || 'Tir'}</b><span>{OUT[sel.kind]}{sel.pen ? ' (penalty)' : ''}</span></div>); })()}
      </div>
      <div className="shot-legend">
        <span><i className="lg goal" />But</span><span><i className="lg on" />Cadré</span><span><i className="lg off" />Non cadré, contré ou poteau</span>
      </div>
      <div className="flow-facts two">
        <span><b>{H.n} · {H.on} · {H.g}</b>tirs · cadrés · buts — {m.home.short}</span>
        <span><b>{A.n} · {A.on} · {A.g}</b>tirs · cadrés · buts — {m.away.short}</span>
      </div>
      <details className="flow-table"><summary>Voir la liste des tirs</summary>
        <table><thead><tr><th>Min.</th><th>Joueur</th><th>Équipe</th><th>Issue</th></tr></thead>
          <tbody>{shots.map((p, i) => <tr key={i}><td>{p.min}</td><td>{p.who || '–'}</td><td>{p.side === 'home' ? m.home.short : m.away.short}</td><td>{OUT[p.kind]}{p.pen ? ' (pen.)' : ''}</td></tr>)}</tbody></table>
      </details>
    </div>
  );
}
