import re,sys,json,glob,os,collections
sys.path.insert(0,'scripts'); import distmap
states={x['id']:x['name'] for x in json.load(open('raw/2082_Local_Lookup_states.json',encoding='utf-8-sig'))}
dists={x['id']:x for x in json.load(open('raw/2082_Local_Lookup_districts.json',encoding='utf-8-sig'))}
look=list({x['distId']:x for x in json.load(open('raw/2082_HOR_Lookup_constituencies.json',encoding='utf-8-sig'))}.values())
def t(v):
    return re.sub(r' {2,}',' ',v.strip()) if isinstance(v,str) else v
def num(v):
    try: return int(v)
    except: return None
cons=[]
for x in look:
    for n in range(1,x['consts']+1):
        d=json.load(open(f"raw/hor/HOR-{x['distId']}-{n}.json"))
        di=dists[x['distId']]; en=distmap.by_id(x['distId'],di['name'])
        sid=di['parentId']
        cands=[]
        for c in sorted(d,key=lambda c:-(c['TotalVoteReceived'] or 0)):
            assert c['DistrictCd']==x['distId'] and str(c['SCConstID'])==str(n), (x,n,c['DistrictCd'],c['SCConstID'])
            cands.append({
              'ec_candidate_id':c['CandidateID'],'name_ne':t(c['CandidateName']),
              'party_ne':t(c['PoliticalPartyName']),'ec_party_id':c['PartyID'],'symbol_ne':c['SymbolName'],'ec_symbol_id':c['SymbolID'],
              'votes':c['TotalVoteReceived'],'rank':num(c['Rank']),'elected':c['Remarks']=='Elected',
              'gender_ne':c['Gender'],'age':c.get('Age') or c.get('AGE'),'dob_bs':c['DOB'],
              'qualification_ne':c['QUALIFICATION'],'institution_ne':c['NAMEOFINST'],
              'address_ne':t(c['ADDRESS']),'citizenship_district_ne':c['CTZDIST'],
              'experience_ne':c['EXPERIENCE'],'other_details_ne':c['OTHERDETAILS']})
        cons.append({'province_id':sid,'province_ne':states[sid],'province_en':distmap.PROV_EN[sid],
          'ec_district_id':x['distId'],'district_ne':di['name'],'district_en':en['name'],'district_slug':en['slug'],
          'number':n,'name_ne':f"{di['name']}-{n}",'name_en':f"{en['name']}-{n}",
          'total_votes_valid':sum(c['votes'] or 0 for c in cands),'candidates':cands})
meta={'election':'House of Representatives, first past the post, 21 Falgun 2082 (5 March 2026)',
 'source':'Election Commission of Nepal, result.election.gov.np: /Handlers/SecureJson.ashx?file=JSONFiles/Election2082/HOR/FPTP/HOR-<district>-<n>.json',
 'fetched':'2026-12-14','notes':'Names, parties and details are as the EC writes them, in Nepali. district_en, district_slug, province_en and name_en are added by OnNepal (OnNepal district table). Runs of spaces in names are collapsed. Father and spouse names, which the EC also publishes, are left out. total_votes_valid is the sum of candidates\' votes (the EC file gives no turnout or invalid votes for FPTP).'}
json.dump({'meta':meta,'constituencies':cons},open('hor2026-fptp.json','w'),ensure_ascii=False,indent=1)
print(len(cons),sum(len(c['candidates']) for c in cons),collections.Counter(c['party_ne'] for k in cons for c in k['candidates'] if c['elected']))
print(collections.Counter(k['province_en'] for k in cons))
