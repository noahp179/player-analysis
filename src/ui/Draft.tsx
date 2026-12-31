import { useEffect, useMemo, useState } from 'react';
import { NAME, TEST, grade, plain, type DraftFile, type Format, type Graded, type Pick } from '../draft';
import { drafts } from '../models';
import { loadDraft, type LeagueDraft } from '../sleeper';
import { useGame } from './game';
import { Face, Mug, Pills, n1 } from './bits';
import { Columns } from './Columns';
import { Table, type Col } from './Table';

export const Grade = ({ g }: { g?: string | null }) => g ? <span className={`grade g${g}`}>{g}</span> : <span className="dim">–</span>;
const RANK = (g?: string | null) => g ? 5 - 'ABCDF'.indexOf(g) : 0;
interface Row { key: string; name: string; pos: string; team: string; no: number; pick?: Pick; at?: number; g?: Graded; who?: string; id?: string; round?: number; kept?: boolean }
const Weeks = ({ p }: { p: Pick }) => { const hi = Math.max(25, ...p.w.map(x => x ?? 0)); return <svg className="bars" width={p.w.length * 6} height="30" aria-hidden>{p.w.map((x, i) => { const h = Math.max(1.5, 29 * Math.max(0, x ?? 0) / hi); return <rect key={i} x={i * 6} y={30 - h} width="4.500" height={h} rx="1" className={(x ?? 0) > p.b ? 'new' : ''} />; })}</svg>; };

export function useDrafts() {
  const [file, setFile] = useState<DraftFile>(), [err, setErr] = useState('');
  useEffect(() => { drafts().then(setFile, () => setErr('The draft history did not load. Reload to try again.')); }, []);
  return { file, err };
}

export function Draft() {
  const g = useGame(), { w } = g, { file, err } = useDrafts(), [mine, setMine] = useState<LeagueDraft | null>(), [bad, setBad] = useState(false);
  const [mode, setMode] = useState<'league' | 'all'>('league'), [who, setWho] = useState<'me' | 'all'>('me'), [f, setF] = useState<Format>('r'), [year, setYear] = useState(2026), [pos, setPos] = useState(''), [q, setQ] = useState('');
  useEffect(() => { if (w.source !== 'live') return setMine(null); let on = true; loadDraft(w).then(d => { if (on) { setMine(d); if (d) setF(d.format); } }, () => { if (on) { setBad(true); setMine(null); } }); return () => { on = false; }; }, [w.league.id]);
  const league = mode === 'league' && !!mine;
  const index = useMemo(() => new Map((file?.picks ?? []).map(p => [`${p.y}${p.p}${plain(p.n)}`, p])), [file]);
  const today = useMemo(() => new Map(Object.values(w.players).map(p => [p.pos + plain(p.name), p])), [w.players]);
  const rows = useMemo<Row[]>(() => {
    if (!file) return [];
    if (league && mine) return mine.picks.filter(p => who === 'all' || p.team === w.me).map(p => {
      const pick = index.get(`${mine.season}${p.pos}${plain(p.name)}`);
      return { key: `pick/${mine.season}/${p.no}`, name: p.name, pos: p.pos, team: w.players[p.id]?.team ?? pick?.t ?? '', no: p.no, round: p.round, pick, at: p.no, g: pick && grade(file, pick, f, p.no), who: w.teams.find(t => t.rosterId === p.team)?.name ?? 'Unknown', id: p.id, kept: p.kept };
    });
    const t = q.trim().toLowerCase();
    return file.picks.filter(p => p.f[f] && (t ? p.n.toLowerCase().includes(t) : p.y === year)).map(p => ({ key: `pick/${p.y}/${p.n}/${p.p}`, name: p.n, pos: p.p, team: t ? `${p.t}, ${p.y}` : p.t, no: p.f[f]![0], pick: p, g: grade(file, p, f) }));
  }, [file, league, mine, who, f, year, q, index, w]);
  if (err) return <div className="pane"><p className="err">{err}</p></div>;
  if (!file || mine === undefined) return <div className="pane"><h1>Past drafts</h1><p className="hint">Loading drafts</p></div>;
  const list = rows.filter(r => !pos || r.pos === pos), done = rows.filter(r => r.g?.result), good = done.filter(r => 'AB'.includes(r.g!.result!)).length, has = (k: Format) => file.picks.some(p => p.f[k] && (league ? p.y === mine!.season : q ? true : p.y === year));
  const cols: Col<Row>[] = [
    { key: 'no', label: 'Pick', by: r => -r.no, show: r => <>{Math.round(r.no)}{r.round && <span className="dim"> Rd {r.round}</span>}{r.kept && <span className="tag">Kept</span>}</> },
    { key: 'day', label: 'Draft day', by: r => RANK(r.g?.day), tip: 'Uses only what was known before the season, against other players drafted that year', show: r => <Grade g={r.g?.day} /> },
    { key: 'res', label: 'Result', by: r => RANK(r.g?.result), tip: 'What the pick returned, next to others taken at about the same spot', show: r => <Grade g={r.g?.result} /> },
    { key: 'exp', label: 'Expected', by: r => r.g?.exp ?? -1, tip: 'Points above a free pickup', show: r => r.g ? r.g.exp : <span className="dim">–</span> },
    { key: 'got', label: 'Got', by: r => r.g?.got ?? -1, tip: 'Points above a free pickup', show: r => r.g?.got ?? <span className="dim">–</span> },
    { key: 'wks', label: 'Every week', show: r => r.pick ? <Weeks p={r.pick} /> : <span className="dim">Not graded</span> },
    ...(league && who === 'all' ? [{ key: 'by', label: 'Drafted by', show: (r: Row) => r.who }] : []),
  ];
  const open = (r: Row) => r.pick ? g.draftPick({ key: r.key, pick: r.pick, format: f, at: r.at }) : r.id && w.players[r.id] && g.player(w.players[r.id]);
  return <div className="pane"><div className="head"><div><h1>Past drafts</h1><p className="hint">{league ? `${done.length ? `${good} of ${done.length} graded picks ${who === 'me' ? 'you made ' : ''}ended with an A or B result.` : 'Results come in as the season is played.'} Kickers, defenses and players most drafts skipped are not graded.` : 'Every drafted player since 2014, graded two ways.'}</p></div>
    {!league && <label className="search"><input id="find" type="search" placeholder="Find a player in any year" aria-label="Find a player in any year" value={q} onChange={e => setQ(e.target.value)} /></label>}</div>
    {bad && <p className="hint">Sleeper did not send your league’s draft, so this shows past drafts only.</p>}
    <p className="fair"><b>How far to trust this.</b> {TEST[f]}</p>
    <div className="filters">{mine && <Pills label="Which draft" value={mode} onChange={setMode} options={[['league', 'Your league'], ['all', 'Since 2014']]} />}{league && <Pills label="Whose picks" value={who} onChange={setWho} options={[['me', 'Your picks'], ['all', 'Everyone']]} />}
      {!league && <label className="cmp">Season <select value={year} onChange={e => { setYear(+e.target.value); setQ(''); }}>{[...new Set(file.picks.map(p => p.y))].sort((a, b) => b - a).map(y => <option key={y}>{y}</option>)}</select></label>}
      <Pills label="League type" value={f} onChange={setF} options={(['r', 'k', 'd'] as const).filter(k => k === f || has(k)).map(k => [k, NAME[k]])} /><Pills label="Position" value={pos} onChange={setPos} options={[['', 'All'], ['QB', 'QB'], ['RB', 'RB'], ['WR', 'WR'], ['TE', 'TE']]} /></div>
    {list.length ? <Table key={`${league}`} rows={list} cols={cols} limit={200} id={r => r.key} cell={r => { const now = (r.id && w.players[r.id]) || today.get(r.pos + plain(r.name)); return <>{now ? <Face p={now} w={w} size={38} /> : <Mug name={r.name} color="var(--field)" size={38} />}<span className="who"><b>{r.name}</b><span className="meta"><b>{r.pos}</b>{r.team && ` · ${r.team}`}</span></span></>; }} pick={open} start="no" /> : <p className="hint">{q ? `No drafted player matches “${q}”.` : 'No picks to show here.'}</p>}
  </div>;
}

export function PickSheet({ pick: p, format, at: at0 }: { pick: Pick; format: Format; at?: number }) {
  const { file } = useDrafts(), g = useGame(), [f, setF] = useState(format), [at, setAt] = useState<string>(at0 ? String(at0) : ''), n = +at >= 1 && +at <= 200 ? +at : undefined;
  if (!file) return <div className="ps"><section><p className="hint">Loading</p></section></div>;
  const r = grade(file, p, f, n), played = p.w.filter((x): x is number => x != null), beat = played.filter(x => x > p.b).length, now = Object.values(g.w.players).find(x => plain(x.name) === plain(p.n) && x.pos === p.p), adp = p.f[f]?.[0];
  return <div className="ps">
    <header style={{ background: 'var(--field)' }}><div><small>{[p.p, p.t, p.age && `age ${p.age}`].filter(Boolean).join(' · ')}</small><h2>{p.n}</h2><small>{p.y} draft</small></div>{now && <Face p={now} w={g.w} cut size={138} />}</header>
    {r ? <><div className="figs grades"><div><Grade g={r.day} /><span>draft day</span></div><div><Grade g={r.result} /><span>{r.result ? 'result' : 'not finished'}</span></div><div><b>{Math.round(r.spot)}</b><span>{at0 && n === at0 ? 'your league’s pick' : n ? 'pick' : 'average pick'}</span></div></div>
      <section><p>Expected <b>{r.exp}</b> points above a free pickup{r.got != null ? <>, got <b>{r.got}</b></> : ''}. This spot normally returns about {Math.round(r.usual)}.{adp && n ? ` Most drafts took ${p.n.split(' ').slice(1).join(' ')} around pick ${Math.round(adp)}.` : ''}</p>
        <div className="filters tight"><label className="cmp">Regrade at pick <input type="number" min={1} max={200} value={at} placeholder={adp ? String(Math.round(adp)) : ''} onChange={e => setAt(e.target.value)} /></label></div></section></> : <section><p className="hint">No {NAME[f].toLowerCase()} grade for this pick.</p></section>}
    <section><Pills label="League type" value={f} onChange={setF} options={(['r', 'k', 'd'] as const).filter(k => p.f[k]).map(k => [k, NAME[k]])} /></section>
    <section><h3>Points each week</h3><Columns name="Points by week" hint={`Beat a free pickup in ${beat} of ${p.w.length} weeks`} items={p.w.map((x, i) => ({ label: String(i + 1), v: x, tip: `Week ${i + 1}: ${x == null ? 'did not play' : `${n1(x)} points`}`, soft: (x ?? 0) <= p.b }))} dash={p.b} dashLabel={`Free pickup, ${n1(p.b)} a week`} /></section>
    {f !== 'r' && <section><h3>Points above a free pickup, by season</h3><Columns name="Value by season" H={130} hint="Later seasons count a little less" items={p.v.slice(0, f === 'k' ? 2 : 3).map((v, i) => ({ label: String(p.y + i), v, tip: v == null ? `${p.y + i} has not been played` : `${p.y + i}: ${v} points` }))} /></section>}
    <section><p className="hint">{TEST[f]} Full PPR, 12 teams.</p></section>
  </div>;
}
