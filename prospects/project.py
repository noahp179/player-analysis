import json,sys,subprocess
from final import *
import feat
OUT={'DJ Vonnahme','Mario Craver'}   # announced they are staying in school (checked 2026-12-30)
if __name__=='__main__':
    P=json.load(open('P2.json'));E=json.load(open('extra.json'))
    w=slim=None
    for p in P:
        if p['year']==2027 and p['name']=='Ryan Wingo': p['col']=json.load(open('wingo.json'));p['aid']='5218633'
    P=[p for p in P if not(p['year']==2027 and p['name'] in OUT)]+[e for e in E if e['name'] not in OUT]
    D=pd.DataFrame([feat.row(p) for p in P])
    # players below ESPN's top 100 follow it, in Draft Sharks' order
    i=(D.year==2027)&D.ovr.isna();D.loc[i,'ovr']=100+np.arange(1,i.sum()+1);D.loc[i,'prk']=99;D['est']=i
    D=load(D);R=predict(D,2027,'pre',D.ranked);D=D.reset_index(drop=True)
    B=predict(D,2027,'board',D.ranked)
    q=R.join(D[['name','pos','school','ovr','prk2','sk','est','ht','wt','l_rey','l_ruy','l_py','last_y','aid']]);q['s_board']=B.s;q['g_board']=B.grade
    # closest past prospects: same position, similar board spot, size and college line
    t,M=target(D,2027);C={}
    for ix,r in q.iterrows():
        f=BOARD*3+SMALL[r.pos];pool=D[(D.year<=2022)&(D.year>=2009)&(D.pos==r.pos)&D.ranked&D.y1.notna()];S=Std().fit(pool[f].values.astype(float))
        d=np.sqrt(((S(pool[f].values.astype(float))-S(D.loc[[ix],f].values.astype(float)))**2).sum(1));C[ix]=[(pool.iloc[j]['name'],int(pool.iloc[j].year),[int(round(pool.iloc[j][f'y{k}'])) if np.isfinite(pool.iloc[j][f'y{k}']) else None for k in range(1,6)]) for j in np.argsort(d)[:3]]
    q['comps']=pd.Series(C);q=q.sort_values('val',ascending=False);q.to_pickle('proj.pkl')
    pd.set_option('display.width',250)
    print(q[['name','pos','ovr','est','grade','g_board','m1','m2','m3','m4','m5','q20_2','q80_2','p1','p2','p3','ever','two','bust','val']].round(2).to_string())
    for _,r in q.head(12).iterrows(): print(r['name'],r.comps)
