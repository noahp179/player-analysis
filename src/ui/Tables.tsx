import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Player } from '../types';
import { expected, matchup, ord, range } from '../engine';
import { posFilters } from '../sports';
import { useGame } from './game';
import { Face, Icon, Meta, Pills, form, n1, plus, seasonAvg, short } from './bits';

interface Col<T> { key: string; label: string; by?: (r: T) => number; show: (r: T) => ReactNode; tip?: string }
/** A table you can sort by any number. Clicking a row shows the player in the side panel. */
function Table<T>({ rows, cols, who, pick, start, limit = 80 }: { rows: T[]; cols: Col<T>[]; who: (r: T) => Player; pick: (r: T) => void; start: string; limit?: number }) {
  const { w, sel } = useGame(), [by, setBy] = useState(start), [up, setUp] = useState(false), col = cols.find(c => c.key === by);
  const list = (col?.by ? [...rows].sort((a, b) => (col.by!(b) - col.by!(a)) * (up ? -1 : 1)) : rows).slice(0, limit);
  return <div className="tablebox"><table className="data"><thead><tr><th>Player</th>{cols.map(c => <th key={c.key} className={`c-${c.key}`} title={c.tip} aria-sort={by === c.key ? up ? 'ascending' : 'descending' : undefined}>{c.by ? <button onClick={() => { setUp(by === c.key && !up); setBy(c.key); }}>{c.label}<Icon n="down" size={12} /></button> : c.label}</th>)}</tr></thead>
    <tbody>{list.map(r => { const p = who(r); return <tr key={p.id} className={sel.id === p.id ? 'on' : ''} onClick={() => pick(r)}><td><button className="cell" data-pid={p.id} onClick={e => { e.stopPropagation(); pick(r); }}><Face p={p} w={w} size={38} /><span className="who"><b>{p.name}</b><Meta p={p} brief /></span></button></td>{cols.map(c => <td key={c.key} className={`c-${c.key}`}>{c.show(r)}</td>)}</tr>; })}</tbody></table></div>;
}
const Bars = ({ p, hi }: { p: Player; hi: number }) => { const l = p.hist.slice(-8); return <svg className="bars" width="78" height="30" aria-hidden>{l.map((h, i) => { const ht = Math.max(2, 29 * Math.max(0, h.pts) / hi); return <rect key={h.w} x={(8 - l.length + i) * 10} y={30 - ht} width="7" height={ht} rx="1.5" className={i >= l.length - 3 ? 'new' : ''} />; })}</svg>; };
const Trend = ({ p }: { p: Player }) => { const a = seasonAvg(p), d = form(p) - a, big = p.hist.length > 4 && Math.abs(d) >= Math.max(1.5, a * .15); return <>{n1(form(p))} <span className={`tr ${big ? d > 0 ? 'up' : 'down' : ''}`}>{big ? d > 0 ? '▲' : '▼' : ''}</span></>; };
const Foe = ({ p }: { p: Player }) => { const { w } = useGame(), m = matchup(w, p); return m ? <span className={m.rank <= m.of / 3 ? 'up' : m.rank > 2 * m.of / 3 ? 'down' : ''}>{ord(m.rank)}</span> : <span className="dim">–</span>; };
const top8 = (ps: Player[]) => Math.max(1, ...ps.flatMap(p => p.hist.slice(-8).map(h => h.pts)));
const FOE = 'Where this week’s opponent ranks for points allowed to the position. 1st allows the most.';

export function Pickups() {
  const g = useGame(), { w, ups, me, sport } = g, [pos, setPos] = useState(''), final = w.week >= w.league.lastWeek;
  const has = posFilters(sport, w.league.slots).filter(f => ups.some(u => f.test(u.player))), on = has.find(f => f.value === pos), list = ups.filter(u => !on || on.test(u.player)), hi = top8(list.map(u => u.player));
  type U = typeof list[number];
  const cols: Col<U>[] = [
    { key: 'now', label: 'Adds', by: u => u.now + u.score / 1e4, tip: 'Points added to your best lineup this week', show: u => u.now > .05 ? <b className="up">{plus(u.now)}</b> : <span className="dim">Depth</span> },
    ...(final ? [] : [{ key: 'later', label: 'Later', by: (u: U) => u.later, tip: 'Points added a week after this one', show: (u: U) => u.later > .05 ? plus(u.later) : <span className="dim">–</span> }]),
    { key: 'proj', label: 'Projected', by: u => expected(u.player), show: u => n1(expected(u.player)) },
    { key: 'over', label: 'Starts ahead of', show: u => u.startsFor ? short(u.startsFor) : <span className="dim">Bench</span> },
    { key: 'drop', label: 'Drop', show: u => u.drop ? short(u.drop) : <span className="dim">Nobody</span> },
    { key: 'form', label: 'Last 3', by: u => form(u.player), show: u => <Trend p={u.player} /> },
    { key: 'bars', label: 'Last 8', show: u => <Bars p={u.player} hi={hi} /> },
    { key: 'own', label: 'Rostered', by: u => u.player.owned ?? -1, tip: 'Share of Sleeper leagues where someone has this player', show: u => u.player.owned != null ? `${Math.round(u.player.owned)}%` : '–' },
  ];
  return <div className="pane"><div className="head"><div><h1>Pickups</h1><p className="hint">{final ? 'Last week of your season, so only points this week count.' : 'Available players, ranked by what they add to your lineup.'}{me.faab != null ? ` $${me.faab} left to bid.` : ''}</p></div>
    <button className="small main" onClick={() => g.ask(`Research the waiver wire for me. Which two or three ${on ? on.label + (on.tip ? ` (${on.tip})` : '') + ' ' : ''}adds help my team most${final ? ' this week' : ' from here on'}, who do I drop for each, and what could go wrong?`)}><Icon n="ask" size={18} />Have Claude research</button></div>
    <Pills label="Position" value={pos} onChange={setPos} options={[['', 'All'], ...has.map((f): [string, string, string?] => [f.value, f.label, f.tip])]} />
    {list.length ? <Table rows={list} cols={cols} who={u => u.player} pick={u => g.player(u.player, u.startsFor)} start="now" /> : <p className="hint">Nobody available would improve this team.</p>}
  </div>;
}

export function Players() {
  const g = useGame(), { w, sport, opp } = g, [q, setQ] = useState(''), [who, setWho] = useState('all'), [pos, setPos] = useState(''), box = useRef<HTMLInputElement>(null);
  useEffect(() => { box.current?.focus(); }, []);
  const filters = posFilters(sport, w.league.slots), on = filters.find(f => f.value === pos);
  const owner = useMemo(() => new Map(w.teams.flatMap(t => t.players.map(p => [p, t] as const))), [w.teams]);
  const rows = Object.values(w.players).filter(p => (!on || on.test(p)) && (q ? p.name.toLowerCase().includes(q.toLowerCase()) : who === 'mine' ? owner.get(p.id)?.rosterId === w.me : who === 'opp' ? owner.get(p.id)?.rosterId === w.opp : who === 'free' ? !owner.has(p.id) : true));
  const hi = top8(rows);
  const cols: Col<Player>[] = [
    { key: 'proj', label: 'Projected', by: expected, show: p => <b className={expected(p) <= 0 ? 'zero' : ''}>{n1(expected(p))}</b> },
    { key: 'range', label: 'Bad to good week', by: p => range(sport, p).ceil, tip: 'Sorts by the good week', show: p => { const r = range(sport, p); return expected(p) > 0 ? `${n1(r.floor)} to ${n1(r.ceil)}` : <span className="dim">–</span>; } },
    { key: 'avg', label: 'Average', by: seasonAvg, show: p => n1(seasonAvg(p)) },
    { key: 'form', label: 'Last 3', by: form, show: p => <Trend p={p} /> },
    { key: 'bars', label: 'Last 8', show: p => <Bars p={p} hi={hi} /> },
    { key: 'foe', label: 'Matchup', by: p => -(matchup(w, p)?.rank ?? 99), tip: FOE, show: p => <Foe p={p} /> },
    { key: 'team', label: 'Team', show: p => owner.get(p.id)?.name ?? <span className="dim">Available</span> },
  ];
  return <div className="pane"><div className="head"><h1>Players</h1><label className="search"><Icon n="players" size={18} /><input ref={box} id="find" type="search" placeholder="Find any player" aria-label="Find any player" value={q} onChange={e => setQ(e.target.value)} /><kbd>/</kbd></label></div>
    <div className="filters"><Pills label="Whose" value={q ? 'all' : who} onChange={v => { setWho(v); setQ(''); }} options={[['all', 'Everyone'], ['mine', 'Yours'], ...(opp ? [['opp', 'Opponent'] as [string, string]] : []), ['free', 'Available']]} />
      <Pills label="Position" value={pos} onChange={setPos} options={[['', 'All'], ...filters.map((f): [string, string, string?] => [f.value, f.label, f.tip])]} /></div>
    {rows.length ? <Table rows={rows} cols={cols} who={p => p} pick={p => g.player(p)} start="proj" /> : <p className="hint">No player matches{q ? ` “${q}”` : ' those filters'}.</p>}
  </div>;
}
