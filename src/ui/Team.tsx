import { useState } from 'react';
import type { Player } from '../types';
import { eligible, slotName } from '../sports';
import { expected, locked, total, winProb, type Risk } from '../engine';
import { useGame } from './game';
import { Todo } from './Home';
import { Face, Icon, Meta, Pills, n1, pct, plus, pts, short } from './bits';

const HOW: Record<Risk, string> = { safe: 'Leans to steady scorers. Best when you are the favorite.', balanced: 'The highest projected total.', upside: 'Leans to boom-or-bust scorers. Best when you are the underdog.' };

export function TeamView() {
  const g = useGame(), { w, plan, theirs, opp, best, mv, me, sport } = g, [tab, setTab] = useState<'lineup' | 'matchup'>('lineup');
  const bench = me.players.filter(id => !plan.includes(id) && w.players[id]).sort((a, b) => +me.reserve.includes(a) - +me.reserve.includes(b) || expected(w.players[b]) - expected(w.players[a]));
  const gain = total(w, best.ids) - total(w, plan);
  return <>
    <section className="hero"><div className="title"><div><h1>{n1(total(w, plan))}</h1><p>projected points{opp ? `, ${pct(winProb(w, plan, theirs))} to win` : ''}</p></div>
      {opp && <Pills label="View" value={tab} onChange={setTab} options={[['lineup', 'Lineup'], ['matchup', 'Matchup']]} />}</div></section>
    {tab === 'matchup' && opp ? <Matchup /> : <div className="cols even">
      <section>
        <div className="head"><h2>Starters</h2>{mv.length > 0 && <button className="main small" onClick={g.applyAll}>Fix lineup <b>{plus(gain)}</b></button>}</div>
        <ul className="rows">{plan.map((id, i) => { const p = id ? w.players[id] : undefined, m = mv.find(x => x.out?.id === id) ?? (!p ? mv.find(x => !x.out && x.slot === w.league.slots[i]) : undefined);
          return <li key={i} className="row">
            <button className="body" onClick={() => p ? g.player(p) : g.open({ kind: 'slot', i })}><span className="slot">{slotName(sport, w.league.slots[i])}</span>{p ? <><Face p={p} w={w} /><span className="who"><b>{p.name}</b><Meta p={p} lean /></span><span className={`num ${expected(p) <= 0 ? 'zero' : ''}`}>{n1(expected(p))}</span></> : <span className="who"><b>Empty</b><span className="meta">Nobody is starting here</span></span>}</button>
            {!(p && locked(p)) && <button className={`change ${m ? 'on' : ''}`} onClick={() => g.open({ kind: 'slot', i })} aria-label={`Change ${p?.name ?? 'empty spot'}${m ? `, better option available` : ''}`}><Icon n="swap" size={20} /></button>}
          </li>; })}</ul>
        <div className="mode"><Pills label="Strategy" value={g.risk} onChange={g.setRisk} options={[['safe', 'Play it safe'], ['balanced', 'Most points'], ['upside', 'Swing big']]} /><p>{HOW[g.risk]}</p></div>
      </section>
      <section>
        <div className="head"><h2>Bench</h2></div>
        <ul className="rows">{bench.map(id => { const p = w.players[id], m = mv.find(x => x.in.id === id); return <li key={id} className="row">
          <button className="body" onClick={() => g.player(p)}><span className="slot">{me.reserve.includes(id) ? 'IR' : 'BN'}</span><Face p={p} w={w} /><span className="who"><b>{p.name}</b><Meta p={p} lean /></span><span className={`num ${expected(p) <= 0 ? 'zero' : ''}`}>{n1(expected(p))}</span></button>
          {m ? <button className="main small" onClick={() => g.apply(m)}>Start</button> : mv.length > 0 && <span className="change wide-gap" />}</li>; })}</ul>
        {g.todo.length > 0 && <Todo />}
      </section>
    </div>}
    <p className="hint pad">Projections are Sleeper’s, rescored for your league.{w.sport === 'nfl' ? ' Tested over two seasons, adding recent form or matchups made them less accurate, so those are shown as context only.' : ''}</p>
  </>;
}

function Matchup() {
  const g = useGame(), { w, plan, theirs, me, opp, sport } = g;
  return <section className="matchup"><div className="mhead"><b>{me.name}</b><b>{opp!.name}</b></div>
    {plan.map((id, i) => { const a = id ? w.players[id] : undefined, b = theirs[i] ? w.players[theirs[i]!] : undefined, x = expected(a), y = expected(b), top = Math.max(x, y, 1);
      const side = (p: Player | undefined, v: number, wins: boolean) => <button disabled={!p} onClick={() => g.player(p)} className={wins ? 'wins' : ''}>{p ? <Face p={p} w={w} size={44} /> : <span className="face" style={{ width: 44, height: 44 }} />}<span className="who"><b>{p ? short(p) : 'Empty'}</b><i className="bar"><u style={{ width: `${100 * v / top}%` }} /></i></span><span className="num">{p ? pts(p) : '0.0'}</span></button>;
      return <div className="duel" key={i}>{side(a, x, x > y)}<span className="slot">{slotName(sport, w.league.slots[i])}</span>{side(b, y, y > x)}</div>; })}
  </section>;
}

/** Everyone who could play this spot, with what each would do to the week. */
export function SlotSheet({ i }: { i: number }) {
  const g = useGame(), { w, plan, theirs, opp, me, sport, ups } = g, slot = w.league.slots[i], cur = plan[i] ? w.players[plan[i]!] : undefined;
  const fits = (p: Player) => eligible(sport, slot, p.elig);
  const opts = me.players.map(id => w.players[id]).filter(p => p && !plan.includes(p.id) && !me.reserve.includes(p.id) && !locked(p) && fits(p)).sort((a, b) => expected(b) - expected(a));
  const wire = ups.find(u => fits(u.player) && expected(u.player) > Math.max(expected(cur), ...opts.map(expected)));
  const base = opp ? winProb(w, plan, theirs) : 0;
  return <div className="slotsheet"><h2>{cur ? <>Who should replace {cur.name}?</> : <>Fill your {slotName(sport, slot)} spot</>}</h2>
    <ul className="rows">
      {cur && <li className="row now"><button className="body" onClick={() => g.player(cur)}><Face p={cur} w={w} /><span className="who"><b>{cur.name}</b><Meta p={cur} /></span><span className="num">{pts(cur)}<small>starting</small></span></button></li>}
      {opts.map(p => { const next = [...plan]; next[i] = p.id; const d = expected(p) - expected(cur), dw = opp ? winProb(w, next, theirs) - base : 0; return <li className="row" key={p.id}>
        <button className="body" onClick={() => g.player(p, cur)}><Face p={p} w={w} /><span className="who"><b>{p.name}</b><Meta p={p} lean /></span><span className={`num ${d > 0 ? 'up' : 'down'}`}>{plus(d)}{opp && <small>{Math.abs(dw) < .005 ? 'same odds' : `${dw > 0 ? '+' : '−'}${Math.round(Math.abs(dw) * 100)}% to win`}</small>}</span></button>
        <button className={`small ${d > 0 ? 'main' : ''}`} onClick={() => g.seat(i, p)}>Start</button></li>; })}
    </ul>
    {!opts.length && <p className="hint">Nobody on your bench can play here.</p>}
    {wire && <><h3>Better on waivers</h3><ul className="rows"><li className="row"><button className="body" onClick={() => g.player(wire.player, cur)}><Face p={wire.player} w={w} /><span className="who"><b>{wire.player.name}</b><Meta p={wire.player} /></span><span className="num up">{plus(expected(wire.player) - expected(cur))}</span><Icon n="right" size={18} /></button></li></ul></>}
  </div>;
}
