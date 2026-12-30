export type SportKey = 'nfl' | 'nba' | 'nhl' | 'mlb' | 'clubsoccer:epl';
export type Stats = Record<string, number>;

/** One player's line for one scoring week (summed when a week holds several games). */
export interface WeekLine { w: number; pts: number; games: number; opp: string; s: Stats; proj?: number }

export interface Player {
  id: string; name: string; pos: string; elig: string[]; team: string;
  injury?: string; injuryPart?: string;
  /** Upcoming week. */
  opp?: string; home?: boolean; date?: string; games: number;
  status?: 'pre' | 'live' | 'done';
  /** Points banked so far this week. */
  actual?: number;
  /** Projection under this league's scoring. projSource says where it came from. */
  proj: number; projSource: 'sleeper' | 'average' | 'none';
  projStats?: Stats;
  hist: WeekLine[];
  future: { w: number; pts: number }[];
  owned?: number; started?: number; adds?: number;
}

export interface Team {
  rosterId: number; name: string; players: string[]; starters: string[]; reserve: string[];
  record?: string; faab?: number;
}

export interface World {
  sport: SportKey; season: string; week: number;
  source: 'live' | 'demo'; frozen?: boolean; asOf: number;
  league: { id: string; name: string; slots: string[]; scoring: Stats; scoringLabel: string; lastWeek: number; stage?: string; finished?: string };
  me: number; opp?: number;
  teams: Team[];
  players: Record<string, Player>;
  /** `${team}|${pos}` -> points that team allows to the position per game; rank 1 = allows the most. */
  allow: Record<string, { avg: number; rank: number; of: number }>;
}
