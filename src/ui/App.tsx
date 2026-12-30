import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Player, SportKey, World } from '../types';
import { SPORTS, eligible, slotName } from '../sports';
import { expected, isOut, locked, matchup, mean, moves, optimize, ord, pickups, range, reasons, total, winProb, type Lineup, type Move, type Pickup, type Risk } from '../engine';
import { SYSTEM, accountBrain, context, keyBrain, readKey, saveKey, type Answer, type Brain, type Turn } from '../ai';
import { findLeagues, loadLeague, type RawLeague } from '../sleeper';
import { loadDemo } from '../demo';
import { Dossier } from './Dossier';
import { Face, Prose, Sources, Tag, day, n1, nth, pct, plus, short, where } from './bits';

type View = 'command' | 'lineup' | 'waivers' | 'players' | 'ask';
const VIEWS: [View, string][] = [['command', 'Overview'], ['lineup', 'Lineup'], ['waivers', 'Waivers'], ['players', 'Players'], ['ask', 'Ask Claude']];
const viewFromHash = (): View => VIEWS.find(([v]) => v === location.hash.slice(1))?.[0] ?? 'command';
const saved = (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } };
const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* fine without it */ } };
const SNAPS: SportKey[] = ['nfl', 'nba', 'clubsoccer:epl'];

export function App() {
  const [world, setWorld] = useState<World | null>(null), [step, setStep] = useState(''), [error, setError] = useState('');
  const [view, setView] = useState<View>(viewFromHash), [pick, setPick] = useState(''), [risk, setRisk] = useState<Risk>('balanced');
  const [brain, setBrain] = useState<Brain | null>(null), [settings, setSettings] = useState(false);
  const again = useRef<() => Promise<World>>(undefined);

  useEffect(() => { const f = () => setView(viewFromHash()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  useEffect(() => { accountBrain().then(b => setBrain(b ?? (readKey() && !__ARTIFACT__ ? keyBrain(readKey()) : null))); }, []);
  const run = useCallback(async (make: () => Promise<World>) => {
    again.current = make; setError(''); setPick(''); setStep('Connecting to Sleeper');
    try { setWorld(await make()); } catch (e) { setError((e as Error).message || 'Something went wrong. Try again.'); }
    setStep('');
  }, []);
  const demo = useCallback((s: SportKey) => run(() => __ARTIFACT__
    ? fetch(`data/${s.replace(/\W/g, '-')}.json`).then(r => { if (!r.ok) throw new Error('This page’s saved data did not load. Reload to try again.'); return r.json() as Promise<World>; })
    : loadDemo(s, setStep)), [run]);
  useEffect(() => { if (__ARTIFACT__) void demo('nfl'); }, [demo]);

  if (step || !world) return <>
    {step ? <div className="boot"><div className="spin" /><p>{step}…</p></div>
      : __ARTIFACT__ ? <div className="boot"><p className="err">{error}</p></div>
      : <Setup error={error} onLeague={(s, l, u) => run(() => loadLeague(s, l, u, setStep))} onDemo={demo} />}</>;

  return <Main {...{ world, view, pick, setPick, risk, setRisk, brain, error }} needBrain={() => setSettings(true)}
    go={v => { location.hash = v; setView(v); scrollTo(0, 0); }} refresh={() => again.current && run(again.current)} leave={() => { setWorld(null); setError(''); }} onDemo={demo} openSettings={() => setSettings(true)}>
    {settings && <Settings brain={brain} onClose={() => setSettings(false)} onKey={(k, r) => { saveKey(k, r); setBrain(k ? keyBrain(k) : null); setSettings(false); }} />}
  </Main>;
}

function Setup({ error, onLeague, onDemo }: { error: string; onLeague: (s: SportKey, l: RawLeague, user: string) => void; onDemo: (s: SportKey) => void }) {
  const [sport, setSport] = useState<SportKey>('nfl'), [name, setName] = useState(saved('fm.user')), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const [found, setFound] = useState<{ user: { user_id: string; display_name: string }; leagues: RawLeague[] }>();
  async function find(e: React.FormEvent) {
    e.preventDefault(); if (!name.trim()) return;
    setBusy(true); setErr(''); setFound(undefined);
    try { const f = await findLeagues(name, sport); save('fm.user', name.trim()); setFound(f); if (f.leagues.length === 1) onLeague(sport, f.leagues[0], f.user.user_id); } catch (x) { setErr((x as Error).message); }
    setBusy(false);
  }
  return <main className="setup"><h1>Fantasy Master</h1><p>Connect your Sleeper league to see your best lineup, who to pick up, and why.</p>
    <form onSubmit={find}>
      <div className="chips" role="group" aria-label="Sport">{Object.values(SPORTS).map(s => <button type="button" key={s.key} aria-pressed={sport === s.key} onClick={() => { setSport(s.key); setFound(undefined); }}>{s.label}</button>)}</div>
      <label htmlFor="user">Sleeper username</label>
      <div className="row"><input id="user" value={name} onChange={e => setName(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} /><button className="go" disabled={busy}>{busy ? 'Looking…' : 'Find my leagues'}</button></div>
      <p className="dim">No password needed. Sleeper leagues can be read, not changed, so you make the final moves in Sleeper.</p>
    </form>
    {(err || error) && <p className="err">{err || error}</p>}
    {found && (found.leagues.length ? <ul className="leagues">{found.leagues.map(l => <li key={l.league_id}><button onClick={() => onLeague(sport, l, found.user.user_id)}><b>{l.name}</b><span>{l.total_rosters} teams, {l.season}</span></button></li>)}</ul> : <p>{found.user.display_name} has no {SPORTS[sport].label.toLowerCase()} leagues this season.</p>)}
    <button className="link" onClick={() => onDemo(sport)}>Look around with a sample league</button>
  </main>;
}

function Settings({ brain, onClose, onKey }: { brain: Brain | null; onClose: () => void; onKey: (k: string, remember: boolean) => void }) {
  const [k, setK] = useState(''), [keep, setKeep] = useState(false);
  return <div className="veil center" onClick={e => e.target === e.currentTarget && onClose()} onKeyDown={e => e.key === 'Escape' && onClose()}><div className="card" role="dialog" aria-modal="true" aria-label="Claude settings">
    <h2>Claude</h2>
    {brain?.kind === 'account' ? <p>Connected through your Claude account.</p> : __ARTIFACT__ ? <p>Claude is not available on this page right now. Open it while signed in to claude.ai. The numbers and reasons work either way.</p> : <>
      <p>{brain ? 'Connected with your API key.' : 'Add an Anthropic API key and Claude will explain each call, check the news and answer questions. The numbers and reasons work without it.'}</p>
      <label htmlFor="apikey">API key</label><input id="apikey" type="password" autoComplete="off" value={k} onChange={e => setK(e.target.value)} placeholder="sk-ant-…" autoFocus />
      <label className="check"><input type="checkbox" checked={keep} onChange={e => setKeep(e.target.checked)} />Remember it on this device</label>
      <p className="dim">The key stays in this browser and goes only to Anthropic, who bill your account for use. <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noreferrer">Get a key</a></p>
      <div className="row"><button className="go" disabled={!k.trim()} onClick={() => onKey(k.trim(), keep)}>Connect Claude</button>{brain && <button onClick={() => onKey('', false)}>Remove key</button>}</div></>}
    <button className="link" onClick={onClose}>Close</button>
  </div></div>;
}

interface Shared { w: World; best: Lineup; mv: Move[]; ups: Pickup[]; risk: Risk; setRisk: (r: Risk) => void; brain: Brain | null; needBrain: () => void; open: (id: string) => void; go: (v: View) => void; theirs: (string | null)[] }

function Main({ world: w, view, pick, setPick, risk, setRisk, brain, error, needBrain, go, refresh, leave, onDemo, openSettings, children }: {
  world: World; view: View; pick: string; setPick: (s: string) => void; risk: Risk; setRisk: (r: Risk) => void; brain: Brain | null; error: string; needBrain: () => void; go: (v: View) => void; refresh: () => void; leave: () => void; onDemo: (s: SportKey) => void; openSettings: () => void; children: React.ReactNode }) {
  const me = w.teams.find(t => t.rosterId === w.me)!, sport = SPORTS[w.sport];
  const best = useMemo(() => optimize(w, me.players.filter(p => !me.reserve.includes(p)), me.starters, risk), [w, risk]);
  const mv = useMemo(() => moves(w, me.starters, best), [w, best]), ups = useMemo(() => pickups(w), [w]);
  const theirs = w.teams.find(t => t.rosterId === w.opp)?.starters ?? [];
  const s: Shared = { w, best, mv, ups, risk, setRisk, brain, needBrain, open: setPick, go, theirs };
  return <div className="app">
    <header className="top">
      <a className="brand" href="#command">Fantasy Master</a>
      <div className="lg"><b>{w.league.name}</b><span>Week {w.week}, {w.league.scoringLabel}{w.frozen ? `. Saved ${new Date(w.asOf).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : ''}</span></div>
      <nav aria-label="Views">{VIEWS.map(([v, l]) => <a key={v} href={`#${v}`} aria-current={view === v ? 'page' : undefined} onClick={e => { e.preventDefault(); go(v); }}>{l}{v === 'lineup' && mv.length > 0 && <i>{mv.length}</i>}</a>)}</nav>
      <div className="tools">
        {w.source === 'demo' && <select id="sport" aria-label="Sport" value={w.sport} onChange={e => onDemo(e.target.value as SportKey)}>{(w.frozen ? SNAPS : Object.keys(SPORTS) as SportKey[]).map(k => <option key={k} value={k}>{SPORTS[k].label}</option>)}</select>}
        {w.frozen ? <button onClick={openSettings}>Claude</button> : <details className="menu" onClick={e => { if ((e.target as Element).tagName === 'BUTTON') e.currentTarget.open = false; }}><summary>Menu</summary><div>
          <button onClick={refresh}>Refresh data</button><button onClick={leave}>Switch league</button><button onClick={openSettings}>{brain ? 'Claude settings' : 'Connect Claude'}</button></div></details>}
      </div>
    </header>
    {w.source === 'demo' && <p className="note">Sample league: made-up teams, real {sport.ready} players, projections and stats.</p>}
    {error && <p className="err note">{error}</p>}
    <main>{view === 'command' ? <Command {...s} /> : view === 'lineup' ? <LineupView {...s} /> : view === 'waivers' ? <Waivers {...s} /> : view === 'players' ? <Players {...s} /> : <AskView {...s} />}</main>
    {pick && w.players[pick] && <Dossier w={w} id={pick} brain={brain} risk={risk} needBrain={needBrain} onClose={() => setPick('')} onPick={setPick} />}
    {children}
  </div>;
}

function useAsk(brain: Brain | null, needBrain: () => void) {
  const [text, setText] = useState(''), [ans, setAns] = useState<Answer>(), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const ask = async (w: World, risk: Risk, q: string, web = false) => {
    if (!brain) return needBrain();
    setBusy(true); setErr(''); setAns(undefined); setText('');
    try { setAns(await brain.ask({ system: SYSTEM, web: web && brain.web, turns: [{ role: 'user', content: `${context(w, risk)}\n\n${q}` }], onText: setText })); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  return { ask, busy, view: <>{(text || ans) && <Prose text={ans?.text ?? text} />}<Sources a={ans} />{err && <p className="err">{err}</p>}</> };
}

function headline(w: World, best: Lineup, mv: Move[], theirs: (string | null)[]) {
  const me = w.teams.find(t => t.rosterId === w.me)!, now = total(w, me.starters), top = total(w, best.ids);
  const dead = me.starters.filter(id => id && w.players[id] && !locked(w.players[id]) && expected(w.players[id]) <= 0).length + me.starters.filter(id => !id).length;
  const num = ['No', 'One', 'Two', 'Three', 'Four', 'Five'][mv.length] ?? mv.length;
  if (!mv.length) return { h: 'Your best lineup is already set.', p: theirs.length ? `You project to ${n1(top)} against ${n1(total(w, theirs))}. The next gain has to come from the waiver wire.` : `You project to ${n1(top)} points.` };
  return { h: `${num} ${mv.length === 1 ? 'change adds' : 'changes add'} ${n1(top - now)} points.`,
    p: `${dead ? `${dead} of your starting spots ${dead === 1 ? 'is' : 'are'} on course for zero. ` : ''}${theirs.length ? `Fixing the lineup moves your chance of winning from ${pct(winProb(w, me.starters, theirs))} to ${pct(winProb(w, best.ids, theirs))}.` : ''}` };
}

function MoveCard({ w, m, open }: { w: World; m: Move; open: (id: string) => void }) {
  const why = reasons(w, m.in, m.out);
  return <details className="item"><summary>
    <Face p={m.in} w={w} size={44} /><span className="who"><b>Start {m.in.name}</b><span>{m.out ? <>Sit {m.out.name} <Tag p={m.out} /></> : 'Fills an empty spot'}</span></span>
    <span className="gain"><b>{plus(m.gain)}</b><small>{slotName(SPORTS[w.sport], m.slot)}</small></span></summary>
    {m.odds != null && <p>{m.in.name} outscores {m.out!.name} about {pct(m.odds)} of the time{m.odds < .56 ? ', which is close to a coin flip' : ''}.</p>}
    <Reasons list={why} />
    <button className="link" onClick={() => open(m.in.id)}>See full stats</button>
  </details>;
}
const Reasons = ({ list }: { list: ReturnType<typeof reasons> }) => <ul className="reasons">{list.map((r, i) => <li key={i} className={r.for ? 'for' : 'against'}>{r.text}</li>)}</ul>;

function Command({ w, best, mv, ups, risk, open, go, theirs, brain, needBrain }: Shared) {
  const me = w.teams.find(t => t.rosterId === w.me)!, opp = w.teams.find(t => t.rosterId === w.opp), [after, setAfter] = useState(true), sport = SPORTS[w.sport];
  const ids = after ? best.ids : me.starters.map(x => x || null), h = headline(w, best, mv, theirs), a = useAsk(brain, needBrain), fresh = new Set(mv.map(m => m.in.id));
  const next = best.ids.map(id => id ? w.players[id] : undefined).filter((p): p is Player => !!p && !locked(p) && !!p.date).sort((x, y) => x.date!.localeCompare(y.date!));
  const firsts = next.filter(p => p.date === next[0].date), win = opp ? winProb(w, ids, theirs) : 0;
  return <div className="home">
    <section className="todo">
      <h1>{h.h}</h1><p className="lead">{h.p}</p>
      {mv.length > 0 && <div className="list">{mv.map(m => <MoveCard key={m.in.id} w={w} m={m} open={open} />)}</div>}
      {firsts.length > 0 && <p className="dim">First game {day(next[0].date)}. {firsts.map(p => p.name).slice(0, 3).join(', ')} {firsts.length === 1 ? 'locks' : 'lock'} when it starts.</p>}
      <button className="ask" disabled={a.busy} onClick={() => a.ask(w, risk, 'Brief me on this week: the lineup changes that matter, the one waiver move worth making if any, and the biggest risk in the matchup.' + (brain?.web ? ' Check for injury or role news on my starters from the last two days first.' : ''), true)}>{a.busy ? 'Claude is reading your matchup…' : 'Get Claude’s briefing'}</button>{a.view}
    </section>
    <section className="match">
      <div className="row"><h2>{opp ? 'This week’s matchup' : 'Your lineup'}</h2>{mv.length > 0 && <div className="switch" role="group" aria-label="Lineup shown"><button aria-pressed={!after} onClick={() => setAfter(false)}>Current</button><button aria-pressed={after} onClick={() => setAfter(true)}>With changes</button></div>}</div>
      <div className="score"><div><span>{me.name}</span><b>{n1(total(w, ids))}</b></div>{opp && <div><span>{opp.name}</span><b>{n1(total(w, theirs))}</b></div>}</div>
      {opp && <><div className="winbar" role="img" aria-label={`${pct(win)} chance to win`}><i style={{ width: pct(win) }} /></div><p className="dim">{pct(win)} chance to win, from projected points</p></>}
      <div className="duels">{ids.map((id, i) => { const l = id ? w.players[id] : undefined, r = theirs[i] ? w.players[theirs[i]!] : undefined, x = expected(l), y = expected(r);
        return <div className="duel" key={i}><button disabled={!l} onClick={() => l && open(l.id)}>{l ? short(l.name, l.pos) : 'Empty'}{l && after && fresh.has(l.id) && <em>New</em>}</button><b className={x >= y ? 'lead' : ''}>{l && isOut(l) ? 'Out' : n1(x)}</b><span>{slotName(sport, w.league.slots[i])}</span>{opp && <><b className={y > x ? 'lead' : ''}>{n1(y)}</b><button disabled={!r} onClick={() => r && open(r.id)}>{r ? short(r.name, r.pos) : 'Empty'}</button></>}</div>; })}</div>
    </section>
    <section className="wire"><div className="row"><h2>Worth picking up</h2><button className="link" onClick={() => go('waivers')}>See all</button></div>
      <div className="cards">{ups.slice(0, 4).map(u => <button key={u.player.id} onClick={() => open(u.player.id)}><Face p={u.player} w={w} size={40} /><span className="who"><b>{u.player.name}</b><span>{u.player.pos}, {where(u.player)}</span></span><span className="gain"><b>{u.now > .05 ? plus(u.now) : 'Depth'}</b></span></button>)}</div>
      {!ups.length && <p className="dim">Nobody available would improve this team.</p>}
    </section>
  </div>;
}

function LineupView({ w, best, mv, risk, setRisk, open, theirs }: Shared) {
  const sport = SPORTS[w.sport], me = w.teams.find(t => t.rosterId === w.me)!, fresh = new Set(mv.map(m => m.in.id));
  const bench = me.players.filter(id => !best.ids.includes(id) && w.players[id]).sort((a, b) => expected(w.players[b]) - expected(w.players[a]));
  const modes: [Risk, string][] = [['safe', 'Play it safe'], ['balanced', 'Most points'], ['upside', 'Swing big']];
  const span = Math.max(1, ...me.players.map(id => w.players[id]).filter(Boolean).map(p => range(sport, p).ceil)) * 1.05;
  const line = (p: Player, slot: string, alt?: Player) => { const r = range(sport, p), mu = matchup(w, p); return <button className={`pl ${fresh.has(p.id) ? 'fresh' : ''}`} key={p.id} onClick={() => open(p.id)}>
    <span className="slot">{slot}</span><Face p={p} w={w} size={42} /><span className="who"><b>{p.name} <Tag p={p} /></b><small>{p.pos}, {where(p)}{mu ? `. ${nth(mu.rank)} points allowed` : ''}</small></span>
    <span className="span"><span className="track"><i className="k1" style={{ left: `${100 * r.floor / span}%`, right: `${100 - 100 * r.ceil / span}%` }} /></span><small>{n1(r.floor)} to {n1(r.ceil)}</small></span>
    <span className="alt">{alt ? <>Next best: {short(alt.name)}, {n1(expected(alt))}</> : ''}</span><b className="num">{isOut(p) || !p.games ? '0.0' : n1(expected(p))}</b></button>; };
  return <div className="page"><div className="row"><div><h1>{n1(total(w, best.ids))} projected</h1><p className="lead">{mv.length ? `${plus(total(w, best.ids) - total(w, me.starters))} on the lineup you have set.` : 'This matches the lineup you have set.'}{theirs.length ? ` ${pct(winProb(w, best.ids, theirs))} to win.` : ''}</p></div>
    <div className="chips" role="group" aria-label="Strategy">{modes.map(([m, l]) => <button key={m} aria-pressed={risk === m} onClick={() => setRisk(m)}>{l}</button>)}</div></div>
    <p className="dim">{risk === 'balanced' ? 'Highest projected total.' : risk === 'safe' ? 'Leans to steady scorers. Good when you are the favourite.' : 'Leans to boom-or-bust scorers. Good when you are the underdog.'}</p>
    <h2>Start</h2>{best.ids.map((id, i) => { const slot = slotName(sport, w.league.slots[i]); return id ? line(w.players[id], slot, bench.map(b => w.players[b]).find(b => expected(b) > 0 && !locked(b) && eligible(sport, w.league.slots[i], b.elig))) : <div className="pl none" key={i}><span className="slot">{slot}</span><span className="who"><b>Nobody available</b><small>Check the waiver wire for this spot.</small></span></div>; })}
    <h2>Sit</h2>{bench.map(id => line(w.players[id], me.reserve.includes(id) ? 'IR' : 'BN'))}
    {w.source === 'live' && <p><a href={`https://sleeper.com/leagues/${w.league.id}/team`} target="_blank" rel="noreferrer">Open this league in Sleeper</a> to make the changes. Sleeper does not let other apps set your lineup.</p>}
    <p className="dim">Projections come from Sleeper and are rescored to your league. {w.sport === 'nfl' ? 'Replayed over the last two seasons, adding recent form or matchup rank made them less accurate, so those only show up as context.' : w.players[best.ids.find(Boolean) ?? '']?.projSource === 'average' ? 'Sleeper has no projections for this sport, so these are estimates from recent scoring and games this week.' : ''}</p>
  </div>;
}

function Waivers({ w, ups, risk, open, brain, needBrain }: Shared) {
  const [pos, setPos] = useState(''), a = useAsk(brain, needBrain), me = w.teams.find(t => t.rosterId === w.me)!, last = w.week >= w.league.lastWeek;
  const list = ups.filter(u => !pos || u.player.pos === pos).slice(0, 25), shown = [...new Set(ups.map(u => u.player.pos))].sort((x, y) => SPORTS[w.sport].positions.indexOf(x) - SPORTS[w.sport].positions.indexOf(y));
  const top = ups[0];
  return <div className="page"><h1>{top && top.now > .05 ? `${top.player.name} adds the most: ${plus(top.now)}.` : 'No pickup improves your starters.'}</h1>
    <p className="lead">{last ? 'This is the last week of your season, so only points this week count.' : 'Ranked by points added to your best lineup, now and in the weeks ahead.'}{me.faab != null ? ` You have $${me.faab} to bid.` : ''}</p>
    <div className="chips" role="group" aria-label="Position"><button aria-pressed={!pos} onClick={() => setPos('')}>All</button>{shown.map(p => <button key={p} aria-pressed={pos === p} onClick={() => setPos(p)}>{p}</button>)}</div>
    <button className="ask" disabled={a.busy} onClick={() => a.ask(w, risk, `Research the waiver wire for me. Pick the two or three adds that help my team most${last ? ' this week' : ' from here on'}, who to drop for each, and what could make each one go wrong.${brain?.web ? ' Search for news on those players’ roles and injuries from the last few days.' : ''}`, true)}>{a.busy ? 'Claude is researching…' : 'Have Claude research these'}</button>{a.view}
    <div className="list">{list.map(u => <details className="item" key={u.player.id}><summary><Face p={u.player} w={w} size={44} /><span className="who"><b>{u.player.name} <Tag p={u.player} /></b><span>{u.startsFor ? `Starts over ${u.startsFor.name}. ` : 'Bench depth. '}{u.drop && `Drop ${u.drop.name}.`}</span></span>
      <span className="gain"><b>{u.now > .05 ? plus(u.now) : n1(expected(u.player))}</b><small>{u.now > .05 ? 'this week' : 'projected'}</small></span></summary>
      <p className="dim">{[`${u.player.pos}, ${where(u.player)}`, u.player.owned != null && `rostered in ${Math.round(u.player.owned)}%`, u.player.adds && `${u.player.adds.toLocaleString()} adds today`, u.later > .3 && !last && `adds ${n1(u.later)} a week after this one`].filter(Boolean).join(', ')}</p>
      <Reasons list={reasons(w, u.player)} />
      <button className="link" onClick={() => open(u.player.id)}>See full stats</button></details>)}</div>
  </div>;
}

function Players({ w, open }: Shared) {
  const sport = SPORTS[w.sport], [q, setQ] = useState(''), [who, setWho] = useState('mine'), [pos, setPos] = useState('');
  const owner = useMemo(() => new Map(w.teams.flatMap(t => t.players.map(p => [p, t] as const))), [w]);
  const rows = Object.values(w.players).filter(p => (!pos || p.pos === pos) && (q ? p.name.toLowerCase().includes(q.toLowerCase()) : who === 'mine' ? owner.get(p.id)?.rosterId === w.me : who === 'opp' ? owner.get(p.id)?.rosterId === w.opp : who === 'free' ? !owner.has(p.id) : true))
    .sort((a, b) => expected(b) - expected(a) || b.hist.length - a.hist.length).slice(0, 60);
  return <div className="page"><h1>Players</h1>
    <div className="filters"><input id="find" type="search" placeholder="Find any player" aria-label="Find any player" value={q} onChange={e => setQ(e.target.value)} />
      <div className="chips" role="group" aria-label="Whose">{[['mine', 'Yours'], ...(w.opp ? [['opp', 'Opponent']] : []), ['free', 'Free agents'], ['all', 'Everyone']].map(([k, l]) => <button key={k} aria-pressed={!q && who === k} onClick={() => { setWho(k); setQ(''); }}>{l}</button>)}</div>
      <select id="pos" aria-label="Position" value={pos} onChange={e => setPos(e.target.value)}><option value="">All positions</option>{sport.positions.map(p => <option key={p}>{p}</option>)}</select></div>
    <div className="scroll"><table className="files"><thead><tr><th>Player</th><th>Proj.</th><th>Range</th><th>Average</th><th>Last 3</th><th>Weekly points</th><th>Matchup</th></tr></thead><tbody>{rows.map(p => { const r = range(sport, p), pts = p.hist.map(h => h.pts), hi = Math.max(1, ...pts), a = mean(pts), l = mean(pts.slice(-3)), mu = matchup(w, p);
      return <tr key={p.id} onClick={() => open(p.id)}><td className="name"><button onClick={e => { e.stopPropagation(); open(p.id); }}>{p.name}</button><small>{p.pos}, {p.team} <Tag p={p} /></small></td><td><b>{n1(expected(p))}</b></td><td>{n1(r.floor)} to {n1(r.ceil)}</td><td>{n1(a)}</td><td>{n1(l)} {Math.abs(l - a) >= Math.max(1, a * .1) && <span className={l > a ? 'up' : 'down'}>{l > a ? '▲' : '▼'}</span>}</td>
        <td><svg width={Math.max(60, w.week * 7)} height="26" aria-hidden>{p.hist.map(h => { const ht = Math.max(1, 24 * Math.max(0, h.pts) / hi); return <rect key={h.w} x={(h.w - 1) * 7} y={25 - ht} width="5" height={ht} rx="1" />; })}</svg></td><td>{mu ? `${p.opp}, ${ord(mu.rank)}` : p.opp ?? ''}</td></tr>; })}</tbody></table></div>
    {!rows.length && <p>No player matches{q ? ` “${q}”` : ' those filters'}.</p>}
    <p className="dim">Matchup rank: 1st means that opponent allows the most points to the position.</p>
  </div>;
}

function AskView({ w, risk, brain, needBrain, mv, ups }: Shared) {
  const [turns, setTurns] = useState<(Turn & { a?: Answer })[]>([]), [q, setQ] = useState(''), [live, setLive] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [news, setNews] = useState(true), end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [turns, live]);
  const ideas = [mv.find(m => m.odds != null && m.odds < .6)?.out && (() => { const m = mv.find(x => x.odds != null && x.odds < .6)!; return `${m.in.name} or ${m.out!.name}?`; })(), 'How do I beat this opponent?', ups[0] && `Is ${ups[0].player.name} worth a pickup?`, 'Who on my roster is trending the wrong way?'].filter((x): x is string => !!x);
  async function send(text: string) {
    if (!text.trim() || busy) return; if (!brain) return needBrain();
    const next = [...turns, { role: 'user' as const, content: text.trim() }];
    setTurns(next); setQ(''); setBusy(true); setErr(''); setLive('');
    const sent: Turn[] = next.map((t, i) => ({ role: t.role, content: i ? t.content : `${context(w, risk)}\n\n${t.content}` }));
    try { const a = await brain.ask({ system: SYSTEM, turns: sent, web: news && brain.web, onText: setLive }); setTurns([...next, { role: 'assistant', content: a.text, a }]); }
    catch (e) { setErr((e as Error).message); setTurns(turns); setQ(text); }
    setLive(''); setBusy(false);
  }
  return <div className="page chat"><h1>Ask about your team</h1>
    {!turns.length && <><p className="lead">Claude sees your roster, your opponent, the waiver wire and every number on these screens.</p><div className="ideas">{ideas.map(i => <button key={i} onClick={() => send(i)}>{i}</button>)}</div></>}
    {turns.map((t, i) => t.role === 'user' ? <p className="mine" key={i}>{t.content}</p> : <div key={i}><Prose text={t.content} /><Sources a={t.a} /></div>)}
    {busy && (live ? <Prose text={live} /> : <p className="dim">Claude is thinking…</p>)}{err && <p className="err">{err}</p>}<div ref={end} />
    <form onSubmit={e => { e.preventDefault(); void send(q); }}><input id="question" aria-label="Your question" placeholder="Who should I flex?" value={q} onChange={e => setQ(e.target.value)} /><button className="go" disabled={busy || !q.trim()}>Ask</button></form>
    {brain?.web && <label className="check"><input type="checkbox" checked={news} onChange={e => setNews(e.target.checked)} />Check the latest news too</label>}
  </div>;
}
