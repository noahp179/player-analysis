import { useEffect, useMemo, useState } from 'react';
import type { Player, World } from '../types';
import { SPORTS, posName } from '../sports';
import { beats, expected, isOut, locked, matchup, mean, ord, range, reasons, scout, trends } from '../engine';
import { pastProjections } from '../sleeper';
import { teamColor } from '../teams';
import { proKey } from '../watch';
import { Star } from './Star';
import { PickBox } from './Compare';
import { useGame } from './game';
import { Face, Icon, Reasons, Tag, day, form, full, game, last, n1, pct, plus, pts, seasonAvg, short, useWidth } from './bits';

function Weekly({ w, a, b, proj }: { w: World; a: Player; b?: Player; proj: Record<number, number> }) {
  const [ref, wd] = useWidth<HTMLDivElement>(), [hot, setHot] = useState<number | null>(null);
  const first = Math.max(1, w.week - 18), weeks = Array.from({ length: w.week - first + 1 }, (_, i) => first + i);
  const of = (p: Player, x: number) => p.hist.find(h => h.w === x);
  const top = Math.max(10, ...weeks.flatMap(x => [of(a, x)?.pts ?? 0, b ? of(b, x)?.pts ?? 0 : proj[x] ?? 0]), expected(a), b ? expected(b) : 0);
  const step = [5, 10, 20, 25, 50, 100].find(s => top / s <= 4) ?? 200, max = Math.ceil(top / step) * step;
  const H = 180, L = 26, B = 24, T = 8, bw = (wd - L) / weeks.length, y = (v: number) => T + (H - T - B) * (1 - Math.max(0, v) / max);
  const avg = mean(a.hist.map(h => h.pts)), each = Math.min(20, b ? bw / 2 - 1.5 : bw - 4);
  const bar = (x: number, v: number, cls: string) => { const y0 = y(v), h = y(0) - y0, r = Math.min(4, h, each / 2); return h > .5 && <path className={cls} d={`M${x} ${y(0)}V${y0 + r}Q${x} ${y0} ${x + r} ${y0}H${x + each - r}Q${x + each} ${y0} ${x + each} ${y0 + r}V${y(0)}Z`} />; };
  const h = hot != null ? of(a, hot) : undefined, hb = hot != null && b ? of(b, hot) : undefined;
  return <div className="chart" ref={ref} onMouseLeave={() => setHot(null)}>
    <p className="read" aria-live="polite">{hot == null ? 'Point at a week for detail' : hot === w.week ? <><b>This week</b> {n1(expected(a))} projected{b ? `, ${short(b)} ${n1(expected(b))}` : ''}</>
      : <><b>Week {hot}</b> {h ? `${n1(h.pts)} vs ${h.opp}` : 'did not play'}{!b && proj[hot] != null ? `, projected ${n1(proj[hot])}` : ''}{b ? `, ${short(b)} ${hb ? n1(hb.pts) : 'did not play'}` : ''}</>}</p>
    {wd > 0 && <svg width={wd} height={H} role="img" aria-label={`Weekly points for ${a.name}${b ? ` and ${b.name}` : ''}. The game log below has every value.`}>
      {Array.from({ length: max / step + 1 }, (_, i) => i * step).map(v => <g key={v}><line x1={L} x2={wd} y1={y(v)} y2={y(v)} className="grid" /><text x={L - 6} y={y(v) + 4} className="ax" textAnchor="end">{v}</text></g>)}
      {weeks.map((x, i) => {
        const cx = L + bw * (i + .5), now = x === w.week, va = now ? expected(a) : of(a, x)?.pts ?? 0, vb = b ? now ? expected(b) : of(b, x)?.pts ?? 0 : 0;
        return <g key={x} className={hot === x ? 'hot' : ''} onMouseEnter={() => setHot(x)} onClick={() => setHot(x)}>
          <rect x={L + bw * i} y={0} width={bw} height={H} className="hit" />
          {bar(b ? cx - each - .75 : cx - each / 2, va, now ? 'b1 next' : 'b1')}{b && bar(cx + .75, vb, now ? 'b2 next' : 'b2')}
          {!b && proj[x] != null && !now && <line x1={cx - each / 2 - 1} x2={cx + each / 2 + 1} y1={y(proj[x])} y2={y(proj[x])} className="ptick" />}
          {(bw > 22 || i % 2 === (weeks.length - 1) % 2) && <text x={cx} y={H - 7} className={`ax ${now ? 'on' : ''}`} textAnchor="middle">{x}</text>}
        </g>;
      })}
      {!b && a.hist.length > 1 && <line x1={L} x2={wd} y1={y(avg)} y2={y(avg)} className="avg" />}
    </svg>}
    <div className="legend">{b ? <><i className="k1" />{short(a)}<i className="k2" />{short(b)}</> : <><i className="k1" />Points<i className="tick" />Projected<i className="dash" />Average</>}<i className="next" />This week</div>
  </div>;
}

function Spark({ s, wd = 96, ht = 34 }: { s: { w: number; v: number }[]; wd?: number; ht?: number }) {
  if (s.length < 2) return <span />;
  const lo = Math.min(...s.map(x => x.v)), hi = Math.max(...s.map(x => x.v)), x0 = s[0].w, x1 = s.at(-1)!.w;
  const X = (v: number) => 5 + (wd - 10) * (v - x0) / Math.max(1, x1 - x0), Y = (v: number) => ht - 5 - (ht - 10) * (v - lo) / Math.max(.001, hi - lo);
  return <svg width={wd} height={ht} className="spark" aria-hidden><path d={'M' + s.map(p => `${X(p.w).toFixed(1)} ${Y(p.v).toFixed(1)}`).join('L')} /><circle cx={X(x1)} cy={Y(s.at(-1)!.v)} r="4" /></svg>;
}

export function PlayerSheet({ id, vs: vs0 }: { id: string; vs?: string }) {
  const g = useGame(), { w, plan, me, mv, ups } = g, p = w.players[id], sport = SPORTS[w.sport];
  const [vs, setVs] = useState(vs0 ?? ''), [proj, setProj] = useState<Record<number, number>>({});
  const baked = useMemo(() => Object.fromEntries(p.hist.filter(h => h.proj != null).map(h => [h.w, h.proj!])), [p]);
  useEffect(() => {
    setVs(vs0 ?? ''); setProj(baked); let on = true;
    if (!w.frozen && p.projSource === 'sleeper') pastProjections(w, p).then(x => on && setProj(x)).catch(() => { /* chart works without them */ });
    return () => { on = false; };
  }, [id]);
  const b = vs && vs !== id ? w.players[vs] : undefined, r = range(sport, p), rb = b && range(sport, b), mu = matchup(w, p), tr = trends(sport, p);
  const played = p.hist.filter(h => proj[h.w] != null), beat = played.filter(h => h.pts > proj[h.w]).length, all = p.hist.map(h => h.pts);
  const owner = w.teams.find(t => t.players.includes(id)), mine = owner === me || owner?.rosterId === w.me, starts = plan.includes(id), up = ups.find(u => u.player.id === id);
  const others = me.players.filter(x => x !== id && w.players[x]).map(x => w.players[x]).sort((x, y) => (+(y.pos === p.pos) - +(x.pos === p.pos)) || expected(y) - expected(x));
  if (b && !others.includes(b)) others.unshift(b);
  const scale = Math.max(r.ceil, rb?.ceil ?? 0, 1) * 1.08, at = (v: number) => `${Math.min(100, 100 * v / scale)}%`;
  const m = mv.find(x => x.in.id === id || x.out?.id === id), done = p.status === 'done';
  const verdict = w.offseason ? { t: mine ? 'On your team.' : owner ? `On ${owner.name}.` : 'Not on a team in your league.' } : locked(p) ? { t: done ? `Finished with ${n1(p.actual ?? 0)} points.` : 'Playing right now.' }
    : m?.in.id === id ? { t: `Start ${m.out ? `ahead of ${m.out.name}` : 'in your empty spot'}`, m }
    : m ? { t: `Sit for ${m.in.name}`, m }
    : mine ? { t: starts ? 'In your lineup, and should be.' : isOut(p) ? 'On your bench. Not expected to play.' : 'On your bench. Your starters project higher.' }
    : owner ? { t: `On ${owner.name}.` }
    : up ? { t: up.now > .05 ? `Pick up: ${plus(up.now)} pts this week.` : 'Worth a bench spot.', s: [up.startsFor && `Starts ahead of ${up.startsFor.name}.`, up.drop && `Drop ${up.drop.name}.`].filter(Boolean).join(' ').replaceAll('..', '.') }
    : { t: 'Available, but would not improve your team.' };
  const sc = scout(w, p);
  const fmt = (v: number, u?: string) => u === '%' ? Math.round(v) + '%' : n1(v);
  const q = w.offseason ? `How does ${p.name} look for next season?` : b ? `Compare ${p.name} with ${b.name} this week. Who should I start, and why?` : mine ? `Should I start or sit ${p.name} this week?` : owner ? `How worried should I be about ${p.name} this week?` : `Should I pick up ${full(p)}, and who would I drop?`;
  return <div className="ps">
    <header style={{ background: teamColor(w, p) }}><div><small>{[p.pos, p.team, game(p) && `${game(p)}${p.date ? `, ${day(p.date)}` : ''}`].filter(Boolean).join(' · ')}</small><h2>{p.name}</h2><Tag p={p} />{p.owned != null && !p.injury && <small>Rostered in {Math.round(p.owned)}%</small>}</div><Face p={p} w={w} cut size={148} /></header>
    <div className="verdict"><div><b>{verdict.t}</b>{'s' in verdict && verdict.s && <span>{verdict.s}</span>}</div>{'m' in verdict && verdict.m && <button className="main" onClick={() => g.apply(verdict.m!)}>Swap <b>{plus(verdict.m.gain)}</b></button>}</div>
    <div className="tools"><Star id={proKey(w.sport, p.id)} name={p.name} label /><PickBox p={p} label /></div>
    <div className="figs"><div><b>{w.offseason ? p.hist.length : done ? n1(p.actual ?? 0) : pts(p)}</b><span>{w.offseason ? 'games' : done ? 'final' : p.projSource === 'average' ? 'estimated' : 'projected'}</span></div><div><b>{n1(seasonAvg(p))}</b><span>average</span></div><div><b>{n1(form(p))}</b><span>last three</span></div></div>

    <section>{w.offseason ? null : b ? <><div className="head"><h3>{last(p)} against {last(b)}</h3></div><Reasons list={reasons(w, p, b)} /></>
      : <>{(['pros', 'cons'] as const).map((k, i) => <div className="side-why" key={k}><div className="head"><h3>{i ? 'Cons' : 'Pros'}</h3></div>{sc[k].length ? <Reasons list={sc[k]} /> : <p className="hint">{i ? 'No red flags in the numbers.' : 'Nothing stands out this week.'}</p>}</div>)}</>}
      {b && expected(b) > 0 && expected(p) > 0 && <p className="odds"><b>{pct(beats(w, p, b))}</b> of the time, {last(p)} outscores {last(b).replace(/\.$/, '')}.</p>}
      <button className="askbar" onClick={() => g.ask(q)}><Icon n="ask" size={20} />{b ? `Ask ${g.ai}: ${last(p)} or ${last(b)}?` : `Ask ${g.ai} about ${last(p)}`}<Icon n="right" size={18} /></button>
    </section>
    {expected(p) > 0 && !done && <section><h3>Bad week to good week</h3>
      {[{ p, r, c: 'k1' }, ...(b && expected(b) > 0 ? [{ p: b, r: rb!, c: 'k2' }] : [])].map(x => <div className="range" key={x.p.id}>{b && <span>{short(x.p)}</span>}<em>{n1(x.r.floor)}</em><div className="track"><i className={x.c} style={{ left: at(x.r.floor), right: `calc(100% - ${at(x.r.ceil)})` }} /><u style={{ left: at(x.r.mid) }} /></div><em>{n1(x.r.ceil)}</em></div>)}
    </section>}
    {all.length > 0 && <section><div className="head"><h3>Week by week</h3><label className="cmp">vs <select value={vs} onChange={e => setVs(e.target.value)} aria-label="Compare with"><option value="">nobody</option>{others.map(o => <option key={o.id} value={o.id}>{o.name}, {o.pos}</option>)}</select></label></div>
      <Weekly w={w} a={p} b={b} proj={proj} />{!b && played.length > 2 && <p className="hint">Beat the projection in {beat} of {played.length} weeks.</p>}</section>}
    {!!tr.length && <section><h3>Usage, last three against the season</h3><div className="trends">{tr.map(t => <div key={t.label}><span>{t.label}</span><b>{fmt(t.recent, t.unit)}</b><small>{fmt(t.season, t.unit)} season{Math.abs(t.change) >= .1 && <em className={t.good ? 'up' : 'down'}> {t.change > 0 ? '▲' : '▼'}{Math.round(Math.abs(t.change) * 100)}%</em>}</small><Spark s={t.series} /></div>)}</div>
      {mu && <p className="hint">{p.opp} allow the {mu.rank === 1 ? '' : ord(mu.rank) + ' '}most points to {posName(sport, p.pos)}, out of {mu.of} teams.</p>}</section>}
    {!!all.length && <section><h3>Game log</h3><div className="scroll"><table><thead><tr><th>Wk</th><th>Opp</th><th>Pts</th>{!!played.length && <th>vs proj.</th>}{sport.metrics(p.pos).map(x => <th key={x.key}>{x.label}</th>)}</tr></thead><tbody>
      {[...p.hist].reverse().map(h => <tr key={h.w}><td>{h.w}</td><td>{h.opp}</td><td><b>{n1(h.pts)}</b></td>{!!played.length && <td>{proj[h.w] != null ? plus(h.pts - proj[h.w]) : ''}</td>}{sport.metrics(p.pos).map(x => { const v = x.get(h.s); return <td key={x.key}>{v == null ? '0' : x.unit === '%' ? Math.round(v) + '%' : Number.isInteger(v) ? v : n1(v)}</td>; })}</tr>)}
    </tbody></table></div></section>}
  </div>;
}
