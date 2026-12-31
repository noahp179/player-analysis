import { useEffect, useRef, useState } from 'react';
import type { SportKey } from '../types';
import { SPORTS } from '../sports';
import { lookup, type Lookup, type RawLeague } from '../sleeper';
import { Icon } from './bits';

export type OnLeague = (sport: SportKey, league: RawLeague, userId: string) => void;

/** Everything needed to connect a league: one box, then one click. */
export function Connect({ name: name0, now, onLeague, onName, onDraft }: { name: string; onDraft?: (id: string) => void; now?: string; onLeague: OnLeague; onName: (n: string) => void }) {
  const [text, setText] = useState(name0), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [got, setGot] = useState<Lookup>(), turn = useRef(0);
  async function find(q: string, auto: boolean) {
    if (!q.trim()) return;
    const room = /draft\/nfl\/(\d{6,})/.exec(q)?.[1]; if (room && onDraft) return onDraft(room);
    const t = ++turn.current; setBusy(true); setErr(''); setGot(undefined);
    try {
      const r = await lookup(q); if (t !== turn.current) return;
      if (r.kind === 'leagues') { onName(q.trim().replace(/^@/, '')); const open = r.leagues.filter(ready); if (auto && r.leagues.length === 1 && open.length === 1) return onLeague(open[0].sport, open[0].league, r.user.user_id); }
      setGot(r);
    } catch (e) { if (t === turn.current) setErr(e instanceof TypeError ? 'Could not reach Sleeper. Check your internet connection and try again.' : (e as Error).message); }
    if (t === turn.current) setBusy(false);
  }
  // Someone who connected before sees their leagues right away.
  useEffect(() => { if (name0) void find(name0, false); return () => { turn.current++; }; }, []);
  return <div className="connect">
    <form onSubmit={e => { e.preventDefault(); void find(text, true); }}>
      <label htmlFor="user">Your Sleeper username</label>
      <div className="join"><input id="user" value={text} onChange={e => setText(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus /><button className="main" disabled={busy || !text.trim()}>{busy ? 'Looking…' : 'Find my leagues'}</button></div>
      <p className="hint">That’s all it needs, no password. You can also paste a link to your league or draft.</p>
    </form>
    <div aria-live="polite">
      {err && <p className="err">{err}</p>}
      {got?.kind === 'leagues' && (got.leagues.length ? <><h3>Pick a league</h3><ul className="rows">{got.leagues.map(({ sport, league: l }) => { const on = ready({ league: l }) || sport === 'nfl', wait = !ready({ league: l }); return <li className="row" key={l.league_id}><button className="body" disabled={!on} onClick={() => onLeague(sport, l, got.user.user_id)}><span className="who"><b>{l.name}</b><span className="meta">{SPORTS[sport].label}, {l.total_rosters} teams{wait ? l.status === 'drafting' ? ', drafting now' : ', not drafted yet' : +l.season > new Date().getFullYear() ? `, ${l.season}` : ''}</span></span>{l.league_id === now ? <span className="tag">Showing now</span> : wait && on ? <span className="tag">Open draft room</span> : on && <Icon n="right" size={18} />}</button></li>; })}</ul></>
        : <p>{got.user.display_name} has no leagues this season. If that is not you, check the username, or paste a link to your league.</p>)}
      {got?.kind === 'teams' && <><h3>Which team is yours in {got.found.league.name}?</h3><ul className="rows">{got.teams.map(t => <li className="row" key={t.userId}><button className="body" onClick={() => onLeague(got.found.sport, got.found.league, t.userId)}><span className="who"><b>{t.name}</b>{t.owner !== t.name && <span className="meta">{t.owner}</span>}</span><Icon n="right" size={18} /></button></li>)}</ul></>}
    </div>
  </div>;
}
export const ready = ({ league }: { league: RawLeague }) => !/^(pre_draft|drafting)$/.test(league.status);
