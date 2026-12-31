import re,collections
r=collections.defaultdict(list)
for l in open('data/inner.log'):
    a=l.split();r[(a[0],a[2])].append(float(a[a.index('hold')+1]))
for k in sorted(r):print(k,r[k])
b={}
for (y,p),v in r.items():
    if len(v)>=2 and sum(v)/len(v)>b.get(y,(-9,))[0]:b[y]=(sum(v)/len(v),p)
print(b);open('data/jobs','w').write('\n'.join(f'{y} {s} {p}' for s in range(11,16) for y,(_,p) in b.items())+'\n')
