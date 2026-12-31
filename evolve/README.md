# Evolving a weekly start/sit algorithm

A genetic algorithm starts from Sleeper's weekly projection and evolves how much to adjust it, per position, for 23 signals: expert rank, recent form, usage, matchup, betting lines, weather, injuries and others. Fitness is real PPR points from the lineups it sets for drafted ten-team leagues.

It trains only on seasons before the one being tested. The penalty for complexity was picked on earlier seasons too, and five runs are averaged.

| Season | Sleeper projections | Evolved | Gain a week |
|---|---|---|---|
| 2024 | 149.2 | 149.5 | +0.32 |
| 2025 | 143.7 | 143.9 | +0.24 |
| 2026 | 144.7 | 144.8 | +0.06 |

Together that is +0.21 points a week (90% range +0.02 to +0.40), better in 59% of weeks. FantasyPros expert rankings scored about the same as Sleeper. Perfect hindsight scored about 27 more. Boosted trees and ridge regression on the same signals gained 0.2 to 0.8, so the ceiling looks low for any method with these inputs. On 524 real lineups the evolved version did no better than plain Sleeper projections (+0.04), so the app does not use it.

Traps: Sleeper's saved projections are the version from kickoff, late scratches included. Expert rankings are from the Friday before. Kickers and defenses pick from three or four choices, like streaming.

Run from this folder: put `games.csv` (nflverse/nfldata), `db_fpecr.parquet` saved as `ec.parquet` (dynastyprocess/data) and `inj_YEAR.csv` (nflverse injuries) in `data/`, then `pull.py`, `build.py`, `evolve.py TEST_YEAR SEED PENALTY [inner]`, `pick.py`, and `test.py`. Needs numpy, pandas, pyarrow and scikit-learn (for `gbm.py`).

## The race (`race/`)

A second round, with 2018 added to training: 29 optimisers on start/sit and 25 on waiver pickups, all with the same budget, plus a random search as a control. Each was tuned on the two seasons before the test season, then retrained on every season before it. "Best five" is chosen on those earlier seasons, never on the test.

| Points a week over following Sleeper's projections | 2024 | 2025 | 2026 | Average |
|---|---|---|---|---|
| Start/sit, best five blended | +0.52 | +0.51 | +0.23 | +0.42 (90% range +0.20 to +0.65) |
| Start/sit, novelty plus points | +0.72 | +0.43 | -0.08 | +0.37 |
| Pickups, best five blended | +7.4 | +2.8 | +2.6 | +4.2 |
| Pickups, novelty plus points | +8.3 | +2.9 | +2.0 | +4.4 |
| Pickups, random search | +3.7 | +1.6 | +2.3 | +2.5 |

On real lineups the start/sit gain was zero. On 32 real team-seasons (2025 and 2026) evolved pickups beat projection-chasing pickups by 0.4 a week with one move a week (90% range -0.6 to +1.4) and 1.1 with two (+0.3 to +2.0).

Limits: practice leagues are easier than real ones, because rival teams there only chase projections. Pickups are judged with game-day projections. Knowing only last week's, the practice gain falls to +2.6, and the evolved picks do worse than the real managers' rosters by about 1.2 a week. Replays leave out trades and waiver order. Three test seasons is few, and all three have now been looked at.

`panel.py` builds pickup data, `run.py`, `run2.py` and `runp.py` train, `analyze_in.py` picks settings, `test.py` and `testp.py` report. The real-league parts need a `data/real.json` that is not in this repository.
