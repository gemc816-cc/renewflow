'use client';
import {isNative} from '../lib/native-platform';
import {useEffect,useState} from 'react';
import {useI18n} from './I18nProvider';
import {errorText} from '../lib/i18n';
export function PwaControls({api,localMode=false}:{api:(r:string,b?:any)=>Promise<any>;localMode?:boolean}){
 const {t}=useI18n();
 const [ios,setIos]=useState(false),[standalone,setStandalone]=useState(false);
 const [install,setInstall]=useState<any>(null);const [message,setMessage]=useState('');
 useEffect(()=>{setIos(/iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1));setStandalone(window.matchMedia('(display-mode: standalone)').matches||Boolean((navigator as Navigator & {standalone?:boolean}).standalone));if(!isNative()&&'serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});const handler=(e:Event)=>{e.preventDefault();setInstall(e);};window.addEventListener('beforeinstallprompt',handler);return()=>window.removeEventListener('beforeinstallprompt',handler);},[]);
 async function enable(){try{
 if(!('serviceWorker'in navigator)||!('PushManager'in window))throw Error('pushUnsupported');
 const permission=await Notification.requestPermission();if(permission!=='granted')throw Error('notificationDenied');
 const reg=await navigator.serviceWorker.ready;const key=process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;if(!key)throw Error('vapidMissing');
 const base=key.replace(/-/g,'+').replace(/_/g,'/');const bytes=Uint8Array.from(atob(base+'='.repeat((4-base.length%4)%4)),c=>c.charCodeAt(0));
 const sub=await reg.pushManager.getSubscription()??await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
 await api('push',sub.toJSON());setMessage('pushRegistered');
 }catch(e){setMessage(String(e));}}
 async function disable(){try{const reg=await navigator.serviceWorker.ready;const s=await reg.pushManager.getSubscription();if(s){await api('push-disable',{endpoint:s.endpoint});await s.unsubscribe();}setMessage('pushDisabled');}catch(e){setMessage(String(e));}}
 if(isNative())return <section className="panel"><h2>{t('installNotifications')}</h2><p>{t('pushUnsupported')}</p><p>{t('localNotifications')}</p></section>;
 return <section className="panel"><h2>{t('installNotifications')}</h2><p>{t('installInstructions')}</p>{ios&&<><p>{t('iosInstallGuide')}</p><p>{t('iosPushGuide')}</p></>}{install&&<button onClick={async()=>{await install.prompt();setInstall(null);}}>{t('installApp')}</button>}{localMode?<p className="muted">{t('localNotifications')}</p>:<div className="actions"><button disabled={ios&&!standalone} onClick={enable}>{t('enablePush')}</button><button className="secondary" onClick={disable}>{t('disablePush')}</button></div>}<p role="status">{message&&errorText(message,t)}</p></section>;
}
