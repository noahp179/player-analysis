import json,re,math
import numpy as np,pandas as pd
from build import season_pts,f
T=json.load(open('T.json'));POWER=set(json.load(open('power.json')))
SL={}
for y in range(2009,2027):
    for x in json.load(open(f'sl{y}.json')):
        if x['stats'].get('pts_ppr'):
            q=x['player'];SL.setdefault(x['player_id'],dict(n=re.sub(r'(jr|sr|iii|ii|iv)$','',re.sub('[^a-z]','',(q['first_name']+q['last_name']).lower())),pos=q['position'],s={}))['s'][y]=(x['stats']['pts_ppr'],x['stats'].get('gp') or 0)
WL={('Joique Bell',2010),('Andre Holmes',2011),('Bobby Rainey',2012),('Lance Moore',2005)}
def games(y): return 15 if y==2026 else 17 if y>=2021 else 16
P5={'1','4','5','8','9','21'}  # ACC,Big12,BigTen,SEC,Pac12 group ids checked in names below
def shares(c,yr):
    """Per-season college lines joined across categories, with team market shares."""
    S={}
    for cat in('passing','rushing','receiving'):
        rows=c.get(cat,[])
        for r in rows:
            if r['y']>=yr: continue
            d=S.setdefault(r['y'],dict(t=set())); 
            if r['t']: d['t'].add(r['t'])
            for k,v in r.items():
                if k not in('y','t') and not k.startswith(('yardsPer','long','completionPct','QBR')): d[k]=max(d.get(k,0),f(v))
    out=[]
    for y,d in sorted(S.items()):
        g=lambda k:d.get(k,0)
        t=[T.get(f'{t}-{y}',{}).get('st',{}) for t in sorted(d['t'])]; t=[x for x in t if x.get('rushingYards')]
        ry=t[0].get('receivingYards') or t[0].get('passingYards') if t else None
        o=dict(y=y,py=g('passingYards'),pa=g('passingAttempts'),pc=g('completions'),ptd=g('passingTouchdowns'),pint=g('interceptions'),
               ra=g('rushingAttempts'),ruy=g('rushingYards'),rtd=g('rushingTouchdowns'),rec=g('receptions'),rey=g('receivingYards'),retd=g('receivingTouchdowns'))
        if t:
            q=t[0];gp=q.get('teamGamesPlayed') or q.get('gamesPlayed') or 12
            o['gp']=gp
            o['sh_rey']=min(1,o['rey']/max(ry or 1,800)); o['sh_ruy']=min(1,o['ruy']/max(q.get('rushingYards') or 1,500))
            o['sh_rec']=min(1,o['rec']/max(q.get('receptions') or 1,80)); o['ypta']=o['rey']/max(q.get('passingAttempts') or 1,150)
            o['ppg']=q.get('totalPointsPerGame')
        out.append(o)
    return out
def text(p,years_ok=('bottomline','strengths','weaknesses','comment','predraft','trait1','trait2','trait3','trait4','trait5','production')):
    return re.sub(r'\s+',' ',re.sub('<[^>]+>',' ',' '.join(a.get('text') or '' for a in p['analysis'] if a['type'] in years_ok)))
def row(p):
    y=p['year'];pos='RB' if p['pos'] in('FB','HB') else p['pos'];a=p['attrs'];nn=lambda v:v if v else np.nan
    r=dict(year=y,name=p['name'],pos=pos,fb=p['pos']=='FB',pick=p.get('pick'),rd=p.get('rd'),nflteam=p.get('nflteam'),aid=p.get('aid'),ht=nn(p['ht']),wt=nn(p['wt']),
      grade=nn(a.get('grade')),ovr=nn(a.get('overall')),prk=nn(a.get('rank')),
      forty=nn(a.get('speed')),vert=nn(a.get('combine_vertical')),broad=nn(a.get('combine_broad')),cone=nn(a.get('combine_cones')),text=text(p))
    if r['forty'] and r['forty']<4: r['forty']=np.nan
    for x in p['analysis']:
        if x['type'].startswith('trait') or x['type'] in('production','hws','durability','character'): r['g_'+x['type']]=nn(x.get('grade'))
    s=shares(p.get('col') or {},y); r['ncol']=len(s)
    c=p.get('col') or {}; lt=[(q['y'],q['t']) for v in c.values() for q in v if q['t'] and q['y']<y]
    r['power']=float(any(f'{t}-{yy}' in POWER for yy,t in lt if yy==max(lt)[0])) if lt else 0.
    r['school']=T.get(f'{max(lt)[1]}-{max(lt)[0]}',{}).get('name') if lt else None
    if s:
        L=s[-1];tot=lambda k:sum(x[k] for x in s);mx=lambda k:max((x.get(k,np.nan) for x in s),default=np.nan)
        r['last_y']=L['y'];r['first_y']=s[0]['y'];r['exp']=y-s[0]['y'];r['ppg']=L.get('ppg',np.nan)
        G=lambda x:x.get('gp') or 12
        r.update(l_rey=L['rey']/G(L),l_rec=L['rec']/G(L),l_ruy=L['ruy']/G(L),l_td=(L['rtd']+L['retd'])/G(L),l_py=L['py']/G(L),
          b_scr=max((x['rey']+x['ruy'])/G(x) for x in s),b_rec=max(x['rec']/G(x) for x in s),b_rey=max(x['rey']/G(x) for x in s),
          b_sh_rey=np.nanmax([x.get('sh_rey',np.nan) for x in s]) if any('sh_rey' in x for x in s) else np.nan,
          b_sh_ruy=np.nanmax([x.get('sh_ruy',np.nan) for x in s]) if any('sh_ruy' in x for x in s) else np.nan,
          l_sh_rey=L.get('sh_rey',np.nan),l_sh_ruy=L.get('sh_ruy',np.nan),l_sh_rec=L.get('sh_rec',np.nan),b_ypta=np.nanmax([x.get('ypta',np.nan) for x in s]) if any('ypta' in x for x in s) else np.nan,
          ypc=tot('ruy')/tot('ra') if tot('ra')>=40 else np.nan,ypr=tot('rey')/tot('rec') if tot('rec')>=15 else np.nan)
        pa=tot('pa')
        if pa>=100: r.update(ypa=tot('py')/pa,cmp=tot('pc')/pa,tdr=tot('ptd')/pa,intr=tot('pint')/pa,l_ypa=L['py']/max(L['pa'],50),l_ptd=L['ptd']/G(L),q_ruy=max(x['ruy']/G(x) for x in s),q_rtd=L['rtd']/G(L),patt=pa)
        # breakout: college season number of the first 20% receiving share / 25% rushing share year
        th=[i for i,x in enumerate(s) if x.get('sh_rey',0)>=.2 or (pos=='RB' and x.get('sh_ruy',0)>=.3)]
        r['brk']=(y-s[th[0]]['y']) if th else 0
    # outcomes
    n=season_pts(p['nfl']) if p.get('nfl') else {}
    ok=True;known0=y
    if not n and y<2027:
        k=re.sub(r'(jr|sr|iii|ii|iv)$','',re.sub('[^a-z]','',p['name'].lower()))
        if p.get('pick') or (p['name'],y) in WL:
            c=[v for v in SL.values() if v['n']==k and min(v['s'])>=y and min(v['s'])<=max(y+3,2010) and v['pos'] in('QB','RB','WR','TE','FB')]
            if len(c)>=1: n=c[0]['s']; known0=2009
            elif y<=2008: ok=False
    for k in range(1,8):
        yr=y+k-1
        r[f'y{k}']=np.nan if yr>2026 or not ok or yr<known0 else n.get(yr,(0,0))[0]*17/games(yr)
        r[f'gp{k}']=np.nan if yr>2026 or not ok or yr<known0 else n.get(yr,(0,0))[1]
    return r
if __name__=='__main__':
    P=json.load(open('P2.json'))
    D=pd.DataFrame([row(p) for p in P]);D.to_pickle('D.pkl')
    print(D.shape);print(D.groupby('pos')[['y1','y2','y3','y4','y5']].mean().round(1));print(D.groupby('year').agg(n=('name','size'),ovr=('ovr','count'),sh=('b_sh_rey','count'),y1=('y1','mean'),y1n=('y1','count'),wt=('wt','count')).round(1).T.to_string())
    d=D.assign(c=D[['y1','y2','y3','y4','y5']].mean(axis=1))
    print(d[d.pos!='QB'].sort_values('c',ascending=False)[['name','year','ovr','pick','b_sh_rey','l_sh_ruy','brk','y1','y2','y3']].head(25).to_string())
    print(d[(d.year==2025)].sort_values('y1',ascending=False)[['name','ovr','pick','y1','y2']].head(12))
    from collections import Counter
    print(Counter((v['grp']) for v in T.values()).most_common(30)); 
    for g in ['1','4','5','8','9','151','12','15','17','37','18','80']: print(g,[v['name'] for v in T.values() if v['grp']==g][:4])
    # starter lines by position from complete Sleeper seasons
    for pos,ns in dict(QB=(12,),RB=(12,24,36),WR=(12,24,36),TE=(6,12)).items():
        for k in ns: print(pos,k,[round(sorted((v['s'][y][0]*17/games(y) for v in SL.values() if v['pos']==pos and y in v['s']),reverse=True)[k-1]) for y in range(2012,2027)])
