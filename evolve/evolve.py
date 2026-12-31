"""Genetic algorithm. A genome is, for each position, a weight for every signal plus an on/off gene for each. Fitness is real lineup points on training seasons."""
from lib import *
import time,pickle
test,seed,pen=int(sys.argv[1]),int(sys.argv[2]),float(sys.argv[3]);inner=len(sys.argv)>4
tr=[y for y in range(2019,test)]
if inner:hold=[tr[-1],tr[-2]];tr=tr[:-2]
R,_=rosters(tr,6,seed);base=lineup(proj,R).mean();rg=np.random.default_rng(seed)
P,K=6,len(NF)
def score(g):w=np.where(g[1],g[0],0);return proj+(X*w[pos]).sum(1)
def fit(g):w=np.where(g[1],g[0],0);return lineup(score(g),R).mean()-base-pen*(np.abs(w).sum()+.05*g[1].sum())
N=60;pop=[(rg.normal(0,.25,(P,K)),rg.random((P,K))<rg.uniform(.05,.5)) for _ in range(N-1)]+[(np.zeros((P,K)),np.zeros((P,K),bool))]
f=np.array([fit(g) for g in pop]);t=time.time();hist=[];sig=.15
GEN=int(260)
for gen in range(GEN):
    o=np.argsort(-f);el=[pop[i] for i in o[:8]];ef=f[o[:8]];new=[]
    while len(new)<N-8:
        a,b=[pop[min(rg.integers(0,N,3),key=lambda i:-f[i])] for _ in range(2)]
        m=rg.random((P,K))<.5
        if rg.random()<.5:m=np.repeat(rg.random((P,1))<.5,K,1)
        w=np.where(m,a[0],b[0]);s=np.where(m,a[1],b[1])
        if rg.random()<.3:w=(a[0]+b[0])/2
        mu=rg.random((P,K))<.08;w=w+mu*rg.normal(0,sig*(1-.8*gen/GEN)*2,(P,K));s=s^(rg.random((P,K))<.012)
        new.append((w,s))
    pop=el+new;f=np.concatenate([ef,[fit(g) for g in new]]);hist.append(f.max())
g=pop[int(np.argmax(f))];w=np.where(g[1],g[0],0);r=dict(w=w,train=lineup(score(g),R).mean()-base,hist=hist)
if inner:
    Q,_=rosters(hold,20,99);r['hold']=lineup(score(g),Q).mean()-lineup(proj,Q).mean()
pickle.dump(r,open(f'data/g_{"i" if inner else "f"}_{test}_{seed}_{pen}.pkl','wb'))
print(test,seed,pen,'train +%.2f'%r['train'],'hold %+.2f'%r['hold'] if inner else '','genes',int((w!=0).sum()),'%.0fs'%(time.time()-t))
