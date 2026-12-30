from final import *
import final,json,project,feat
q=pd.read_pickle('proj.pkl')
# superflex value: QBs measured against about QB24 instead of QB12
P=json.load(open('P2.json'));E=json.load(open('extra.json'))
for p in P:
    if p['year']==2027 and p['name']=='Ryan Wingo': p['col']=json.load(open('wingo.json'));p['aid']='5218633'
P=[p for p in P if not(p['year']==2027 and p['name'] in project.OUT)]+[e for e in E if e['name'] not in project.OUT]
D=pd.DataFrame([feat.row(p) for p in P]);i=(D.year==2027)&D.ovr.isna();D.loc[i,'ovr']=100+np.arange(1,i.sum()+1);D.loc[i,'prk']=99;D=load(D)
assert np.allclose(predict(D,2027,'pre',D.ranked).val.reindex(q.index),q.val)
final.REPL=dict(REPL,QB=193);q['valsf']=predict(D,2027,'pre',D.ranked).val
DECL={'Jackson Harris','DeSean Bishop','Wayshawn Parker','Nick Marsh','Charlie Becker','Drew Mestemaker',"Trey'Dez Green",'Austin Simmons','Collin Dixon','Junior Sherrill','Reed Harris','Ryan Coleman-Williams'}
NOTE={'Brendan Sorsby':'Did not play in 2026 after an NCAA gambling case, so this uses his 2025 season. The NFL held no 2026 supplemental draft.','Kewan Lacy':'Shoulder injuries cut his 2026 season short, which drags his production score down.','Arch Manning':'Has not said whether he will enter or stay at Texas.'}
o=[]
for _,r in q.iterrows():
    f=lambda k:[int(round(r[f'{k}{j}'])) for j in range(1,6)]
    o.append(dict(n=r['name'],p=r.pos,s='Texas Tech Red Raiders' if r['name']=='Brendan Sorsby' else r.school,rk=None if r.est else int(r.ovr),d=r['name'] in DECL,v=int(round(r.val)),sf=int(round(r.valsf)),g=int(round(r.grade)),m=f('m'),lo=f('q20_'),hi=f('q80_'),pr=[int(round(100*r[f'p{j}'])) for j in range(1,6)],ev=int(round(100*r.ever)),two=int(round(100*r.two)),bu=int(round(100*r.bust)),c=[list(c) for c in r.comps],t=NOTE.get(r['name'])))
json.dump(o,open('out.json','w'),separators=(',',':'),ensure_ascii=False);print(len(o),len(json.dumps(o)));
for x in sorted(o,key=lambda x:-x['sf'])[:14]: print(x['n'],x['v'],x['sf'],x['s'])
print([x for x in o if not x['s']])
