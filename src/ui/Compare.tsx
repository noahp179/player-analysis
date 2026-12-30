import { expected, matchup, ord, range, scout, topChances } from '../engine';
import type { Player } from '../types';
import { posName, slotName } from '../sports';
import { teamColor } from '../teams';
import { MAX_PICKS, useGame } from './game';
import { Face, Icon, Reasons, Tag, day, form, game, last, n1, pct, pts, seasonAvg, short } from './bits';

/** Puts a player in or out of the comparison. */
export function PickBox({ p, label }: { p: Player; label?: boolean }) {
  const { picks, toggle } = useGame(), on = picks.includes(p.id), full = !on && picks.length >= MAX_PICKS;
  return <button className={`pick ${label ? 'named' : ''}`} aria-pressed={on} disabled={full} aria-label={`Compare ${p.name}`} title={full ? `You can compare ${MAX_PICKS} at a time` : on ? 'Remove from comparison' : 'Add to comparison'} onClick={() => toggle(p.id)}><i><Icon n={on ? 'check' : 'plus'} size={15} /></i>{label && (on ? 'Comparing' : 'Compare')}</button>;
}

/** Who is picked so far, always in reach at the bottom of the work area. */
export function Tray() {
  const { w, picks, toggle, clearPicks, open } = useGame();
  return <div className="tray" role="region" aria-label="Players to compare"><div>{picks.map(id => w.players[id]).map(p => <button key={p.id} onClick={() => toggle(p.id)} title={`Remove ${p.name}`}><Face p={p} w={w} size={30} /><span>{last(p)}</span><Icon n="x" size={13} /></button>)}</div>
    <button className="more" onClick={clearPicks}>Clear</button>
    <button className="main" disabled={picks.length < 2} onClick={() => open({ kind: 'compare' })}>{picks.length < 2 ? 'Pick one more' : `Compare ${picks.length}`}</button></div>;
}

export function Compare() {
  const g = useGame(), { w, me, plan, picks, sport } = g, ps = picks.map(id => w.players[id]);
  const odds = topChances(w, ps), order = [...ps].sort((a, b) => expected(b) - expected(a)), [a, b] = order;
  const rs = ps.map(p => range(sport, p)), scale = Math.max(1, ...rs.map(r => r.ceil)) * 1.04, at = (v: number) => `${100 * v / scale}%`;
  const add = me.players.filter(id => !picks.includes(id) && w.players[id]).map(id => w.players[id]).sort((x, y) => expected(y) - expected(x));
  const top = (f: (p: Player) => number) => { const v = ps.map(f), hi = Math.max(...v); return (p: Player) => ps.length > 1 && f(p) === hi && v.filter(x => x === hi).length === 1 ? 'best' : ''; };
  const bestProj = top(expected), bestAvg = top(seasonAvg), bestForm = top(form), bestOdds = Math.max(...odds);
  const where = (p: Player) => { const i = plan.indexOf(p.id); if (i >= 0) return `Starting at ${slotName(sport, w.league.slots[i])}`; if (me.players.includes(p.id)) return me.reserve.includes(p.id) ? 'On injured reserve' : 'On your bench'; return w.teams.find(t => t.players.includes(p.id))?.name ?? 'Available'; };
  const row = (label: string, cell: (p: Player, i: number) => React.ReactNode) => <tr><th scope="row">{label}</th>{ps.map((p, i) => <td key={p.id}>{cell(p, i)}</td>)}</tr>;
  return <div className="compare"><h2>{ps.length > 1 ? `${ps.length} players side by side` : 'Compare players'}</h2>
    {b && <p className="call">{expected(a) - expected(b) < 1 ? <><b>{last(a)} and {last(b)} are close.</b> Only {n1(expected(a) - expected(b))} points separate them.</> : <><b>{a.name} projects highest</b>, {n1(expected(a) - expected(b))} points ahead of {short(b)}.</>}</p>}
    <div className="cmpbox"><table style={{ minWidth: 118 + ps.length * 186 }}><thead><tr><td />{ps.map(p => <th key={p.id} scope="col"><div className="cmphead" style={{ background: teamColor(w, p) }}><Face p={p} w={w} cut size={84} /><button onClick={() => g.toggle(p.id)} aria-label={`Remove ${p.name}`}><Icon n="x" size={14} /></button><button className="name" onClick={() => g.player(p)}>{p.name}</button><small>{[p.pos, p.team, game(p) && `${game(p)}${p.date ? ` ${day(p.date)}` : ''}`].filter(Boolean).join(' · ')}</small></div></th>)}</tr></thead><tbody>
      {row('Projected', p => <b className={`big ${bestProj(p)}`}>{pts(p)}</b>)}
      {ps.length > 1 && row('Scores the most', (_, i) => <b className={odds[i] === bestOdds ? 'best' : ''}>{pct(odds[i])}</b>)}
      {row('Pros', p => { const l = scout(w, p).pros; return l.length ? <Reasons list={l} /> : <span className="dim">Nothing stands out</span>; })}
      {row('Cons', p => { const l = scout(w, p).cons; return l.length ? <Reasons list={l} /> : <span className="dim">No red flags</span>; })}
      {row('Bad to good week', (p, i) => expected(p) > 0 ? <><span className="mini"><i style={{ left: at(rs[i].floor), right: `calc(100% - ${at(rs[i].ceil)})` }} /><u style={{ left: at(rs[i].mid) }} /></span>{n1(rs[i].floor)} to {n1(rs[i].ceil)}</> : <span className="dim">–</span>)}
      {row('Average', p => <span className={bestAvg(p)}>{n1(seasonAvg(p))}</span>)}
      {row('Last three', p => <span className={bestForm(p)}>{n1(form(p))}</span>)}
      {row('Matchup', p => { const m = matchup(w, p); return m ? `${p.opp} allow the ${m.rank === 1 ? '' : ord(m.rank) + ' '}most to ${posName(sport, p.pos)}` : <span className="dim">–</span>; })}
      {row('Now', p => <>{where(p)} {p.injury && <Tag p={p} />}</>)}
    </tbody></table></div>
    <div className="cmpfoot">{picks.length < MAX_PICKS && add.length > 0 && <select value="" aria-label="Add a player from your team" onChange={e => g.toggle(e.target.value)}><option value="">Add a player…</option>{add.map(p => <option key={p.id} value={p.id}>{p.name}, {p.pos}</option>)}</select>}
      {ps.length > 1 && <button className="small main" onClick={() => { g.close(); g.ask(`Compare ${ps.map(p => p.name).join(', ')} for this week. Give the pros and cons of each, then rank them in the order I should start them.`); }}><Icon n="ask" size={18} />Ask Claude to rank them</button>}</div>
  </div>;
}
