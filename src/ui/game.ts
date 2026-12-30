import { createContext, useContext } from 'react';
import type { Player, Team, World } from '../types';
import type { Sport } from '../sports';
import type { Lineup, Move, Pickup, Risk } from '../engine';
import type { Answer, Brain, Turn } from '../ai';

export type View = 'week' | 'pickups' | 'players';
export type DialogKey = { kind: 'slot'; i: number } | { kind: 'menu' } | { kind: 'connect' } | { kind: 'claude' };
export type Seats = (string | null)[];
export interface Chat { turns: (Turn & { a?: Answer })[]; live: string; busy: boolean; err: string; news: boolean; setNews: (b: boolean) => void; clear: () => void }

/** Everything a screen needs. `w` is the league with your planned lineup in place of the one set in Sleeper. */
export interface Game {
  w: World; me: Team; opp?: Team; sport: Sport;
  plan: Seats; set: Seats; theirs: Seats; best: Lineup;
  /** Swaps still worth making, and swaps planned but not yet made in Sleeper. */
  mv: Move[]; todo: Move[]; ups: Pickup[];
  risk: Risk; setRisk: (r: Risk) => void;
  go: (v: View) => void; open: (s: DialogKey) => void;
  /** Shows a player in the side panel, compared with `vs` when given. */
  player: (p?: Player, vs?: Player) => void; sel: { id: string; vs?: string };
  apply: (m: Move) => void; applyAll: () => void; seat: (i: number, p: Player) => void; reset: () => void;
  brain: Brain | null; ask: (q: string) => void; chat: Chat;
}
export const GameCtx = createContext<Game>(null!);
export const useGame = () => useContext(GameCtx);
