"""Keeper (this season and next) and dynasty (three seasons) grades, tested the same way.
A model for results h seasons later may only learn from drafts at least h+1 seasons old.
usage: python3 draft/longterm.py DATA_DIR FIRST LAST [SEEDS]"""
import os
for v in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS'): os.environ[v] = '1'
import json, sys
import numpy as np, pandas as pd
from joblib import Parallel, delayed
from scipy.stats import spearmanr
from backtest import CONFIG
from model import Grade, POS
from sim import TEAMS, draft, ppg_prior, season

KEEP = .8  # a point next season counts 80% of a point now
SPAN = {'keeper': 2, 'dynasty': 3}


def fill(p):
    p = p.copy(); p['adp'] = p.adp.fillna(200); p['adp_sd'] = p.adp_sd.fillna(20)
    return p


def grade_long(p, y):
    te = p[p.season == y].reset_index(drop=True)
    for h in range(3):
        tr = p[(p.season < y - h) & (p.adp < 200)]
        te[f'val{h}'] = Grade(**CONFIG).fit(tr, tr[f'y_val{h}']).predict(te)
    for k, n in SPAN.items():
        te[k] = sum(KEEP ** h * te[f'val{h}'] for h in range(n)); te['y_' + k] = sum(KEEP ** h * te[f'y_val{h}'] for h in range(n))
    t = p[(p.season < y) & (p.adp < 200)]
    te['prior'] = ppg_prior(t, te)
    return te


def hold(d, ranks, repl, seed, years):
    """Draft once by dynasty ADP habits, then hold the roster for `years` seasons and play every week."""
    # some dynasty ADP lists stop short of 144 names; the rest go last, in redraft order
    d = d.assign(dadp=d.dadp.fillna(d.dadp.max() + d.adp.where(d.dadp.isna()).rank())).sort_values('dadp').reset_index(drop=True); pos = d.pos.map(POS.index).values
    pts = [np.array([[np.nan if x is None else x for x in json.loads(v)] for v in d[f'y_weeks{h or ""}']], float) for h in range(years)]
    pri = [d.prior.values]
    for q in pts[:-1]:
        n = (~np.isnan(q)).sum(1); pri.append((6 * pri[-1] + np.nan_to_num(q).sum(1)) / (6 + n))
    rng = np.random.default_rng(seed); dadp = d.dadp.values; y = d.season[0]
    board = dadp + rng.normal(size=(TEAMS, len(d))) * np.maximum(.12 * dadp, 1); out = []
    for slot in range(TEAMS):
        for k, f in ranks.items():
            o = draft(board, pos, slot, f(d), dadp)
            for h in range(years):
                s = season(o, pos, pri[h], pts[h], [repl[f'{y + h - 1}-{q}'] for q in POS])
                out.append((y, k, h + 1, (s[slot] > np.delete(s, slot, 0)).mean()))
    return out


def main():
    D, a, b = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); S = int(sys.argv[4]) if len(sys.argv) > 4 else 6
    p = fill(pd.read_parquet(f'{D}/picks.parquet')); repl = json.load(open(f'{D}/repl.json'))
    G = Parallel(-1)(delayed(grade_long)(p, y) for y in range(a, 2027))
    pd.concat(G).to_parquet(f'{D}/graded_long.parquet')
    G = [g for g in G if g.season[0] <= b]
    d = pd.concat(G).reset_index(drop=True); d = d[d.dadp.notna()]
    for k in SPAN:
        for name, s in {'redraft ADP': -d.adp, 'dynasty ADP': -d.dadp, 'dynasty experts': -d.decr.fillna(400) if d.decr.notna().any() else None, 'algorithm': d[k]}.items():
            if s is None: continue
            r = [spearmanr(s[g.index], g['y_' + k]).statistic for _, g in d.groupby('season')]
            print(f'{k:8} {name:16} rank match {np.mean(r):.3f}', np.round(r, 2))
    ranks = {'Dynasty ADP': lambda t: t.dadp.values, 'Algorithm': lambda t: ('value', t.dynasty.values)}
    ranks['Redraft ADP'] = lambda t: t.adp.where(t.adp < 200, 200 + t.dadp).values
    if d.decr.notna().any(): ranks['Dynasty experts'] = lambda t: t.decr.fillna(t.dadp + 60).values
    o = Parallel(-1)(delayed(hold)(g, ranks, repl, s, 3) for g in G for s in range(S))
    r = pd.DataFrame(sum(o, []), columns=['season', 'rank', 'year', 'win']); r.to_parquet(f'{D}/hold_{a}_{b}.parquet')
    print(r.groupby(['season', 'rank']).win.mean().unstack().round(3)); print(r.groupby(['year', 'rank']).win.mean().unstack().round(3))
    y = r.groupby(['season', 'rank']).win.mean().unstack(); rng = np.random.default_rng(0)
    for k in y:
        if k == 'Dynasty ADP': continue
        e = (y[k] - y['Dynasty ADP']).values; bs = rng.choice(e, (10000, len(e))).mean(1)
        if k == 'Algorithm':
            for other in ('Redraft ADP', 'Dynasty experts'):
                if other in y: z = (y[k] - y[other]).values; q = rng.choice(z, (10000, len(z))).mean(1); print(f'Algorithm minus {other} {z.mean():+.3f}, 90% range {np.quantile(q, .05):+.3f} to {np.quantile(q, .95):+.3f}, better in {(z > 0).sum()} of {len(z)}')
        print(f'{k} minus dynasty ADP {e.mean():+.3f}, 90% range {np.quantile(bs, .05):+.3f} to {np.quantile(bs, .95):+.3f}, better in {(e > 0).sum()} of {len(e)}')


if __name__ == '__main__':
    main()
