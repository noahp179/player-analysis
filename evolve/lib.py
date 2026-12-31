import numpy as np,pandas as pd
PO=['QB','RB','WR','TE','K','DEF']
d=pd.read_pickle('data/d.pkl');d=d[d.y>=2019].reset_index(drop=True)
d['ep']=np.nan
for (y,w,p),x in d.groupby(['y','w','pos']):
    s=np.sort(x.proj.values)[::-1];r=x.ecr.rank().values;ok=~np.isnan(r)
    d.loc[x.index[ok],'ep']=s[np.clip(r[ok].astype(int)-1,0,len(s)-1)]
F=dict(expert=(d.ep-d.proj).fillna(0).clip(-6,6),recent=d.res2,longer=d.res8,season=(d.avg-d.proj).fillna(0).clip(-10,10)*np.minimum(1,d.n/6),form=(d.form-d.proj).fillna(0).clip(-10,10),lastyr=(d.old-d.proj).fillna(0).clip(-10,10),lastres=d.oldres,
  usage=d.usetr,opp=d.opp*d.proj,itt=(d.itt-22)/4,fav=d.spread/6,home=d.home-.5,rest=d.rest/3,dome=d.dome-.3,wind=(d.wind-6)/6,quest=d.q,dnp=d.dnp,lim=d.lim,tdshare=(d.td/d.proj.clip(1))*4,recs=d.rec,rush=d.ru/2,disagree=d.ecsd.fillna(d.ecsd.median()).clip(0,20)/10,level=d.proj/5)
NF=list(F);X=np.column_stack([np.asarray(F[k],float) for k in NF]);pos=d.pos.map(PO.index).values
for p in range(6):X[pos==p]-=X[(pos==p)&(d.y<2024)].mean(0)   # centring uses training years only
X[np.abs(X)<1e-12]=0
sd=X[d.y<2024].std(0);X/=sd;proj=d.proj.values;act=d.act.values;Y=d.y.values;W=d.w.values
SL=dict(QB=2,RB=5,WR=6,TE=2,K=3,DEF=4);NEED=[1,2,3,1,1,1]
def rosters(years,per,seed,wk=(3,18)):
    """Ten-team drafts on draft-worthiness, then every team sets a lineup. K and DEF: three or four choices, like streaming."""
    rg=np.random.default_rng(seed);out=[[] for _ in PO];tag=[]
    v=np.nan_to_num(np.where(d.avg.isna(),d.old.fillna(d.proj),d.avg*.5+d.old.fillna(d.avg)*.15+d.proj*.35))
    for y in years:
        for w in sorted(set(W[Y==y])):
            if not wk[0]<=w<wk[1]:continue
            for _ in range(per):
                for p,nm in enumerate(PO):
                    ix=np.where((Y==y)&(W==w)&(pos==p))[0];k=SL[nm];key=v[ix]*(1+rg.normal(0,.12,len(ix)))+rg.normal(0,1,len(ix));ix=ix[np.argsort(-key)][:10*k]
                    if len(ix)<10*k:ix=np.concatenate([ix,rg.choice(ix,10*k-len(ix))])
                    a=np.empty((10,k),int)
                    for j in range(k):a[:,j]=rg.permutation(ix[10*j:10*j+10])
                    out[p].append(a)
                tag+=[(y,w)]*10
    return [np.vstack(o) for o in out],np.array(tag)
def lineup(score,R,parts=False):
    n=len(R[0]);r=np.arange(n)[:,None];tot=np.zeros(n);rs=[];rp=[];by=[]
    for p in range(6):
        ix=R[p];s=score[ix];o=np.argsort(-s,1);ix=ix[r,o];k=NEED[p];q=act[ix[:,:k]].sum(1);tot+=q;by.append(q)
        if p in(1,2,3):rs.append(ix[:,k:k+2])
    f=np.hstack(rs);o=np.argsort(-score[f],1)[:,:2];q=act[f[r,o]].sum(1);tot+=q;by.append(q)
    return (tot,by) if parts else tot
