import raw from './data/prospects.json';
import { collegeLog, line, perGame, type Bio } from './college';
import type { DraftFile } from './draft';

/** One college player's projection: five NFL seasons of full PPR points. */
export interface Prospect extends Bio {
  /** ESPN's draft board rank, or null when it was estimated. */
  rank: number | null; declared: boolean;
  /** Five-year points above a free pickup, with one quarterback or superflex. */
  value: number; sf: number;
  mean: number[]; lo: number[]; hi: number[]; odds: number[]; ever: number; bust: number;
  like: [string, number, number[]][]; note?: string;
}
export const PROSPECTS = raw.players as unknown as Prospect[], MADE = raw.made;
export const prospect = (id: string) => PROSPECTS.find(p => p.id === id);
/** The draft history is big, so it loads the first time someone opens it. */
export const drafts = () => import('./data/drafts.json').then(m => m.default as unknown as DraftFile);

/** One line for Claude about a college player: live stats plus the projection when there is one. */
export function describeCollege(b: Bio): string {
  const c = collegeLog(b.id), p = prospect(b.id), last = c?.games.slice(-3) ?? [];
  return [`${b.name} (${b.pos}, ${b.school}${b.year ? `, ${b.year}` : ''}), college player`,
    c?.games.length ? `${c.season} season: ${line(b.pos, c.games)} in ${c.games.length} games, ${perGame(c).toFixed(1)} PPR points a game, last ${last.length}: ${last.map(g => g.pts.toFixed(1)).join('/')}` : 'no college stats loaded',
    p ? `2027 class, ${p.declared ? 'has declared' : 'has not declared'}, ESPN board rank ${p.rank ?? 'outside the top 100'}, projected five-year value ${p.value} (superflex ${p.sf}), projected PPR points per NFL season ${p.mean.join('/')}, ${p.ever}% chance of ever having a starter season, ${p.bust}% bust${p.note ? `. ${p.note}` : ''}` : 'no NFL projection'].join('; ');
}
