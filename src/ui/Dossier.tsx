import { useEffect, useMemo, useRef, useState } from 'react';
import type { Player, World } from '../types';
import { SPORTS, posName } from '../sports';
import { beats, expected, matchup, mean, ord, range, reasons, trends, type Risk } from '../engine';
import { context, describe, SYSTEM, type Answer, type Brain } from '../ai';
import { pastProjections } from '../sleeper';
import { Face, Prose, Sources, Tag, day, n1, pct, plus, useWidth, where } from './bits';

function Weekly({ w, a, b, proj }: { w: World; a: Player; b?: Player; proj: Record<number, number> }) {
  const [ref, wd] = useWidth<HTMLDivElement>(), [hot, setHot] = useState<number | null>(null);
  const first = Math.max(1, w.week - 18), weeks = Array.from({ length: w.week - first + 1 }, (_, i) => first + i);
  const of = (p: Player, x: number) => p.hist.find(h => h.w === x);
  const top = Math.max(10, ...weeks.flatMap(x => [of(a, x)?.pts ?? 0, b ? of(b, x)?.pts ?? 0 : proj[x] ?? 0]), expected(a), b ? expected(b) : 0);
  const step = [5, 10, 20, 25, 50, 100].find(s => top / s <= 5) ?? 200, max = Math.ceil(top / step) * step;
  const H = 210, L = 28, B = 24, T = 8, bw = (wd - L) / weeks.length, y = (v: number) => T + (H - T - B) * (1 - Math.max(0, v) / max);
  const avg = mean(a.hist.map(h => h.pts)), each = Math.min(22, b ? bw / 2 - 2 : bw - 5);
  const bar = (x: number, v: number, cls: string) => { const y0 = y(v), h = y(0) - y0, r = Math.min(4, h); return h > .5 && <path className={cls} d={`M${x} ${y(0)}V${y0 + r}Q${x} ${y0} ${x + r} ${y0}H${x + each - r}Q${x + each} ${y0} ${x + each} ${y0 + r}V${y(0)}Z`} />; };
  const h = hot != null ? of(a, hot) : undefined, hb = hot != null && b ? of(b, hot) : undefined;
  return <div className="chart" ref={ref} onMouseLeave={() => setHot(null)}>
    <div className="legend">{b ? <><i className="k1" />{a.name}<i className="k2" />{b.name}</> : <><i className="k1" />Points scored<i className="tick" />Projected<i className="dash" />Season average, {n1(avg)}</>}</div>
    {wd > 0 && <svg width={wd} height={H} role="img" aria-label={`Weekly points for ${a.name}${b ? ` and ${b.name}` : ''}. The game log below has every value.`}>
      {Array.from({ length: max / step + 1 }, (_, i) => i * step).map(v => <g key={v}><line x1={L} x2={wd} y1={y(v)} y2={y(v)} className="grid" /><text x={L - 6} y={y(v) + 4} className="ax" textAnchor="end">{v}</text></g>)}
      {weeks.map((x, i) => {
        const cx = L + bw * (i + .5), now = x === w.week, va = now ? expected(a) : of(a, x)?.pts ?? 0, vb = b ? now ? expected(b) : of(b, x)?.pts ?? 0 : 0;
        return <g key={x} className={hot === x ? 'hot' : ''} onMouseEnter={() => setHot(x)} onClick={() => setHot(x)}>
          <rect x={L + bw * i} y={0} width={bw} height={H} className="hit" />
          {bar(b ? cx - each - 1 : cx - each / 2, va, now ? 'b1 next' : 'b1')}
          {b && bar(cx + 1, vb, now ? 'b2 next' : 'b2')}
          {!b && proj[x] != null && !now && <line x1={cx - each / 2 - 2} x2={cx + each / 2 + 2} y1={y(proj[x])} y2={y(proj[x])} className="ptick" />}
          {(bw > 17 || i % 2 === (weeks.length - 1) % 2) && <text x={cx} y={H - 7} className={`ax ${now ? 'on' : ''}`} textAnchor="middle">{x}</text>}
        </g>;
      })}
      {!b && a.hist.length > 1 && <line x1={L} x2={wd} y1={y(avg)} y2={y(avg)} className="avg" />}
    </svg>}
    <p className="read" aria-live="polite">{hot == null ? `Outlined bar: week ${w.week} projection. Touch a week for detail.` : hot === w.week ? `Week ${hot}: ${n1(expected(a))} projected${b ? `, ${b.name} ${n1(expected(b))}` : ''}`
      : <>Week {hot}: {h ? `${n1(h.pts)} against ${h.opp}` : 'did not play'}{!b && proj[hot] != null ? `, projected ${n1(proj[hot])}` : ''}{b ? `. ${b.name}: ${hb ? n1(hb.pts) : 'did not play'}` : ''}</>}</p>
  </div>;
}

function Spark({ s, wd = 132, ht = 38 }: { s: { w: number; v: number }[]; wd?: number; ht?: number }) {
  if (s.length < 2) return null;
  const lo = Math.min(...s.map(x => x.v)), hi = Math.max(...s.map(x => x.v)), x0 = s[0].w, x1 = s.at(-1)!.w;
  const X = (v: number) => 5 + (wd - 10) * (v - x0) / Math.max(1, x1 - x0), Y = (v: number) => ht - 5 - (ht - 10) * (v - lo) / Math.max(.001, hi - lo);
  return <svg width={wd} height={ht} className="spark" aria-hidden><path d={'M' + s.map(p => `${X(p.w).toFixed(1)} ${Y(p.v).toFixed(1)}`).join('L')} /><circle cx={X(x1)} cy={Y(s.at(-1)!.v)} r="4" /></svg>;
}

export function Dossier({ w, id, brain, risk, onClose, onPick, needBrain }: { w: World; id: string; brain: Brain | null; risk: Risk; onClose: () => void; onPick: (id: string) => void; needBrain: () => void }) {
  const p = w.players[id], sport = SPORTS[w.sport], box = useRef<HTMLDivElement>(null);
  const [vs, setVs] = useState(''), [proj, setProj] = useState<Record<number, number>>({}), [ans, setAns] = useState<Answer>(), [live, setLive] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const baked = useMemo(() => Object.fromEntries(p.hist.filter(h => h.proj != null).map(h => [h.w, h.proj!])), [p]);
  useEffect(() => {
    setVs(''); setAns(undefined); setLive(''); setErr(''); setProj(baked); box.current?.focus(); box.current?.scrollTo(0, 0);
    let on = true;
    if (!w.frozen && p.projSource === 'sleeper') pastProjections(w, p).then(x => on && setProj(x)).catch(() => { /* chart works without them */ });
    return () => { on = false; };
  }, [id]);
  const b = vs ? w.players[vs] : undefined, r = range(sport, p), rb = b && range(sport, b), mu = matchup(w, p), tr = trends(sport, p);
  const played = p.hist.filter(h => proj[h.w] != null), beat = played.filter(h => h.pts > proj[h.w]).length;
  const pts = p.hist.map(h => h.pts), owner = w.teams.find(t => t.players.includes(id));
  const mine = w.teams.find(t => t.rosterId === w.me)!, others = mine.players.filter(x => x !== id && w.players[x]).map(x => w.players[x]).sort((x, y) => (+(y.pos === p.pos) - +(x.pos === p.pos)) || expected(y) - expected(x));
  const scale = Math.max(r.ceil, rb?.ceil ?? 0, ...pts, 1), at = (v: number) => `${Math.min(100, 100 * v / scale)}%`;
  async function ask() {
    if (!brain) return needBrain();
    setBusy(true); setErr(''); setAns(undefined); setLive('');
    try {
      const q = b ? `Compare ${p.name} with ${b.name} for week ${w.week}. Who should I start, and why?` : `Give me the read on ${p.name} for week ${w.week}. ${owner?.rosterId === w.me ? 'Start or sit?' : owner ? 'This player is on another team in my league.' : 'This player is a free agent. Worth adding, and who goes?'}${brain.web ? ' Check for injury or role news from the last few days first.' : ''}`;
      const more = [p, b].filter(Boolean).map(x => describe(w, x!)).join('\n');
      setAns(await brain.ask({ system: SYSTEM, web: brain.web, turns: [{ role: 'user', content: `${context(w, risk)}\n<players_in_question>\n${more}\n</players_in_question>\n\n${q}` }], onText: setLive }));
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }
  return <div className="veil" onClick={e => e.target === e.currentTarget && onClose()} onKeyDown={e => e.key === 'Escape' && onClose()}>
    <div className="dossier" ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={p.name}>
      <header><Face p={p} w={w} size={76} /><div><h2>{p.name}</h2><p>{p.pos}, {where(p)}{p.date ? `, ${day(p.date)}` : ''} <Tag p={p} /></p><p className="dim">{owner ? owner.rosterId === w.me ? 'On your team' : owner.name : 'Free agent'}{p.owned != null ? `, rostered in ${Math.round(p.owned)}% of leagues` : ''}</p></div><button className="x" onClick={onClose} aria-label="Close">×</button></header>
      <div className="figs">
        <div><b>{p.status === 'done' ? n1(p.actual ?? 0) : n1(expected(p))}</b><span>{p.status === 'done' ? 'final this week' : p.projSource === 'average' ? 'estimate this week' : 'projected this week'}</span></div>
        <div><b>{n1(mean(pts))}</b><span>season average</span></div>
        <div><b>{n1(mean(pts.slice(-3)))}</b><span>last three</span></div>
        <div><b>{played.length ? `${beat} of ${played.length}` : pts.length}</b><span>{played.length ? 'weeks beat projection' : 'weeks played'}</span></div>
      </div>
      <section><h3>Likely range this week</h3>
        {[{ p, r, c: 'k1' }, ...(b ? [{ p: b, r: rb!, c: 'k2' }] : [])].map(x => <div className="range" key={x.p.id}><span>{b ? x.p.name : 'Bad week to good week'}</span><div className="track"><i className={x.c} style={{ left: at(x.r.floor), right: `calc(100% - ${at(x.r.ceil)})` }} /><u style={{ left: at(x.r.mid) }} /></div><em>{n1(x.r.floor)} to {n1(x.r.ceil)}</em></div>)}
        {b && expected(b) > 0 && expected(p) > 0 && <p>{p.name} outscores {b.name} about <b>{pct(beats(w, p, b))}</b> of the time.</p>}
      </section>
      <section><div className="row"><h3>Week by week</h3><label>Compare with <select id="compare" value={vs} onChange={e => { setVs(e.target.value); setAns(undefined); setLive(''); }}><option value="">nobody</option>{others.map(o => <option key={o.id} value={o.id}>{o.name}, {o.pos}</option>)}</select></label></div>
        <Weekly w={w} a={p} b={b} proj={proj} /></section>
      {!!tr.length && <section><h3>Usage and trends</h3><div className="trends">{tr.map(t => <div key={t.label}><span>{t.label}</span><b>{t.unit === '%' ? Math.round(t.recent) + '%' : n1(t.recent)}</b><small>last three, {t.unit === '%' ? Math.round(t.season) + '%' : n1(t.season)} on the season</small><Spark s={t.series} />{Math.abs(t.change) >= .1 && <em className={t.good ? 'up' : 'down'}>{t.change > 0 ? '▲' : '▼'} {Math.round(Math.abs(t.change) * 100)}%</em>}</div>)}</div></section>}
      <section><h3>The case</h3><ul className="reasons">{reasons(w, p, b).map((x, i) => <li key={i} className={x.for ? 'for' : 'against'}>{x.text}</li>)}{mu && mu.rank > mu.of / 3 && mu.rank <= 2 * mu.of / 3 && <li className="flat">{p.opp} are middle of the pack against {posName(sport, p.pos)}: {ord(mu.rank)} most points allowed of {mu.of}.</li>}</ul>
        <button className="ask" onClick={ask} disabled={busy}>{busy ? 'Claude is thinking…' : b ? `Ask Claude: ${p.name.split(' ').at(-1)} or ${b.name.split(' ').at(-1)}?` : 'Ask Claude for the full read'}</button>
        {(live || ans) && <Prose text={ans?.text ?? live} />}<Sources a={ans} />{err && <p className="err">{err}</p>}
      </section>
      {!!p.hist.length && <section><h3>Game log</h3><div className="scroll"><table><thead><tr><th>Week</th><th>Opp</th><th>Points</th>{!!played.length && <th>Vs proj.</th>}{sport.metrics(p.pos).map(m => <th key={m.key}>{m.label}</th>)}</tr></thead><tbody>
        {[...p.hist].reverse().map(h => <tr key={h.w}><td>{h.w}</td><td>{h.opp}</td><td><b>{n1(h.pts)}</b></td>{!!played.length && <td>{proj[h.w] != null ? plus(h.pts - proj[h.w]) : ''}</td>}{sport.metrics(p.pos).map(m => { const v = m.get(h.s); return <td key={m.key}>{v == null ? '0' : m.unit === '%' ? Math.round(v) + '%' : Number.isInteger(v) ? v : n1(v)}</td>; })}</tr>)}
      </tbody></table></div></section>}
      {b && <button className="link" onClick={() => onPick(b.id)}>Open {b.name}</button>}
    </div>
  </div>;
}
