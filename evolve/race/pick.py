"""Whole-season league simulator for waiver pickups. A genome says how to value a player from here on; lineups always follow Sleeper's projections."""
import numpy as np,numba as nb,pickle
FN,O=pickle.load(open('data/v2/panel.pkl','rb'));K=len(FN)
MINP=np.array([1,3,4,1,1,1]);NS=np.array([1,2,3,1,1,1]);SZ=16
@nb.njit(cache=True)
def lineup(ro,pj,ac,pos,NS,nf):
    used=np.zeros(len(ro),nb.boolean);t=0.
    for p in range(6):
        for _ in range(NS[p]):
            b=-1.;bj=-1
            for j in range(len(ro)):
                if ro[j]>=0 and not used[j] and pos[ro[j]]==p and pj[ro[j]]>b:b=pj[ro[j]];bj=j
            if bj>=0:used[bj]=1;t+=ac[ro[bj]]
    for _ in range(nf):
        b=-1.;bj=-1
        for j in range(len(ro)):
            if ro[j]>=0 and not used[j] and 1<=pos[ro[j]]<=3 and pj[ro[j]]>b:b=pj[ro[j]];bj=j
        if bj>=0:used[bj]=1;t+=ac[ro[bj]]
    return t
@nb.njit(cache=True)
def value(F,w):
    n=F.shape[0];v=np.zeros(n)
    for i in range(n):
        for k in range(F.shape[1]):v[i]+=F[i,k]*w[k]
    return v
@nb.njit(cache=True)
def moves(ro,own,v,pos,th,mx,MINP,log,a):
    """up to mx add/drops: best free agent for the worst player he can legally replace"""
    n=len(v);c=0
    for _ in range(mx):
        cnt=np.zeros(6,np.int64)
        for j in ro:
            if j>=0:cnt[pos[j]]+=1
        bg=th;bi=-1;bj=-1
        for p in range(6):
            fb=-1e9;fi=-1
            for i in range(n):
                if not own[i] and pos[i]==p and v[i]>fb:fb=v[i];fi=i
            if fi<0:continue
            for j in range(len(ro)):
                q=ro[j]
                if q<0:g=fb+50
                else:
                    if p!=pos[q] and (cnt[pos[q]]<=MINP[pos[q]] or p>=4 or p==0 and cnt[0]>=2):continue
                    g=fb-v[q]
                if g>bg:bg=g;bi=fi;bj=j
        if bi<0:break
        if ro[bj]>=0:own[ro[bj]]=0
        if a>=0:log[a,c,0]=bi;log[a,c,1]=ro[bj]
        ro[bj]=bi;own[bi]=1;c+=1
    return c
@nb.njit(cache=True)
def season(F,pj,ac,pos,rosters,orders,w0,w1,seat,mx,MINP,NS,log):
    """everyone plays w0 but one seat, which plays w1. Last entry of a genome is the gain a move must promise."""
    W,n,_=F.shape;T=len(rosters);ro=rosters.copy();own=np.zeros(n,nb.boolean)
    for t in range(T):
        for j in ro[t]:
            if j>=0:own[j]=1
    out=np.zeros(W)
    for a in range(W):
        v0=value(F[a],w0);v1=value(F[a],w1)
        if a>0:
            for r in range(mx):
                for t in orders[a]:moves(ro[t],own,v1 if t==seat else v0,pos,w1[-1] if t==seat else w0[-1],1,MINP,log,a if False else -1)
        out[a]=lineup(ro[seat],pj[a],ac[a],pos,NS,2)
    return out
BASE=np.zeros(K+1);BASE[0]=1;BASE[FN.index('out1')]=-3;BASE[FN.index('outk')]=-3;BASE[-1]=1.
def draft(y,T,g):
    o=O[y];F=o['F'][0];v=F[:,0]+.6*F[:,FN.index('old')];pos=o['pos'];rep=[sorted(v[pos==p])[::-1][min(len(v[pos==p])-1,int(k*T))] for p,k in enumerate((1.3,3.6,4.6,1.2,1,1))]
    val=v-np.array(rep)[pos]+g.normal(0,1.2,len(v));val[pos>=4]-=8;mx=[2,6,7,2,1,1];ro=np.full((T,SZ),-1);cnt=np.zeros((T,6),int);free=set(range(len(v)));od=np.argsort(-val)
    for r in range(SZ):
        for t in (range(T) if r%2==0 else range(T-1,-1,-1)):
            need=[p for p in range(6) if cnt[t,p]<MINP[p]];left=SZ-r
            for i in od:
                p=pos[i]
                if i in free and cnt[t,p]<mx[p] and (left>sum(max(0,MINP[q]-cnt[t,q]) for q in range(6)) or p in need):ro[t,r]=i;cnt[t,p]+=1;free.discard(i);break
    return ro
class PT:
    def __init__(s,years,per,seed,pen=0.,T=12,mx=1):
        g=np.random.default_rng(seed);s.L=[];s.mx=mx;s.pen=pen;s.log=np.zeros((20,4,2),np.int64)
        for y in years:
            for _ in range(per):s.L.append((y,draft(y,T,g),np.array([g.permutation(T) for _ in range(20)]),int(g.integers(T))))
        s.b=s.run(BASE);s.t=np.array([l[0] for l in s.L])
    def run(s,w):return np.array([season(O[y]['F'],O[y]['proj'],O[y]['act'],O[y]['pos'],r,o,BASE,w,k,s.mx,MINP,NS,s.log).mean() for y,r,o,k in s.L])
    def f(s,x):s.last=s.run(BASE+x*SC);return (s.last-s.b).mean()-s.pen*np.abs(x).sum()
SC=np.ones(K+1)
# ---- fast version: the other teams' pickups are fixed in advance, only one seat is replayed
FN2=FN+['avgKD','lpKD'];i_=FN.index
for o in O.values():
    kd=(o['F'][:,:,i_('K')]+o['F'][:,:,i_('DEF')]);o['F2']=np.concatenate([o['F'],(o['F'][:,:,1]*kd)[...,None],(o['F'][:,:,0]*kd)[...,None]],2)
K2=len(FN2);B2=np.concatenate([BASE[:-1],[0,0,1.]])
_a=np.concatenate([o['F2'].reshape(-1,K2) for y,o in O.items() if y<2024]);SC2=np.append(4/np.maximum(_a[_a[:,0]>4].std(0),.3),4.)
@nb.njit(cache=True)
def takens(F,pos,rosters,orders,w0,seat,MINP):
    W,n,_=F.shape;T=len(rosters);ro=rosters.copy();own=np.zeros(n,nb.boolean);tk=np.zeros((W,n),nb.boolean);log=np.zeros((1,1,2),np.int64)
    for t in range(T):
        for j in ro[t]:
            if j>=0:own[j]=1
    for a in range(W):
        v0=value(F[a],w0)
        for t in orders[a]:
            if t==seat:
                tk[a]=own
                for j in ro[seat]:
                    if j>=0:tk[a,j]=0
            if a>0:moves(ro[t],own,v0,pos,w0[-1],1,MINP,log,-1)
    return tk
@nb.njit(cache=True)
def solo(V,th,pj,ac,pos,ro0,tk,mx,MINP,NS,nf,out,cnt,rec):
    """replay one team; rec keeps (week, in, out)"""
    W,n=V.shape;ro=ro0.copy();mine=np.zeros(n,nb.boolean);m=0
    for j in ro:
        if j>=0:mine[j]=1
    for a in range(W):
        if a>0:
            for _ in range(mx):
                fb=np.full(6,-1e9);fi=np.full(6,-1)
                for i in range(n):
                    if not tk[a,i] and not mine[i] and V[a,i]>fb[pos[i]]:fb[pos[i]]=V[a,i];fi[pos[i]]=i
                c=np.zeros(6,np.int64)
                for j in ro:
                    if j>=0:c[pos[j]]+=1
                bg=th;bi=-1;bj=-1
                for p in range(6):
                    if fi[p]<0:continue
                    for j in range(len(ro)):
                        q=ro[j]
                        if q<0:g=50+fb[p]
                        else:
                            pq=pos[q]
                            if p!=pq and (c[pq]<=MINP[pq] or p>=4 or (p==0 and c[0]>=2)):continue
                            g=fb[p]-V[a,q]
                        if g>bg:bg=g;bi=fi[p];bj=j
                if bi<0:break
                if ro[bj]>=0:mine[ro[bj]]=0
                if m<len(rec):rec[m,0]=a;rec[m,1]=bi;rec[m,2]=ro[bj]
                m+=1;ro[bj]=bi;mine[bi]=1;cnt[pos[bi]]+=1
        out[a]=lineup(ro,pj[a],ac[a],pos,NS,nf)
    return m
class PF:
    def __init__(s,years,per,seed,pen=0.,T=12,mx=1):
        g=np.random.default_rng(seed);s.L=[];s.mx=mx;s.pen=pen;s.years=list(years);s.n=0
        for y in years:
            o=O[y];s.n=0
            for q in range(per):
                r=draft(y,T,g);k=int(g.integers(T));od=np.array([g.permutation(T) for _ in range(20)]);s.L.append((y,r[k].copy(),takens(o['F'],o['pos'],r,od,BASE,k,MINP)))
        s.t=np.array([(l[0],q%per) for q,l in enumerate(s.L)]);s.ym=[s.t[:,0]==y for y in s.years];s.out=s.base=np.zeros(1);s.base=s.run(B2).copy()
    def run(s,w,keep=False):
        V={y:O[y]['F2']@w[:-1] for y in s.years};s.out=np.empty(len(s.L));s.cnt=np.zeros(6);rec=np.zeros((90,3),np.int64);s.recs=[]
        for q,(y,r,tk) in enumerate(s.L):
            o=O[y];b=np.empty(len(V[y]));m=solo(V[y],w[-1],o['proj'],o['act'],o['pos'],r,tk,s.mx,MINP,NS,2,b,s.cnt,rec);s.out[q]=b.mean()
            if keep:s.recs.append((y,rec[:m].copy(),b.copy()))
        s.n+=1;return s.out
    def f(s,x):s.w=B2+x*SC2;return (s.run(s.w)-s.base).mean()-s.pen*np.abs(x).sum()
    def byyear(s):return np.array([(s.out[m]-s.base[m]).mean() for m in s.ym])
    def beh(s):return s.cnt/len(s.L)/3
