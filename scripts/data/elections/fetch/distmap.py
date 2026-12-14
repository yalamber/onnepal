import json,re
NN='/Users/yalamber/Projects/onnepal/.claude/worktrees/peaceful-moser-18af2e/src/lib/districts/news-names.json'
def norm(s):
    s=s.replace('‍','').replace('‌','').replace(' ','')
    s=s.replace('ँ','ं')
    s=re.sub(r'[ङञणनम]्(?=[क-ह])','ं',s)
    s=re.sub(r'ंग$','ङ',s)
    return s
_m=None
def lookup(ne):
    global _m
    if _m is None:
        _m={}
        for d in json.load(open(NN))['districts']:
            for n in d['ne']: _m[norm(n)]=d
    MANUAL={'नवलपरासी (बर्दघाट सुस्ता पूर्व)':'nawalparasi-east','नवलपरासी (बर्दघाट सुस्ता पश्चिम)':'nawalparasi-west','रुकुम पूर्व':'rukum-east','रुकुम पश्चिम':'rukum-west'}
    d=_m.get(norm(ne))
    return d
def all_slugs():
    return {d['slug']:d for d in json.load(open(NN))['districts']}
BY_ID={6:'terhathum',45:'nawalparasi-east',51:'parbat',54:'pyuthan',60:'kalikot',77:'nawalparasi-west'}
def by_id(i,ne):
    s=all_slugs()
    if i in BY_ID: d=s[BY_ID[i]]
    else: d=lookup(ne)
    return d
PROV_EN={1:'Koshi',2:'Madhesh',3:'Bagmati',4:'Gandaki',5:'Lumbini',6:'Karnali',7:'Sudurpashchim'}
