import 'server-only';
import {nativeOriginEnabled} from './native-origin';
import sharp from 'sharp';
import {z} from 'zod';
import type {SupabaseClient,User} from '@supabase/supabase-js';
import {admin,publicServerClient,unwrap,json} from './server';
import {profileSchema,usernameNormalize,usernameValid,validateAvatarBytes,AVATAR_SIZE,AVATAR_LIMIT,emailChangeValid,deleteConfirmed} from './profile';
import {passwordValid,authErrorKey} from './auth-flow';
const pw=z.string().min(1).max(128);
export function accountInfo(user:User){
 const providers=user.app_metadata?.providers??[user.app_metadata?.provider??'email'];
 return {email:user.email??null,pending_email:user.new_email??null,verified:Boolean(user.email_confirmed_at),created_at:user.created_at,last_sign_in_at:user.last_sign_in_at??null,providers,has_password:providers.includes('email'),mfa_enabled:(user.factors??[]).some(f=>f.status==='verified')};
}
function friendly(e:unknown){const key=authErrorKey(e);return Error(key==='authEmailExists'?'profileEmailUnavailable':key);}
async function rate(user:User,action:string,max=5,seconds=900){if(!unwrap(await admin().rpc('profile_rate_check',{p_user:user.id,p_action:action,p_max:max,p_seconds:seconds})))throw Error('authRateLimit');}
async function audit(user:User,event:string){const r=await admin().rpc('record_profile_security',{p_user:user.id,p_event:event});return !r.error;}
async function reauth(user:User,password:string){
 if(!accountInfo(user).has_password||!user.email)throw Error('profileNoPassword');
 if(accountInfo(user).mfa_enabled)throw Error('profileMfaManaged');
 const client=publicServerClient();const response=await client.auth.signInWithPassword({email:user.email,password});
 if(response.error||response.data.user?.id!==user.id||!response.data.session)throw Error('authInvalid');
 return client;
}
export async function clearUserStorage(userId:string,bucketName:string){
 const bucket=admin().storage.from(bucketName);let remaining=10000;
 async function erase(prefix:string,depth=0):Promise<void>{
  if(depth>12)throw Error('errorGeneric');const paths:string[]=[],folders:string[]=[];
  for(let offset=0;;offset+=100){const files=unwrap(await bucket.list(prefix,{limit:100,offset,sortBy:{column:'name',order:'asc'}}));if(!files?.length)break;remaining-=files.length;if(remaining<0)throw Error('errorGeneric');for(const item of files){const path=prefix+'/'+item.name;if(item.id)paths.push(path);else folders.push(path);}if(files.length<100)break;}
  for(const folder of folders)await erase(folder,depth+1);for(let i=0;i<paths.length;i+=100)unwrap(await bucket.remove(paths.slice(i,i+100)));
 }
 await erase(userId);
}
export async function profileExport(db:SupabaseClient,user:User){
 const tables=['profiles','institutions','services','billing_accounts','payment_methods','subscriptions','subscription_payments','transactions','payment_attempts','subscription_history','reminders','profile_security_events','local_import_receipts'] as const;
 const data:Record<string,unknown>={schema_version:1,exported_at:new Date().toISOString(),account:accountInfo(user),user_id:user.id};
 for(const table of tables){const out:unknown[]=[];for(let start=0;;start+=500){const order=table==='profiles'?'user_id':table==='subscription_payments'?'subscription_id':table==='local_import_receipts'?'kind':'id';let q=db.from(table).select('*').eq('user_id',user.id).order(order);
 if(table==='subscription_payments')q=q.order('priority');if(table==='local_import_receipts')q=q.order('source_key');
 const batch=unwrap(await q.range(start,start+499));if(!Array.isArray(batch))throw Error('errorGeneric');out.push(...batch);if(batch.length<500)break;if(out.length>=50000)throw Error('profileExportLimit');}data[table]=out;}
 const profiles=data.profiles as {avatar_path?:string|null}[];const path=profiles[0]?.avatar_path;
 if(path){const r=await db.storage.from('avatars').download(path);if(!r.error&&r.data&&r.data.size<=AVATAR_LIMIT)data.avatar_data='data:image/jpeg;base64,'+Buffer.from(await r.data.arrayBuffer()).toString('base64');else data.avatar_export_warning=true;}
 return json(data);
}
export async function avatarUpload(req:Request,db:SupabaseClient,user:User){
 if(Number(req.headers.get('content-length')??0)>AVATAR_LIMIT+16000)throw Error('profileAvatarFile');
 const fd=await req.formData(),file=fd.get('file');if(!(file instanceof File)||file.type!=='image/jpeg'||file.size>AVATAR_LIMIT)throw Error('profileAvatarFile');
 const bytes=new Uint8Array(await file.arrayBuffer());if(!validateAvatarBytes(bytes))throw Error('profileAvatarFile');
 const image=sharp(bytes,{limitInputPixels:AVATAR_SIZE*AVATAR_SIZE,failOn:'error'});const meta=await image.metadata();if(meta.format!=='jpeg'||meta.width!==AVATAR_SIZE||meta.height!==AVATAR_SIZE)throw Error('profileAvatarFile');
 const cleaned=await image.jpeg({quality:84}).toBuffer();if(cleaned.length>AVATAR_LIMIT)throw Error('profileAvatarFile');
 const old=unwrap(await db.from('profiles').select('avatar_path').eq('user_id',user.id).single());if(!old)throw Error('errorGeneric');
 const path=user.id+'/'+crypto.randomUUID()+'.jpg',bucket=db.storage.from('avatars');unwrap(await bucket.upload(path,cleaned,{contentType:'image/jpeg',upsert:false}));
 const result=await db.rpc('set_profile_avatar',{p_path:path,p_expected:old.avatar_path});if(result.error){const current=await db.from('profiles').select('avatar_path').eq('user_id',user.id).maybeSingle();if(!current.error&&current.data?.avatar_path!==path)await bucket.remove([path]);throw Error(result.error.message);}
 const cleanup=old.avatar_path?await bucket.remove([old.avatar_path]):null;return json({profile:result.data,cleanup_pending:Boolean(cleanup?.error)});
}
export const profileActions=new Set(['profile-save','username-available','avatar-url','avatar-remove','email-change','email-resend','email-cancel','password-change','sessions-revoke','delete-account']);
export async function profileAction(resource:string,raw:unknown,req:Request,db:SupabaseClient,user:User):Promise<Response>{
 if(resource==='profile-save'){const p=profileSchema.safeParse(raw);if(!p.success)throw Error(p.error.issues[0]?.message??'errorGeneric');return json(unwrap(await db.rpc('save_profile',{p_name:p.data.display_name,p_username:p.data.username,p_bio:p.data.bio})));}
 if(resource==='username-available'){const {username}=z.object({username:z.string().max(60)}).parse(raw);return json({available:usernameValid(usernameNormalize(username))&&unwrap(await db.rpc('username_available',{p_username:usernameNormalize(username)}))});}
 if(resource==='avatar-url'){const {path}=z.object({path:z.string().startsWith(user.id+'/')}).parse(raw);return json(unwrap(await db.storage.from('avatars').createSignedUrl(path,900)));}
 if(resource==='avatar-remove'){const old=unwrap(await db.from('profiles').select('avatar_path').eq('user_id',user.id).single());if(!old)throw Error('errorGeneric');
 const saved=unwrap(await db.rpc('set_profile_avatar',{p_path:null,p_expected:old.avatar_path}));const cleanup=old.avatar_path?await db.storage.from('avatars').remove([old.avatar_path]):null;return json({profile:saved,cleanup_pending:Boolean(cleanup?.error)});}
 const {password}=z.object({password:pw}).parse(raw);await rate(user,resource);
 const auth=await reauth(user,password);try{
  if(resource==='email-change'){
   const {email}=z.object({email:z.string().max(254)}).parse(raw);if(!emailChangeValid(email,user.email??''))throw Error('profileBadEmail');
   const result=await auth.auth.updateUser({email:email.trim().toLowerCase()},{emailRedirectTo:new URL(nativeOriginEnabled(req.headers.get('origin'),{ENABLE_ANDROID_API:process.env.ENABLE_ANDROID_API,ENABLE_IOS_API:process.env.ENABLE_IOS_API})?'/auth/android-email-change':'/auth/email-change',req.url).toString()});if(result.error)throw friendly(result.error);
   return json({ok:true,pending_email:result.data.user?.new_email??email.trim().toLowerCase(),audit_ok:await audit(user,'email_requested')});
  }
  if(resource==='email-resend'){
   if(!user.new_email)throw Error('profileNoPending');const result=await auth.auth.resend({type:'email_change',email:user.new_email,options:{emailRedirectTo:new URL(nativeOriginEnabled(req.headers.get('origin'),{ENABLE_ANDROID_API:process.env.ENABLE_ANDROID_API,ENABLE_IOS_API:process.env.ENABLE_IOS_API})?'/auth/android-email-change':'/auth/email-change',req.url).toString()}});if(result.error)throw friendly(result.error);return json({ok:true,audit_ok:await audit(user,'email_resent')});
  }
  if(resource==='email-cancel'){
   if(!user.new_email)throw Error('profileNoPending');
   if(!unwrap(await admin().rpc('cancel_pending_email',{p_user:user.id,p_expected:user.new_email})))throw Error('profileNoPending');
   return json({ok:true,audit_ok:await audit(user,'email_cancelled')});
  }
  if(resource==='password-change'){
   const b=z.object({new_password:z.string(),revoke_others:z.boolean()}).parse(raw);if(!passwordValid(b.new_password))throw Error('authWeak');if(b.new_password===password)throw Error('profileSamePassword');
   const result=await auth.auth.updateUser({password:b.new_password,current_password:password});if(result.error)throw friendly(result.error);
   const audit_ok=await audit(user,'password_changed');let revoke_ok=true;
   if(b.revoke_others){const token=req.headers.get('authorization')?.slice(7)??'';const r=await admin().auth.admin.signOut(token,'others');revoke_ok=!r.error;if(revoke_ok)await audit(user,'sessions_revoked');}
   return json({ok:true,audit_ok,revoke_ok});
  }
  if(resource==='sessions-revoke'){
   const token=req.headers.get('authorization')?.slice(7)??'';const r=await admin().auth.admin.signOut(token,'others');if(r.error)throw friendly(r.error);return json({ok:true,audit_ok:await audit(user,'sessions_revoked')});
  }
  if(resource==='delete-account'){
   const b=z.object({confirmation:z.string().max(30),confirm:z.literal(true)}).parse(raw);const p=unwrap(await db.from('profiles').select('username').eq('user_id',user.id).single());
   if(!p||!deleteConfirmed(b.confirmation,p.username))throw Error('profileDeleteType');
   await clearUserStorage(user.id,'avatars');await clearUserStorage(user.id,'custom-icons');
   const r=await admin().auth.admin.deleteUser(user.id);if(r.error)throw friendly(r.error);return json({ok:true});
  }
  throw Error('errorGeneric');
 }finally{await auth.auth.signOut({scope:'local'}).catch(()=>{});}
}
