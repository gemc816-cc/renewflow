import fs from 'node:fs';
const q=v=>v===null||v===undefined?'null':Array.isArray(v)?'array['+v.map(q).join(',')+']::text[]':typeof v==='boolean'?String(v):typeof v==='number'?String(v):"'"+String(v).replaceAll("'","''")+"'";
let sql='begin;\n';
for(const [file,table,key] of [['currencies','currencies','code'],['institutions','institutions','seed_key'],['services','services','seed_key'],['payment-types','payment_types','code'],['regional-methods','regional_methods','provider,region']]){
 const rows=JSON.parse(fs.readFileSync(new URL('../seeds/'+file+'.json',import.meta.url),'utf8')); if(!rows.length)continue;
 const cols=Object.keys(rows[0]);const updates=cols.filter(c=>!key.split(',').includes(c)).map(c=>c+'=excluded.'+c).join(',');
 sql+='insert into public.'+table+'('+cols.join(',')+') values\n'+rows.map(r=>'('+cols.map(c=>q(r[c])).join(',')+')').join(',\n')+'\non conflict('+key+') do update set '+updates+';\n';
}
fs.writeFileSync(new URL('../supabase/seed.sql',import.meta.url),sql+'commit;\n');
