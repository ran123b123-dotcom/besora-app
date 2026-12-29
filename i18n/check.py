import json,re,sys
he=json.load(open('i18n/content_he.json',encoding='utf-8'))
U=json.load(open('i18n/ui_he.json',encoding='utf-8'))
PH=re.compile(r'\{\w+\}')
def skel(s):
    s=re.sub(r'(aria-label|placeholder|title|alt)="[^"]*"',r'\1=""',s)
    tags=re.findall(r'<[^>]*>',s)
    lead=re.match(r'^[">]*',s).group(0); 
    return tags,lead,re.search(r'[="]*$',s).group(0)
errs=[]
def walk(a,b,path):
    if isinstance(a,dict):
        if not isinstance(b,dict): errs.append(path+" not dict"); return
        for k in a:
            if k not in b: errs.append(path+"."+k+" missing")
            else: walk(a[k],b[k],path+"."+k)
    elif isinstance(a,list):
        if not isinstance(b,list) or len(a)!=len(b): errs.append(path+" len %s vs %s"%(len(a),len(b) if isinstance(b,list) else '?')); return
        for i,(x,y) in enumerate(zip(a,b)): walk(x,y,path+"[%d]"%i)
    elif isinstance(a,str):
        if not isinstance(b,str): errs.append(path+" not str"); return
        if sorted(PH.findall(a))!=sorted(PH.findall(b)) and path!=".tx.good": errs.append(path+" placeholders %s vs %s"%(PH.findall(a),PH.findall(b)))
        if re.search(r'[֐-׿]',b): errs.append(path+" has Hebrew")
for lang in sys.argv[1:]:
    errs=[]
    P=json.load(open('i18n/%s.json'%lang,encoding='utf-8'))
    walk(he,P,"")
    if len(P['ui'])!=len(U): errs.append("ui len %d vs %d"%(len(P['ui']),len(U)))
    else:
        for i,(a,b) in enumerate(zip(U,P['ui'])):
            if skel(a)!=skel(b): errs.append("ui[%d] skeleton: %s | %s"%(i,b[:80],skel(b)[0][:3]))
            if re.search(r'[֐-׿]',b): errs.append("ui[%d] Hebrew"%i)
    for o in P['offers']:
        if not o.endswith(P['offer']): errs.append("offer suffix")
    for k in ["self","bye","thanks","anxious","sad","angry","tomorrow","sky","love","money","work","body","decide","happy","bored","future","insult","greet","dunno","yes","no"]:
        if k not in P['kw']: errs.append("kw "+k)
    re.compile(P['kw']['laugh'])
    print(lang, "OK" if not errs else "\n  ".join([str(len(errs))+" errors:"]+errs[:40]))
