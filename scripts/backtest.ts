/**
 * Which signals predict fantasy points? Replays past weeks and compares Sleeper's projection with
 * versions nudged by recent form, season average and matchup. Run: npm run backtest -- 2026 5 16
 */
import { score, mean } from '../src/engine';
import { SPORTS } from '../src/sports';
import type { Stats } from '../src/types';

const [season = '2026', from = '5', to = '16'] = process.argv.slice(2).filter(a => /^\d+$/.test(a));
const sport = SPORTS.nfl, scoring = sport.demo.scoring;
type Row = { player_id: string; opponent: string; stats: Stats; player: { position: string } };
const load = async (kind: string, w: number): Promise<Row[]> => (await fetch(`https://api.sleeper.com/${kind}/nfl/${season}/${w}?season_type=regular&${sport.query}`)).json() as Promise<Row[]>;
const weeks = await Promise.all(Array.from({ length: +to }, async (_, i) => ({ w: i + 1, stats: await load('stats', i + 1), proj: await load('projections', i + 1) })));

const past = new Map<string, number[]>(), allowed = new Map<string, number[]>();
const rows: { y: number; p: number; recent: number; avg: number; mu: number; pos: string }[] = [];
const min: Record<string, number> = { QB: 12, RB: 6, WR: 6, TE: 5, K: 5, DEF: 3 };
for (const { w, stats, proj } of weeks) {
  const got = new Map(stats.filter(r => r.stats.gp).map(r => [r.player_id, r]));
  const league: Record<string, number> = {};
  for (const pos of sport.positions) league[pos] = mean([...allowed].filter(([k]) => k.endsWith('|' + pos)).map(([, v]) => mean(v)));
  if (w >= +from) for (const r of proj) {
    const pos = r.player.position, p = score(r.stats, scoring), h = past.get(r.player_id) ?? [], a = got.get(r.player_id);
    if (!a || p < (min[pos] ?? 99) || h.length < 3) continue;
    const last = h.slice(-5), al = allowed.get(`${r.opponent}|${pos}`);
    rows.push({ pos, p, y: score(a.stats, scoring), avg: mean(h), recent: last.reduce((t, v, i) => t + v * (i + 1), 0) / (last.length * (last.length + 1) / 2), mu: al ? mean(al) / league[pos] : 1 });
  }
  const week = new Map<string, number>();
  for (const [id, r] of got) {
    const y = score(r.stats, scoring), k = `${r.opponent}|${r.player.position}`;
    past.set(id, [...(past.get(id) ?? []), y]); week.set(k, (week.get(k) ?? 0) + y);
  }
  for (const [k, v] of week) allowed.set(k, [...(allowed.get(k) ?? []), v]);
}
const rmse = (f: (r: typeof rows[0]) => number) => Math.sqrt(mean(rows.map(r => (r.y - f(r)) ** 2))).toFixed(3);
console.log(`${rows.length} player-weeks, ${season} weeks ${from}-${to}. Typical miss in points (RMSE), lower is better.`);
console.table({
  'Projection alone': rmse(r => r.p), 'Season average alone': rmse(r => r.avg), 'Recent form alone': rmse(r => r.recent),
  '80% projection + 20% recent form': rmse(r => .8 * r.p + .2 * r.recent), '80% projection + 20% season average': rmse(r => .8 * r.p + .2 * r.avg),
  'Projection nudged 20% by matchup': rmse(r => r.p * (1 + .2 * (r.mu - 1))),
});
// Are the stated odds honest? Compare same-position pairs in the same sample.
const { cdf } = await import('../src/engine');
const bins = new Map<string, { said: number; hit: number; n: number }>();
for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < Math.min(rows.length, i + 60); j++) {
  const [a, b] = rows[i].p >= rows[j].p ? [rows[i], rows[j]] : [rows[j], rows[i]];
  if (a.pos !== b.pos || a.y === b.y) continue;
  const o = cdf((a.p - b.p) / Math.hypot(sport.spread(a.pos, a.p), sport.spread(b.pos, b.p)));
  const k = `${Math.floor(o * 20) * 5}%+`, x = bins.get(k) ?? { said: 0, hit: 0, n: 0 };
  x.said += o; x.hit += +(a.y > b.y); x.n++; bins.set(k, x);
}
console.log('Start/sit odds: what the app says against what happened');
console.table(Object.fromEntries([...bins].sort().map(([k, x]) => [k, { said: (100 * x.said / x.n).toFixed(0) + '%', happened: (100 * x.hit / x.n).toFixed(0) + '%', pairs: x.n }])));
