import json,collections
nat=json.load(open('raw/misc/JSONFiles_Election2082_Common_PRHoRPartyTop5.txt'))
prov={i:json.load(open(f'raw/misc/JSONFiles_Election2082_HOR_PR_Province_{i}.json')) for i in range(1,8)}
fptp=json.load(open('hor2026-fptp.json'))['constituencies']
fwin=collections.Counter(c['party_ne'] for k in fptp for c in k['candidates'] if c['elected'])
# Seats and percentages: EC notice 2082/11/28 (election.gov.np, HOR 2082/PR/notice/1.pdf), scanned; typed by hand
SEATS={'राष्ट्रिय स्वतन्त्र पार्टी':(5183493,'47.84016',57),'नेपाली काँग्रेस':(1759172,'16.23598',20),
 'नेपाल कम्युनिष्ट पार्टी (एकीकृत मार्क्सवादी लेनिनवादी)':(1455885,'13.43684',16),'नेपाली कम्युनिष्ट पार्टी':(811577,'7.49031',9),
 'श्रम संस्कृति पार्टी':(385902,'3.56162',4),'राष्ट्रिय प्रजातन्त्र पार्टी':(330684,'3.05199',4)}
valid=sum(x['TotalVoteReceived'] for x in nat)
byprov=collections.defaultdict(dict)
for i,l in prov.items():
    for x in l: byprov[x['PoliticalPartyName'].strip()][i]=x['TotalVoteReceived']
parties=[]
for x in sorted(nat,key=lambda x:-x['TotalVoteReceived']):
    n=x['PoliticalPartyName'].strip(); s=SEATS.get(n)
    if s: assert s[0]==x['TotalVoteReceived'],(n,s,x['TotalVoteReceived'])
    parties.append({'party_ne':n,'ec_symbol_id':x['SymbolID'],'pr_votes':x['TotalVoteReceived'],
      'pr_vote_share_pct':round(100*x['TotalVoteReceived']/valid,5),'pr_seats':s[2] if s else 0,
      'fptp_seats':fwin.get(n,0),'total_seats':(s[2] if s else 0)+fwin.get(n,0),
      'pr_votes_by_province':{str(k):v for k,v in sorted(byprov[n].items())}})
for n,v in fwin.items():
    if n not in {p['party_ne'] for p in parties}: parties.append({'party_ne':n,'pr_votes':None,'pr_seats':0,'fptp_seats':v,'total_seats':v,'note':'did not stand in the PR vote (independents)'})
for i in range(1,8):
    assert sum(byprov_i for byprov_i in (x['TotalVoteReceived'] for x in prov[i]))>0
assert sum(sum(x['TotalVoteReceived'] for x in prov[i]) for i in prov)==valid
meta={'election':'House of Representatives, proportional representation, 21 Falgun 2082 (5 March 2026)',
 'sources':{'votes':'result.election.gov.np /Handlers/SecureJson.ashx?file=JSONFiles/Election2082/Common/PRHoRPartyTop5.txt (national) and .../HOR/PR/Province/<1-7>.json',
  'seats':'EC notice dated 2082/11/28, "प्रतिनिधि सभा सदस्य समानुपातिक निर्वाचन प्रणाली तर्फको मत परिणाम बमोजिम निर्वाचित हुने सदस्य सङ्ख्या निर्धारण गरिएको सम्बन्धमा", https://election.gov.np/admin/public//storage/HOR 2082/PR/notice/1.pdf (scanned; figures typed by hand and checked against the JSON votes)'},
 'fetched':'2026-12-14','valid_votes':valid,'votes_cast':11280617,'votes_cast_source':'EC notice above (1,12,80,617 cast; 1,08,35,025 valid)',
 'threshold':'3% of valid votes (HoR Election Act 2074, s.60); six parties passed',
 'pr_vote_share_pct':'computed by OnNepal from the votes; the EC notice gives the same to five decimals for the six seated parties'}
out={'meta':meta,'totals':{'pr_seats':sum(p['pr_seats'] for p in parties),'fptp_seats':sum(p['fptp_seats'] for p in parties),'total_seats':sum(p['total_seats'] for p in parties),'parties_in_pr_vote':len(nat)},'parties':parties}
json.dump(out,open('hor2026-pr.json','w'),ensure_ascii=False,indent=1)
print(out['totals'],valid)
for p in parties[:8]: print(p['party_ne'],p['pr_votes'],p['pr_vote_share_pct'],p['pr_seats'],p['fptp_seats'],p['total_seats'])
