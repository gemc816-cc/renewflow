'use client';
import {useEffect,useState} from 'react';
import {LOCAL_KEY} from '../lib/local-store';
import {prepareMigration,migrationCount,clearMigratedLocal,type MigrationReport} from '../lib/migration';
import {useI18n} from './I18nProvider';
import {CloudRequestError} from '../lib/cloud-sync';
import {errorText} from '../lib/i18n';
type Api=(name:string,body?:any)=>Promise<any>;
export function CloudSettings({api,refresh,onLocal}:{api:Api;refresh:()=>void;onLocal:()=>void}){
 const {t}=useI18n();const [raw,R]=useState<string|null>(null),[prefs,P]=useState(false),[clear,C]=useState(false),[busy,B]=useState(false),[report,S]=useState<MigrationReport|null>(null),[err,E]=useState('');
 useEffect(()=>{try{R(localStorage.getItem(LOCAL_KEY));}catch{E('localStorageError');}},[]);
 async function migrate(){
  if(!raw||busy)return;B(true);E('');S(null);let count=0;
  try{const payload=prepareMigration(raw,prefs);count=migrationCount(payload);const result:MigrationReport=await api('migrate',payload);
   if(result.failed!==0||result.imported+result.skipped!==count)throw Error('errorGeneric');
   S(result);if(clear){if(Object.keys(JSON.parse(raw).icons??{}).length||JSON.parse(raw).profile?.avatar_data)E('migrationIconsKept');else if(clearMigratedLocal(localStorage,raw,result,count))R(null);else E('migrationLocalChanged');}refresh();
  }catch(e){if(e instanceof CloudRequestError&&[400,401,403,409,413].includes(e.status)){E(errorText(e,t));S({imported:0,skipped:0,failed:count});}else{E('migrationUnknown');}}finally{B(false);}
 }
 return <><section className="panel form"><h2>{t('cloudMigration')}</h2><p>{t('migrationExplain')}</p>{raw?<><label className="check"><input type="checkbox" checked={prefs} onChange={e=>P(e.target.checked)}/>{t('migrationPrefs')}</label><label className="check"><input type="checkbox" checked={clear} onChange={e=>C(e.target.checked)}/>{t('migrationClear')}</label><button disabled={busy} onClick={migrate}>{t('migrationStart')}</button></>:<p>{t('migrationNoData')}</p>}
 {report&&<p role="status">{t('migrationReport',{imported:report.imported,skipped:report.skipped,failed:report.failed})}</p>}
 <button className="secondary" type="button" onClick={onLocal}>{t('authUseLocal')}</button></section>
{err&&<p role="alert" className="error">{t(err)}</p>}</>;
}
