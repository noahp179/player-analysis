#!/bin/sh
# Download everything the grades use. usage: sh draft/fetch.sh DATA_DIR
set -e
mkdir -p "$1"; cd "$1"
N=https://github.com/nflverse/nflverse-data/releases/download
{
  for y in $(seq 2006 2026); do echo "$N/stats_player/stats_player_week_$y.csv wk_$y.csv"; done
  for y in $(seq 2010 2026); do echo "$N/rosters/roster_$y.csv ros_$y.csv"; done
  echo "$N/draft_picks/draft_picks.csv draft_picks.csv"
  echo "$N/players/players.csv players.csv"
  echo "https://raw.githubusercontent.com/dynastyprocess/data/master/files/db_fpecr.parquet fpecr.parquet"
} | xargs -P 6 -n 2 sh -c 'curl -sfL --retry 3 "$0" -o "$1" || { echo "failed: $1"; exit 255; }'
for y in $(seq 2010 2026); do
  curl -sfL "https://fantasyfootballcalculator.com/api/v1/adp/ppr?teams=12&year=$y" -o "adp_$y.json"
  curl -sfL "https://fantasyfootballcalculator.com/api/v1/adp/dynasty?teams=12&year=$y" -o "dyn_$y.json"
  sleep 1
done
