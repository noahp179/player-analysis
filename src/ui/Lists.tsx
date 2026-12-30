import { useMemo, useState } from 'react';
import type { Player } from '../types';
import { expected } from '../engine';
import { teamColor } from '../teams';
import { useGame } from './game';
import { Face, Icon, Meta, Pills, form, n1, plus, pts, seasonAvg } from './bits';

export function Pickups() {
  const g = useGame(), { w, ups, me, sport } = g, [pos, setPos] = useState('');
  const list = ups.filter(u => !pos || u.player.pos === pos).slice(0, 25), final = w.week >= w.league.lastWeek, [top, ...rest] = list;
  const has = sport.positions.filter(p => ups.some(u => u.player.pos === p));
  return <>
    <section className="hero"><div className="title"><div><h1>Pickups</h1><p>{final ? 'Last week of your season, so only points this week count' : 'Ranked by what they add to your lineup'}{me.faab != null ? `. $${me.faab} left to bid` : ''}</p></div></div>
      <Pills label="Position" value={pos} onChange={setPos} options={[['', 'All'], ...has.map((p): [string, string] => [p, p])]} /></section>
    <div className="one">
      {!top && <p className="hint">Nobody available would improve this team.</p>}
      {top && <button className="feature big" style={{ background: teamColor(w, top.player) }} onClick={() => g.player(top.player, top.startsFor)}>
        <span><small>{top.player.pos} · {top.player.team}</small><b>{top.player.name}</b><em>{top.now > .05 ? `${plus(top.now)} pts this week` : 'Adds depth'}</em><small>{top.startsFor ? `Starts ahead of ${top.startsFor.name}. ` : ''}{top.drop ? `Drop ${top.drop.name}.` : ''}</small></span>
        <Face p={top.player} w={w} cut size={150} /></button>}
      <button className="askbar" onClick={() => g.ask(`Research the waiver wire for me. Which two or three ${pos ? pos + ' ' : ''}adds help my team most${final ? ' this week' : ' from here on'}, who do I drop for each, and what could go wrong?`)}><Icon n="ask" size={20} />Have Claude research {pos ? `${pos} pickups` : 'these'}<Icon n="right" size={18} /></button>
      <ul className="rows">{rest.map(u => <li key={u.player.id} className="row"><button className="body" onClick={() => g.player(u.player, u.startsFor)}><Face p={u.player} w={w} /><span className="who"><b>{u.player.name}</b><Meta p={u.player} /><small>{u.startsFor ? `Starts ahead of ${u.startsFor.name}` : u.drop ? `Bench depth over ${u.drop.name}` : 'Bench depth'}</small></span>
        <span className={`num ${u.now > .05 ? 'up' : ''}`}>{u.now > .05 ? plus(u.now) : n1(expected(u.player))}<small>{u.now > .05 ? 'this week' : 'projected'}</small></span></button></li>)}</ul>
    </div>
  </>;
}

const Bars = ({ p, hi }: { p: Player; hi: number }) => { const l = p.hist.slice(-8); return <svg className="bars" width="62" height="28" aria-hidden>{l.map((h, i) => { const ht = Math.max(2, 27 * Math.max(0, h.pts) / hi); return <rect key={h.w} x={(8 - l.length + i) * 8} y={28 - ht} width="6" height={ht} rx="1.5" className={i >= l.length - 3 ? 'new' : ''} />; })}</svg>; };

export function Players() {
  const g = useGame(), { w, sport, opp } = g, [q, setQ] = useState(''), [who, setWho] = useState('mine'), [pos, setPos] = useState(''), [by, setBy] = useState('proj');
  const owner = useMemo(() => new Map(w.teams.flatMap(t => t.players.map(p => [p, t] as const))), [w.teams]);
  const key = (p: Player) => by === 'proj' ? expected(p) : by === 'avg' ? seasonAvg(p) : p.hist.length < 5 ? -99 : form(p) - seasonAvg(p);
  const rows = Object.values(w.players).filter(p => (!pos || p.pos === pos) && (q ? p.name.toLowerCase().includes(q.toLowerCase()) : who === 'mine' ? owner.get(p.id)?.rosterId === w.me : who === 'opp' ? owner.get(p.id)?.rosterId === w.opp : who === 'free' ? !owner.has(p.id) : true))
    .sort((a, b) => key(b) - key(a)).slice(0, 60);
  const hi = Math.max(1, ...rows.flatMap(p => p.hist.slice(-8).map(h => h.pts)));
  return <>
    <section className="hero"><label className="search"><Icon n="players" size={20} /><input type="search" placeholder="Find any player" aria-label="Find any player" value={q} onChange={e => setQ(e.target.value)} /></label>
      <Pills label="Whose" value={q ? 'all' : who} onChange={v => { setWho(v); setQ(''); }} options={[['mine', 'Yours'], ...(opp ? [['opp', 'Opponent'] as [string, string]] : []), ['free', 'Available'], ['all', 'Everyone']]} /></section>
    <div className="one">
      <div className="sortrow"><label>Position <select value={pos} onChange={e => setPos(e.target.value)}><option value="">All</option>{sport.positions.map(p => <option key={p}>{p}</option>)}</select></label>
        <label>Sort by <select value={by} onChange={e => setBy(e.target.value)}><option value="proj">Projected</option><option value="avg">Season average</option><option value="hot">Hottest lately</option></select></label></div>
      <ul className="rows">{rows.map(p => { const a = seasonAvg(p), d = form(p) - a, big = p.hist.length > 4 && Math.abs(d) >= Math.max(1.5, a * .15); return <li key={p.id} className="row"><button className="body" onClick={() => g.player(p)}><Face p={p} w={w} /><span className="who"><b>{p.name}</b><Meta p={p} />{who === 'all' || q ? <small>{owner.get(p.id)?.name ?? 'Available'}</small> : null}</span>
        <Bars p={p} hi={hi} />
        <span className={`num ${by === 'hot' ? d > 0 ? 'up' : 'down' : expected(p) <= 0 && by === 'proj' ? 'zero' : ''}`}>{by === 'proj' ? pts(p) : by === 'avg' ? n1(a) : plus(d)}<small className={big ? d > 0 ? 'up' : 'down' : ''}>{by === 'hot' ? 'vs average' : big ? d > 0 ? '▲ hot' : '▼ cold' : 'steady'}</small></span></button></li>; })}</ul>
      {!rows.length && <p className="hint">No player matches{q ? ` “${q}”` : ' those filters'}.</p>}
      {rows.length > 0 && <p className="hint">Bars are points over the last eight games played, with the last three highlighted.</p>}
    </div>
  </>;
}
