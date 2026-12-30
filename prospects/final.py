from model import *
from multiprocessing import Pool
LINE=dict(QB=280,RB=178,WR=208,TE=150)      # about QB12, RB24, WR24, TE12 in PPR, 2015-2026
REPL=dict(QB=280,RB=150,WR=172,TE=150)      # best freely available starter in a 12-team league with a flex
SMALL=dict(QB=['l_ypa','l_ptd','q_ruy','exp','power'],RB=['wt','l_scr','b_rec','l_td','b_sh_rey','exp','power'],WR=['wt','l_sh_rey','b_sh_rey','b_ypta','brk','exp','l_ruy','power'],TE=['wt','l_sh_rey','b_sh_rey','b_ypta','brk','exp','power'])
SPEC=dict(pre=(BOARD,SMALL),board=(BOARD,None),post=(['l_pick'],SMALL),pickonly=(['l_pick'],None),stats=([],SMALL))
class Fit:
    def __init__(s,tr,t,anc,ext):
        s.anc,s.ext=anc,ext;y=np.sqrt(np.clip(t,0,None));s.c=y.mean()
        X=tr[anc].values.astype(float) if anc else None
        if anc: s.S=Std().fit(X);s.m=Ridge(alpha=2).fit(s.S(X),y)
        b=s.m.predict(s.S(X)) if anc else np.full(len(y),s.c)
        if ext: X2=tr[ext].values.astype(float);s.S2=Std().fit(X2);s.m2=Ridge(alpha=200 if anc else 30).fit(s.S2(X2),y-b)
    def __call__(s,te):
        b=s.m.predict(s.S(te[s.anc].values.astype(float))) if s.anc else np.full(len(te),s.c)
        if s.ext:
            c=s.m2.predict(s.S2(te[s.ext].values.astype(float)));b=b+c
        return b
HL=float(__import__('os').environ.get('HL','8'));NN=int(__import__('os').environ.get('NN','40'))
def curves(s0,s,M,pos,rec,nn=NN):
    """Outcomes of the past prospects with the closest scores: averages, ranges and chances for each NFL year."""
    o={}
    d=np.abs(s-s0)
    for k in range(5):
        ok=np.isfinite(M[:,k]);dk=d[ok];v=M[ok,k];n=min(nn,len(v));idx=np.argsort(dk)[:n];h=max(dk[idx[-1]],1e-6)*1.001
        w=(1-(dk[idx]/h)**3)**3+.05;w=w*rec[ok][idx];w/=w.sum();v=v[idx];j=np.argsort(v);cw=np.cumsum(w[j])-w[j]/2
        o[f'm{k+1}']=(w*v).sum()
        for q in(20,50,80): o[f'q{q}_{k+1}']=np.interp(q/100,cw,v[j])
        o[f'p{k+1}']=(w*(v>=LINE[pos])).sum();o[f'v{k+1}']=(w*np.clip(v-REPL[pos],0,None)).sum()
    full=np.isfinite(M).all(1);dk=d[full];n=min(nn,full.sum());idx=np.argsort(dk)[:n];h=dk[idx[-1]]*1.001+1e-6;w=(1-(dk[idx]/h)**3)**3+.05;w=w*rec[full][idx];w/=w.sum();Q=M[full][idx]
    o['ever']=(w*(Q>=LINE[pos]).any(1)).sum();o['two']=(w*((Q>=LINE[pos]).sum(1)>=2)).sum();o['bust']=(w*(Q.max(1)<REPL[pos]*.5)).sum()
    o['tot']=sum(o[f'm{k}'] for k in range(1,6));o['val']=sum(o[f'v{k}'] for k in range(1,6));return o
def predict(D,Y,spec,uni):
    anc,ext=SPEC[spec];t,M=target(D,Y);R=[]
    for pos in('QB','RB','WR','TE'):
        i=((D.year<=Y-3)&np.isfinite(t)&uni&(D.pos==pos)).values;te=D[(D.year==Y)&uni&(D.pos==pos)]
        if not len(te): continue
        e=ext and ext[pos];tr=D[i];ti=t[i]
        oof=np.empty(len(tr))
        for y in tr.year.unique():
            h=(tr.year==y).values;oof[h]=Fit(tr[~h],ti[~h],anc,e)(tr[h])
        s=Fit(tr,ti,anc,e)(te)
        for x,(ix,_) in zip(s,te.iterrows()): R.append(dict(ix=ix,s=x,grade=100*(oof<x).mean(),**curves(x,oof,M[i],pos,.5**((Y-tr.year.values)/HL))))
    return pd.DataFrame(R).set_index('ix')
def _j(a):
    D=load();Y,spec=a;u=D.pick.notna() if spec in('post','pickonly') else D.ranked
    return spec,predict(D,Y,spec,u).assign(year=Y)
def allpred(years,specs):
    with Pool(4) as p: R=p.map(_j,[(Y,s) for s in specs for Y in years],chunksize=1)
    return {s:pd.concat([r for q,r in R if q==s]) for s in specs}
