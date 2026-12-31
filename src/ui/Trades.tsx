import { useEffect, useMemo, useState } from 'react';

import { desk, ideas, judge, type Idea, type Side, type Verdict } from '../trade';
import { worthOf, level } from '../market';
import { useMarket } from './useMarket';
import { formNow, history, simulate, type History } from '../season';
import type { World } from '../types';
import { useGame } from './game';
import { Face, Icon, Pills, n1, plus } from './bits';

const k = (v: number) => v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(Math.round(v));
const EVEN = .05, SLIGHT = .15;
const call = (v: Verdict, name: string) => { const e = v.edge, a = Math.abs(e); return a < EVEN ? 'An even trade' : `${a < SLIGHT ? 'Leans to' : 'Clearly favors'} ${e > 0 ? 'you' : name}`; };

export function Trades() {
  const g = useGame(), { w, me, deal, setDeal, sport } = g, { m, err } = useMarket(w), [long, setLong] = useState(w.league.rules.type > 0 || !!w.offseason), [h, setH] = useState<History>();
  const football = w.sport === 'nfl', partner = w.teams.find(t => t.rosterId === deal.team && t !== me), d = useMemo(() => m && desk(w, m, long), [m, long, w.players]);
  const list = useMemo(() => d ? ideas(w, d, partner?.rosterId) : [], [d, partner]);
  const over = !!w.offseason || (w.league.rules.deadline > 0 && w.league.rules.deadline < 90 && w.week > w.league.rules.deadline), late = w.week >= w.league.rules.start;
  useEffect(() => { if (over || late) return; let on = true; history(w).then(x => on && setH(x), () => { /* the odds line stays off */ }); return () => { on = false; }; }, [w.league.id]);
  const picksOn = football && w.league.rules.type === 2, side = (team: number, ids: string[], picks: string[]): Side => ({ team, ids, picks: (m?.picks ?? []).filter(p => picks.includes(p.id)) });
  const some = deal.give.length + deal.take.length + deal.givePicks.length + deal.takePicks.length > 0;
  const v = d && partner && some ? judge(d, me, partner, side(me.rosterId, deal.give, deal.givePicks), side(partner.rosterId, deal.take, deal.takePicks)) : undefined;
  const title = useMemo(() => { if (!h || !v || !partner || !deal.take.length || !deal.give.length) return; const to: World = { ...w, teams: w.teams.map(t => t === me || t.rosterId === me.rosterId ? { ...t, players: t.players.filter(x => !deal.give.includes(x)).concat(deal.take) } : t.rosterId === partner.rosterId ? { ...t, players: t.players.filter(x => !deal.take.includes(x)).concat(deal.give) } : t) }; const a = simulate(w, h, w.week, formNow(w, h)).get(w.me)!, b = simulate(to, h, w.week, formNow(to, h)).get(w.me)!; return [a, b]; }, [h, deal]);
  if (err) return <div className="pane"><h1>Trades</h1><p className="err">{err}</p></div>;
  if (!m || !d) return <div className="pane"><h1>Trades</h1><p className="hint">Loading player values</p></div>;
  const flip = (key: 'give' | 'take' | 'givePicks' | 'takePicks', id: string) => setDeal({ ...deal, [key]: deal[key].includes(id) ? deal[key].filter(x => x !== id) : [...deal[key], id] });
  const names = (ids: string[], picks: string[]) => [...ids.map(id => w.players[id]?.name ?? id), ...m.picks.filter(p => picks.includes(p.id)).map(p => p.name)].join(' and ');
  const column = (t: typeof me, mine: boolean) => { const key = mine ? 'give' as const : 'take' as const, pk = mine ? 'givePicks' as const : 'takePicks' as const;
    return <section className="card tradeside"><h2>{mine ? 'You send' : `${t.name} sends`}</h2><ul>{t.players.filter(id => w.players[id]).sort((a, b) => worthOf(m, b, long) - worthOf(m, a, long) || level(w.players[b]) - level(w.players[a])).map(id => { const p = w.players[id], on = deal[key].includes(id); return <li key={id} className={on ? 'on' : ''}><button className="tickrow" role="checkbox" aria-checked={on} onClick={() => flip(key, id)}><i>{on && <Icon n="check" size={14} />}</i><Face p={p} w={w} size={34} /><span className="who"><b>{p.name}</b><span className="meta"><b>{p.pos}</b> {p.team} · {n1(level(p))} a game</span></span><span className="val">{worthOf(m, id, long) ? k(worthOf(m, id, long)) : <span className="dim">0</span>}</span></button></li>; })}
      {picksOn && m.picks.slice(0, 12).map(p => { const on = deal[pk].includes(p.id); return <li key={p.id} className={on ? 'on' : ''}><button className="tickrow" role="checkbox" aria-checked={on} onClick={() => flip(pk, p.id)}><i>{on && <Icon n="check" size={14} />}</i><span className="who"><b>{p.name} round pick</b></span><span className="val">{k(p.v)}</span></button></li>; })}</ul></section>; };
  return <div className="pane"><div className="head"><div><h1>Trades</h1><p className="hint">{over ? w.offseason ? 'Values are for the season ahead.' : `Your league’s trade deadline was week ${w.league.rules.deadline}, so use this to plan for next season.` : 'Tick players on both sides to see who comes out ahead.'}</p></div>
    {football && <Pills label="Judge by" value={long ? 'l' : 's'} onChange={x => setLong(x === 'l')} options={[['s', 'One-season value'], ['l', 'Long-term value']]} />}</div>
    <section><div className="head"><h2>{partner ? `Fair trades with ${partner.name}` : 'Trades that help both teams'}</h2></div>
      {list.length ? <div className="ideas-grid">{list.map((i, n) => <IdeaCard key={n} i={i} w={w} on={() => setDeal({ team: i.team.rosterId, give: i.give, take: i.take, givePicks: [], takePicks: [] })} />)}</div> : <p className="hint">No even swap makes both lineups better{partner ? ' here. You can still build your own below' : ' right now'}.</p>}</section>
    <div className="filters"><label className="cmp">Trade with <select value={partner?.rosterId ?? ''} onChange={e => setDeal({ team: +e.target.value || undefined, give: deal.give, take: [], givePicks: deal.givePicks, takePicks: [] })}><option value="">Pick a team</option>{w.teams.filter(t => t.rosterId !== w.me).map(t => <option key={t.rosterId} value={t.rosterId}>{t.name}</option>)}</select></label>{some && <button className="more" onClick={() => setDeal({ team: deal.team, give: [], take: [], givePicks: [], takePicks: [] })}>Clear trade</button>}</div>
    {partner ? <><div className="scale" aria-live="polite">{v ? <><div><h2>{call(v, partner.name)}</h2><Bar v={v} /><p className="hint">You send {k(v.mine)}{v.spotTheirs > 0 && ` plus ${k(v.spotTheirs)} for the roster spot you take up`} and get {k(v.theirs)}{v.spotMine > 0 && ` plus ${k(v.spotMine)} for the open roster spot`}.</p></div>
      <dl><div><dt>Your lineup</dt><dd className={v.me >= 0 ? 'up' : 'down'}>{plus(v.me)}<small> points a week</small></dd></div><div><dt>Their lineup</dt><dd className={v.them >= 0 ? 'up' : 'down'}>{plus(v.them)}<small> points a week</small></dd></div>{title && <div><dt>Your title odds</dt><dd>{Math.round(100 * title[0].title)}%<small> to </small>{Math.round(100 * title[1].title)}%</dd></div>}</dl>
      <button className="askbar" onClick={() => g.ask(`Judge this trade for me. I send ${names(deal.give, deal.givePicks) || 'nothing'} to ${partner.name} and get ${names(deal.take, deal.takePicks) || 'nothing'}. Market value: I send ${Math.round(v.mine)}, I get ${Math.round(v.theirs)} (${long ? 'dynasty' : 'one-season'} values). My best lineup changes by ${plus(v.me)} points a week, theirs by ${plus(v.them)}. Should I offer it, and what would you counter with?`)}><Icon n="ask" size={18} />Ask {g.ai} about this trade<Icon n="right" size={16} /></button></> : <p className="hint">Tick at least one player on each side.</p>}</div>
      <div className="two">{column(me, true)}{column(partner, false)}</div></> : null}
    <p className="hint">{football ? <>Values come from <a href="https://www.fantasycalc.com" target="_blank" rel="noreferrer">FantasyCalc</a>, which reads them from real trades in other leagues. Adding up two smaller players can overrate them, so when a trade is close, the side getting the best player usually wins.</> : `There is no open market of real ${sport.label.toLowerCase()} trades to read, so values here come only from how much each player outscores the free agents.`}</p>
  </div>;
}
const Bar = ({ v }: { v: Verdict }) => { const at = 50 + Math.max(-46, Math.min(46, v.edge * 100)); return <div className="tilt" role="img" aria-label={`Value ${v.edge >= 0 ? 'favors you' : 'favors them'} by ${Math.round(Math.abs(v.edge) * 100)}%`}><span>Them</span><div><i /><u style={{ left: `${at}%` }} /></div><span>You</span></div>; };
function IdeaCard({ i, w, on }: { i: Idea; w: World; on: () => void }) {
  const row = (ids: string[], t: string) => <div><small>{t}</small>{ids.map(id => <span key={id} className="cell"><Face p={w.players[id]} w={w} size={32} /><b>{w.players[id].name}</b></span>)}</div>;
  return <button className="idea" onClick={on}>{row(i.give, 'You send')}<Icon n="swap" size={18} />{row(i.take, `${i.team.name} sends`)}<p>Lineups: you {plus(i.v.me)}, them {plus(i.v.them)} a week</p></button>;
}
