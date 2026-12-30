import type { World } from '../types';
import { SPORTS, slotName } from '../sports';
import { expected, isOut, total } from '../engine';
import { n1, pct } from './bits';

const C = 300, at = (r: number, a: number) => [C + r * Math.sin(a), C - r * Math.cos(a)] as const;
const ring = (r0: number, r1: number, a0: number, a1: number) => {
  const big = a1 - a0 > Math.PI ? 1 : 0, [x0, y0] = at(r1, a0), [x1, y1] = at(r1, a1), [x2, y2] = at(r0, a1), [x3, y3] = at(r0, a0);
  return `M${x0} ${y0}A${r1} ${r1} 0 ${big} 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 ${big} 0 ${x3} ${y3}Z`;
};
const arc = (r: number, a0: number, a1: number) => { const [x0, y0] = at(r, a0), [x1, y1] = at(r, a1); return `M${x0} ${y0}A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1} ${y1}`; };

/** The lineup as a power ring: each starter's arc is their share of the projected total. */
export function Reactor({ w, ids, fresh, theirs, win, onPick }: { w: World; ids: (string | null)[]; fresh: Set<string>; theirs?: number; win?: number; onPick: (id: string) => void }) {
  const sport = SPORTS[w.sport], sum = total(w, ids), gap = .022;
  const least = Math.max(sum, 1) * .042;
  const sizes = ids.map(id => Math.max(least, id ? expected(w.players[id]) : 0)), all = sizes.reduce((a, b) => a + b, 0);
  let a = 0;
  const segs = ids.map((id, i) => { const span = sizes[i] / all * 2 * Math.PI, s = { id, i, a0: a + gap / 2, a1: a + span - gap / 2, mid: a + span / 2, span }; a += span; return s; });
  return <svg className="reactor" viewBox="0 0 600 600" role="group" aria-label={`Projected lineup, ${n1(sum)} points`}>
    <g className="ticks">{Array.from({ length: 120 }, (_, i) => { const t = i / 120 * 2 * Math.PI, [x0, y0] = at(i % 10 ? 289 : 283, t), [x1, y1] = at(296, t); return <line key={i} x1={x0} y1={y0} x2={x1} y2={y1} className={i % 10 ? '' : 'big'} />; })}</g>
    {segs.map(s => {
      const p = s.id ? w.players[s.id] : undefined, v = expected(p), [x, y] = at(231, s.mid);
      const cls = !p || v <= 0 ? 'dead' : fresh.has(p.id) ? 'fresh' : '';
      const name = p ? p.name.split(' ').slice(1).join(' ') || p.name : '';
      return <g key={s.i} className={`seg ${cls}`} tabIndex={p ? 0 : -1} role="button" aria-label={p ? `${slotName(sport, w.league.slots[s.i])}, ${p.name}, ${n1(v)} projected` : `${slotName(sport, w.league.slots[s.i])}, empty`}
        onClick={() => p && onPick(p.id)} onKeyDown={e => { if (p && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onPick(p.id); } }}>
        <path d={ring(188, 274, s.a0, s.a1)} />
        <path className="edge" d={arc(272, s.a0, s.a1)} />
        <text x={x} y={y - 13} className="slot">{slotName(sport, w.league.slots[s.i])}</text>
        <text x={x} y={y + 8} className="val">{p ? (isOut(p) ? 'Out' : n1(v)) : 'Open'}</text>
        {s.span > .5 && p && <text x={x} y={y + 25} className="who">{name.length > 11 ? name.slice(0, 10) + '…' : name}</text>}
        <title>{p ? `${p.name}: ${n1(v)}` : 'Empty slot'}</title>
      </g>;
    })}
    {win != null && <><circle cx={C} cy={C} r="172" className="wintrack" /><path d={arc(172, 0, Math.max(.02, Math.min(.9999, win)) * 2 * Math.PI)} className="win" /></>}
    <circle cx={C} cy={C} r="156" className="core" />
    <text x={C} y={C - 72} className="cap">Projected</text>
    <text x={C} y={C + 6} className="huge">{n1(sum)}</text>
    {theirs != null && <text x={C} y={C + 42} className="cap">against {n1(theirs)}</text>}
    {win != null && <text x={C} y={C + 82} className="chance">{pct(win)} to win</text>}
  </svg>;
}
