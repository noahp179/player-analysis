"""Every optimiser takes f(theta)->fitness (maximise), dim, eval budget B, rng; returns best theta. T gives behaviour and per-season scores."""
import numpy as np
A={}
def reg(name):
    def g(fn):A[name]=fn;return fn
    return g
S0=.12;LIM=1.5
class Best:
    def __init__(s,f,B):s.f=f;s.B=B;s.n=0;s.b=-1e9;s.x=None
    def __call__(s,x):
        v=s.f(x);s.n+=1
        if v>s.b:s.b=v;s.x=x.copy()
        return v
    @property
    def go(s):return s.n<s.B
def tour(g,f,k=3):return max(g.integers(0,len(f),k),key=lambda i:f[i])
def sparse(g,n,D,q=.25):return g.normal(0,S0*2,(n,D))*(g.random((n,D))<q)
@reg('Random search (control)')
def _(f,D,B,g,T):
    b=Best(f,B);b(np.zeros(D))
    while b.go:b(g.normal(0,S0*2,D)*(g.random(D)<g.uniform(.02,.5))*g.random())
    return b.x
@reg('Hill climber (1+1 ES)')
def _(f,D,B,g,T):
    b=Best(f,B);b(np.zeros(D));s=.1
    while b.go:
        o=b.b;v=b(b.x+g.normal(0,s,D)*(g.random(D)<.08));s*=1.3 if v>o else .985;s=max(s,.01)
    return b.x
@reg('Simulated annealing')
def _(f,D,B,g,T):
    b=Best(f,B);x=np.zeros(D);v=b(x)
    while b.go:
        t=b.n/B;y=x+g.normal(0,.15*(1-.8*t),D)*(g.random(D)<.05);u=b(y)
        if u>v or g.random()<np.exp((u-v)/(.012*(1-t)+1e-4)):x,v=y,u
    return b.x
def ga(f,D,B,g,T,N=60,mem=False,inits=None):
    b=f if isinstance(f,Best) else Best(f,B);P=sparse(g,N,D) if inits is None else inits;P[0]=0;F=np.array([b(x) for x in P])
    while b.go:
        o=np.argsort(-F);P=P[o];F=F[o];Q=[];t=b.n/b.B
        for _ in range(N-6):
            a,c=P[tour(g,F)],P[tour(g,F)];m=g.random(D)<.5;y=np.where(m,a,c) if g.random()<.7 else (a+c)/2
            mu=g.random(D)<.05;y=y+mu*g.normal(0,.25*(1-.8*t),D);y[g.random(D)<.01]=0;Q.append(y)
        P=np.vstack([P[:6],Q]);F=np.concatenate([F[:6],[b(x) for x in Q]])
        if mem:
            i=int(np.argmax(F))
            for _ in range(20):
                y=P[i]+g.normal(0,.05,D)*(g.random(D)<.05);v=b(y)
                if v>F[i]:P[i]=y;F[i]=v
    return b.x
A['Genetic algorithm']=ga
A['Memetic (genetic + local search)']=lambda f,D,B,g,T:ga(f,D,B,g,T,N=40,mem=True)
@reg('Island genetic algorithm')
def _(f,D,B,g,T):
    b=Best(f,B);I=[sparse(g,20,D,q) for q in(.05,.15,.3,.6)];F=[np.array([b(x) for x in P]) for P in I];n=0
    while b.go:
        for k in range(4):
            o=np.argsort(-F[k]);P=I[k][o];v=F[k][o];Q=[]
            for _ in range(17):
                a,c=P[tour(g,v)],P[tour(g,v)];y=np.where(g.random(D)<.5,a,c)+(g.random(D)<.05)*g.normal(0,[.05,.1,.2,.3][k],D);y[g.random(D)<.01]=0;Q.append(y)
            I[k]=np.vstack([P[:3],Q]);F[k]=np.concatenate([v[:3],[b(x) for x in Q]])
        n+=1
        if n%10==0:
            best=[(I[k][F[k].argmax()].copy(),F[k].max()) for k in range(4)]
            for k in range(4):j=F[k].argmin();I[k][j],F[k][j]=best[k-1]
    return b.x
@reg('Differential evolution')
def _(f,D,B,g,T,N=60):
    b=Best(f,B);P=sparse(g,N,D);P[0]=0;F=np.array([b(x) for x in P])
    while b.go:
        for i in range(N):
            r=g.integers(0,N,2);y=P[i]+.6*(P[F.argmax()]-P[i])*g.random()+.5*(P[r[0]]-P[r[1]]);m=g.random(D)<.3;y=np.where(m,y,P[i]);v=b(y)
            if v>=F[i]:P[i]=y;F[i]=v
    return b.x
@reg('L-SHADE (adaptive differential evolution)')
def _(f,D,B,g,T):
    N0=100;b=Best(f,B);P=sparse(g,N0,D);P[0]=0;F=np.array([b(x) for x in P]);H=5;mf=np.full(H,.5);mc=np.full(H,.3);k=0;arc=[]
    while b.go:
        N=len(P);o=np.argsort(-F);sf=[];sc=[];dl=[];NP=P.copy();NF_=F.copy()
        for i in range(N):
            r=g.integers(H);cr=np.clip(g.normal(mc[r],.1),0,1);fi=np.clip(mf[r]+.1*g.standard_cauchy(),.05,1)
            p=P[o[g.integers(max(2,int(.11*N)))]];a=P[g.integers(N)];z=g.integers(N+len(arc));c=P[z] if z<N else arc[z-N]
            y=P[i]+fi*(p-P[i])+fi*(a-c);m=g.random(D)<cr;m[g.integers(D)]=1;y=np.where(m,y,P[i]);v=b(y)
            if v>F[i]:arc.append(P[i].copy());sf.append(fi);sc.append(cr);dl.append(v-F[i]);NP[i]=y;NF_[i]=v
        P,F=NP,NF_
        if dl:q=np.array(dl)/sum(dl);sf=np.array(sf);sc=np.array(sc);mf[k]=(q*sf**2).sum()/(q*sf).sum();mc[k]=(q*sc).sum();k=(k+1)%H
        n=max(6,int(N0+(6-N0)*b.n/B));o=np.argsort(-F)[:n];P=P[o];F=F[o]
        while len(arc)>2*n:arc.pop(g.integers(len(arc)))
    return b.x
@reg('CMA-ES')
def _(f,D,B,g,T):
    b=Best(f,B);b(np.zeros(D));n=D;L=4+int(3*np.log(n))+8;mu=L//2;w=np.log(mu+.5)-np.log(np.arange(1,mu+1));w/=w.sum();me=1/(w**2).sum()
    cc=(4+me/n)/(n+4+2*me/n);cs=(me+2)/(n+me+5);c1=2/((n+1.3)**2+me);cm=min(1-c1,2*(me-2+1/me)/((n+2)**2+me));da=1+cs+2*max(0,np.sqrt((me-1)/(n+1))-1);ch=np.sqrt(n)*(1-1/(4*n)+1/(21*n*n))
    m=np.zeros(n);s=.08;C=np.eye(n);pc=np.zeros(n);ps=np.zeros(n);U=np.eye(n);d=np.ones(n);k=0
    while b.go:
        if k%8==0:
            e,U=np.linalg.eigh((C+C.T)/2);d=np.sqrt(np.maximum(e,1e-12))
        Z=g.normal(size=(L,n));Yy=(Z*d)@U.T;Q=m+s*Yy;v=np.array([b(x) for x in Q]);o=np.argsort(-v)[:mu];y=w@Yy[o];m=m+s*y
        ps=(1-cs)*ps+np.sqrt(cs*(2-cs)*me)*(U@((U.T@y)/d));h=np.linalg.norm(ps)<(1.4+2/(n+1))*ch*np.sqrt(1-(1-cs)**(2*(k+1)))
        pc=(1-cc)*pc+h*np.sqrt(cc*(2-cc)*me)*y;C=(1-c1-cm)*C+c1*np.outer(pc,pc)+cm*(Yy[o].T*w)@Yy[o];s*=np.exp(cs/da*(np.linalg.norm(ps)/ch-1));k+=1
    b(m);return b.x
@reg('OpenAI-style evolution strategy')
def _(f,D,B,g,T):
    b=Best(f,B);x=np.zeros(D);b(x);m=np.zeros(D);u=np.zeros(D);k=0
    while b.go:
        k+=1;E=g.normal(size=(30,D));v=np.array([[b(x+.08*e),b(x-.08*e)] for e in E]);r=v.ravel().argsort().argsort().reshape(30,2)/59-.5;gr=((r[:,0]-r[:,1])@E)/30
        m=.9*m+.1*gr;u=.99*u+.01*gr**2;x=x+.02*(1-.8*b.n/B)*(m/(1-.9**k))/(np.sqrt(u/(1-.99**k))+1e-8)
        if k%3==0:b(x)
    b(x);return b.x
@reg('Separable natural evolution strategy')
def _(f,D,B,g,T):
    b=Best(f,B);x=np.zeros(D);b(x);s=np.full(D,.08);L=40;ut=np.maximum(0,np.log(L/2+1)-np.log(np.arange(1,L+1)));ut=ut/ut.sum()-1/L
    while b.go:
        Z=g.normal(size=(L,D));v=np.array([b(x+s*z) for z in Z]);Z=Z[np.argsort(-v)];x=x+s*(ut@Z);s=s*np.exp(.5*(3+np.log(D))/(5*np.sqrt(D))*(ut@(Z**2-1)))
    b(x);return b.x
@reg('Estimation of distribution')
def _(f,D,B,g,T):
    b=Best(f,B);m=np.zeros(D);s=np.full(D,S0*1.5);b(m)
    while b.go:
        P=m+s*g.normal(size=(100,D));v=np.array([b(x) for x in P]);e=P[np.argsort(-v)[:25]];m=.7*m+.3*e.mean(0);s=np.maximum(.7*s+.3*e.std(0),.01)
    b(m);return b.x
@reg('Particle swarm')
def _(f,D,B,g,T,N=40):
    b=Best(f,B);P=sparse(g,N,D);P[0]=0;V=g.normal(0,.03,(N,D));pb=P.copy();pf=np.array([b(x) for x in P])
    while b.go:
        for i in range(N):
            l=max((i-1,i,(i+1)%N),key=lambda j:pf[j]);V[i]=.72*V[i]+1.49*g.random(D)*(pb[i]-P[i])+1.49*g.random(D)*(pb[l]-P[i]);P[i]=P[i]+np.clip(V[i],-.3,.3);v=b(P[i])
            if v>pf[i]:pf[i]=v;pb[i]=P[i].copy()
    return b.x
@reg('Ant colony')
def _(f,D,B,g,T,N=40):
    b=Best(f,B);P=sparse(g,N,D);P[0]=0;F=np.array([b(x) for x in P]);w=np.exp(-(np.arange(N)**2)/(2*(.15*N)**2));w/=w.sum()
    while b.go:
        o=np.argsort(-F);P=P[o];F=F[o];Q=[]
        for _ in range(10):
            k=g.choice(N,D,p=w);mu=P[k,np.arange(D)];sg=.7*np.abs(P-mu).mean(0);Q.append(mu+sg*g.normal(size=D))
        v=[b(x) for x in Q];P=np.vstack([P,Q]);F=np.concatenate([F,v]);o=np.argsort(-F)[:N];P=P[o];F=F[o]
    return b.x
@reg('Artificial bee colony')
def _(f,D,B,g,T,N=40):
    b=Best(f,B);P=sparse(g,N,D);P[0]=0;F=np.array([b(x) for x in P]);tr=np.zeros(N)
    while b.go:
        r=F.argsort().argsort()+1.;r/=r.sum()
        for i in list(range(N))+list(g.choice(N,N,p=r)):
            k=g.integers(N);m=g.random(D)<.06;y=P[i]+m*g.uniform(-1,1,D)*(P[i]-P[k])+m*1.*g.uniform(0,1,D)*(b.x-P[i]);v=b(y)
            if v>F[i]:P[i]=y;F[i]=v;tr[i]=0
            else:tr[i]+=1
        i=int(tr.argmax())
        if tr[i]>150:P[i]=sparse(g,1,D)[0];F[i]=b(P[i]);tr[i]=0
    return b.x
@reg('Grey wolf')
def _(f,D,B,g,T,N=30):
    b=Best(f,B);P=sparse(g,N,D);P[0]=0;F=np.array([b(x) for x in P]);L=[(F[i],P[i].copy()) for i in np.argsort(-F)[:3]]
    while b.go:
        a=2*(1-b.n/B)
        for i in range(N):
            y=np.mean([l-(2*a*g.random(D)-a)*np.abs(2*g.random(D)*l-P[i]) for _,l in L],0);P[i]=np.clip(y,-LIM,LIM);v=b(P[i]);L=sorted(L+[(v,P[i].copy())],key=lambda z:-z[0])[:3]
    return b.x
@reg('Cuckoo search')
def _(f,D,B,g,T,N=30):
    b=Best(f,B);P=sparse(g,N,D);P[0]=0;F=np.array([b(x) for x in P])
    while b.go:
        for i in range(N):
            st=g.standard_cauchy(D).clip(-8,8)*.03*(g.random(D)<.15);y=P[i]+st;v=b(y);j=g.integers(N)
            if v>F[j]:P[j]=y;F[j]=v
        for i in np.argsort(F)[:N//4]:
            r=g.integers(0,N,2);y=P[i]+g.random()*(P[r[0]]-P[r[1]])*(g.random(D)<.5)+.5*g.random()*(b.x-P[i]);v=b(y)
            if v>F[i]:P[i]=y;F[i]=v
    return b.x
@reg('Harmony search')
def _(f,D,B,g,T,N=30):
    b=Best(f,B);P=sparse(g,N,D);P[0]=0;F=np.array([b(x) for x in P])
    while b.go:
        y=P[g.integers(0,N,D),np.arange(D)];y=np.where(g.random(D)<.4,P[F.argmax()],y);y=y+(g.random(D)<.08)*g.normal(0,.12*(1-.8*b.n/B),D);v=b(y);j=F.argmin()
        if v>F[j]:P[j]=y;F[j]=v
    return b.x
@reg('Cooperative coevolution (one species per position)')
def _(f,D,B,g,T):
    b=Best(f,B);K=D//6;ctx=np.zeros(D);b(ctx);S=[sparse(g,16,K) for _ in range(6)]
    while b.go:
        for p in range(6):
            F=[]
            for x in S[p]:y=ctx.copy();y[p*K:p*K+K]=x;F.append(b(y))
            F=np.array(F);o=np.argsort(-F)
            if F[o[0]]>=b.b:ctx=b.x.copy()
            E=S[p][o[:5]];Q=[E[0],ctx[p*K:p*K+K].copy()]
            while len(Q)<16:a,c=E[g.integers(0,5,2)];y=np.where(g.random(K)<.5,a,c)+(g.random(K)<.1)*g.normal(0,.15,K);Q.append(y)
            S[p]=np.array(Q)
    return b.x
@reg('Predator and prey (hard weeks evolve too)')
def _(f,D,B,g,T,N=40):
    import warnings;b=Best(f,B);wk=np.unique(T.t[:,0]*100+T.t[:,1],return_inverse=True)[1].ravel();W=wk.max()+1;cn=np.bincount(wk);P=sparse(g,N,D);P[0]=0;pr=g.random((20,W))<.3
    bs=np.bincount(wk,T.base)/cn
    def ev(x):v=b(x);return np.bincount(wk,T.out)/cn-bs,v
    R=[ev(x) for x in P]
    while b.go:
        M=np.array([r[0] for r in R]);pn=np.array([r[1]-r[0].mean() for r in R]);H=np.array([(M*q).sum(1)/max(1,q.sum()) for q in pr]);F=H.mean(0)+pn+np.array([r[1] for r in R])
        h=-H.max(1);o=np.argsort(-h);pr=pr[o][:10];pr=np.vstack([pr,pr[g.integers(0,10,10)]^(g.random((10,W))<.05)])
        o=np.argsort(-F)[:8];Q=[P[i] for i in o];n=[R[i] for i in o]
        while len(Q)<N:y=np.where(g.random(D)<.5,P[tour(g,F)],P[tour(g,F)])+(g.random(D)<.05)*g.normal(0,.2*(1-.8*b.n/B),D);Q.append(y);n.append(ev(y))
        P=np.array(Q);R=n
    return b.x
def nov(f,D,B,g,T,mode):
    """novelty: reward lineups that differ in kind from any seen; local: also reward beating similar ones; the last 40% of the budget breeds the best of what it found"""
    b=Best(f,B);N=40;P=sparse(g,N,D);P[0]=0;ar=[]
    def ev(x):v=b(x);return v,T.beh()
    R=[ev(x) for x in P]
    while b.n<B*.6:
        F=np.array([r[0] for r in R]);Z=np.array([r[1] for r in R]);al=np.vstack([Z]+[a[1][None] for a in ar]);af=np.concatenate([F,[a[0] for a in ar]]);dm=np.sqrt(((Z[:,None]-al[None])**2).sum(2));o=np.argsort(dm,1)[:,1:16];nv=np.take_along_axis(dm,o,1).mean(1)
        rk=lambda a:a.argsort().argsort()/len(a)
        sc=nv if mode=='pure' else rk(nv)+rk((F[:,None]>af[o]).mean(1)+1e-3*rk(F)) if mode=='local' else rk(nv)+rk(F)
        for i in np.argsort(-nv)[:2]:ar.append((F[i],Z[i],P[i].copy()))
        if len(ar)>600:ar=ar[-600:]
        o=np.argsort(-sc)[:8];Q=[P[i] for i in o];n=[R[i] for i in o]
        while len(Q)<N:y=np.where(g.random(D)<.5,P[tour(g,sc)],P[tour(g,sc)])+(g.random(D)<.06)*g.normal(0,.2,D);y=np.clip(y,-LIM,LIM);y[g.random(D)<.02]=0;Q.append(y);n.append(ev(y))
        P=np.array(Q);R=n
    al=sorted(ar+[(r[0],r[1],p) for r,p in zip(R,P)],key=lambda a:-a[0])[:39]   # breed the best of the odd ones
    return ga(b,D,B,g,T,N=40,inits=np.array([np.zeros(D)]+[a[2] for a in al]))
A['Novelty search']=lambda *a:nov(*a,'pure')
A['Novelty search with local competition']=lambda *a:nov(*a,'local')
A['Novelty and points together']=lambda *a:nov(*a,'both')
@reg('MAP-Elites')
def _(f,D,B,g,T):
    b=Best(f,B);M={};R=g.normal(size=(len(T.beh()),2));sc=None
    def add(x):
        nonlocal sc
        v=b(x);z=T.beh()@R
        if sc is None:sc=(z,.02)
        k=tuple(np.clip(((z-sc[0])/sc[1]).round(),-8,8).astype(int))
        if k not in M or v>M[k][0]:M[k]=(v,x)
    add(np.zeros(D))
    for x in sparse(g,200,D,.1):add(x)
    while b.go:
        ks=list(M);a,c=M[ks[g.integers(len(ks))]][1],M[ks[g.integers(len(ks))]][1];add(np.clip(a+.4*g.normal()*(c-a)*(g.random()<.5)+(g.random(D)<.06)*g.normal(0,.12,D),-LIM,LIM))
    return b.x
@reg('Multi-goal (NSGA-II: average, worst season, simplicity)')
def _(f,D,B,g,T,N=60):
    b=Best(f,B);P=sparse(g,N,D,.1);P[0]=0
    def ev(x):v=b(x);return (v,T.byyear().min(),-np.abs(x).sum()*.02)
    O=np.array([ev(x) for x in P])
    def rank(O):
        n=len(O);dom=((O[:,None]>=O[None]).all(2)&(O[:,None]>O[None]).any(2));cnt=dom.sum(0);r=np.zeros(n);k=0;left=np.ones(n,bool)
        while left.any():
            fr=left&(cnt==0)
            r[fr]=k;left&=~fr;cnt=cnt-dom[fr].sum(0);k+=1
        cd=np.zeros(n)
        for q in range(k):
            ix=np.where(r==q)[0]
            for m in range(O.shape[1]):o=ix[np.argsort(O[ix,m])];cd[o[[0,-1]]]=9;sp=np.ptp(O[ix,m])+1e-9;cd[o[1:-1]]+=(O[o[2:],m]-O[o[:-2],m])/sp
        return -r+np.minimum(cd,8)/10
    while b.go:
        F=rank(O);Q=[]
        for _ in range(N):y=np.where(g.random(D)<.5,P[tour(g,F,2)],P[tour(g,F,2)])+(g.random(D)<.05)*g.normal(0,.2*(1-.8*b.n/B),D);y[g.random(D)<.01]=0;Q.append(y)
        P=np.vstack([P,Q]);O=np.vstack([O,[ev(x) for x in Q]]);k=np.argsort(-rank(O))[:N];P=P[k];O=O[k]
    k=O[:,0]>=b.b*.9;P=P[k];return P[np.argmax(O[k,0]+O[k,1])]
