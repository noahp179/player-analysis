import { useEffect, useState } from 'react';
import { bio as readBio, line, news as readNews, perGame, schoolColor, search, useCollege, type Bio, type College, type News, type TeamGame } from '../college';
import { MADE, PROSPECTS, prospect, type Prospect } from '../models';
import { collegeKey } from '../watch';
import { mean } from '../engine';
import { useGame } from './game';
import { Icon, Mug, Pills, n1, photos } from './bits';
import { Columns } from './Columns';
import { Star } from './Star';
import { Table, type Col } from './Table';

export const collegePhoto = (id: string, w = 260) => __ARTIFACT__ ? photos.get(`cfb/${id}`) : `https://a.espncdn.com/combiner/i?img=/i/headshots/college-football/players/full/${id}.png&w=${w}`;
export const CollegeCell = ({ b }: { b: Bio }) => <><Mug src={collegePhoto(b.id)} name={b.name} color={schoolColor(b.color)} size={38} /><span className="who"><b>{b.name}</b><span className="meta"><b>{b.pos}</b> · {b.school}</span></span></>;
/** '2 min ago', and an honest word when the numbers are old. */
export const ago = (t: number) => { const m = Math.round((Date.now() - t) / 60e3); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); };
export function Synced({ c }: { c: ReturnType<typeof useCollege> }) {
  if (__ARTIFACT__) return <span className="synced">{c.at ? `College stats saved ${ago(c.at)}` : 'College stats are not in this copy'}</span>;
  return <span className="synced" role="status">{c.busy ? <><i className="spin tiny" />Updating college stats</> : <>{c.failed ? 'ESPN is not answering. ' : ''}{c.at ? `College stats updated ${ago(c.at)}` : 'No college stats yet'}<button className="more" onClick={c.refresh}>Refresh</button></>}</span>;
}
export const gameText = (g?: TeamGame) => !g || g.state === 'post' ? undefined : g.state === 'in' ? <span className="up"><b>{g.score}</b> {g.home ? 'vs' : 'at'} {g.opp}, {g.detail}</span> : `${g.home ? 'vs' : 'at'} ${g.opp}, ${new Date(g.date).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}`;
const lastGame = (c?: College) => c?.games.at(-1);
const Dash = () => <span className="dim">–</span>;
const POS: [string, string][] = [['', 'All'], ['QB', 'QB'], ['RB', 'RB'], ['WR', 'WR'], ['TE', 'TE']];

/** Finds any college player as you type. */
export function useSearch(q: string) {
  const [hits, setHits] = useState<{ id: string; name: string; school: string }[]>([]), [state, setState] = useState<'' | 'busy' | 'bad'>('');
  useEffect(() => {
    setHits([]); setState(''); if (q.trim().length < 3 || __ARTIFACT__) return;
    setState('busy'); let on = true;
    const t = setTimeout(() => search(q.trim()).then(h => { if (on) { setHits(h); setState(''); } }, () => on && setState('bad')), 300);
    return () => { on = false; clearTimeout(t); };
  }, [q]);
  return { hits, state };
}
/** Search results for college players, each one a click from their stats. */
export function CollegeHits({ q, skip }: { q: string; skip?: string[] }) {
  const g = useGame(), { hits: all, state } = useSearch(q), hits = all.filter(h => !skip?.includes(h.id)), [err, setErr] = useState('');
  const show = (id: string) => { setErr(''); readBio(id).then(b => g.college(b), () => setErr('ESPN did not send that player. Try again.')); };
  if (q.trim().length < 3 || (skip?.length && !hits.length)) return null;
  return <section><h2>{skip?.length ? 'More college players' : 'College players'}</h2>{state === 'busy' ? <p className="hint">Searching</p> : state === 'bad' ? <p className="err">ESPN is not answering. Try again in a minute.</p> : !hits.length ? <p className="hint">No college player matches “{q}”.</p>
    : <ul className="rows hits">{hits.map(h => <li className="row" key={h.id}><button className="body" onClick={() => show(h.id)}><Mug src={collegePhoto(h.id)} name={h.name} color="var(--field)" size={36} /><span className="who"><b>{h.name}</b><span className="meta">{h.school}</span></span><Icon n="right" size={18} /></button></li>)}</ul>}{err && <p className="err" role="alert">{err}</p>}</section>;
}

export function Prospects() {
  const g = useGame(), [pos, setPos] = useState(''), [q, setQ] = useState(''), sf = g.superflex, c = useCollege(PROSPECTS);
  const val = (p: Prospect) => sf ? p.sf : p.value, order = [...PROSPECTS].sort((a, b) => val(b) - val(a)), at = new Map(order.map((p, i) => [p.id, i + 1]));
  const rows = PROSPECTS.filter(p => (!pos || p.pos === pos) && p.name.toLowerCase().includes(q.trim().toLowerCase()));
  const cols: Col<Prospect>[] = [
    { key: 'value', label: 'Value', by: val, tip: 'Projected points above a free pickup over the first five NFL seasons, full PPR, 12 teams', show: p => <><b>{val(p)}</b> <span className="dim nth">{at.get(p.id)}</span></> },
    { key: 'ever', label: 'Starter odds', by: p => p.ever, tip: 'Chance of at least one season as a fantasy starter: top 12 QB, 24 RB, 24 WR or 12 TE', show: p => `${p.ever}%` },
    { key: 'bust', label: 'Bust', by: p => p.bust, show: p => `${p.bust}%` },
    { key: 'espn', label: 'ESPN', by: p => -(p.rank ?? 999), tip: 'Rank on ESPN’s draft board', show: p => p.rank ?? <Dash /> },
    { key: 'ppg', label: 'PPR a game', by: p => perGame(c.of(p.id)), tip: 'This college season, full PPR', show: p => c.of(p.id)?.games.length ? n1(perGame(c.of(p.id))) : <Dash /> },
    { key: 'last', label: 'Last game', by: p => lastGame(c.of(p.id))?.pts ?? -1, show: p => { const l = lastGame(c.of(p.id)), live = c.game(p.teamId); if (live?.state === 'in') { const s = c.live(p.id, p.teamId); return <><span className="tag live">Playing now</span>{s && ` ${n1(s.pts)}`}</>; } return l ? <>{n1(l.pts)} <span className="dim">{l.home ? 'vs' : 'at'} {l.opp}</span></> : <Dash />; } },
    { key: 'star', label: '', show: p => <Star id={collegeKey(p.id)} name={p.name} bio={slim(p)} /> },
  ];
  return <div className="pane"><div className="head"><div><h1>Prospects</h1><p className="hint">The 2027 rookie class, projected through five NFL seasons.</p></div>
    <label className="search"><Icon n="players" size={18} /><input id="find" type="search" placeholder="Find any college player" aria-label="Find any college player" value={q} onChange={e => setQ(e.target.value)} /></label></div>
    <p className="fair"><b>Early numbers.</b> In past classes this ranking only tied ESPN’s board, and its starter odds mostly held up. It uses the December board, so expect it to move after the January entry deadline and the April draft. Superflex values were not tested. Made {new Date(MADE + 'T12:00').toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}.</p>
    <div className="filters"><Pills label="Position" value={pos} onChange={setPos} options={POS} /><Pills label="League type" value={sf ? 'sf' : '1qb'} onChange={v => g.setSuperflex(v === 'sf')} options={[['1qb', 'One QB'], ['sf', 'Superflex']]} /><Synced c={c} /></div>
    {rows.length > 0 && <Table key={+sf} rows={rows} cols={cols} id={p => collegeKey(p.id)} cell={p => <CollegeCell b={p} />} pick={p => g.college(slim(p))} start="value" />}
    {!__ARTIFACT__ && <CollegeHits q={q} skip={rows.map(p => p.id)} />}{!rows.length && __ARTIFACT__ && <p className="hint">No prospect matches “{q}”. The full app can search every college player.</p>}
  </div>;
}
/** Just who they are, without the projection. */
export const slim = ({ id, name, pos, school, teamId, color, num, size, year }: Bio): Bio => ({ id, name, pos, school, teamId, color, num, size, year });

const LOG: Record<string, [string, string][]> = {
  QB: [['completions', 'Cmp'], ['passingAttempts', 'Att'], ['passingYards', 'Yds'], ['passingTouchdowns', 'TD'], ['interceptions', 'INT'], ['rushingYards', 'Rush yds'], ['rushingTouchdowns', 'Rush TD']],
  RB: [['rushingAttempts', 'Car'], ['rushingYards', 'Yds'], ['rushingTouchdowns', 'TD'], ['receptions', 'Rec'], ['receivingYards', 'Rec yds'], ['receivingTouchdowns', 'Rec TD']],
  WR: [['receptions', 'Rec'], ['receivingYards', 'Yds'], ['receivingTouchdowns', 'TD'], ['longReception', 'Long'], ['rushingYards', 'Rush yds']],
};
const place = (p: Prospect, sf: boolean) => { const v = (x: Prospect) => sf ? x.sf : x.value; return { all: 1 + PROSPECTS.filter(x => v(x) > v(p)).length, pos: 1 + PROSPECTS.filter(x => x.pos === p.pos && v(x) > v(p)).length }; };
export function CollegeSheet({ b }: { b: Bio }) {
  const g = useGame(), c = useCollege([b]), log = c.of(b.id), gs = log?.games ?? [], p = prospect(b.id), next = c.game(b.teamId), now = c.live(b.id, b.teamId), [items, setItems] = useState<News[]>([]);
  useEffect(() => { let on = true; if (!__ARTIFACT__) readNews(b.id).then(n => on && setItems(n), () => { /* no news is fine */ }); return () => { on = false; }; }, [b.id]);
  const rank = p && place(p, g.superflex), cols = LOG[b.pos] ?? LOG.WR, avg = perGame(log), known = ['QB', 'RB', 'WR', 'TE'].includes(b.pos);
  return <div className="ps">
    <header style={{ background: schoolColor(b.color) }}><div><small>{[b.pos, b.num && `#${b.num}`, b.school].filter(Boolean).join(' · ')}</small><h2>{b.name}</h2><small>{[b.size, b.year].filter(Boolean).join(' · ')}</small></div><Mug src={collegePhoto(b.id, 420)} name={b.name} color="" cut size={138} /></header>
    <div className="verdict"><div><b>{p && rank ? `Number ${rank.all} in the 2027 class, ${b.pos}${rank.pos}` : 'No NFL projection yet'}</b><span>{p ? p.declared ? 'Has entered the 2027 draft.' : 'Has not announced for the 2027 draft.' : 'Only the top 2027 prospects have one. Live stats are below.'}</span></div><Star id={collegeKey(b.id)} name={b.name} bio={b} label /></div>
    <div className="figs"><div><b>{gs.length ? n1(avg) : '–'}</b><span>PPR a game</span></div><div><b>{gs.length ? n1(mean(gs.slice(-3).map(x => x.pts))) : '–'}</b><span>last three</span></div><div><b>{gs.length || '–'}</b><span>games</span></div></div>
    <section><h3>{log ? `${log.season} season` : 'This season'}</h3>{next && next.state !== 'post' && <p className="next-game">{next.state === 'in' ? 'Team is playing now: ' : 'Team’s next game: '}{gameText(next)}</p>}{now && <p className="next-game"><b>{n1(now.pts)} points</b> {next?.state === 'in' ? 'so far' : 'in the game just finished'}{known ? `: ${line(b.pos, [now])}` : ''}</p>}
      {gs.length ? <><p>{known ? line(b.pos, gs) : ''}</p><Columns name="PPR points by week" hint="By week. Point at a game for detail" items={gs.map(x => ({ label: x.wk === 'Bowl' ? 'B' : x.wk, v: x.pts, tip: `${n1(x.pts)} points ${x.home ? 'vs' : 'at'} ${x.opp}: ${line(b.pos, [x])}` }))} dash={avg} dashLabel="Average" /></> : <p className="hint">{c.busy ? 'Loading stats' : 'No games this season on ESPN.'}</p>}<Synced c={c} />
      <button className="askbar" onClick={() => g.ask(p ? `How should I value ${b.name} for a dynasty or keeper league, and what could go wrong?` : `What should I know about ${b.name} as a future fantasy player?`)}><Icon n="ask" size={20} />Ask {g.ai} about {b.name.split(' ').slice(1).join(' ') || b.name}<Icon n="right" size={18} /></button></section>
    {p && <><section><h3>First five NFL seasons</h3><Columns name="Projected PPR points by season" hint="Average projection, with a poor-to-good range" items={p.mean.map((v, i) => ({ label: String(2027 + i), v, lo: p.lo[i], hi: p.hi[i], tip: `${2027 + i}: about ${v} points, from ${p.lo[i]} to ${p.hi[i]}` }))} />
      <table className="odds5"><caption>Chance of a starter season</caption><thead><tr>{p.odds.map((_, i) => <th key={i}>{2027 + i}</th>)}</tr></thead><tbody><tr>{p.odds.map((o, i) => <td key={i}>{o}%</td>)}</tr></tbody></table>
      {p.note && <p className="hint">{p.note}</p>}<p className="hint">{p.bust}% chance of a bust, with no season worth even half a free pickup. Early numbers: in past classes this ranking only tied ESPN’s board.{p.rank == null ? ' This player is outside ESPN’s top 100, so their draft spot is a guess.' : ''}</p></section>
      {!!p.like.length && <section><h3>Similar past prospects</h3><div className="scroll sim"><table><thead><tr><th>Player</th><th>Class</th>{[1, 2, 3, 4, 5].map(i => <th key={i}>Yr {i}</th>)}</tr></thead><tbody>{p.like.map(([n, y, pts]) => <tr key={n}><td>{n}</td><td>{y}</td>{pts.map((x, i) => <td key={i}>{x == null ? '–' : Math.round(x)}</td>)}</tr>)}</tbody></table></div></section>}</>}
    {!!gs.length && <section><h3>Game log</h3><div className="scroll"><table><thead><tr><th>Wk</th><th>Opp</th><th>Pts</th>{cols.map(([k, l]) => <th key={k}>{l}</th>)}</tr></thead><tbody>{[...gs].reverse().map(x => <tr key={x.id}><td>{x.wk}</td><td>{x.home ? '' : '@'}{x.opp}</td><td><b>{n1(x.pts)}</b></td>{cols.map(([k]) => <td key={k}>{x.s[k] ?? 0}</td>)}</tr>)}</tbody></table></div></section>}
    {!!items.length && <section><h3>News</h3><ul className="news">{items.map((n, i) => <li key={i}>{n.url ? <a href={n.url} target="_blank" rel="noreferrer">{n.title}</a> : n.title}{n.when && <small>{new Date(n.when).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</small>}</li>)}</ul></section>}
  </div>;
}
