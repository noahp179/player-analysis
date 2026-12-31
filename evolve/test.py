from lib import *
import pickle,glob,json,collections
rg=np.random.default_rng(0)
def boot(x,t):
    ws=sorted(set(map(tuple,t)));m=np.array([x[(t==w).all(1)].mean() for w in ws]);b=[m[rg.integers(0,len(m),len(m))].mean() for _ in range(4000)];return m.mean(),np.percentile(b,5),np.percentile(b,95),(m>0).mean(),(m*1).sum()
ep=np.where(d.ep.isna(),proj,d.ep);S=proj.copy();WT={}
for y in(2024,2025,2026):
    fs=glob.glob(f'data/g_f_{y}_*.pkl');w=np.mean([pickle.load(open(f,'rb'))['w'] for f in fs],0);WT[y]=w;m=Y==y;S[m]=(proj+(X*w[pos]).sum(1))[m];print(y,len(fs),'evolved versions averaged')
A=[];T=[]
for y in(2024,2025,2026):
    R,t=rosters([y],40,5);b=lineup(proj,R);q,bq=lineup(S,R,1);_,bb=lineup(proj,R,1);x=q-b
    print(y,'sleeper %.1f evolved %.1f experts %.1f hindsight %.1f'%(b.mean(),q.mean(),lineup(ep,R).mean(),lineup(act,R).mean()),'gain %+.2f (90%% %+.2f to %+.2f), better weeks %.0f%%'%(lambda r:(r[0],r[1],r[2],100*r[3]))(boot(x,t)),'by spot',[f'{n}{(i-j).mean():+.2f}' for n,i,j in zip(PO+['FLEX'],bq,bb)]);A.append(x);T.append(t)
print('ALL %+.2f %+.2f..%+.2f better weeks %.2f'%boot(np.concatenate(A),np.vstack(T))[:4])
if WT:
    w=np.mean(list(WT.values()),0)
    for p in range(6):print(PO[p],{NF[j]:round(float(w[p,j]),2) for j in np.argsort(-abs(w[p]))[:6] if abs(w[p,j])>.03})
