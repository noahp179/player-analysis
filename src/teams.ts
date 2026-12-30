import type { Player, World } from './types';

/** Team primary colors, darkened below until white text is readable on them. */
const C: Record<string, string> = {
  'nfl': 'ARI97233F ATLa71930 BAL241773 BUF00338d CAR0074a8 CHI0b162a CINc83803 CLE4a2608 DAL003594 DENb83a10 DET0070ae GB203731 HOU03202f IND002c5f JAX00606e KCc8102e LAC0073b8 LAR003594 LV26292c MIA007580 MIN4f2683 NE002244 NO756231 NYG0b2265 NYJ115740 PHI004c54 PIT2b2e33 SEA1c3f6e SFaa0000 TBb00a0a TEN2f5f9e WAS5a1414',
  'nba': 'ATLc8102e BKN2b2b2b BOS007a33 CHA1d1160 CHIce1141 CLE860038 DAL00538c DEN0e2240 DETc8102e GSW1d428a HOUce1141 IND002d62 LACc8102e LAL552583 MEM40568f MIA98002e MIL00471b MIN0c2340 NOP0c2340 NYK0061a8 OKC0072ae ORL0077c0 PHI006bb6 PHX1d1160 POR9c2a2f SAC5a2d81 SAS3a3f44 TORce1141 UTA002b5c WAS002b5c',
  'nhl': 'ANAb84a12 BOS2b2b2b BUF003087 CARce1126 CBJ002654 CGYc8102e CHIcf0a2c COL6f263d DAL006847 DETce1126 EDM00205b FLAb9122f LA2b2e33 LAK2b2e33 MIN154734 MTLaf1e2d NJce1126 NJDce1126 NSH041e42 NYI00539b NYR0038a8 OTTc52032 PHIc7401a PIT2b2b2b SEA001628 SJ006d75 SJS006d75 STL002f87 TB002868 TBL002868 TOR00205b UTA2f5d73 VAN00205b VGK5c4a23 WAS041e42 WSH041e42 WPG041e42',
  'mlb': 'ARIa71930 ATLce1141 BALb93d08 BOSbd3039 CHC0e3386 CWS27251f CINc6011f CLE00385d COL33006f DET0c2340 HOU002d62 KC004687 LAAba0021 LAD005a9c MIA00708f MIL12284b MIN002b5c NYM002d72 NYY0c2340 OAK003831 ATH003831 PHIe81828 PIT2b2b2b SD2f241d SEA0c2c56 SF27251f STLc41e3a TB092c5c TEX003278 TOR134a8e WAS14225a WSH14225a',
  'clubsoccer:epl': 'ARSc8102e AVL670e36 BHA0057b8 BOUb50e12 BREc8102e BUR6c1d45 CHE034694 COV2a6f97 CRY1b458f EVE003399 FUL2b2b2b HULa85f10 IPS1c4fa0 LEE1d428a LEI003090 LIVc8102e MCI2f6f9f MUNda291c NEW241f20 NFOc8102e SOUd71920 SUNc8102e TOT132257 WHU7a263a WOL8a5a00',
};
const MAP: Record<string, Record<string, string>> = Object.fromEntries(Object.entries(C).map(([k, v]) => [k, Object.fromEntries(v.split(' ').map(x => [x.slice(0, -6), '#' + x.slice(-6)]))]));
const lum = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4).reduce((t, c, i) => t + c * [.2126, .7152, .0722][i], 0);
const cache = new Map<string, string>();
export function teamColor(w: World, p?: Player): string {
  const raw = p && MAP[w.sport]?.[p.team]; if (!raw) return 'var(--field)';
  if (!cache.has(raw)) {
    let h = raw;
    while (1.05 / (lum(h) + .05) < 5) h = '#' + [1, 3, 5].map(i => Math.round(parseInt(h.slice(i, i + 2), 16) * .94).toString(16).padStart(2, '0')).join('');
    cache.set(raw, h);
  }
  return cache.get(raw)!;
}
