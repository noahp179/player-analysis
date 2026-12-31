import { createContext, useContext } from 'react';
import type { Player, Team, World } from '../types';
import type { Sport } from '../sports';
import type { Lineup, Move, Pickup, Risk } from '../engine';
import type { Bio } from '../college';
import type { Format, Pick } from '../draft';
import type { Answer, Brain, Turn } from '../ai';

export type View = 'week' | 'pickups' | 'players' | 'watchlist' | 'draft' | 'prospects' | 'trades' | 'odds' | 'rivals' | 'room' | 'keepers';
/** Something other than a league player in the side panel. */
export type Other = { kind: 'college'; bio: Bio } | { kind: 'pick'; key: string; pick: Pick; format: Format; at?: number } | { kind: 'rival'; id: number };
/** A trade being looked at. */
export interface Deal { team?: number; give: string[]; take: string[]; givePicks: string[]; takePicks: string[] }
export type DialogKey = { kind: 'slot'; i: number } | { kind: 'menu' } | { kind: 'connect' } | { kind: 'ai' } | { kind: 'compare' };
export type Seats = (string | null)[];
export interface Chat { turns: (Turn & { a?: Answer })[]; live: string; busy: boolean; err: string; news: boolean; setNews: (b: boolean) => void; clear: () => void }

/** Everything a screen needs. `w` is the league with your planned lineup in place of the one set in Sleeper. */
export interface Game {
  w: World; me: Team; opp?: Team; sport: Sport;
  plan: Seats; set: Seats; theirs: Seats; best: Lineup;
  /** Swaps still worth making, and swaps planned but not yet made in Sleeper. */
  mv: Move[]; todo: Move[]; ups: Pickup[];
  risk: Risk; setRisk: (r: Risk) => void;
  go: (v: View) => void; open: (s: DialogKey) => void; close: () => void;
  /** Shows a player in the side panel, compared with `vs` when given. */
  player: (p?: Player, vs?: Player) => void; sel: { id: string; vs?: string };
  college: (b: Bio) => void; draftPick: (p: { key: string; pick: Pick; format: Format; at?: number }) => void;
  rival: (id: number) => void; deal: Deal; setDeal: (d: Deal) => void;
  /** Which table row the side panel is showing. */
  shown: string;
  superflex: boolean; setSuperflex: (b: boolean) => void;
  apply: (m: Move) => void; applyAll: () => void; seat: (i: number, p: Player) => void; reset: () => void;
  /** Players picked to compare side by side, up to MAX_PICKS. */
  picks: string[]; toggle: (id: string) => void; clearPicks: () => void;
  brain: Brain | null; /** What to call the connected AI. */ ai: string; ask: (q: string) => void; chat: Chat;
}
export const MAX_PICKS = 5;
export const GameCtx = createContext<Game>(null!);
export const useGame = () => useContext(GameCtx);
