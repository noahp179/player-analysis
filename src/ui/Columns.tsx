import { useState } from 'react';
import { n1, useWidth } from './bits';

export interface Column { label: string; v: number | null; lo?: number; hi?: number; tip: string; soft?: boolean }
/** One bar per game, week or year, with an optional range and a dashed line to beat. Pointing at a bar reads it out. */
export function Columns({ items, hint, name, dash, dashLabel, H = 160 }: { items: Column[]; hint: string; name: string; dash?: number; dashLabel?: string; H?: number }) {
  const [ref, wd] = useWidth<HTMLDivElement>(), [hot, setHot] = useState<number | null>(null);
  const top = Math.max(5, dash ?? 0, ...items.map(i => Math.max(i.v ?? 0, i.hi ?? 0))), step = [2, 5, 10, 20, 25, 50, 100, 200].find(s => top / s <= 4) ?? 400, max = Math.ceil(top / step) * step;
  const L = 30, B = 24, T = 8, bw = (wd - L) / Math.max(1, items.length), y = (v: number) => T + (H - T - B) * (1 - Math.max(0, v) / max), each = Math.min(34, bw - 4);
  return <div className="chart" ref={ref} onMouseLeave={() => setHot(null)}><p className="read" aria-live="polite">{hot == null ? hint : items[hot].tip}</p>
    {wd > 0 && <svg width={wd} height={H} role="img" aria-label={`${name}: ${items.map(i => `${i.label} ${i.v == null ? 'none' : n1(i.v)}`).join(', ')}`}>
      {Array.from({ length: max / step + 1 }, (_, i) => i * step).map(v => <g key={v}><line x1={L} x2={wd} y1={y(v)} y2={y(v)} className="grid" /><text x={L - 6} y={y(v) + 4} className="ax" textAnchor="end">{v}</text></g>)}
      {items.map((it, i) => { const cx = L + bw * (i + .5), x = cx - each / 2, y0 = y(it.v ?? 0), h = y(0) - y0, r = Math.min(4, h, each / 2); return <g key={i} className={hot === i ? 'hot' : ''} onMouseEnter={() => setHot(i)}>
        <rect x={L + bw * i} y={0} width={bw} height={H} className="hit" />
        {h > .5 && <path className={`b1 ${it.soft ? 'next' : ''}`} d={`M${x} ${y(0)}V${y0 + r}Q${x} ${y0} ${x + r} ${y0}H${x + each - r}Q${x + each} ${y0} ${x + each} ${y0 + r}V${y(0)}Z`} />}
        {it.hi != null && <path className="whisk" d={`M${cx} ${y(it.lo ?? 0)}V${y(it.hi)}M${cx - 5} ${y(it.hi)}h10M${cx - 5} ${y(it.lo ?? 0)}h10`} />}
        {(bw > 24 || i % 2 === 0) && <text x={cx} y={H - 7} className="ax" textAnchor="middle">{it.label}</text>}</g>; })}
      {dash != null && <line x1={L} x2={wd} y1={y(dash)} y2={y(dash)} className="avg" />}
    </svg>}
    {dashLabel && <div className="legend"><i className="dash" />{dashLabel}</div>}
  </div>;
}
