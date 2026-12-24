'use client';
import {createContext,useContext,useEffect,useMemo,useState} from 'react';
import {detectLocale,isLocale,localeNames,LOCALES,LOCALE_STORAGE,translator,type Locale,type Translator} from '../lib/i18n';
type Context={locale:Locale;t:Translator;setLocale:(value:Locale)=>void};
const I18n=createContext<Context>({locale:'zh-TW',t:translator('zh-TW'),setLocale:()=>{}});
export function getDeviceLocale():Locale{
 if(typeof window==='undefined')return 'zh-TW';
 try{const stored=localStorage.getItem(LOCALE_STORAGE);if(isLocale(stored))return stored;}catch{}
 return detectLocale(navigator.languages?.length?navigator.languages:[navigator.language]);
}
export const PENDING_LOCALE=LOCALE_STORAGE+".pending";
export function getPendingLocale():Locale|null{try{const v=localStorage.getItem(PENDING_LOCALE);return isLocale(v)?v:null;}catch{return null;}}
export function markPendingLocale(locale:Locale){try{localStorage.setItem(PENDING_LOCALE,locale);}catch{}}
export function clearPendingLocale(locale:Locale){try{if(localStorage.getItem(PENDING_LOCALE)===locale)localStorage.removeItem(PENDING_LOCALE);}catch{}}
export function I18nProvider({children}:{children:React.ReactNode}){
 const [locale,change]=useState<Locale>('zh-TW');
 function setLocale(value:Locale){change(value);try{localStorage.setItem(LOCALE_STORAGE,value);}catch{}}
 useEffect(()=>{setLocale(getDeviceLocale());const sync=(e:StorageEvent)=>{if(e.key===LOCALE_STORAGE&&isLocale(e.newValue))change(e.newValue);};window.addEventListener('storage',sync);return()=>window.removeEventListener('storage',sync);},[]);
 const t=useMemo(()=>translator(locale),[locale]);
 useEffect(()=>{document.documentElement.lang=locale;document.title=t('appName')+' · '+t('appDescription');},[locale,t]);
 return <I18n.Provider value={{locale,t,setLocale}}>{children}</I18n.Provider>;
}
export const useI18n=()=>useContext(I18n);
export function LanguageSwitcher({onChange}:{onChange?:(locale:Locale)=>void|Promise<void>}){
 const {locale,t,setLocale}=useI18n();
 return <label className="field language-control"><span>{t('language')}</span><select value={locale} onChange={e=>{const next=e.target.value;if(isLocale(next)){setLocale(next);void onChange?.(next);}}}>{LOCALES.map(l=><option value={l} key={l} lang={l}>{localeNames[l]}</option>)}</select></label>;
}
