"""Packs the prospect model's output for the app, with each player's ESPN details so their live stats can be found.
Usage: python3 scripts/models.py <prospects/data folder> <draft/page folder> <date the prospect model was run>. Those folders come from prospects/ and draft/."""
import json, pickle, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor

src, draft = sys.argv[1], sys.argv[2]
rows = json.load(open(f'{src}/out.json')); ids = dict(zip(*(pickle.load(open(f'{src}/proj.pkl', 'rb'))[c] for c in ('name', 'aid'))))
API = 'https://site.web.api.espn.com/apis/common/v3/sports/football/college-football/athletes/'
def pack(r):
    a = json.load(urllib.request.urlopen(API + str(int(ids[r['n']]))))['athlete']; t = a.get('team', {})
    return dict(id=a['id'], name=r['n'], pos=r['p'], school=t.get('location') or r['s'], teamId=t.get('id'), color=t.get('color'), num=a.get('jersey'), size=', '.join(x for x in (a.get('displayHeight'), a.get('displayWeight')) if x), year=a.get('displayExperience'),
                rank=r['rk'], declared=r['d'], value=r['v'], sf=r['sf'], mean=r['m'], lo=r['lo'], hi=r['hi'], odds=r['pr'], ever=r['ev'], bust=r['bu'], like=r['c'], note=r['t'])
with ThreadPoolExecutor(6) as pool: players = list(pool.map(pack, rows))
json.dump(dict(made=sys.argv[3], players=players), open('src/data/prospects.json', 'w'), separators=(',', ':'), ensure_ascii=False)
curves = json.load(open(f'{draft}/curves.json')); curves = curves[0] if isinstance(curves, list) else curves
json.dump(dict(picks=json.load(open(f'{draft}/picks.json')), **curves), open('src/data/drafts.json', 'w'), separators=(',', ':'), ensure_ascii=False)
print(len(players), 'prospects')
