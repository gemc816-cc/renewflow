import {secureId} from './secure-id.ts';
/** Browser-only optional persistence. The pure reducer can also be tested in Node. */
import currencies from '../seeds/currencies.json' with {type:'json'};
import institutions from '../seeds/institutions.json' with {type:'json'};
import services from '../seeds/services.json' with {type:'json'};
import paymentTypes from '../seeds/payment-types.json' with {type:'json'};
import regionalMethods from '../seeds/regional-methods.json' with {type:'json'};
import {anchorFor,nextRenewal,parseDate,reminderDates} from './renewal.ts';
import {isLocale,type Locale} from './i18n.ts';
import {profileSchema,usernameNormalize,usernameValid,canChangeUsername,newLocalProfile,validateAvatarBytes,deleteConfirmed} from './profile.ts';
import {safeHttps} from './platform.ts';

export const LOCAL_KEY='renewflow.local.v1';
type Row=Record<string,any>;
export type LocalDb={
 version:1; user_id:string; profile:Row; currencies:Row[]; institutions:Row[]; services:Row[];
 payment_types:Row[]; regional_methods:Row[]; billing_accounts:Row[]; payment_methods:Row[];
 subscriptions:Row[]; subscription_payments:Row[]; transactions:Row[]; payment_attempts:Row[];
 subscription_history:Row[]; reminders:Row[]; icons:Record<string,string>;
};
const id=secureId;
const required=(v:unknown,name:string):string=>{if(typeof v!=='string'||!v.trim())throw Error(name);return v.trim();};
const found=(list:Row[],key:string,name:string):Row=>{const row=list.find(x=>x.id===key);if(!row)throw Error(name);return row;};
const optional=(v:unknown):string|null=>typeof v==='string'&&v.trim()?v.trim():null;
const stamp=(now:Date)=>now.toISOString();
const decimal=(v:unknown)=>{const value=String(v);if(!/^\d{1,16}(\.\d{1,4})?$/.test(value))throw Error('invalidAmount');return value;};
function date(v:unknown){const value=required(v,'Invalid date');parseDate(value);return value;}
function zone(v:unknown){const value=required(v,'Invalid timezone');new Intl.DateTimeFormat('en',{timeZone:value});return value;}
function time(v:unknown){const value=required(v,'Invalid time');if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))throw Error('Invalid time');return value;}
function checkUrl(v:unknown){const value=optional(v);return value?safeHttps(value):null;}
function currency(db:LocalDb,v:unknown){const value=required(v,'Invalid currency');if(!db.currencies.some(x=>x.code===value))throw Error('Invalid currency');return value;}
function provider(value:unknown){const v=required(value,'Invalid provider');if(!['apple','google','direct','other'].includes(v))throw Error('Invalid provider');return v;}
function history(db:LocalDb,subscriptionId:string,event:string,before:unknown,after:unknown,now:Date){
 db.subscription_history.unshift({id:id(),user_id:db.user_id,subscription_id:subscriptionId,event,before_data:structuredClone(before),after_data:structuredClone(after),created_at:stamp(now)});
}
export function createLocalDb(locale:Locale='zh-TW'):LocalDb{
 const user_id='local-device';
 return {version:1,user_id,profile:{...newLocalProfile(),user_id,locale,timezone:'Asia/Taipei',reminder_time:'09:00',day_before_time:null,renewal_day_time:null,channels:['in_app'],display_currency:'TWD',offline_enabled:false},
 currencies:structuredClone(currencies),institutions:institutions.map(x=>({...x,id:x.seed_key})),services:services.map(x=>({...x,id:x.seed_key})),payment_types:structuredClone(paymentTypes),regional_methods:structuredClone(regionalMethods),
 billing_accounts:[],payment_methods:[],subscriptions:[],subscription_payments:[],transactions:[],payment_attempts:[],subscription_history:[],reminders:[],icons:{}};
}
function localClock(now:Date,timezone:string){
 const p=new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now);
 const part=(k:string)=>p.find(x=>x.type===k)?.value??'';
 return {date:[part('year'),part('month'),part('day')].join('-'),time:part('hour')+':'+part('minute')};
}
/** Local-only reminders are calculated during foreground refresh. No background worker or external messages. */
export function updateLocalReminders(db:LocalDb,now:Date):void{
 if(!db.profile.channels.includes('in_app'))return;
 const clock=localClock(now,db.profile.timezone);
 for(const s of db.subscriptions){
  if(!s.auto_renew||!['active','trial','payment_failed'].includes(s.status))continue;
  for(const r of reminderDates(s.next_renewal_date)){
   const planned=r.offset===1?(db.profile.day_before_time||db.profile.reminder_time):(db.profile.renewal_day_time||db.profile.reminder_time);
   if(r.date!==clock.date||clock.time<planned)continue;
   if(db.reminders.some(x=>x.subscription_id===s.id&&x.cycle_date===s.next_renewal_date&&x.offset_days===r.offset&&x.channel==='in_app'))continue;
   db.reminders.unshift({id:id(),subscription_id:s.id,user_id:db.user_id,cycle_date:s.next_renewal_date,offset_days:r.offset,channel:'in_app',state:'sent',scheduled_at:stamp(now),sent_at:stamp(now),read_at:null});
  }
 }
}
export function localSnapshot(db:LocalDb):Row{
 // Hide soft-deleted items and private icon payloads; history remains available.
 const {icons,version,...rest}=db;
 return {...rest,mode:'local',subscriptions:rest.subscriptions.filter(x=>x.status!=='deleted')};
}
/** Atomic on a cloned database in the caller. No network or payment execution. */
export function applyLocalAction(db:LocalDb,resource:string,raw:Row,now=new Date()):Row{
 const owner={user_id:db.user_id};let result:Row;
 switch(resource){
 case 'profile-save':{
  const parsed=profileSchema.safeParse(raw);if(!parsed.success)throw Error(parsed.error.issues[0]?.message??'errorGeneric');
  if(!canChangeUsername(db.profile.username,parsed.data.username,db.profile.username_changed_at,now.getTime()))throw Error('profileUsernameCooldown');
  if(db.profile.username!==parsed.data.username)db.profile.username_changed_at=stamp(now);
  Object.assign(db.profile,parsed.data,{updated_at:stamp(now)});result=db.profile;break;
 }
 case 'username-available':result={available:usernameValid(usernameNormalize(String(raw.username??'')))};break;
 case 'avatar-remove':db.profile.avatar_path=null;db.profile.avatar_data=null;result={profile:db.profile};break;
 case 'avatar-url':result={signedUrl:db.profile.avatar_data??''};break;

 case 'subscriptions':{
  const p=raw.subscription as Row; if(!p)throw Error('Invalid subscription');
  found(db.services,p.service_id,'selectService');
  const current=p.id?found(db.subscriptions,p.id,'not found'):null;
  if(current&&(current.status==='deleted'||current.revision!==raw.expected_revision))throw Error('revision conflict');
  if(!current&&raw.expected_revision!=null)throw Error('revision conflict');
  const methods=raw.payment_ids;
  if(!Array.isArray(methods)||new Set(methods).size!==methods.length||methods.length>30)throw Error('duplicate payment');
  for(const item of methods){const pm=found(db.payment_methods,item,'invalid payment');if(!pm.active)throw Error('invalid payment');}
  const amount=decimal(p.amount);if(Number(amount)>0&&!methods.length)throw Error('primaryRequired');
  const source=provider(p.billing_provider);const account=p.billing_account_id?found(db.billing_accounts,p.billing_account_id,'platformAccountRequired'):null;
  if(['apple','google'].includes(source)&&(!account||account.provider!==source||!optional(p.plan)))throw Error('platformAccountRequired');
  if(source==='direct'&&!optional(p.app_account))throw Error('serviceAccount');
  const next=date(p.next_renewal_date),unit=p.cycle_unit,interval=Number(p.cycle_interval);
  const anchorDay=current&&current.next_renewal_date===next?current.anchor_day:anchorFor(next).day;
  const anchorEom=Boolean(p.anchor_eom);nextRenewal(next,{unit,interval},{day:anchorDay,endOfMonth:anchorEom});
  const row={...owner,id:current?.id??id(),service_id:p.service_id,plan:optional(p.plan),app_account:optional(p.app_account),category:optional(p.category),billing_provider:source,billing_account_id:account?.id??null,store_region:optional(p.store_region),management_url:checkUrl(p.management_url),amount,currency:currency(db,p.currency),cycle_unit:unit,cycle_interval:interval,next_renewal_date:next,anchor_day:anchorDay,anchor_eom:anchorEom,billing_timezone:zone(p.billing_timezone),status:current?.status??'active',auto_renew:current?.auto_renew??true,revision:(current?.revision??0)+1,notes:optional(p.notes),created_at:current?.created_at??stamp(now),updated_at:stamp(now)};
  const previousOrder=db.subscription_payments.filter(x=>x.subscription_id===row.id).sort((a,b)=>a.priority-b.priority).map(x=>x.payment_method_id);
  if(current)db.subscriptions=db.subscriptions.map(x=>x.id===row.id?row:x);else db.subscriptions.push(row);
  db.subscription_payments=db.subscription_payments.filter(x=>x.subscription_id!==row.id);
  methods.forEach((method,i)=>db.subscription_payments.push({...owner,subscription_id:row.id,payment_method_id:method,priority:i+1}));
  history(db,row.id,current?'updated':'created',current,row,now);
  if(JSON.stringify(previousOrder)!==JSON.stringify(methods))history(db,row.id,'payment_order',previousOrder,methods,now);
  result=row;break;
 }
 case 'status':{
  const row=found(db.subscriptions,raw.id,'not found');if(row.status==='deleted'||row.revision!==raw.revision)throw Error('revision conflict');
  if(!['active','paused','non_renewing','expired','deleted','payment_failed'].includes(raw.status))throw Error('Invalid status');
  const before=structuredClone(row);Object.assign(row,{status:raw.status,auto_renew:['active','payment_failed'].includes(raw.status),revision:row.revision+1,updated_at:stamp(now)});
  history(db,row.id,'updated',before,row,now);result=row;break;
 }
 case 'confirm':{
  const row=found(db.subscriptions,raw.id,'not found');
  const duplicate=db.transactions.find(x=>x.request_id===raw.request_id);
  if(duplicate){if(duplicate.subscription_id!==row.id||duplicate.cycle_date!==raw.cycle_date)throw Error('request conflict');return row;}
  if(db.transactions.some(x=>x.subscription_id===row.id&&x.cycle_date===raw.cycle_date&&x.status==='confirmed'))return row;
  const cycle=date(raw.cycle_date);if(row.next_renewal_date!==cycle||!['active','trial','payment_failed'].includes(row.status))throw Error('cycle conflict');
  const next=raw.next_date?date(raw.next_date):nextRenewal(cycle,{unit:row.cycle_unit,interval:row.cycle_interval},{day:row.anchor_day,endOfMonth:row.anchor_eom});
  if(next<=cycle)throw Error('next date must be later');
  const payment=raw.payment_id?found(db.payment_methods,raw.payment_id,'Invalid payment'):null;
  if(Number.isNaN(Date.parse(raw.paid_at)))throw Error('Invalid paid date');
  db.transactions.unshift({...owner,id:id(),subscription_id:row.id,cycle_date:cycle,request_id:required(raw.request_id,'Invalid request'),amount:decimal(raw.amount),currency:currency(db,raw.currency),payment_method_id:payment?.id??null,status:'confirmed',paid_at:raw.paid_at,source:'manual',created_at:stamp(now)});
  const before=structuredClone(row);Object.assign(row,{next_renewal_date:next,anchor_day:raw.next_date?anchorFor(next).day:row.anchor_day,status:'active',auto_renew:true,revision:row.revision+1,updated_at:stamp(now)});
  history(db,row.id,'updated',before,row,now);result=row;break;
 }
 case 'attempts':{
  const row=found(db.subscriptions,raw.id,'not found');if(row.next_renewal_date!==raw.cycle_date||!row.auto_renew)throw Error('cycle conflict');
  if(!['failed','pending','succeeded','unknown'].includes(raw.outcome))throw Error('Invalid outcome');
  const payment=raw.payment_id?found(db.payment_methods,raw.payment_id,'Invalid payment'):null;
  result={...owner,id:id(),subscription_id:row.id,cycle_date:row.next_renewal_date,payment_method_id:payment?.id??null,outcome:raw.outcome,failure_reason:optional(raw.reason),observed_at:stamp(now),source:'manual'};
  db.payment_attempts.unshift(result);
  if(raw.outcome==='failed'){const before=structuredClone(row);Object.assign(row,{status:'payment_failed',revision:row.revision+1,updated_at:stamp(now)});history(db,row.id,'updated',before,row,now);}break;
 }
 case 'payment-methods':{
  const current=raw.id?found(db.payment_methods,raw.id,'not found'):null;
  const type=db.payment_types.find(x=>x.code===raw.type_code);if(!type)throw Error('Invalid payment type');
  const institution=raw.institution_id?found(db.institutions,raw.institution_id,'Invalid institution'):null;const last4=optional(raw.last4);
  if(type.kind==='card'&&(!institution||!last4||!/^\d{4}$/.test(last4)))throw Error('Card needs institution and last four digits');
  result={...owner,id:current?.id??id(),label:required(raw.label,'Invalid label'),institution_id:institution?.id??null,type_code:type.code,last4:type.kind==='card'?last4:null,country_code:optional(raw.country_code),active:raw.active!==false,created_at:current?.created_at??stamp(now)};
  if(current)db.payment_methods=db.payment_methods.map(x=>x.id===result.id?result:x);else db.payment_methods.push(result);break;
 }
 case 'billing-accounts':{
  result={...owner,id:id(),provider:provider(raw.provider),account_label:required(raw.account_label,'platformAccountRequired'),store_region:optional(raw.store_region),management_url:checkUrl(raw.management_url),created_at:stamp(now)};db.billing_accounts.push(result);break;
 }
 case 'institutions':{
  if(!['bank','wallet','fintech','virtual_card','other'].includes(raw.kind))throw Error('Invalid institution type');
  result={...owner,id:id(),name:required(raw.name,'Invalid name'),name_en:required(raw.name_en,'Invalid name'),country_code:required(raw.country_code,'Invalid country'),kind:raw.kind,aliases:'',icon_path:null};db.institutions.push(result);break;
 }
 case 'services':{
  const path=optional(raw.icon_path);if(path&&!db.icons[path])throw Error('Invalid icon path');
  result={...owner,id:id(),name:required(raw.name,'Invalid name'),category:optional(raw.category),website:checkUrl(raw.website),icon_path:path,icon_status:path?'custom':'monogram',aliases:''};db.services.push(result);break;
 }
 case 'icon-url':{
  const value=db.icons[raw.path];if(!value)throw Error('Icon not found');result={signedUrl:value};break;
 }
 case 'locale':{
  if(!isLocale(raw.locale))throw Error('Invalid locale');db.profile.locale=raw.locale;result={locale:raw.locale};break;
 }
 case 'settings':{
  if(!Array.isArray(raw.channels)||raw.channels.some((x:unknown)=>x!=='in_app'))throw Error('localNotifications');
  const update={timezone:zone(raw.timezone),reminder_time:time(raw.reminder_time),day_before_time:raw.day_before_time?time(raw.day_before_time):null,renewal_day_time:raw.renewal_day_time?time(raw.renewal_day_time):null,channels:[...new Set(raw.channels)],display_currency:currency(db,raw.display_currency),offline_enabled:Boolean(raw.offline_enabled)};
  Object.assign(db.profile,update);result=db.profile;break;
 }
 case 'read-reminder':{
  const reminder=found(db.reminders,raw.id,'not found');reminder.read_at=stamp(now);result={ok:true};break;
 }
 case 'push':case 'push-disable':throw Error('localNotifications');
 default:throw Error('Not found');
 }
 updateLocalReminders(db,now);return result;
}
type StorageLike=Pick<Storage,'getItem'|'setItem'>;
export function loadLocalDb(storage:StorageLike,locale:Locale):LocalDb{
 let raw:string|null;
 try{raw=storage.getItem(LOCAL_KEY);}catch{throw Error('localStorageError');}
 if(!raw)return createLocalDb(locale);
 let db;try{db=JSON.parse(raw);}catch{throw Error('localStorageError');}
 if(!db||db.version!==1||!db.profile||!Array.isArray(db.subscriptions)||!Array.isArray(db.payment_methods)||!db.icons)throw Error('localStorageError');
 db.profile={...newLocalProfile(),...db.profile};
 return db as LocalDb;
}
function persistLocal(storage:StorageLike,db:LocalDb){
 try{const value=JSON.stringify(db);if(storage.getItem(LOCAL_KEY)!==value)storage.setItem(LOCAL_KEY,value);}catch{throw Error('localStorageError');}
}
export async function localRequest(resource:string,body:unknown,locale:Locale,storage:StorageLike=localStorage,now=new Date()):Promise<Row>{
 if(resource==='avatar-upload'){
  if(!(body instanceof FormData))throw Error('profileAvatarFile');const file=body.get('file');
  if(!(file instanceof File)||file.type!=='image/jpeg')throw Error('profileAvatarFile');
  const bytes=new Uint8Array(await file.arrayBuffer());if(!validateAvatarBytes(bytes))throw Error('profileAvatarFile');
  const db=loadLocalDb(storage,locale);db.profile.avatar_path='local-avatar/'+id();db.profile.avatar_data='data:image/jpeg;base64,'+btoa(Array.from(bytes,x=>String.fromCharCode(x)).join(''));persistLocal(storage,db);return {profile:db.profile};
 }
 if(resource==='icons'){
  if(!(body instanceof FormData))throw Error('Invalid icon');const f=body.get('file');
  if(!(f instanceof File)||f.size>1048576||!['image/png','image/jpeg','image/webp'].includes(f.type))throw Error('Invalid icon');
  const bytes=new Uint8Array(await f.arrayBuffer());const png=bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71,jpg=bytes[0]===255&&bytes[1]===216,webp=String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP';
  if(!((f.type==='image/png'&&png)||(f.type==='image/jpeg'&&jpg)||(f.type==='image/webp'&&webp)))throw Error('Invalid icon');
  const b64=btoa(Array.from(bytes,x=>String.fromCharCode(x)).join(''));const db=loadLocalDb(storage,locale);const path='local-icon/'+id();
  db.icons[path]='data:'+f.type+';base64,'+b64;persistLocal(storage,db);return {path};
 }
 const db=loadLocalDb(storage,locale);
 if(resource==='export-profile')return {...db,schema_version:1,exported_at:stamp(now)};
 if(resource==='delete-local'){const b=body as Row;if(!b?.confirm||!deleteConfirmed(b.confirmation,db.profile.username))throw Error('profileDeleteType');const fresh=createLocalDb(locale);persistLocal(storage,fresh);return {ok:true};}
 if(resource==='snapshot'){updateLocalReminders(db,now);persistLocal(storage,db);return localSnapshot(db);}
 const result=applyLocalAction(db,resource,body as Row,now);persistLocal(storage,db);return result;
}
