import { curve, type DraftFile } from './draft';
import type { World } from './types';
import type { LeagueDraft } from './sleeper';
import type { Market } from './market';

export type Cost = 'same' | 'earlier' | 'free';
export interface Keeper { id: string; /** The round they were drafted in, or undefined for a pickup. */ round?: number; /** The round keeping them costs next season, if anything. */ cost?: number; adp: number; /** Value from where they would go in next year's draft, less what the pick given up normally returns. */ gain: number; worth: number }
/** Ranks who to keep. Values are points above a free pickup over two seasons, from past drafts. */
export function keepers(w: World, m: Market, d: DraftFile, last: LeagueDraft | null | undefined, rule: Cost, undrafted: number, rounds: number): Keeper[] {
  const me = w.teams.find(t => t.rosterId === w.me)!, year = Math.max(...Object.keys(d.curves).map(Number)), n = w.teams.length, val = (spot: number) => spot > 200 ? 0 : curve(d, year, 'k', spot);
  return me.players.filter(id => w.players[id]).map(id => {
    const p = last?.picks.find(x => x.id === id), adp = m.adp[id]?.one ?? 999, base = p?.round ?? undrafted, cost = rule === 'free' ? undefined : Math.min(rounds, Math.max(1, rule === 'earlier' ? base - 1 : base));
    const worth = val(adp), pay = cost ? val((cost - .5) * n) : 0;
    return { id, round: p?.round, cost, adp, worth, gain: worth - pay };
  }).sort((a, b) => b.gain - a.gain || a.adp - b.adp);
}
/** Ages where players at a position have usually started to fade. A rule of thumb, not a forecast. */
export const FADE: Record<string, number> = { QB: 36, RB: 27, WR: 30, TE: 31 };
