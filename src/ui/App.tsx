import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SportKey, World } from '../types';
import { SPORTS } from '../sports';
import { applyMove, arrange, locked, moves, optimize, pickups, total, winProb, type Risk } from '../engine';
import { SYSTEM, accountBrain, context, describe, keyBrain, readKey, saveKey, type Answer, type Brain, type Turn } from '../ai';
import { findLeagues, loadLeague, type RawLeague } from '../sleeper';
import { loadDemo } from '../demo';
import { GameCtx, type Game, type Seats, type SheetKey, type View } from './game';
import { Ask } from './Ask';
import { Art, Home } from './Home';
import { Pickups, Players } from './Lists';
import { PlayerSheet } from './PlayerSheet';
import { SlotSheet, TeamView } from './Team';
import { Icon, Sheet, last, pct, photos } from './bits';

const VIEWS: [View, string][] = [['home', 'Home'], ['team', 'Team'], ['pickups', 'Pickups'], ['players', 'Players'], ['ask', 'Ask']];
const viewFromHash = (): View => VIEWS.find(([v]) => v === location.hash.slice(1))?.[0] ?? 'home';
const saved = (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } };
const save = (k: string, v: string) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* fine without it */ } };
const SNAPS: SportKey[] = ['nfl', 'nba', 'clubsoccer:epl'];
const file = (s: SportKey) => s.replace(/\W/g, '-');

async function loadSaved(s: SportKey, tick: () => void): Promise<World> {
  const get = (f: string) => fetch(`data/${f}.json`).then(r => { if (!r.ok) throw new Error('This page’s saved data did not load. Reload to try again.'); return r.json(); });
  const put = (o: Record<string, string>) => { for (const id in o) photos.set(`${s}/${id}`, o[id]); tick(); };
  if (s === 'clubsoccer:epl') return get(file(s)); // Sleeper has no soccer photos
  const [w] = await Promise.all([get(file(s)), get(`${file(s)}-photos`).then(put, () => { /* initials instead */ })]);
  void get(`${file(s)}-photos-more`).then(put, () => {});
  return w as World;
}

export function App() {
  const [world, setWorld] = useState<World | null>(null), [step, setStep] = useState(''), [error, setError] = useState(''), [, tick] = useState(0);
  const [brain, setBrain] = useState<Brain | null>(null), again = useRef<() => Promise<World>>(undefined);
  useEffect(() => { accountBrain().then(b => setBrain(b ?? (readKey() && !__ARTIFACT__ ? keyBrain(readKey()) : null))); }, []);
  const run = useCallback(async (make: () => Promise<World>) => {
    again.current = make; setError(''); setStep('Connecting to Sleeper');
    try { setWorld(await make()); } catch (e) { setError((e as Error).message || 'Something went wrong. Try again.'); }
    setStep('');
  }, []);
  const demo = useCallback((s: SportKey) => run(() => __ARTIFACT__ ? loadSaved(s, () => tick(x => x + 1)) : loadDemo(s, setStep)), [run]);
  useEffect(() => { if (__ARTIFACT__) void demo('nfl'); }, [demo]);
  useEffect(() => { document.documentElement.dataset.sport = world?.sport ?? 'nfl'; }, [world]);

  if (step || !world) return step || __ARTIFACT__ ? <div className="boot"><Art sport={world?.sport ?? 'nfl'} />{step ? <><div className="spin" /><p>{__ARTIFACT__ ? 'Loading your team' : step}…</p></> : <p>{error}</p>}</div>
    : <Setup error={error} onLeague={(s, l, u) => run(() => loadLeague(s, l, u, setStep))} onDemo={demo} />;
  return <Main key={`${world.league.id}${world.sport}`} world={world} brain={brain} error={error} onDemo={demo} refresh={() => again.current && run(again.current)} leave={() => { setWorld(null); setError(''); }}
    onKey={(k, r) => { saveKey(k, r); setBrain(k ? keyBrain(k) : null); }} />;
}

function Setup({ error, onLeague, onDemo }: { error: string; onLeague: (s: SportKey, l: RawLeague, user: string) => void; onDemo: (s: SportKey) => void }) {
  const [sport, setSport] = useState<SportKey>('nfl'), [name, setName] = useState(saved('fm.user')), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const [found, setFound] = useState<{ user: { user_id: string; display_name: string }; leagues: RawLeague[] }>();
  useEffect(() => { document.documentElement.dataset.sport = sport; }, [sport]);
  async function find(e: React.FormEvent) {
    e.preventDefault(); if (!name.trim()) return;
    setBusy(true); setErr(''); setFound(undefined);
    try { const f = await findLeagues(name, sport); save('fm.user', name.trim()); setFound(f); if (f.leagues.length === 1) onLeague(sport, f.leagues[0], f.user.user_id); } catch (x) { setErr((x as Error).message); }
    setBusy(false);
  }
  return <main className="setup"><section className="hero tall"><Art sport={sport} /><h1>Set your best lineup in a minute</h1><p>Connect your Sleeper league to see who to start, who to pick up, and why.</p></section>
    <div className="one"><form onSubmit={find}>
      <fieldset><legend>Sport</legend><div className="pills wrap">{Object.values(SPORTS).map(s => <button type="button" key={s.key} aria-pressed={sport === s.key} onClick={() => { setSport(s.key); setFound(undefined); }}>{s.label}</button>)}</div></fieldset>
      <label htmlFor="user">Sleeper username</label><input id="user" value={name} onChange={e => setName(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} />
      <button className="main wide" disabled={busy || !name.trim()}>{busy ? 'Looking…' : 'Find my leagues'}</button>
      <p className="hint">No password needed. Sleeper lets other apps read your league, not change it.</p>
    </form>
    {(err || error) && <p className="err" role="alert">{err || error}</p>}
    {found && (found.leagues.length ? <ul className="rows">{found.leagues.map(l => <li className="row" key={l.league_id}><button className="body" onClick={() => onLeague(sport, l, found.user.user_id)}><span className="who"><b>{l.name}</b><span className="meta">{l.total_rosters} teams, {l.season}</span></span><Icon n="right" size={18} /></button></li>)}</ul> : <p>{found.user.display_name} has no {SPORTS[sport].label.toLowerCase()} leagues this season.</p>)}
    <button className="wide" onClick={() => onDemo(sport)}>Try it with a sample team</button></div>
  </main>;
}

function ClaudeSheet({ brain, onKey }: { brain: Brain | null; onKey: (k: string, remember: boolean) => void }) {
  const [k, setK] = useState(''), [keep, setKeep] = useState(false);
  return <form className="form" onSubmit={e => { e.preventDefault(); if (k.trim()) onKey(k.trim(), keep); }}><h2>Claude</h2>
    {brain?.kind === 'account' ? <p>Connected through your Claude account.</p> : __ARTIFACT__ ? <p>Claude is not available on this page right now. Open it while signed in to Claude. Everything else works either way.</p> : <>
      <p>{brain ? 'Connected with your API key.' : 'Add an Anthropic API key and Claude will explain each call, check the news and answer questions. Everything else works without it.'}</p>
      <label htmlFor="apikey">API key</label><input id="apikey" type="password" autoComplete="off" value={k} onChange={e => setK(e.target.value)} placeholder="sk-ant-…" />
      <label className="check"><input type="checkbox" checked={keep} onChange={e => setKeep(e.target.checked)} />Remember it on this device</label>
      <button className="main wide" disabled={!k.trim()}>Connect Claude</button>{brain && <button type="button" className="wide" onClick={() => onKey('', false)}>Remove key</button>}
      <p className="hint">The key stays in this browser and goes only to Anthropic, who bill your account for use. <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noreferrer">Get a key</a></p></>}
  </form>;
}

function Main({ world, brain, error, onDemo, refresh, leave, onKey }: { world: World; brain: Brain | null; error: string; onDemo: (s: SportKey) => void; refresh: () => void; leave: () => void; onKey: (k: string, r: boolean) => void }) {
  const [view, setView] = useState<View>(viewFromHash), [risk, setRisk] = useState<Risk>('balanced'), [sheets, setSheets] = useState<SheetKey[]>([]);
  const real = world.teams.find(t => t.rosterId === world.me)!, set = useMemo<Seats>(() => world.league.slots.map((_, i) => real.starters[i] || null), [world]), sport = SPORTS[world.sport];
  const slot = `fm.plan.${world.league.id}.${world.sport}.${world.season}.${world.week}`;
  // A saved plan only holds while the lineup it was made from is still the one set in Sleeper, and nobody in it has changed teams or locked.
  const [plan, setPlanRaw] = useState<Seats>(() => { try { const s = JSON.parse(saved(slot)) as { from: Seats; to: Seats }; if (JSON.stringify(s.from) === JSON.stringify(set) && s.to.every((id, i) => id === set[i] || ((!id || (real.players.includes(id) && !locked(world.players[id]))) && !(set[i] && locked(world.players[set[i]!]))))) return s.to; } catch { /* none saved */ } return set; });
  const [toast, setToast] = useState<{ text: string; prev: Seats }>();
  const setPlan = (to: Seats, text?: string) => { save(slot, JSON.stringify(to) === JSON.stringify(set) ? '' : JSON.stringify({ from: set, to })); setToast(text ? { text: opp && total(w, to) !== total(w, plan) ? `${text}. ${pct(winProb(w, to, theirs))} to win` : text, prev: plan } : undefined); setPlanRaw(to); };
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(undefined), 6000); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { const f = () => setView(viewFromHash()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);

  const w = useMemo<World>(() => ({ ...world, teams: world.teams.map(t => t.rosterId === world.me ? { ...t, starters: plan.map(x => x ?? '') } : t) }), [world, plan]);
  const me = w.teams.find(t => t.rosterId === w.me)!, opp = w.teams.find(t => t.rosterId === w.opp), theirs = opp?.starters ?? [];
  const best = useMemo(() => optimize(w, me.players.filter(p => !me.reserve.includes(p)), plan, risk), [w, risk]);
  const mv = useMemo(() => moves(w, plan, best), [w, best]), todo = useMemo(() => moves(world, set, { slots: world.league.slots, ids: plan }), [world, plan]), ups = useMemo(() => pickups(world), [world]);
  const go = (v: View) => { location.hash = v; setView(v); setSheets([]); scrollTo(0, 0); };
  const open = (s: SheetKey) => setSheets(x => [...x, s]), closeAll = () => setSheets([]);

  const [turns, setTurns] = useState<Game['chat']['turns']>([]), [live, setLive] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [news, setNews] = useState(true);
  const waiting = useRef(''), stop = useRef<AbortController>(undefined);
  useEffect(() => () => stop.current?.abort(), []);
  const send = async (text: string, b: Brain) => {
    const next = [...turns, { role: 'user' as const, content: text.trim() }];
    setTurns(next); setBusy(true); setErr(''); setLive('');
    // Full detail on anyone named who is not already in the league summary.
    const intro = context(w, risk), named = Object.values(w.players).filter(p => next.some(t => t.content.includes(p.name)) && !intro.includes(`${p.name} (`)).slice(0, 6);
    const sent: Turn[] = next.map((t, i) => ({ role: t.role, content: i ? t.content : `${intro}${named.length ? `\n<players_in_question>\n${named.map(p => describe(w, p)).join('\n')}\n</players_in_question>` : ''}\n\n${t.content}` }));
    const ctl = stop.current = new AbortController();
    try { const a: Answer = await b.ask({ system: SYSTEM, turns: sent, web: news && b.web, onText: t => !ctl.signal.aborted && setLive(t), signal: ctl.signal }); if (ctl.signal.aborted) return; if (!a.text.trim()) throw new Error('Claude sent back an empty answer. Try again.'); setTurns([...next, { role: 'assistant', content: a.text, a }]); }
    catch (e) { if (ctl.signal.aborted) return; setErr(`${(e as Error).message}`); setTurns(turns); }
    setLive(''); setBusy(false);
  };
  const ask = (q: string) => { if (!q.trim() || busy) { if (busy) go('ask'); return; } go('ask'); if (brain) void send(q, brain); else { waiting.current = q; setSheets([{ kind: 'claude' }]); } };
  useEffect(() => { if (brain && waiting.current) { const q = waiting.current; waiting.current = ''; setSheets([]); void send(q, brain); } }, [brain]);

  const g: Game = {
    w, me, opp, sport, plan, set, theirs, best, mv, todo, ups, risk, setRisk, go, open, brain, ask,
    player: (p, vs) => p && open({ kind: 'player', id: p.id, vs: vs?.id }),
    apply: m => { setPlan(applyMove(w, plan, m, best), `${last(m.in)} in${m.out ? `, ${last(m.out)} out` : ''}`); closeAll(); },
    applyAll: () => { setPlan(best.ids, 'Best lineup set'); scrollTo({ top: 0, behavior: 'smooth' }); },
    seat: (i, p) => { const out = plan[i], ids = plan.filter((x): x is string => !!x && x !== out).concat(p.id), next = plan.map((x, k) => k === i ? p.id : x); setPlan(arrange(w, ids, next) ?? next, `${last(p)} in${out ? `, ${last(w.players[out])} out` : ''}`); closeAll(); },
    reset: () => setPlan(set, 'Back to the lineup set in Sleeper'),
    chat: { turns, live, busy, err, news, setNews, clear: () => { stop.current?.abort(); setTurns([]); setErr(''); setLive(''); setBusy(false); } },
  };
  const top = sheets.at(-1), nav = VIEWS.map(([v, l]) => <a key={v} href={`#${v}`} aria-current={view === v ? 'page' : undefined} onClick={e => { e.preventDefault(); go(v); }}><span><Icon n={v} />{v === 'team' && mv.length > 0 && <i aria-label={`${mv.length} swaps to make`}>{mv.length}</i>}</span>{l}</a>);
  const kinds = w.frozen ? SNAPS : Object.keys(SPORTS) as SportKey[];
  return <GameCtx.Provider value={g}><div className="app">
    <header className="bar"><button className="league" onClick={() => open({ kind: 'menu' })}><b>{w.league.name}</b><Icon n="down" size={16} /></button><span>Week {w.week}</span></header>
    <nav aria-label="Main">{nav}</nav>
    <main key={view}>{error && <p className="err pad" role="alert">{error}</p>}{view === 'home' ? <Home /> : view === 'team' ? <TeamView /> : view === 'pickups' ? <Pickups /> : view === 'players' ? <Players /> : <Ask />}</main>
    {toast && !top && <div className={`toast ${view === 'ask' ? 'high' : ''}`} role="status"><span>{toast.text}</span><button onClick={() => { setPlan(toast.prev); }}>Undo</button></div>}
    {top && <Sheet side={top.kind === 'player'} label={top.kind === 'player' ? w.players[top.id].name : top.kind === 'slot' ? 'Change player' : top.kind === 'menu' ? 'League' : 'Claude'} onClose={() => { waiting.current = ''; closeAll(); }} onBack={sheets.length > 1 ? () => setSheets(s => s.slice(0, -1)) : undefined}>
      {top.kind === 'player' ? <PlayerSheet key={top.id} id={top.id} vs={top.vs} /> : top.kind === 'slot' ? <SlotSheet i={top.i} /> : top.kind === 'claude' ? <ClaudeSheet brain={brain} onKey={(k, r) => { onKey(k, r); if (!waiting.current) closeAll(); }} />
        : <div className="menu"><h2>{w.league.name}</h2><p className="hint">{sport.label}, week {w.week}, {w.league.scoringLabel} scoring. {w.source === 'demo' ? 'Made-up teams with real players and real numbers. ' : ''}{w.frozen ? 'Saved' : 'Updated'} {new Date(w.asOf).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}.</p>
          {w.source === 'demo' && <><h3>Sport</h3><div className="pills wrap">{kinds.map(k => <button key={k} aria-pressed={k === w.sport} onClick={() => k === w.sport ? closeAll() : onDemo(k)}>{SPORTS[k].label}</button>)}</div></>}
          <ul className="rows">{!w.frozen && <><li className="row"><button className="body" onClick={refresh}><span className="who"><b>Refresh numbers</b></span></button></li><li className="row"><button className="body" onClick={leave}><span className="who"><b>{w.source === 'demo' ? 'Connect my league' : 'Switch league'}</b></span><Icon n="right" size={18} /></button></li></>}
            <li className="row"><button className="body" onClick={() => open({ kind: 'claude' })}><span className="who"><b>Claude</b><span className="meta">{brain ? 'Connected' : 'Not connected'}</span></span><Icon n="right" size={18} /></button></li></ul></div>}
    </Sheet>}
  </div></GameCtx.Provider>;
}
