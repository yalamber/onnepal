"""Provincial assembly elections of 4 Mangsir 2079 (20 November 2022), first past the post, from the Election
Commission's results site. Run from the repository root:

    python3 scripts/data/elections/fetch/fetch_pa.py

Reads two static files (no token needed), at one request a second:
  https://result.election.gov.np/JSONFiles/ElectionResultState2079.txt   every candidate (3,225), 330 races
  https://result.election.gov.np/JSONFiles/Election2079/Local/Lookup/districts.json
and writes map-build/elections/pa2022-fptp.json. Dates of birth, addresses, citizenship districts and parents' and
spouses' names, which the Commission also publishes, are not written. Stops unless there are 330 races, one winner
each, every district placed in our table.
"""
import json, re, sys, time, urllib.request, collections

UA = 'OnNepalBot/1.0 (+https://onnepal.com)'
BASE = 'https://result.election.gov.np/JSONFiles/'
PROV_EN = {1: 'Koshi', 2: 'Madhesh', 3: 'Bagmati', 4: 'Gandaki', 5: 'Lumbini', 6: 'Karnali', 7: 'Sudurpashchim'}
# The Commission's sub-constituency 1 and 2 of a House constituency, as English and Nepali writing mark them.
SUB_EN = {'1': 'A', '2': 'B'}
SUB_NE = {'1': 'क', '2': 'ख'}
MANUAL = {
    'नवलपरासी (बर्दघाट सुस्ता पूर्व)': 'nawalparasi-east', 'नवलपरासी (बर्दघाट सुस्ता पश्चिम)': 'nawalparasi-west',
    'रुकुम पूर्व': 'rukum-east', 'रुकुम पश्चिम': 'rukum-west', 'तेर्हथुम': 'terhathum',
    # Left out of the news names because they usually mean something else (पर्वत is "mountain").
    'पर्वत': 'parbat', 'प्यूठान': 'pyuthan', 'कालिकोट': 'kalikot',
}


def get(path):
    time.sleep(1.1)
    req = urllib.request.Request(BASE + path, headers={'User-Agent': UA, 'Referer': 'https://result.election.gov.np/ElectionResultCentral2079.aspx'})
    return json.loads(urllib.request.urlopen(req, timeout=60).read().decode('utf-8-sig'))


def norm(s):
    s = s.replace('‍', '').replace('‌', '').replace(' ', '').replace('ँ', 'ं')
    s = re.sub(r'[ङञणनम]्(?=[क-ह])', 'ं', s)
    return re.sub(r'ंग$', 'ङ', s)


def t(v):
    return re.sub(r'\s{2,}', ' ', v.strip()) if isinstance(v, str) else v


ours = json.load(open('src/lib/districts/news-names.json', encoding='utf-8'))['districts']
by_slug = {d['slug']: d for d in ours}
by_ne = {norm(n): d for d in ours for n in d['ne']}

rows = get('ElectionResultState2079.txt')
dists = {x['id']: x for x in get('Election2079/Local/Lookup/districts.json')}

problems = []
races = collections.defaultdict(list)
for r in rows:
    races[(r['DistrictCd'], int(r['CenterConstID']), r['SCConstID'])].append(r)

out = []
for (dcd, house, sub), cands in sorted(races.items()):
    di = dists.get(dcd)
    if not di:
        problems.append(f'district {dcd} not in the lookup'); continue
    d = by_slug.get(MANUAL.get(t(di['name']), '')) or by_ne.get(norm(t(di['name'])))
    if not d:
        problems.append(f'district {di["name"]} not placed'); continue
    if sub not in SUB_EN:
        problems.append(f'{di["name"]} {house}: sub-constituency {sub}'); continue
    prov = di['parentId']
    cs = sorted(cands, key=lambda c: -(c['TotalVoteReceived'] or 0))
    won = [c for c in cs if c['Remarks'] == 'Elected']
    if len(won) != 1:
        problems.append(f'{d["name"]} {house}({SUB_EN[sub]}): {len(won)} elected')
    out.append({
        'province_id': prov, 'province_en': PROV_EN[prov], 'ec_district_id': dcd, 'district_ne': t(di['name']),
        'district_en': d['name'], 'district_slug': d['slug'], 'house_number': house, 'sub': SUB_EN[sub],
        'name_en': f'{d["name"]} {house}({SUB_EN[sub]})',
        'name_ne': f'{t(di["name"])} {"".join("०१२३४५६७८९"[int(ch)] for ch in str(house))}({SUB_NE[sub]})',
        'total_votes_valid': sum(c['TotalVoteReceived'] or 0 for c in cs),
        'candidates': [{
            'ec_candidate_id': c['CandidateID'], 'name_ne': t(c['CandidateName']), 'party_ne': t(c['PoliticalPartyName']),
            'symbol_ne': t(c['SymbolName']), 'votes': c['TotalVoteReceived'] or 0, 'elected': c['Remarks'] == 'Elected',
            'gender_ne': c['Gender'], 'age': c.get('Age'), 'qualification_ne': t(c.get('QUALIFICATION')),
        } for c in cs],
    })

if len(out) != 330:
    problems.append(f'{len(out)} races, not 330')
ids = [c['ec_candidate_id'] for r in out for c in r['candidates']]
if len(set(ids)) != len(ids):
    problems.append('a candidate id is used twice')
if problems:
    print('\n'.join(problems)); sys.exit(1)

meta = {
    'election': 'Provincial assemblies, first past the post, 4 Mangsir 2079 (20 November 2022)',
    'source': 'Election Commission of Nepal, result.election.gov.np: /JSONFiles/ElectionResultState2079.txt',
    'fetched': time.strftime('%Y-%m-%d'),
}
json.dump({'meta': meta, 'constituencies': out}, open('map-build/elections/pa2022-fptp.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(out), 'races,', len(ids), 'candidates;', dict(collections.Counter(r['province_en'] for r in out)))
