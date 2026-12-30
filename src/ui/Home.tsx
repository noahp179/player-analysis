import { SPORTS, slotName } from '../sports';
import { expected, locked, reasons, total, winProb, type Move } from '../engine';
import { teamColor } from '../teams';
import type { World } from '../types';
import { useGame } from './game';
import { Face, Icon, Tag, day, full, last, n1, pct, plus, short } from './bits';

/** Win chance as a ball on a field: you are driving left to right. The outline is where the best lineup would put it. */
function WinField({ now, best, football }: { now: number; best: number; football: boolean }) {
  const at = (v: number) => `${8 + 84 * Math.min(.99, Math.max(.01, v))}%`, gap = best - now > .03;
  return <div className="win">
    <div className="winfield" role="img" aria-label={`${pct(now)} chance to win${gap ? `, ${pct(best)} with your best lineup` : ''}`}>
      <i className="gain" style={{ left: at(now), right: `calc(100% - ${at(gap ? best : now)})` }} />
      {gap && <span className={`ball ghost ${football ? 'foot' : ''}`} style={{ left: at(best) }}><b>{pct(best)}</b></span>}
      <span className={`ball ${football ? 'foot' : ''}`} style={{ left: at(now) }}>{best - now > .1 || !gap ? <b>{pct(now)}</b> : null}</span>
    </div>
    <p>{gap ? <><b>{pct(now)}</b> to win now, <b>{pct(best)}</b> with your best lineup</> : <><b>{pct(now)}</b> chance to win</>}</p>
  </div>;
}

export function SwapCard({ w, m }: { w: World; m: Move }) {
  const g = useGame(), list = reasons(w, m.in, m.out), why = m.gain < 0 ? undefined : list.find(r => r.for);
  return <article className="swapcard">
    <div className="versus">
      {m.out ? <button className="sit" onClick={() => g.player(m.out)}><span className="lbl">Sit</span><Face p={m.out} w={w} cut size={100} /><b>{last(m.out)}</b><small>{expected(m.out) > 0 ? `${n1(expected(m.out))} pts` : <Tag p={m.out} />}</small></button>
        : <div className="sit empty"><span className="lbl">Empty spot</span><b>{slotName(SPORTS[w.sport], m.slot)}</b><small>0.0 pts</small></div>}
      <button className="start" style={{ background: teamColor(w, m.in) }} onClick={() => g.player(m.in, m.out)}><span className="lbl">Start</span><Face p={m.in} w={w} cut size={122} /><b>{last(m.in)}</b><small>{n1(expected(m.in))} pts</small></button>
      <span className="arrow"><Icon n="into" size={18} /></span>
    </div>
    <p>{why?.text ?? `${m.in.name} fits the strategy you picked better.`}{m.odds != null && m.odds < .56 && ' This one is close to a coin flip.'}</p>
    <div className="acts"><button className="main" onClick={() => g.apply(m)}>Swap <b>{plus(m.gain)}</b></button><button onClick={() => g.player(m.in, m.out)}>Why?</button></div>
  </article>;
}

export function Home() {
  const g = useGame(), { w, me, opp, plan, theirs, best, mv, todo, ups, sport } = g;
  const now = total(w, plan), them = total(w, theirs), top = total(w, best.ids);
  const wp = opp ? winProb(w, plan, theirs) : 0, bp = opp ? winProb(w, best.ids, theirs) : 0;
  const next = best.ids.map(id => id ? w.players[id] : undefined).filter(p => !!p && !locked(p) && !!p.date).sort((x, y) => x!.date!.localeCompare(y!.date!));
  const firsts = next.filter(p => p!.date === next[0]!.date), up = ups[0];
  const ideas = ['Brief me on this week', opp && 'How do I win this matchup?', up && `Should I add ${full(up.player)}?`].filter((x): x is string => !!x);
  return <>
    <section className="hero tall">
      <Art sport={sport.key} />
      <div className="board">
        <div className={now >= them || !opp ? 'ahead' : ''}><span>{me.name}</span><strong>{n1(now)}</strong></div>
        {opp && <><i>vs</i><div className={them > now ? 'ahead' : ''}><span>{opp.name}</span><strong>{n1(them)}</strong></div></>}
      </div>
      {opp ? <WinField now={wp} best={bp} football={sport.key === 'nfl'} /> : <p className="nogame">No opponent this week</p>}
    </section>
    <div className="cols">
      <section>
        {mv.length > 0 ? <>
          <div className="head"><h2>{mv.length === 1 ? 'One swap to make' : `${mv.length} swaps to make`}</h2>{mv.length > 1 && <button className="main small" onClick={g.applyAll}>Make all <b>{plus(top - now)}</b></button>}</div>
          <div className="swaps">{mv.map(m => <SwapCard key={m.in.id} w={w} m={m} />)}</div>
        </> : <div className="done"><span><Icon n="check" size={26} /></span><div><h2>Your best lineup is set</h2><p>{n1(top)} projected points. Any more has to come from a pickup.</p></div></div>}
        {todo.length > 0 && <Todo />}
        {firsts.length > 0 && <p className="hint">First lock is {day(next[0]!.date, true)}: {firsts.slice(0, 3).map(p => short(p!)).join(', ')}.</p>}
      </section>
      <section>
        {up && <><div className="head"><h2>Best pickup</h2><button className="more" onClick={() => g.go('pickups')}>See all</button></div>
          <button className="feature" style={{ background: teamColor(w, up.player) }} onClick={() => g.player(up.player, up.startsFor)}>
            <span><small>{up.player.pos} · {up.player.team}</small><b>{up.player.name}</b><em>{up.now > .05 ? `${plus(up.now)} pts this week` : 'Adds depth'}</em><small>{up.drop ? `Drop ${up.drop.name}` : ''}</small></span>
            <Face p={up.player} w={w} cut size={118} /></button></>}
        <div className="head"><h2>Ask Claude</h2></div>
        <div className="ideas">{ideas.map(i => <button key={i} onClick={() => g.ask(i)}>{i}<Icon n="right" size={18} /></button>)}</div>
      </section>
    </div>
  </>;
}

/** What is left to do in Sleeper, which does not let other apps set lineups. */
export function Todo() {
  const { todo, w, reset } = useGame();
  return <section className="todo"><h2>Now do {todo.length === 1 ? 'it' : 'these'} in Sleeper</h2>
    <ol>{todo.map(m => <li key={m.in.id}><Face p={m.in} w={w} size={36} /><span>Start <b>{m.in.name}</b>{m.out && <> for {m.out.name}</>}</span></li>)}</ol>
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
