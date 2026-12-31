import sys;sys.path.insert(0,'data/v2')
from fast import *
from algos import A
import time,pickle
# args: test-year inner(0/1) seeds pens budget outfile [names]
ty,inner=int(sys.argv[1]),sys.argv[2]=='1';seeds=[int(x) for x in sys.argv[3].split(',')];pens=[float(x) for x in sys.argv[4].split(',')];B=int(sys.argv[5]);out=sys.argv[6];names=[list(A)[int(i)] for i in sys.argv[7].split(',')] if len(sys.argv)>7 else list(A)
P0=pickle.load(open(sys.argv[8],'rb')) if len(sys.argv)>8 else None
yrs=list(range(2018,ty));hold=yrs[-2:] if inner else None;yrs=yrs[:-2] if inner else yrs;res=[]
H=Task(hold,12,99) if inner else None
for s in seeds:
    T=Task(yrs,5,s)
    for nm in names:
        for pen in ([P0[(nm,ty)]] if P0 else pens):
            T.pen=pen;t=time.time();x=A[nm](T.f,6*X.shape[1],B,np.random.default_rng(s),T);T.pen=0;tr=T.f(x)
            r=dict(a=nm,ty=ty,seed=s,pen=pen,x=x,train=tr);
            if inner:H.pen=0;r['hold']=H.f(x)
            res.append(r);pickle.dump(res,open(out,'wb'));print(ty,s,pen,'%-52s train %+.2f'%(nm,tr),'hold %+.2f'%r['hold'] if inner else '','%.1fs'%(time.time()-t),flush=True)
