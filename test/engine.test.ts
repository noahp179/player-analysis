import { describe, expect, it } from 'vitest';
import { applyMove, arrange, moves, optimize, pickups, scout, score, topChances, total, trends, winProb } from '../src/engine';
import { leagueId, playoffs } from '../src/sleeper';
import { SPORTS, eligible, posFilters } from '../src/sports';
import type { Player, World } from '../src/types';

const P = (id: string, pos: string, proj: number, x: Partial<Player> = {}): Player => ({ id, name: `Player ${id}`, pos, elig: [pos], team: 'AAA', opp: 'BBB', games: 1, status: 'pre', proj, projSource: 'sleeper', hist: [], future: [], ...x });
const W = (players: Player[], slots: string[], mine: string[], starters: string[], theirs: string[] = []): World => ({
  sport: 'nfl', season: '2026', week: 17, source: 'demo', asOf: 0, league: { id: 'x', name: 'x', slots, scoring: {}, scoringLabel: '', lastWeek: 17, rules: { type: 0, keepers: 1, bench: 5, start: 15, playoffs: 6, round: 0, reseed: false, deadline: 0, median: false } }, me: 1, opp: 2,
  teams: [{ rosterId: 1, name: 'A', players: mine, starters, reserve: [] }, { rosterId: 2, name: 'B', players: theirs, starters: theirs, reserve: [] }],
  players: Object.fromEntries(players.map(p => [p.id, p])), allow: {},
});
const brute = (w: World, ids: string[]) => {
  const go = (i: number, left: string[]): number => i === w.league.slots.length ? 0
    : Math.max(go(i + 1, left), ...left.filter(id => eligible(SPORTS.nfl, w.league.slots[i], w.players[id].elig)).map(id => w.players[id].proj + go(i + 1, left.filter(x => x !== id))));
  return go(0, ids);
};

describe('lineup', () => {
  it('matches brute force on random rosters with overlapping flex slots', () => {
    let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
    const pos = ['QB', 'RB', 'WR', 'TE'], slots = ['QB', 'RB', 'WR', 'REC_FLEX', 'FLEX', 'SUPER_FLEX'];
    for (let t = 0; t < 150; t++) {
      const ps = Array.from({ length: 9 }, (_, i) => P(String(i), pos[Math.floor(rnd() * 4)], Math.round(rnd() * 250) / 10 + .1));
      const w = W(ps, slots, ps.map(p => p.id), []);
      expect(total(w, optimize(w, ps.map(p => p.id), []).ids)).toBeCloseTo(brute(w, ps.map(p => p.id)), 6);
    }
  });
  it('never moves a player whose game has started, in or out', () => {
    const w = W([P('a', 'RB', 5, { status: 'live', actual: 1 }), P('b', 'RB', 20), P('c', 'RB', 30, { status: 'done', actual: 30 })], ['RB'], ['a', 'b', 'c'], ['a']);
    expect(optimize(w, ['a', 'b', 'c'], ['a']).ids).toEqual(['a']);
  });
  it('benches ruled-out players and explains the swap', () => {
    const w = W([P('a', 'WR', 18, { injury: 'Out' }), P('b', 'WR', 6)], ['WR'], ['a', 'b'], ['a']);
    const m = moves(w, ['a'], optimize(w, ['a', 'b'], ['a']));
    expect(m).toHaveLength(1); expect(m[0].out?.id).toBe('a'); expect(m[0].gain).toBe(6); expect(m[0].odds).toBeUndefined();
  });
  it('holds the later game in the flex spot', () => {
    const w = W([P('a', 'RB', 15, { date: '2027-01-04' }), P('b', 'RB', 10, { date: '2026-12-31' })], ['RB', 'FLEX'], ['a', 'b'], []);
    expect(optimize(w, ['a', 'b'], []).ids).toEqual(['b', 'a']);
  });
  it('does not suggest a swap that loses points when another pairing avoids it', () => {
    const w = W([P('d1', 'TE', 0), P('d2', 'TE', 21), P('d3', 'TE', 26), P('g', 'K', .6)], ['TE', 'FLEX', 'K'], ['d1', 'd2', 'd3', 'g'], ['d1', 'd2', '']);
    const target = { slots: w.league.slots, ids: ['d3', null, 'g'] };
    const m = moves(w, ['d1', 'd2', null], target);
    expect(m.every(x => x.gain >= 0)).toBe(true); expect(m).toHaveLength(2);
  });
  it('move gains add up to the change in total', () => {
    const w = W([P('a', 'RB', 5), P('b', 'WR', 7), P('c', 'RB', 12), P('d', 'WR', 9)], ['RB', 'FLEX'], ['a', 'b', 'c', 'd'], ['a', 'b']);
    const best = optimize(w, ['a', 'b', 'c', 'd'], ['a', 'b']);
    expect(moves(w, ['a', 'b'], best).reduce((t, m) => t + m.gain, 0)).toBeCloseTo(total(w, best.ids) - 12);
  });
});

describe('trying swaps', () => {
  it('applies moves one at a time, always legally, ending at the best total', () => {
    let s = 11; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
    const pos = ['QB', 'RB', 'WR', 'TE'], slots = ['QB', 'RB', 'WR', 'REC_FLEX', 'FLEX'];
    for (let t = 0; t < 100; t++) {
      const ps = Array.from({ length: 10 }, (_, i) => P(String(i), pos[Math.floor(rnd() * 4)], Math.round(rnd() * 250) / 10 + .1)), all = ps.map(p => p.id);
      const w = W(ps, slots, all, []), best = optimize(w, all, []);
      let cur = optimize({ ...w, players: Object.fromEntries(ps.map(p => [p.id, { ...p, proj: 26 - p.proj }])) }, all, []).ids;
      for (let k = 0; k < 6; k++) {
        const m = moves(w, cur, best)[0]; if (!m) break;
        cur = applyMove(w, cur, m, best);
        const on = cur.filter(Boolean); expect(new Set(on).size).toBe(on.length);
        cur.forEach((id, i) => id && expect(eligible(SPORTS.nfl, slots[i], w.players[id].elig)).toBe(true));
      }
      expect(total(w, cur)).toBeCloseTo(total(w, best.ids), 6);
    }
  });
  it('keeps locked players in place and says no when a player cannot fit', () => {
    const w = W([P('a', 'RB', 5, { status: 'live' }), P('b', 'WR', 7), P('c', 'RB', 12)], ['RB', 'FLEX'], ['a', 'b', 'c'], ['a', 'b']);
    expect(arrange(w, ['a', 'c'], ['a', 'b'])).toEqual(['a', 'c']);
    expect(arrange(W([P('a', 'QB', 5), P('b', 'QB', 6)], ['QB', 'RB'], [], []), ['a', 'b'], ['a', null])).toBeNull();
  });
});

it('ranks pickups by points added to the lineup and never offers rostered players', () => {
  const w = W([P('a', 'QB', 20), P('b', 'DEF', 4), P('c', 'QB', 21), P('d', 'DEF', 11), P('e', 'DEF', 15)], ['QB', 'DEF'], ['a', 'b'], ['a', 'b'], ['e']);
  const u = pickups(w);
  expect(u.map(x => x.player.id)).toEqual(['d', 'c']); expect(u[0].now).toBe(7); expect(u[0].startsFor?.id).toBe('b');
});
it('win chance is symmetric', () => {
  const w = W([P('a', 'QB', 20), P('b', 'QB', 15)], ['QB'], ['a'], ['a'], ['b']);
  expect(winProb(w, ['a'], ['b']) + winProb(w, ['b'], ['a'])).toBeCloseTo(1); expect(winProb(w, ['a'], ['b'])).toBeGreaterThan(.5);
});
it('scores any stat line from league settings', () => expect(score({ rec: 5, rec_yd: 80, bonus_rec_te: 5 }, { rec: 1, rec_yd: .1, bonus_rec_te: .5, pass_td: 4 })).toBe(15.5));
it('counts a missing stat as zero in trends', () => {
  const p = P('a', 'QB', 20, { hist: [1, 2, 3, 4].map(w => ({ w, pts: 10, games: 1, opp: 'B', s: (w === 4 ? { gp: 1, pass_td: 2 } : { gp: 1 }) as Record<string, number> })) });
  expect(trends(SPORTS.nfl, p).find(t => t.label === 'Passing TDs')!.season).toBe(.5);
});

describe('leagueId', () => {
  it('reads league links and bare numbers, and leaves usernames alone', () => {
    expect(leagueId('https://sleeper.com/leagues/900000000000000001/team')).toBe('900000000000000001');
    expect(leagueId(' 900000000000000001 ')).toBe('900000000000000001');
    expect(leagueId('@tester')).toBeUndefined();
    expect(leagueId('12345')).toBeUndefined();
  });
});

describe('playoffs', () => {
  const b = [{ r: 1, t1: 5, t2: 4, w: 4, l: 5 }, { r: 2, t1: 7, t2: 2, w: 2, l: 7 }, { r: 2, t1: 5, t2: 1, w: 1, l: 5, p: 5 }, { r: 3, t1: 9, t2: 2, p: 1 }, { r: 3, t1: 4, t2: 7, p: 3 }];
  it('names the game being played, and the finish of a team that is done', () => {
    expect(playoffs(b, 2, 3, true)).toEqual({ stage: 'Championship' });
    expect(playoffs(b, 7, 3, true)).toEqual({ stage: '3rd place game' });
    expect(playoffs(b, 2, 2, true)).toEqual({ stage: 'Semifinal' });
    expect(playoffs(b, 1, 3, false)).toEqual({ finished: '5th' });
    expect(playoffs(b, 5, 3, false)).toEqual({ finished: '6th' });
    expect(playoffs(b, 8, 3, false)).toEqual({});
  });
});

describe('posFilters', () => {
  const names = (k: keyof typeof SPORTS, slots: string[]) => posFilters(SPORTS[k], slots).map(f => f.label);
  it('adds the flex spots a league uses, once each', () => {
    expect(names('nfl', ['QB', 'RB', 'FLEX', 'FLEX', 'K'])).toEqual(['QB', 'RB', 'WR', 'TE', 'FLEX', 'K', 'DEF']);
    expect(names('nfl', ['QB', 'RB', 'K'])).toEqual(['QB', 'RB', 'WR', 'TE', 'K', 'DEF']);
    expect(names('nfl', ['SUPER_FLEX'])).toContain('SFLX');
    expect(names('nba', ['G', 'F', 'UTIL'])).toEqual(['PG', 'SG', 'G', 'SF', 'PF', 'F', 'C']);
  });
  it('takes any eligible position', () => {
    const f = posFilters(SPORTS.nfl, ['FLEX']).find(x => x.label === 'FLEX')!;
    expect(['RB', 'WR', 'TE', 'QB', 'K'].map(p => f.test({ pos: p, elig: [p] }))).toEqual([true, true, true, false, false]);
  });
});

describe('scout and topChances', () => {
  const line = (pts: number[]) => pts.map((p, i) => ({ w: i + 1, pts: p, games: 1, opp: 'X', s: {} }));
  it('sorts facts into pros and cons', () => {
    const a = P('a', 'WR', 15, { hist: line([10, 11, 10, 11, 10, 11, 18, 19, 20]) }), b = P('b', 'WR', 9, { injury: 'Questionable', injuryPart: 'Knee', hist: line([20, 2, 19, 1, 22, 3, 5, 4, 6]) }), c = P('c', 'WR', 9, { injury: 'Out' });
    const w = W([a, b, c], ['WR'], ['a', 'b', 'c'], ['a']);
    expect(scout(w, a).pros.map(r => r.brief)).toEqual(expect.arrayContaining([expect.stringMatching(/^Hot/), 'Steady: no duds in 9 games']));
    expect(scout(w, b).cons[0].brief).toBe('Questionable (knee)');
    expect(scout(w, b).cons.some(r => /^Up and down/.test(r.brief!))).toBe(true);
    expect(scout(w, c)).toMatchObject({ pros: [], cons: [{ brief: 'Out' }] });
  });
  it('gives chances that add up and favor the higher projection', () => {
    const ps = [P('a', 'WR', 15), P('b', 'WR', 12), P('c', 'WR', 12), P('d', 'WR', 0, { injury: 'Out' })], t = topChances(W(ps, ['WR'], [], []), ps);
    expect(t.reduce((x, y) => x + y, 0)).toBeCloseTo(1);
    expect(t[0]).toBeGreaterThan(t[1]); expect(t[1]).toBeCloseTo(t[2]); expect(t[3]).toBeLessThan(.02);
  });
});
