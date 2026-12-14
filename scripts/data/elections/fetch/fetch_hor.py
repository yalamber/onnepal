import sys,json,os
sys.path.insert(0,os.path.dirname(__file__))
import ec
out=sys.argv[1]
c=json.load(open(os.path.join(out,'..','2082_HOR_Lookup_constituencies.json'),encoding='utf-8-sig'))
for x in c:
    for n in range(1,x['consts']+1):
        p=os.path.join(out,f"HOR-{x['distId']}-{n}.json")
        if os.path.exists(p): continue
        try:
            d=ec.secure(f"JSONFiles/Election2082/HOR/FPTP/HOR-{x['distId']}-{n}.json")
            json.dump(d,open(p,'w'),ensure_ascii=False)
            print(x['distId'],n,len(d),flush=True)
        except Exception as e:
            print('ERR',x['distId'],n,e,flush=True)
