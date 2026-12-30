import asyncio,aiohttp,json,re
from pull2 import get,slim,C,W,lid
X="""DeSean Bishop|RB|Tennessee Volunteers
LJ Martin|RB|BYU Cougars
Isaac Brown|RB|Louisville Cardinals
Jamal Roberts|RB|Missouri Tigers
Duce Robinson|WR|Florida State Seminoles
Eli Gillman|RB|Montana Grizzlies
Carlos Hernandez|WR|Wake Forest Demon Deacons
Mark Fletcher|RB|Miami Hurricanes
Antwan Raymond|RB|Rutgers Scarlet Knights
Wayne Knight|RB|UCLA Bruins
Waymond Jordan|RB|USC Trojans
Gio Lopez|QB|Wake Forest Demon Deacons
Lee Beebe|RB|Indiana Hoosiers
Nate Frazier|RB|Georgia Bulldogs
Keyjuan Brown|RB|Louisville Cardinals
Easton Messer|WR|Florida Atlantic Owls
Mario Craver|WR|Texas A&M Aggies
Ryan Wingo|WR|Texas Longhorns"""
nm=lambda s:re.sub(r'(jr|sr|iii|ii|iv)$','',re.sub('[^a-z]','',s.lower()))
async def main():
    async with aiohttp.ClientSession(trust_env=True) as s:
        t=await get(s,'https://site.api.espn.com/apis/site/v2/sports/football/college-football/teams?limit=1000&groups=80'); t2=await get(s,'https://site.api.espn.com/apis/site/v2/sports/football/college-football/teams?limit=1000')
        ids={q['team']['displayName']:q['team']['id'] for z in(t,t2) for q in z['sports'][0]['leagues'][0]['teams']}
        T=json.load(open('T.json'))
        for k,v in T.items(): 
            if v['name'] and v['name'] not in ids: ids[v['name']]=k.split('-')[0]
        out=[]
        for l in X.split('\n'):
            n,p,tm=l.split('|');r=await get(s,f'https://site.api.espn.com/apis/site/v2/sports/football/college-football/teams/{ids[tm]}/roster')
            c=[a for g in r.get('athletes',[]) for a in g['items'] if nm(a['displayName'])==nm(n)]
            if len(c)!=1: print('??',l,[(a['displayName']) for g in r.get('athletes',[]) for a in g['items'] if nm(n)[-5:] in nm(a['displayName'])]);continue
            a=c[0];col=slim(await get(s,f"{W}/college-football/athletes/{a['id']}/stats"))
            print(n,a['id'],a.get('height'),a.get('weight'),(a.get('experience')or{}).get('displayValue'),{q:[(r['y'],r.get('rushingYards'),r.get('receivingYards'),r.get('passingYards')) for r in v] for q,v in col.items() if q in('rushing','receiving','passing')})
            out.append(dict(name=n,pos=p,ht=a.get('height'),wt=a.get('weight'),aid=a['id'],tid=ids[tm],col=col,year=2027,attrs={},analysis=[],nfl=None))
        need={(r['t'],r['y']) for p in out for v in p['col'].values() for r in v if r['t']}-{tuple([k.split('-')[0],int(k.split('-')[1])]) for k in T}
        for t,y in need:
            j=await get(s,f'{C}/college-football/seasons/{y}/types/2/teams/{t}/statistics');g=await get(s,f'{C}/college-football/seasons/{y}/teams/{t}');st={}
            for c in ((j or {}).get('splits')or{}).get('categories',[]):
                for x in c['stats']:
                    if x['name'] in('receivingYards','netPassingYards','passingYards','rushingYards','passingAttempts','rushingAttempts','receivingTouchdowns','rushingTouchdowns','receptions','teamGamesPlayed','gamesPlayed','totalPointsPerGame'): st.setdefault(x['name'],x.get('value'))
            T[f'{t}-{y}']=dict(st=st,name=(g or{}).get('displayName'),grp=lid(((g or{}).get('groups')or{}).get('$ref')))
        json.dump(T,open('T.json','w'));json.dump(out,open('extra.json','w'))
asyncio.run(main())
