/** Saves sample leagues as small JSON files for the self-contained page. Run: npm run snapshot */
import { mkdirSync, writeFileSync } from 'node:fs';
import { loadDemo } from '../src/demo';
import { expected, pickups, restAvg } from '../src/engine';
import { pastProjections } from '../src/sleeper';
import { SPORTS } from '../src/sports';
import { PROSPECTS } from '../src/models';
import { readLog } from '../src/college';
import { loadMarket, shapeOf } from '../src/market';
import type { SportKey, Stats, World } from '../src/types';

mkdirSync('dist-artifact/data', { recursive: true });
export async function freeze(w: World): Promise<World> {
  const rostered = new Set(w.teams.flatMap(t => t.players));
  const free = Object.values(w.players).filter(p => !rostered.has(p.id)).sort((a, b) => Math.max(expected(b), restAvg(b)) - Math.max(expected(a), restAvg(a))).slice(0, 180);
  const keep = [...[...rostered].map(id => w.players[id]).filter(Boolean), ...free], sport = SPORTS[w.sport];
  const detail = new Set([...w.teams.filter(t => t.rosterId === w.me || t.rosterId === w.opp).flatMap(t => t.players), ...pickups(w, 25).map(u => u.player.id)]);
  // Metric getters read raw keys, so record which ones they touch.
  const used = new Set<string>();
  const spy = new Proxy({} as Stats, { get: (_, k) => { used.add(String(k)); return 1; } });
  for (const pos of sport.positions) for (const m of sport.metrics(pos)) m.get(spy);
  const players: World['players'] = {};
  await Promise.all(keep.map(async p => {
    const past = detail.has(p.id) && p.projSource === 'sleeper' ? await pastProjections(w, p).catch(() => ({} as Record<number, number>)) : {};
    players[p.id] = { ...p, projStats: undefined, hist: p.hist.map(h => ({ ...h, proj: past[h.w] != null ? Math.round(past[h.w] * 10) / 10 : undefined, s: Object.fromEntries(Object.entries(h.s).filter(([k]) => used.has(k)).map(([k, v]) => [k, Math.round(v * 10) / 10])) })) };
  }));
  return { ...w, frozen: true, players };
}
for (const s of ['nfl', 'nba', 'clubsoccer:epl'] as SportKey[]) {
  const world = await loadDemo(s, () => {}), text = JSON.stringify(await freeze(world));
  if (s === 'nfl') writeFileSync('dist-artifact/data/market.json', JSON.stringify(await loadMarket(shapeOf(world))));
  writeFileSync(`dist-artifact/data/${s.replace(/\W/g, '-')}.json`, text);
  console.log(s, Math.round(text.length / 1024) + ' KB');
}

/* College season stats for the prospects, since that page cannot reach ESPN either. */
const college = Object.fromEntries(await Promise.all(PROSPECTS.map(async p => [p.id, readLog(await (await fetch(`https://site.web.api.espn.com/apis/common/v3/sports/football/college-football/athletes/${p.id}/gamelog`)).json())])));
writeFileSync('dist-artifact/data/college.json', JSON.stringify(college));
console.log('college', Object.keys(college).length);
