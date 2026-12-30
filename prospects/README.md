# College prospect projections

Projects the first five NFL seasons (PPR) for college QBs, RBs, WRs and TEs, with ranges and odds, for dynasty and keeper leagues.

```bash
pip install numpy pandas scipy scikit-learn aiohttp
sh prospects/run.sh     # downloads the data, backtests, writes prospects/data/index.html
```

## Method

1. `pull*.py`: ESPN draft boards 2005 to 2027, college and NFL season stats. Sleeper scoring checks and fills gaps. Downloads stay in `data/`, which is not committed.
2. `feat.py`: one row per prospect. Board place, size, team market shares, per-game production, breakout, conference, and PPR points in NFL years 1 to 7 (scaled to 17 games).
3. `final.py`: a ridge on board place gives the base; a heavily shrunk ridge on college production corrects it. The 40 past prospects at the position with the closest score (leaving out their own class when scoring them, recent classes weighted more) give the yearly averages, ranges and odds.
4. `backtest.py`: for each class, trains only on earlier classes and seasons already played. Settings were chosen on 2011 to 2016 (`backtest.py dev`); 2017 to 2024 was the final test.

`pre` uses the scouting board; `post` swaps in NFL draft position for use after the draft.

## Result

- Ranking: a tie with ESPN's board (`pre`) and with NFL draft position (`post`). Within-position rank correlation 0.653 against 0.647, and 0.642 against 0.629.
- First 12 rookies taken: 62% of the best possible value, against 56% for ESPN's board. The 90% range of that gap is -5 to +15 points, so it is not proven.
- Odds: groups given a 4, 15, 34, 54 and 77% chance of a starter season had one 5, 15, 48, 65 and 92% of the time.
- Scouting report wording (TF-IDF) added nothing over the board. Trait grades helped slightly in tuning but ESPN has not published them since 2023.

## Limits

- The 2027 board is from December. The backtest used final pre-draft boards, so expect lower accuracy.
- ESPN's endpoints are undocumented and may change.
- For 2005 to 2008, drafted players with no stats found in either source are left out rather than counted as zero.
- Players below ESPN's top 100, declarations and players staying in school are typed in by hand (`extra.py`, `export.py`, `project.py`) as of December 30, 2026.
