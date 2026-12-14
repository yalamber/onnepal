import sys,json,os,time,urllib.request
UA='OnNepalBot/1.0 (+https://onnepal.com)'
out='raw/local'
lbs=json.load(open('raw/l2079_Lookup_localbodies.json',encoding='utf-8-sig'))
for lb in lbs:
    p=os.path.join(out,f"{lb['id']}.json")
    if os.path.exists(p): continue
    for attempt in range(3):
        try:
            r=urllib.request.urlopen(urllib.request.Request(f"https://result.election.gov.np/JSONFiles/Election2079/Local/{lb['id']}.json",headers={'User-Agent':UA,'Referer':'https://result.election.gov.np/LocalElectionResult2079.aspx'}),timeout=60)
            b=r.read(); json.loads(b.decode('utf-8-sig')); open(p,'wb').write(b); print(lb['id'],len(b),flush=True); break
        except Exception as e:
            print('ERR',lb['id'],e,flush=True)
            if '403' in str(e) or '429' in str(e): sys.exit(1)
            time.sleep(5)
    time.sleep(1.1)
