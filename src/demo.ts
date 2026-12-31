import type { SportKey, Team, World } from './types';
import { SPORTS, accepts, eligible } from './sports';
import { mean, optimize, total } from './engine';
import { loadBase } from './sleeper';

const NAMES = ['Sample team 1', 'Sample team 2', 'Sample team 3', 'Sample team 4', 'Sample team 5', 'Sample team 6', 'Sample team 7', 'Sample team 8', 'Sample team 9', 'Sample team 10'];

/**
 * A made-up league filled with real players and live numbers. Ten teams snake-draft on season
 * average, then set lineups on first-half averages, like lineups nobody has touched since midseason.
 * You get the team with the most to fix, against the most evenly matched team at full strength.
 */
export async function loadDemo(sportKey: SportKey, onStep: (s: string) => void): Promise<World> {
  const sport = SPORTS[sportKey], { slots, scoring, label, bench, lastWeek } = sport.demo;
  const base = await loadBase(sportKey, scoring, lastWeek, onStep);
  const all = Object.values(base.players), n = NAMES.length;
  const val = new Map(all.map(p => [p.id, p.hist.length >= base.week / 3 ? mean(p.hist.map(h => h.pts)) : 0]));
  // Value over the last starter at the position, so quarterbacks and kickers do not go first.
  const need: Record<string, number> = {};
  for (const s of slots) { const a = accepts(sport, s).filter(x => sport.positions.includes(x)); for (const x of a) need[x] = (need[x] ?? 0) + 1 / a.length; }
  const group = (pos: string) => sport.positions.includes(pos) ? pos : sport.positions.find(x => accepts(sport, x).includes(pos)) ?? pos;
  const line: Record<string, number> = {};
  for (const pos of sport.positions) line[pos] = all.filter(p => group(p.pos) === pos).map(p => val.get(p.id)!).sort((a, b) => b - a)[Math.round((need[pos] ?? 0) * n)] ?? 0;
  const board = all.filter(p => val.get(p.id)! > 0 && p.injury !== 'IR').sort((a, b) => (val.get(b.id)! - (line[group(b.pos)] ?? 99)) - (val.get(a.id)! - (line[group(a.pos)] ?? 99)));
  const teams: Team[] = NAMES.map((name, i) => ({ rosterId: i + 1, name, players: [], starters: slots.map(() => ''), reserve: [] }));
  const size = slots.length + bench, cap = (pos: string) => Math.ceil((need[pos] ?? 0) + ((need[pos] ?? 0) > 1.4 ? bench / 2.4 : (sportKey === 'nfl' && /K|DEF/.test(pos)) ? 0 : .6));
  for (let round = 0; round < size; round++) for (let k = 0; k < n; k++) {
    const t = teams[(round % 2 ? n - 1 - k : k)];
    const open = t.starters.map((s, i) => s ? -1 : i).filter(i => i >= 0), left = size - round;
    const pick = board.findIndex(p => {
      const fits = open.some(i => eligible(sport, slots[i], p.elig));
      if (left <= open.length && !fits) return false;
      return fits || t.players.filter(id => group(base.players[id].pos) === group(p.pos)).length < cap(group(p.pos));
    });
    if (pick < 0) continue;
    const [p] = board.splice(pick, 1);
    t.players.push(p.id);
    const seat = open.filter(i => eligible(sport, slots[i], p.elig)).sort((a, b) => accepts(sport, slots[a]).length - accepts(sport, slots[b]).length)[0];
    if (seat != null) t.starters[seat] = p.id;
  }
  const world: World = {
    sport: sportKey, season: base.season, week: base.week, source: 'demo', asOf: Date.now(),
    league: { id: 'demo', name: 'Sample league', slots, scoring, scoringLabel: label, lastWeek, rules: { type: 0, keepers: 2, bench, start: lastWeek - 2, playoffs: 6, round: 0, reseed: false, deadline: 0, median: false } },
    me: 1, opp: 6, teams, players: base.players, allow: base.allow,
  };
  const early = (id: string) => mean(base.players[id].hist.filter(h => h.w <= base.week / 2).map(h => h.pts));
  const drafted = teams.flatMap(t => t.players);
  const then: World = { ...world, players: Object.fromEntries(drafted.map(id => [id, { ...base.players[id], proj: early(id), injury: undefined, status: 'pre', hist: [] }])) };
  // Lineups are set as if the week had not started, so a sample opened midweek is still full.
  const fresh: World = { ...world, players: Object.fromEntries(Object.entries(world.players).map(([k, p]) => [k, { ...p, status: 'pre' as const }])) };
  const rated = teams.map(t => {
    const best = optimize(fresh, t.players, []).ids;
    t.starters = optimize(then, t.players, []).ids.map(x => x ?? '');
    return { t, best, full: total(fresh, best), gap: total(fresh, best) - total(fresh, t.starters) };
  });
  const me = rated.sort((a, b) => b.gap - a.gap)[0], opp = rated.filter(x => x !== me).sort((a, b) => Math.abs(a.full - me.full) - Math.abs(b.full - me.full))[0];
  opp.t.starters = opp.best.map(x => x ?? '');
  me.t.name = 'Your team';
  world.me = me.t.rosterId; world.opp = opp.t.rosterId;
  return world;
}
