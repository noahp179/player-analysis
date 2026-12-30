#!/bin/sh
# Season scoring (used to check ESPN's numbers and fill gaps)
for y in $(seq 2009 2026); do curl -sf "https://api.sleeper.com/stats/nfl/$y?season_type=regular&position[]=QB&position[]=RB&position[]=WR&position[]=TE&position[]=FB&order_by=pts_ppr" -o sl$y.json || exit 1; done
