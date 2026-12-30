import numpy as np, pandas as pd
from scipy.stats import spearmanr


def pairs(d, score, gap=12, lo=0., cap=None):
    """Same season, same position, drafted within `gap` picks. Where `score` disagrees with draft order, how often is it right?"""
    n = w = 0; diff = 0.
    for _, g in d.assign(s=np.asarray(score)).groupby(['season', 'pos']):
        g = g.sort_values('adp'); a, s, y = g.adp.values, g.s.values, g.y_val0.values
        for i in range(len(g)):
            for j in range(i + 1, len(g)):
                if a[j] - a[i] > gap: break
                if s[j] - s[i] > lo and y[i] != y[j]:
                    n += 1; w += y[j] > y[i]; diff += y[j] - y[i]
    return w / max(n, 1), n, diff / max(n, 1)


def summary(d, score, y='y_val0'):
    rho = np.mean([spearmanr(g[y], np.asarray(score)[g.index]).statistic for _, g in d.reset_index(drop=True).groupby('season')])
    v = d[y].values; s = np.asarray(score)
    return dict(rho=round(rho, 4), rmse=round(float(np.sqrt(np.mean((v - s) ** 2))), 2))
