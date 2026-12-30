from final import *
D=load();rng=np.random.default_rng(1)
def run(years,label):
    P=allpred(years,list(SPEC));print('=====',label)
    M=D[YS].values;n=np.isfinite(M).sum(1);D['t']=np.where(n>=3,np.nanmean(M,1),np.nan)
    rp=D.pos.map(REPL).values[:,None];D['real']=np.where(n>=3,np.nansum(np.clip(M-rp,0,None),1)*5/np.maximum(n,1),np.nan)
    ok=D.t.notna()&D.year.isin(years)
    raw={'ESPN rank':-D[D.ranked&ok].sk,'NFL pick':-D[D.pick.notna()&ok].pick}
    S={**{k:v.s for k,v in P.items()},**raw}
    print('within-position rank correlation');rows=[]
    def rho(s,ys,top=None): 
        return pooled(D[ok],s[s.index.isin(D.index[ok&D.year.isin(ys)])],ys,top)[0]
    for k,s in S.items(): print(f'  {k:10s} all {rho(s,years):.3f} top40 {rho(s,years,40):.3f}')
    def boot(a,b,top=None):
        g={y:None for y in years};v=[]
        X=[];
        for y in years:pass
        for _ in range(300):
            ys=rng.choice(list(years),len(years))
            def f(s):
                d=pd.concat([D.loc[s.index.intersection(D.index[ok&(D.year==y)])].assign(s=s,year=i) for i,y in enumerate(ys)])
                if top: d=d[d.sk<=top]
                g=d.groupby(['year','pos']);n=g.s.transform('size');A=(g.s.rank()-(n+1)/2)/n;B=(g.t.rank()-(n+1)/2)/n;return np.corrcoef(A,B)[0,1]
            v.append(f(S[a])-f(S[b]))
        return np.percentile(v,[5,50,95]).round(3)
    for a,b in(('pre','ESPN rank'),('post','NFL pick')):
        for top in(None,40): print('  ',a,'minus',b,'top',top,boot(a,b,top))
    # class-wide draft: take the best 12 / 24 names by each method and count value above a replacement starter
    print('class-wide: value above replacement of the first 12 / 24 taken, share of the perfect draft')
    V={k:v.val for k,v in P.items()};V.update(raw)
    for k,s in V.items():
        r=[]
        for y in years:
            d=D[ok&(D.year==y)];b=d[d.pick.notna()|d.ranked]
            x=s.reindex(d.index).dropna();o=[]
            for N in(12,24): o.append((d.loc[x.nlargest(N).index].real.sum(),b.real.nlargest(N).sum()))
            r.append(o)
        r=np.array(r);print(f'  {k:10s}',(r[:,:,0].sum(0)/r[:,:,1].sum(0)).round(3),'by class top12',(r[:,0,0]/r[:,0,1]).round(2))
    for k in('pre','post'):
        q=P[k].join(D[YS+['pos','sk']]);print(k,'calibration');E=[]
        for j in range(1,6):
            z=q[q[f'y{j}'].notna()];y=z[f'y{j}'];tp=z[z.sk<=40];yt=tp[f'y{j}']
            print(f'   year {j}: mean pred {z[f"m{j}"].mean():.0f} real {y.mean():.0f} | top40 pred {tp[f"m{j}"].mean():.0f} real {yt.mean():.0f}, in 20-80 range {((yt>=tp[f"q20_{j}"]-1e-9)&(yt<=tp[f"q80_{j}"]+1e-9)).mean():.2f} below {(yt<tp[f"q20_{j}"]-1e-9).mean():.2f} above {(yt>tp[f"q80_{j}"]+1e-9).mean():.2f}, MAE {abs(yt-tp[f"m{j}"]).mean():.0f}')
            E.append(pd.DataFrame(dict(p=z[f'p{j}'],o=(y>=z.pos.map(LINE))*1.)))
        E=pd.concat(E);E['b']=pd.cut(E.p,[-1,.05,.15,.3,.45,.6,1]);print(E.groupby('b').agg(n=('o','size'),said=('p','mean'),hap=('o','mean')).round(2).T.to_string())
    return P
import sys
if sys.argv[1]=='dev': run(range(2011,2017),'DEV')
else:
    P=run(range(2017,2025),'TEST (never used while building)');pd.to_pickle(P,'test_pred.pkl')
