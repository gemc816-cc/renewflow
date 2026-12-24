"""Offline bootstrap; for release run import-iso.py with SIX List One."""
import json, pathlib
root=pathlib.Path(__file__).resolve().parents[1]
codes=json.load(open('/usr/share/iso-codes/json/iso_4217.json'))['4217']
countries=json.load(open('/usr/share/iso-codes/json/iso_3166-1.json'))['3166-1']
country_map={c['alpha_2']:c['name'] for c in countries}
mapping={}
# Non-prefix and shared currencies; prefix inference is used for the single-country ISO codes.
for line in """USD US AS BQ EC GU HT IO MH FM MP PW PR SV TC TL UM VG VI
EUR AD AT AX BE BG BL CY DE EE ES FI FR GF GP GR HR IE IT LT LU LV MC ME MF MQ MT NL PM PT RE SI SK SM TF VA XK YT
XAF CM CF TD CG GQ GA
XOF BJ BF CI GW ML NE SN TG
XCD AI AG DM GD MS KN LC VC
XPF NC PF WF
AUD AU CX CC HM KI NR NF TV
NZD NZ CK NU PN TK
GBP GB GG IM JE
CHF CH LI
DKK DK FO GL
NOK NO SJ BV
ZAR ZA LS NA
INR IN BT
MAD MA EH
ILS IL PS
ANG CW SX
XCG CW SX
USD ZW
ZWG ZW
SHP SH
FKP FK
GIP GI
CNY CN
HKD HK
TWD TW
MOP MO
SGD SG BN
BND BN
SLE SL
VED VE
VES VE
USN US
BOV BO
CHE CH
CHW CH
CLF CL
COU CO
MXV MX
UYI UY
UYW UY
XSU
XUA
XDR
XTS
XXX
XAU
XAG
XPD
XPT
XBA
XBB
XBC
XBD""".splitlines():
    a,*b=line.split(); mapping.setdefault(a,[]).extend(b)
retired={'ANG','BGN','CUC','HRK','SLL','ZWL'}
for c,n,num in [('XCG','Caribbean Guilder','532'),('ZWG','Zimbabwe Gold','924')]:
    if not any(x['alpha_3']==c for x in codes):codes.append({'alpha_3':c,'name':n,'numeric':num})
out=[]
pins='NGN TRY PHP IDR INR TWD CNY HKD MYR SGD'.split()
for x in codes:
    c=x['alpha_3']; regions=mapping.get(c,[c[:2]] if c[:2] in country_map else [])
    out.append(dict(code=c,numeric_code=x['numeric'],name_en=x['name'],name_zh=x['name'],countries=regions,country_names=[country_map.get(k,k) for k in regions],pin_order=pins.index(c)+1 if c in pins else None,minor_units=None,active=c not in retired))
(root/'seeds/currencies.json').write_text(json.dumps(out,ensure_ascii=False,indent=2))
