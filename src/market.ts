/* What players are worth beyond this week: real trades (FantasyCalc), draft position (Sleeper) and dynasty expert rankings (FantasyPros, through DynastyProcess). All free, no key. */
import { useEffect, useState } from 'react';
import type { Player, World } from './types';
import { get } from './sleeper';
import { plain } from './draft';

export interface Worth { v: number; trend: number; rank: number; pos: string; posRank: number; name: string; age?: number }
export interface Market {
  /** By Sleeper id. `now` is a one-season league, `dyn` a dynasty league. */
  now: Record<string, Worth>; dyn: Record<string, Worth>; picks: { id: string; name: string; v: number }[];
  /** Next season's average draft position, and dynasty expert rank by name. */
  adp: Record<string, { name: string; pos: string; team: string; one: number; dyn: number; exp?: number }>; expert: Record<string, number>;
  season: number; at: number;
}
type RawWorth = { player: { sleeperId: string | null; name: string; position: string; maybeAge?: number | null }; value: number; overallRank: number; positionRank: number; trend30Day: number };
type RawAdp = { player_id: string; stats: Record<string, number>; player: { first_name: string; last_name: string; position?: string; fantasy_positions?: string[]; team?: string | null; years_exp?: number | null } };
export interface Shape { teams: number; sf: boolean; rec: number; season: number }

const N = 'api.fantasycalc.com/values/current';
export async function loadMarket(k: Shape): Promise<Market> {
  const ppr = k.rec >= .75 ? 1 : k.rec >= .25 ? .5 : 0, tag = ppr === 1 ? 'ppr' : ppr ? 'half_ppr' : 'std', worth = (rows: RawWorth[]) => Object.fromEntries(rows.filter(r => r.player.sleeperId && r.player.position !== 'PICK').map(r => [r.player.sleeperId!, { v: r.value, trend: r.trend30Day, rank: r.overallRank, pos: r.player.position, posRank: r.positionRank, name: r.player.name, age: r.player.maybeAge ?? undefined }]));
  const val = (d: boolean) => get<RawWorth[]>(`https://${N}?isDynasty=${d}&numQbs=${k.sf ? 2 : 1}&numTeams=${k.teams}&ppr=${ppr}`);
  const [now, dyn, adp, csv] = await Promise.all([val(false).catch(() => [] as RawWorth[]), val(true).catch(() => [] as RawWorth[]),
    get<RawAdp[]>(`https://api.sleeper.com/projections/nfl/${k.season}?season_type=regular&${['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].map(p => `position[]=${p}`).join('&')}&order_by=adp_${tag}`).catch(() => [] as RawAdp[]),
    fetch('https://raw.githubusercontent.com/dynastyprocess/data/master/files/values-players.csv').then(r => r.ok ? r.text() : '').catch(() => '')]);
  if (!now.length && !dyn.length && !adp.length) throw new Error('Player values did not load. Check your connection and try again.');
  const rows = adp.map(r => ({ id: r.player_id, one: r.stats[k.sf ? 'adp_2qb' : `adp_${tag}`] ?? 999, dyn: r.stats[k.sf ? 'adp_dynasty_2qb' : `adp_dynasty_${tag}`] ?? 999, name: r.player_id.length < 4 && !/^\d+$/.test(r.player_id) ? `${r.player.first_name} ${r.player.last_name}` : `${r.player.first_name} ${r.player.last_name}`, pos: r.player.fantasy_positions?.[0] ?? r.player.position ?? '', team: r.player.team ?? '', exp: r.player.years_exp ?? undefined })).filter(r => Math.min(r.one, r.dyn) < 900);
  const lines = csv.trim().split('\n').map(l => l.split(',').map(x => x.replace(/^"|"$/g, ''))), head = lines[0] ?? [], col = (c: string) => head.indexOf(c), ecr = col(k.sf ? 'ecr_2qb' : 'ecr_1qb');
  const names = lines.slice(1).map(l => ({ k: l[col('pos')] + plain(l[col('player')] ?? ''), e: +l[ecr] })).filter(x => x.e > 0).sort((a, b) => a.e - b.e);
  return { now: worth(now), dyn: worth(dyn), picks: dyn.filter(r => r.player.position === 'PICK' && !/\((Early|Mid|Late)\)|\d\.\d\d/.test(r.player.name)).map(r => ({ id: r.player.sleeperId ?? r.player.name, name: r.player.name, v: r.value })),
    adp: Object.fromEntries(rows.map(r => [r.id, { name: r.name, pos: r.pos, team: r.team, one: r.one, dyn: r.dyn, exp: r.exp }])), expert: ecr < 0 ? {} : Object.fromEntries(names.map((x, i) => [x.k, i + 1])), season: k.season, at: Date.now() };
}
export const shapeOf = (w: World): Shape => ({ teams: w.teams.length, sf: w.league.slots.includes('SUPER_FLEX') || w.league.slots.filter(s => s === 'QB').length > 1, rec: w.league.scoring.rec ?? 0, season: +w.season + 1 });

const kept = new Map<string, Promise<Market>>();
export function market(k: Shape): Promise<Market> {
  const key = JSON.stringify(k);
  if (!kept.has(key)) { const p = __ARTIFACT__ ? fetch('data/market.json').then(r => { if (!r.ok) throw new Error('This page’s saved player values did not load.'); return r.json() as Promise<Market>; }) : loadMarket(k); p.catch(() => kept.delete(key)); kept.set(key, p); }
  return kept.get(key)!;
}
/** Player values for this league, loaded the first time a page needs them. */
export function useMarket(w: World) {
  const [m, set] = useState<Market | undefined>(() => w.sport === 'nfl' ? undefined : byPoints(w)), [err, setErr] = useState('');
  useEffect(() => { if (w.sport !== 'nfl') return; let on = true; market(shapeOf(w)).then(x => on && set(x), e => on && setErr((e as Error).message)); return () => { on = false; }; }, [w.league.id]);
  return { m, err };
}
/** Other sports have no trade market to read, so a player is worth what they score above the best free agents. */
function byPoints(w: World): Market {
  const taken = new Set(w.teams.flatMap(t => t.players)), ps = Object.values(w.players).map(p => ({ p, l: level(p) })), free = ps.filter(x => !taken.has(x.p.id)).map(x => x.l).sort((a, b) => b - a), bar = free[4] ?? 0, top = Math.max(1, ...ps.map(x => x.l)) - bar;
  const now = Object.fromEntries(ps.filter(x => x.l > bar).sort((a, b) => b.l - a.l).map((x, i) => [x.p.id, { v: Math.round(10000 * ((x.l - bar) / top) ** 1.3), trend: 0, rank: i + 1, pos: x.p.pos, posRank: 0, name: x.p.name }]));
  return { now, dyn: now, picks: [], adp: {}, expert: {}, season: 0, at: Date.now() };
}
/** Long-term value for keeper and dynasty leagues; this season's value otherwise. */
export const worthOf = (m: Market | undefined, id: string, long: boolean) => (long ? m?.dyn : m?.now)?.[id]?.v ?? 0;
/** Points a game we expect from here: projections while the season has weeks left, results otherwise. */
export function level(p?: Player): number {
  if (!p) return 0;
  const f = [...(p.proj > 0 && p.status !== 'done' ? [p.proj] : []), ...p.future.map(x => x.pts)].filter(x => x > 0);
  const r = p.hist.slice(-8), was = r.length ? r.reduce((a, b) => a + b.pts, 0) / r.length : 0, next = f.length ? f.reduce((a, b) => a + b, 0) / f.length : 0;
  // One or two weeks of projections say little about a player's level, so results count too.
  return next && was ? (next * f.length + was * 2) / (f.length + 2) : next || was;
}
/** The league as if every player were healthy with a game, each at their usual level. */
export function steady(w: World): World {
  return { ...w, players: Object.fromEntries(Object.entries(w.players).map(([k, p]) => [k, { ...p, proj: level(p), status: 'pre' as const, injury: undefined, games: 1, actual: undefined }])) };
}
