import sys;sys.path.insert(0,'data/v2')
from pick import *
import json
REAL=json.load(open('data/real.json'));PP='QB RB WR TE K DEF'.split()
def teams():
    for L in REAL:
        o=O[L['y']];ix={i:k for k,i in enumerate(o['ids'])};ns=np.array([L['slots'].count(p) for p in PP]);nf=L['slots'].count('FLEX');W=[w for w in o['weeks'] if w<=len(L['weeks'])]
        for me in sorted({m['roster_id'] for m in L['weeks'][0]}):
            tk=np.zeros((len(W),len(ix)),bool);act=[];rl=[];own=[];ok=True;ad=0;last=None
            for a,w in enumerate(W):
                x={m['roster_id']:m for m in L['weeks'][w-1]}
                for r,m in x.items():
                    if r!=me:
                        for p in m.get('players') or []:
                            if p in ix:tk[a,ix[p]]=1
                m=x.get(me)
                if not m or not m.get('players') or not m['points']:ok=False;break
                pl=[ix[p] for p in m['players'] if p in ix];act.append(sum(o['act'][a,ix[p]] for p in m['starters'] if p in ix));rl.append(lineup(np.array(pl),o['proj'][a],o['act'][a],o['pos'],ns,nf));s=set(m['players']);ad+=len(s-last) if last else 0;last=s
                if a==0:ro=np.array(pl+[-1]*(len(m['players'])-len(pl)))
            if not ok:W2=len(act)
            else:W2=len(W)
            if W2<10:continue
            yield dict(L=L['id'][-4:],y=L['y'],me=me in L['me'],rid=me,ro=ro,tk=tk[:W2],ns=ns,nf=nf,act=np.array(act[:W2]),roster=np.array(rl[:W2]),adds=ad,weeks=W[:W2])
TE=list(teams())
def play(t,w,mx=1):
    o=O[t['y']];W=len(t['weeks']);b=np.empty(W);c=np.zeros(6);rec=np.zeros((90,3),np.int64)
    m=solo(o['F2'][:W]@w[:-1],w[-1],o['proj'],o['act'],o['pos'],t['ro'],t['tk'],mx,t['ns']+np.array([0,1,1,0,0,0]),t['ns'],t['nf'],b,c,rec);return b,rec[:m]
if __name__=='__main__':
    NV=B2.copy();NV[-1]=1e6;R=[]
    for t in TE:
        g=[play(t,w,mx)[0].mean() for w,mx in((NV,1),(B2,1),(B2,2))];m=len(play(t,B2)[1]);R.append((t['L'],t['me'],len(t['weeks']),t['adds'],m,t['act'].mean(),t['roster'].mean(),*g))
    import pandas as pd;r=pd.DataFrame(R,columns='lg me wks real_adds sim_adds real_lineup real_roster_proj never proj1 proj2'.split()).round(1);print(r[r.me]);print(r.groupby('lg').mean(numeric_only=True).round(1))
