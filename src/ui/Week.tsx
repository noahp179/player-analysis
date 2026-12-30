import { useState } from 'react';
import type { Player, World } from '../types';
import { SPORTS, eligible, slotName } from '../sports';
import { expected, locked, range, reasons, scout, total, winProb, type Move, type Risk } from '../engine';
import { teamColor } from '../teams';
import { PickBox } from './Compare';
import { useGame } from './game';
import { Face, Icon, Meta, Pills, Tag, day, last, n1, pct, plus, short } from './bits';

/** Win chance as a ball on a field: you are driving left to right. The outline is where the best lineup would put it. */
function WinField({ now, best, football, stage }: { now: number; best: number; football: boolean; stage?: string }) {
  const at = (v: number) => `${8 + 84 * Math.min(.99, Math.max(.01, v))}%`, gap = best - now > .03;
  return <div className="win">
    <div className="winfield" role="img" aria-label={`${pct(now)} chance to win${gap ? `, ${pct(best)} with your best lineup` : ''}`}>
      <i className="gain" style={{ left: at(now), right: `calc(100% - ${at(gap ? best : now)})` }} />
      {gap && <span className={`ball ghost ${football ? 'foot' : ''}`} style={{ left: at(best) }}><b>{pct(best)}</b></span>}
      <span className={`ball ${football ? 'foot' : ''}`} style={{ left: at(now) }}>{best - now > .1 || !gap ? <b>{pct(now)}</b> : null}</span>
    </div>
    <p>{stage && <b>{stage}. </b>}{gap ? 'Chance to win now, and with your best lineup' : 'Chance to win'}</p>
  </div>;
}


function SwapCard({ w, m }: { w: World; m: Move }) {
  const g = useGame(), why = m.gain < 0 ? undefined : reasons(w, m.in, m.out).find(r => r.for);
  return <article className={`swapcard ${g.sel.id === m.in.id ? 'on' : ''}`}>
    <button className="versus" onClick={() => g.player(m.in, m.out)} aria-label={`Start ${m.in.name}${m.out ? `, sit ${m.out.name}` : ''}. Show why`}>
      <span className="sit">{m.out ? <><Face p={m.out} w={w} cut size={78} /><b>{last(m.out)}</b><small>Sit {expected(m.out) > 0 ? `· ${n1(expected(m.out))}` : <Tag p={m.out} />}</small></> : <><b>Empty</b><small>{slotName(SPORTS[w.sport], m.slot)}</small></>}</span>
      <span className="start" style={{ background: teamColor(w, m.in) }}><Face p={m.in} w={w} cut size={98} /><b>{last(m.in)}</b><small>Start · {n1(expected(m.in))}</small></span>
      <span className="arrow"><Icon n="into" size={16} /></span>
    </button>
    <div><p>{why?.text ?? `${m.in.name} fits the strategy you picked better.`}</p>
    <button className="main small" onClick={() => g.apply(m)}>Swap <b>{plus(m.gain)}</b></button></div>
  </article>;
}

const HOW: Record<Risk, string> = { safe: 'Leans to steady scorers. Best when you are the favorite.', balanced: 'The highest projected total.', upside: 'Leans to boom-or-bust scorers. Best when you are the underdog.' };

export function Week() {
  const g = useGame(), { w, me, opp, plan, theirs, best, mv, todo, sport, sel } = g, [drag, setDrag] = useState(''), [show, setShowRaw] = useState<'why' | 'foe'>(() => { try { return localStorage.getItem('fm.show') === 'foe' ? 'foe' : 'why'; } catch { return 'why'; } });
  const setShow = (v: 'why' | 'foe') => { setShowRaw(v); try { localStorage.setItem('fm.show', v); } catch { /* not remembered */ } }, why = show === 'why' || !opp;
  const now = total(w, plan), them = total(w, theirs), top = total(w, best.ids), wp = opp ? winProb(w, plan, theirs) : 0, bp = opp ? winProb(w, best.ids, theirs) : 0;
  const bench = me.players.filter(id => !plan.includes(id) && w.players[id]).sort((a, b) => +me.reserve.includes(a) - +me.reserve.includes(b) || expected(w.players[b]) - expected(w.players[a]));
  const next = best.ids.map(id => id ? w.players[id] : undefined).filter((p): p is Player => !!p && !locked(p) && !!p.date).sort((x, y) => x.date!.localeCompare(y.date!)), firsts = next.filter(p => p.date === next[0].date);
  const span = Math.max(1, ...me.players.map(id => w.players[id]).filter(Boolean).map(p => range(sport, p).ceil)) * 1.04, held = drag ? w.players[drag] : undefined;
  const Range = ({ p }: { p: Player }) => { const r = range(sport, p); return <span className="mini" title={`Bad week ${n1(r.floor)}, good week ${n1(r.ceil)}`}>{expected(p) > 0 && <><i style={{ left: `${100 * r.floor / span}%`, right: `${100 - 100 * r.ceil / span}%` }} /><u style={{ left: `${100 * r.mid / span}%` }} /></>}</span>; };
  const cell = (p: Player, i?: number) => <button className="cell" data-pid={p.id} onClick={() => g.player(p, i == null ? mv.find(m => m.in.id === p.id)?.out : undefined)}><Face p={p} w={w} size={40} /><span className="who"><b>{p.name}</b><Meta p={p} lean /></span></button>;
  /** The two strongest points each way. The side panel and the comparison have all of them. */
  const Why = ({ p }: { p: Player }) => { const s = scout(w, p), side = (l: typeof s.pros, k: string, none: string) => <ul className={`why ${k}`}>{l.slice(0, 2).map((r, i) => <li key={i} title={r.text}>{r.brief ?? r.text}</li>)}{!l.length && <li className="none">{none}</li>}</ul>; return <>{side(s.pros, 'pro', 'Nothing stands out')}{side(s.cons, 'con', 'No red flags')}</>; };
  const heads = <div className="line heads" aria-hidden><span /><span>Player</span><span>Proj.</span><span>Pros</span><span>Cons</span><span /></div>;
  return <>
    <section className="hero"><Art sport={sport.key} />
      <div className={`side ${now >= them || !opp ? 'ahead' : ''}`}><span>{me.name}</span><strong>{n1(now)}</strong></div>
      {opp ? <><WinField now={wp} best={bp} football={sport.key === 'nfl'} stage={w.league.stage} /><div className={`side right ${them > now ? 'ahead' : ''}`}><span>{opp.name}</span><strong>{n1(them)}</strong></div></> : <p>{w.league.finished ? `Your season is over. You finished ${w.league.finished}.` : 'No opponent this week'}</p>}
    </section>
    <div className="pane">
      <section>{w.league.finished ? <div className="done"><span><Icon n="check" size={24} /></span><div><h2>Nothing left to set</h2><p>You finished {w.league.finished} in {w.league.name}. Your team is still here to look over.</p></div></div> : mv.length > 0 ? <>
        <div className="head"><h2>{mv.length === 1 ? 'One swap to make' : `${mv.length} swaps to make`}</h2>{firsts.length > 0 && <span className="hint">First lock {day(next[0].date, true)}: {firsts.slice(0, 2).map(short).join(', ')}</span>}{mv.length > 1 && <button className="main small" onClick={g.applyAll}>Make all <b>{plus(top - now)}</b></button>}</div>
        <div className="swaps">{mv.map(m => <SwapCard key={m.in.id} w={w} m={m} />)}</div></>
        : <div className="done"><span><Icon n="check" size={24} /></span><div><h2>Your best lineup is set</h2><p>{n1(top)} projected points. Any more has to come from a pickup.</p></div>{!todo.length && <button className="small" onClick={() => g.go('pickups')}>See pickups</button>}</div>}
        {todo.length > 0 && <Todo />}
      </section>
      <section>
        <div className="head"><h2>Lineup</h2>{opp && <Pills label="Show" value={show} onChange={setShow} options={[['why', 'Pros and cons'], ['foe', 'Matchup']]} />}<Pills label="Strategy" value={g.risk} onChange={g.setRisk} options={[['safe', 'Play it safe', HOW.safe], ['balanced', 'Most points', HOW.balanced], ['upside', 'Swing big', HOW.upside]]} /></div>
        <div className={`grid-table ${why ? 'reasoned' : ''}`}>{why && heads}{plan.map((id, i) => {
          const slot = w.league.slots[i], p = id ? w.players[id] : undefined, o = theirs[i] ? w.players[theirs[i]!] : undefined, m = mv.find(x => x.out && x.out.id === id) ?? (!p ? mv.find(x => !x.out && x.slot === slot) : undefined);
          const can = !!held && !(p && locked(p)) && eligible(sport, slot, held.elig), x = expected(p), y = expected(o);
          return <div key={i} className={`line ${p && sel.id === p.id ? 'on' : ''} ${held ? can ? 'can' : 'cannot' : ''}`} onDragOver={e => { if (can) e.preventDefault(); }} onDrop={e => { e.preventDefault(); if (can) g.seat(i, held!); setDrag(''); }}>
            {why && !(p && locked(p)) ? <button className="slot" onClick={() => g.open({ kind: 'slot', i })} title={`Change who starts at ${slotName(sport, slot)}`}>{slotName(sport, slot)}<Icon n="swap" size={13} /></button> : <span className="slot">{slotName(sport, slot)}</span>}
            {p ? cell(p, i) : <button className="cell" onClick={() => g.open({ kind: 'slot', i })}><span className="who"><b>Empty</b><span className="meta">Nobody is starting here</span></span></button>}
            {!why && (p ? <Range p={p} /> : <span />)}
            <span className={`num ${x <= 0 ? 'zero' : ''}`}>{n1(x)}</span>
            {why ? <>{p ? <Why p={p} /> : <><span /><span /></>}{p ? <PickBox p={p} /> : <span />}</> : <>{m ? <button className="main small" onClick={() => g.apply(m)} title={`Start ${m.in.name}`}>{last(m.in)} <b>{plus(m.gain)}</b></button> : p && locked(p) ? <span /> : <button className="change" onClick={() => g.open({ kind: 'slot', i })}><Icon n="swap" size={17} />Change</button>}
            {opp && <><span className={`num foe ${y > x ? 'wins' : ''}`}>{n1(y)}</span>{o ? <button className="cell foe" data-pid={o.id} onClick={() => g.player(o)}><span className="who"><b>{short(o)}</b><Meta p={o} lean tight /></span><Face p={o} w={w} size={40} /></button> : <span className="cell foe">Empty</span>}</>}</>}
          </div>; })}</div>
      </section>
      <section><div className="head"><h2>Bench</h2><span className="hint">Drag a player onto a lineup spot to start them</span></div>
        <div className={`grid-table bench ${why ? 'reasoned' : ''}`}>{bench.map(id => { const p = w.players[id], m = mv.find(x => x.in.id === id), off = me.reserve.includes(id) || locked(p); return <div key={id} className={`line ${sel.id === id ? 'on' : ''} ${off ? '' : 'grab'}`} draggable={!off} onDragStart={e => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', p.name); setDrag(id); }} onDragEnd={() => setDrag('')}>
          <span className="slot">{me.reserve.includes(id) ? 'IR' : 'BN'}</span>{cell(p)}{!why && <Range p={p} />}<span className={`num ${expected(p) <= 0 ? 'zero' : ''}`}>{n1(expected(p))}</span>{why ? <><Why p={p} /><PickBox p={p} /></> : m ? <button className="main small" onClick={() => g.apply(m)}>Start</button> : <span />}</div>; })}</div>
      </section>
      <p className="hint">Projections are Sleeper’s, rescored for your league. Bars run from a bad week to a good week.{w.sport === 'nfl' ? ' Tested over two seasons, adding recent form or matchups made projections less accurate, so those are shown as context only.' : ''}</p>
    </div>
  </>;
}

/** What is left to do in Sleeper, which does not let other apps set lineups. */
export function Todo() {
  const { todo, w, reset } = useGame();
  return <section className="todo"><h2>Now do {todo.length === 1 ? 'it' : 'these'} in Sleeper</h2>
    <ol>{todo.map(m => <li key={m.in.id}><Face p={m.in} w={w} size={32} /><span>Start <b>{m.in.name}</b>{m.out && <> for {m.out.name}</>}</span></li>)}</ol>
    <p>{w.source === 'live' ? 'Sleeper only lets you set your lineup in its own app.' : 'In your own league, this is the list you take to Sleeper.'}</p>
    <div className="acts">{w.source === 'live' && <a className="main" href={`https://sleeper.com/leagues/${w.league.id}/team`} target="_blank" rel="noreferrer">Open Sleeper</a>}<button onClick={reset}>Undo all swaps</button></div>
  </section>;
}

/** Faint markings of the sport's own playing surface. */
export function Art({ sport }: { sport: string }) {
  const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 2 };
  return <svg className="art" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden><g {...line}>
    {sport === 'nfl' ? <>{[0, 1, 2, 3, 4, 5, 6].map(i => <path key={i} d={`M${20 + i * 60} 0V300`} />)}{Array.from({ length: 34 }, (_, i) => <path key={'h' + i} d={`M${8 + i * 12} 100v9M${8 + i * 12} 200v9`} />)}</>
      : sport === 'nba' ? <><path d="M130 0V130H270V0M160 130a40 40 0 0 0 80 0M160 130a40 40 0 0 1 80 0M30 0V60C40 260 360 260 370 60V0" /><circle cx="200" cy="34" r="14" /></>
      : sport === 'nhl' ? <><path d="M0 40H400M0 260H400M0 150H400" /><circle cx="200" cy="150" r="56" /><circle cx="70" cy="90" r="34" /><circle cx="330" cy="90" r="34" /></>
      : sport === 'mlb' ? <><path d="M200 290 60 150 200 10 340 150ZM200 290-60 30M200 290 460 30" /><circle cx="200" cy="155" r="20" /></>
      : <><path d="M0 150H400M110 0V62H290V0M160 0V26H240V0M165 62a42 42 0 0 0 70 0" /><circle cx="200" cy="150" r="58" /></>}
  </g></svg>;
}
