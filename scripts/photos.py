"""Bundles player photos for the self-contained page, which cannot load images from Sleeper.
Run after `npm run snapshot`. Needs Pillow. Output stays in dist-artifact, which is not committed."""
import base64, io, json, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

CDN = 'https://sleepercdn.com'
def shrink(url, width):
    try:
        im = Image.open(io.BytesIO(urllib.request.urlopen(url, timeout=20).read())).convert('RGBA')
    except Exception:
        return None
    if im.width > width: im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    out = io.BytesIO(); im.save(out, 'WEBP', quality=82)
    return 'data:image/webp;base64,' + base64.b64encode(out.getvalue()).decode()

for sport in ('nfl', 'nba'):
    w = json.load(open(f'dist-artifact/data/{sport}.json'))
    first = {i for t in w['teams'] if t['rosterId'] in (w['me'], w.get('opp')) for i in t['players']}
    free = [i for i in w['players'] if not any(i in t['players'] for t in w['teams'])]
    first |= set(free[:30]) | {i for i in free if w['players'][i]['pos'] == 'DEF'}
    def one(i):
        url = f'{CDN}/images/team_logos/{sport}/{i.lower()}.png' if w['players'][i]['pos'] == 'DEF' else f'{CDN}/content/{sport}/players/thumb/{i}.jpg'
        return i, shrink(url, 250 if i in first else 130)
    with ThreadPoolExecutor(12) as pool: got = {i: d for i, d in pool.map(one, w['players']) if d}
    for name, part in (('photos', {i: d for i, d in got.items() if i in first}), ('photos-more', {i: d for i, d in got.items() if i not in first})):
        text = json.dumps(part); open(f'dist-artifact/data/{sport}-{name}.json', 'w').write(text); print(sport, name, len(part), len(text) // 1024, 'KB')

ids = [p['id'] for p in json.load(open('src/data/prospects.json'))['players']]
with ThreadPoolExecutor(12) as pool: got = {i: d for i, d in pool.map(lambda i: (i, shrink(f'https://a.espncdn.com/i/headshots/college-football/players/full/{i}.png', 230)), ids) if d}
text = json.dumps(got); open('dist-artifact/data/college-photos.json', 'w').write(text); print('college photos', len(got), len(text) // 1024, 'KB')
