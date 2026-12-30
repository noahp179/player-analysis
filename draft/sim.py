"""12-team PPR leagues, replayed. One team drafts by a ranking under test, eleven draft by ADP with normal
human noise, then every week is played with the real scores. Lineups are set from what was known before each week."""
import json
import numpy as np
from model import POS, curve_x
from sklearn.linear_model import Ridge

TEAMS, ROUNDS = 12, 12
CAP = np.array([2, 5, 6, 2])      # QB, RB, WR, TE
START = np.array([1, 2, 2, 1])    # plus one RB/WR/TE flex


def implied_adp(value, adp, pos, market):
    """The draft spot where the market usually gets this much value."""
    g = np.arange(1, 261); out = np.zeros(len(adp)); pos = np.asarray(pos); adp = np.asarray(adp, float)
    base = market.predict(adp, pos)
    for p in POS:
        k = pos == p; c = market.predict(g, [p] * 260) - g * 1e-4  # strictly falling, so it can be inverted
        out[k] = np.interp(-np.asarray(value)[k], -c, g)
        flat = np.interp(-base[k], -c, g)  # where the curve is flat, keep the player's own spot
        out[k] = np.clip(adp[k] * out[k] / flat, 1, 260)
    return out


def ppg_prior(train, d):
    t = train[train.y_g >= 6]
    return Ridge(alpha=.1, fit_intercept=False).fit(curve_x(t.adp, t.pos), t.y_pts / t.y_g).predict(curve_x(d.adp, d.pos))


def choose(value, adp, pos, free, ok, c, wait, bench):
    """Take the position that loses the most by waiting: best value now minus best likely still there at the next pick."""
    now = np.where(free & ok[pos], value, -1.)
    gone = np.argsort(np.where(free, adp, 1e9))[:wait]
    later = now.copy(); later[gone] = -1.
    flex_open = c[1:].sum() < START[1:].sum() + 1
    best, pick = -1e9, -1
    for p in range(4):
        k = np.flatnonzero((pos == p) & (now >= 0))
        if not len(k): continue
        i = k[np.argmax(now[k] - 1e-3 * adp[k])]
        w = 1. if c[p] < START[p] else (.8 if p and flex_open else (bench if p in (1, 2) else bench * .3))
        s = w * (now[i] - max(later[k].max(), 0) + .15 * now[i]) - 1e-3 * adp[i]
        if s > best: best, pick = s, i
    return pick


def draft(board, pos, slot, mine, adp=None, bench=.5):
    """board: 12 x players, the rank each team sees. mine: the tested team's rank, or ('value', values).
    Returns the owning team for each player."""
    value = None
    if isinstance(mine, tuple): value, mine = mine[1], board[slot]
    owner = np.full(len(pos), -1); cnt = np.zeros((TEAMS, 4), int)
    b = board.copy(); b[slot] = mine
    for r in range(ROUNDS):
        for t in (range(TEAMS) if r % 2 == 0 else range(TEAMS - 1, -1, -1)):
            c = cnt[t]; left = ROUNDS - r
            need = np.maximum(START - c, 0)
            ok = c < CAP
            if r < 8: ok = ok & ~((np.array([1, 0, 0, 1]) == 1) & (c >= 1))   # no backup QB or TE early
            if need.sum() >= left: ok = need > 0
            if value is not None and t == slot:
                wait = 2 * (TEAMS - 1 - slot if r % 2 == 0 else slot)
                i = choose(value, adp, pos, owner < 0, ok, c, wait, bench); owner[i] = t; cnt[t, pos[i]] += 1
                continue
            s = np.where((owner < 0) & ok[pos], b[t], 1e9)
            i = int(np.argmin(s)); owner[i] = t; cnt[t, pos[i]] += 1
    return owner


def season(owner, pos, prior, pts, repl):
    """Weekly points per team. pts: players x weeks, nan when he did not play."""
    W = pts.shape[1]; out = np.zeros((TEAMS, W))
    seen = np.nan_to_num(pts); n = np.cumsum(~np.isnan(pts), 1); tot = np.cumsum(seen, 1)
    proj = np.column_stack([prior] + [(4 * prior + tot[:, w]) / (4 + n[:, w]) for w in range(W - 1)])
    for t in range(TEAMS):
        ix = np.flatnonzero(owner == t); pp = pos[ix]
        for w in range(W):
            tw = 0.; flex = []
            for p in range(4):
                k = ix[pp == p]; k = k[~np.isnan(pts[k, w])]
                c = [(proj[i, w], pts[i, w]) for i in k] + [(repl[p], repl[p])] * 2  # waiver pickups at replacement level
                c.sort(reverse=True); tw += sum(x[1] for x in c[:START[p]])
                if p: flex += c[START[p]:]
            out[t, w] = tw + max(flex)[1]
    return out


def play(d, ranks, prior, repl, seeds, noise=1.):
    """Replay one season for every draft slot. Returns {name: array(slot*seed, [win share, points per week, first in points])}"""
    pos = d.pos.map(POS.index).values; adp = d.adp.values
    pts = np.array([[np.nan if x is None else x for x in json.loads(v)] for v in d.y_weeks], float)
    sd = np.maximum(d.adp_sd.fillna(8).values, .5) * noise
    res = {k: [] for k in ranks}; weekly = {k: [] for k in ranks}
    for seed in seeds:
        rng = np.random.default_rng(seed); board = adp + rng.normal(size=(TEAMS, len(d))) * sd
        for slot in range(TEAMS):
            for name, rk in ranks.items():
                o = draft(board, pos, slot, rk, adp); s = season(o, pos, prior, pts, repl)
                me = s[slot]; beat = (me > np.delete(s, slot, 0)).mean(0)
                res[name].append((beat.mean(), me.mean(), float(s.sum(1).argmax() == slot))); weekly[name].append(beat)
    return {k: np.array(v) for k, v in res.items()}, {k: np.mean(v, 0) for k, v in weekly.items()}
