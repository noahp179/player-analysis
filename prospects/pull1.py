import asyncio,aiohttp,json,os,ssl,sys
C="https://sports.core.api.espn.com/v2/sports/football/leagues"
os.makedirs('d',exist_ok=True)
sem=asyncio.Semaphore(24)
async def get(s,u):
    u=u.replace('http:','https:')
    for k in range(6):
        try:
            async with sem, s.get(u,timeout=aiohttp.ClientTimeout(total=40)) as r:
                if r.status==200: return await r.json(content_type=None)
                if r.status in(404,400): return None
        except Exception as e: err=e
        await asyncio.sleep(1.5*2**k)
    print('FAIL',u,file=sys.stderr); return None
async def main():
    async with aiohttp.ClientSession(trust_env=True,connector=aiohttp.TCPConnector(limit=24)) as s:
        for y in range(2005,2028):
            fn=f'd/draft{y}.json'
            if os.path.exists(fn): continue
            ids=[];p=1
            while True:
                j=await get(s,f'{C}/nfl/seasons/{y}/draft/athletes?limit=500&page={p}')
                if not j: break
                ids+=[i['$ref'] for i in j['items']]
                if p>=j['pageCount']: break
                p+=1
            a=await asyncio.gather(*[get(s,i) for i in ids])
            out=[]
            for d in a:
                if not d or d.get('position',{}).get('abbreviation') not in('QB','RB','WR','TE','FB','HB'): continue
                out.append(dict(id=d['id'],name=d['displayName'],pos=d['position']['abbreviation'],ht=d.get('height'),wt=d.get('weight'),
                  team=d.get('team',{}).get('$ref'),college=d.get('college',{}).get('$ref'),ath=d.get('athlete',{}).get('$ref'),pick=d.get('pick',{}).get('$ref'),
                  attrs={x['name']:x.get('value') for x in d.get('attributes',[])},analysis=d.get('analysis',[])))
            r=await get(s,f'{C}/nfl/seasons/{y}/draft/rounds?limit=20')
            picks=[dict(o=x['overall'],r=x['round'],a=x.get('athlete',{}).get('$ref'),t=x.get('team',{}).get('$ref')) for z in (r or {}).get('items',[]) for x in z['picks']]
            json.dump(dict(players=out,picks=picks),open(fn,'w'))
            print(y,len(ids),sum(x is None for x in a),len(out),len(picks),sum(bool(p['attrs'].get('grade')) for p in out),flush=True)
asyncio.run(main())
