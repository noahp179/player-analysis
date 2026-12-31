import { describe, expect, it } from 'vitest';
import { line, perGame, readBoard, readBox, readLog } from '../src/college';
import { grade, plain, type DraftFile } from '../src/draft';
import { PROSPECTS } from '../src/models';
import raw from '../src/data/drafts.json';

const d = raw as unknown as DraftFile;
describe('college stats', () => {
  const stat = (id: string, ...stats: string[]) => ({ eventId: id, stats }), ev = (day: string) => ({ week: 1, atVs: '@', gameDate: day, score: '7-0', gameResult: 'W', opponent: { abbreviation: 'TEX' } });
  const log = readLog({ names: ['receptions', 'receivingYards', 'receivingTouchdowns'], events: { a: ev('2026-09-05'), b: ev('2026-12-20'), c: ev('2025-09-05') }, seasonTypes: [
    { displayName: '2026 Postseason', categories: [{ type: 'event', events: [stat('b', '5', '1,050', '1')] }] },
    { displayName: '2026 Regular Season', categories: [{ type: 'event', events: [stat('a', '3', '30', '0')] }, { type: 'total', events: [stat('a', '99', '99', '9')] }] },
    { displayName: '2025 Regular Season', categories: [{ type: 'event', events: [stat('c', '9', '90', '1')] }] }] }, 0);
  it('reads the newest season, oldest game first, bowls included and totals left out', () => {
    expect(log.season).toBe(2026); expect(log.games.map(g => g.wk)).toEqual(['1', 'Bowl']); expect(log.games.map(g => g.pts)).toEqual([6, 116]); expect(perGame(log)).toBe(61);
    expect(line('WR', log.games)).toBe('8 catches, 1,080 yards, 1 TD');
  });
  it('copes with a player who has no games', () => expect(readLog({})).toMatchObject({ season: 0, games: [] }));
  it('shows a game in progress first, then the next one', () => {
    const game = (state: 'pre' | 'in' | 'post', date: string, opp: string) => ({ id: 'e', date, status: { type: { state, shortDetail: '' } }, competitions: [{ competitors: [{ homeAway: 'home', score: '7', team: { id: '1', abbreviation: 'A' } }, { homeAway: 'away', score: '3', team: { id: opp, abbreviation: `T${opp}` } }] }] });
    expect(readBoard({ events: [game('post', '1', '2'), game('pre', '3', '3'), game('pre', '4', '4')] }).get('1')).toMatchObject({ opp: 'T3', score: undefined });
    expect(readBoard({ events: [game('pre', '3', '3'), game('in', '2', '5')] }).get('1')).toMatchObject({ opp: 'T5', score: '7-3' });
  });
});
it('reads a live box score, adding up passing and rushing', () => {
  const s = readBox({ boxscore: { players: [{ statistics: [{ name: 'passing', keys: ['completions/passingAttempts', 'passingYards'], athletes: [{ athlete: { id: '7' }, stats: ['9/10', '70'] }] }, { name: 'rushing', keys: ['rushingAttempts', 'rushingYards'], athletes: [{ athlete: { id: '7' }, stats: ['2', '11'] }] }, { name: 'interceptions', keys: ['interceptions'], athletes: [{ athlete: { id: '7' }, stats: ['3'] }] }] }] } }).get('7');
  expect(s).toEqual({ completions: 9, passingAttempts: 10, passingYards: 70, rushingAttempts: 2, rushingYards: 11 });
});
describe('draft grades', () => {
  it('regrading a pick where it was usually taken gives its published draft-day grade', () => {
    const some = d.picks.filter((p, i) => i % 37 === 0 && p.f.r), same = some.filter(p => grade(d, p, 'r', p.f.r![0])!.day === p.f.r![1]).length;
    expect(some.length).toBeGreaterThan(40); expect(same / some.length).toBeGreaterThan(.9);
  });
  it('likes the same player more at a later pick', () => { const p = d.picks.find(x => x.y === 2026 && x.f.r)!; expect(grade(d, p, 'r', 150)!.day <= grade(d, p, 'r', 1)!.day).toBe(true); });
  it('matches names across sources', () => { expect(plain('Luther Burden III')).toBe(plain('Luther Burden')); expect(plain('D.J. Moore')).toBe(plain('DJ Moore')); });
});
it('every prospect can be found on ESPN', () => { expect(PROSPECTS.length).toBe(49); expect(PROSPECTS.every(p => /^\d+$/.test(p.id) && p.mean.length === 5)).toBe(true); });
