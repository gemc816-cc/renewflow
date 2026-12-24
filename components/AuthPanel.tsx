'use client';
import {useState} from 'react';
import type {SupabaseClient} from '@supabase/supabase-js';
import {isNative} from '../lib/native-platform';
import {authErrorKey,authRedirect,passwordValid} from '../lib/auth-flow';
import {useI18n,LanguageSwitcher} from './I18nProvider';
import type {Locale} from '../lib/i18n';
type Mode='login'|'signup'|'forgot'|'verify'|'recovery';
export function AuthPanel({client,recovery,recoveryReady,initialError,onLanguage,onLocal,onResetDone}:{client:SupabaseClient;recovery:boolean;recoveryReady:boolean;initialError:string;onLanguage:(l:Locale)=>Promise<void>;onLocal:()=>void;onResetDone:()=>Promise<void>}){
 const {t}=useI18n();const [mode,M]=useState<Mode>('login'),[email,E]=useState(''),[password,P]=useState(''),[repeat,R]=useState(''),[info,I]=useState(''),[err,X]=useState(''),[busy,B]=useState(false),[last,L]=useState(0);
 const view=recovery?'recovery':mode;
 function go(next:Mode){M(next);I('');X('');P('');R('');}
 async function run(action:Mode|'resend'){
  if(busy||Date.now()-last<1500)return;B(true);L(Date.now());X('');I('');
  try{
   if(['signup','recovery'].includes(action)){if(!passwordValid(password))throw Error('authWeak');if(password!==repeat)throw Error('authMismatch');}
   if(action==='login'){const r=await client.auth.signInWithPassword({email:email.trim(),password});if(r.error)throw r.error;}
   if(isNative()&&['signup','forgot','resend'].includes(action)&&(!globalThis.crypto?.subtle||!globalThis.crypto?.getRandomValues)){throw new Error('nativePkceUnavailable');}
   if(action==='signup'){const r=await client.auth.signUp({email:email.trim(),password,options:{emailRedirectTo:(isNative()?'com.renewflow.app://auth/verify':authRedirect(location.origin,'verify'))}});if(r.error)throw r.error;go('verify');I('authCheckEmail');}
   if(action==='forgot'){const r=await client.auth.resetPasswordForEmail(email.trim(),{redirectTo:(isNative()?'com.renewflow.app://auth/recovery':authRedirect(location.origin,'recovery'))});if(r.error)throw r.error;I('authResetSent');}
   if(action==='resend'){const r=await client.auth.resend({type:'signup',email:email.trim(),options:{emailRedirectTo:(isNative()?'com.renewflow.app://auth/verify':authRedirect(location.origin,'verify'))}});if(r.error)throw r.error;I('authCheckEmail');}
   if(action==='recovery'){if(!recoveryReady)throw Error('authExpired');const r=await client.auth.updateUser({password});if(r.error)throw r.error;await onResetDone();}
  }catch(e){const message=e instanceof Error?e.message:'';const key=['authWeak','authMismatch','authExpired','nativePkceUnavailable'].includes(message)?message:authErrorKey(e);X(key);if(key==='authUnverified')M('verify');}finally{B(false);}
 }
 const newPassword=view==='signup'||view==='recovery';
 return <main className="login"><form className="panel form" onSubmit={e=>{e.preventDefault();void run(view==='verify'?'resend':view);}}>
  <LanguageSwitcher onChange={onLanguage}/><img width="60" src="/icon-192.png" alt=""/><h1>{t('appName')}</h1>
  <h2>{t(view==='login'?'signIn':view==='signup'?'createAccount':view==='forgot'?'authForgot':view==='verify'?'authVerify':'authNewPassword')}</h2>
  {view==='verify'&&<p>{t('authUnverified')}</p>}
  {view==='recovery'&&!recoveryReady?<><p role="alert">{t('authExpired')}</p><button type="button" onClick={onResetDone}>{t('authBackLogin')}</button></>:<>
   {view!=='recovery'&&<label className="field">{t('email')}<input type="email" required autoComplete="email" value={email} onChange={e=>E(e.target.value)}/></label>}
   {['login','signup','recovery'].includes(view)&&<label className="field">{t('password')}<input type="password" required maxLength={128} autoComplete={newPassword?'new-password':'current-password'} value={password} onChange={e=>P(e.target.value)}/></label>}
   {newPassword&&<><p className="muted">{t('authPasswordRules')}</p><label className="field">{t('authRepeat')}<input type="password" required maxLength={128} autoComplete="new-password" value={repeat} onChange={e=>R(e.target.value)}/></label></>}
   <button disabled={busy}>{t(view==='login'?'signIn':view==='signup'?'createAccount':view==='forgot'?'authSendReset':view==='verify'?'authResend':'authSavePassword')}</button>
  </>}
  {info&&<p role="status">{t(info)}</p>}{(err||initialError)&&<p role="alert" className="error">{t(err||initialError)}</p>}
  {view==='login'?<><button type="button" className="secondary" onClick={()=>go('signup')}>{t('createAccount')}</button><button type="button" className="secondary" onClick={()=>go('forgot')}>{t('authForgot')}</button><button type="button" className="secondary" onClick={()=>go('verify')}>{t('authResend')}</button></>:view!=='recovery'&&<button type="button" className="secondary" onClick={()=>go('login')}>{t('authBackLogin')}</button>}
  <button type="button" className="secondary" onClick={onLocal}>{t('authUseLocal')}</button>
 </form></main>;
}
