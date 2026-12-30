import type { Player, Stats, World } from './types';
import { SPORTS, accepts, eligible, posName, type Sport } from './sports';

export type Risk = 'safe' | 'balanced' | 'upside';

export const score = (stats: Stats | undefined, scoring: Stats): number => {
  if (!stats) return 0;
  let t = 0;
  for (const k in scoring) if (stats[k]) t += stats[k] * scoring[k];
  return Math.round(t * 100) / 100;
};

export const mean = (a: number[]) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const sdOf = (a: number[]) => { const u = mean(a); return Math.sqrt(mean(a.map(v => (v - u) ** 2))); };
export const cdf = (z: number) => {
  const t = 1 / (1 + .2316419 * Math.abs(z)), d = .3989423 * Math.exp(-z * z / 2);
  const p = d * t * (.3193815 + t * (-.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
};

const RULED_OUT = /^(out|ir|pup|sus|suspended|na|cov|dnr|doubtful)$/i;
export const isOut = (p: Player) => !!p.injury && RULED_OUT.test(p.injury);
export const locked = (p?: Player) => !!p && (p.status === 'live' || p.status === 'done');

/** Points we expect from here: final score when done, banked points plus half the projection mid-game. */
export const expected = (p?: Player): number => {
  if (!p) return 0;
  if (p.status === 'done') return p.actual ?? 0;
  if (p.status === 'live') return (p.actual ?? 0) + p.proj / 2;
  return isOut(p) ? 0 : p.proj;
};

/** Half position-level spread, half the player's own week-to-week spread. */
export const spread = (sport: Sport, p?: Player): number => {
  if (!p || p.status === 'done' || expected(p) <= 0) return 0;
  const base = sport.spread(p.pos, p.proj);
  const own = p.hist.length >= 5 ? sdOf(p.hist.map(h => h.pts)) : base;
  return Math.sqrt((base ** 2 + own ** 2) / 2) * (p.status === 'live' ? .7 : 1);
};
/** 20th and 80th percentile outcomes. */
export const range = (sport: Sport, p: Player) => {
  const e = expected(p), s = spread(sport, p) * .84;
  return { floor: Math.max(0, e - s), mid: e, ceil: e + s };
};

export const rankValue = (sport: Sport, p: Player, risk: Risk) => {
  const e = expected(p);
  if (e <= 0) return e;
  const excess = spread(sport, p) - sport.spread(p.pos, p.proj);
  return e + (risk === 'upside' ? .6 : risk === 'safe' ? -.6 : 0) * excess;
};

export interface Lineup { slots: string[]; ids: (string | null)[] }

/**
 * Best legal lineup. Player values do not depend on the slot, so this is a transversal matroid:
 * adding players from best to worst, re-seating others when needed, gives the true optimum.
 */
export function optimize(w: World, pool: string[], current: (string | null)[], risk: Risk = 'balanced'): Lineup {
  const sport = SPORTS[w.sport], slots = w.league.slots;
  const seat: (string | null)[] = slots.map((_, i) => { const c = current[i]; return c && locked(w.players[c]) ? c : null; });
  const fixed = seat.map(Boolean);
  const used = new Set(seat.filter(Boolean));
  const cands = pool.filter(id => w.players[id] && !used.has(id) && !locked(w.players[id]))
    .map(id => ({ id, v: rankValue(sport, w.players[id], risk) }))
    .filter(c => c.v > 0).sort((a, b) => b.v - a.v);
  // Try narrow slots before flexible ones.
  const order = slots.map((_, i) => i).sort((a, b) => accepts(sport, slots[a]).length - accepts(sport, slots[b]).length);
  const place = (id: string, seen: Set<number>): boolean => {
    for (const i of order) {
      if (fixed[i] || seen.has(i) || !eligible(sport, slots[i], w.players[id].elig)) continue;
      seen.add(i);
      const holder = seat[i];
      if (!holder || place(holder, seen)) { seat[i] = id; return true; }
    }
    return false;
  };
  for (const c of cands) place(c.id, new Set());
  // Keep the latest kickoff in the most flexible slot, so late news still leaves options.
  for (const i of order) for (const j of order) {
    const a = seat[i], b = seat[j];
    if (!a || !b || fixed[i] || fixed[j] || accepts(sport, slots[j]).length <= accepts(sport, slots[i]).length) continue;
    if ((w.players[a].date ?? '') > (w.players[b].date ?? '') && eligible(sport, slots[j], w.players[a].elig) && eligible(sport, slots[i], w.players[b].elig)) {
      seat[i] = b; seat[j] = a;
    }
  }
  return { slots, ids: seat };
}

export const total = (w: World, ids: (string | null)[]) => ids.reduce((t, id) => t + (id ? expected(w.players[id]) : 0), 0);
export const winProb = (w: World, mine: (string | null)[], theirs: (string | null)[]) => {
  const sport = SPORTS[w.sport];
  const v = [...mine, ...theirs].reduce((t, id) => t + (id ? spread(sport, w.players[id]) ** 2 : 0), 0);
  const d = total(w, mine) - total(w, theirs);
  return v ? cdf(d / Math.sqrt(v)) : d > 0 ? 1 : d < 0 ? 0 : .5;
};
/** Chance a outscores b. */
export const beats = (w: World, a: Player, b?: Player) => {
  if (!b) return 1;
  const sport = SPORTS[w.sport], v = spread(sport, a) ** 2 + spread(sport, b) ** 2;
  return v ? cdf((expected(a) - expected(b)) / Math.sqrt(v)) : expected(a) > expected(b) ? 1 : 0;
};

/** odds is undefined when the other player is out or idle: there is nothing to compare. */
export interface Move { slot: string; in: Player; out?: Player; gain: number; odds?: number }
export function moves(w: World, current: (string | null)[], best: Lineup): Move[] {
  const sport = SPORTS[w.sport];
  const now = new Set(current.filter(Boolean)), next = new Set(best.ids.filter(Boolean));
  const outs = [...now].filter(id => !next.has(id)).map(id => w.players[id!]).filter(Boolean);
  const res: Move[] = [];
  const left = best.ids.map((id, i) => ({ id, i })).filter(x => x.id && !now.has(x.id))
    .sort((a, b) => expected(w.players[b.id!]) - expected(w.players[a.id!]));
  const take = (fits: (o: Player, p: Player, slot: string) => boolean) => {
    for (const x of [...left]) {
      const p = w.players[x.id!], slot = best.slots[x.i];
      const out = outs.filter(o => expected(o) <= expected(p) && fits(o, p, slot)).sort((a, b) => expected(a) - expected(b))[0];
      if (!out) continue;
      outs.splice(outs.indexOf(out), 1); left.splice(left.indexOf(x), 1);
      res.push({ slot, in: p, out, gain: expected(p) - expected(out), odds: expected(out) > 0 ? beats(w, p, out) : undefined });
    }
  };
  // Fairest comparison first: same position, then same slot, then whoever makes way.
  take((o, p) => o.elig.some(e => p.elig.includes(e)));
  take((o, _, slot) => eligible(sport, slot, o.elig));
  take(() => true);
  // A strategy other than most points can start someone with a lower projection.
  while (outs.length && left.length) {
    const x = left.shift()!, p = w.players[x.id!], out = outs.shift()!;
    res.push({ slot: best.slots[x.i], in: p, out, gain: expected(p) - expected(out), odds: expected(out) > 0 ? beats(w, p, out) : undefined });
  }
  // A pair that loses points while another gains reads as bad advice, so trade partners until both make sense.
  const repair = (m: Move, out: Player) => { m.out = out; m.gain = expected(m.in) - expected(out); m.odds = expected(out) > 0 ? beats(w, m.in, out) : undefined; };
  for (const bad of res) if (bad.gain < 0) {
    const other = res.filter(m => m !== bad && m.out && expected(bad.in) >= expected(m.out) && expected(m.in) >= expected(bad.out)).sort((a, b) => expected(b.out) - expected(a.out))[0];
    if (other) { const o = other.out!; repair(other, bad.out!); repair(bad, o); }
  }
  for (const { id, i } of left) { const p = w.players[id!]; res.push({ slot: best.slots[i], in: p, gain: expected(p) }); }
  return res.sort((a, b) => b.gain - a.gain);
}

/** Seats exactly these players, moving as few as possible. Null when they do not all fit. */
export function arrange(w: World, ids: string[], current: (string | null)[]): (string | null)[] | null {
  const sport = SPORTS[w.sport], slots = w.league.slots, want = new Set(ids);
  const seat = slots.map((_, i) => current[i] && want.has(current[i]!) ? current[i]! : null);
  const place = (id: string, seen: Set<number>): boolean => {
    // Empty seats first, so nobody moves without need.
    for (const i of slots.map((_, i) => i).sort((a, b) => +!!seat[a] - +!!seat[b])) {
      const holder = seat[i];
      if (seen.has(i) || (holder && locked(w.players[holder])) || !eligible(sport, slots[i], w.players[id].elig)) continue;
      seen.add(i);
      if (!holder || place(holder, seen)) { seat[i] = id; return true; }
    }
    return false;
  };
  for (const id of want) if (!seat.includes(id) && !place(id, new Set())) return null;
  return seat;
}
/** The lineup after one move. Falls back to the whole best lineup when the move cannot stand alone. */
export function applyMove(w: World, current: (string | null)[], m: Move, best: Lineup): (string | null)[] {
  const ids = current.filter((id): id is string => !!id && id !== m.out?.id).concat(m.in.id);
  if (ids.length === best.ids.filter(Boolean).length && ids.every(id => best.ids.includes(id))) return best.ids;
  return arrange(w, ids, current) ?? best.ids;
}

export const restAvg = (p: Player) => mean(p.future.map(f => f.pts));
export interface Pickup {
  player: Player; drop?: Player;
  /** Points added to this week's best lineup. */
  now: number;
  /** Average weekly points added over the remaining weeks we have projections for. */
  later: number;
  startsFor?: Player; score: number;
}
export function pickups(w: World, limit = 120): Pickup[] {
  const my = w.teams.find(t => t.rosterId === w.me)!;
  const taken = new Set(w.teams.flatMap(t => t.players));
  const roster = my.players.filter(id => w.players[id]);
  const active = roster.filter(id => !my.reserve.includes(id));
  const base = optimize(w, active, my.starters), baseTotal = total(w, base.ids);
  const starters = new Set(base.ids);
  const worth = (p: Player) => Math.max(expected(p), restAvg(p));
  const bench = active.filter(id => !starters.has(id) && !locked(w.players[id])).map(id => w.players[id]).sort((a, b) => worth(a) - worth(b));
  const slotsAt = (f: (p: Player) => number) => {
    const alt: World = { ...w, players: Object.fromEntries(Object.entries(w.players).map(([k, p]) => [k, { ...p, status: 'pre' as const, proj: f(p) }])) };
    return alt;
  };
  const hasLater = Object.values(w.players).some(p => p.future.length);
  const later = hasLater ? slotsAt(restAvg) : undefined;
  const laterBase = later ? total(later, optimize(later, active, []).ids) : 0;
  const free = Object.values(w.players).filter(p => !taken.has(p.id) && !locked(p) && worth(p) > 0 && !isOut(p))
    .sort((a, b) => worth(b) - worth(a));
  // Best few at every position is enough: a worse player at the same position can never add more.
  const seen: Record<string, number> = {};
  const short = free.filter(p => (seen[p.pos] = (seen[p.pos] ?? 0) + 1) <= 12);
  return short.map(player => {
    const drop = bench[0];
    const pool = active.filter(id => id !== drop?.id).concat(player.id);
    const best = optimize(w, pool, my.starters);
    const now = Math.max(0, total(w, best.ids) - baseTotal);
    const out = now > 0 ? base.ids.find(id => id && !best.ids.includes(id)) : undefined;
    const lat = later ? Math.max(0, total(later, optimize(later, pool, []).ids) - laterBase) : 0;
    const depth = Math.max(0, worth(player) - (drop ? worth(drop) : 0));
    return { player, drop, now, later: lat, startsFor: out ? w.players[out] : undefined, score: now * 3 + lat * 2 + depth * .02 };
  }).filter(x => x.score > 0).sort((a, b) => b.score - a.score).slice(0, limit);
}

export interface Trend { label: string; unit?: string; season: number; recent: number; change: number; good: boolean; series: { w: number; v: number }[] }
export function trends(sport: Sport, p: Player): Trend[] {
  return sport.metrics(p.pos).map(mt => {
    const series = p.hist.map(h => ({ w: h.w, v: mt.get(h.s) })).filter((x): x is { w: number; v: number } => x.v != null);
    const season = mean(series.map(x => x.v)), recent = mean(series.slice(-3).map(x => x.v));
    const change = season ? (recent - season) / Math.abs(season) : 0;
    return { label: mt.label, unit: mt.unit, season, recent, change, good: mt.lowerIsBetter ? change < 0 : change > 0, series };
  }).filter(t => t.series.length);
}

/** `brief` is the same fact in a few words, for tight rows. */
export interface Reason { for: boolean; text: string; brief?: string }
const f1 = (n: number) => n.toFixed(1);
export const ord = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
export const matchup = (w: World, p: Player) => p.opp ? w.allow[`${p.opp}|${p.pos}`] : undefined;

/** Evidence for starting `a`, over `b` when given. Points against it are kept and flagged. */
export function reasons(w: World, a: Player, b?: Player): Reason[] {
  const sport = SPORTS[w.sport], out: Reason[] = [];
  const last = (p: Player) => mean(p.hist.slice(-3).map(h => h.pts)), season = (p: Player) => mean(p.hist.map(h => h.pts));
  if (b && isOut(b)) out.push({ for: true, text: `${b.name} is listed ${b.injury}${b.injuryPart ? ` (${b.injuryPart.toLowerCase()})` : ''} and should not be in your lineup.` });
  else if (b && !b.games) out.push({ for: true, text: `${b.name} has no game this week.` });
  else if (b && !locked(b) && expected(b) <= 0) out.push({ for: true, text: `${b.name} is projected for no points this week${b.injury ? ` (${b.injury.toLowerCase()})` : ''}.` });
  if (b && expected(b) > 0) {
    const d = expected(a) - expected(b);
    out.push({ for: d >= 0, text: `Projected for ${f1(expected(a))} against ${f1(expected(b))} under your scoring.` });
    const ra = range(sport, a), rb = range(sport, b);
    if (Math.abs(ra.floor - rb.floor) >= 1) out.push({ for: ra.floor > rb.floor, text: `${ra.floor > rb.floor ? 'Safer' : 'Riskier'} floor: ${f1(ra.floor)} against ${f1(rb.floor)} in a bad week.` });
  } else out.push({ for: expected(a) > 0, text: a.status === 'done' ? `Scored ${f1(expected(a))} points this week.` : `Projected for ${f1(expected(a))} points under your scoring.` });
  if (a.hist.length >= 4) {
    const d = last(a) - season(a);
    if (Math.abs(d) >= Math.max(1.5, season(a) * .15)) out.push({ for: d > 0, text: `${d > 0 ? 'Running hot' : 'Cooling off'}: ${f1(last(a))} a week over the last three, ${f1(season(a))} on the season.`, brief: `${d > 0 ? 'Hot' : 'Cold'}: ${f1(last(a))} last 3, ${f1(season(a))} average` });
  }
  const mu = matchup(w, a);
  if (mu) {
    const third = mu.of / 3;
    if (mu.rank <= third) out.push({ for: true, brief: `${a.opp} allow ${mu.rank === 1 ? '' : ord(mu.rank) + ' '}most to ${posName(sport, a.pos)}`, text: `${a.opp} allow the ${mu.rank === 1 ? '' : ord(mu.rank) + ' '}most points to ${posName(sport, a.pos)}, ${f1(mu.avg)} a game.` });
    else if (mu.rank > 2 * third) { const r = mu.of - mu.rank + 1; out.push({ for: false, brief: `${a.opp} allow ${r === 1 ? '' : ord(r) + ' '}fewest to ${posName(sport, a.pos)}`, text: `${a.opp} allow the ${r === 1 ? '' : ord(r) + ' '}fewest points to ${posName(sport, a.pos)}, ${f1(mu.avg)} a game.` }); }
  }
  const use = trends(sport, a).slice(0, 3).filter(t => Math.abs(t.change) >= .2 && t.season > 1).sort((x, y) => Math.abs(y.change) - Math.abs(x.change))[0];
  if (use) out.push({ for: use.good, brief: `${use.label} ${use.change > 0 ? 'up' : 'down'} to ${use.unit === '%' ? Math.round(use.recent) + '%' : f1(use.recent)} from ${use.unit === '%' ? Math.round(use.season) + '%' : f1(use.season)}`, text: `${use.label} ${use.change > 0 ? 'up' : 'down'} to ${use.unit === '%' ? Math.round(use.recent) + '%' : f1(use.recent)} over the last three, from ${use.unit === '%' ? Math.round(use.season) + '%' : f1(use.season)}.` });
  if (a.injury && !isOut(a)) out.push({ for: false, brief: `${a.injury}${a.injuryPart ? ` (${a.injuryPart.toLowerCase()})` : ''}`, text: `Listed ${a.injury}${a.injuryPart ? ` (${a.injuryPart.toLowerCase()})` : ''}. Check again before kickoff.` });
  return out;
}

/** Everything for and against one player this week, strongest first. The projection itself is left out: it is shown beside this. */
export function scout(w: World, p: Player): { pros: Reason[]; cons: Reason[] } {
  if (isOut(p)) return { pros: [], cons: [{ for: false, text: `Listed ${p.injury}${p.injuryPart ? ` (${p.injuryPart.toLowerCase()})` : ''}. Not expected to play.`, brief: `${p.injury}${p.injuryPart ? ` (${p.injuryPart.toLowerCase()})` : ''}` }] };
  if (!p.games && p.status !== 'done') return { pros: [], cons: [{ for: false, text: 'No game this week.', brief: 'No game this week' }] };
  const sport = SPORTS[w.sport], names = posName(sport, p.pos), rest = reasons(w, p).slice(1), hurt = rest.filter(r => /^Listed /.test(r.text)), out: Reason[] = [...hurt];
  if (expected(p) <= 0) out.push({ for: false, text: 'Projected for no points this week.', brief: 'Projected for no points' });
  else if (!locked(p)) {
    // How this projection stacks up against the number of starters the league needs at the position.
    const rank = 1 + Object.values(w.players).filter(x => x.pos === p.pos && x.id !== p.id && expected(x) > expected(p)).length;
    const need = w.teams.length * Math.max(1, w.league.slots.filter(s => s === p.pos).length);
    if (rank <= need / 2) out.push({ for: true, text: `The ${rank === 1 ? 'top' : ord(rank) + '-highest'} projection among ${names} this week.`, brief: `${ord(rank)} among ${names} this week` });
    else if (rank > need * 1.25) out.push({ for: false, text: `Only the ${ord(rank)}-highest projection among ${names} this week.`, brief: `Only ${ord(rank)} among ${names} this week` });
  }
  out.push(...rest.filter(r => !hurt.includes(r)));
  const n = p.hist.length, avg = mean(p.hist.map(h => h.pts)), duds = p.hist.filter(h => h.pts < avg / 2).length;
  if (n >= 6 && avg > 0) {
    if (duds / n <= .1) out.push({ for: true, text: `Steady: ${duds ? `under half their average in only ${duds} of ${n} games` : `never under half their average in ${n} games`}.`, brief: duds ? `Steady: ${duds} dud${duds > 1 ? 's' : ''} in ${n} games` : `Steady: no duds in ${n} games` });
    else if (duds / n >= .3) out.push({ for: false, text: `Up and down: under half their average in ${duds} of ${n} games.`, brief: `Up and down: ${duds} duds in ${n} games` });
  }
  return { pros: out.filter(r => r.for), cons: out.filter(r => !r.for) };
}

/** Chance each player has the highest score of the group, treating scores as independent and roughly normal. */
export function topChances(w: World, ps: Player[]): number[] {
  const sport = SPORTS[w.sport], d = ps.map(p => ({ m: expected(p), s: Math.max(.4, spread(sport, p)) }));
  const lo = Math.min(...d.map(x => x.m - 5 * x.s)), hi = Math.max(...d.map(x => x.m + 5 * x.s)), N = 1500, h = (hi - lo) / N;
  const out = d.map((x, i) => { let t = 0; for (let k = 0; k < N; k++) { const v = lo + (k + .5) * h; t += Math.exp(-(((v - x.m) / x.s) ** 2) / 2) / x.s * d.reduce((q, y, j) => j === i ? q : q * cdf((v - y.m) / y.s), 1); } return t; });
  const sum = out.reduce((a, b) => a + b, 0);
  return out.map(x => x / sum);
}
