import { useState } from 'react';
import type { Player } from '../types';
import { expected, isOut, matchup, ord } from '../engine';
import { collegeKey, proKey, useWatch, type Watched } from '../watch';
import { line, perGame, useCollege, type Bio } from '../college';
import { useGame } from './game';
import { Face, Icon, Meta, form, n1, seasonAvg } from './bits';
import { CollegeCell, CollegeHits, Synced, gameText } from './Prospects';
import { Bars, Trend, top8 } from './Tables';
import { Star } from './Star';
import { Table, type Col } from './Table';

export function Watchlist() {
  const g = useGame(), { w, ups } = g, list = useWatch(), [q, setQ] = useState(''), cfb = w.sport === 'nfl';
  const pros = list.filter(x => x.key.startsWith(`${w.sport}/`)).map(x => w.players[x.key.slice(w.sport.length + 1)]).filter((p): p is Player => !!p);
  const kids = cfb ? list.filter((x): x is Watched & { bio: Bio } => x.key.startsWith('cfb/') && !!x.bio).map(x => x.bio) : [], c = useCollege(kids);
  const owner = (p: Player) => w.teams.find(t => t.players.includes(p.id)), hi = top8(pros), t = q.trim().toLowerCase();
  const found = t.length > 1 ? Object.values(w.players).filter(p => p.name.toLowerCase().includes(t)).sort((a, b) => expected(b) - expected(a)).slice(0, 6) : [];
  const Dash = <span className="dim">–</span>;
  const proCols: Col<Player>[] = [
    { key: 'proj', label: 'Projected', by: expected, show: p => <b className={expected(p) <= 0 ? 'zero' : ''}>{isOut(p) ? 'Out' : n1(expected(p))}</b> },
    { key: 'avg', label: 'Average', by: seasonAvg, show: p => n1(seasonAvg(p)) },
    { key: 'form', label: 'Last 3', by: form, show: p => <Trend p={p} /> },
    { key: 'bars', label: 'Last 8', show: p => <Bars p={p} hi={hi} /> },
    { key: 'foe', label: 'Matchup', by: p => -(matchup(w, p)?.rank ?? 99), tip: 'Where this week’s opponent ranks for points allowed to the position. 1st allows the most.', show: p => { const m = matchup(w, p); return m ? ord(m.rank) : Dash; } },
    { key: 'team', label: 'Team', by: p => owner(p) ? 0 : 1, show: p => { const o = owner(p), u = ups.find(x => x.player.id === p.id); return o ? o.name : <b className="up">{u && u.now > .05 ? `Available, adds ${n1(u.now)}` : 'Available'}</b>; } },
    { key: 'star', label: '', show: p => <Star id={proKey(w.sport, p.id)} name={p.name} /> },
  ];
  const kidCols: Col<Bio>[] = [
    { key: 'ppg', label: 'PPR a game', by: b => perGame(c.of(b.id)), show: b => c.of(b.id)?.games.length ? <b>{n1(perGame(c.of(b.id)))}</b> : Dash },
    { key: 'season', label: 'This season', show: b => { const x = c.of(b.id); return x?.games.length ? line(b.pos, x.games) : <span className="dim">{c.busy ? 'Loading' : 'No games'}</span>; } },
    { key: 'last', label: 'Last game', by: b => c.of(b.id)?.games.at(-1)?.pts ?? -1, show: b => { const now = c.live(b.id, b.teamId), l = now ?? c.of(b.id)?.games.at(-1); return now && c.game(b.teamId)?.state === 'in' ? <><span className="tag live">Now</span> {n1(now.pts)}</> : l ? <>{n1(l.pts)} <span className="dim">{l.home ? 'vs' : 'at'} {l.opp}</span></> : Dash; } },
    { key: 'next', label: 'Next game', show: b => gameText(c.game(b.teamId)) ?? Dash },
    { key: 'star', label: '', show: b => <Star id={collegeKey(b.id)} name={b.name} bio={b} /> },
  ];
  return <div className="pane"><div className="head"><div><h1>Watchlist</h1><p className="hint">{cfb ? 'Players you are keeping an eye on, in the NFL and in college.' : 'Players you are keeping an eye on.'}</p></div>
    <label className="search"><Icon n="players" size={18} /><input id="find" type="search" placeholder={cfb && !__ARTIFACT__ ? 'Add an NFL or college player' : 'Add a player'} aria-label="Find a player to watch" value={q} onChange={e => setQ(e.target.value)} /></label></div>
    {t.length > 1 ? <>{(found.length > 0 || !cfb || __ARTIFACT__) && <section><h2>{cfb ? 'NFL players' : g.sport.label}</h2>{found.length ? <ul className="rows hits">{found.map(p => <li className="row" key={p.id}><button className="body" onClick={() => g.player(p)}><Face p={p} w={w} size={36} /><span className="who"><b>{p.name}</b><Meta p={p} brief /></span></button><Star id={proKey(w.sport, p.id)} name={p.name} label /></li>)}</ul> : <p className="hint">Nobody matches “{q}”.</p>}</section>}{cfb && !__ARTIFACT__ && <CollegeHits q={q} />}<button className="small" onClick={() => setQ('')}>Back to watchlist</button></>
      : !pros.length && !kids.length ? <div className="done"><span><Icon n="watchlist" size={22} /></span><div><h2>Nobody here yet</h2><p>Click the star beside any player, or search above.{cfb ? ' College players keep their season stats up to date here.' : ''}</p></div>{cfb && <button className="small" onClick={() => g.go('prospects')}>See prospects</button>}</div>
      : <>{pros.length > 0 && <section><div className="head"><h2>{cfb ? 'NFL' : g.sport.label}</h2></div><Table rows={pros} cols={proCols} id={p => p.id} cell={p => <><Face p={p} w={w} size={38} /><span className="who"><b>{p.name}</b><Meta p={p} brief /></span></>} pick={p => g.player(p)} start="" /></section>}
        {kids.length > 0 && <section><div className="head"><h2>College</h2><Synced c={c} /></div><Table rows={kids} cols={kidCols} id={b => collegeKey(b.id)} cell={b => <CollegeCell b={b} />} pick={b => g.college(b)} start="" /></section>}</>}
  </div>;
}
