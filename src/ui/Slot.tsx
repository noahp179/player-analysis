import type { Player } from '../types';
import { eligible, slotName } from '../sports';
import { expected, locked, winProb } from '../engine';
import { useGame } from './game';
import { Face, Icon, Meta, plus, pts } from './bits';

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
