import sys;sys.path.insert(0,'data/v2')
from realp import *
import glob,collections,pandas as pd
TY=(2024,2025,2026);V=pickle.load(open('data/v2/PP0.pkl.v','rb'));AD=collections.defaultdict(list)
for f in glob.glob('data/v2/pfin_*.pkl'):
    for r in pickle.load(open(f,'rb')):AD[(r['a'],r['ty'])].append(r['x'])
names=sorted({a for a,_ in AD});w={a:{y:B2+np.mean(AD[(a,y)],0)*SC2 for y in TY} for a in names};ev=[a for a in names if 'control' not in a]
top={y:sorted(ev,key=lambda a:-V[a].get(y,-9)) for y in TY};print({y:top[y][:3] for y in TY})
w['>> Winner on earlier seasons']={y:w[top[y][0]][y] for y in TY};w['>> Best five blended']={y:np.mean([w[a][y] for a in top[y][:5]],0) for y in TY};w['>> All algorithms, blended']={y:np.mean([w[a][y] for a in ev],0) for y in TY}
NV=B2.copy();NV[-1]=1e6;w['Never pick anyone up']={y:NV for y in TY}
SA=B2.copy();SA[1]=1;w['Season average']={y:SA for y in TY}
N=int(sys.argv[1]) if len(sys.argv)>1 else 100
T={y:PF([y],N,5) for y in TY};R=[]
for a in w:
    g=[T[y].run(w[a][y])-T[y].base for y in TY];m=[x.mean() for x in g];se=(sum((x.std()**2/len(x)) for x in g))**.5/3
    q=[play(t,w[a][t['y']]) for t in TE];b=[play(t,B2)[0].mean() for t in TE];e=np.array([x[0].mean() for x in q]);me=np.array([t['me'] for t in TE]);ro=np.array([t['roster'].mean() for t in TE]);ac=np.array([t['act'].mean() for t in TE])
    R.append((a,*m,np.mean(m),se,(e-b).mean(),(e-ro).mean(),(e-ac).mean(),(e-b)[me].mean(),(e-ac)[me].mean(),sum((x[0]-t['act']).sum() for x,t in zip(q,TE) if t['me'])))
pd.set_option('display.width',220);print(pd.DataFrame(R,columns='a 2024 2025 2026 all se real_vs_projpick real_vs_realroster real_vs_actual N_vs_projpick N_vs_actual N_total'.split()).sort_values('all',ascending=False).round(2).to_string(index=False))
print('base',{y:round(T[y].base.mean(),1) for y in TY},len(TE))
for nm in('>> Winner on earlier seasons','>> All algorithms, blended'):
    for y in TY:print(nm,y,{FN2[i] if i<K2 else 'threshold':round(float(v),2) for i,v in enumerate(w[nm][y]) if abs(v)>.04})
pickle.dump((w,top),open('data/v2/pw.pkl','wb'))
# harder check: decide pickups early in the week, knowing only last week's projections and injuries
import copy
keep={y:O[y]['F2'] for y in O}
late=[FN2.index(k) for k in('lp','expert','out1','outk','td','starterout','lpKD')]
for y in O:
    f=keep[y].copy();f[1:,:,late]=keep[y][:-1][:,:,late]
    d_=keep[y][1:,:,0]-keep[y][:-1,:,0];q=np.arange(1,len(f))[:,None]
    for k,h in(('avg',q/(q+2)),('form',q/(q+2)),('old',1.),('late',q/16*q/(q+2))):f[1:,:,FN2.index(k)]+=d_*h   # these are stored relative to the projection
    f[1:,:,FN2.index('avgKD')]=f[1:,:,1]*(f[1:,:,FN2.index('K')]+f[1:,:,FN2.index('DEF')])
    O[y]['F2']=f
for a in('Never pick anyone up','Season average','>> Winner on earlier seasons','>> Best five blended','>> All algorithms, blended'):
    g=[];
    for y in TY:b=T[y].run(B2).copy();g.append((T[y].run(w[a][y])-b).mean())
    b=np.array([play(t,B2)[0].mean() for t in TE]);e=np.array([play(t,w[a][t['y']])[0].mean() for t in TE]);print('early-week info',a,np.round(g,2),'mean %.2f'%np.mean(g),'real leagues vs same info %.2f'%(e-b).mean(),'vs real rosters %.2f'%(e-ro).mean(),'N vs actual %.2f'%(e-ac)[me].mean())
for y in O:O[y]['F2']=keep[y]
rg=np.random.default_rng(0);ci=lambda x:'%+.2f (%+.2f to %+.2f)'%(x.mean(),*np.percentile(x[rg.integers(0,len(x),(5000,len(x)))].mean(1),[5,95]))
print('REAL LEAGUES, season average a week')
for mx in(1,2):
    b=np.array([play(t,B2,mx)[0].mean() for t in TE])
    for a in('Never pick anyone up','>> Winner on earlier seasons','>> Best five blended','>> All algorithms, blended'):
        q=[play(t,w[a][t['y']],mx) for t in TE];e=np.array([x[0].mean() for x in q]);print('moves/wk',mx,'%-30s'%a,'avg %.1f'%e.mean(),'vs proj pickups',ci(e-b),'vs real rosters, proj lineups',ci(e-ro),'better for %.0f%% of teams'%(100*(e>ro).mean()),'vs actual',ci(e-ac),'moves %.0f'%np.mean([len(x[1]) for x in q]))
        for t,x in zip(TE,q):
            if t['me']:print('    N',t['L'],t['y'],'points',round(x[0].sum(),1),'proj pickups',round(play(t,B2,mx)[0].sum(),1),'N rosters+proj lineups',round(t['roster'].sum(),1),'N actual',round(t['act'].sum(),1),'moves',len(x[1]),'N adds',t['adds'],'weeks',len(t['act']))
    print('  proj pickups avg %.1f'%b.mean(),'vs real rosters',ci(b-ro),'actual avg %.1f'%ac.mean(),'real rosters %.1f'%ro.mean())
