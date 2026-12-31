import { mean, optimize, spread, total } from './engine';
import { SPORTS } from './sports';
import { cached, get, type BracketGame } from './sleeper';
import { steady } from './market';
import type { World } from './types';

/** One team's week: who played, and what everyone on the roster scored. */
export interface Played { w: number; team: number; pts: number; starters: string[]; all: Record<string, number> }
export interface Fixture { w: number; a: number; b: number }
export interface Deal { w: number; at: number; type: 'trade' | 'waiver' | 'free_agent'; teams: number[]; adds: Record<string, number>; drops: Record<string, number>; bid: number }
export interface History { weeks: Played[]; games: Fixture[]; deals: Deal[]; bracket: BracketGame[]; made?: boolean }

type RawM = { roster_id: number; matchup_id: number | null; points: number | null; custom_points?: number | null; starters: string[] | null; players: string[] | null; players_points?: Record<string, number> | null };
type RawT = { status: string; type: string; created: number; roster_ids: number[]; adds: Record<string, number> | null; drops: Record<string, number> | null; settings?: { waiver_bid?: number } | null };
const V1 = 'https://api.sleeper.app/v1/league';
const kept = new Map<string, Promise<History>>();
export function history(w: World): Promise<History> {
  const key = `${w.league.id}/${w.sport}/${w.asOf}`;
  if (!kept.has(key)) { const p = w.source === 'demo' ? Promise.resolve(made(w)) : load(w); p.catch(() => kept.delete(key)); kept.set(key, p); }
  return kept.get(key)!;
}
async function load(w: World): Promise<History> {
  const id = w.league.id, upto = Array.from({ length: w.league.lastWeek }, (_, i) => i + 1), old = (x: number) => x < w.week - 1;
  const one = <T,>(kind: string, x: number) => old(x) ? cached(`lg:${id}:${kind}:${x}`, () => get<T>(`${V1}/${id}/${kind}/${x}`)) : get<T>(`${V1}/${id}/${kind}/${x}`);
  const [m, t, bracket] = await Promise.all([Promise.all(upto.map(x => one<RawM[] | null>('matchups', x))), Promise.all(upto.filter(x => x <= w.week).map(x => one<RawT[] | null>('transactions', x).catch(() => []))), get<BracketGame[] | null>(`${V1}/${id}/winners_bracket`).catch(() => [])]);
  const weeks: Played[] = [], games: Fixture[] = [];
  m.forEach((rows, i) => { const by = new Map<number, number>(); for (const r of rows ?? []) {
    if (i + 1 < w.week) weeks.push({ w: i + 1, team: r.roster_id, pts: r.custom_points ?? r.points ?? 0, starters: r.starters ?? [], all: r.players_points ?? {} });
    if (r.matchup_id != null) { const o = by.get(r.matchup_id); if (o) games.push({ w: i + 1, a: o, b: r.roster_id }); else by.set(r.matchup_id, r.roster_id); }
  } });
  const deals = t.flatMap((rows, i) => (rows ?? []).filter(x => x.status === 'complete' && /^(trade|waiver|free_agent)$/.test(x.type)).map((x): Deal => ({ w: i + 1, at: x.created, type: x.type as Deal['type'], teams: x.roster_ids, adds: x.adds ?? {}, drops: x.drops ?? {}, bid: x.settings?.waiver_bid ?? 0 })));
  return { weeks, games, deals, bracket: bracket ?? [] };
}
/** The sample league never played, so give it a schedule and let each team's best lineup play every week for real. */
function made(w: World): History {
  const ids = w.teams.map(t => t.rosterId), n = ids.length, games: Fixture[] = [], weeks: Played[] = [], reg = w.league.rules.start - 1;
  for (let x = 1; x <= reg; x++) { const r = [ids[0], ...ids.slice(1).map((_, i, a) => a[(i + x) % a.length])]; for (let i = 0; i < n / 2; i++) games.push({ w: x, a: r[i], b: r[n - 1 - i] }); }
  const usual = steady(w);
  for (const t of w.teams) { const best = optimize(usual, t.players, []).ids; for (let x = 1; x < w.week; x++) {
    const all = Object.fromEntries(t.players.map(id => [id, w.players[id]?.hist.find(h => h.w === x)?.pts ?? 0])), starters = best.map(b => b ?? '0');
    weeks.push({ w: x, team: t.rosterId, pts: starters.reduce((s, id) => s + (all[id] ?? 0), 0), starters, all });
  } }
  return { weeks, games, deals: [], bracket: [], made: true };
}

export interface Form { mu: number; sd: number }
export interface Odds { playoffs: number; title: number; final: number; seed: number; wins: number }
/** Scoring level from the weeks before `from`, pulled toward the league average while there are few of them. */
export function formAt(h: History, ids: number[], from: number): Map<number, Form> {
  const past = h.weeks.filter(x => x.w < from), all = past.map(x => x.pts), league = all.length ? mean(all) : 110, avg = new Map(ids.map(id => [id, mean(past.filter(x => x.team === id).map(x => x.pts))]));
  const res = past.map(x => x.pts - avg.get(x.team)!), sd = all.length > ids.length * 2 ? Math.sqrt(res.reduce((t, x) => t + x * x, 0) / Math.max(1, all.length - ids.length)) : league * .19;
  return new Map(ids.map(id => { const n = past.filter(x => x.team === id).length; return [id, { mu: (avg.get(id)! * n + league * 6) / (n + 6), sd: sd * Math.sqrt(1 + 1 / (n + 6)) }]; }));
}
/** Strength from here on: each team's best lineup at its players' usual level. */
export function formNow(w: World, h: History): Map<number, Form> {
  const s = steady(w), sd = [...formAt(h, w.teams.map(t => t.rosterId), w.week).values()][0]?.sd ?? 22;
  return new Map(w.teams.map(t => [t.rosterId, { mu: total(s, optimize(s, t.players, []).ids), sd }]));
}
/** This week only, injuries and byes included: your best lineup, and everyone else's as they have set it. */
export function formWeek(w: World): Map<number, Form> {
  return new Map(w.teams.map(t => { const ids = t.rosterId === w.me ? optimize(w, t.players.filter(p => !t.reserve.includes(p)), t.starters).ids : t.starters; return [t.rosterId, { mu: total(w, ids), sd: Math.sqrt(ids.reduce((v, id) => v + spread(SPORTS[w.sport], id ? w.players[id] : undefined) ** 2, 0)) || 1 }]; }));
}

function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** Seeds in bracket order: 1 meets the lowest, 2 can only meet 1 in the final. */
const order = (n: number): number[] => n === 1 ? [1] : order(n / 2).flatMap(s => [s, n + 1 - s]);

/** Plays the season out from week `from`, many times. Weeks before it use the real scores. */
export function simulate(w: World, h: History, from: number, form: Map<number, Form>, opt: { week?: Map<number, Form>; runs?: number; bracket?: boolean } = {}): Map<number, Odds> {
  const ids = w.teams.map(t => t.rosterId), at = new Map(ids.map((id, i) => [id, i])), n = ids.length, R = w.league.rules, runs = opt.runs ?? 4000, r = rng(7);
  let spare: number | null = null; const gauss = () => { if (spare != null) { const x = spare; spare = null; return x; } const u = Math.sqrt(-2 * Math.log(r() || 1e-9)), v = 6.283185 * r(); spare = u * Math.sin(v); return u * Math.cos(v); };
  const play = (i: number, x: number, k = 1) => { const f = (x === w.week && opt.week ? opt.week : form).get(ids[i])!; let s = 0; for (let j = 0; j < k; j++) s += f.mu + f.sd * gauss(); return s; };
  const win0 = new Float64Array(n), pf0 = new Float64Array(n), reg = R.start - 1, past = new Map(h.weeks.map(x => [x.w * 1000 + x.team, x.pts])), last = Math.max(0, ...h.weeks.map(x => x.w));
  const score0 = (x: number, id: number) => x < from && x <= last ? past.get(x * 1000 + id) : undefined, byWeek = (x: number) => h.games.filter(g => g.w === x);
  const median = (s: Float64Array, wins: Float64Array) => { if (!R.median) return; const m = [...s].sort((a, b) => b - a)[n / 2 - 1]; s.forEach((v, i) => { if (v >= m) wins[i]++; }); };
  const settle = (gs: Fixture[], s: Float64Array, wins: Float64Array) => { for (const g of gs) { const a = at.get(g.a)!, b = at.get(g.b)!; if (s[a] === s[b]) { wins[a] += .5; wins[b] += .5; } else wins[s[a] > s[b] ? a : b]++; } median(s, wins); };
  const ahead: { x: number; gs: Fixture[] }[] = [];
  for (let x = 1; x <= reg; x++) { if (score0(x, ids[0]) != null) { const s = new Float64Array(ids.map(id => score0(x, id) ?? 0)); settle(byWeek(x), s, win0); s.forEach((v, i) => { pf0[i] += v; }); } else ahead.push({ x, gs: byWeek(x) }); }
  const cnt = ids.map(() => ({ playoffs: 0, title: 0, final: 0, seed: 0, wins: 0 })), size = 2 ** Math.ceil(Math.log2(Math.max(2, R.playoffs))), slots = order(size), rounds = Math.log2(size), long = (k: number) => R.round === 2 || (R.round === 1 && k === rounds) ? 2 : 1;
  const real = opt.bracket ? h.bracket : [], inIt = new Set(real.flatMap(g => [g.t1, g.t2]).filter((x): x is number => typeof x === 'number'));
  for (let run = 0; run < runs; run++) {
    const wins = win0.slice(), pf = pf0.slice();
    for (const { x, gs } of ahead) { const s = new Float64Array(n); for (let i = 0; i < n; i++) { s[i] = play(i, x); pf[i] += s[i]; } settle(gs, s, wins); }
    const table = ids.map((_, i) => i).sort((a, b) => wins[b] - wins[a] || pf[b] - pf[a]);
    table.forEach((i, k) => { cnt[i].seed += k + 1; cnt[i].wins += wins[i]; if (real.length ? inIt.has(ids[i]) : k < R.playoffs) cnt[i].playoffs++; });
    if (real.length) {
      const won = new Map<number, number>(), lost = new Map<number, number>();
      for (const g of [...real].sort((a, b) => a.r - b.r || (a.m ?? 0) - (b.m ?? 0))) {
        const who = (t: number | null | undefined, f?: { w?: number; l?: number }) => t ?? (f?.w != null ? won.get(f.w) : f?.l != null ? lost.get(f.l) : undefined), a = who(g.t1, g.t1_from), b = who(g.t2, g.t2_from); if (a == null || b == null) continue;
        const wk = R.start + g.r - 1, k = g.w ?? (play(at.get(a)!, wk, long(g.r)) >= play(at.get(b)!, wk, long(g.r)) ? a : b); won.set(g.m ?? 0, k); lost.set(g.m ?? 0, k === a ? b : a);
        if (g.p === 1) { cnt[at.get(k)!].title++; cnt[at.get(a)!].final++; cnt[at.get(b)!].final++; }
      }
    } else {
      const seed = (i: number) => table.indexOf(i); let live: (number | null)[] = slots.map(s => s <= R.playoffs ? table[s - 1] : null), wk = R.start;
      for (let k = 1; k <= rounds; k++) {
        if (R.reseed && k > 1) { const l = (live as number[]).sort((a, b) => seed(a) - seed(b)); live = []; while (l.length) live.push(l.shift()!, l.pop()!); }
        if (k === rounds) live.forEach(i => { if (i != null) cnt[i].final++; });
        const nxt: (number | null)[] = []; for (let j = 0; j < live.length; j += 2) { const a = live[j], b = live[j + 1]; nxt.push(a == null ? b : b == null ? a : play(a, wk, long(k)) >= play(b, wk, long(k)) ? a : b); } live = nxt; wk += long(k);
      }
      if (live[0] != null) cnt[live[0]].title++;
    }
  }
  return new Map(ids.map((id, i) => [id, { playoffs: cnt[i].playoffs / runs, title: cnt[i].title / runs, final: cnt[i].final / runs, seed: cnt[i].seed / runs, wins: cnt[i].wins / runs }]));
}
