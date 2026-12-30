import json,os
import numpy as np,pandas as pd
from model import load,YS
D=load();q=pd.read_pickle('test_pred.pkl')['pre'].join(D[['name','pos']+YS]);o=[]
for y in range(2017,2025):
    r=q[q.year==y].nlargest(1,'val').iloc[0];k=[j for j in range(1,6) if np.isfinite(r[f'y{j}'])]
    o.append(dict(n=r['name'],p=r.pos,y=y,a=round(np.mean([r[f'm{j}'] for j in k])),b=round(np.mean([r[f'y{j}'] for j in k]))))

miss=[]
for y in range(2017,2025):
    for _,r in q[q.year==y].nlargest(3,'val').iterrows():
        k=[j for j in range(1,6) if np.isfinite(r[f'y{j}'])];miss.append(dict(n=r['name'],p=r.pos,y=y,a=round(np.mean([r[f'm{j}'] for j in k])),b=round(np.mean([r[f'y{j}'] for j in k]))))
miss=sorted(miss,key=lambda x:x['b']/x['a']);print(miss[:6],len(miss),sum(m['b']<m['a']*.75 for m in miss));o+=miss[:3]
print(o)
s=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'page.html')).read().replace('/*DATA*/',open('out.json').read().replace('<','\\u003c')).replace('/*PAST*/',json.dumps(o))
open('index.html','w').write(s)
