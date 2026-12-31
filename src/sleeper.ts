import type { Player, Rules, SportKey, Stats, Team, WeekLine, World } from './types';
import { SPORTS, isBench } from './sports';
import { mean, ord, score } from './engine';

const V1 = 'https://api.sleeper.app/v1', V2 = 'https://api.sleeper.com';

export async function get<T>(url: string): Promise<T> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Sleeper answered ${r.status}. Try again in a minute.`);
  return r.json() as Promise<T>;
}

/* Finished weeks never change much, so keep them on the device. */
const DB = 'fantasy-master', KEEP = 12 * 3600e3;
const store = (mode: IDBTransactionMode) => new Promise<IDBObjectStore>((ok, no) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore('c');
  r.onerror = () => no(r.error);
  r.onsuccess = () => ok(r.result.transaction('c', mode).objectStore('c'));
});
/** Outside a browser there is no IndexedDB, so a server keeps the most recent answers in memory. */
const memory = new Map<string, { at: number; v: Promise<unknown> }>();
export async function cached<T>(key: string, make: () => Promise<T>): Promise<T> {
  if (typeof indexedDB === 'undefined') {
    const hit = memory.get(key);
    if (hit && Date.now() - hit.at < KEEP) return hit.v as Promise<T>;
    const v = make();
    memory.delete(key); memory.set(key, { at: Date.now(), v });
    v.catch(() => memory.delete(key));
    if (memory.size > 90) memory.delete(memory.keys().next().value!);
    return v;
  }
  try {
    const s = await store('readonly');
    const hit = await new Promise<{ at: number; v: T } | undefined>((ok, no) => { const r = s.get(key); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    if (hit && Date.now() - hit.at < KEEP) return hit.v;
  } catch { /* no storage: fetch every time */ }
  const v = await make();
  try { (await store('readwrite')).put({ at: Date.now(), v }, key); } catch { /* same */ }
  return v;
}

interface RawPlayer { first_name: string; last_name: string; position: string; fantasy_positions: string[] | null; team: string | null; team_abbr?: string | null; injury_status: string | null; injury_body_part: string | null }
interface RawRow { player_id: string; week: number; team: string | null; opponent: string | null; game_id: string; date: string; stats: Stats; player: RawPlayer }
interface Row { id: string; team: string; opp: string; game: string; date: string; s: Stats; p: Pick<Player, 'name' | 'pos' | 'elig' | 'team' | 'injury' | 'injuryPart'> }

const about = (id: string, p: RawPlayer, team?: string | null): Row['p'] => ({
  name: `${p.first_name ?? ''} ${p.last_name ?? ''}`.trim() || id, pos: p.position ?? p.fantasy_positions?.[0] ?? '?',
  elig: p.fantasy_positions?.length ? p.fantasy_positions : [p.position], team: p.team_abbr ?? p.team ?? team ?? '',
  injury: p.injury_status ?? undefined, injuryPart: p.injury_body_part ?? undefined,
});
/** Basketball rows carry minutes but no games-played flag. */
const played = (s: Stats) => !!(s.gp || s.min);
const JUNK = /^(q\d_|h\d_|pos_rank|adp|pos_adp|idp_|gms_)/;
async function bulk(kind: 'stats' | 'projections', sport: SportKey, season: string, week: number, query: string): Promise<Row[]> {
  const rows = await get<RawRow[]>(`${V2}/${kind}/${sport}/${season}/${week}?season_type=regular${query ? '&' + query : ''}`);
  return (rows ?? []).filter(r => r.player && r.player.position !== 'TEAM' && Object.keys(r.stats ?? {}).length).map(r => ({
    id: r.player_id, team: r.player.team_abbr ?? r.team ?? '', opp: r.opponent ?? '', game: r.game_id, date: r.date,
    s: Object.fromEntries(Object.entries(r.stats).filter(([k, v]) => v && (query.includes('IDP') || !JUNK.test(k)))), p: about(r.player_id, r.player, r.team),
  }));
}

export interface SeasonState { week: number; season: string; season_type: string; display_week: number; previous_season?: string; league_create_season?: string }
export const seasonState = (sport: SportKey) => get<SeasonState | null>(`${V1}/state/${sport}`);

export interface RawLeague { league_id: string; name: string; sport?: SportKey; season: string; status: string; total_rosters: number; roster_positions: string[]; scoring_settings: Stats; settings: Record<string, number> }
export interface Found { sport: SportKey; league: RawLeague }
type RawUser = { user_id: string; display_name: string; metadata?: { team_name?: string } };
export type Lookup = { kind: 'leagues'; user: RawUser; leagues: Found[] } | { kind: 'teams'; found: Found; teams: { userId: string; name: string; owner: string }[] };

/** The league number in a Sleeper link, or a bare league number. */
export const leagueId = (text: string) => /leagues?\/(\d{6,})/.exec(text)?.[1] ?? /^\s*(\d{15,})\s*$/.exec(text)?.[1];

/** One box takes either a username, which finds leagues in every sport, or a pasted league link, which asks for your team. */
export async function lookup(text: string): Promise<Lookup> {
  const id = leagueId(text);
  if (id) {
    const league = await get<RawLeague | null>(`${V1}/league/${id}`).catch(() => null);
    if (!league) throw new Error('Sleeper has no league at that link. Copy it again from your league’s page.');
    const sport = league.sport ?? 'nfl';
    if (!(sport in SPORTS)) throw new Error(`${league.name} is a sport this app does not cover yet.`);
    const st = await seasonState(sport);
    if (st && +league.season < +st.season) throw new Error(`${league.name} at that link is the ${league.season} season. Copy the link to this season’s league.`);
    const [rosters, users] = await Promise.all([get<RawRoster[]>(`${V1}/league/${id}/rosters`), get<RawUser[]>(`${V1}/league/${id}/users`)]);
    const teams = rosters.flatMap(r => { const u = users.find(x => x.user_id === r.owner_id); return u ? [{ userId: u.user_id, name: u.metadata?.team_name || u.display_name, owner: u.display_name }] : []; });
    return { kind: 'teams', found: { sport, league }, teams };
  }
  const name = text.trim().replace(/^@/, '');
  const user = await get<RawUser | null>(`${V1}/user/${encodeURIComponent(name)}`);
  if (!user?.user_id) throw new Error(`No Sleeper account is called “${name}”. Check the spelling, or paste a link to your league instead.`);
  const all = await Promise.allSettled((Object.keys(SPORTS) as SportKey[]).map(async sport => {
    const st = await seasonState(sport);
    // Next season's leagues exist months before that season starts.
    const years = st ? [...new Set([st.season, sport === 'nfl' && st.league_create_season || st.season])] : [];
    return (await Promise.all(years.map(y => get<RawLeague[] | null>(`${V1}/user/${user.user_id}/leagues/${sport}/${y}`)))).flatMap(l => l ?? []).map(league => ({ sport, league }));
  }));
  const ok = all.filter(x => x.status === 'fulfilled');
  if (!ok.length) throw new Error('Sleeper is not answering right now. Try again in a minute.');
  return { kind: 'leagues', user, leagues: ok.flatMap(x => x.value) };
}
export const rulesOf = (l: RawLeague, sport: SportKey): Rules => ({ type: l.settings.type ?? 0, keepers: l.settings.max_keepers ?? 0, bench: l.roster_positions.filter(s => s === 'BN').length, start: l.settings.playoff_week_start || SPORTS[sport].demo.lastWeek - 2, playoffs: l.settings.playoff_teams || 4, round: l.settings.playoff_round_type ?? 0, reseed: l.settings.playoff_seed_type === 1, deadline: l.settings.trade_deadline ?? 0, median: !!l.settings.league_average_match });
export const readLeague = (id: string) => get<RawLeague>(`${V1}/league/${id}`);

type RawRoster = { roster_id: number; owner_id: string | null; co_owners?: string[] | null; players: string[] | null; starters: string[] | null; reserve: string[] | null; taxi?: string[] | null; settings: Record<string, number> };
type RawMatchup = { roster_id: number; matchup_id: number | null; starters: string[] | null; players: string[] | null; players_points?: Record<string, number> };

/** Everything about a sport's season that does not depend on a league. */
export async function loadBase(sportKey: SportKey, scoring: Stats, lastWeek: number, onStep: (s: string) => void, idp = false, leagueSeason?: string) {
  const sport = SPORTS[sportKey];
  const st = await seasonState(sportKey);
  // Football keeps working between seasons, on last season's results, for trades, keepers and the draft.
  const off = sportKey === 'nfl' && !!st && !!leagueSeason && (st.season_type !== 'regular' || !st.week || leagueSeason < st.season);
  if (!off && (!st || st.season_type === 'off' || st.season_type === 'pre' || !st.week)) throw new Error(`${sport.ready} is between seasons, so there is no week to plan. Pick another sport, or come back when it starts.`);
  const season = off ? leagueSeason! < st!.season || st!.season_type === 'post' ? leagueSeason! : st!.previous_season ?? String(+st!.season - 1) : st!.season, week = off ? 19 : st!.display_week || st!.week, query = idp ? '' : sport.query;
  onStep('Reading this season’s results');
  const past = Array.from({ length: week - 1 }, (_, i) => i + 1), ahead = [1, 2, 3].map(i => week + i).filter(x => x <= lastWeek);
  const [hist, cur, proj, sched, research, trending, ...fut] = await Promise.all([
    Promise.all(past.map(x => cached(`v2:${sportKey}:${season}:${x}:${query}`, () => bulk('stats', sportKey, season, x, query)))),
    off ? [] : bulk('stats', sportKey, season, week, query),
    off ? [] : bulk('projections', sportKey, season, week, query),
    get<{ week: number; date: string; status: string; game_id: string; home: string | { team?: string; abbr?: string }; away: string | { team?: string; abbr?: string } }[]>(`${V2}/schedule/${sportKey}/regular/${season}`).catch(() => []),
    get<Record<string, { owned: number; started: number }>>(`${V2}/players/${sportKey}/research/regular/${season}/${week}`).catch(() => ({} as Record<string, { owned: number; started: number }>)),
    get<{ player_id: string; count: number }[]>(`${V1}/players/${sportKey}/trending/add?lookback_hours=24&limit=100`).catch(() => []),
    ...ahead.map(x => bulk('projections', sportKey, season, x, query).catch(() => [] as Row[])),
  ]);
  onStep('Scoring every player your way');
  const code = (t: string | { team?: string; abbr?: string }) => typeof t === 'string' ? t : t?.abbr ?? t?.team ?? '';
  const teamCode = new Map<string, string>();
  for (const g of sched) for (const t of [g.home, g.away]) if (typeof t !== 'string' && t?.team) teamCode.set(t.team, t.abbr ?? t.team);
  const tc = (t: string) => teamCode.get(t) ?? t;
  const games = new Map<string, { opp: string; home: boolean; date: string; status: string }[]>();
  for (const g of sched) if (g.week === week) {
    const h = code(g.home), a = code(g.away);
    for (const [t, o, home] of [[h, a, true], [a, h, false]] as const) games.set(t, [...(games.get(t) ?? []), { opp: o, home, date: g.date, status: g.status }]);
  }

  const players: Record<string, Player> = {};
  const touch = (r: Row) => players[r.id] ??= { id: r.id, ...r.p, team: tc(r.p.team), games: 0, proj: 0, projSource: 'none', hist: [], future: [] };
  const addTo = (a: Stats, b: Stats) => { for (const k in b) a[k] = (a[k] ?? 0) + b[k]; };
  const allowed = new Map<string, { pts: number; games: Set<string> }>();
  // Newest rows first, so names, teams and injuries are current.
  for (const r of [...proj, ...cur, ...(off ? [...hist].reverse().flat() : [])]) touch(r);
  hist.forEach((rows, i) => {
    const lines = new Map<string, WeekLine>();
    for (const r of rows) {
      if (!played(r.s)) continue;
      const pts = score(r.s, scoring), p = touch(r);
      let l = lines.get(r.id);
      if (!l) { l = { w: i + 1, pts: 0, games: 0, opp: tc(r.opp), s: {} }; lines.set(r.id, l); p.hist.push(l); }
      else l.opp += `, ${tc(r.opp)}`;
      l.pts += pts; l.games++; addTo(l.s, r.s);
      if (r.opp) {
        const k = `${tc(r.opp)}|${p.pos}`, a = allowed.get(k) ?? { pts: 0, games: new Set<string>() };
        a.pts += pts; a.games.add(r.game); allowed.set(k, a);
      }
    }
    for (const l of lines.values()) l.pts = Math.round(l.pts * 100) / 100;
  });
  for (const r of proj) {
    const p = players[r.id];
    p.projStats ??= {}; addTo(p.projStats, r.s);
    p.proj += score(r.s, scoring); p.projSource = 'sleeper'; p.opp ??= tc(r.opp); p.date ??= r.date;
  }
  for (const r of cur) if (played(r.s)) players[r.id].actual = (players[r.id].actual ?? 0) + score(r.s, scoring);
  fut.forEach((rows, i) => { for (const r of rows as Row[]) {
    const p = players[r.id]; if (!p) continue;
    const last = p.future.at(-1), pts = score(r.s, scoring);
    if (last?.w === ahead[i]) last.pts += pts; else p.future.push({ w: ahead[i], pts });
  } });
  // Sleeper publishes no projections for some sports. Use recency-weighted points per game times games this week.
  const noProj = !proj.length;
  const trend = new Map((trending ?? []).map(t => [t.player_id, t.count]));
  for (const p of Object.values(players)) {
    const g = games.get(p.team) ?? [];
    p.games = g.length; p.home = g[0]?.home; p.opp = g.length ? g.map(x => x.opp).join(', ') : p.opp; p.date = (g.find(x => x.status !== 'complete') ?? g[0])?.date ?? p.date;
    if (g.length) p.status = g.every(x => x.status === 'complete') ? 'done' : g.length === 1 && g[0].status !== 'pre_game' ? 'live' : 'pre';
    if (noProj && p.hist.length) {
      const rec = p.hist.filter(h => h.w >= week - 8), wt = rec.map(h => h.w - week + 9);
      const active = rec.length && p.hist.at(-1)!.w >= week - 3;
      const per = active ? rec.reduce((t, h, i) => t + h.pts / h.games * wt[i], 0) / wt.reduce((a, b) => a + b, 0) : 0;
      // A goalie or pitcher does not play every team game: scale by how often this player really appears.
      const share = Math.min(1, mean(rec.map(h => h.games)) / Math.max(1, sportKey === 'mlb' ? 6 : 3.3));
      p.proj = per * p.games * share; p.projSource = 'average';
      p.future = [];
    }
    p.proj = Math.round(p.proj * 100) / 100;
    if (p.actual != null) p.actual = Math.round(p.actual * 100) / 100;
    p.owned = research?.[p.id]?.owned; p.started = research?.[p.id]?.started; p.adds = trend.get(p.id);
  }
  const allow: World['allow'] = {};
  const byPos = new Map<string, { k: string; avg: number }[]>();
  for (const [k, a] of allowed) { const pos = k.split('|')[1]; byPos.set(pos, [...(byPos.get(pos) ?? []), { k, avg: a.pts / a.games.size }]); }
  for (const l of byPos.values()) l.sort((a, b) => b.avg - a.avg).forEach((x, i) => { allow[x.k] = { avg: x.avg, rank: i + 1, of: l.length }; });
  return { off, season, week, players, allow };
}

const scoringLabel = (s: Stats) => s.rec === 1 ? 'PPR' : s.rec === .5 ? 'Half PPR' : s.rec === 0 ? 'Standard' : 'Custom scoring';

/** A bracket game. t1/t2 are the teams, w/l the result, r the round, p the place it decides. */
type From = { w?: number; l?: number };
export interface BracketGame { r: number; m?: number; t1_from?: From; t2_from?: From; t1?: number | null; t2?: number | null; w?: number | null; l?: number | null; p?: number }
/** What this week's playoff game is for, or how the season ended if the team has no game left. */
export function playoffs(winners: BracketGame[], me: number, round: number, playing: boolean): { stage?: string; finished?: string } {
  const mine = winners.filter(g => g.t1 === me || g.t2 === me);
  if (!mine.length || round < 1) return {};
  if (playing) {
    const g = mine.find(x => x.r === round), last = Math.max(...winners.map(x => x.r));
    if (!g) return {};
    return { stage: g.p === 1 ? 'Championship' : g.p ? `${ord(g.p)} place game` : g.r === last - 1 ? 'Semifinal' : 'Playoffs' };
  }
  const end = mine.find(x => x.p && (x.w === me || x.l === me));
  return end ? { finished: ord(end.w === me ? end.p! : end.p! + 1) } : {};
}

export async function loadLeague(sportKey: SportKey, league: RawLeague, userId: string, onStep: (s: string) => void): Promise<World> {
  onStep('Reading your league');
  const id = league.league_id;
  const slots = league.roster_positions.filter(s => !isBench(s));
  const idp = slots.some(s => /^(IDP|DL|LB|DB)/.test(s));
  const start = league.settings.playoff_week_start || 0, rounds = league.settings.playoff_teams > 4 ? 3 : 2;
  const lastWeek = start ? start + rounds * (league.settings.playoff_round_type === 2 ? 2 : 1) - 1 : SPORTS[sportKey].demo.lastWeek;
  const [rosters, users, base] = await Promise.all([
    get<RawRoster[]>(`${V1}/league/${id}/rosters`),
    get<{ user_id: string; display_name: string; metadata?: { team_name?: string } }[]>(`${V1}/league/${id}/users`),
    loadBase(sportKey, league.scoring_settings, lastWeek, onStep, idp, league.season),
  ]);
  const match = await get<RawMatchup[]>(`${V1}/league/${id}/matchups/${base.week}`).catch(() => [] as RawMatchup[]) ?? [];
  const mineR = rosters.find(r => r.owner_id === userId || r.co_owners?.includes(userId));
  if (!mineR) throw new Error(`You don’t have a team in ${league.name}.`);
  if (!mineR.players?.length) throw new Error(`Your team in ${league.name} has no players yet. Come back after the draft.`);
  const byRoster = new Map(match.map(x => [x.roster_id, x]));
  const teams: Team[] = rosters.map(r => {
    const u = users.find(x => x.user_id === r.owner_id), mt = byRoster.get(r.roster_id), s = r.settings ?? {};
    const lineup = (mt?.starters?.length ? mt.starters : r.starters) ?? [];
    for (const [pid, pts] of Object.entries(mt?.players_points ?? {})) if (base.players[pid]?.status !== 'pre' && base.players[pid]) base.players[pid].actual = pts;
    return {
      rosterId: r.roster_id, name: u?.metadata?.team_name || u?.display_name || `Team ${r.roster_id}`,
      players: r.players ?? [], starters: slots.map((_, i) => lineup[i] && lineup[i] !== '0' ? lineup[i] : ''), reserve: [...(r.reserve ?? []), ...(r.taxi ?? [])],
      record: s.wins != null ? `${s.wins}-${s.losses ?? 0}${s.ties ? `-${s.ties}` : ''}` : undefined,
      faab: league.settings.waiver_type === 2 ? (league.settings.waiver_budget ?? 0) - (s.waiver_budget_used ?? 0) : undefined,
    };
  });
  // Players with no stats and no projection (long-term injured, rookies) are missing from the bulk data.
  const missing = [...new Set(teams.flatMap(t => t.players))].filter(p => !base.players[p]);
  await Promise.all(missing.slice(0, 60).map(async pid => {
    const p = await get<RawPlayer | null>(`${V2}/players/${sportKey}/${pid}`).catch(() => null);
    if (p) base.players[pid] = { id: pid, ...about(pid, p), games: 0, proj: 0, projSource: 'none', hist: [], future: [] };
  }));
  const mm = byRoster.get(mineR.roster_id)?.matchup_id;
  const len = league.settings.playoff_round_type === 2 ? 2 : 1, round = start ? Math.floor((base.week - start) / len) + 1 : 0;
  const bracket = round > 0 ? await get<BracketGame[]>(`${V1}/league/${id}/winners_bracket`).catch(() => []) ?? [] : [];
  return {
    sport: sportKey, season: base.season, week: base.week, source: 'live', asOf: Date.now(), offseason: base.off, userId,
    league: { id, name: league.name, slots, scoring: league.scoring_settings, scoringLabel: scoringLabel(league.scoring_settings), lastWeek, rules: rulesOf(league, sportKey), ...playoffs(bracket, mineR.roster_id, round, mm != null) },
    me: mineR.roster_id, opp: mm == null ? undefined : match.find(x => x.matchup_id === mm && x.roster_id !== mineR.roster_id)?.roster_id,
    teams, players: base.players, allow: base.allow,
  };
}

/** Past weekly projections for one player, to show how often they beat expectations. */
export async function pastProjections(w: World, p: Player): Promise<Record<number, number>> {
  const raw = await get<Record<string, { stats: Stats } | { stats: Stats }[] | null>>(`${V2}/projections/${w.sport}/player/${p.id}?season_type=regular&season=${w.season}&grouping=week`);
  return Object.fromEntries(Object.entries(raw ?? {}).filter(([, v]) => v).map(([k, v]) => [+k, (Array.isArray(v) ? v : [v!]).reduce((t, x) => t + score(x.stats, w.league.scoring), 0)]));
}

export interface LeagueDraft { format: 'r' | 'k' | 'd'; season: number; picks: { no: number; round: number; team: number; name: string; pos: string; id: string; kept: boolean }[] }
/** This league's own draft, most recent first when it held more than one. */
export async function loadDraft(w: World): Promise<LeagueDraft | null> {
  const [league, all] = await Promise.all([readLeague(w.league.id), get<{ draft_id: string; season: string; status: string }[]>(`${V1}/league/${w.league.id}/drafts`)]);
  const d = all.find(x => x.status === 'complete'); if (!d) return null;
  const raw = await get<{ pick_no: number; round: number; roster_id: number | null; player_id: string; is_keeper?: boolean | null; metadata: { first_name: string; last_name: string; position: string } }[]>(`${V1}/draft/${d.draft_id}/picks`);
  return { format: (['r', 'k', 'd'] as const)[league.settings?.type ?? 0] ?? 'r', season: +d.season, picks: raw.map(p => ({ no: p.pick_no, round: p.round, team: p.roster_id ?? 0, name: `${p.metadata.first_name} ${p.metadata.last_name}`, pos: p.metadata.position, id: p.player_id, kept: !!p.is_keeper })) };
}
