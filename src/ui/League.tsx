import { useEffect, useMemo, useState } from 'react';
import { SPORTS, posName } from '../sports';
import { ord } from '../engine';
import { formAt, formNow, formWeek, history, simulate, type History, type Odds as O } from '../season';
import { rivals, type Rival } from '../rivals';
import { loadDraft, type LeagueDraft } from '../sleeper';
import type { World } from '../types';
import { useGame } from './game';
import { Icon, n1, pct, useWidth } from './bits';
import { Table, type Col } from './Table';

export function useHistory(w: World) {
  const [h, set] = useState<History>(), [err, setErr] = useState(''), [draft, setDraft] = useState<LeagueDraft | null>(null);
  useEffect(() => { let on = true; history(w).then(x => on && set(x), () => on && setErr('Sleeper did not send your league’s past weeks. Try again in a minute.')); if (w.source === 'live') loadDraft(w).then(d => on && setDraft(d), () => {}); return () => { on = false; }; }, [w.league.id, w.asOf]);
  return { h, err, draft };
}
const share = (x: number) => x <= 0 ? '0%' : x >= 1 ? '100%' : x < .01 ? '<1%' : x > .99 ? '>99%' : `${Math.round(100 * x)}%`;

export function SeasonOdds() {
  const g = useGame(), { w, me, ups } = g, { h, err } = useHistory(w), R = w.league.rules, late = w.week >= R.start, [add, setAdd] = useState(''), [drop, setDrop] = useState('');
  const run = (x: World, hh: History) => simulate(x, hh, w.week, formNow(x, hh), { week: formWeek(x), bracket: late, runs: 10000 });
  const now = useMemo(() => h && !w.offseason && !w.league.finished ? run(w, h) : h && run(w, h), [h, w.players]);
  const path = useMemo(() => { if (!h) return []; const ids = w.teams.map(t => t.rosterId), out: { w: number; o: O }[] = []; for (let x = 2; x <= Math.min(w.week - 1, R.start); x++) out.push({ w: x, o: simulate(w, h, x, formAt(h, ids, x), { runs: 2500 }).get(w.me)! }); return out; }, [h]);
  const what = useMemo(() => { if (!h || !add) return; const out = drop || ups.find(u => u.player.id === add)?.drop?.id; return run({ ...w, teams: w.teams.map(t => t.rosterId === w.me ? { ...t, players: t.players.filter(x => x !== out).concat(add) } : t) }, h).get(w.me)!; }, [h, add, drop]);
  if (err) return <div className="pane"><h1>Season odds</h1><p className="err">{err}</p></div>;
  if (!h || !now) return <div className="pane"><h1>Season odds</h1><p className="hint">Loading your league’s season</p></div>;
  const mine = now.get(w.me)!, rows = w.teams.map(t => ({ t, o: now.get(t.rosterId)!, f: h.weeks.filter(x => x.team === t.rosterId) })).filter(r => !late || r.o.playoffs > 0), done = w.league.finished || w.offseason, champ = done && h.bracket.find(x => x.p === 1)?.w;
  const pts = (f: History['weeks']) => f.length ? f.reduce((a, b) => a + b.pts, 0) / f.length : 0;
  const cols: Col<(typeof rows)[number]>[] = [
    ...(late ? [] : [{ key: 'po', label: 'Playoffs', by: (r: (typeof rows)[number]) => r.o.playoffs, show: (r: (typeof rows)[number]) => <Meter v={r.o.playoffs} /> }]),
    { key: 'ti', label: 'Title', by: r => r.o.title, show: r => <Meter v={r.o.title} two /> },
    ...(late ? [] : [{ key: 'wi', label: 'Likely wins', by: (r: (typeof rows)[number]) => r.o.wins, show: (r: (typeof rows)[number]) => n1(r.o.wins) }]),
    { key: 'avg', label: 'Points a week', by: r => pts(r.f), show: r => n1(pts(r.f)) }];
  return <div className="pane"><div className="head"><div><h1>Season odds</h1><p className="hint">The rest of your season, played out 10,000 times.</p></div></div>
    {h.made && <p className="fair"><b>Sample schedule.</b> The sample teams never played each other, so this season is made up from their players’ real scores.</p>}
    {champ ? <p className="lead">This season is over. {champ === w.me ? 'You won the title.' : `${w.teams.find(t => t.rosterId === champ)?.name} won the title.`} The odds come back when your new season starts.</p> : <div className="twobig">{!late && <div><strong>{share(mine.playoffs)}</strong><span>to make the playoffs</span></div>}<div><strong>{share(mine.title)}</strong><span>to win the title</span></div><p>{late ? w.league.stage ? `You are in the ${w.league.stage.toLowerCase()} this week. ` : mine.title === 0 ? 'You are out of the title race. ' : '' : `You finish ${ord(Math.round(mine.seed))} on average, with about ${n1(mine.wins)} wins. `}{mine.title > 0 && 'This assumes you start your best lineup.'}</p></div>}
    {!champ && mine.title > 0 && ups.length > 0 && <section className="card what"><h2>What would a pickup change?</h2><div className="filters"><label className="cmp">Add <select value={add} onChange={e => { setAdd(e.target.value); }}><option value="">Pick a player</option>{ups.slice(0, 40).map(u => <option key={u.player.id} value={u.player.id}>{u.player.name}, {u.player.pos}</option>)}</select></label><label className="cmp">Drop <select value={drop} onChange={e => setDrop(e.target.value)}><option value="">Best choice</option>{me.players.filter(id => w.players[id]).map(id => <option key={id} value={id}>{w.players[id].name}</option>)}</select></label></div>
      {what && <p className="lead">{!late && <>Playoffs {share(mine.playoffs)} to <b>{share(what.playoffs)}</b>, title </>}{late && 'Title '}{share(mine.title)} to <b className={what.title > mine.title + .004 ? 'up' : what.title < mine.title - .004 ? 'down' : ''}>{share(what.title)}</b>{!drop && (() => { const d = ups.find(u => u.player.id === add)?.drop; return d ? `, dropping ${d.name}` : ''; })()}.</p>}</section>}
    {!champ && <Table head="Team" key="odds" rows={rows} cols={cols} id={r => `team/${r.t.rosterId}`} pick={r => g.rival(r.t.rosterId)} start="ti" cell={r => <span className="who"><b>{r.t.name}{r.t.rosterId === w.me && ' (you)'}</b><span className="meta">{r.t.record}</span></span>} />}
    {path.length > 2 && <section><h2>How your odds moved</h2><Path pts={path} /></section>}
    <p className="hint">Each run gives every team a score around what its best lineup usually makes. Odds for earlier weeks use only the scores up to then. Injuries, trades and pickups still to come are not in here, so treat 40% and 45% as the same.</p>
  </div>;
}
const Meter = ({ v, two }: { v: number; two?: boolean }) => <span className="meter"><span className="track"><i className={two ? 'k2' : 'k1'} style={{ width: `${100 * v}%` }} /></span><b>{share(v)}</b></span>;
function Path({ pts }: { pts: { w: number; o: O }[] }) {
  const [ref, wd] = useWidth<HTMLDivElement>(), [hot, setHot] = useState<number>(), H = 190, L = 40, R = 74, x = (i: number) => L + (wd - L - R) * i / (pts.length - 1), y = (v: number) => 12 + (H - 38) * (1 - v), line = (f: (o: O) => number) => pts.map((p, i) => `${i ? 'L' : 'M'}${x(i)} ${y(f(p.o))}`).join(''), end = pts.at(-1)!.o, at = hot ?? pts.length - 1, a = y(end.playoffs), b = y(end.title);
  return <div className="chart card" ref={ref} onMouseLeave={() => setHot(undefined)} onMouseMove={e => { const r = e.currentTarget.getBoundingClientRect(); setHot(Math.max(0, Math.min(pts.length - 1, Math.round((e.clientX - r.left - 16 - L) / (wd - L - R) * (pts.length - 1))))); }}><p className="read">Before week {pts[at].w}: <b>{share(pts[at].o.playoffs)}</b> to make the playoffs, <b>{share(pts[at].o.title)}</b> to win it all</p>
    {wd > 0 && <svg width={wd} height={H} role="img" aria-label={pts.map(p => `Week ${p.w}: playoffs ${share(p.o.playoffs)}, title ${share(p.o.title)}`).join('. ')}>{[0, .5, 1].map(v => <g key={v}><line x1={L} x2={wd - R} y1={y(v)} y2={y(v)} className="grid" /><text x={L - 6} y={y(v) + 4} className="ax" textAnchor="end">{v * 100}%</text></g>)}
      {hot != null && <line x1={x(at)} x2={x(at)} y1={12} y2={H - 26} className="avg" />}
      <path d={line(o => o.playoffs)} className="l1" /><path d={line(o => o.title)} className="l2" />{[[a, 'l1'], [b, 'l2']].map(([, c], i) => <circle key={i} cx={x(at)} cy={y(i ? pts[at].o.title : pts[at].o.playoffs)} r={4.5} className={c as string} />)}
      <text x={wd - R + 10} y={Math.min(a, b - 16) + 4} className="ax on">Playoffs</text><text x={wd - R + 10} y={b + 4} className="ax on">Title</text>
      {pts.map((p, i) => (pts.length < 10 || i % 2 === 0) && <text key={i} x={x(i)} y={H - 6} className="ax" textAnchor="middle">Wk {p.w}</text>)}</svg>}</div>;
}

export function Rivals() {
  const g = useGame(), { w } = g, { h, err, draft } = useHistory(w), list = useMemo(() => rivals(w, h, draft), [w.players, w.teams.length, h, draft]), pos = list[0]?.spots.map(s => s.pos) ?? [], n = list.length;
  const cols: Col<Rival>[] = [{ key: 'pw', label: 'Overall', by: r => r.power, tip: 'Points a week from the best lineup, with everyone healthy', show: r => <span className={`rk ${tone(r.powerRank, n)}`}>{r.powerRank}</span> },
    ...pos.map((p, i): Col<Rival> => ({ key: `p${p}`, label: p, by: r => -r.spots[i].rank, show: r => <span className={`rk ${tone(r.spots[i].rank, n)}`} title={`${n1(r.spots[i].pts)} points a week`}>{r.spots[i].rank}</span> }))];
  return <div className="pane"><div className="head"><div><h1>Rivals</h1><p className="hint">Where every team ranks at each position. Click a team for its habits and how to deal with it.</p></div></div>
    {err && <p className="hint">{err}</p>}
    <Table head="Team" key="rivals" rows={list} cols={cols} id={r => `team/${r.team.rosterId}`} pick={r => g.rival(r.team.rosterId)} start="pw" cell={r => <span className="who"><b>{r.team.name}{r.team.rosterId === w.me && ' (you)'}</b><span className="meta">{r.team.record ?? (r.rec ? `${r.rec.w}-${r.rec.l}` : '')}{r.team.rosterId === w.opp && <> <span className="tag live">This week</span></>}</span></span>} />
    <div className="legend"><i className="rk good" />Strong<i className="rk bad" />Weak. Ranks use what each team’s players usually score, so an injured star still counts.</div></div>;
}
const tone = (r: number, n: number) => r <= n * .3 ? 'good' : r > n * .7 ? 'bad' : '';
export function RivalSheet({ id }: { id: number }) {
  const g = useGame(), { w, sport } = g, { h, draft } = useHistory(w), list = useMemo(() => rivals(w, h, draft), [w.players, h, draft]), r = list.find(x => x.team.rosterId === id); if (!r) return null;
  const x = r.habits, me = id === w.me, n = list.length;
  return <div className="ps"><header style={{ background: 'var(--field)' }}><div><small>{r.powerRank === 1 ? `Strongest of ${n} teams` : `${ord(r.powerRank)} strongest of ${n} teams`}</small><h2>{r.team.name}</h2><small>{r.team.record ?? (r.rec && `${r.rec.w}-${r.rec.l}`)}{r.avg ? `, ${n1(r.avg)} points a week` : ''}</small></div></header>
    {!me && r.tips.length > 0 && <section><h3>How to use this</h3><ul className="tips">{r.tips.map(t => <li key={t}>{t}</li>)}</ul></section>}
    {!me && <section><button className="main wide" onClick={() => { g.setDeal({ team: id, give: [], take: [], givePicks: [], takePicks: [] }); g.go('trades'); }}>Find a trade with them</button></section>}
    <section><h3>By position</h3><ul className="rows">{r.spots.map(s => <li className="row spot" key={s.pos}><span className={`rk ${tone(s.rank, n)}`}>{s.rank}</span><span className="who"><b>{sport.key === 'nfl' ? cap(posName(SPORTS[w.sport], s.pos)) : s.pos}</b><span className="meta">{s.best.slice(0, 2).map(p => p.name).join(', ') || 'Nobody'}</span></span></li>)}</ul></section>
    {x && <section><h3>This season</h3><dl className="facts"><div><dt>Pickups</dt><dd>{x.adds}{x.likes && <small> mostly {posName(sport, x.likes)}</small>}</dd></div><div><dt>Trades</dt><dd>{x.trades}</dd></div>{x.spent > 0 && <div><dt>Waiver money spent</dt><dd>${x.spent}</dd></div>}{x.sharp != null && <div><dt>Of the points they could have scored</dt><dd>{pct(x.sharp)}</dd></div>}<div><dt>Starters who scored nothing</dt><dd>{x.blanks}</dd></div>{x.first.length > 0 && <div><dt>First draft picks</dt><dd>{x.first.join(', ')}</dd></div>}</dl></section>}
    {!me && <section><button className="askbar" onClick={() => g.ask(`Scout ${r.team.name} for me. Position ranks of ${n}: ${r.spots.map(s => `${s.pos} ${s.rank} (${s.best.map(p => p.name).join(', ')})`).join('; ')}. ${r.tips.join(' ')} Mine: ${list.find(q => q.team.rosterId === w.me)!.spots.map(s => `${s.pos} ${s.rank}`).join(', ')}. How should I deal with them in trades and on waivers?`)}><Icon n="ask" size={18} />Ask Claude about this team<Icon n="right" size={16} /></button></section>}
  </div>;
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
