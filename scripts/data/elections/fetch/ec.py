import urllib.request, http.cookiejar, time, sys, json, os
UA='OnNepalBot/1.0 (+https://onnepal.com)'
BASE='https://result.election.gov.np'
cj=http.cookiejar.CookieJar()
op=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
last=[0]
def _wait():
    d=time.time()-last[0]
    if d<1.1: time.sleep(1.1-d)
    last[0]=time.time()
def page(path):
    _wait()
    r=op.open(urllib.request.Request(BASE+path,headers={'User-Agent':UA}),timeout=40); return r.read()
def tok():
    for c in cj:
        if c.name=='CsrfToken': return c.value
def secure(file, referer='/MapElectionResult2082.aspx'):
    if not tok(): page(referer)
    _wait()
    req=urllib.request.Request(BASE+'/Handlers/SecureJson.ashx?file='+urllib.parse.quote(file,safe='/-_.'),headers={'User-Agent':UA,'X-CSRF-Token':tok(),'Referer':BASE+referer})
    r=op.open(req,timeout=60); b=r.read()
    return json.loads(b.decode('utf-8-sig'))
