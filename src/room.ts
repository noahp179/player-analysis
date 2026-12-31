/** The draft room: who to take, given who is left and what your roster still needs. */
import { SPORTS, accepts } from './sports';

export interface Cand { id: string; name: string; pos: string; team: string; /** Where most drafts take them. */ adp: number; /** Expert rank, when it differs from ADP. */ rank?: number; bye?: number }
export interface Seat { slot: number; teams: number; rounds: number; reversal?: number }
/** The team slot, from 1, on the clock at overall pick `no`. Handles third-round reversal. */
export function slotAt(no: number, d: { teams: number; reversal?: number; type?: string }): number {
  const r = Math.ceil(no / d.teams), k = (no - 1) % d.teams + 1;
  if (d.type === 'linear') return k;
  const back = d.reversal && r >= d.reversal ? r % 2 === 1 : r % 2 === 0;
  return back ? d.teams + 1 - k : k;
}
export interface Need { start: Record<string, number>; flex: string[][]; bench: number }
/** Starting spots by position, from the league's own slots. */
export function needs(slots: string[], bench: number): Need {
  const start: Record<string, number> = {}, flex: string[][] = [];
  for (const s of slots) { const a = accepts(SPORTS.nfl, s).filter(p => ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].includes(p)); if (a.length === 1) start[a[0]] = (start[a[0]] ?? 0) + 1; else if (a.length) flex.push(a); }
  return { start, flex, bench };
}
/** Flex spots still open once each position's extra players have been seated. */
function flexLeft(n: Need, have: Record<string, number>): string[][] {
  const extra: Record<string, number> = {}; for (const p in have) extra[p] = Math.max(0, have[p] - (n.start[p] ?? 0));
  return [...n.flex].sort((a, b) => a.length - b.length).filter(f => { const p = f.filter(x => extra[x] > 0).sort((a, b) => extra[b] - extra[a])[0]; if (!p) return true; extra[p]--; return false; });
}
const LATE = new Set(['K', 'DEF']);
const cap = (n: Need, p: string) => { const s = n.start[p] ?? 0, f = n.flex.filter(x => x.includes(p)).length; return LATE.has(p) ? s : p === 'QB' ? s + f + (s + f > 1 ? 1 : n.bench >= 5 ? 1 : 0) : p === 'TE' ? s + 1 : s + f + Math.ceil(n.bench * .6); };

export interface Advice { p: Cand; score: number; /** How likely they are gone by your next pick. */ gone: number; fill: 'start' | 'flex' | 'bench'; fell: number; /** Players at the position likely gone before your next pick, and the drop that leaves. */ drop: number; next?: Cand }
const norm = (z: number) => { const t = 1 / (1 + .2316419 * Math.abs(z)), d = .3989423 * Math.exp(-z * z / 2), p = d * t * (.3193815 + t * (-.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
/** The chance a player is taken in the picks between now and `later`, given they are still here at `now`. */
export const goneBy = (adp: number, now: number, later: number) => { const sd = Math.max(2, adp * .16), here = 1 - norm((now - adp) / sd); return here < .02 ? .97 : Math.min(.99, Math.max(.01, 1 - (1 - norm((later - adp) / sd)) / here)); };

/**
 * Ranks the best picks right now. Each player is worth what their draft spot normally returns (`value`),
 * weighted by whether they would start for you, plus a nudge for what waiting would cost. The nudge is small on
 * purpose: in scripts/roomtest.ts a bigger one drafted worse teams than plain draft position did.
 */
export function advise(left: Cand[], mine: Cand[], n: Need, now: number, later: number, picksLeft: number, value: (spot: number) => number): Advice[] {
  const have: Record<string, number> = {}; for (const p of mine) have[p.pos] = (have[p.pos] ?? 0) + 1;
  const open = flexLeft(n, have), short = (p: string) => Math.max(0, (n.start[p] ?? 0) - (have[p] ?? 0));
  const must = Object.keys(n.start).reduce((t, p) => t + short(p), 0) + open.length, forced = must >= picksLeft, lateShort = [...LATE].reduce((t, p) => t + short(p), 0);
  const spot = (c: Cand) => c.rank ?? c.adp, val = (c: Cand) => value(spot(c)) + Math.max(0, 40 - spot(c)) * .25;
  const by = [...left].sort((a, b) => a.adp - b.adp), out: Advice[] = [];
  for (const pos of new Set(by.map(p => p.pos))) {
    if (!(pos in n.start) && !n.flex.some(f => f.includes(pos))) continue;
    const fill = short(pos) ? 'start' as const : open.some(f => f.includes(pos)) ? 'flex' as const : 'bench' as const;
    if ((have[pos] ?? 0) >= cap(n, pos) || (forced && fill === 'bench')) continue;
    // Kickers and defenses wait for the end; a second quarterback or tight end waits until the starters are in.
    if (LATE.has(pos) ? picksLeft > lateShort : fill === 'bench' && (pos === 'QB' || pos === 'TE') && (must - lateShort > 0 || picksLeft > n.bench)) continue;
    const list = by.filter(p => p.pos === pos).sort((a, b) => spot(a) - spot(b)).slice(0, 14);
    // Value expected at this position next time: the best one still there, weighted by the odds of each surviving.
    let rest = 1, exp = 0; for (const c of list) { const s = 1 - goneBy(c.adp, now, later); exp += rest * s * val(c); rest *= 1 - s; }
    const next = list.find(c => goneBy(c.adp, now, later) < .5), w = fill === 'start' ? 1 : fill === 'flex' ? .8 : pos === 'RB' || pos === 'WR' ? .5 : .15;
    for (const c of list.slice(0, 5)) out.push({ p: c, score: w * (.3 * (val(c) - exp) + val(c)) - 1e-3 * c.adp, gone: goneBy(c.adp, now, later), fill, fell: now - c.adp, drop: val(c) - exp, next: next?.id === c.id ? undefined : next });
  }
  return out.sort((a, b) => b.score - a.score);
}

/** What another manager would most likely do: draft position with some noise, sensible limits, needs before the end. */
export function botPick(left: Cand[], mine: Cand[], n: Need, picksLeft: number, noise: (c: Cand) => number): Cand | undefined {
  const have: Record<string, number> = {}; for (const p of mine) have[p.pos] = (have[p.pos] ?? 0) + 1;
  const open = flexLeft(n, have), short = (p: string) => Math.max(0, (n.start[p] ?? 0) - (have[p] ?? 0)), must = Object.keys(n.start).reduce((t, p) => t + short(p), 0) + open.length;
  const round = mine.length + 1, ok = (p: string) => (have[p] ?? 0) < cap(n, p) && (must < picksLeft || short(p) > 0 || open.some(f => f.includes(p))) && !(round <= 8 && !short(p) && (p === 'QB' || p === 'TE') && !open.some(f => f.includes(p) && p === 'QB')) && !(LATE.has(p) && round < 9);
  let best: Cand | undefined, at = Infinity;
  for (const c of left) if (ok(c.pos)) { const x = noise(c); if (x < at) { at = x; best = c; } }
  return best;
}
