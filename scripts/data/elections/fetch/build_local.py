import re,sys,json,os,collections
sys.path.insert(0,'scripts'); import distmap
R='raw/'
states={x['id']:x['name'] for x in json.load(open(R+'l2079_states.json',encoding='utf-8-sig'))}
dists={x['id']:x for x in json.load(open(R+'l2079_districts.json',encoding='utf-8-sig'))}
lbs=json.load(open(R+'l2079_Lookup_localbodies.json',encoding='utf-8-sig'))
vp=[x for x in json.load(open(R+'l2079_VdcPost.json',encoding='utf-8-sig')) if x['vdc']!='undefined']
posts=collections.defaultdict(dict)
for x in vp: posts[int(x['vdc'])][int(x['postid'])]=x
POST={1:('chair','अध्यक्ष'),2:('vice_chair','उपाध्यक्ष'),3:('mayor','प्रमुख'),4:('deputy_mayor','उपप्रमुख'),5:('ward_chair','वडा अध्यक्ष')}
def t(v): return re.sub(r'\s{2,}',' ',v.strip()) if isinstance(v,str) else v
def kind(n):
    for k,e in [('उपमहानगरपालिका','sub-metropolitan city'),('महानगरपालिका','metropolitan city'),('नगरपालिका','municipality'),('गाउँपालिका','rural municipality')]:
        if n.strip().endswith(k) or n.strip().endswith(k[:-1]): return k,e
    return None,None
def cand(c):
    return {'ec_candidate_id':c['CandidateID'],'name_ne':t(c['CandidateName']),'name_en':t(c['CandidateNameEng']) or None,
      'party_ne':t(c['PoliticalPartyName']),'party_en':t(c['PoliticalPartyNameEng']) or None,'ec_party_id':c['PartyID'],
      'symbol_ne':t(c['SymbolName']),'votes':c['TotalVoteReceived'],'elected':(c['RemarksEng'] or '').strip() in ('Elected','Unopposed'),'unopposed':(c['RemarksEng'] or '').strip()=='Unopposed',
      'remarks_ne':t(c['Remarks']) or None,'gender_ne':c['Gender'],'age':c['Age']}
out=[];wardsout=[];issues=[];missing=[]
for lb in sorted(lbs,key=lambda x:x['id']):
    p=f"{R}local/{lb['id']}.json"
    if not os.path.exists(p): missing.append(lb['id']); continue
    d=json.load(open(p,encoding='utf-8-sig'))
    di=dists[lb['parentId']]; en=distmap.by_id(lb['parentId'],di['name']); sid=di['parentId']
    tn,te=kind(lb['name'])
    rec={'ec_local_body_id':lb['id'],'name_ne':t(lb['name']),'type_ne':tn,'type_en':te,
      'ec_district_id':lb['parentId'],'district_ne':di['name'],'district_en':en['name'],'district_slug':en['slug'],
      'province_id':sid,'province_ne':states[sid],'province_en':distmap.PROV_EN[sid],
      'wards':len(posts[lb['id']].get(5,{}).get('wards',[])),'posts':[]}
    for pid in (3,4,1,2):
        if pid not in posts[lb['id']]: continue
        cs=sorted([cand(c) for c in d if c['PostId']==pid],key=lambda c:-(c['votes'] or 0))
        w=[c for c in cs if c['elected']]
        if len(w)!=1: issues.append((lb['id'],lb['name'],POST[pid][1],len(w),len(cs)))
        rec['posts'].append({'post':POST[pid][0],'post_ne':POST[pid][1],'candidates':cs,'winner':w[0]['name_ne'] if len(w)==1 else None})
    out.append(rec)
    wl=collections.defaultdict(list)
    for c in d:
        if c['PostId']==5: wl[c['Ward']].append(cand(c))
    for wn in sorted(wl,key=lambda x:int(x)):
        cs=sorted(wl[wn],key=lambda c:-(c['votes'] or 0)); w=[c for c in cs if c['elected']]
        if len(w)!=1: issues.append((lb['id'],lb['name'],'ward '+str(wn),len(w),len(cs)))
        wardsout.append({'ec_local_body_id':lb['id'],'local_body_ne':rec['name_ne'],'district_en':en['name'],'ward':int(wn),'candidates':cs,'winner':w[0]['name_ne'] if len(w)==1 else None})
    ew=set(int(x) for x in posts[lb['id']].get(5,{}).get('wards',[])); gw=set(int(x) for x in wl)
    if ew!=gw: issues.append((lb['id'],lb['name'],'ward set differs',sorted(ew-gw),sorted(gw-ew)))
meta={'election':'Local elections, 30 Baisakh 2079 (13 May 2022)','source':'Election Commission of Nepal, result.election.gov.np: /JSONFiles/Election2079/Local/<local body id>.json, with /JSONFiles/Election2079/Local/Lookup/{states,districts,localbodies}.json and /JSONFiles/Election2079/Local/VdcPost.json','fetched':'2026-12-14',
 'notes':'Names, parties and remarks as the EC gives them (Nepali, with the EC\'s own romanisation in *_en where it gives one). district_en, district_slug, province_en and type_en are added by OnNepal. Metropolitan cities, sub-metropolitan cities and municipalities elect a mayor (प्रमुख) and deputy mayor (उपप्रमुख); rural municipalities a chair (अध्यक्ष) and vice chair (उपाध्यक्ष). elected is true where the EC remarks "निर्वाचित"/"Elected" or "निर्विरोध"/"Unopposed" (unopposed is then also true and votes are 0, as the EC gives them).'}
json.dump({'meta':meta,'local_levels':out},open('local2022-heads.json','w'),ensure_ascii=False,indent=1)
json.dump({'meta':{**meta,'notes':meta['notes']+' One record per ward: ward chair (वडा अध्यक्ष) candidates.'},'wards':wardsout},open('local2022-ward-chairs.json','w'),ensure_ascii=False,indent=1)
json.dump(issues,open('raw/local_issues.json','w'),ensure_ascii=False,indent=1)
print('levels',len(out),'missing',len(missing),'wards',len(wardsout),'issues',len(issues))
print(collections.Counter(r['type_en'] for r in out))
print(collections.Counter(r['province_en'] for r in out))
for i in issues[:30]: print(i)
