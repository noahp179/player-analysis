"""Letter grades for every drafted player since 2014, plus the test results, as JSON for the page.
usage: python3 draft/export.py DATA_DIR OUT_DIR"""
import os
for v in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS'): os.environ[v] = '1'
import json, sys
import numpy as np, pandas as pd
from joblib import Parallel, delayed
from longterm import KEEP, SPAN, fill, grade_long

FMT = {'redraft': 1, 'keeper': 2, 'dynasty': 3}
G = np.unique(np.round(np.geomspace(1, 200, 40)).astype(int))


def slot_curve(t, y):
    """Average result of a pick at each spot in the draft, whatever the position."""
    l = np.log(t.adp.values); v = t[y].values
    c = [np.average(v, weights=np.exp(-.5 * ((l - np.log(g)) / .25) ** 2)) for g in G]
    return np.minimum.accumulate(c)


def letter(q, cuts):
    return 'ABCDF'[int(np.searchsorted(-np.array(cuts), -q, side='left'))]


def one(p, y):
    te = grade_long(p, y)
    te['val_redraft'], te['val_keeper'], te['val_dynasty'] = te.val0, te.keeper, te.dynasty
    curves = {}
    for f, n in FMT.items():
        t = p[(p.season <= y - n) & (p.adp < 200)]
        t = t.assign(z=sum(KEEP ** h * t[f'y_val{h}'] for h in range(n)))
        curves[f] = slot_curve(t, 'z')
        te['y_' + f] = sum(KEEP ** h * te[f'y_val{h}'] for h in range(n))
        te['spot_' + f] = te.dadp if f == 'dynasty' else te.adp.where(te.adp < 200)
        e = te['val_' + f] - np.interp(np.log(te['spot_' + f]), np.log(G), curves[f])
        te['edge_' + f] = e; te['q_' + f] = e.rank(pct=True)
    return te, curves


def main():
    D, out = sys.argv[1:3]; p = fill(pd.read_parquet(f'{D}/picks.parquet')); repl = json.load(open(f'{D}/repl.json'))
    R = Parallel(-1)(delayed(one)(p, y) for y in range(2014, 2027))
    d = pd.concat([r[0] for r in R]).reset_index(drop=True); curves = {int(r[0].season[0]): r[1] for r in R}
    res = {}  # what happened, ranked against picks made at about the same spot in any year
    for f in FMT:
        spot, v = d['spot_' + f].values, d['y_' + f].values; ok = ~np.isnan(spot) & ~np.isnan(v); q = np.full(len(d), np.nan)
        ix = np.flatnonzero(ok); l = np.log(spot[ix])
        for i in ix:
            k = ix[np.argsort(np.abs(l - np.log(spot[i])))[:80]]; q[i] = ((v[k] < v[i]).mean() + (v[k] <= v[i]).mean()) / 2
        res[f] = q
    rows, tab = [], []
    for i, r in enumerate(d.itertuples()):
        o = dict(y=int(r.season), n=r.name, p=r.pos, t=r.team if isinstance(r.team, str) else 'no team', w=json.loads(r.y_weeks), b=repl[f'{r.season}-{r.pos}'], f={})
        if pd.notna(r.age): o['age'] = int(r.age)
        for f in FMT:
            spot = getattr(r, 'spot_' + f)
            if pd.isna(spot): continue
            g = letter(getattr(r, 'q_' + f), (.85, .6, .3, .1)); got = getattr(r, 'y_' + f)
            h = letter(res[f][i], (.8, .6, .4, .2)) if pd.notna(got) else None
            o['f'][f[0]] = [round(float(spot), 1), g, h, round(getattr(r, 'val_' + f)), None if pd.isna(got) else round(got)]
            exp = np.interp(np.log(spot), np.log(G), curves[r.season][f]) if pd.notna(got) else 0
            if h: tab.append((f, r.season, g, h, got - exp, got))
        if o['f']: o['v'] = [None if pd.isna(x) else round(x) for x in (r.y_val0, r.y_val1, r.y_val2)]; rows.append(o)
    t = pd.DataFrame(tab, columns=['f', 'season', 'g', 'h', 'over', 'got'])
    for f, lo in (('redraft', 2020), ('keeper', 2020), ('dynasty', 2020)):
        x = t[(t.f == f) & (t.season >= lo)]; print(f, x.season.max()); print(x.groupby('g').agg(n=('got', 'size'), got=('got', 'mean'), over=('over', 'mean'), hitAB=('h', lambda v: v.isin(['A', 'B']).mean()), F=('h', lambda v: v.isin(['F']).mean())).round(2))
        print(x.groupby(['season', 'g']).h.apply(lambda v: v.isin(['A', 'B']).mean()).unstack().round(2))
    J = lambda x: json.dumps(x, separators=(',', ':'), allow_nan=False)
    open(f'{out}/picks.json', 'w').write('[\n' + ',\n'.join(map(J, rows)) + '\n]')
    open(f'{out}/curves.json', 'w').write(J([dict(spots=G.tolist(), curves={y: {f[0]: [round(float(v), 1) for v in c] for f, c in cs.items()} for y, cs in curves.items()})]))
    print(len(rows), 'picks')


if __name__ == '__main__':
    main()
