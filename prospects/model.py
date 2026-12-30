import numpy as np,pandas as pd,warnings,sys
from sklearn.linear_model import Ridge
from sklearn.preprocessing import StandardScaler
from sklearn.ensemble import ExtraTreesRegressor
from scipy.stats import spearmanr
warnings.filterwarnings('ignore')
YS=['y1','y2','y3','y4','y5']
BOARD=['l_prk','l_sk']
PROD=dict(
 QB=['l_ypa','ypa','cmp','tdr','intr','l_ptd','q_ruy','q_rtd','patt','ncol','exp','wt','ht','power'],
 RB=['wt','bmi','l_scr','b_rec','l_rec','l_td','l_sh_ruy','b_sh_ruy','b_sh_rey','ypc','brk','exp','ncol','power'],
 WR=['wt','ht','l_sh_rey','b_sh_rey','l_sh_rec','b_ypta','l_rey','l_rec','l_td','ypr','brk','exp','l_ruy','power'],
 TE=['wt','ht','l_sh_rey','b_sh_rey','l_sh_rec','b_ypta','l_rey','l_rec','l_td','ypr','brk','exp','power'])
COMB=['forty','vert','broad','cone']
TR=['g_production','g_hws','g_durability','g_character','g_trait1','g_trait2','g_trait3','g_trait4']
def load(extra=None):
    D=pd.read_pickle('D.pkl') if extra is None else extra
    D=D.copy()
    D['bmi']=D.wt/D.ht**2*703; D['l_scr']=D.l_rey+D.l_ruy
    # one board order per class: overall rank where ESPN gave one, else grade
    D['ov2']=D.ovr.where(D.ovr.notna(),900-5*D.grade.fillna(0)); 
    D['sk']=D.groupby('year').ov2.rank(method='first')
    D['prk2']=D.groupby(['year','pos']).ov2.rank(method='first')
    D['ranked']=D.prk.notna()
    D['l_sk']=np.log(D.sk+3); D['l_prk']=np.log(D.prk2+1.5)
    D['l_pick']=np.log(D.pick.fillna(300)+8); D['undr']=D.pick.isna()*1.
    return D
def target(D,Y):
    """Average PPR points over the first five NFL years already seen before the draft of class Y."""
    M=np.column_stack([np.where(D.year+k<=Y-1,D[f'y{k+1}'],np.nan) for k in range(5)])
    n=np.isfinite(M).sum(1); t=np.where(n>=3,np.nansum(M,1)/np.maximum(n,1),np.nan); return t,M
class Std:
    def fit(s,X):
        s.m=np.nanmedian(X,0);s.m=np.where(np.isfinite(s.m),s.m,0);Z=np.where(np.isfinite(X),X,s.m);s.lo,s.hi=np.percentile(Z,1,0),np.percentile(Z,99,0);Z=np.clip(Z,s.lo,s.hi);s.u=Z.mean(0);s.s=Z.std(0)+1e-6;return s
    def __call__(s,X): return (np.clip(np.where(np.isfinite(X),X,s.m),s.lo,s.hi)-s.u)/s.s
def fitpred(tr,te,t,feats,kind,a=60,board_w=4.):
    """Fit on sqrt points; board/pick columns are shrunk less than the many small college columns."""
    Xa,Xb=tr[feats].values.astype(float),te[feats].values.astype(float);S=Std().fit(Xa);A,B=S(Xa),S(Xb)
    y=np.sqrt(np.clip(t,0,None))
    out=0
    if 'r' in kind:
        w=np.array([board_w if f in('l_prk','l_sk','l_pick') else 1. for f in feats])
        out=out+Ridge(alpha=a).fit(A*w,y).predict(B*w)
    if 't' in kind:
        out=out+ExtraTreesRegressor(200,min_samples_leaf=6,max_features=.5,n_jobs=1,random_state=0).fit(A,y).predict(B)
    return np.clip(out/len(kind),0,None)
def roll(D,years,spec,uni):
    """For each class: train only on earlier classes and seasons already played, predict that class."""
    P=[]
    for Y in years:
        t,_=target(D,Y); tr0=(D.year<=Y-3)&np.isfinite(t)&uni; te0=(D.year==Y)&uni
        for pos in('QB','RB','WR','TE'):
            tr,te=D[tr0&(D.pos==pos)],D[te0&(D.pos==pos)]
            if len(te): P.append(pd.Series(fitpred(tr,te,t[tr0&(D.pos==pos)],spec['f'][pos],spec['k'],spec.get('a',60)),index=te.index))
    return pd.concat(P)
def score(D,s,years,horizon=3):
    """Rank agreement with real career points, within class and position; plus board-wide top-24 hit rate."""
    d=D.loc[s.index].assign(s=s); d=d[d.year.isin(years)]
    Ys=[f'y{k}' for k in range(1,horizon+1)]; d['t']=d[Ys].mean(axis=1); d=d[d.t.notna()]
    r={(y,p):spearmanr(g.s,g.t)[0] for (y,p),g in d.groupby(['year','pos']) if len(g)>=8 and g.t.std()>0}
    r=pd.Series(r); h=[]
    for y,g in d.groupby('year'):
        for p,k in dict(QB=3,RB=6,WR=8,TE=3).items():
            q=g[g.pos==p]; h.append((y,p,q.nlargest(k,'s').t.sum()/max(q.nlargest(k,'t').t.sum(),1),k))
    h=pd.DataFrame(h,columns=['y','p','cap','k'])
    return r,h
def pooled(d,s,years,top=None,h=5):
    """Within class+position: Spearman weighted by group size, and MAE-free 'points captured'."""
    d=d.loc[s.index].assign(s=s);d=d[d.year.isin(years)]
    if top: d=d[d.sk<=top]
    d=d.assign(t=d[[f'y{k}' for k in range(1,h+1)]].mean(axis=1));d=d[d.t.notna()]
    # percentile-free: demean ranks inside class/position, then correlate
    g=d.groupby(['year','pos']);a=g.s.rank()-g.s.rank().groupby([d.year,d.pos]).transform('mean');b=g.t.rank()-g.t.rank().groupby([d.year,d.pos]).transform('mean')
    n=g.s.transform('size');a,b=a/n,b/n
    return np.corrcoef(a,b)[0,1],len(d)
