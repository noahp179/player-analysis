import type { SportKey, Stats } from './types';

export interface Metric { key: string; label: string; get: (s: Stats) => number | undefined; unit?: string; lowerIsBetter?: boolean }
export interface Sport {
  key: SportKey; label: string; ready: string;
  positions: string[];
  /** Extra eligibility for flex-type roster slots. A slot not listed accepts its own name. */
  slots: Record<string, string[]>;
  slotLabel: Record<string, string>;
  metrics: (pos: string) => Metric[];
  /** Spread of actual scores around a projection: sd = base + slope * projection. */
  spread: (pos: string, proj: number) => number;
  /** Query string that keeps the bulk endpoints to fantasy positions. */
  query: string;
  demo: { slots: string[]; scoring: Stats; label: string; bench: number; lastWeek: number };
}

const m = (key: string, label: string, unit?: string, lowerIsBetter?: boolean): Metric => ({ key, label, unit, lowerIsBetter, get: s => s[key] ?? 0 });
const sum = (label: string, ...keys: string[]): Metric => ({
  key: keys.join('+'), label, get: s => keys.reduce((a, k) => a + (s[k] ?? 0), 0) });
const snaps: Metric = { key: 'snap', label: 'Snap share', unit: '%', get: s => s.tm_off_snp ? 100 * (s.off_snp ?? 0) / s.tm_off_snp : undefined };
const fill = (slot: string, n: number) => Array<string>(n).fill(slot);

export const SPORTS: Record<SportKey, Sport> = {
  nfl: {
    key: 'nfl', label: 'Football', ready: 'NFL', positions: ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'],
    slots: {
      FLEX: ['RB', 'WR', 'TE'], WRRB_FLEX: ['RB', 'WR'], REC_FLEX: ['WR', 'TE'], SUPER_FLEX: ['QB', 'RB', 'WR', 'TE'],
      IDP_FLEX: ['DL', 'LB', 'DB'], RB: ['RB', 'FB'],
    },
    slotLabel: { WRRB_FLEX: 'W/R', REC_FLEX: 'W/T', SUPER_FLEX: 'SFLX', IDP_FLEX: 'IDP' },
    metrics: pos => pos === 'QB' ? [m('pass_yd', 'Passing yards'), m('pass_td', 'Passing TDs'), m('rush_yd', 'Rushing yards'), m('pass_int', 'Interceptions', '', true)]
      : pos === 'RB' ? [snaps, m('rush_att', 'Carries'), m('rec_tgt', 'Targets'), sum('Total yards', 'rush_yd', 'rec_yd')]
      : pos === 'K' ? [m('fgm', 'Field goals'), m('fga', 'Attempts'), m('xpm', 'Extra points')]
      : pos === 'DEF' ? [m('sack', 'Sacks'), sum('Takeaways', 'int', 'fum_rec'), m('pts_allow', 'Points allowed', '', true)]
      : [snaps, m('rec_tgt', 'Targets'), m('rec', 'Catches'), m('rec_yd', 'Receiving yards')],
    // Fitted on weeks 5-16 of 2026 (scripts/backtest.ts), PPR scoring.
    spread: (pos, p) => pos === 'QB' ? 3.8 + .22 * p : pos === 'TE' ? 3.4 + .27 * p : pos === 'K' ? 4.7 : pos === 'DEF' ? 5.3 : 3.3 + .33 * p,
    query: ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].map(p => `position[]=${p}`).join('&'),
    demo: {
      slots: ['QB', 'RB', 'RB', 'WR', 'WR', 'TE', 'FLEX', 'FLEX', 'K', 'DEF'], bench: 6, label: 'PPR', lastWeek: 17,
      scoring: {
        pass_yd: .04, pass_td: 4, pass_int: -1, pass_2pt: 2, rush_yd: .1, rush_td: 6, rush_2pt: 2, rec: 1, rec_yd: .1, rec_td: 6, rec_2pt: 2, fum_lost: -2,
        fgm_0_19: 3, fgm_20_29: 3, fgm_30_39: 3, fgm_40_49: 4, fgm_50p: 5, xpm: 1, fgmiss: -1, xpmiss: -1,
        sack: 1, int: 2, fum_rec: 2, def_td: 6, safe: 2, blk_kick: 2, def_st_td: 6,
        pts_allow_0: 10, pts_allow_1_6: 7, pts_allow_7_13: 4, pts_allow_14_20: 1, pts_allow_28_34: -1, pts_allow_35p: -4,
      },
    },
  },
  nba: {
    key: 'nba', label: 'Basketball', ready: 'NBA', positions: ['PG', 'SG', 'SF', 'PF', 'C'],
    slots: { G: ['PG', 'SG'], F: ['SF', 'PF'], UTIL: ['PG', 'SG', 'SF', 'PF', 'C'] }, slotLabel: {},
    metrics: () => [m('min', 'Minutes'), m('pts', 'Points'), m('reb', 'Rebounds'), m('ast', 'Assists'), sum('Steals + blocks', 'stl', 'blk')],
    spread: (_, p) => 6 + .22 * p, query: '',
    demo: { slots: ['PG', 'SG', 'G', 'SF', 'PF', 'F', 'C', 'UTIL', 'UTIL', 'UTIL'], bench: 5, label: 'Points', lastWeek: 22,
      scoring: { pts: .5, reb: 1, ast: 1, stl: 2, blk: 2, to: -1, tpm: .5, dd: 1, td: 2 } },
  },
  nhl: {
    key: 'nhl', label: 'Hockey', ready: 'NHL', positions: ['C', 'LW', 'RW', 'D', 'G'],
    slots: { W: ['LW', 'RW'], F: ['C', 'LW', 'RW'], FLEX: ['C', 'LW', 'RW', 'D'], UTIL: ['C', 'LW', 'RW', 'D'] }, slotLabel: {},
    metrics: pos => pos === 'G' ? [m('goalie_saves', 'Saves'), m('goalie_goals_against', 'Goals against', '', true), m('goalie_win', 'Wins')]
      : [m('minutes_on_ice', 'Ice time', 'min'), m('shots', 'Shots'), m('goals', 'Goals'), m('assists', 'Assists')],
    spread: (_, p) => 3 + .4 * p, query: '',
    demo: { slots: ['C', 'C', 'LW', 'LW', 'RW', 'RW', 'D', 'D', 'UTIL', 'G'], bench: 5, label: 'Points', lastWeek: 24, scoring: { pts_std_dfs: 1 } },
  },
  mlb: {
    key: 'mlb', label: 'Baseball', ready: 'MLB', positions: ['C', '1B', '2B', '3B', 'SS', 'OF', 'SP', 'RP'],
    slots: {
      OF: ['OF', 'LF', 'CF', 'RF'], P: ['P', 'SP', 'RP'], MI: ['2B', 'SS'], CI: ['1B', '3B'], IF: ['1B', '2B', '3B', 'SS'],
      UTIL: ['C', '1B', '2B', '3B', 'SS', 'OF', 'LF', 'CF', 'RF', 'DH'],
    }, slotLabel: {},
    metrics: pos => /P$/.test(pos) ? [m('innings_pitched', 'Innings'), m('p_strike_outs', 'Strikeouts'), m('earned_runs', 'Earned runs', '', true), m('hits_allowed', 'Hits allowed', '', true)]
      : [m('plate_appearances', 'Plate appearances'), m('hits', 'Hits'), m('home_runs', 'Home runs'), m('rbis', 'RBIs'), m('runs', 'Runs')],
    spread: (_, p) => 6 + .35 * p, query: '',
    demo: { slots: ['C', '1B', '2B', '3B', 'SS', 'OF', 'OF', 'OF', 'UTIL', 'SP', 'SP', 'RP'], bench: 5, label: 'Points', lastWeek: 25, scoring: { pts_std_dfs: 1 } },
  },
  'clubsoccer:epl': {
    key: 'clubsoccer:epl', label: 'Soccer', ready: 'Premier League', positions: ['GK', 'D', 'M', 'F'],
    slots: { FM_FLEX: ['F', 'M'], MD_FLEX: ['M', 'D'], FMD_FLEX: ['F', 'M', 'D'], FLEX: ['F', 'M', 'D'] },
    slotLabel: { FM_FLEX: 'F/M', MD_FLEX: 'M/D', FMD_FLEX: 'FLEX' },
    metrics: pos => pos === 'GK' ? [m('min', 'Minutes'), m('sv', 'Saves'), m('ga', 'Goals against', '', true), m('cs', 'Clean sheets')]
      : [m('min', 'Minutes'), m('sot', 'Shots on target'), m('kp', 'Key passes'), m('g', 'Goals'), m('xg', 'Expected goals')],
    spread: (_, p) => 3.5 + .35 * p, query: '',
    demo: { slots: ['GK', ...fill('D', 3), ...fill('M', 3), ...fill('F', 2), 'FMD_FLEX', 'FMD_FLEX'], bench: 5, label: 'Standard', lastWeek: 38, scoring: { pts_std: 1 } },
  },
};

export const accepts = (sport: Sport, slot: string): string[] => sport.slots[slot] ?? [slot];
export const slotName = (sport: Sport, slot: string) => sport.slotLabel[slot] ?? slot.replace(/_FLEX$/, '');
export const eligible = (sport: Sport, slot: string, elig: string[]) => { const a = accepts(sport, slot); return elig.some(e => a.includes(e)); };
export interface PosFilter { value: string; label: string; tip?: string; test: (p: { pos: string; elig: string[] }) => boolean }
/** Position filters for a league: every position, plus the flex spots it really uses, each placed after the last position it takes. */
export function posFilters(sport: Sport, leagueSlots: string[]): PosFilter[] {
  const out: PosFilter[] = sport.positions.map(p => ({ value: p, label: p, test: x => x.pos === p }));
  for (const slot of new Set(leagueSlots)) {
    const takes = accepts(sport, slot).filter(p => sport.positions.includes(p));
    if (takes.length < 2 || takes.length === sport.positions.length) continue;
    const at = Math.max(...takes.map(p => out.findIndex(f => f.value === p)));
    out.splice(at + 1, 0, { value: `slot:${slot}`, label: slotName(sport, slot), tip: takes.join(', '), test: x => eligible(sport, slot, x.elig) });
  }
  return out;
}
const PLURAL: Record<string, string> = { DEF: 'defenses', K: 'kickers', G: 'goalies', GK: 'keepers', D: 'defenders', M: 'midfielders' };
/** Position as a word in a sentence. */
export const posName = (sport: Sport, pos: string) => (sport.key === 'mlb' || sport.key === 'nba' ? undefined : PLURAL[pos]) ?? `${pos}s`;
/** Roster slots that never score. */
export const isBench = (slot: string) => /^(BN|IR|TAXI)/.test(slot);
