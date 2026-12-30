#!/bin/sh
# Downloads everything, runs the backtest and writes page/index.html. About five minutes.
set -e
cd "$(dirname "$0")"; SRC=$PWD; mkdir -p data; cd data
export PYTHONPATH=$SRC OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
sh $SRC/pull_sleeper.sh
for s in pull1 pull2 pull3 power extra wingo feat; do echo "== $s"; python3 $SRC/$s.py; done
python3 $SRC/backtest.py test | tee backtest.txt
python3 $SRC/facts.py | tee facts.txt
python3 $SRC/project.py > projections.txt
python3 $SRC/export.py
python3 $SRC/page.py
