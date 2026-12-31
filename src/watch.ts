import { useSyncExternalStore } from 'react';
import type { SportKey } from './types';
import type { Bio } from './college';

/** Someone on the watchlist. League players are looked up by id; college players carry their own details. */
export interface Watched { key: string; at: number; bio?: Bio }
export const proKey = (s: SportKey, id: string) => `${s}/${id}`, collegeKey = (id: string) => `cfb/${id}`;
const KEEP = 'fm.watch', listeners = new Set<() => void>();
const read = (): Watched[] => { try { const l = JSON.parse(localStorage.getItem(KEEP) ?? '[]') as Watched[]; return Array.isArray(l) ? l.filter(x => typeof x?.key === 'string') : []; } catch { return []; } };
let list = read();
const set = (l: Watched[]) => { list = l; try { localStorage.setItem(KEEP, JSON.stringify(l)); } catch { /* lasts until the page closes */ } listeners.forEach(f => f()); };
addEventListener('storage', e => { if (e.key === KEEP) { list = read(); listeners.forEach(f => f()); } });

export const useWatch = () => useSyncExternalStore(f => { listeners.add(f); return () => { listeners.delete(f); }; }, () => list);
/** Adds or removes. Returns true when it was added. */
export function watch(key: string, bio?: Bio): boolean {
  const had = list.some(x => x.key === key);
  set(had ? list.filter(x => x.key !== key) : [{ key, at: Date.now(), bio }, ...list]);
  return !had;
}
