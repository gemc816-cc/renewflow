/** Copy an already lawfully obtained and reviewed PNG/WebP/JPEG to the app bundle.
 * node scripts/approve-brand-icon.mjs services <seed_key> ./approved.png <source_url> "<license note>"
 * Also supports institutions and payment-types (key is code for payment-types).
 */
import fs from 'node:fs';
import path from 'node:path';
const [catalog,key,local,source,note]=process.argv.slice(2);
if(!['services','institutions','payment-types'].includes(catalog)||!local||!source?.startsWith('https://')||!note)throw Error('Provide catalog, key, local asset, HTTPS source, and license note');
const url=new URL('../seeds/'+catalog+'.json',import.meta.url);const rows=JSON.parse(fs.readFileSync(url,'utf8'));
const item=rows.find(x=>(x.seed_key??x.code)===key);if(!item)throw Error('Unknown catalog key');
const buf=fs.readFileSync(local);const ext=path.extname(local).toLowerCase();if(!['.png','.jpg','.jpeg','.webp'].includes(ext)||buf.length>1048576)throw Error('Only raster image <=1MB');
const folder=catalog==='services'?'brand-icons':'payment-icons';const filename=key+'-approved'+ext;
fs.copyFileSync(local,new URL('../public/'+folder+'/'+filename,import.meta.url));
item.icon_path='/'+folder+'/'+filename;
if(catalog==='services'){item.icon_status='approved';item.icon_source=source;item.license_note=note;}
const ledger=new URL('../seeds/approved-icons.json',import.meta.url);let records=[];try{records=JSON.parse(fs.readFileSync(ledger,'utf8'));}catch{}
records=records.filter(x=>x.catalog!==catalog||x.key!==key);records.push({catalog,key,source,note,checked_at:new Date().toISOString(),icon_path:item.icon_path});fs.writeFileSync(ledger,JSON.stringify(records,null,2));
fs.writeFileSync(url,JSON.stringify(rows,null,2)+'\n');
console.log('Approved asset copied; run npm run seed and redeploy.');
