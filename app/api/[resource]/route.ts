import {nativeOriginEnabled} from '../../../lib/native-origin';
import {z} from 'zod';
import {authenticated,admin,unwrap,json} from '../../../lib/server';
import {safeHttps,pushEndpointAllowed} from '../../../lib/platform';
import {LOCALES} from '../../../lib/i18n';
import {migrationSchema,migrationCount} from '../../../lib/migration';
import {accountInfo,profileExport,avatarUpload,profileActions,profileAction} from '../../../lib/profile-server';
import {parseDate} from '../../../lib/renewal';
export const dynamic='force-dynamic';
const uuid=z.string().uuid(), maybe=z.string().max(500).optional().nullable();
const date=z.string().refine(v=>{try{parseDate(v);return true;}catch{return false;}});
const amount=z.string().regex(/^\d{1,16}(\.\d{1,4})?$/);
const zone=z.string().max(80).refine(v=>{try{new Intl.DateTimeFormat('en',{timeZone:v});return true;}catch{return false;}});
const https=z.string().max(1000).refine(v=>{try{safeHttps(v);return true;}catch{return false;}}).nullable().optional();
const provider=z.enum(['apple','google','direct','other']);
const subscription=z.object({id:uuid.optional(),service_id:uuid,plan:maybe,app_account:maybe,category:maybe,billing_provider:provider,billing_account_id:uuid.nullable().optional(),store_region:maybe,management_url:https,amount,currency:z.string().length(3),cycle_unit:z.enum(['month','day']),cycle_interval:z.number().int().min(1).max(3650),next_renewal_date:date,anchor_eom:z.boolean().default(false),billing_timezone:zone,notes:maybe});
const validationError=(e:unknown)=>json({error:e instanceof Error?e.message:'Request failed'},e instanceof Error&&['Unauthorized','authUnverified'].includes(e.message)?401:e instanceof Error&&e.message==='authRateLimit'?429:e instanceof Error&&(e.message.includes('conflict')||e.message==='profileUsernameTaken')?409:400);
export async function GET(req:Request,{params}:{params:Promise<{resource:string}>}){
 try{
 const {resource}=await params;const {db,user}=await authenticated(req);
 if(resource==='export-profile')return await profileExport(db,user);
 if(resource!=='snapshot')return json({error:'Not found'},404);
 let profile=unwrap(await db.from('profiles').select('*').eq('user_id',user.id).maybeSingle());
 if(!profile){profile=unwrap(await db.from('profiles').upsert({user_id:user.id}).select().single());}
 const names=['currencies','institutions','services','payment_types','regional_methods','billing_accounts','payment_methods','subscriptions','subscription_payments','transactions','payment_attempts','subscription_history','reminders'] as const;
 const result:Record<string,unknown>={profile,user_id:user.id,email:user.email,account:accountInfo(user)};
 await Promise.all(names.map(async table=>{
  const rows:unknown[]=[];const recent=['transactions','payment_attempts','subscription_history','reminders'].includes(table);
  // Stable ordering and bounded pagination. Recent activity is limited to 200 rows by design.
  for(let start=0;start<(recent?200:10000);start+=500){
   let query=db.from(table).select('*');
   if(table==='subscriptions')query=query.neq('status','deleted');
   if(table==='reminders')query=query.eq('channel','in_app').eq('state','sent');
   const order=table==='currencies'||table==='payment_types'?'code':table==='regional_methods'?'provider':table==='subscription_payments'?'subscription_id':recent?(table==='reminders'?'scheduled_at':table==='payment_attempts'?'observed_at':'created_at'):'id';
   query=query.order(order,{ascending:!recent});
   if(table==='regional_methods')query=query.order('region');
   else if(table==='subscription_payments')query=query.order('priority');
   else if(recent)query=query.order('id');
   const batch=unwrap(await query.range(start,start+(recent?199:499)));
   if(!Array.isArray(batch))throw Error('Invalid snapshot');
   rows.push(...batch);if(batch.length<(recent?200:500))break;
  }
  result[table]=rows;
 }));
 result.security_events=unwrap(await db.from('profile_security_events').select('id,event,created_at').order('created_at',{ascending:false}).limit(20));
 return json(result);
 }catch(e){return validationError(e);}
}
export async function POST(req:Request,{params}:{params:Promise<{resource:string}>}){
 try{
 const {resource}=await params;const {db,user}=await authenticated(req);
 if(resource==='avatar-upload')return await avatarUpload(req,db,user);
 if(resource==='icons'){
  const fd=await req.formData();const f=fd.get('file');if(!(f instanceof File)||f.size>1048576||!['image/png','image/jpeg','image/webp'].includes(f.type))throw Error('PNG/JPEG/WebP up to 1 MB');
  const ext={'image/png':'png','image/jpeg':'jpg','image/webp':'webp'}[f.type as 'image/png'|'image/jpeg'|'image/webp'];
  const path=user.id+'/'+crypto.randomUUID()+'.'+ext;
  unwrap(await db.storage.from('custom-icons').upload(path,f,{contentType:f.type}));return json({path});
 }
 if(Number(req.headers.get('content-length')??0)>3000000) return json({error:'importTooLarge'},413);
 const raw=await req.json();
 if(profileActions.has(resource))return await profileAction(resource,raw,req,db,user);
 switch(resource){
 case 'migrate':{
  const payload=migrationSchema.parse(raw);
  if(migrationCount(payload)>5000||JSON.stringify(payload).length>2800000)return json({error:'importTooLarge'},413);
  const report=unwrap(await db.rpc('import_local_data',{p:payload}));return json(report);
 }
 case 'subscriptions':{
  const b=z.object({subscription,payment_ids:z.array(uuid).max(30),expected_revision:z.number().int().nullable().default(null)}).parse(raw);
  return json(unwrap(await db.rpc('save_subscription',{p:b.subscription,p_payment_ids:b.payment_ids,p_expected_revision:b.expected_revision})));
 }
 case 'status':{
  const b=z.object({id:uuid,status:z.enum(['active','paused','non_renewing','expired','deleted','payment_failed']),revision:z.number().int()}).parse(raw);
  return json(unwrap(await db.rpc('set_subscription_status',{p_id:b.id,p_status:b.status,p_expected_revision:b.revision})));
 }
 case 'confirm':{
  const b=z.object({id:uuid,cycle_date:date,request_id:uuid,amount,currency:z.string().length(3),payment_id:uuid.nullable(),paid_at:z.string().datetime({offset:true}),next_date:date.nullable().default(null)}).parse(raw);
  return json(unwrap(await db.rpc('confirm_renewal',{p_id:b.id,p_cycle:b.cycle_date,p_request:b.request_id,p_amount:b.amount,p_currency:b.currency,p_payment:b.payment_id,p_paid_at:b.paid_at,p_next_date:b.next_date})));
 }
 case 'attempts':{
  const b=z.object({id:uuid,cycle_date:date,payment_id:uuid.nullable(),outcome:z.enum(['failed','pending','succeeded','unknown']),reason:maybe}).parse(raw);
  return json(unwrap(await db.rpc('record_attempt',{p_id:b.id,p_cycle:b.cycle_date,p_payment:b.payment_id,p_outcome:b.outcome,p_reason:b.reason??null})));
 }
 case 'payment-methods':{
  const b=z.object({id:uuid.optional(),label:z.string().min(1).max(120),institution_id:uuid.nullable(),type_code:z.string().max(40),last4:z.string().regex(/^\d{4}$/).nullable(),country_code:maybe,active:z.boolean().default(true)}).parse(raw);
  const {id,...data}=b;return json(unwrap(await (id?db.from('payment_methods').update(data).eq('id',id).eq('user_id',user.id):db.from('payment_methods').insert({...data,user_id:user.id})).select().single()));
 }
 case 'billing-accounts':{
  const b=z.object({provider,account_label:z.string().min(1).max(150),store_region:maybe,management_url:https}).parse(raw);
  return json(unwrap(await db.from('billing_accounts').insert({...b,user_id:user.id}).select().single()));
 }
 case 'institutions':{
  const b=z.object({name:z.string().min(1).max(100),name_en:z.string().min(1).max(160),country_code:z.string().min(2).max(6),kind:z.enum(['bank','wallet','fintech','virtual_card','other'])}).parse(raw);
  return json(unwrap(await db.from('institutions').insert({...b,user_id:user.id}).select().single()));
 }
 case 'services':{
  const b=z.object({name:z.string().min(1).max(100),category:maybe,website:https,icon_path:maybe}).parse(raw);
  if(b.icon_path&&!b.icon_path.startsWith(user.id+'/'))throw Error('Invalid icon path');
  return json(unwrap(await db.from('services').insert({...b,user_id:user.id,icon_status:b.icon_path?'custom':'monogram'}).select().single()));
 }
 case 'icon-url':{
  const b=z.object({path:z.string().startsWith(user.id+'/')}).parse(raw);
  return json(unwrap(await db.storage.from('custom-icons').createSignedUrl(b.path,900)));
 }
 case 'locale':{
  const b=z.object({locale:z.enum(LOCALES)}).parse(raw);
  return json(unwrap(await db.from('profiles').upsert({user_id:user.id,locale:b.locale}).select('locale').single()));
 }
 case 'settings':{
  const clock=z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
  const b=z.object({timezone:zone,reminder_time:clock,day_before_time:clock.nullable(),renewal_day_time:clock.nullable(),channels:z.array(z.enum(['in_app','email','push'])).max(3),display_currency:z.string().length(3),offline_enabled:z.boolean()}).parse(raw);
  return json(unwrap(await db.from('profiles').upsert({...b,channels:[...new Set(b.channels)],user_id:user.id}).select().single()));
 }
 case 'push':{
  const b=z.object({endpoint:z.string().max(2048).refine(pushEndpointAllowed),keys:z.object({p256dh:z.string().min(20).max(200),auth:z.string().min(10).max(100)})}).parse(raw);
  const service=admin();const entry={user_id:user.id,endpoint:b.endpoint,p256dh:b.keys.p256dh,auth_secret:b.keys.auth,active:true};
  const ins=await service.from('push_subscriptions').insert(entry).select('id').single();
  if(!ins.error)return json(ins.data);if(ins.error.code!=='23505')throw Error(ins.error.message);
  const existing=unwrap(await service.from('push_subscriptions').update({p256dh:b.keys.p256dh,auth_secret:b.keys.auth,active:true}).eq('endpoint',b.endpoint).eq('user_id',user.id).select('id').maybeSingle());
  if(!existing)throw Error('Device endpoint already registered; unsubscribe previous account');return json(existing);
 }
 case 'push-disable':{
  const b=z.object({endpoint:z.string().max(2048)}).parse(raw);unwrap(await admin().from('push_subscriptions').delete().eq('endpoint',b.endpoint).eq('user_id',user.id));return json({ok:true});
 }
 case 'read-reminder':{
  const b=z.object({id:uuid}).parse(raw);unwrap(await db.rpc('mark_reminder_read',{p_id:b.id}));return json({ok:true});
 }
 default:return json({error:'Not found'},404);
 }
 }catch(e){return validationError(e);}
}

export function OPTIONS(req:Request){return new Response(null,{status:nativeOriginEnabled(req.headers.get('origin'),{ENABLE_ANDROID_API:process.env.ENABLE_ANDROID_API,ENABLE_IOS_API:process.env.ENABLE_IOS_API})?204:403});}
