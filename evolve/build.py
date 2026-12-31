"""One row per player-week, using only what was known before kickoff."""
import json,re,numpy as np,pandas as pd,collections,os
D='data/';POS=['QB','RB','WR','TE','K','DEF']
plain=lambda n:re.sub(r'\s','',re.sub(r' (jr|sr|ii|iii|iv|v)$','',re.sub(r'[^a-z ]','',n.lower())))
fix={'LAR':'LA','JAC':'JAX','OAK':'OAK'}
g=pd.read_csv(D+'games.csv');g=g[(g.season>=2018)&(g.game_type=='REG')]
G={}
for r in g.itertuples():
    for t,home in((r.home_team,1),(r.away_team,0)):
        sp=r.spread_line if home else -r.spread_line
        G[(r.season,r.week,t)]=(r.total_line/2+sp/2,sp,home,(r.home_rest if home else r.away_rest)-7,int(r.roof in('dome','closed')),r.wind if r.wind==r.wind else 0)
e=pd.read_parquet(D+'ec.parquet',columns=['fp_page','player','pos','team','ecr','sd','scrape_date'])
pg=lambda s:s.str.replace('/nfl/rankings/','').str.replace('.php','')
e['pg']=pg(e.fp_page);want={'qb':'QB','ppr-rb':'RB','ppr-wr':'WR','ppr-te':'TE','k':'K','dst':'DEF'}
e=e[e.pg.isin(want)];e['p']=e.pg.map(want);e['scrape_date']=pd.to_datetime(e.scrape_date)
E={p:dict(tuple(x.groupby('scrape_date'))) for p,x in e.groupby('p')}
print({p:len(x) for p,x in E.items()})
inj={}
for y in range(2020,2027):
    for r in pd.read_csv(D+f'inj_{y}.csv').itertuples():
        inj[(y,r.week,plain(str(r.full_name)))]=(r.report_status,r.practice_status)
H=collections.defaultdict(list);AL=collections.defaultdict(list);rows=[]   # H: id-> (season,week,pts,proj,use)
def ew(v,h):
    k=.5**(np.arange(len(v))[::-1]/h);return float((k*v).sum()/k.sum()) if len(v) else 0.
for y in range(2018,2027):
    AL.clear()
    for w in range(1,(18 if y>=2021 else 17)):
        f=D+f'projections_{y}_{w}.json';P=json.load(open(f));S={r['id']:r for r in json.load(open(D+f'stats_{y}_{w}.json'))}
        if not any(r['s'].get('gp') for r in S.values()):continue
        day=pd.Timestamp(g[(g.season==y)&(g.week==w)].gameday.max())
        ec={}
        for p in E:
            ds=[d for d in E[p] if day-pd.Timedelta(days=6)<=d<=day]
            if ds:
                x=E[p][max(ds)].drop_duplicates('player').sort_values('ecr')
                for i,(n,t,sd) in enumerate(zip(x.player,x.team,x.sd)):ec[(p,plain(n))]=(i+1,sd)
        lg={p:np.mean([np.mean(v[-8:]) for (o,q),v in AL.items() if q==p]) if any(q==p for _,q in AL) else 0 for p in POS}
        for r in P:
            pos=r['pos'];pr=r['s'].get('pts_ppr',r['s'].get('pts_std',0)) or 0
            if pos not in POS or pr<(3 if pos in('RB','WR','TE') else 2) or not r['opp']:continue
            a=S.get(r['id']);played=bool(a and a['s'].get('gp'));act=(a['s'].get('pts_ppr',a['s'].get('pts_std',0)) or 0) if played else 0.
            h=H[r['id']];cur=[x for x in h if x[0]==y];old=[x for x in h if x[0]==y-1]
            res=np.array([x[2]-x[3] for x in cur if x[3]>0]);pts=np.array([x[2] for x in cur]);use=np.array([x[4] for x in cur],float);ypu=0
            al=AL.get((r['opp'],pos),[]);n=len(al)
            t=fix.get(r['team'],r['team'])
            if t=='OAK' and y>=2020:t='LV'
            gg=G.get((y,w,t),(22,0,.5,0,0,0));st,pc=inj.get((y,w,plain(r['n'])),(None,None))
            k=len(res);sh=lambda v,c:v*len(cur)/(len(cur)+c)
            c=ec.get((pos,plain(r['n']))) or (ec.get((pos,plain(r['n'].split()[-1]))) if pos=='DEF' else None)
            rows.append(dict(y=y,w=w,id=r['id'],name=r['n'],pos=pos,team=r['team'],act=act,played=played,proj=pr,ecr=c[0] if c else np.nan,ecsd=c[1] if c else np.nan,
              res2=ew(res,2)*k/(k+3),res8=ew(res,8)*k/(k+6),avg=(pts.mean() if len(pts) else np.nan),form=(ew(pts,2) if len(pts) else np.nan),old=np.mean([x[2] for x in old]) if len(old)>3 else np.nan,oldres=np.mean([x[2]-x[3] for x in old if x[3]>0] or [0])*min(1,len(old)/10),
              usetr=((use[-2:].mean()-use.mean()) if len(use)>2 else 0),use=(ew(use,3) if len(use) else np.nan),opp=((np.mean(al[-8:])/lg[pos]-1)*n/(n+4) if n and lg[pos] else 0),
              itt=gg[0],spread=gg[1],home=gg[2],rest=gg[3],dome=gg[4],wind=gg[5],q=int(st=='Questionable'),dnp=int(str(pc).startswith('Did')),lim=int(str(pc).startswith('Lim')),td=(r['s'].get('rush_td',0) or 0)*6+(r['s'].get('rec_td',0) or 0)*6+(r['s'].get('pass_td',0) or 0)*4,rec=r['s'].get('rec',0) or 0,ru=(r['s'].get('rush_yd',0) or 0)/10,n=len(cur)))
        pj={r['id']:(r['s'].get('pts_ppr',r['s'].get('pts_std',0)) or 0) for r in P};wk=collections.Counter()
        for i,a in S.items():
            if not a['s'].get('gp') or a['pos'] not in POS:continue
            v=a['s'].get('pts_ppr',a['s'].get('pts_std',0)) or 0;s=a['s'];H[i].append((y,w,v,pj.get(i,0),(s.get('rec_tgt',0) or 0)*1.5+(s.get('rush_att',0) or 0)*.6+(s.get('pass_att',0) or 0)*.4));wk[(a['opp'],a['pos'])]+=v
        for k_,v in wk.items():AL[k_].append(v)
d=pd.DataFrame(rows);d.to_pickle(D+'d.pkl');print(d.groupby(['y','pos']).size().unstack());print(d.groupby('y')[['ecr','itt']].apply(lambda x:x.notna().mean()).round(2));print(d[d.pos.isin(['K','DEF'])].groupby('pos')[['proj','act']].mean(),d.groupby('y').played.mean())
