import json,sys
src='www/index.html'
s=open(src,encoding='utf-8').read()
langs=[l for l in ["en","ru","ar","es","fr"] if __import__('os').path.exists('i18n/%s.json'%l)]
packs={l:json.load(open('i18n/%s.json'%l,encoding='utf-8')) for l in langs}
js=json.dumps(packs,ensure_ascii=False,separators=(',',':')).replace('</','<\\/')
import re
s=re.sub(r'var PACKS=\{.*?\}; /\*@@PACKS@@\*/', lambda m:'var PACKS='+js+'; /*@@PACKS@@*/', s, count=1, flags=re.S)
open(src,'w',encoding='utf-8').write(s); print("packs:",langs, len(js))
