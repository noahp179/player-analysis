from lib import *
from sklearn.ensemble import HistGradientBoostingRegressor as H
from sklearn.linear_model import Ridge
Z=np.column_stack([X,pos,proj])
for y in(2024,2025,2026):
    R,t=rosters([y],40,5);b=lineup(proj,R).mean();tr=Y<y;te=Y==y;s1=proj.copy();s2=proj.copy()
    s1[te]+=np.mean([H(max_iter=120,learning_rate=.04,max_leaf_nodes=8,min_samples_leaf=150,l2_regularization=20,categorical_features=[Z.shape[1]-2],random_state=k,early_stopping=False,max_features=.5).fit(Z[tr],(act-proj)[tr]).predict(Z[te]) for k in range(3)],0)
    for p in range(6):s2[te&(pos==p)]+=Ridge(300).fit(X[tr&(pos==p)],(act-proj)[tr&(pos==p)]).predict(X[te&(pos==p)])
    print(y,'boosted trees %+.2f ridge %+.2f'%(lineup(s1,R).mean()-b,lineup(s2,R).mean()-b))
