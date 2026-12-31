import { useEffect, useMemo, useRef, useState } from 'react';
import type { Player, World } from '../types';
import { SPORTS, slotName, accepts } from '../sports';
import { ord } from '../engine';
import { curve, plain, type DraftFile, type Format } from '../draft';
import { drafts } from '../models';
import { market, type Market, type Shape } from '../market';
import { get } from '../sleeper';
import { advise, botPick, goneBy, needs, slotAt, type Advice, type Cand } from '../room';
import { Face, Icon, Pills, Reasons, pct } from './bits';

/** What the room needs to know about a league. It works without one loaded, since a league has no players before its draft. */
export interface RoomLeague { id: string; name: string; slots: string[]; bench: number; rec: number; teams: number; type: number; season: number; userId?: string; me?: number }
interface Taken { no: number; id: string; name: string; pos: string; team: string; kept?: boolean }
interface Plan { live?: string; title: string; teams: number; rounds: number; type: string; reversal?: number; slots: string[]; bench: number; rec: number; sf: boolean; format: Format; season: number; seat: number; rookies?: boolean; names: Record<number, string>; /** Seat that owns each traded pick, by overall number. */ moved: Record<number, number> }
interface RawDraft { draft_id: string; type: string; status: string; season: string; league_id?: string | null; settings: Record<string, number>; metadata: { name?: string; scoring_type?: string } | null; draft_order: Record<string, number> | null; slot_to_roster_id: Record<string, number> | null }
interface RawPick { pick_no: number; draft_slot: number; player_id: string; is_keeper?: boolean | null; metadata: { first_name: string; last_name: string; position: string; team?: string } }
const V1 = 'https://api.sleeper.app/v1';
export const draftId = (t: string) => /draft\/nfl\/(\d{6,})/.exec(t)?.[1] ?? /^\s*(\d{15,})\s*$/.exec(t)?.[1];
/** Sleeper's servers can hand out a saved copy that is minutes old. A new address each time gets the current one. */
const fresh = <T,>(path: string) => get<T>(`${V1}/draft/${path}?t=${Date.now()}`);
const NFL = { sport: 'nfl' } as World;
const face = (c: { id: string; name: string; pos: string; team: string }) => ({ ...c, elig: [c.pos], games: 0, proj: 0, projSource: 'none', hist: [], future: [] }) as Player;
const SLOTS: [string, string][] = [['slots_qb', 'QB'], ['slots_rb', 'RB'], ['slots_wr', 'WR'], ['slots_te', 'TE'], ['slots_wr_rb', 'WRRB_FLEX'], ['slots_wr_te', 'REC_FLEX'], ['slots_flex', 'FLEX'], ['slots_super_flex', 'SUPER_FLEX'], ['slots_k', 'K'], ['slots_def', 'DEF']];

async function readDraft(id: string, user?: string): Promise<Plan> {
  const d = await fresh<RawDraft | null>(id).catch(() => null);
  if (!d) throw new Error('Sleeper has no draft at that link. Copy it again from the draft page.');
  if (d.type === 'auction') throw new Error('That is an auction. The draft room only covers snake and straight drafts.');
  const s = d.settings, slots = SLOTS.flatMap(([k, n]) => Array<string>(s[k] ?? 0).fill(n)), kind = d.metadata?.scoring_type ?? 'ppr', rosters = d.slot_to_roster_id ?? {}, seatOf = new Map(Object.entries(rosters).map(([k, v]) => [v, +k]));
  const [users, traded] = await Promise.all([d.league_id ? get<{ user_id: string; display_name: string; metadata?: { team_name?: string } | null }[]>(`${V1}/league/${d.league_id}/users`).catch(() => []) : [], fresh<{ round: number; roster_id: number; owner_id: number }[]>(`${id}/traded_picks`).catch(() => [])]);
  const names: Record<number, string> = {}; for (const u of users) { const k = d.draft_order?.[u.user_id]; if (k) names[k] = u.metadata?.team_name || u.display_name; }
  const moved: Record<number, number> = {}, shape = { teams: s.teams, reversal: s.reversal_round, type: d.type };
  for (const t of traded) { const from = seatOf.get(t.roster_id), to = seatOf.get(t.owner_id); if (from && to && from !== to) for (let k = 1; k <= s.teams; k++) { const no = (t.round - 1) * s.teams + k; if (slotAt(no, shape) === from) moved[no] = to; } }
  return { live: id, title: d.metadata?.name || 'Your draft', teams: s.teams, rounds: s.rounds, type: d.type, reversal: s.reversal_round, slots, bench: s.slots_bn ?? Math.max(0, s.rounds - slots.length), rec: /half/.test(kind) ? .5 : /std/.test(kind) ? 0 : 1, sf: slots.includes('SUPER_FLEX') || (s.slots_qb ?? 1) > 1 || /2qb/.test(kind), format: /dynasty/.test(kind) ? 'd' : 'r', season: +d.season, seat: (user && d.draft_order?.[user]) || 0, rookies: s.player_type === 1, names, moved };
}
const fromLeague = (l: RoomLeague, seat: number): Plan => ({ title: 'Practice draft', teams: l.teams, rounds: l.slots.length + l.bench, type: 'snake', slots: l.slots, bench: l.bench, rec: l.rec, sf: l.slots.includes('SUPER_FLEX') || l.slots.filter(x => x === 'QB').length > 1, format: (['r', 'k', 'd'] as const)[l.type] ?? 'r', season: l.season, seat, names: {}, moved: {} });
/** A practice draft stays put while you look at another page. */
let parked: { league?: string; plan: Plan; picks: Taken[] } | undefined;

export function Room({ league, draft, onBack }: { league?: RoomLeague; /** A draft to open right away. */ draft?: string; onBack?: () => void }) {
  const old = !draft && parked && parked.league === league?.id ? parked : undefined, [plan, setPlan] = useState<Plan | undefined>(old?.plan), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [first] = useState(old?.picks ?? []);
  const follow = async (id: string) => { setBusy(true); setErr(''); try { setPlan(await readDraft(id, league?.userId)); } catch (e) { setErr(e instanceof TypeError ? 'Could not reach Sleeper. Check your internet connection.' : (e as Error).message); } setBusy(false); };
  useEffect(() => { if (draft) void follow(draft); }, [draft]);
  const leave = () => { parked = undefined; setPlan(undefined); };
  return plan ? <Board key={plan.live ?? 'practice'} plan={plan} first={plan.live ? [] : first} setSeat={seat => setPlan({ ...plan, seat })} reload={() => { if (plan.live) readDraft(plan.live, league?.userId).then(p => setPlan(o => o && { ...p, seat: p.seat || o.seat }), () => { /* keep what we have */ }); }} park={picks => { parked = { league: league?.id, plan, picks }; }} leave={leave} /> : <Lobby league={league} busy={busy} err={err} follow={follow} practice={p => { parked = undefined; first.length = 0; setPlan(p); }} onBack={onBack} />;
}

function Lobby({ league, busy, err, follow, practice, onBack }: { league?: RoomLeague; busy: boolean; err: string; follow: (id: string) => void; practice: (p: Plan) => void; onBack?: () => void }) {
  const [text, setText] = useState(''), [seat, setSeat] = useState(0), [bad, setBad] = useState(''), [list, setList] = useState<RawDraft[]>([]), [teams, setTeams] = useState(12), [sf, setSf] = useState(false);
  const base: RoomLeague = league ?? { id: '', name: '', slots: ['QB', 'RB', 'RB', 'WR', 'WR', 'TE', ...(sf ? ['SUPER_FLEX'] : ['FLEX', 'FLEX']), 'K', 'DEF'], bench: 6, rec: 1, teams, type: 0, season: new Date().getFullYear() + (new Date().getMonth() > 8 ? 1 : 0) };
  // Drafts that are open or coming up for this person, so there is usually nothing to paste.
  useEffect(() => { if (__ARTIFACT__ || !league?.userId) return; let on = true; void Promise.all([league.season - 1, league.season].map(y => get<RawDraft[]>(`${V1}/user/${league.userId}/drafts/nfl/${y}`).catch(() => []))).then(x => on && setList(x.flat().filter(d => d.status !== 'complete' && d.type !== 'auction'))); return () => { on = false; }; }, [league?.userId]);
  return <div className="pane lobby"><div className="head"><div><h1>Draft room</h1><p className="hint">Follows your draft pick by pick and tells you who to take, based on who is left and what your team still needs.</p></div>{onBack && <button className="small" onClick={onBack}>Back</button>}</div>
    <div className="two">
      <section className="card"><h2>Follow a real draft</h2>
        {__ARTIFACT__ ? <p>This copy runs inside Claude and cannot reach Sleeper, so live drafts only work in the full app. The practice draft works here.</p> : <>
          {list.length > 0 && <ul className="rows flat">{list.map(d => <li className="row" key={d.draft_id}><button className="body" onClick={() => follow(d.draft_id)}><span className="who"><b>{d.metadata?.name || 'Your draft'}</b><span className="meta">{d.season}, {d.settings.teams} teams{d.status === 'drafting' ? '' : ', not started'}</span></span>{d.status === 'drafting' ? <span className="tag live">Drafting now</span> : <Icon n="right" size={18} />}</button></li>)}</ul>}
          <form onSubmit={e => { e.preventDefault(); const id = draftId(text); if (id) { setBad(''); follow(id); } else setBad('That does not look like a Sleeper draft link.'); }}><label htmlFor="draftlink">{list.length ? 'Or paste a draft link' : 'Paste your Sleeper draft link'}</label>
            <div className="join"><input id="draftlink" value={text} onChange={e => setText(e.target.value)} placeholder="sleeper.com/draft/nfl/…" autoComplete="off" spellCheck={false} /><button className="main" disabled={busy || !text.trim()}>{busy ? 'Opening…' : 'Open'}</button></div></form>
          {(bad || err) && <p className="err" role="alert">{bad || err}</p>}
          <p className="hint">Works with league drafts and Sleeper mock drafts. You still make each pick in Sleeper.</p></>}</section>
      <section className="card"><h2>Practice</h2><p>Draft against {base.teams - 1} computer teams{league ? <> with {league.name}’s roster spots</> : ''}. They pick close to where players really go.</p>
        <div className="filters">{!league && <><label className="cmp">Teams <select value={teams} onChange={e => { setTeams(+e.target.value); setSeat(0); }}>{[8, 10, 12, 14].map(n => <option key={n}>{n}</option>)}</select></label><label className="check"><input type="checkbox" checked={sf} onChange={e => setSf(e.target.checked)} />Superflex</label></>}
          <label className="cmp">Your spot <select value={seat} onChange={e => setSeat(+e.target.value)}><option value={0}>Random</option>{Array.from({ length: base.teams }, (_, i) => <option key={i} value={i + 1}>{ord(i + 1)}</option>)}</select></label></div>
        <button className="main" onClick={() => practice(fromLeague(base, seat || 1 + Math.floor(Math.random() * base.teams)))}>Start practice draft</button></section></div>
    <p className="fair"><b>How far to trust this.</b> Replayed on drafts from 2020 to 2026, teams that followed these suggestions won about as often as teams that carefully followed average draft position: half a point more of their weekly matchups, better in 4 of 7 seasons. It keeps you from bad picks and open spots. It is not a secret edge.</p></div>;
}

const gauss = () => Math.sqrt(-2 * Math.log(Math.random() || 1e-9)) * Math.cos(6.283185 * Math.random());
function Board({ plan, first, setSeat, reload, park, leave }: { /** Reads the draft's setup again, since the order is often set just before it starts. */ reload: () => void; plan: Plan; first: Taken[]; setSeat: (n: number) => void; park: (p: Taken[]) => void; leave: () => void }) {
  const [m, setM] = useState<Market>(), [file, setFile] = useState<DraftFile>(), [err, setErr] = useState(''), [picks, setPicks] = useState<Taken[]>(first), [lost, setLost] = useState(false), [tab, setTab] = useState<'pick' | 'board'>('pick'), [pos, setPos] = useState(''), [q, setQ] = useState('');
  const shape: Shape = { teams: plan.teams, sf: plan.sf, rec: plan.rec, season: plan.season }, total = plan.teams * plan.rounds, { live, seat } = plan;
  useEffect(() => { let on = true; Promise.all([market(shape), drafts()]).then(([a, b]) => { if (on) { setM(a); setFile(b); } }, e => on && setErr((e as Error).message)); return () => { on = false; }; }, []);
  // Live: ask Sleeper for the picks every three seconds until the draft ends.
  useEffect(() => { if (!live) return; let on = true, t = 0, idle = 0; const look = async () => {
    try { const raw = await fresh<RawPick[]>(`${live}/picks`); if (!on) return; if (!raw.length && ++idle % 4 === 0) reload(); setLost(false); setPicks(old => raw.length === old.length && raw.at(-1)?.player_id === old.at(-1)?.id ? old : raw.map(p => ({ no: p.pick_no, id: p.player_id, name: `${p.metadata.first_name} ${p.metadata.last_name}`, pos: p.metadata.position, team: p.metadata.team ?? '', kept: !!p.is_keeper }))); if (raw.length >= total) return; } catch { if (on) setLost(true); }
    if (on) t = window.setTimeout(look, 3000); }; void look(); return () => { on = false; clearTimeout(t); }; }, [live]);

  const owner = (no: number) => plan.moved[no] ?? slotAt(no, plan), need = useMemo(() => needs(plan.slots, plan.bench), [plan]), year = file ? Math.max(...Object.keys(file.curves).map(Number)) : 0, value = (s: number) => file ? s > 220 ? 0 : curve(file, year, plan.format, s) : 0;
  const pool = useMemo<Cand[]>(() => !m ? [] : Object.entries(m.adp).filter(([, a]) => !plan.rookies || a.exp === 0).map(([id, a]) => { const e = plan.format === 'd' ? m.expert[a.pos + plain(a.name)] : undefined; return { id, name: a.name, pos: a.pos, team: a.team, adp: plan.format === 'd' ? a.dyn : a.one, rank: e }; }).filter(c => c.adp < 900).sort((a, b) => a.adp - b.adp).map((c, i) => plan.rookies ? { ...c, adp: i + 1, rank: undefined } : c), [m, plan.format]);
  const gone = useMemo(() => new Set(picks.map(p => p.id)), [picks]), left = useMemo(() => pool.filter(c => !gone.has(c.id)), [pool, gone]), filled = useMemo(() => new Set(picks.map(p => p.no)), [picks]);
  let now = 1; while (filled.has(now)) now++; const over = now > total, on = over ? 0 : owner(now);
  const squad = (s: number) => picks.filter(p => owner(p.no) === s).sort((a, b) => a.no - b.no), cand = (p: Taken): Cand => pool.find(c => c.id === p.id) ?? { ...p, adp: 250 };
  const mine = useMemo(() => squad(seat), [picks, seat]), ahead = useMemo(() => Array.from({ length: total }, (_, i) => i + 1).filter(n => !filled.has(n) && owner(n) === seat), [picks, seat]), next = ahead[0], after = ahead[1], my = !over && on === seat;
  const tips = useMemo(() => !file || !next ? [] : advise(left, mine.map(cand), need, next, after ?? next + plan.teams, ahead.length, value).filter(a => my || goneBy(a.p.adp, now, next) < .8), [left, mine, file, next, my]);
  const take = (c: Cand) => { const list = [...picks, { no: now, id: c.id, name: c.name, pos: c.pos, team: c.team }]; setPicks(list); setQ(''); };
  // Practice: the other teams pick until it is your turn.
  const spin = useRef<Map<string, number>>(new Map());
  useEffect(() => { if (live || !pool.length) return; park(picks); if (over || my) return; const t = setTimeout(() => {
    const c = botPick(left.slice(0, 90), squad(on).map(cand), need, plan.rounds - squad(on).length, x => { const k = `${on}/${x.id}`; if (!spin.current.has(k)) spin.current.set(k, x.adp + gauss() * Math.max(1.5, x.adp * .13)); return spin.current.get(k)!; }) ?? left[0]; if (c) take(c); }, 70); return () => clearTimeout(t); }, [picks, pool, my]);
  const back = () => { const i = picks.map(p => owner(p.no)).lastIndexOf(seat); if (i >= 0) setPicks(picks.slice(0, i)); };

  if (err) return <div className="pane"><p className="err">{err}</p><button className="small" onClick={leave}>Back</button></div>;
  if (!m || !file) return <div className="pane"><h1>Draft room</h1><p className="hint">Loading where players are being drafted</p></div>;
  if (!pool.length) return <div className="pane"><h1>{plan.title}</h1><p>{plan.rookies ? 'This is a rookie draft, and the new rookies have no draft positions yet. They appear after the NFL draft in April.' : 'No draft positions are out for this season yet.'}</p><button className="small" onClick={leave}>Back</button></div>;
  const name = (s: number) => s === seat ? 'You' : plan.names[s] ?? `Team ${s}`, round = Math.ceil(now / plan.teams), wait = next ? Array.from({ length: next - now }, (_, i) => now + i).filter(n => !filled.has(n)).length : 0, top = tips[0];
  const seats = lineup(plan.slots, mine), rest = mine.filter(p => !seats.includes(p)), shown = left.filter(c => (!pos || c.pos === pos) && (!q || c.name.toLowerCase().includes(q.toLowerCase()))).slice(0, 60);
  const strength = Array.from({ length: plan.teams }, (_, i) => { const l = squad(i + 1), st = lineup(plan.slots, l); return l.reduce((t, p) => { const c = cand(p); return t + value(c.rank ?? c.adp) * (st.includes(p) ? 1 : .3); }, 0); });
  const picker = (c: Cand, big?: boolean) => my && !live ? <button className={`${big ? 'main' : 'small'}`} onClick={() => take(c)}>Draft</button> : null;
  return <div className="room">
    <div className={`clock ${my ? 'mine-now' : ''}`}><div><small>{plan.title}{live && !over && <> <span className="tag live">Live</span></>}</small>
      <h1 aria-live="polite">{over ? 'Draft finished' : my ? 'You’re up' : next ? `You’re up in ${wait === 1 ? '1 pick' : `${wait} picks`}` : 'Your picks are done'}</h1>
      <p>{over ? `Your team ranks ${ord(1 + strength.filter(x => x > strength[seat - 1]).length)} of ${plan.teams} by draft value.` : `Round ${round}, pick ${(now - 1) % plan.teams + 1}${my ? '' : `. ${name(on)} on the clock`}${lost ? '. Sleeper is not answering, still trying' : ''}`}</p></div>
      <ol className="recent" aria-label="Latest picks">{[...picks].sort((a, b) => b.no - a.no).filter(p => p.no < now).slice(0, 5).map(p => <li key={p.no}><Face p={face(p)} w={NFL} size={34} /><span><b>{p.name}</b><small>{p.pos}, {name(owner(p.no))}</small></span></li>)}</ol>
      <div className="btns">{!live && <button onClick={back} disabled={!mine.length}>Undo my pick</button>}<button onClick={leave}>{live ? 'Leave' : over ? 'Draft again' : 'End practice'}</button></div></div>
    {!seat ? <div className="pane"><h2>Which spot are you drafting from?</h2><div className="pills">{Array.from({ length: plan.teams }, (_, i) => <button key={i} onClick={() => setSeat(i + 1)}>{plan.names[i + 1] ?? ord(i + 1)}</button>)}</div></div> : <div className="room-grid"><div className="room-main">
      <Pills label="Show" value={tab} onChange={setTab} options={[['pick', 'Suggestions'], ['board', 'Full board']]} />
      {tab === 'board' ? <Grid plan={plan} picks={picks} owner={owner} name={name} now={now} /> : <>
        {top && <section><div className="head"><h2>{my ? 'Take' : `Likely there for you at pick ${next}`}</h2></div>
          <div className="topick"><div className="shot" style={{ background: 'var(--field)' }}><Face p={face(top.p)} w={NFL} cut size={128} /></div><div><small>{top.p.pos}, {top.p.team || 'free agent'}</small><h2>{top.p.name}</h2><Reasons list={why(top, plan, mine, after)} /></div>{picker(top.p, true)}</div>
          <ul className="alts">{tips.filter(a => a !== top).slice(0, 4).map(a => <li key={a.p.id}><Face p={face(a.p)} w={NFL} size={42} /><div><b>{a.p.name}</b><small>{a.p.pos}, {a.p.team}</small><p>{why(a, plan, mine, after)[0]?.text}</p></div>{picker(a.p)}</li>)}</ul></section>}
        {!over && <section><div className="head"><h2>Best left</h2><label className="search"><input id="find" type="search" placeholder="Find a player" aria-label="Find a player" value={q} onChange={e => setQ(e.target.value)} /></label></div>
          <Pills label="Position" value={pos} onChange={setPos} options={[['', 'All'], ...[...new Set(plan.slots.flatMap(s => accepts(SPORTS.nfl, s)))].filter(p => pool.some(c => c.pos === p)).map(p => [p, p] as [string, string])]} />
          <div className="tablebox"><table className="left"><thead><tr><th>Player</th><th title="Average draft position">Usually goes</th>{plan.format === 'd' && <th>Expert rank</th>}<th>{after || !my ? `There at pick ${my ? after : next}` : ''}</th><th /></tr></thead><tbody>{shown.map(c => <tr key={c.id}><td><span className="cell"><Face p={face(c)} w={NFL} size={34} /><span className="who"><b>{c.name}</b><span className="meta"><b>{c.pos}</b> {c.team}</span></span></span></td><td>{Math.round(c.adp)}</td>{plan.format === 'd' && <td>{c.rank ?? '–'}</td>}<td>{(my ? after : next) ? pct(1 - goneBy(c.adp, now, my ? after : next)) : ''}</td><td>{picker(c)}</td></tr>)}</tbody></table></div></section>}
        {over && <section><h2>Your picks</h2><ul className="alts">{mine.map(p => <li key={p.no}><Face p={face(p)} w={NFL} size={42} /><div><b>{p.name}</b><small>{p.pos}, {p.team}</small><p>Pick {p.no}, usually goes {cand(p).adp >= 250 ? 'undrafted' : Math.round(cand(p).adp)}</p></div></li>)}</ul></section>}</>}
    </div>
    <aside className="room-side"><h2>Your team</h2><ul className="seats">{plan.slots.map((s, i) => { const p = seats[i]; return <li key={i} className={p ? '' : 'open'}><span className="slot">{slotName(SPORTS.nfl, s)}</span>{p ? <><Face p={face(p)} w={NFL} size={30} /><b>{p.name}</b></> : <i>Open</i>}</li>; })}{rest.map(p => <li key={p.no}><span className="slot">Bench</span><Face p={face(p)} w={NFL} size={30} /><b>{p.name}</b></li>)}{Array.from({ length: Math.max(0, plan.bench - rest.length) }, (_, i) => <li key={`b${i}`} className="open"><span className="slot">Bench</span><i>Open</i></li>)}</ul>
      <p className="hint">{plan.format === 'd' ? 'Suggestions use FantasyPros dynasty expert rankings, which did better than draft position in our tests.' : `Suggestions use where players go in Sleeper drafts for ${plan.season}, which did best in our tests of one-season leagues.`}{plan.season > new Date().getFullYear() ? ' It is early, so expect these to move a lot by August.' : ''}</p></aside></div>}
  </div>;
}
/** Seats picks in the starting spots, tightest spots first. */
function lineup(slots: string[], mine: Taken[]): (Taken | undefined)[] {
  const out: (Taken | undefined)[] = slots.map(() => undefined), used = new Set<Taken>();
  for (const i of slots.map((_, i) => i).sort((a, b) => accepts(SPORTS.nfl, slots[a]).length - accepts(SPORTS.nfl, slots[b]).length)) { const p = mine.find(x => !used.has(x) && accepts(SPORTS.nfl, slots[i]).includes(x.pos)); if (p) { out[i] = p; used.add(p); } }
  return out;
}
function why(a: Advice, plan: Plan, mine: Taken[], after?: number): { for: boolean; text: string }[] {
  const out: { for: boolean; text: string }[] = [], { p } = a, n = plan.slots.filter(s => s === p.pos).length, have = mine.filter(x => x.pos === p.pos).length;
  const big = Math.max(4, p.adp * .15);
  if (a.fell >= big) out.push({ for: true, text: `Usually goes around pick ${Math.round(p.adp)}, so they have slipped ${Math.round(a.fell)} spots.` });
  out.push(a.fill === 'start' ? { for: true, text: n > 1 ? `Would start at ${p.pos}. You have ${have} of ${n}.` : `Fills your ${p.pos} spot.` } : a.fill === 'flex' ? { for: true, text: `Would start in your flex spot.` } : { for: true, text: `Adds depth at ${p.pos} behind ${have} you already have.` });
  if (after) { if (a.gone > .65) out.push({ for: true, text: `${pct(a.gone)} chance of being gone by your next pick, number ${after}.` }); else if (a.gone < .35) out.push({ for: false, text: `Has a ${pct(1 - a.gone)} chance of lasting to your next pick, so you could wait.` }); }
  if (a.next && a.next.adp - p.adp > 12) out.push({ for: true, text: `The next ${p.pos} likely left after that is ${a.next.name}, who goes about ${Math.round(a.next.adp - p.adp)} picks later.` });
  if (a.fell <= -big) out.push({ for: false, text: `Early. They usually go around pick ${Math.round(p.adp)}.` });
  return out;
}
function Grid({ plan, picks, owner, name, now }: { plan: Plan; picks: Taken[]; owner: (n: number) => number; name: (s: number) => string; now: number }) {
  const by = new Map(picks.map(p => [p.no, p])), at = new Map<string, number>();
  for (let no = 1; no <= plan.teams * plan.rounds; no++) at.set(`${Math.ceil(no / plan.teams)}/${slotAt(no, plan)}`, no);
  return <div className="scroll"><table className="board" style={{ minWidth: 34 + plan.teams * 72 }}><thead><tr><th />{Array.from({ length: plan.teams }, (_, i) => <th key={i} className={i + 1 === plan.seat ? 'me' : ''}>{name(i + 1)}</th>)}</tr></thead><tbody>{Array.from({ length: plan.rounds }, (_, r) => <tr key={r}><th>{r + 1}</th>{Array.from({ length: plan.teams }, (_, i) => { const no = at.get(`${r + 1}/${i + 1}`)!, p = by.get(no), o = owner(no); return <td key={i} className={`${o === plan.seat ? 'me' : ''} ${no === now ? 'now' : ''} p-${p?.pos ?? 'none'}`}>{p ? <><b>{p.name.split(' ').slice(1).join(' ')}</b><small>{p.pos}{p.kept ? ', kept' : ''}</small></> : <small>{o !== i + 1 ? `to ${name(o)}` : no}</small>}</td>; })}</tr>)}</tbody></table></div>;
}
