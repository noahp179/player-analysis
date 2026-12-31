import { useEffect, useMemo, useState } from 'react';
import { ord } from '../engine';
import { FADE, keepers, type Cost, type Keeper } from '../keepers';
import { worthOf } from '../market';
import { useMarket } from './useMarket';
import { loadDraft, type LeagueDraft } from '../sleeper';
import { useDrafts } from './Draft';
import { useGame } from './game';
import { Face, Pills } from './bits';
import { Table, type Col } from './Table';

const store = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
export function Keepers() {
  const g = useGame(), { w } = g, R = w.league.rules, rounds = w.league.slots.length + R.bench, { m, err } = useMarket(w), { file, err: bad } = useDrafts(), [last, setLast] = useState<LeagueDraft | null>();
  const key = `fm.keep.${w.league.id}`, was = useMemo(() => { try { return JSON.parse(store(key) ?? '{}') as { n?: number; rule?: Cost; un?: number }; } catch { return {}; } }, []);
  const [n, setN] = useState(was.n ?? Math.max(1, R.keepers)), [rule, setRule] = useState<Cost>(was.rule ?? 'same'), [un, setUn] = useState(was.un ?? rounds), [part, setPart] = useState<'keep' | 'future'>(R.type === 2 ? 'future' : 'keep');
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify({ n, rule, un })); } catch { /* fine */ } }, [n, rule, un]);
  useEffect(() => { if (w.source !== 'live') return setLast(null); let on = true; loadDraft(w).then(d => on && setLast(d), () => on && setLast(null)); return () => { on = false; }; }, [w.league.id]);
  const list = useMemo(() => m && file && last !== undefined ? keepers(w, m, file, last, rule, un, rounds) : undefined, [m, file, last, rule, un]);
  if (err || bad) return <div className="pane"><h1>Keepers</h1><p className="err">{err || bad}</p></div>;
  if (!m || !list) return <div className="pane"><h1>Keepers</h1><p className="hint">Loading player values</p></div>;
  const keep = list.filter(x => x.gain >= .5).slice(0, n), age = (id: string) => m.dyn[id]?.age;
  const cols: Col<Keeper>[] = [
    { key: 'gain', label: 'Gain', by: r => r.gain, tip: 'Points above a free pickup over two seasons, compared with the pick you give up', show: r => Math.abs(r.gain) < .5 ? <span className="dim">Even</span> : <b className={r.gain > 0 ? 'up' : 'down'}>{r.gain > 0 ? '+' : '−'}{Math.round(Math.abs(r.gain))}</b> },
    { key: 'cost', label: 'Costs you', by: r => r.cost ?? 99, show: r => r.cost ? `Round ${r.cost}` : 'Nothing' },
    { key: 'adp', label: 'Would go', by: r => -r.adp, tip: 'Where they are going in early drafts for next season', show: r => r.adp > 900 ? <span className="dim">Undrafted</span> : `Round ${Math.ceil(r.adp / w.teams.length)}` },
    { key: 'got', label: 'You got them', show: r => r.round ? `Round ${r.round}` : <span className="dim">Pickup</span> },
  ];
  const fut: Col<Keeper>[] = [
    { key: 'val', label: 'Dynasty value', by: r => worthOf(m, r.id, true), show: r => worthOf(m, r.id, true).toLocaleString() },
    { key: 'trend', label: '30 days', by: r => m.dyn[r.id]?.trend ?? 0, show: r => { const t = m.dyn[r.id]?.trend ?? 0; return t ? <span className={t > 0 ? 'up' : 'down'}>{t > 0 ? '+' : '−'}{Math.abs(t).toLocaleString()}</span> : <span className="dim">–</span>; } },
    { key: 'age', label: 'Age', by: r => -(age(r.id) ?? 99), show: r => { const a = age(r.id), f = FADE[w.players[r.id].pos]; return a ? <>{a.toFixed(1)}{f && a >= f - 1 && <> <span className="tag maybe" title={`Players at this position usually start to fade around ${f}`}>{a >= f ? 'Past peak' : 'Sell soon'}</span></>}</> : <span className="dim">–</span>; } },
  ];
  const teams = w.teams.map(t => { const v = t.players.map(id => worthOf(m, id, true)), sum = v.reduce((a, b) => a + b, 0), aged = t.players.filter(id => age(id) && worthOf(m, id, true)); return { t, sum, age: aged.reduce((a, id) => a + age(id)! * worthOf(m, id, true), 0) / Math.max(1, aged.reduce((a, id) => a + worthOf(m, id, true), 0)) }; }).sort((a, b) => b.sum - a.sum), at = teams.findIndex(x => x.t.rosterId === w.me), top = teams[0].sum || 1;
  const young = [...teams].sort((a, b) => a.age - b.age).findIndex(x => x.t.rosterId === w.me);
  const cell = (r: Keeper) => <><Face p={w.players[r.id]} w={w} size={38} /><span className="who"><b>{w.players[r.id].name}</b><span className="meta"><b>{w.players[r.id].pos}</b> {w.players[r.id].team}{part === 'keep' && keep.includes(r) && <> <span className="tag live">Keep</span></>}</span></span></>;
  return <div className="pane"><div className="head"><div><h1>{part === 'keep' ? 'Keepers' : 'Dynasty outlook'}</h1><p className="hint">{part === 'keep' ? 'Who is worth more next season than the pick they cost you.' : 'How young and valuable your roster is over the next few years.'}</p></div><Pills label="Show" value={part} onChange={setPart} options={[['keep', 'Keepers'], ['future', 'Dynasty outlook']]} /></div>
    {part === 'keep' ? <>
      <div className="keepers">{keep.length ? keep.map(r => { const p = w.players[r.id]; return <button key={r.id} className="keepcard" onClick={() => g.player(p)}><div className="shot" style={{ background: 'var(--field)' }}><Face p={p} w={w} cut size={96} /></div><div><small>Keep</small><b>{p.name}</b><p>{r.cost ? `Costs a round ${r.cost} pick and would go in round ${Math.ceil(r.adp / w.teams.length)}.` : `Would go in round ${Math.ceil(r.adp / w.teams.length)}.`}</p></div></button>; }) : <p className="hint">Nobody on your team is worth more than the pick they would cost. You would do better drafting fresh.</p>}</div>
      <div className="filters"><label className="cmp">Keep up to <select className="short" value={n} onChange={e => setN(+e.target.value)}>{Array.from({ length: Math.max(8, n) }, (_, i) => <option key={i}>{i + 1}</option>)}</select></label>
        <label className="cmp">A keeper costs <select className="long" value={rule} onChange={e => setRule(e.target.value as Cost)}><option value="same">The round you drafted them</option><option value="earlier">One round earlier</option><option value="free">Nothing</option></select></label>
        {rule !== 'free' && <label className="cmp">Pickups cost round <select className="short" value={un} onChange={e => setUn(+e.target.value)}>{Array.from({ length: rounds }, (_, i) => <option key={i}>{i + 1}</option>)}</select></label>}</div>
      <p className="hint">{R.type === 0 ? 'Sleeper lists yours as a one-season league, so this only matters if you agree to keep players. ' : ''}Sleeper does not share a league’s cost rule, so set it here.{last === null ? ' No draft was found for this league, so everyone counts as a pickup.' : ''}</p>
      <Table key="keep" rows={list} cols={cols} id={r => r.id} cell={cell} pick={r => g.player(w.players[r.id])} start="gain" /></> : <>
      <p className="lead">Your roster is <b>{ord(at + 1)}</b> of {teams.length} in dynasty value and the <b>{young === 0 ? 'youngest' : `${ord(young + 1)} youngest`}</b>, at {teams[at].age.toFixed(1)} on average, counting your best players most.</p>
      <ul className="bars-list card">{teams.map(x => <li key={x.t.rosterId} className={x.t.rosterId === w.me ? 'me' : ''}><b>{x.t.name}</b><span className="track"><i className="k1" style={{ width: `${100 * x.sum / top}%` }} /></span><em>{Math.round(x.sum / 1000)}k</em><small>age {x.age.toFixed(1)}</small></li>)}</ul>
      <Table key="future" rows={list} cols={fut} id={r => r.id} cell={cell} pick={r => g.player(w.players[r.id])} start="val" /></>}
    <p className="hint">Draft positions for next season are from Sleeper’s early drafts and will move. Dynasty values are from <a href="https://www.fantasycalc.com" target="_blank" rel="noreferrer">FantasyCalc</a>. The age flags are rules of thumb: running backs fade around 27, receivers 30, tight ends 31 and quarterbacks 36.</p>
  </div>;
}
