import { useEffect, useSyncExternalStore } from 'react';

/* Live college football numbers from the feeds behind ESPN's own site. They need no key and answer any page,
   but they are not a documented API, so everything here has to cope with one going away. */
const WEB = 'https://site.web.api.espn.com/apis/common/v3', CFB = `${WEB}/sports/football/college-football/athletes`;
const GAME = 'https://site.web.api.espn.com/apis/site/v2/sports/football/college-football/summary?event=';
const BOARD = 'https://site.web.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard?groups=80&limit=200';

export interface Bio { id: string; name: string; pos: string; school: string; teamId?: string; color?: string; num?: string; size?: string; year?: string }
export interface CGame { id: string; date: string; wk: string; opp: string; home: boolean; score: string; won?: boolean; pts: number; s: Record<string, number> }
export interface College { season: number; games: CGame[]; at: number }
export interface TeamGame { id: string; date: string; opp: string; home: boolean; state: 'pre' | 'in' | 'post'; detail: string; score?: string }
export interface News { title: string; when: string; url?: string }

/** Full PPR: 4-point passing touchdowns, minus 1 per interception. */
export const ppr = (s: Record<string, number>) => { const v = (k: string) => s[k] ?? 0; return v('passingYards') / 25 + 4 * v('passingTouchdowns') - v('interceptions') + (v('rushingYards') + v('receivingYards')) / 10 + 6 * (v('rushingTouchdowns') + v('receivingTouchdowns')) + v('receptions'); };

type RawLog = { names?: string[]; events?: Record<string, { week?: number; atVs: string; gameDate: string; score: string; gameResult?: string; opponent?: { abbreviation?: string; displayName?: string } }>; seasonTypes?: { displayName: string; categories?: { type?: string; events?: { eventId: string; stats: string[] }[] }[] }[] };
/** Turns ESPN's game log into games, oldest first, for the newest season it holds. */
export function readLog(raw: RawLog, now = Date.now()): College {
  const names = raw.names ?? [], games = new Map<string, CGame>(); let season = 0;
  for (const t of raw.seasonTypes ?? []) {
    const year = parseInt(t.displayName); if (season && year !== season) continue; season = year;
    for (const c of t.categories ?? []) for (const e of c.type === 'total' ? [] : c.events ?? []) {
      const ev = raw.events?.[e.eventId]; if (!ev) continue;
      const s = Object.fromEntries(names.map((n, i) => [n, parseFloat((e.stats[i] ?? '').replace(/,/g, '')) || 0]));
      games.set(e.eventId, { id: e.eventId, date: ev.gameDate, wk: /post/i.test(t.displayName) ? 'Bowl' : String(ev.week ?? ''), opp: ev.opponent?.abbreviation || ev.opponent?.displayName || '', home: ev.atVs !== '@', score: ev.score, won: ev.gameResult ? ev.gameResult === 'W' : undefined, pts: ppr(s), s });
    }
  }
  return { season, games: [...games.values()].sort((a, b) => a.date.localeCompare(b.date)), at: now };
}
const sum = (gs: CGame[], k: string) => gs.reduce((t, g) => t + (g.s[k] ?? 0), 0), whole = (x: number) => Math.round(x).toLocaleString();
/** '94 catches, 1,572 yards, 20 TD', by position. */
export function line(pos: string, gs: CGame[]): string {
  const n = (k: string) => sum(gs, k), rush = () => `${whole(n('rushingYards'))} rushing yards`;
  return pos === 'QB' ? `${whole(n('passingYards'))} yards, ${n('passingTouchdowns')} TD, ${n('interceptions')} INT, ${rush()}`
    : pos === 'RB' ? `${whole(n('rushingAttempts'))} carries, ${whole(n('rushingYards'))} yards, ${n('rushingTouchdowns') + n('receivingTouchdowns')} TD, ${n('receptions')} catches`
    : `${n('receptions')} catches, ${whole(n('receivingYards'))} yards, ${n('receivingTouchdowns') + n('rushingTouchdowns')} TD`;
}
export const perGame = (c?: College) => c?.games.length ? c.games.reduce((t, g) => t + g.pts, 0) / c.games.length : 0;

/* One store for the whole app, so a player is fetched once however many screens show them. */
const logs = new Map<string, College>(), tried = new Map<string, number>(), listeners = new Set<() => void>();
let board = new Map<string, TeamGame>(), boardAt = 0, busy = 0, failed = false, tick = 0;
const teams = new Map<string, string>(), told = () => { tick++; listeners.forEach(f => f()); };
const KEEP = 'fm.college', FRESH = 10 * 60e3, LIVE = 90e3;
if (!__ARTIFACT__) try { const s = JSON.parse(localStorage.getItem(KEEP) ?? '{}') as Record<string, College>; for (const k in s) logs.set(k, s[k]); } catch { /* start empty */ }
const keep = () => { if (!__ARTIFACT__) try { localStorage.setItem(KEEP, JSON.stringify(Object.fromEntries(logs))); } catch { /* full: refetch next time */ } };
/** Fills the store from a saved copy, for the page that cannot reach ESPN. */
export const collegeLog = (id: string) => logs.get(id);
export function seed(all: Record<string, College>) { for (const k in all) logs.set(k, all[k]); told(); }

const json = async <T,>(url: string): Promise<T> => { const r = await fetch(url); if (!r.ok) throw new Error(`ESPN answered ${r.status}`); return r.json() as Promise<T>; };
type RawBoard = { events: { id: string; date: string; competitions: { status?: { type: { state: TeamGame['state']; shortDetail: string } }; competitors: { homeAway: string; score?: string; team: { id: string; abbreviation: string } }[] }[]; status: { type: { state: TeamGame['state']; shortDetail: string } } }[] };
/** Each team's game in progress, or else its next one. */
export function readBoard(raw: RawBoard): Map<string, TeamGame> {
  const out = new Map<string, TeamGame>(), rank = { in: 0, pre: 1, post: 2 };
  for (const e of raw.events) for (const me of e.competitions[0].competitors) {
    const them = e.competitions[0].competitors.find(c => c !== me)!, had = out.get(me.team.id), state = e.status.type.state;
    if (+me.team.id < 1 || (had && (rank[had.state] < rank[state] || (had.state === state && had.date < e.date)))) continue;
    out.set(me.team.id, { id: e.id, date: e.date, opp: them.team.abbreviation, home: me.homeAway === 'home', state, detail: e.status.type.shortDetail, score: state === 'pre' ? undefined : `${me.score}-${them.score}` });
  }
  return out;
}
type RawBox = { boxscore?: { players?: { statistics: { name: string; keys?: string[]; athletes?: { athlete: { id: string }; stats: string[] }[] }[] }[] } };
/** Every player's offense so far, from one game's box score. ESPN's game logs only add a game once it is over. */
export function readBox(raw: RawBox): Map<string, Record<string, number>> {
  const out = new Map<string, Record<string, number>>();
  for (const t of raw.boxscore?.players ?? []) for (const k of t.statistics) if (/^(passing|rushing|receiving)$/.test(k.name)) for (const a of k.athletes ?? []) {
    const s = out.get(a.athlete.id) ?? {}; out.set(a.athlete.id, s);
    k.keys?.forEach((n, i) => { const [x, y] = n.split('/'), [u, v] = (a.stats[i] ?? '').replace(/,/g, '').split('/'); s[x] = parseFloat(u) || 0; if (y) s[y] = parseFloat(v) || 0; });
  }
  return out;
}
const boxes = new Map<string, { at: number; s: Map<string, Record<string, number>> }>();
/** The game a player's team is in now, or has just finished and the game log does not have yet. */
function live(id: string, teamId?: string): CGame | undefined {
  const g = board.get(teamId ?? ''), s = g && boxes.get(g.id)?.s.get(id);
  if (!g || !s || g.state === 'pre' || logs.get(id)?.games.some(x => x.id === g.id)) return;
  return { id: g.id, date: g.date, wk: 'Now', opp: g.opp, home: g.home, score: g.score ?? '', pts: ppr(s), s };
}
const playing = (id: string) => board.get(teams.get(id) ?? '')?.state === 'in';
async function sync(ids: string[], force = false) {
  if (__ARTIFACT__) return;
  const now = Date.now(), anyLive = ids.some(playing);
  if (force || now - boardAt > (anyLive ? LIVE : FRESH)) { boardAt = now; try { board = readBoard(await json<RawBoard>(BOARD)); told(); } catch { /* games are a bonus */ } }
  const on = new Set(ids.map(id => board.get(teams.get(id) ?? '')).filter(g => g && g.state !== 'pre').map(g => g!.id));
  await Promise.all([...on].filter(e => force || now - (boxes.get(e)?.at ?? 0) > LIVE - 5e3).map(async e => { try { boxes.set(e, { at: now, s: readBox(await json<RawBox>(GAME + e)) }); told(); } catch { /* the season stats still show */ } }));
  const due = ids.filter(id => force || now - (tried.get(id) ?? logs.get(id)?.at ?? 0) > FRESH);
  if (!due.length) return;
  due.forEach(id => tried.set(id, now)); busy++; told();
  let bad = 0; const queue = [...due];
  await Promise.all(Array.from({ length: 6 }, async () => { for (let id; (id = queue.shift());) try { const c = readLog(await json<RawLog>(`${CFB}/${id}/gamelog`)); if (c.season) logs.set(id, c); if (queue.length % 8 === 0) told(); } catch { bad++; tried.set(id, now - FRESH + 60e3); } }));
  failed = bad > due.length / 2; busy--; keep(); told();
}

/** Keeps these players' stats current while a screen shows them: on open, every few minutes, and when you come back to the window. */
export function useCollege(who: { id: string; teamId?: string }[]) {
  useSyncExternalStore(f => { listeners.add(f); return () => { listeners.delete(f); }; }, () => tick);
  const key = who.map(p => p.id).join();
  for (const p of who) if (p.teamId) teams.set(p.id, p.teamId);
  useEffect(() => {
    if (!key) return;
    const ids = key.split(','), go = () => { if (!document.hidden) void sync(ids); };
    go(); const t = setInterval(go, 45e3); addEventListener('focus', go); document.addEventListener('visibilitychange', go);
    return () => { clearInterval(t); removeEventListener('focus', go); document.removeEventListener('visibilitychange', go); };
  }, [key]);
  const ats = who.map(p => logs.get(p.id)?.at).filter((x): x is number => !!x);
  return { of: (id: string) => logs.get(id), game: (teamId?: string) => teamId ? board.get(teamId) : undefined, live, busy: busy > 0, failed, at: ats.length ? Math.min(...ats) : 0, refresh: () => void sync(key.split(','), true) };
}

type RawBio = { athlete: { id: string; displayName: string; jersey?: string; position?: { abbreviation: string }; team?: { id: string; color?: string; location?: string; displayName: string }; displayHeight?: string; displayWeight?: string; displayExperience?: string } };
export async function bio(id: string): Promise<Bio> {
  const { athlete: a } = await json<RawBio>(`${CFB}/${id}`);
  return { id: a.id, name: a.displayName, pos: a.position?.abbreviation ?? '', school: a.team?.location ?? a.team?.displayName ?? '', teamId: a.team?.id, color: a.team?.color, num: a.jersey, size: [a.displayHeight, a.displayWeight].filter(Boolean).join(', '), year: a.displayExperience };
}
export async function news(id: string): Promise<News[]> {
  const o = await json<{ news?: { headline: string; published?: string; links?: { web?: { href?: string } } }[] }>(`${CFB}/${id}/overview`);
  return (o.news ?? []).slice(0, 4).map(n => ({ title: n.headline, when: n.published ?? '', url: n.links?.web?.href?.startsWith('https://') ? n.links.web.href : undefined }));
}
/** Any college football player by name. */
export async function search(q: string): Promise<{ id: string; name: string; school: string }[]> {
  const o = await json<{ items?: { id: string; displayName: string; type?: string; label?: string; teamRelationships?: { displayName?: string }[] }[] }>(`${WEB}/search?query=${encodeURIComponent(q)}&limit=8&type=player&sport=football&league=college-football`);
  return (o.items ?? []).map(i => ({ id: i.id, name: i.displayName, school: i.teamRelationships?.[0]?.displayName ?? i.label?.replace(/^NCAAF - /, '') ?? '' }));
}

const lum = (h: string) => [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4).reduce((t, c, i) => t + c * [.2126, .7152, .0722][i], 0);
/** A school color, darkened until white text reads on it. */
export function schoolColor(c?: string): string {
  if (!c || !/^[0-9a-f]{6}$/i.test(c)) return 'var(--field)';
  while (1.05 / (lum(c) + .05) < 5) c = [0, 2, 4].map(i => Math.round(parseInt(c!.slice(i, i + 2), 16) * .94).toString(16).padStart(2, '0')).join('');
  return `#${c}`;
}
