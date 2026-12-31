import { describe, expect, it } from 'vitest';
import { advise, goneBy, needs, slotAt, type Cand } from '../src/room';
import { simulate, type Form, type History } from '../src/season';
import { desk, judge } from '../src/trade';
import type { Market } from '../src/market';
import type { Player, World } from '../src/types';

const P = (id: string, pos: string, pts: number): Player => ({ id, name: id, pos, elig: [pos], team: 'X', games: 1, proj: pts, projSource: 'sleeper', status: 'pre', hist: [], future: [] });
const world = (): World => {
  const players = Object.fromEntries([P('r1', 'RB', 20), P('r2', 'RB', 18), P('r3', 'RB', 16), P('w1', 'WR', 5), P('w2', 'WR', 20), P('w3', 'WR', 18), P('w4', 'WR', 16), P('q1', 'RB', 4), P('x', 'WR', 1)].map(p => [p.id, p]));
  const t = (rosterId: number, ps: string[]) => ({ rosterId, name: `T${rosterId}`, players: ps, starters: [], reserve: [] });
  return { sport: 'nfl', season: '2026', week: 3, source: 'live', asOf: 0, me: 1, allow: {}, players, league: { id: 'x', name: 'x', slots: ['RB', 'WR'], scoring: {}, scoringLabel: '', lastWeek: 4, rules: { type: 0, keepers: 0, bench: 2, start: 3, playoffs: 4, round: 0, reseed: false, deadline: 0, median: false } }, teams: [t(1, ['r1', 'r2', 'r3', 'w1']), t(2, ['w2', 'w3', 'w4', 'q1']), t(3, []), t(4, [])] };
};
describe('draft room', () => {
  it('knows whose pick it is in a snake, a straight draft and with third-round reversal', () => {
    expect([1, 10, 11, 20, 21].map(n => slotAt(n, { teams: 10 }))).toEqual([1, 10, 10, 1, 1]);
    expect(slotAt(11, { teams: 10, type: 'linear' })).toBe(1);
    expect([21, 31].map(n => slotAt(n, { teams: 10, reversal: 3 }))).toEqual([10, 1]);
  });
  it('fills an open spot before a third quarterback, and saves kickers for the end', () => {
    const c = (id: string, pos: string, adp: number): Cand => ({ id, name: id, pos, team: '', adp }), n = needs(['QB', 'RB', 'WR', 'K'], 2), left = [c('q', 'QB', 20), c('k', 'K', 21), c('r', 'RB', 26)];
    expect(advise(left, [c('q0', 'QB', 5)], n, 20, 30, 5, s => 200 - s)[0].p.id).toBe('r');
    expect(advise(left, [], n, 20, 30, 5, s => 200 - s).some(a => a.p.pos === 'K')).toBe(false);
    expect(goneBy(10, 5, 30)).toBeGreaterThan(goneBy(40, 5, 30));
  });
});
describe('season odds', () => {
  const h: History = { weeks: [1, 2].flatMap(w => [1, 2, 3, 4].map(team => ({ w, team, pts: 100 - team, starters: [], all: {} }))), games: [{ w: 1, a: 1, b: 4 }, { w: 1, a: 2, b: 3 }, { w: 2, a: 1, b: 3 }, { w: 2, a: 2, b: 4 }], deals: [], bracket: [] };
  const even = new Map<number, Form>([1, 2, 3, 4].map(i => [i, { mu: 100, sd: 20 }]));
  it('splits titles evenly between equal teams and adds up to one', () => { const o = simulate(world(), h, 3, even, { runs: 20000 }); let s = 0; for (const x of o.values()) { s += x.title; expect(x.title).toBeCloseTo(.25, 1); expect(x.playoffs).toBe(1); } expect(s).toBeCloseTo(1); });
  it('uses real results once the bracket is set', () => {
    const b: History = { ...h, bracket: [{ r: 1, m: 1, t1: 1, t2: 4, w: 4, l: 1 }, { r: 1, m: 2, t1: 2, t2: 3, w: 2, l: 3 }, { r: 2, m: 3, t1: 4, t2: 2, t1_from: { w: 1 }, t2_from: { w: 2 }, p: 1 }] }, o = simulate(world(), b, 4, even, { bracket: true });
    expect(o.get(1)!.title).toBe(0); expect(o.get(3)!.title).toBe(0); expect(o.get(2)!.title + o.get(4)!.title).toBeCloseTo(1);
  });
});
describe('trades', () => {
  it('sees a swap of extras helping both lineups', () => {
    const w = world(), v = (n: number) => ({ v: n, trend: 0, rank: 1, pos: '', posRank: 1, name: '' }), m: Market = { now: { r2: v(5000), w3: v(5000), r1: v(8000) }, dyn: {}, picks: [], adp: {}, expert: {}, season: 0, at: 0 }, d = desk(w, m, false), s = (team: number, ids: string[]) => ({ team, ids, picks: [] });
    const fair = judge(d, w.teams[0], w.teams[1], s(1, ['r2']), s(2, ['w3'])); expect(fair.me).toBeCloseTo(13); expect(fair.them).toBeCloseTo(14); expect(fair.edge).toBe(0);
    expect(judge(d, w.teams[0], w.teams[1], s(1, ['r1']), s(2, ['w3'])).edge).toBeLessThan(0);
  });
});
