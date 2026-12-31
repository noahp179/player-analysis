import sys;sys.path.insert(0,'data/v2')
from fast import *
import pickle,glob,json,collections
rg=np.random.default_rng(0);TY=(2024,2025,2026)
def boot(x,t):
    k=t[:,0]*100+t[:,1];u=np.unique(k);m=np.array([x[k==w].mean() for w in u]);b=m[rg.integers(0,len(m),(4000,len(m)))].mean(1);return m.mean(),np.percentile(b,5),np.percentile(b,95),(m>0).mean()
V=pickle.load(open('data/v2/P0.pkl.v','rb'));AD=collections.defaultdict(list)
for f in glob.glob('data/v2/fin_*.pkl'):
    for r in pickle.load(open(f,'rb')):
        a=r['adj'] if 'adj' in r else (X*r['x'].reshape(6,-1)[pos]).sum(1);AD[(r['a'],r['ty'])].append(a)
names=sorted({a for a,_ in AD});S={}
for a in names:
    s=proj.copy()
    for y in TY:s[Y==y]+=np.mean(AD[(a,y)],0)[Y==y]
    S[a]=s
ev=[a for a in names if 'control' not in a];top={y:sorted(ev,key=lambda a:-V[a].get(y,-9))for y in TY}
def mix(f):
    s=proj.copy()
    for y in TY:s[Y==y]=np.mean([S[a][Y==y] for a in f(y)],0)
    return s
S['>> Winner on earlier seasons']=mix(lambda y:top[y][:1]);S['>> Best five on earlier seasons, blended']=mix(lambda y:top[y][:5]);S['>> All algorithms, blended']=mix(lambda y:ev)
print({y:top[y][0] for y in TY});S['Expert rankings']=np.where(d.ep.isna(),proj,d.ep)
TT={y:Task([y],40,5) for y in TY};R=[]
for a,s in S.items():
    g=[TT[y].pts(s).copy()-TT[y].base for y in TY];R.append((a,*[x.mean() for x in g],*boot(np.concatenate(g),np.vstack([TT[y].t for y in TY]))))
r=pd.DataFrame(R,columns='a 2024 2025 2026 all lo hi better'.split()).sort_values('all',ascending=False);pd.set_option('display.width',200);pd.set_option('display.max_colwidth',60);print(r.round(2).to_string(index=False))
print('base',{y:round(TT[y].base.mean(),1) for y in TY},'hindsight',{y:round(TT[y].pts(act).mean(),1) for y in TY})
ix={(a,b,c):i for i,(a,b,c) in enumerate(zip(Y,W,d.id))};P1=dict(zip(d.id,d.pos));rows=[]
def best(ps,sc,slots):
    left=sorted([p for p in ps if p in P1],key=lambda p:-sc.get(p,-1));u=[]
    for s in sorted(slots,key=lambda s:s=='FLEX'):
        for p in left:
            if P1[p] in (('RB','WR','TE') if s=='FLEX' else (s,)):u.append(p);left.remove(p);break
    return u
for L in json.load(open('data/real.json')):
    for w,ms in enumerate(L['weeks'],1):
        for m in ms:
            if not m.get('players') or not m['points'] or w>17:continue
            i={p:ix[(L['y'],w,p)] for p in m['players'] if (L['y'],w,p) in ix};q=dict(y=L['y'],w=w,me=m['roster_id'] in L['me'],lg=L['id'][-4:],real=m['points'],sleeper=sum(m['players_points'].get(p,0) for p in best(m['players'],{p:proj[k] for p,k in i.items()},L['slots'])))
            for a,s in S.items():q[a]=sum(m['players_points'].get(p,0) for p in best(m['players'],{p:s[k] for p,k in i.items()},L['slots']))
            rows.append(q)
z=pd.DataFrame(rows);z=z[z.w<z.groupby('y').w.transform('max')+1];z.to_pickle('data/v2/real.pkl');r.to_pickle('data/v2/res.pkl')
c=['real','sleeper',*S];m=z[z.me];print(len(z),len(m));print(pd.DataFrame(dict(all=z[c].mean(),mine=m[c].mean(),mine_total=m[c].sum())).round(1).sort_values('all').to_string())
for a in[k for k in S if k[0]=='>']:t=m[['y','w']].values;print(a,'on N: vs real',np.round(boot((m[a]-m.real).values,t),2),'vs sleeper all',np.round(boot((z[a]-z.sleeper).values,z[['y','w']].values),2))
