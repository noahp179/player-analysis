import asyncio,aiohttp,json,os,re,sys

C="https://sports.core.api.espn.com/v2/sports/football/leagues"
W="https://site.web.api.espn.com/apis/common/v3/sports/football"
LIM=dict(QB=16,RB=36,WR=52,TE=22,FB=0,HB=36)
sem=asyncio.Semaphore(24)
async def get(s,u):
    for k in range(5):
        try:
            async with sem, s.get(u.replace('http:','https:'),timeout=aiohttp.ClientTimeout(total=30)) as r:
                if r.status==200: return await r.json(content_type=None)
                if r.status in(404,400): return {}
        except Exception: pass
        await asyncio.sleep(1.5**k)
    return None
def slim(j):
    if j is None: return None
    out={}
    for c in j.get('categories') or []:
        out[c['name']]=[dict(y=s['season']['year'],t=s.get('teamId'),**dict(zip(c['names'],s['stats']))) for s in c['statistics']]
    return out
lid=lambda r:(r or '').split('?')[0].split('/')[-1] or None
async def one(s,p):
    aid=lid(p['ath']); p['aid']=aid; p['tid']=lid(p['team']); p['cid']=lid(p['college'])
    if aid:
        a=await get(s,f'{C}/college-football/athletes/{aid}') ; p['aerr']=a is None; a=a or {}
        p['dob']=a.get('dateOfBirth'); p['pro']=lid((a.get('proAthlete')or{}).get('$ref')); p['exp']=(a.get('experience')or{}).get('years')
        c,n=await asyncio.gather(get(s,f'{W}/college-football/athletes/{aid}/stats'), get(s,f"{W}/nfl/athletes/{p['pro'] or aid}/stats"))
        p['col']=slim(c);p['nfl']=slim(n)
    return p
async def main():
    P=[]
    for y in range(2005,2028):
        d=json.load(open(f'd/draft{y}.json')); pk={lid(x['a']):x for x in d['picks']}
        for p in d['players']:
            r=p['attrs'].get('rank') or 0; k=pk.get(p['id'])
            if y==2027 or (r and r<=LIM[p['pos']]) or k:
                p['year']=y; p['pick']=k and k['o']; p['rd']=k and k['r']; p['nflteam']=k and lid(k['t']); P.append(p)
    print(len(P),flush=True)
    async with aiohttp.ClientSession(trust_env=True,connector=aiohttp.TCPConnector(limit=24)) as s:
        await asyncio.gather(*[one(s,p) for p in P])
        T={(t['t'],t['y']) for p in P for c in (p.get('col')or{}).values() for t in c if t['t'] and t['y']>=2003}
        print('teamseasons',len(T),flush=True)
        async def team(t,y):
            j=await get(s,f'{C}/college-football/seasons/{y}/types/2/teams/{t}/statistics')
            g=await get(s,f'{C}/college-football/seasons/{y}/teams/{t}')
            st={}
            for c in ((j or {}).get('splits')or{}).get('categories',[]):
                for x in c['stats']:
                    if x['name'] in('receivingYards','netPassingYards','passingYards','rushingYards','passingAttempts','rushingAttempts','receivingTouchdowns','rushingTouchdowns','receptions','teamGamesPlayed','gamesPlayed','totalPointsPerGame'): st.setdefault(x['name'],x.get('value'))
            return f'{t}-{y}',dict(st=st,name=(g or{}).get('displayName'),grp=lid(((g or{}).get('groups')or{}).get('$ref')))
        R=dict(await asyncio.gather(*[team(t,y) for t,y in T]))
    json.dump(P,open('P.json','w'));json.dump(R,open('T.json','w'))
if __name__=="__main__": asyncio.run(main())
