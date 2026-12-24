'use client';
import {useEffect} from 'react';
import {useI18n} from '../../../components/I18nProvider';
export default function AndroidEmailChange(){
 const {t}=useI18n();
 useEffect(()=>{history.replaceState(null,'',location.pathname);},[]);
 // The browser may receive an implicit token from GoTrue. Never forward it into a custom scheme.
 // Do not claim confirmation succeeded: the app re-fetches current authenticated user status.
 return <main className="login"><section className="panel form"><h1>Renewflow</h1><p>{t('profileEmailExplain')}</p><a className="linkbutton" href="com.renewflow.app://auth/email-change">{t('myProfile')} · Renewflow</a><a href="/login">{t('authBackLogin')}</a></section></main>;
}
