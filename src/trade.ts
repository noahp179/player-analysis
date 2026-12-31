import type { Team, World } from './types';
import { optimize, total } from './engine';
import { steady, worthOf, type Market } from './market';

export interface Side { team: number; ids: string[]; picks: { id: string; name: string; v: number }[] }
export interface Verdict {
  /** Market value each side sends. `spot` is added for the side that ends up with fewer players, who can fill the space from free agents. */
  mine: number; theirs: number; spotMine: number; spotTheirs: number;
  /** Change in points a week from the best starting lineup. */
  me: number; them: number;
  /** -1 to 1, positive when you come out ahead on value. */
  edge: number;
}
const size = (l: string[], s: World) => total(s, optimize(s, l.filter(id => s.players[id]), []).ids);
/** A squad's best lineup once it is back to `n` players. The best free agents count for everyone, before and after, so a trade never gets credit for a pickup you could make anyway. */
function settled(ids: string[], n: number, s: World, free: string[]): number {
  const out = ids.concat(free), by = (a: string, b: string) => (s.players[a]?.proj ?? 0) - (s.players[b]?.proj ?? 0), start = new Set(optimize(s, out.filter(id => s.players[id]), []).ids);
  if (start.size > n) out.sort((a, b) => by(b, a)).splice(n);
  return size(out, s);
}
export interface Desk { s: World; free: string[]; spare: number; base: Map<number, number>; long: boolean; m?: Market }
/** Work shared by every trade in a league. */
export function desk(w: World, m: Market | undefined, long: boolean): Desk {
  const s = steady(w), taken = new Set(w.teams.flatMap(t => t.players)), free = Object.values(s.players).filter(p => !taken.has(p.id) && p.pos !== 'K' && p.pos !== 'DEF').sort((a, b) => b.proj - a.proj).slice(0, 2).map(p => p.id);
  const open = Object.keys((long ? m?.dyn : m?.now) ?? {}).filter(id => !taken.has(id)).map(id => worthOf(m, id, long)).sort((a, b) => b - a);
  return { s, free, spare: open[0] ?? 0, base: new Map(w.teams.map(t => [t.rosterId, settled(t.players, t.players.length, s, free)])), long, m };
}
export function judge(d: Desk, a: Team, b: Team, give: Side, take: Side): Verdict {
  const v = (x: Side) => x.ids.reduce((t, id) => t + worthOf(d.m, id, d.long), 0) + x.picks.reduce((t, p) => t + p.v, 0), gap = give.ids.length - take.ids.length;
  const spotMine = gap > 0 ? gap * d.spare : 0, spotTheirs = gap < 0 ? -gap * d.spare : 0, mine = v(give), theirs = v(take);
  const after = (t: Team, out: string[], inn: string[]) => settled(t.players.filter(x => !out.includes(x)).concat(inn), t.players.length, d.s, d.free) - d.base.get(t.rosterId)!;
  const get = theirs + spotMine, send = mine + spotTheirs;
  return { mine, theirs, spotMine, spotTheirs, me: after(a, give.ids, take.ids), them: after(b, take.ids, give.ids), edge: get || send ? (get - send) / Math.max(get, send) : 0 };
}
export interface Idea { team: Team; give: string[]; take: string[]; v: Verdict }
/** Fair swaps that make both starting lineups better, best for you first. */
export function ideas(w: World, d: Desk, only?: number): Idea[] {
  const me = w.teams.find(t => t.rosterId === w.me)!, out: Idea[] = [], val = (id: string) => worthOf(d.m, id, d.long), side = (team: number, ids: string[]): Side => ({ team, ids, picks: [] });
  const best = (t: Team, n: number) => t.players.filter(id => w.players[id] && val(id) > d.spare * 1.1).sort((a, b) => val(b) - val(a)).slice(0, n), mine = best(me, 10);
  const pairs: string[][] = []; for (let i = 0; i < mine.length; i++) for (let j = i + 1; j < mine.length; j++) pairs.push([mine[i], mine[j]]);
  for (const team of w.teams) {
    if (team === me || (only != null && team.rosterId !== only)) continue;
    const theirs = best(team, 11), try1 = (give: string[], take: string[]) => {
      const g = give.reduce((t, x) => t + val(x), 0) + Math.max(0, take.length - give.length) * d.spare, k = take.reduce((t, x) => t + val(x), 0) + Math.max(0, give.length - take.length) * d.spare;
      if (Math.abs(g - k) / Math.max(g, k) > .1) return;
      if (give.length === 1 && take.length === 1 && w.players[give[0]].pos === w.players[take[0]].pos) return;
      const v = judge(d, me, team, side(me.rosterId, give), side(team.rosterId, take));
      if (v.me > .4 && v.them > .1) out.push({ team, give, take, v });
    };
    for (const y of theirs) { for (const x of mine) try1([x], [y]); for (const p of pairs) if (val(y) > Math.max(...p.map(val))) try1(p, [y]); }
    const two = (l: string[]) => l.slice(0, 7).flatMap((a, i) => l.slice(i + 1, 7).map(b => [a, b]));
    for (const p of two(mine)) for (const q of two(theirs)) try1(p, q);
  }
  out.sort((a, b) => Math.min(b.v.me, 1.5 * b.v.them + .5) + .3 * b.v.me - Math.min(a.v.me, 1.5 * a.v.them + .5) - .3 * a.v.me);
  // A varied list: no more than two with one team, and no player asked for twice.
  const seen = new Map<number, number>(), got = new Set<string>(), list: Idea[] = [];
  for (const i of out) { const k = seen.get(i.team.rosterId) ?? 0; if (k >= (only != null ? 5 : 2) || i.take.some(x => got.has(x))) continue; seen.set(i.team.rosterId, k + 1); i.take.forEach(x => got.add(x)); list.push(i); if (list.length >= 6) break; }
  return list;
}
