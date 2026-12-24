"""Maintain nine locale JSON files and generate the offline dictionaries.
Source: messages/source.tsv. Keep keys and interpolation variables identical.
"""
import csv,json,pathlib,re
root=pathlib.Path(__file__).resolve().parents[1];p=root/'messages'
langs=['zh-TW','en','ja','ko','th','id','es','pt','vi']
rows=list(csv.DictReader((p/'source.tsv').open(encoding='utf-8'),delimiter='|'))
assert len({r['key'] for r in rows})==len(rows)
messages={}
for language in langs:
 for r in rows:
  assert None not in r and r.get(language),(r.get('key'),language)
  assert set(re.findall(r'\{\w+\}',r[language]))==set(re.findall(r'\{\w+\}',r['en'])),(r['key'],language)
 dictionary={r['key']:r[language] for r in rows};messages[language]=dictionary
 (p/(language+'.json')).write_text(json.dumps(dictionary,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
# Offline resources contain only UI labels; no user data.
(root/'public/offline-messages.js').write_text('window.RENEWFLOW_MESSAGES='+json.dumps(messages,ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf-8')
print(len(rows),'keys x',len(langs),'locales')
