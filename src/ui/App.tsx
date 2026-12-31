import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SportKey, World } from '../types';
import { SPORTS, isBench } from '../sports';
import { applyMove, arrange, locked, moves, optimize, pickups, total, winProb, type Risk } from '../engine';
import { SYSTEM, accountBrain, context, describe, keyBrain, readKey, saveKey, type Answer, type Brain, type Turn } from '../ai';
import { collegeKey, useWatch } from '../watch';
import { PROSPECTS, describeCollege } from '../models';
import { seed, type Bio } from '../college';
import { get, loadLeague, readLeague, type RawLeague } from '../sleeper';
import { loadDemo } from '../demo';
import { Compare, Tray } from './Compare';
import { GameCtx, type Deal, type DialogKey, type Game, type Other, type Seats, type View, MAX_PICKS } from './game';
import { Ask } from './Ask';
import { Connect, ready, type OnLeague } from './Connect';
import { PlayerSheet } from './PlayerSheet';
import { SlotSheet } from './Slot';
import { Pickups, Players } from './Tables';
import { Art, Week } from './Week';
import { Draft, PickSheet } from './Draft';
import { CollegeSheet, Prospects } from './Prospects';
import { Watchlist } from './Watchlist';
import { Trades } from './Trades';
import { Keepers } from './Keepers';
import { RivalSheet, Rivals, SeasonOdds } from './League';
import { Room, type RoomLeague } from './Room';
import { Icon, Sheet, last, pct, photos } from './bits';

interface Section { name: string; icon: string; views: [View, string][] }
const SECTIONS: Section[] = [
  { name: 'This week', icon: 'team', views: [['week', 'This week']] },
  { name: 'Players', icon: 'players', views: [['pickups', 'Pickups'], ['players', 'All players'], ['watchlist', 'Watchlist']] },
  { name: 'Trades', icon: 'trade', views: [['trades', 'Trades']] },
  { name: 'League', icon: 'cup', views: [['odds', 'Season odds'], ['rivals', 'Rivals']] },
  { name: 'Next season', icon: 'draft', views: [['room', 'Draft room'], ['keepers', 'Keepers'], ['prospects', 'Prospects'], ['draft', 'Past drafts']] }];
/** Draft tools only cover football, and there is no week to set or claim for between seasons. */
const sectionsFor = (w: World): Section[] => SECTIONS.filter(s => (w.sport === 'nfl' || s.name !== 'Next season') && !(w.offseason && s.name === 'This week')).map(s => w.offseason ? { ...s, views: s.views.filter(([v]) => v !== 'pickups') } : s);
const viewFromHash = (): View | undefined => SECTIONS.flatMap(s => s.views).find(([v]) => v === location.hash.slice(1))?.[0];
const roomFor = (l: RawLeague, user?: string): RoomLeague => ({ id: l.league_id, name: l.name, slots: l.roster_positions.filter(s => !isBench(s)), bench: l.roster_positions.filter(s => s === 'BN').length, rec: l.scoring_settings?.rec ?? 0, teams: l.total_rosters, type: l.settings.type ?? 0, season: +l.season, userId: user });
const saved = (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } };
const save = (k: string, v: string) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* fine without it */ } };
const SNAPS: SportKey[] = ['nfl', 'nba', 'clubsoccer:epl'];
const file = (s: SportKey) => s.replace(/\W/g, '-');

async function loadSaved(s: SportKey, tick: () => void): Promise<World> {
  const get = (f: string) => fetch(`data/${f}.json`).then(r => { if (!r.ok) throw new Error('This page’s saved data did not load. Reload to try again.'); return r.json(); });
  const put = (o: Record<string, string>) => { for (const id in o) photos.set(`${s}/${id}`, o[id]); tick(); };
  if (s === 'clubsoccer:epl') return get(file(s)); // Sleeper has no soccer photos
  if (s === 'nfl') void Promise.all([get('college').then(seed), get('college-photos').then(o => { for (const id in o) photos.set(`cfb/${id}`, o[id]); })]).then(tick, () => { /* stats and photos stay blank */ });
  const [w] = await Promise.all([get(file(s)), get(`${file(s)}-photos`).then(put, () => { /* initials instead */ })]);
  void get(`${file(s)}-photos-more`).then(put, () => {});
  return w as World;
}

export function App() {
  const [world, setWorld] = useState<World | null>(null), [step, setStep] = useState(''), [error, setError] = useState(''), [, tick] = useState(0);
  const [brain, setBrain] = useState<Brain | null>(null), again = useRef<() => Promise<World>>(undefined), [room, setRoom] = useState<{ league?: RoomLeague; draft?: string }>();
  useEffect(() => { accountBrain().then(b => setBrain(b ?? (readKey() && !__ARTIFACT__ ? keyBrain(readKey()) : null))); }, []);
  const run = useCallback(async (make: () => Promise<World>) => {
    again.current = make; setError(''); setStep('Connecting to Sleeper');
    try { setWorld(await make()); } catch (e) { setError((e as Error).message || 'Something went wrong. Try again.'); }
    setStep('');
  }, []);
  const demo = useCallback((s: SportKey) => run(() => __ARTIFACT__ ? loadSaved(s, () => tick(x => x + 1)) : loadDemo(s, setStep)), [run]);
  // The league opens by itself next time. A failed load keeps it, so one bad connection does not forget it.
  const connect: OnLeague = useCallback((s, l, user) => {
    // A league that has not drafted has no teams to show yet, so it opens its draft room.
    if (s === 'nfl' && !ready({ league: l })) { setError(''); void get<{ draft_id: string; type: string }[]>(`https://api.sleeper.app/v1/league/${l.league_id}/drafts`).catch(() => []).then(d => setRoom({ league: roomFor(l, user), draft: d[0]?.type === 'auction' ? undefined : d[0]?.draft_id })); return; }
    save('fm.league', JSON.stringify({ sport: s, id: l.league_id, user })); void run(async () => loadLeague(s, await readLeague(l.league_id), user, setStep)); }, [run]);
  useEffect(() => {
    if (__ARTIFACT__) return void demo('nfl');
    try { const k = JSON.parse(saved('fm.league')) as { sport: SportKey; id: string; user: string }; if (k.sport in SPORTS) void run(async () => loadLeague(k.sport, await readLeague(k.id), k.user, setStep)); } catch { /* nothing connected yet */ }
  }, [demo, run]);
  useEffect(() => { document.documentElement.dataset.sport = world?.sport ?? 'nfl'; }, [world]);

  if (room) return <div className="solo"><Room league={room.league} draft={room.draft} onBack={() => setRoom(undefined)} /></div>;
  if (step || !world) return step || __ARTIFACT__ ? <div className="boot"><Art sport={world?.sport ?? 'nfl'} />{step ? <><div className="spin" /><p>{__ARTIFACT__ ? 'Loading your team' : step}…</p></> : <p>{error}</p>}</div>
    : <Setup error={error} onLeague={connect} onDemo={demo} onRoom={draft => setRoom({ draft })} />;
  return <Main key={`${world.league.id}${world.sport}`} world={world} brain={brain} error={error} onDemo={demo} refresh={() => again.current && run(again.current)} onLeague={connect} leave={() => { save('fm.league', ''); save('fm.user', ''); setWorld(null); setError(''); }}
    onKey={(k, r) => { saveKey(k, r); setBrain(k ? keyBrain(k) : null); }} />;
}

function Setup({ error, onLeague, onDemo, onRoom }: { error: string; onLeague: OnLeague; onDemo: (s: SportKey) => void; onRoom: (draft?: string) => void }) {
  return <main className="setup"><section className="hero"><Art sport="nfl" /><h1>Set your best lineup in a minute</h1><p>Connect your Sleeper league to see who to start, who to pick up, and why.</p></section>
    <div className="one">{error && <p className="err" role="alert">{error}</p>}
      <Connect name={saved('fm.user')} onLeague={onLeague} onName={n => save('fm.user', n)} onDraft={onRoom} />
      <div className="or"><span>or look around first</span></div>
      <div className="pills" role="group" aria-label="Open a sample team">{Object.values(SPORTS).map(s => <button key={s.key} onClick={() => onDemo(s.key)}>{s.label} sample</button>)}<button onClick={() => onRoom()}>Practice draft</button></div></div>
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

function Main({ world, brain, error, onDemo, onLeague, refresh, leave, onKey }: { world: World; brain: Brain | null; error: string; onDemo: (s: SportKey) => void; onLeague: OnLeague; refresh: () => void; leave: () => void; onKey: (k: string, r: boolean) => void }) {
  const [view0, setView] = useState<View | undefined>(viewFromHash), [risk, setRisk] = useState<Risk>('balanced'), [dialog, setDialog] = useState<DialogKey>(), [tab, setTab] = useState<'player' | 'ask'>('player'), [picked, setPicked] = useState<{ id: string; vs?: string }>(), [picks, setPicks] = useState<string[]>([]), [other, setOther] = useState<Other>(), watched = useWatch(), [superflex, setSuperflex] = useState(() => world.league.slots.includes('SUPER_FLEX'));
  const parts = useMemo(() => sectionsFor(world), [world]), part = parts.find(s => s.views.some(([v]) => v === view0)) ?? (world.offseason ? parts.at(-1)! : parts[0]), view: View = part.views.some(([v]) => v === view0) ? view0! : part.views[0][0], spot = useRef<Record<string, View>>({});
  spot.current[part.name] = view; const into = (s: Section) => spot.current[s.name] ?? s.views[0][0];
  const [deal, setDeal] = useState<Deal>({ give: [], take: [], givePicks: [], takePicks: [] });
  const real = world.teams.find(t => t.rosterId === world.me)!, set = useMemo<Seats>(() => world.league.slots.map((_, i) => real.starters[i] || null), [world]), sport = SPORTS[world.sport];
  const slot = `fm.plan.${world.league.id}.${world.sport}.${world.season}.${world.week}`;
  // A saved plan only holds while the lineup it was made from is still the one set in Sleeper, and nobody in it has changed teams or locked.
  const [plan, setPlanRaw] = useState<Seats>(() => { try { const s = JSON.parse(saved(slot)) as { from: Seats; to: Seats }; if (JSON.stringify(s.from) === JSON.stringify(set) && s.to.every((id, i) => id === set[i] || ((!id || (real.players.includes(id) && !locked(world.players[id]))) && !(set[i] && locked(world.players[set[i]!]))))) return s.to; } catch { /* none saved */ } return set; });
  const [toast, setToast] = useState(''), past = useRef<Seats[]>([]);
  const put = (to: Seats) => { save(slot, JSON.stringify(to) === JSON.stringify(set) ? '' : JSON.stringify({ from: set, to })); setPlanRaw(to); };
  const setPlan = (to: Seats, text: string) => { past.current.push(plan); setToast(opp && total(w, to) !== total(w, plan) ? `${text}. ${pct(winProb(w, to, theirs))} to win` : text); put(to); };
  const undo = () => { const p = past.current.pop(); if (p) { put(p); setToast(''); } };
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 6000); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { const f = () => setView(viewFromHash()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);

  const w = useMemo<World>(() => ({ ...world, teams: world.teams.map(t => t.rosterId === world.me ? { ...t, starters: plan.map(x => x ?? '') } : t) }), [world, plan]);
  const me = w.teams.find(t => t.rosterId === w.me)!, opp = w.teams.find(t => t.rosterId === w.opp), theirs = opp?.starters ?? [];
  const best = useMemo(() => optimize(w, me.players.filter(p => !me.reserve.includes(p)), plan, risk), [w, risk]);
  const mv = useMemo(() => w.league.finished ? [] : moves(w, plan, best), [w, best]), todo = useMemo(() => moves(world, set, { slots: world.league.slots, ids: plan }), [world, plan]), ups = useMemo(() => pickups(world), [world]);
  const go = (v: View) => { location.hash = v; setView(v); };
  const open = (d: DialogKey) => setDialog(d), close = () => setDialog(undefined);
  const first = mv[0], sel = picked && w.players[picked.id] ? picked : first ? { id: first.in.id, vs: first.out?.id } : { id: plan.find(Boolean) ?? me.players[0] };

  const [turns, setTurns] = useState<Game['chat']['turns']>([]), [live, setLive] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [news, setNews] = useState(true);
  const waiting = useRef(''), stop = useRef<AbortController>(undefined);
  useEffect(() => () => stop.current?.abort(), []);
  const send = async (text: string, b: Brain) => {
    const next = [...turns, { role: 'user' as const, content: text.trim() }];
    setTurns(next); setBusy(true); setErr(''); setLive('');
    // Full detail on anyone named who is not already in the league summary.
    const intro = context(w, risk), named = Object.values(w.players).filter(p => next.some(t => t.content.includes(p.name)) && !intro.includes(`${p.name} (`)).slice(0, 6);
    const kids = world.sport !== 'nfl' ? [] : [...new Map([...PROSPECTS, ...watched.flatMap(x => x.bio ?? []), ...(other?.kind === 'college' ? [other.bio] : [])].map((b: Bio) => [b.id, b])).values()].filter(b => next.some(t => t.content.includes(b.name)) || (/watch ?list/i.test(text) && watched.some(x => x.bio?.id === b.id))).slice(0, 12);
    const eyes = watched.filter(x => x.key.startsWith(`${world.sport}/`)).map(x => w.players[x.key.slice(world.sport.length + 1)]).filter(Boolean);
    const extra = `${kids.length ? `\n<college_players>\n${kids.map(describeCollege).join('\n')}\n</college_players>` : ''}${eyes.length ? `\n<watchlist>\n${eyes.map(p => p.name).join(', ')}\n</watchlist>` : ''}`;
    const sent: Turn[] = next.map((t, i) => ({ role: t.role, content: i ? t.content : `${intro}${named.length ? `\n<players_in_question>\n${named.map(p => describe(w, p)).join('\n')}\n</players_in_question>` : ''}${extra}\n\n${t.content}` }));
    const ctl = stop.current = new AbortController();
    try { const a: Answer = await b.ask({ system: SYSTEM, turns: sent, web: news && b.web, onText: t => !ctl.signal.aborted && setLive(t), signal: ctl.signal }); if (ctl.signal.aborted) return; if (!a.text.trim()) throw new Error('Claude sent back an empty answer. Try again.'); setTurns([...next, { role: 'assistant', content: a.text, a }]); }
    catch (e) { if (ctl.signal.aborted) return; setErr(`${(e as Error).message}`); setTurns(turns); }
    setLive(''); setBusy(false);
  };
  const ask = (q: string) => { setTab('ask'); if (!q.trim() || busy) return; if (brain) void send(q, brain); else { waiting.current = q; open({ kind: 'claude' }); } };
  useEffect(() => { if (brain && waiting.current) { const q = waiting.current; waiting.current = ''; close(); void send(q, brain); } }, [brain]);

  const g: Game = {
    w, me, opp, sport, plan, set, theirs, best, mv, todo, ups, risk, setRisk, go, open, close, brain, ask,
    picks, clearPicks: () => setPicks([]), toggle: id => setPicks(l => l.includes(id) ? l.filter(x => x !== id) : l.length < MAX_PICKS ? [...l, id] : l),
    sel, player: (p, vs) => { if (p) { setOther(undefined); setPicked({ id: p.id, vs: vs?.id }); setTab('player'); close(); } },
    college: bio => { setOther({ kind: 'college', bio }); setTab('player'); }, draftPick: p => { setOther({ kind: 'pick', ...p }); setTab('player'); }, rival: id => { setOther({ kind: 'rival', id }); setTab('player'); }, deal, setDeal,
    shown: other ? other.kind === 'rival' ? `team/${other.id}` : other.kind === 'pick' ? other.key : collegeKey(other.bio.id) : sel.id, superflex, setSuperflex,
    apply: m => { setPlan(applyMove(w, plan, m, best), `${last(m.in)} in${m.out ? `, ${last(m.out)} out` : ''}`); close(); },
    applyAll: () => setPlan(best.ids, 'Best lineup set'),
    seat: (i, p) => { const out = plan[i], ids = plan.filter((x): x is string => !!x && x !== out).concat(p.id), next = plan.map((x, k) => k === i ? p.id : x); setPlan(arrange(w, ids, next) ?? next, `${last(p)} in${out ? `, ${last(w.players[out])} out` : ''}`); close(); },
    reset: () => setPlan(set, 'Back to the lineup set in Sleeper'),
    chat: { turns, live, busy, err, news, setNews, clear: () => { stop.current?.abort(); setTurns([]); setErr(''); setLive(''); setBusy(false); } },
  };
  const keys = useRef<(e: KeyboardEvent) => void>(undefined);
  keys.current = e => {
    const el = e.target as HTMLElement, typing = /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName);
    if (dialog) return;
    if (el.id === 'find' && (e.key === 'ArrowDown' || e.key === 'Enter')) { e.preventDefault(); document.querySelector<HTMLElement>('main [data-pid]')?.click(); document.querySelector<HTMLElement>('main [data-pid]')?.focus(); return; }
    if (typing) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); undo(); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (parts[+e.key - 1]) e.preventDefault(), go(into(parts[+e.key - 1]));
    else if (e.key === '/') { e.preventDefault(); if (!document.querySelector('main #find')) go('players'); requestAnimationFrame(() => document.getElementById('find')?.focus()); }
    else if (e.key === 'c') { e.preventDefault(); setTab('ask'); requestAnimationFrame(() => document.getElementById('question')?.focus()); }
    else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !el.closest('.dock')) {
      const all = [...document.querySelectorAll<HTMLElement>('main [data-pid]:not(.foe)')]; if (!all.length) return;
      e.preventDefault();
      const at = all.findIndex(x => x.dataset.pid === g.shown), n = all[Math.max(0, Math.min(all.length - 1, at < 0 ? 0 : at + (e.key === 'ArrowDown' ? 1 : -1)))];
      n.click(); n.focus();
    }
  };
  useEffect(() => { const f = (e: KeyboardEvent) => keys.current?.(e); addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  const kinds = w.frozen ? SNAPS : Object.keys(SPORTS) as SportKey[], mod = /Mac/.test(navigator.userAgent) ? '⌘' : 'Ctrl ';
  return <GameCtx.Provider value={g}><div className={`app ${view === 'room' ? 'full' : ''} ${w.offseason ? 'off' : ''}`}>
    <aside className="rail">
      <button className="league" onClick={() => open({ kind: 'menu' })}><span><b>{w.league.name}</b><small>{sport.label}, {w.offseason ? `after the ${w.season} season` : `week ${w.week}`}</small></span><Icon n="down" size={16} /></button>
      {w.source === 'demo' && <button className="main join-cta" onClick={() => open({ kind: 'connect' })}>Connect my league</button>}
      <nav aria-label="Main">{parts.map((s, i) => <a key={s.name} href={`#${into(s)}`} aria-current={s === part ? 'page' : undefined} onClick={e => { e.preventDefault(); go(into(s)); }}><Icon n={s.icon} size={21} />{s.name}{s.name === 'This week' && mv.length > 0 ? <i aria-label={`${mv.length} swaps to make`}>{mv.length}</i> : <kbd>{i + 1}</kbd>}</a>)}</nav>
      <dl><div><dt>Next player</dt><dd><kbd>↑</kbd><kbd>↓</kbd></dd></div><div><dt>Find a player</dt><dd><kbd>/</kbd></dd></div><div><dt>Ask Claude</dt><dd><kbd>C</kbd></dd></div><div><dt>Undo a swap</dt><dd><kbd>{mod}Z</kbd></dd></div></dl>
    </aside>
    <main key={view}>{part.views.length > 1 && <nav className="subnav" aria-label={part.name}>{part.views.map(([v, l]) => <a key={v} href={`#${v}`} aria-current={v === view ? 'page' : undefined} onClick={e => { e.preventDefault(); go(v); }}>{l}</a>)}</nav>}{error && <p className="err" role="alert">{error}</p>}{view === 'week' ? <Week /> : view === 'pickups' ? <Pickups /> : view === 'players' ? <Players /> : view === 'watchlist' ? <Watchlist /> : view === 'draft' ? <Draft /> : view === 'prospects' ? <Prospects /> : view === 'trades' ? <Trades /> : view === 'odds' ? <SeasonOdds /> : view === 'rivals' ? <Rivals /> : view === 'keepers' ? <Keepers /> : <Room league={{ id: w.league.id, name: w.source === 'demo' ? 'this sample league' : w.league.name, slots: w.league.slots, bench: w.league.rules.bench || 6, rec: w.league.scoring.rec ?? 0, teams: w.teams.length, type: w.league.rules.type, season: +w.season + 1, userId: w.userId, me: w.me }} />}{picks.length > 0 && <Tray />}</main>
    <aside className="dock" aria-label="Details">
      <div className="tabs" role="tablist"><button role="tab" aria-selected={tab === 'player'} onClick={() => setTab('player')}>{other ? other.kind === 'rival' ? w.teams.find(t => t.rosterId === other.id)?.name : other.kind === 'pick' ? other.pick.n : other.bio.name : w.players[sel.id]?.name ?? 'Player'}</button><button role="tab" aria-selected={tab === 'ask'} onClick={() => setTab('ask')}><Icon n="ask" size={18} />Claude{busy && <i className="spin tiny" />}</button></div>
      {tab === 'player' ? other ? <div className="dock-body" key={g.shown}>{other.kind === 'rival' ? <RivalSheet id={other.id} /> : other.kind === 'pick' ? <PickSheet key={other.format} pick={other.pick} format={other.format} at={other.at} /> : <CollegeSheet b={other.bio} />}</div> : w.players[sel.id] && <div className="dock-body" key={sel.id}><PlayerSheet key={`${sel.id}${sel.vs ?? ''}`} id={sel.id} vs={sel.vs} /></div> : <Ask />}
    </aside>
    {toast && !dialog && <div className={`toast ${picks.length ? 'above' : ''}`} role="status"><span>{toast}</span><button onClick={undo}>Undo</button></div>}
    {dialog && <Sheet wide={dialog.kind === 'compare'} label={dialog.kind === 'compare' ? 'Compare players' : dialog.kind === 'slot' ? 'Change player' : dialog.kind === 'menu' ? 'League' : dialog.kind === 'connect' ? 'Connect a league' : 'Claude'} onClose={() => { waiting.current = ''; close(); }}>
      {dialog.kind === 'compare' ? <Compare /> : dialog.kind === 'connect' ? <div className="form"><h2>{w.source === 'demo' ? 'Connect your league' : 'Your leagues'}</h2>
        {__ARTIFACT__ ? <><p>This copy runs inside Claude, which does not let pages load live data from Sleeper, so it can only show the sample team.</p><p>In the full app, you type your Sleeper username here and pick your league. There is no password or other setup.</p></>
          : <Connect name={saved('fm.user')} now={w.source === 'live' ? w.league.id : undefined} onLeague={(...a) => a[1].league_id === w.league.id ? close() : onLeague(...a)} onName={n => save('fm.user', n)} />}</div> : dialog.kind === 'slot' ? <SlotSheet i={dialog.i} /> : dialog.kind === 'claude' ? <ClaudeSheet brain={brain} onKey={(k, r) => { onKey(k, r); if (!waiting.current) close(); }} />
        : <div className="menu"><h2>{w.league.name}</h2><p className="hint">{sport.label}, week {w.week}, {w.league.scoringLabel} scoring. {w.source === 'demo' ? 'Made-up teams with real players and real numbers. ' : ''}{w.frozen ? 'Saved' : 'Updated'} {new Date(w.asOf).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}.</p>
          {w.source === 'demo' && <><h3>Sport</h3><div className="pills">{kinds.map(k => <button key={k} aria-pressed={k === w.sport} onClick={() => k === w.sport ? close() : onDemo(k)}>{SPORTS[k].label}</button>)}</div></>}
          <ul className="rows">{!w.frozen && <li className="row"><button className="body" onClick={refresh}><span className="who"><b>Refresh numbers</b></span></button></li>}
            <li className="row"><button className="body" onClick={() => open({ kind: 'connect' })}><span className="who"><b>{w.source === 'demo' ? 'Connect my league' : 'Switch league'}</b></span><Icon n="right" size={18} /></button></li>
            {w.source === 'live' && <li className="row"><button className="body" onClick={leave}><span className="who"><b>Disconnect</b><span className="meta">Forgets your username and league on this computer</span></span></button></li>}
            <li className="row"><button className="body" onClick={() => open({ kind: 'claude' })}><span className="who"><b>Claude</b><span className="meta">{brain ? 'Connected' : 'Not connected'}</span></span><Icon n="right" size={18} /></button></li></ul></div>}
    </Sheet>}
  </div></GameCtx.Provider>;
}
