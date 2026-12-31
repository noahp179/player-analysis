"""algorithms whose genome is a program or a network, not a list of weights"""
import sys;sys.path.insert(0,'data/v2')
from fast import *
import time,pickle,copy
K=X.shape[1];PR=[np.where(pos==p)[0] for p in range(6)];OH=np.eye(6)[pos]
class Prob:
    """rows used by the task only, per position"""
    def __init__(s,T):s.T=T;m=np.zeros(len(proj),bool);m[T.rows]=1;s.r=[r[m[r]] for r in PR];s.x=[X[r].T for r in s.r];s.adj=np.zeros(len(proj));s.all=T.rows;s.XA=np.hstack([X[s.all],OH[s.all]])
    def score(s):return s.T.gain(proj+s.adj)
# --- genetic programming: one formula per position
UN={'neg':np.negative,'abs':np.abs,'tanh':np.tanh,'pos':lambda a:np.maximum(a,0)};BI={'+':np.add,'-':np.subtract,'*':np.multiply,'max':np.maximum,'min':np.minimum,'if>':lambda a,b:np.where(a>.5,b,0)}
def rt(g,d):
    if d==0 or g.random()<.25:return ('x',int(g.integers(K))) if g.random()<.65 else ('c',float(g.normal(0,.5)))
    if g.random()<.2:return (str(g.choice(list(UN))),rt(g,d-1))
    return (str(g.choice(list(BI))),rt(g,d-1),rt(g,d-1))
def ev(t,x):
    if t[0]=='x':return x[t[1]]
    if t[0]=='c':return np.full(x.shape[1],t[1])
    if t[0] in UN:return UN[t[0]](ev(t[1],x))
    return BI[t[0]](ev(t[1],x),ev(t[2],x))
sz=lambda t:1+sum(sz(c) for c in t[1:] if isinstance(c,tuple))
def subs(t,path=()):
    yield path
    for i,c in enumerate(t[1:],1):
        if isinstance(c,tuple):yield from subs(c,path+(i,))
def get(t,p):
    for i in p:t=t[i]
    return t
def put(t,p,n):
    if not p:return n
    l=list(t);l[p[0]]=put(t[p[0]],p[1:],n);return tuple(l)
def gp(T,P,B,g,pen,rules=False):
    Z=('c',0.);z=lambda t:np.clip(ev(t,x_),-5,5)
    def fit(ind,cache):
        for p in range(6):
            P.adj[P.r[p]]=np.clip(ev(ind[p],P.x[p]),-5,5)
        return P.score()-pen*.12*sum(sz(t) for t in ind if t!=Z)
    def small():return ('*',('c',float(g.normal(0,.4))),rt(g,2))
    if rules:
        def small():
            r=lambda:('*',('c',float(g.normal(0,.8))),('if>',('-',('x',int(g.integers(K))),('c',float(g.normal(0,1)))),('c',1.)))
            return r() if g.random()<.6 else ('+',r(),r())
    N=60;pop=[[small() if g.random()<.3 else Z for _ in range(6)] for _ in range(N-1)]+[[Z]*6];F=np.array([fit(i,None) for i in pop]);n=N
    while n<B:
        o=np.argsort(-F);new=[pop[i] for i in o[:4]];nf=[F[i] for i in o[:4]]
        while len(new)<N:
            t3=lambda:pop[max(g.integers(0,N,3),key=lambda i:F[i])]
            a,b=list(t3()),t3();p=int(g.integers(6));u=g.random()
            if u<.35:
                for q in range(6):
                    if g.random()<.5:a[q]=b[q]
            elif u<.55 and not rules:sa=list(subs(a[p]));sb=list(subs(b[p]));a[p]=put(a[p],sa[g.integers(len(sa))],get(b[p],sb[g.integers(len(sb))]))
            elif u<.7:a[p]=('+',a[p],small()) if a[p]!=Z else small()
            elif u<.8:a[p]=Z
            else:
                sa=list(subs(a[p]));q=sa[g.integers(len(sa))];v=get(a[p],q);a[p]=put(a[p],q,('c',v[1]+float(g.normal(0,.2))) if v[0]=='c' else ('x',int(g.integers(K))) if v[0]=='x' else ('*',('c',float(g.normal(1,.3))),v))
            if sz(a[p])>40:a[p]=Z
            new.append(a);nf.append(fit(a,None));n+=1
        pop=new;F=np.array(nf)
    b=pop[int(F.argmax())];fit(b,None);full=np.zeros(len(proj))
    for p in range(6):full[PR[p]]=np.clip(ev(b[p],X[PR[p]].T),-5,5)
    return full,b
# --- fixed network, weights evolved
def net(T,P,B,g,pen):
    H=6;I=K+6;D=I*H+H+H+1
    def out(th,x):a=th[:I*H].reshape(I,H);return np.clip(np.tanh(x@a+th[I*H:I*H+H])@th[I*H+H:I*H+2*H]+th[-1],-5,5)
    def f(th):P.adj[P.all]=out(th,P.XA);return P.score()-pen*.35*np.abs(th).sum()
    m=np.zeros(D);s=np.full(D,.08);m[I*H+H:I*H+2*H]=.1;L=40;ut=np.maximum(0,np.log(L/2+1)-np.log(np.arange(1,L+1)));ut=ut/ut.sum()-1/L;best=(0,np.zeros(D));n=0
    while n<B:
        Z=g.normal(size=(L,D));v=np.array([f(m+s*z) for z in Z]);n+=L;i=v.argmax()
        if v[i]>best[0]:best=(v[i],m+s*Z[i])
        Z=Z[np.argsort(-v)];m=m+s*(ut@Z);s=s*np.exp(.5*(3+np.log(D))/(5*np.sqrt(D))*(ut@(Z**2-1)))
    if f(m)>best[0]:best=(0,m)
    return out(best[1],np.hstack([X,OH])),best[1]
# --- NEAT: networks that grow their own wiring, with species
def neat(T,P,B,g,pen):
    I=K+6;OUT=I;inn={};
    def iv(a,b):return inn.setdefault((a,b),len(inn))
    def run(G,x):
        val={i:x[:,i] for i in range(I)};order=sorted(G['h'],key=lambda n:G['h'][n])+[OUT];inc={}
        for (a,b),(w,on) in G['c'].items():
            if on:inc.setdefault(b,[]).append((a,w))
        for n in order:
            s=np.zeros(len(x))
            for a,w in inc.get(n,[]):
                if a in val:s=s+w*val[a]
            val[n]=s if n==OUT else np.tanh(s)
        return np.clip(val[OUT],-5,5)
    def f(G):P.adj[P.all]=run(G,P.XA);return P.score()-pen*(.25*sum(abs(w) for w,on in G['c'].values() if on)+.05*sum(on for _,on in G['c'].values()))
    nh=[1000]
    def mut(G):
        G=dict(h=dict(G['h']),c=dict(G['c']))
        for k in list(G['c']):
            if g.random()<.3:w,on=G['c'][k];G['c'][k]=(w+g.normal(0,.12),on if g.random()>.04 else not on)
        if g.random()<.35:
            src=[*range(I),*G['h']];a=src[g.integers(len(src))];t=[n for n in G['h'] if a<I or G['h'][n]>G['h'][a]]+[OUT];b=t[g.integers(len(t))]
            if (a,b) not in G['c']:iv(a,b);G['c'][(a,b)]=(g.normal(0,.25),True)
        if g.random()<.12 and G['c']:
            k=list(G['c'])[g.integers(len(G['c']))];w,_=G['c'][k];d0=0 if k[0]<I else G['h'][k[0]];d1=1 if k[1]==OUT else G['h'][k[1]];n=nh[0];nh[0]+=1;G['h'][n]=(d0+d1)/2;G['c'][k]=(w,False);G['c'][(k[0],n)]=(1.,True);G['c'][(n,k[1])]=(w,True)
        return G
    def cross(a,b):return dict(h=dict(a['h']),c={k:(b['c'][k] if k in b['c'] and g.random()<.5 else v) for k,v in a['c'].items()})
    def dist(a,b):u=set(a['c'])|set(b['c']);s=set(a['c'])&set(b['c']);return (len(u)-len(s))/max(1,len(u))+.8*(np.mean([abs(a['c'][k][0]-b['c'][k][0]) for k in s]) if s else 0)
    N=80;E=dict(h={},c={});pop=[mut(mut(mut(E))) for _ in range(N-1)]+[E];F=np.array([f(G) for G in pop]);n=N;best=(F.max(),pop[int(F.argmax())]);reps=[];th=.6
    while n<B:
        sp=[[] for _ in reps]
        for i,G in enumerate(pop):
            for j,r in enumerate(reps):
                if dist(G,r)<th:sp[j].append(i);break
            else:reps.append(G);sp.append([i])
        sp=[s for s in sp if s];th*=1.05 if len(sp)>10 else .95;reps=[pop[s[g.integers(len(s))]] for s in sp]
        q=np.array([max(1e-3,(F[s]-F.min()).mean()) for s in sp]);q=np.maximum(1,(q/q.sum()*N).astype(int));new=[best[1]];nf=[best[0]]
        for s,k in zip(sp,q):
            s=sorted(s,key=lambda i:-F[i])[:max(1,len(s)//3)]
            for _ in range(k):
                a,b=s[g.integers(len(s))],s[g.integers(len(s))];a,b=(a,b) if F[a]>=F[b] else (b,a);c=mut(cross(pop[a],pop[b]) if g.random()<.6 else pop[a]);new.append(c);nf.append(f(c));n+=1
        pop=new;F=np.array(nf)
        if F.max()>best[0]:best=(F.max(),pop[int(F.argmax())])
    return run(best[1],np.hstack([X,OH])),best[1]
AL={'Genetic programming (evolved formulas)':gp,'Evolved if-then rules':lambda *a:gp(*a,rules=True),'Evolved neural network':net,'NEAT (networks that grow)':neat}
ty,inner=int(sys.argv[1]),sys.argv[2]=='1';seeds=[int(x) for x in sys.argv[3].split(',')];pens=[float(x) for x in sys.argv[4].split(',')];B=int(sys.argv[5]);out=sys.argv[6];P0=pickle.load(open(sys.argv[7],'rb')) if len(sys.argv)>7 else None
yrs=list(range(2018,ty));hold=yrs[-2:] if inner else None;yrs=yrs[:-2] if inner else yrs;res=[];H=Task(hold,12,99) if inner else None
for s in seeds:
    T=Task(yrs,5,s);P=Prob(T)
    for nm,al in AL.items():
        for pen in ([P0[(nm,ty)]] if P0 else pens):
            t=time.time();adj,gen=al(T,P,B,np.random.default_rng(s),pen);r=dict(a=nm,ty=ty,seed=s,pen=pen,adj=adj.astype(np.float32),gen=gen,train=T.gain(proj+adj))
            if inner:r['hold']=H.gain(proj+adj)
            res.append(r);pickle.dump(res,open(out,'wb'));print(ty,s,pen,'%-45s train %+.2f'%(nm,r['train']),'hold %+.2f'%r['hold'] if inner else '','%.1fs'%(time.time()-t),flush=True)
