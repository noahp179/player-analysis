import pickle,glob,collections,numpy as np,sys
pre=sys.argv[1];out=sys.argv[2];R=[r for f in glob.glob(f'data/v2/{pre}_*.pkl') for r in pickle.load(open(f,'rb'))]
D=collections.defaultdict(list)
for r in R:D[(r['a'],r['ty'],r['pen'])].append(r['hold'])
P={};V=collections.defaultdict(dict)
for a in {r['a'] for r in R}:
    for y in(2024,2025,2026):
        c={p:np.mean(v) for (n,t,p),v in D.items() if n==a and t==y}
        if c:P[(a,y)]=max(c,key=c.get);V[a][y]=max(c.values())
pickle.dump((P),open(out,'wb'));pickle.dump(dict(V),open(out+'.v','wb'))
for a in sorted(V,key=lambda a:-np.mean(list(V[a].values()))):print('%-55s'%a,{y:(P[(a,y)],round(float(v),2)) for y,v in sorted(V[a].items())})
