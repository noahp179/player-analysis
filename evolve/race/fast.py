import numpy as np,pandas as pd,numba as nb,os,re
src=open('lib.py').read().replace('d.y>=2019','d.y>=2018')
exec(src)
OFF=np.array([0,2,7,13,15,18,22]);ND=np.array(NEED)
def pack(R):return np.hstack(R).astype(np.int32)
@nb.njit(fastmath=False,cache=True)
def kern(score,C,act,OFF,ND,out,st):
    """points of the lineup each row of candidates produces under score; st gets the ten starters"""
    for i in range(C.shape[0]):
        t=0.0;m=0;f1=-1e9;f2=-1e9;a1=-1;a2=-1
        for p in range(6):
            lo=OFF[p];hi=OFF[p+1];used=0
            for k in range(ND[p]):
                b=-1e9;bj=-1
                for j in range(lo,hi):
                    if not (used>>(j-lo))&1:
                        s=score[C[i,j]]
                        if s>b:b=s;bj=j
                used|=1<<(bj-lo);t+=act[C[i,bj]];st[i,m]=C[i,bj];m+=1
            if 1<=p<=3:
                for j in range(lo,hi):
                    if not (used>>(j-lo))&1:
                        s=score[C[i,j]]
                        if s>f1:f2=f1;a2=a1;f1=s;a1=C[i,j]
                        elif s>f2:f2=s;a2=C[i,j]
        out[i]=t+act[a1]+act[a2];st[i,m]=a1;st[i,m+1]=a2
@nb.njit(cache=True)
def lin(proj,X,pos,w,rows,score):
    for q in range(rows.shape[0]):
        i=rows[q];s=proj[i];p=pos[i]
        for k in range(X.shape[1]):s+=X[i,k]*w[p,k]
        score[i]=s
class Task:
    def __init__(s,years,per,seed,pen=0.):
        R,t=rosters(years,per,seed);s.C=pack(R);s.t=t;s.rows=np.unique(s.C);s.pen=pen;s.sc=proj.copy();s.out=np.empty(len(s.C));s.st=np.empty((len(s.C),11),np.int32);s.n=0
        kern(proj,s.C,act,OFF,ND,s.out,s.st);s.base=s.out.copy();s.years=years;s.ym=[t[:,0]==y for y in years]
        s.sub=np.random.default_rng(1).choice(len(s.C),min(800,len(s.C)),False)
    def pts(s,score):kern(score,s.C,act,OFF,ND,s.out,s.st);s.n+=1;return s.out
    def gain(s,score):return s.pts(score).mean()-s.base.mean()
    def f(s,th):
        w=th.reshape(6,-1);lin(proj,X,pos,w,s.rows,s.sc);return s.gain(s.sc)-s.pen*np.abs(w).sum()
    def byyear(s):return np.array([(s.out[m]-s.base[m]).mean() for m in s.ym])
    def beh(s):return X[s.st[s.sub]].mean((0,1))   # what kind of player it likes to start
