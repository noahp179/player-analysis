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
