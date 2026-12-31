"""Season panels: everything known about each player before each week, for pickup decisions."""
import json,os,re,collections,pickle,numpy as np,pandas as pd
D='data/';PO=['QB','RB','WR','TE','K','DEF'];pp=lambda r:(r['s'].get('pts_ppr',r['s'].get('pts_std',0)) or 0)
d=pd.read_pickle(D+'d.pkl');ec={}
for (y,w,p),x in d.groupby(['y','w','pos']):
    s=np.sort(x.proj.values)[::-1]
    for i,r,q in zip(x.id,x.ecr.rank().values,x.proj.values):
        if r==r:ec[(y,w,i)]=s[min(int(r)-1,len(s)-1)]-q
FN='lp avg form old res usetr use expert out1 outk bye n td QB RB WR TE K DEF late starterout'.split()
O={};prev={}
for y in range(2018,2027):
    WK=[w for w in range(1,18 if y>=2021 else 17) if os.path.exists(D+f'stats_{y}_{w}.json')];P={};S={}
    for w in WK:
        P[w]={r['id']:r for r in json.load(open(D+f'projections_{y}_{w}.json'))};S[w]={r['id']:r for r in json.load(open(D+f'stats_{y}_{w}.json'))}
    WK=[w for w in WK if any(r['s'].get('gp') for r in S[w].values())]
    ids={i:r for w in WK for i,r in P[w].items() if r['pos'] in PO and pp(r)>=2};L=sorted(ids);ix={i:k for k,i in enumerate(L)};n=len(L);W=len(WK)
    pj=np.zeros((W,n));ac=np.zeros((W,n));pl=np.zeros((W,n),bool);us=np.zeros((W,n));team=np.empty((W,n),object);td=np.zeros((W,n));opp=np.zeros((W,n),bool)
    for a,w in enumerate(WK):
        tm={r['team'] for r in P[w].values() if r.get('opp')}
        for i,k in ix.items():
            r=P[w].get(i);team[a,k]=r['team'] if r else (team[a-1,k] if a else ids[i]['team'])
            if r:pj[a,k]=pp(r);td[a,k]=((r['s'].get('rush_td',0) or 0)+(r['s'].get('rec_td',0) or 0))*6
            opp[a,k]=team[a,k] in tm;q=S[w].get(i)
            if q and q['s'].get('gp'):s=q['s'];ac[a,k]=pp(q);pl[a,k]=1;us[a,k]=(s.get('rec_tgt',0) or 0)*1.5+(s.get('rush_att',0) or 0)*.6+(s.get('pass_att',0) or 0)*.4
    pos=np.array([PO.index(ids[i]['pos']) for i in L]);F=np.zeros((W,n,len(FN)));old=np.array([prev.get(i,np.nan) for i in L])
    for a,w in enumerate(WK):
        for k in range(n):
            nz=np.where(pj[:a+1,k]>0)[0];lp=pj[nz[-1],k] if len(nz) else 0;g=np.where(pl[:a,k])[0];A=ac[g,k];U=us[g,k];o=old[k] if old[k]==old[k] else lp
            out=0
            if pj[a,k]==0 and opp[a,k]:
                out=1;b=a-1
                while b>=0 and pj[b,k]==0:out+=opp[b,k];b-=1
            h=lambda v,c:v*len(g)/(len(g)+c)
            e=.5**(np.arange(len(A))[::-1]/2)
            # a player ahead at the same team and position who has just dropped out
            f=dict(lp=lp,avg=h(A.mean()-lp,2) if len(A) else 0,form=h((e*A).sum()/e.sum()-lp,2) if len(A) else 0,old=o-lp,res=h(np.mean(A-pj[g,k]),4) if len(A) else 0,usetr=h(U[-2:].mean()-U.mean(),2) if len(U) else 0,use=U[-3:].mean() if len(U) else 0,
              expert=ec.get((y,w,L[k]),0),out1=min(out,1),outk=min(max(out-1,0),4),bye=float(not opp[a,k]),n=(a-len(g))/4,td=td[a,k],late=(a/16)*(h(A.mean()-lp,2) if len(A) else 0))
            f[PO[pos[k]]]=1.
            for j,nm in enumerate(FN):F[a,k,j]=f.get(nm,0)
        for k in np.where((pos==1)|(pos==2)|(pos==3))[0]:
            m=(team[a]==team[a,k])&(pos==pos[k])&(F[a,:,0]>F[a,k,0]+3)&(F[a,:,8]>0);F[a,k,20]=float(m.any() and F[a,k,8]==0)
    O[y]=dict(ids=L,name=[ids[i]['n'] for i in L],pos=pos,proj=pj,act=ac,F=F,weeks=WK);prev={i:ac[pl[:,k],k].mean() for i,k in ix.items() if pl[:,k].sum()>3};print(y,n,W,flush=True)
pickle.dump((FN,O),open(D+'v2/panel.pkl','wb'))
