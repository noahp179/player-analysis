import type { Player, Team, World } from './types';
import { SPORTS, accepts, posName } from './sports';
import { mean, optimize, ord, total } from './engine';
import { steady } from './market';
import type { History } from './season';
import type { LeagueDraft } from './sleeper';

export interface Spot { pos: string; pts: number; rank: number; best: Player[] }
export interface Habits { adds: number; claims: number; trades: number; spent: number; likes?: string; /** Share of the points their best lineup would have scored. */ sharp?: number; blanks: number; first: string[] }
export interface Rival { team: Team; power: number; powerRank: number; spots: Spot[]; weak: Spot[]; strong: Spot[]; avg?: number; rec?: { w: number; l: number }; habits?: Habits; tips: string[] }

/** Compares every team at every position, using what its players usually score. */
export function rivals(w: World, h?: History, draft?: LeagueDraft | null): Rival[] {
  const sport = SPORTS[w.sport], s = steady(w), n = w.teams.length, need: Record<string, number> = {};
  for (const slot of w.league.slots) { const a = accepts(sport, slot).filter(p => sport.positions.includes(p)); if (a.length === 1) need[a[0]] = (need[a[0]] ?? 0) + 1; }
  // Shared spots count toward the positions that can fill them, so depth shows.
  if (w.sport === 'nfl' && w.league.slots.some(x => accepts(sport, x).length > 1)) for (const p of ['RB', 'WR']) if (need[p]) need[p]++;
  const pos = sport.positions.filter(p => need[p]), at = (t: Team, p: string) => t.players.map(id => s.players[id]).filter(x => x && (x.pos === p || x.elig.includes(p))).sort((a, b) => b.proj - a.proj);
  const pts = new Map(w.teams.map(t => [t.rosterId, Object.fromEntries(pos.map(p => [p, at(t, p).slice(0, need[p]).reduce((x, y) => x + y.proj, 0)]))]));
  const power = new Map(w.teams.map(t => [t.rosterId, total(s, optimize(s, t.players, []).ids)])), rank = (v: number, all: number[]) => 1 + all.filter(x => x > v + 1e-9).length;
  const list = w.teams.map((team): Rival => {
    const spots = pos.map(p => ({ pos: p, pts: pts.get(team.rosterId)![p], rank: rank(pts.get(team.rosterId)![p], [...pts.values()].map(x => x[p])), best: at(team, p).slice(0, 3).map(x => w.players[x.id]) }));
    const main = spots.filter(x => !/^(K|DEF)$/.test(x.pos)), wk = h?.weeks.filter(x => x.team === team.rosterId) ?? [];
    let l = 0, v = 0; for (const g of h?.games ?? []) { if (g.w >= w.league.rules.start || (g.a !== team.rosterId && g.b !== team.rosterId)) continue; const a = wk.find(x => x.w === g.w), b = h!.weeks.find(x => x.w === g.w && x.team === (g.a === team.rosterId ? g.b : g.a)); if (a && b) { if (a.pts > b.pts) v++; else l++; } }
    return { team, power: power.get(team.rosterId)!, powerRank: rank(power.get(team.rosterId)!, [...power.values()]), spots, weak: main.filter(x => x.rank > n * .7).sort((a, b) => b.rank - a.rank), strong: main.filter(x => x.rank <= n * .3).sort((a, b) => a.rank - b.rank), avg: wk.length ? mean(wk.map(x => x.pts)) : undefined, rec: v + l ? { w: v, l } : undefined, habits: h && !h.made ? habits(w, h, team, draft) : undefined, tips: [] };
  });
  const me = list.find(r => r.team.rosterId === w.me)!, adds = list.map(r => r.habits?.adds ?? 0), sharp = list.map(r => r.habits?.sharp ?? 0);
  for (const r of list) if (r !== me) {
    const name = (p: string) => posName(sport, p), x = r.habits, sell = me.strong.find(m => r.weak.some(q => q.pos === m.pos)), buy = r.strong.find(q => me.weak.some(m => m.pos === q.pos));
    if (sell && buy) r.tips.push(`A natural trade partner. They need ${name(sell.pos)}, where you are ${ord(sell.rank)}, and they are ${ord(buy.rank)} at ${name(buy.pos)}, where you are ${ord(me.spots.find(m => m.pos === buy.pos)!.rank)}.`);
    else if (sell) r.tips.push(`They rank ${ord(r.weak.find(q => q.pos === sell.pos)!.rank)} of ${n} at ${name(sell.pos)} and you rank ${ord(sell.rank)}. Offer them one.`);
    else if (buy) r.tips.push(`You are short on ${name(buy.pos)}, where they rank ${ord(buy.rank)} of ${n}. Ask about ${buy.best[Math.min(buy.best.length - 1, 1)]?.name ?? 'their depth'}.`);
    else if (r.weak[0]) r.tips.push(`Weakest at ${name(r.weak[0].pos)}, ${ord(r.weak[0].rank)} of ${n}.`);
    if (x) {
      const k = rank(x.adds, adds); if (k <= 2 && x.adds) r.tips.push(`One of the busiest teams on waivers, with ${x.adds} pickups${x.likes ? `, mostly ${name(x.likes)}` : ''}. Claim early if you want the same player.`); else if (k >= n - 1) r.tips.push(`Rarely works the waiver wire: ${x.adds} ${x.adds === 1 ? 'pickup' : 'pickups'} all season.`);
      if (x.sharp != null && rank(x.sharp, sharp) >= n - 1) r.tips.push(`Leaves points on the bench. Their lineups scored ${Math.round(100 * x.sharp)}% of what they could have.`);
      if (x.trades >= 2) r.tips.push(`Open to deals: ${x.trades} trades this season.`); else if (!x.trades && h!.deals.some(d => d.type === 'trade')) r.tips.push('Has not traded this season.');
    }
  }
  return list.sort((a, b) => a.powerRank - b.powerRank);
}
function habits(w: World, h: History, t: Team, draft?: LeagueDraft | null): Habits {
  const mine = h.deals.filter(d => d.teams.includes(t.rosterId)), adds = mine.filter(d => d.type !== 'trade').flatMap(d => Object.entries(d.adds).filter(([, r]) => r === t.rosterId).map(([id]) => id)), by: Record<string, number> = {};
  for (const id of adds) { const p = w.players[id]?.pos; if (p) by[p] = (by[p] ?? 0) + 1; }
  let got = 0, could = 0, blanks = 0;
  for (const x of h.weeks) if (x.team === t.rosterId && x.starters.length) {
    const ids = Object.keys(x.all).filter(id => w.players[id]), s: World = { ...w, players: Object.fromEntries(ids.map(id => [id, { ...w.players[id], proj: x.all[id], hist: [], status: 'pre' as const, injury: undefined, games: 1 }])) };
    got += x.pts; could += Math.max(x.pts, total(s, optimize(s, ids, []).ids)); blanks += x.starters.filter(id => id === '0' || !(x.all[id] ?? 0)).length;
  }
  const like = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
  return { adds: adds.length, claims: mine.filter(d => d.type === 'waiver').length, trades: mine.filter(d => d.type === 'trade').length, spent: mine.reduce((s, d) => s + d.bid, 0), likes: like && like[1] >= adds.length * .35 ? like[0] : undefined, sharp: could ? got / could : undefined, blanks, first: draft?.picks.filter(p => p.team === t.rosterId).sort((a, b) => a.no - b.no).slice(0, 4).map(p => p.pos) ?? [] };
}
