from final import *
import final,json
D=load();P=pd.read_pickle('test_pred.pkl');Y=range(2017,2025)
M=D[YS].values;n=np.isfinite(M).sum(1);rp=D.pos.map(REPL).values[:,None];D['real']=np.where(n>=3,np.nansum(np.clip(M-rp,0,None),1),np.nan)
rng=np.random.default_rng(0)
raw=dict(espn=-D[D.ranked].sk,pick=-D[D.pick.notna()].pick,pre=P['pre'].val,post=P['post'].val,pickonly=P['pickonly'].val,stats=P['stats'].val)
def cap(s,y,N):
    d=D[D.year==y];x=s.reindex(d.index).dropna();return d.loc[x.nlargest(N).index].real.sum(),d.real.nlargest(N).sum()
T={k:np.array([[cap(s,y,N) for N in(12,24)] for y in Y]) for k,s in raw.items()}
for k,v in T.items(): print(k,(v[:,:,0].sum(0)/v[:,:,1].sum(0)).round(3))
ix=rng.integers(0,8,(4000,8))
for a,b in(('pre','espn'),('pre','pick'),('post','pick')):
    for j,N in enumerate((12,24)):
        f=lambda k:T[k][ix,j,0].sum(1)/T[k][ix,j,1].sum(1);print(a,'-',b,N,np.percentile(f(a)-f(b),[5,50,95]).round(3),'wins',(T[a][:,j,0]>T[b][:,j,0]).sum())
q=P['pre'].join(D[['name','pos','ovr','real']+YS])
for y in Y:
    for _,r in q[q.year==y].nlargest(3,'val').iterrows(): print(y,r['name'],r.pos,r.ovr,'said',[round(r[f'm{k}']) for k in range(1,6)],'got',[round(r[k]) if r[k]==r[k] else None for k in YS],round(r.ever,2))
# chance of ever being a starter, classes with five full years
z=q[q.year<=2022].copy();z['hit']=np.nan
z['hit']=[(r[YS].astype(float)>=LINE[r.pos]).any() for _,r in z.iterrows()];z['b']=pd.cut(z.ever,[-1,.1,.25,.45,.65,1]);print(z.groupby('b').agg(n=('hit','size'),said=('ever','mean'),hap=('hit','mean')).round(2))
s=[]
SL={}
for y in range(2015,2027):
    v=sorted([x['stats']['pts_ppr']*17/(15 if y==2026 else 17 if y>=2021 else 16) for x in json.load(open(f'sl{y}.json')) if x['stats'].get('pts_ppr') and x['player']['position']=='QB'],reverse=True);s.append(v[23])
print('QB24',np.mean(s),(P['pre'].shape,P['post'].shape),sum((D.year<=2024)&D.ranked))
