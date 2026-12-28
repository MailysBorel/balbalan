'use client';
// Basket : courbe du match = écart de points minute par minute.
// Au-dessus de 0, l'équipe à domicile mène (couleur du sport) ; en dessous, l'équipe à l'extérieur (lavande).
// Couleurs : --home-c (couleur du sport) et --away-c (lavande de l'app), définies dans globals.css.
import { useRef, useState } from 'react';

const PER = p => (p <= 4 ? 12 : 5);
const W = 340, H = 180, L = 30, R = 8, T = 10, B = 22; // taille du dessin et marges

// minute écoulée → « Q3 · 7:12 » (temps restant dans la période)
function when(t, periods) {
  let s = 0;
  for (let p = 1; p <= periods; p++) {
    if (t <= s + PER(p) || p === periods) {
      const left = Math.max(0, s + PER(p) - t), m = Math.floor(left), sec = Math.round((left - m) * 60);
      return `${p <= 4 ? 'Q' + p : 'Prol. ' + (p - 4)} · ${m}:${String(sec === 60 ? 0 : sec).padStart(2, '0')}`;
    }
    s += PER(p);
  }
  return '';
}

export function ScoreFlow({ flow, m }) {
  const box = useRef(null);
  const [hover, setHover] = useState(null);
  const pts = flow.points, last = pts[pts.length - 1];
  const tEnd = m.state === 'post' ? flow.end : Math.max(last.t, 0.5); // en direct, la courbe s'arrête au dernier panier
  const margin = p => p.h - p.a;
  // échelle propre à chaque côté (si une équipe n'a jamais mené de beaucoup, sa moitié est plus petite)
  const up = Math.max(5, Math.ceil(Math.max(0, ...pts.map(margin)) / 5) * 5);
  const dn = Math.max(5, Math.ceil(Math.max(0, ...pts.map(p => -margin(p))) / 5) * 5);
  const x = t => L + (t / flow.end) * (W - L - R), y = v => T + ((up - v) / (up + dn)) * (H - T - B), y0 = y(0);

  // ligne en escalier : le score ne bouge qu'au panier
  let line = `M${x(0)},${y0}`;
  for (const p of pts.slice(1)) line += `H${x(p.t).toFixed(1)}V${y(margin(p)).toFixed(1)}`;
  line += `H${x(tEnd).toFixed(1)}`;
  const area = `${line}V${y0}H${x(0)}Z`;

  // périodes : traits verticaux + libellés
  const cuts = []; let s = 0;
  for (let p = 1; p <= flow.periods; p++) { cuts.push({ p, a: s, b: s + PER(p) }); s += PER(p); }

  // chiffres clés
  const ms = pts.map(margin);
  const best = Math.max(...ms), worst = Math.min(...ms);
  let changes = 0, ties = 0, sign = 0;
  for (const v of ms.slice(1)) { const g = Math.sign(v); if (g === 0) ties++; else { if (sign && g !== sign) changes++; sign = g; } }
  const big = best >= -worst ? { t: m.home.short, v: best } : { t: m.away.short, v: -worst };

  // survol / toucher : point le plus proche à gauche du doigt
  const move = e => {
    const r = box.current.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W;
    const t = Math.min(tEnd, Math.max(0, ((px - L) / (W - L - R)) * flow.end));
    let p = pts[0]; for (const q of pts) { if (q.t <= t) p = q; else break; }
    setHover({ t, p, left: (x(t) / W) * 100 });
  };

  // score à la fin de chaque période (vue tableau)
  const ends = cuts.map(c => ({ ...c, s: [...pts].reverse().find(q => q.t <= c.b) })).filter(c => c.a < tEnd);

  return (
    <div className="panel flow">
      <div className="flow-head"><b>Courbe du match</b>
        <span className="flow-key"><i style={{ background: 'var(--home-c)' }} />{m.home.short} mène<i style={{ background: 'var(--away-c)' }} />{m.away.short} mène</span></div>
      <div className="flow-plot" ref={box} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} role="img"
          aria-label={`Écart de points au fil du match. Plus gros écart : ${big.t} +${big.v}. ${changes} changements de leader.`}>
          <defs>
            <clipPath id="fl-up"><rect x="0" y="0" width={W} height={y0} /></clipPath>
            <clipPath id="fl-dn"><rect x="0" y={y0} width={W} height={H - y0} /></clipPath>
          </defs>
          {/* repères : périodes et écarts */}
          {cuts.slice(1).map(c => <line key={c.p} x1={x(c.a)} x2={x(c.a)} y1={T} y2={H - B} className="fl-grid" />)}
          {[up, -dn].map(v => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="fl-grid" />
            <text x={L - 5} y={y(v) + 3} className="fl-tick" textAnchor="end">+{Math.abs(v)}</text></g>)}
          {cuts.map(c => <text key={c.p} x={x((c.a + c.b) / 2)} y={H - 6} className="fl-tick" textAnchor="middle">{c.p <= 4 ? 'Q' + c.p : 'P' + (c.p - 4)}</text>)}
          {/* zones et ligne : orange au-dessus de 0, bleu en dessous */}
          <path d={area} clipPath="url(#fl-up)" className="fl-area home" />
          <path d={area} clipPath="url(#fl-dn)" className="fl-area away" />
          <path d={line} clipPath="url(#fl-up)" className="fl-line home" />
          <path d={line} clipPath="url(#fl-dn)" className="fl-line away" />
          <line x1={L} x2={W - R} y1={y0} y2={y0} className="fl-zero" />
          <text x={L - 5} y={y0 + 3} className="fl-tick" textAnchor="end">0</text>
          {hover && <g>
            <line x1={x(hover.t)} x2={x(hover.t)} y1={T} y2={H - B} className="fl-cross" />
            <circle cx={x(hover.t)} cy={y(margin(hover.p))} r="4" className={'fl-dot ' + (margin(hover.p) >= 0 ? 'home' : 'away')} />
          </g>}
        </svg>
        {hover && <div className="fl-tip" style={{ left: `clamp(70px, ${hover.left}%, calc(100% - 70px))` }}>
          <span className="mono">{when(hover.t, flow.periods)}</span>
          <b>{m.home.short} {hover.p.h} – {hover.p.a} {m.away.short}</b></div>}
      </div>
      <div className="flow-facts">
        <span><b>{big.v > 0 ? `+${big.v}` : '–'}</b>écart max{big.v > 0 ? ` · ${big.t}` : ''}</span>
        <span><b>{changes}</b>changement{changes > 1 ? 's' : ''} de leader</span>
        <span><b>{ties}</b>égalité{ties > 1 ? 's' : ''}</span>
      </div>
      <details className="flow-table"><summary>Voir en tableau</summary>
        <table><thead><tr><th>Fin de</th><th>{m.home.short}</th><th>{m.away.short}</th><th>Écart</th></tr></thead>
          <tbody>{ends.map(c => <tr key={c.p}><td>{c.p <= 4 ? `Q${c.p}` : `Prol. ${c.p - 4}`}</td><td>{c.s.h}</td><td>{c.s.a}</td>
            <td>{margin(c.s) > 0 ? `${m.home.short} +${margin(c.s)}` : margin(c.s) < 0 ? `${m.away.short} +${-margin(c.s)}` : 'égalité'}</td></tr>)}</tbody></table>
      </details>
    </div>
  );
}
