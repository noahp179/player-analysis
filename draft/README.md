# Draft pick grades

Grades PPR draft picks from 2014 to 2026 for redraft, keeper and dynasty leagues, and tests whether drafting by the grades would have won more weeks.

```bash
pip install pandas pyarrow scikit-learn scipy joblib
sh draft/fetch.sh DATA
python3 draft/build.py DATA                 # one row per pick: draft-day facts and weekly results
python3 draft/backtest.py DATA 2020 2026    # redraft test
python3 draft/longterm.py DATA 2020 2024 8  # keeper and dynasty test
python3 draft/export.py DATA draft/page     # letter grades for the page
```

`draft/page` is a static site. Serve the folder to open it.

## The algorithm

1. **Market value**: what players at this position and draft spot have returned, in points above a free pickup.
2. **Correction**: a ridge model and a tree model, averaged, adjust that for age, past scoring, workload, touchdown luck, missed games, team changes, teammates drafted ahead, the quarterback, and NFL draft position.
3. **Grade**: that value against what the draft spot normally returns. A is the top 15% of the season's picks and F the bottom 10%.
4. **Drafting**: it takes the position that would lose the most by waiting until its next pick.

Keeper counts two seasons and dynasty three, with each later year at 80% of the one before.

## Results

Settings were chosen on 2010 to 2019 and committed before 2020 and later were scored. Each season is graded by a model trained only on results already known at that draft. "Win rate" is the share of other teams outscored each week in a 12-team league where the other eleven draft by ADP with normal variation.

| Redraft, 2020 to 2026 | Win rate | Seasons better than ADP |
|---|---|---|
| Expert rankings | 51.4% | 3 of 7 |
| ADP | 51.0% | |
| Algorithm | 49.3% | 3 of 7 |

The algorithm's gap to ADP is -1.7 points, with a 90% range of -5.0 to +1.9. It does not beat the usual rankings.

| Dynasty, 2020 to 2024, held three years | Win rate |
|---|---|
| Algorithm | 61.9% |
| Dynasty experts | 59.3% |
| Redraft ADP | 56.7% |
| Dynasty ADP | 51.2% |

Against dynasty ADP the gap is +10.7 points (90% range +6.3 to +15.4, better in 5 of 5). Against dynasty experts it is +2.6 (-0.2 to +5.5, better in 3 of 5), which could be luck. In the keeper test, grades ranked players about as well as redraft ADP (rank match 0.637 against 0.635).

## Limits

- 2020 and later have now been seen. Anything changed after looking at them needs new seasons for a fair test.
- Five dynasty drafts is a small sample. Trades are not modelled, and stopping at three years favors proven players.
- Sleeper's stored preseason projections were left out: they were updated during the season (2020 has Saquon Barkley at 39 points after his week 2 injury), so they would have leaked results.
- 2026 runs through week 16, and its ADP window includes the first week of games.
- A player's team is the first one they played for that season, which can miss a trade made between draft day and week 1.
