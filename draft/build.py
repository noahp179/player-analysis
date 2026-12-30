"""Join draft-day rankings to weekly PPR results. One row per drafted player per season.

Every column was knowable on draft day except those starting with `y_`, which are results.
usage: python3 draft/build.py DATA_DIR
"""
import json, re, sys
from pathlib import Path
import numpy as np, pandas as pd

D = Path(sys.argv[1])
FIRST, LAST = 2010, 2026
POS = ['QB', 'RB', 'WR', 'TE']
ALIAS = {'robbiechosen': 'robbieanderson', 'hollywoodbrown': 'marquisebrown', 'chrisherndon': 'christopherherndon',
         'gabedavis': 'gabrieldavis', 'kennygainwell': 'kennethgainwell', 'chigokonkwo': 'chigoziemokonkwo',
         'joshuapalmer': 'joshpalmer', 'beaniewells': 'chriswells', 'timwright': 'timothywright'}
# replacement level: per-game average of the best players a 12-team league leaves unstarted
REPL = {'QB': (12, 16), 'RB': (30, 38), 'WR': (36, 46), 'TE': (12, 16)}
TEAM = {'LAR': 'LA', 'OAK': 'LV', 'SD': 'LAC', 'STL': 'LA', 'JAC': 'JAX', 'ARZ': 'ARI', 'BLT': 'BAL', 'CLV': 'CLE', 'HST': 'HOU', 'SL': 'LA'}
KICKOFF = {2020: '2020-09-10', 2021: '2021-09-09', 2022: '2022-09-08', 2023: '2023-09-07', 2024: '2024-09-05', 2025: '2025-09-04', 2026: '2026-09-09'}


def key(s):
    s = re.sub(r"[.'’\-,]", '', str(s).lower())
    s = re.sub(r'\b(jr|sr|ii|iii|iv|v)\b', '', s)
    s = re.sub(r'\s+', '', s)
    return ALIAS.get(s, s)


def last_week(y):
    """Last week of the fantasy season. 2026 has been played only through week 16."""
    return 16 if y <= 2020 or y == 2026 else 17


def load_weeks():
    txt = ['player_id', 'player_display_name', 'position', 'season_type', 'team']
    num = ['season', 'week', 'attempts', 'passing_yards', 'passing_tds', 'passing_interceptions', 'passing_2pt_conversions', 'carries',
           'rushing_yards', 'rushing_tds', 'rushing_2pt_conversions', 'receptions', 'targets', 'receiving_yards', 'receiving_tds',
           'receiving_2pt_conversions', 'special_teams_tds', 'fumbles_lost_total', 'target_share']
    w = pd.concat([pd.read_csv(D / f'wk_{y}.csv', usecols=txt + num, low_memory=False) for y in range(2006, LAST + 1)])
    w = w[w.season_type == 'REG'].copy()
    w[num] = w[num].fillna(0)
    w['position'] = w.position.replace({'FB': 'RB', 'HB': 'RB'})
    w['team'] = w.team.replace(TEAM)
    # standard PPR: 4-point passing touchdowns, minus 1 interception, minus 2 lost fumble
    w['tds'] = w.rushing_tds + w.receiving_tds
    w['pts'] = (w.passing_yards * .04 + w.passing_tds * 4 - w.passing_interceptions + 2 * (w.passing_2pt_conversions
                + w.rushing_2pt_conversions + w.receiving_2pt_conversions) + (w.rushing_yards + w.receiving_yards) * .1
                + 6 * (w.tds + w.special_teams_tds) + w.receptions - 2 * w.fumbles_lost_total)
    return w.sort_values(['player_id', 'season', 'week'])


def season_table(w):
    late = w[w.week >= 10].groupby(['player_id', 'season']).pts.mean().rename('late')
    s = w.groupby(['player_id', 'season']).agg(name=('player_display_name', 'last'), pos=('position', 'last'), g=('week', 'nunique'),
        pts=('pts', 'sum'), sd=('pts', 'std'), att=('attempts', 'sum'), car=('carries', 'sum'), tgt=('targets', 'sum'),
        tds=('tds', 'sum'), ryd=('rushing_yards', 'sum'), recyd=('receiving_yards', 'sum'), tshare=('target_share', 'mean'),
        t1=('team', 'last')).join(late).reset_index()
    s['ppg'] = s.pts / s.g
    return s


def replacement(w):
    x = w[w.week <= w.season.map(last_week)]
    a = x.groupby(['season', 'position', 'player_id']).pts.agg(['mean', 'size']).reset_index()
    out = {}
    for y in range(2006, LAST + 1):
        for p, (lo, hi) in REPL.items():
            v = a[(a.season == y) & (a.position == p) & (a['size'] >= 8)]['mean'].sort_values(ascending=False)
            out[y, p] = v.iloc[lo:hi].mean()
    return out


def expert_ranks():
    """Last FantasyPros PPR and dynasty consensus captured before each season opened."""
    f = pd.read_parquet(D / 'fpecr.parquet', columns=['fp_page', 'player', 'pos', 'ecr', 'scrape_date'])
    f['scrape_date'] = f.scrape_date.astype(str)
    rows = []
    for y, k in KICKOFF.items():
        for kind, page in {'ecr': 'ppr-cheatsheets', 'decr': 'dynasty-overall'}.items():
            x = f[f.fp_page.isin([page, f'/nfl/rankings/{page}.php']) & (f.scrape_date < k) & (f.scrape_date > f'{y}-08-01')]
            x = x[x.scrape_date == x.scrape_date.max()]
            print(y, kind, x.scrape_date.iloc[0], len(x))
            x = x[x.pos.isin(POS)]
            rows.append(pd.DataFrame({'season': y, 'k': x.player.map(key), 'pos': x.pos, 'kind': kind, 'v': x.ecr}))
    e = pd.concat(rows).drop_duplicates(['season', 'k', 'pos', 'kind'])
    return e.pivot(index=['season', 'k', 'pos'], columns='kind', values='v').reset_index()


def match(w, s, rosters):
    """Attach a player id to every name in the draft rankings."""
    first = w.groupby(['season', 'player_id']).team.first()
    pts = s.set_index(['season', 'player_id']).pts
    rows = []
    for y, ros in rosters.items():
        prior = s[s.season.isin([y - 1, y])].drop_duplicates('player_id')
        prior = prior.assign(k=prior.name.map(key))
        for kind in ('adp', 'dyn'):
            for p in json.load(open(D / f'{kind}_{y}.json')).get('players', []):
                if p['position'] not in POS: continue
                k = key(p['name'])
                c = (ros[(ros.k == k) & (ros.p == p['position'])].gsis_id.tolist() or ros[(ros.k == k) & ros.p.isin(POS)].gsis_id.tolist()
                     or prior[(prior.k == k) & (prior.pos == p['position'])].player_id.tolist())
                if len(c) > 1:  # two players share a name: the listed team, else whoever was better last year
                    t = [i for i in c if first.get((y, i)) == TEAM.get(p['team'], p['team'])]
                    c = t if len(t) == 1 else sorted(c, key=lambda i: -pts.get((y - 1, i), 0))
                rows.append(dict(season=y, kind=kind, name=p['name'], pos=p['position'], adp=p['adp'], sd=p['stdev'], pid=c[0] if c else None))
    a = pd.DataFrame(rows)
    print('unmatched:', a[a.pid.isna()][['season', 'kind', 'name', 'pos', 'adp']].to_string())
    a = a.dropna(subset=['pid']).sort_values('adp')
    dup = a[a.duplicated(['season', 'kind', 'pid'], keep=False)]
    print('same id twice:', dup[['season', 'kind', 'name', 'pos', 'adp']].to_string())
    a = a.drop_duplicates(['season', 'kind', 'pid'])
    m = a[a.kind == 'adp'].merge(a[a.kind == 'dyn'], on=['season', 'pid', 'pos'], how='outer', suffixes=('', '_d'))
    m['name'] = m.name.fillna(m.name_d)
    return m.rename(columns={'sd': 'adp_sd', 'adp_d': 'dadp'})[['season', 'pid', 'pos', 'name', 'adp', 'adp_sd', 'dadp']]


def main():
    w = load_weeks(); s = season_table(w); repl = replacement(w)
    rosters = {}
    for y in range(FIRST, LAST + 1):
        r = pd.read_csv(D / f'ros_{y}.csv', low_memory=False).dropna(subset=['gsis_id']).drop_duplicates('gsis_id')
        rosters[y] = r.assign(k=r.full_name.map(key), p=r.position.replace({'FB': 'RB', 'HB': 'RB'}), team=r.team.replace(TEAM))
    a = match(w, s, rosters)
    a['k'] = a.name.map(key)
    a = a.merge(expert_ranks(), on=['season', 'k', 'pos'], how='left')

    pl = pd.read_csv(D / 'players.csv', low_memory=False).drop_duplicates('gsis_id').set_index('gsis_id')
    dp = pd.read_csv(D / 'draft_picks.csv', low_memory=False).dropna(subset=['gsis_id']).drop_duplicates('gsis_id').set_index('gsis_id')
    first = w.groupby(['season', 'player_id']).team.first().to_dict()
    rteam = {(y, i): t for y, r in rosters.items() for i, t in zip(r.gsis_id, r.team)}
    team_of = lambda y, i: first.get((y, i)) or rteam.get((y, i))
    st = {(r.season, r.player_id): r for r in s.itertuples()}
    wk = {k: g for k, g in w[['season', 'player_id', 'week', 'pts']].groupby(['season', 'player_id'])}
    out = []
    for y, grp in a.groupby('season'):
        q = s[s.season == y - 1].copy()  # share of last year's targets and carries that left each team
        q['left'] = [team_of(y, i) != t for i, t in zip(q.player_id, q.t1)]
        vac = {t: (g.tgt[g.left].sum() / max(1, g.tgt.sum()), g.car[g.left].sum() / max(1, g.car.sum())) for t, g in q.groupby('t1')}
        grp = grp.assign(team=[team_of(y, i) for i in grp.pid], m=grp.adp.fillna(grp.dadp + 300)).sort_values('m')
        for r in grp.itertuples():
            P = [st.get((y - j, r.pid)) for j in (1, 2, 3)]
            f = dict(season=y, pid=r.pid, name=r.name, pos=r.pos, team=r.team, adp=r.adp, adp_sd=r.adp_sd, dadp=r.dadp, ecr=r.ecr, decr=r.decr)
            b = pd.to_datetime(pl.birth_date.get(r.pid), errors='coerce')
            f['age'] = (pd.Timestamp(f'{y}-09-01') - b).days / 365.25 if pd.notna(b) else np.nan
            f['exp'] = y - pl.rookie_season.get(r.pid, np.nan)
            f['pick'] = dp.pick.get(r.pid, 260)
            for j, z in zip((1, 2, 3), P):
                f[f'ppg{j}'] = z.ppg if z else np.nan
                f[f'g{j}'] = z.g if z else 0
            if z := P[0]:
                f.update(late1=z.late, sd1=z.sd, tpg1=z.tgt / z.g, cpg1=z.car / z.g, tshare1=z.tshare, tdpg1=z.tds / z.g,
                         ypt1=z.recyd / max(1, z.tgt), ypc1=z.ryd / max(1, z.car), apg1=z.att / z.g, moved=float(z.t1 != r.team))
            c = grp[(grp.team == r.team) & (grp.m < r.m)]
            f['ahead_same'] = (c.pos == r.pos).sum()
            f['ahead_any'] = c.pos.isin(['RB', 'WR', 'TE']).sum()
            qb = grp[(grp.team == r.team) & (grp.pos == 'QB')].m
            f['qb_adp'] = min(qb.min(), 200) if len(qb) else 200
            f['vac_t'], f['vac_c'] = vac.get(r.team, (0, 0))
            for h in range(4):  # results: this season and the three after it
                yy = y + h
                if yy > LAST:
                    f[f'y_val{h}'] = np.nan; continue
                q = wk.get((yy, r.pid))
                q = q[q.week <= last_week(yy)] if q is not None else None
                f[f'y_val{h}'] = max(0., float((q.pts - repl[yy, r.pos]).sum())) if q is not None and len(q) else 0.
                v = [None] * last_week(yy)
                if q is not None:
                    for i, x in zip(q.week, q.pts): v[int(i) - 1] = round(float(x), 1)
                f[f'y_weeks{h or ""}'] = json.dumps(v)
                if h == 0:
                    f['y_pts'] = sum(x or 0 for x in v); f['y_g'] = sum(x is not None for x in v)
            out.append(f)
    o = pd.DataFrame(out)
    o.to_parquet(D / 'picks.parquet')
    json.dump({f'{y}-{p}': round(v, 2) for (y, p), v in repl.items()}, open(D / 'repl.json', 'w'))
    print(o.groupby('season').agg(n=('adp', 'count'), dyn=('dadp', 'count'), ecr=('ecr', 'count'), age=('age', 'count'), exp=('exp', 'count'), v=('y_val0', 'mean')).round(1))
    print(pd.Series(repl).unstack().round(1))
    print(o[o.season.ge(2020) & o.adp.lt(100) & o.ecr.isna()][['season', 'name', 'adp']].to_string())


if __name__ == '__main__':
    main()
