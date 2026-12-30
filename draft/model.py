"""The draft grade: what the market expects from a pick, corrected by facts the market tends to misprice."""
import numpy as np, pandas as pd
from sklearn.ensemble import ExtraTreesRegressor
from sklearn.linear_model import Ridge
from sklearn.preprocessing import StandardScaler

POS = ['QB', 'RB', 'WR', 'TE']


def curve_x(adp, pos):
    l = np.log(np.clip(np.asarray(adp, float), 1, 260))
    pos = np.asarray(pos)
    return np.column_stack([z * (pos == p) for p in POS for z in (np.ones_like(l), l, l ** 2)])


class Market:
    """Average result of past picks at this spot in the draft, by position."""
    def fit(self, adp, pos, y):
        self.m = Ridge(alpha=1e-1, fit_intercept=False).fit(curve_x(adp, pos), y)
        return self

    def predict(self, adp, pos):
        g = np.arange(1, 261)
        out = np.zeros(len(adp)); adp = np.clip(np.asarray(adp, float), 1, 260); pos = np.asarray(pos)
        for p in POS:  # never let a later pick be worth more than an earlier one
            c = np.minimum.accumulate(np.clip(self.m.predict(curve_x(g, [p] * 260)), 0, None))
            out[pos == p] = np.interp(adp[pos == p], g, c)
        return out


def features(d, rank='adp'):
    """Draft-day facts. Production is measured against what players at the same position and price had done."""
    x = pd.DataFrame(index=d.index)
    a = np.log(d[rank].clip(1, 260)); has = d.ppg1.notna()
    vet = lambda s: s.where(has)
    ppg = (d.ppg1 * d.g1 + .5 * d.ppg2.fillna(0) * d.g2 + .25 * d.ppg3.fillna(0) * d.g3) / (d.g1 + .5 * d.g2 + .25 * d.g3).replace(0, np.nan)
    for p in POS:
        k = (d.pos == p).astype(float)
        x[f'{p}'] = k; x[f'{p}_a'] = k * a
        x[f'{p}_age'] = k * (d.age - {'QB': 29, 'RB': 25, 'WR': 26, 'TE': 27}[p]).fillna(0)
        x[f'{p}_old'] = k * (d.age - {'QB': 35, 'RB': 27.5, 'WR': 30, 'TE': 31}[p]).clip(0).fillna(0)
        x[f'{p}_ppg'] = k * ppg.fillna(d.pos.map({'QB': 17, 'RB': 10, 'WR': 10, 'TE': 8}))
        x[f'{p}_rook'] = k * (d.exp == 0)
        x[f'{p}_soph'] = k * (d.exp == 1)
        x[f'{p}_pick'] = k * np.log(d['pick'].clip(1, 260))
        x[f'{p}_same'] = k * d.ahead_same.clip(0, 3)
    x['trend'] = vet(d.late1 - d.ppg1).fillna(0).clip(-8, 8)
    x['jump'] = (d.ppg1 - d.ppg2).fillna(0).clip(-10, 10)
    x['missed'] = (16 - d.g1).clip(0, 16).where(has, 0)
    x['missed2'] = (16 - d.g2).clip(0, 16).where(d.ppg2.notna(), 0)
    x['tpg'] = d.tpg1.fillna(0); x['cpg'] = d.cpg1.fillna(0); x['tshare'] = d.tshare1.fillna(0)
    use = (d.cpg1 * .035 + d.tpg1 * .055)  # touchdowns this much work usually brings
    x['tdluck'] = (d.tdpg1 - use).where(d.pos != 'QB').fillna(0)
    x['ypt'] = (d.ypt1 - 7.5).where(d.tpg1 > 3).clip(-4, 5).fillna(0)
    x['ypc'] = (d.ypc1 - 4.3).where((d.pos == 'RB') & (d.cpg1 > 5)).clip(-2, 2).fillna(0)
    x['moved'] = d.moved.fillna(0)
    x['qb'] = np.log(d.qb_adp).where(d.pos != 'QB', np.log(80)); x['any'] = d.ahead_any.clip(0, 5)
    x['vac_t'] = d.vac_t.where(d.pos.isin(['WR', 'TE']), 0); x['vac_c'] = d.vac_c.where(d.pos == 'RB', 0)
    x['spread'] = (d.adp_sd / d.adp.clip(4)).fillna(.12).clip(0, .6)
    return x


class Grade:
    def __init__(self, alpha=300, trust=1., trees=300, leaf=15, mix=.5, seed=0, rank='adp'):
        self.__dict__.update(alpha=alpha, trust=trust, trees=trees, leaf=leaf, mix=mix, seed=seed, rank=rank)

    def fit(self, d, y):
        self.market = Market().fit(d[self.rank], d.pos, y)
        m = self.market.predict(d[self.rank], d.pos)
        s = np.sqrt(m + 10)  # early picks swing more, so weigh misses relative to their usual size
        X = features(d, self.rank); r = (y - m) / s
        self.sc = StandardScaler().fit(X)
        self.lin = Ridge(alpha=self.alpha).fit(self.sc.transform(X), r)
        self.et = ExtraTreesRegressor(self.trees, min_samples_leaf=self.leaf, max_features=.4, random_state=self.seed, n_jobs=1).fit(X, r) if self.mix else None
        return self

    def parts(self, d):
        m = self.market.predict(d[self.rank], d.pos); X = features(d, self.rank)
        r = (1 - self.mix) * self.lin.predict(self.sc.transform(X))
        if self.mix: r = r + self.mix * self.et.predict(X)
        return m, self.trust * r * np.sqrt(m + 10)

    def predict(self, d):
        m, r = self.parts(d)
        return np.clip(m + r, 0, None)
