import asyncio,aiohttp,json
from pull2 import get,slim,C,W,lid
async def main():
    async with aiohttp.ClientSession(trust_env=True) as s:
        for y in(2026,):
            j=await get(s,f'{C}/college-football/seasons/{y}/teams/251/athletes?limit=300')
            A=await asyncio.gather(*[get(s,i['$ref']) for i in j['items']])
            for a in A:
                if a and 'Wingo' in a.get('displayName',''): json.dump(slim(await get(s,f"{W}/college-football/athletes/{a['id']}/stats")),open('wingo.json','w'))
asyncio.run(main())
