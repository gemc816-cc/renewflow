import {timingSafeEqual} from 'node:crypto';
import webpush from 'web-push';
import {admin,unwrap,json} from '../../../../lib/server';
import {isLocale,reminderTemplate} from '../../../../lib/i18n';
import {pushEndpointAllowed} from '../../../../lib/platform';
export const runtime='nodejs';
export const maxDuration=60;
export const dynamic='force-dynamic';
function authorized(req:Request){const wanted=process.env.CRON_SECRET;if(!wanted)return false;const a=Buffer.from(req.headers.get('authorization')??''),b=Buffer.from('Bearer '+wanted);return a.length===b.length&&timingSafeEqual(a,b);}
export async function POST(req:Request){
 if(!authorized(req))return json({error:'Unauthorized'},401);
 const db=admin();const jobs=unwrap(await db.rpc('claim_reminders',{p_limit:10}));
 if(!Array.isArray(jobs))return json({error:'Reminder claim did not return an array'},500);
 for(const job of jobs){
  const finish=async(state:string,error?:string)=>unwrap(await db.from('reminders').update({state,last_error:error??null,sent_at:state==='sent'?new Date().toISOString():null}).eq('id',job.id).eq('claim_token',job.claim_token).eq('state','processing'));
  try{
   const current=unwrap(await db.from('subscriptions').select('id,next_renewal_date,auto_renew,status').eq('id',job.subscription_id).single());
   if(!current||!current.auto_renew||current.next_renewal_date!==job.cycle_date){await finish('cancelled');continue;}
   const profile=unwrap(await db.from('profiles').select('locale,channels').eq('user_id',job.user_id).single());
   if(!profile||!Array.isArray(profile.channels)||!profile.channels.includes(job.channel)){await finish('cancelled');continue;}
   if(job.channel==='in_app'){await finish('sent');continue;}
   const message={...reminderTemplate(isLocale(profile.locale)?profile.locale:'zh-TW',job.offset_days),url:'/?view=subscriptions',tag:job.id};
   const sendTarget=async(key:string,send:()=>Promise<void>)=>{
    const row=await db.from('notification_deliveries').insert({user_id:job.user_id,reminder_id:job.id,target_key:key}).select('id').single();
    if(row.error){if(row.error.code==='23505')return false;throw Error(row.error.message);}
    if(!row.data)throw Error('Delivery insert returned no row');
    const deliveryId=row.data.id;
    try{await send();unwrap(await db.from('notification_deliveries').update({state:'sent',sent_at:new Date().toISOString()}).eq('id',deliveryId));return true;}
    catch{await db.from('notification_deliveries').update({state:'unknown',last_error:'Delivery failed or uncertain; do not retry blindly'}).eq('id',deliveryId);return false;}
   };
   if(job.channel==='email'){
    const user=await db.auth.admin.getUserById(job.user_id);if(user.error||!user.data.user?.email||!user.data.user.email_confirmed_at){await finish('failed','Verified email required');continue;}
    if(!process.env.RESEND_API_KEY||!process.env.EMAIL_FROM){await finish('failed','Email provider unavailable');continue;}
    const recipient=user.data.user.email;
    const ok=await sendTarget('email',async()=>{
     const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':job.id},body:JSON.stringify({from:process.env.EMAIL_FROM,to:[recipient],subject:message.title,text:message.body}),signal:AbortSignal.timeout(7000)});
     if(!r.ok)throw Error('Email provider rejected');
    });await finish(ok?'sent':'unknown');
   }else{
    if(!process.env.VAPID_PRIVATE_KEY||!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY||!process.env.VAPID_SUBJECT){await finish('failed','Push unavailable');continue;}
    webpush.setVapidDetails(process.env.VAPID_SUBJECT,process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,process.env.VAPID_PRIVATE_KEY);
    const devices=unwrap(await db.from('push_subscriptions').select('*').eq('user_id',job.user_id).eq('active',true));
    if(!devices||!devices.length){await finish('failed','No registered device');continue;}
    const results=await Promise.all(devices.map(d=>sendTarget(d.id,async()=>{
     if(!pushEndpointAllowed(d.endpoint))throw Error('Invalid endpoint');
     try{await webpush.sendNotification({endpoint:d.endpoint,keys:{p256dh:d.p256dh,auth:d.auth_secret}},JSON.stringify(message),{TTL:3600,timeout:7000,topic:job.id.replaceAll('-','').slice(0,32)});}
     catch(e:any){if([404,410].includes(e.statusCode))await db.from('push_subscriptions').update({active:false}).eq('id',d.id);throw e;}
    })));
    await finish(results.every(Boolean)?'sent':'unknown');
   }
  }catch{await finish('unknown','Unexpected delivery error; reconcile before retry').catch(()=>{});}
 }
 return json({claimed:jobs.length});
}
