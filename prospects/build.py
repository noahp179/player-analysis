import json,re
import pandas as pd,numpy as np
P=json.load(open('P2.json'))
def f(x):
    try: return float(str(x).replace(',',''))
    except: return 0.0
def season_pts(n):
    """PPR by NFL season from ESPN rows. Rows for a traded player are summed."""
    out={}
    for cat in('passing','rushing','receiving'):
        rows=n.get(cat,[]); tot={r['y'] for r in rows if not r['t']}
        for r in rows:
            if r['y'] in tot and r['t']: continue   # traded: keep only the combined row
            o=out.setdefault(r['y'],dict(p=0,gp=0,teams={}))
            if cat=='passing': o['p']+=f(r.get('passingYards'))/25+4*f(r.get('passingTouchdowns'))-f(r.get('interceptions'))
            if cat=='rushing': o['p']+=f(r.get('rushingYards'))/10+6*f(r.get('rushingTouchdowns'))-2*f(r.get('rushingFumblesLost'))
            if cat=='receiving': o['p']+=f(r.get('receivingYards'))/10+6*f(r.get('receivingTouchdowns'))+f(r.get('receptions'))-2*f(r.get('receivingFumblesLost'))
            o['teams'][r['t']]=max(o['teams'].get(r['t'],0),f(r.get('gamesPlayed')))
    return {y:(round(o['p'],1),sum(o['teams'].values())) for y,o in out.items()}
if __name__=='__main__':
    sl={}
    nm=lambda s:re.sub(r'(jr|sr|iii|ii|iv)$','',re.sub('[^a-z]','',s.lower()))
    for y in range(2009,2027):
        for x in json.load(open(f'sl{y}.json')):
            if x['stats'].get('pts_ppr'): sl.setdefault((nm(x['player']['first_name']+x['player']['last_name'])),{})[y]=(x['stats']['pts_ppr'],x['stats'].get('gp'))
    diffs=[];miss=[]
    for p in P:
        s=season_pts(p['nfl']) if p.get('nfl') else {}
        k=sl.get(nm(p['name']),{})
        tot=sum(v[0] for y,v in k.items() if y>=p['year'])
        if not s and tot>40: miss.append((p['year'],p['name'],p['pos'],p['pick'],p['aid'],p.get('pro'),round(tot)))
        for y in k:
            if y in s and y>=p['year'] and k[y][0]>50: diffs.append((abs(k[y][0]-s[y][0]),p['name'],y,k[y],s[y]))
    d=np.array([x[0] for x in diffs]);print(len(d),'median abs diff',np.median(d),'p95',np.percentile(d,95));print(sorted(diffs,reverse=True)[:12])
    print(len(miss));print(miss)
    print(max(v[1] for p in P if p.get('nfl') for y,v in season_pts(p['nfl']).items() if y==2026))
    print(P[300]['nfl'].keys() if P[300].get('nfl') else '')
    nocol=[(p['year'],p['name'],p['pos'],p['pick'],p['aid'],p['cid']) for p in P if not p.get('col') and p['pick'] and p['year']>2005];print(len(nocol),nocol[:50])
