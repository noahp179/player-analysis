/* Finds the league someone means and keeps it for a few minutes, so a chat that calls several tools loads it once. */
import { loadLeague, lookup, type Found } from '../src/sleeper';
import type { World } from '../src/types';
import { SPORTS } from '../src/sports';

const FRESH = 5 * 60e3, MAX = 12;
const kept = new Map<string, { at: number; v: Promise<unknown> }>();
function keep<T>(key: string, make: () => Promise<T>): Promise<T> {
  const hit = kept.get(key);
  if (hit && Date.now() - hit.at < FRESH) return hit.v as Promise<T>;
  const v = make();
  kept.delete(key); kept.set(key, { at: Date.now(), v });
  v.catch(() => kept.delete(key));
  if (kept.size > MAX) kept.delete(kept.keys().next().value!);
  return v;
}

export interface Mine { userId: string; name: string; leagues: Found[] }
export function leaguesOf(username: string): Promise<Mine> {
  return keep(`u:${username.toLowerCase()}`, async () => {
    const r = await lookup(username);
    if (r.kind !== 'leagues') throw new Error('Give a Sleeper username, not a league link.');
    return { userId: r.user.user_id, name: r.user.display_name, leagues: r.leagues };
  });
}
export const label = (f: Found) => `${f.league.name} (${SPORTS[f.sport].label}, ${f.league.season}, ${f.league.status.replace(/_/g, ' ')}, id ${f.league.league_id})`;
const drafted = (f: Found) => !/^(pre_draft|drafting)$/.test(f.league.status);

/** Picks the league by name or id. With neither, it only guesses when there is a single one it could be. */
export function choose(all: Found[], want?: string): Found {
  if (!all.length) throw new Error('This Sleeper account has no leagues this season.');
  const list = `Leagues: ${all.map(label).join('; ')}.`;
  if (want?.trim()) {
    const q = want.trim().toLowerCase(), named = all.filter(f => f.league.league_id === q || f.league.name.trim().toLowerCase() === q);
    const hits = named.length ? named : all.filter(f => f.league.name.toLowerCase().includes(q));
    if (hits.length === 1) return hits[0];
    throw new Error(`${hits.length ? `More than one league matches “${want}”` : `No league matches “${want}”`}. ${list}`);
  }
  const live = all.filter(f => f.league.status === 'in_season' || f.league.status === 'post_season'), ready = live.length ? live : all.filter(drafted);
  if (ready.length === 1) return ready[0];
  throw new Error(`Ask which league they mean, then call again with its name. ${list}`);
}
export async function world(username: string, want?: string): Promise<World> {
  const me = await leaguesOf(username), f = choose(me.leagues, want);
  if (!drafted(f)) throw new Error(`${f.league.name} has not drafted yet, so there is no team to look at.`);
  return keep(`w:${f.league.league_id}:${me.userId}`, () => loadLeague(f.sport, f.league, me.userId, () => {}));
}
