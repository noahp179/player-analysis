import asyncio,aiohttp,json,re
from pull2 import get,slim,lid,C,W
nm=lambda s:re.sub(r'(jr|sr|iii|ii|iv)$','',re.sub('[^a-z]','',s.lower()))
async def main():
    async with aiohttp.ClientSession(trust_env=True,connector=aiohttp.TCPConnector(limit=24)) as s:
        ids=set()
        for act in('true','false'):
            j=await get(s,f'{C}/nfl/athletes?limit=1000&active={act}&page=1')
            js=await asyncio.gather(*[get(s,f'{C}/nfl/athletes?limit=1000&active={act}&page={k}') for k in range(2,j['pageCount']+1)])
            ids|={lid(i['$ref']) for x in [j]+js for i in x['items']}
        print(len(ids),flush=True)
        A=await asyncio.gather(*[get(s,f'{C}/nfl/athletes/{i}') for i in ids])
        A=[dict(id=a['id'],name=a['fullName'],pos=(a.get('position')or{}).get('abbreviation'),deb=a.get('debutYear'),dr=a.get('draft')and(a['draft'].get('year'),a['draft'].get('selection')),col=lid((a.get('collegeAthlete')or{}).get('$ref')),cid=lid((a.get('college')or{}).get('$ref')),dob=a.get('dateOfBirth')) for a in A if a and a.get('fullName')]
        json.dump(A,open('A.json','w'))
        bypick={tuple(a['dr']):a for a in A if a['dr'] and a['dr'][1]}; byname={}
        for a in A: byname.setdefault(nm(a['name']),[]).append(a)
        P=json.load(open('P.json')); seen=set();Q=[]
        for p in P:
            k=(p['year'],p['name'],p['pos'])
            if k in seen: continue
            seen.add(k);Q.append(p)
        todo=[]
        for p in Q:
            if p.get('nfl') or p['year']==2027: continue
            a=bypick.get((p['year'],p['pick'])) if p['pick'] else None
            if a and nm(a['name'])[-4:]!=nm(p['name'])[-4:]: print('pickmismatch',p['name'],a['name']); a=None
            if not a:
                c=[a for a in byname.get(nm(p['name']),[]) if (a['deb'] and p['year']<=a['deb']<=p['year']+2) and a['pos'] in('QB','RB','WR','TE','FB') and not(a['dr'] and tuple(a['dr'])!=(p['year'],p['pick']))]
                c=[a for a in c if a['cid']==p['cid'] or not a['cid'] or not p['cid']] or (c if p['pick'] else [])
                a=c[0] if len(c)==1 else None
            if a: todo.append((p,a))
        async def fix(p,a):
            p['nfl']=slim(await get(s,f"{W}/nfl/athletes/{a['id']}/stats")); p['pro']=a['id'];p['fixed']=1
            if not p.get('col') and a['col']: p['col']=slim(await get(s,f"{W}/college-football/athletes/{a['col']}/stats"))
        await asyncio.gather(*[fix(p,a) for p,a in todo])
        print('linked',len(todo),'with stats',sum(bool(p.get('nfl')) for p,_ in todo))
        json.dump(Q,open('P2.json','w'))
asyncio.run(main())
