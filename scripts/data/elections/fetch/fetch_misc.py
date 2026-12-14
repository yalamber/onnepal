import sys,json,os
sys.path.insert(0,os.path.dirname(__file__))
import ec
out='raw/misc'; os.makedirs(out,exist_ok=True)
files=['JSONFiles/Election2082/Common/PRHoRPartyTop5.txt','JSONFiles/Election2082/Common/HoRPartyTop5.txt','JSONFiles/ElectionResultCentral2082.txt']+[f'JSONFiles/Election2082/HOR/PR/Province/{i}.json' for i in range(1,8)]
for f in files:
    try:
        d=ec.secure(f, '/PRMapElectionResult2082.aspx')
        json.dump(d,open(os.path.join(out,f.replace('/','_')),'w'),ensure_ascii=False); print('ok',f,len(d))
    except Exception as e: print('ERR',f,e)
