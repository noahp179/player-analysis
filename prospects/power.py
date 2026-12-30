"""Team seasons that count as a major conference (ESPN conference ids)."""
import json
T = json.load(open('T.json'))
G = {'1','2','3','4','5','6','7','8','10','44','45','52','53','54','55'}
json.dump(sorted(k for k, v in T.items() if v['grp'] in G or (v['grp'] == '9' and int(k[-4:]) < 2024)
                 or (v['name'] or '').startswith('Notre Dame')), open('power.json', 'w'))
