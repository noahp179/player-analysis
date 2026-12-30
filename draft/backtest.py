"""Walk forward: grade each season with a model trained only on earlier seasons, then replay the drafts.
usage: python3 draft/backtest.py DATA_DIR FIRST LAST [SEEDS]"""
import os
for v in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS'): os.environ[v] = '1'
import json, sys
import numpy as np, pandas as pd
from joblib import Parallel, delayed
from model import Grade, Market, POS
from score import pairs, summary
from sim import implied_adp, play, ppg_prior

CONFIG = dict(alpha=1000, leaf=15, mix=.5)  # settings and drafting style were chosen on 2010-2019, before 2020-2026 was scored


def grade_season(p, y):
    tr, te = p[p.season < y], p[p.season == y].reset_index(drop=True)
    g = Grade(**CONFIG).fit(tr, tr.y_val0); m, r = g.parts(te)
    te['mkt'], te['val'] = m, np.clip(m + r, 0, None)
    te['algo_adp'] = implied_adp(te.val, te.adp, te.pos, g.market)
    te['prior'] = ppg_prior(tr, te)
    return te


def ranks_for(te):
    R = {'ADP': te.adp.values, 'Algorithm': ('value', te.val.values), 'Algorithm as a list': te.algo_adp.values}
    if te.ecr.notna().any():
        R['Experts'] = te.ecr.fillna(te.adp + 60).values
        R['Algo + experts'] = np.sqrt(R['Algorithm as a list'] * R['Experts'])
        R['ADP + experts'] = np.sqrt(R['ADP'] * R['Experts'])
    return R


def main():
    D, a, b = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); S = int(sys.argv[4]) if len(sys.argv) > 4 else 10
    p = pd.read_parquet(f'{D}/picks.parquet'); p = p[p.adp.notna()]
    repl = json.load(open(f'{D}/repl.json'))
    G = Parallel(-1)(delayed(grade_season)(p, y) for y in range(a, b + 1))
    d = pd.concat(G).reset_index(drop=True); d.to_parquet(f'{D}/graded_{a}_{b}.parquet')
    print('market', summary(d, d.mkt), ' algorithm', summary(d, d.val))
    for lo in (0, 4, 8):
        w, n, x = pairs(d, d.val, lo=lo); print(f'disagreements over {lo}: right {w:.3f} of {n}, worth {x:+.1f} points')
    if d.ecr.notna().any():
        w, n, x = pairs(d, -d.ecr.fillna(400)); print(f'experts vs ADP: right {w:.3f} of {n}, worth {x:+.1f}')
    # waiver level is last season's, since this season's was not known
    jobs = [(te, s) for te in G for s in range(S)]
    out = Parallel(-1)(delayed(play)(te, ranks_for(te), te.prior.values, [repl[f'{te.season[0] - 1}-{q}'] for q in POS], [s]) for te, s in jobs)
    rows, wk = [], []
    for (te, s), (r, w) in zip(jobs, out):
        for k, v in r.items(): rows += [(te.season[0], s, i, k, *x) for i, x in enumerate(v)]
        for k, v in w.items(): wk += [(te.season[0], k, i + 1, x) for i, x in enumerate(v)]
    r = pd.DataFrame(rows, columns=['season', 'seed', 'slot', 'rank', 'win', 'ppw', 'first'])
    r.to_parquet(f'{D}/sim_{a}_{b}.parquet'); pd.DataFrame(wk, columns=['season', 'rank', 'week', 'win']).groupby(['season', 'rank', 'week']).win.mean().reset_index().to_parquet(f'{D}/simweeks_{a}_{b}.parquet')
    t = r.groupby(['season', 'rank'])[['win', 'ppw', 'first']].mean().unstack().round(3); print(t.to_string())
    print(r.groupby('rank')[['win', 'ppw', 'first']].mean().round(3))
    y = r.groupby(['season', 'rank']).win.mean().unstack(); rng = np.random.default_rng(0)
    for k in y:
        if k == 'ADP': continue
        e = (y[k] - y.ADP).values; bs = rng.choice(e, (10000, len(e))).mean(1)
        print(f'{k} minus ADP win rate {e.mean():+.3f}, 90% range {np.quantile(bs, .05):+.3f} to {np.quantile(bs, .95):+.3f}, better in {(e > 0).sum()} of {len(e)} seasons')


if __name__ == '__main__':
    main()
