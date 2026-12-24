import fs from 'node:fs';
const path=new URL('../seeds/currencies.json',import.meta.url);
const data=JSON.parse(fs.readFileSync(path,'utf8'));
const zh=new Intl.DisplayNames(['zh-TW'],{type:'currency'}), region=new Intl.DisplayNames(['zh-TW'],{type:'region'}), en=new Intl.DisplayNames(['en'],{type:'region'});
const zero='BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX UYI VND VUV XAF XOF XPF'.split(' ');
const three='BHD IQD JOD KWD LYD OMR TND'.split(' ');
const none='XAG XAU XBA XBB XBC XBD XDR XPD XPT XSU XTS XUA XXX'.split(' ');
for(const x of data){x.name_zh=zh.of(x.code)||x.name_en;if(x.name_zh===x.code)x.name_zh=x.name_en;
 if(x.code==='TWD')x.name_zh='新臺幣 新台幣'; if(x.code==='NGN')x.name_zh='奈及利亞奈拉';if(x.code==='TRY')x.name_zh='土耳其里拉';
 x.country_names=[...new Set([...x.country_names,...x.countries.flatMap(c=>[region.of(c),en.of(c),...(c==='TW'?['台灣','臺灣']:[])])])];
 if(x.minor_units==null)x.minor_units=none.includes(x.code)?null:zero.includes(x.code)?0:three.includes(x.code)?3:['CLF','UYW'].includes(x.code)?4:2;
}
fs.writeFileSync(path,JSON.stringify(data,null,2)+'\n');
