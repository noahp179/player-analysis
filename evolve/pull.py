import json,urllib.request as u,os,time
from concurrent.futures import ThreadPoolExecutor
P='&'.join('position[]='+p for p in('QB','RB','WR','TE','K','DEF'))
def one(a):
    k,y,w=a;f=f'data/{k}_{y}_{w}.json'
    if os.path.exists(f):return
    for t in range(4):
        try:
            d=json.load(u.urlopen(u.Request(f'https://api.sleeper.com/{k}/nfl/{y}/{w}?season_type=regular&{P}',headers={'User-Agent':'Mozilla/5.0'}),timeout=40))
            out=[dict(id=r['player_id'],n=r['player']['first_name']+' '+r['player']['last_name'],pos=(r['player'].get('fantasy_positions') or [r['player']['position']])[0],team=r['team'],opp=r['opponent'],date=r['date'],mod=r.get('last_modified'),s=r['stats']) for r in d if r['stats']]
            json.dump(out,open(f,'w'));return
        except Exception as e: time.sleep(2);err=e
    print(a,err)
with ThreadPoolExecutor(8) as p:list(p.map(one,[(k,y,w) for y in range(2018,2027) for w in range(1,19) for k in('projections','stats')]))
