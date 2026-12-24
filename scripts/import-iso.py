"""Use: python scripts/import-iso.py list-one.xml [list-three.xml].
Current official SIX List One is authoritative; retain historic codes to avoid broken FKs.
Country labels come directly from XML; bootstrap region codes matched by name where possible.
"""
import json, pathlib, sys, xml.etree.ElementTree as ET
p=pathlib.Path(__file__).resolve().parents[1]/'seeds/currencies.json'
old={x['code']:x for x in json.loads(p.read_text())}
for x in old.values(): x['active']=False
pins='NGN TRY PHP IDR INR TWD CNY HKD MYR SGD'.split()
def load(path,active):
    tree=ET.parse(path)
    for node in tree.iter():
        def get(tag):
            return next((x.text.strip() for x in node if x.tag.split('}')[-1]==tag and x.text),None)
        code=get('Ccy')
        if not code:continue
        if not active and code in old and old[code]['active']:continue
        row=old.setdefault(code,dict(code=code,name_zh=code,countries=[],country_names=[],pin_order=None))
        if active and not row.get('active',False):row['country_names']=[]
        row.update(name_en=get('CcyNm') or row.get('name_en',code),numeric_code=get('CcyNbr') or row.get('numeric_code'),active=active,pin_order=pins.index(code)+1 if code in pins else None)
        unit=get('CcyMnrUnts');row['minor_units']=int(unit) if unit and unit.isdigit() else None
        entity=get('CtryNm')
        if entity and entity not in row['country_names']:row['country_names'].append(entity)
if len(sys.argv)<2:raise SystemExit('Supply official List One XML, optional historic List Three XML')
load(sys.argv[1],True)
if len(sys.argv)>2:load(sys.argv[2],False)
p.write_text(json.dumps(sorted(old.values(),key=lambda x:x['code']),ensure_ascii=False,indent=2))
