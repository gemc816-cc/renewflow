import zh from '../messages/zh-TW.json' with {type:'json'};
import en from '../messages/en.json' with {type:'json'};
import ja from '../messages/ja.json' with {type:'json'};
import ko from '../messages/ko.json' with {type:'json'};
import th from '../messages/th.json' with {type:'json'};
import id from '../messages/id.json' with {type:'json'};
import es from '../messages/es.json' with {type:'json'};
import pt from '../messages/pt.json' with {type:'json'};
import vi from '../messages/vi.json' with {type:'json'};
export const LOCALES=['zh-TW','en','ja','ko','th','id','es','pt','vi'] as const;
export type Locale=typeof LOCALES[number];
export type Translator=(key:string,vars?:Record<string,string|number>)=>string;
export const LOCALE_STORAGE='renewflow.locale.v1';
export const localeNames:Record<Locale,string>={'zh-TW':'繁體中文',en:'English',ja:'日本語',ko:'한국어',th:'ไทย',id:'Bahasa Indonesia',es:'Español',pt:'Português',vi:'Tiếng Việt'};
export const messages:Record<Locale,Record<string,string>>={'zh-TW':zh,en,ja,ko,th,id,es,pt,vi};
export function isLocale(value:unknown):value is Locale{return typeof value==='string'&&(LOCALES as readonly string[]).includes(value);}
export function detectLocale(preferences:readonly string[]=[]):Locale{
 for(const item of preferences){const tag=item.trim().toLowerCase().replaceAll('_','-');if(tag==='zh-tw'||tag==='zh-hant'||tag.startsWith('zh-hant-')||tag==='zh-hk'||tag==='zh-mo'||tag==='zh')return 'zh-TW';
 const base=tag.split('-')[0];if(base!=='zh'&&isLocale(base))return base;}
 return 'zh-TW';
}
export function translator(locale:Locale):Translator{return(key,vars={})=>{
 const value=messages[locale][key]??zh[key as keyof typeof zh]??key;
 return value.replace(/\{([A-Za-z0-9_]+)\}/g,(_,k)=>String(vars[k]??'{'+k+'}'));
};}
export function formatDateOnly(value:string,locale:Locale,monthOnly=false){
 const d=new Date(value.length===7?value+'-01T00:00:00Z':value+'T00:00:00Z');
 if(Number.isNaN(d.getTime()))return value;
 return new Intl.DateTimeFormat(locale,{timeZone:'UTC',calendar:'gregory',year:'numeric',month:monthOnly?'long':'short',...(monthOnly?{}:{day:'numeric'})}).format(d);
}
export function formatTimestamp(value:string|number,locale:Locale,zone?:string){
 const d=new Date(value);if(Number.isNaN(d.getTime()))return String(value);
 return new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short',...(zone?{timeZone:zone}:{}),calendar:'gregory'}).format(d);
}
export function parseAmountInput(value:string|number,locale:Locale):string{
 const raw=String(value).trim().normalize('NFKC');const decimal=new Intl.NumberFormat(locale).formatToParts(1.1).find(x=>x.type==='decimal')?.value??'.';
 const normalized=decimal!=='.'?raw.replace(decimal,'.'):raw;
 if(!/^\d{1,16}(\.\d{1,4})?$/.test(normalized))throw Error('invalidAmount');return normalized;
}
export function formatMoney(amount:string|number,currency:string,locale:Locale){
 try{return new Intl.NumberFormat(locale,{style:'currency',currency,currencyDisplay:'code',maximumFractionDigits:4}).format(amount as number);}catch{return currency+' '+amount;}
}
export function currencyName(code:string,locale:Locale,fallback:string){try{const name=new Intl.DisplayNames([locale],{type:'currency'}).of(code);return name&&name!==code?name:fallback;}catch{return fallback;}}
export function regionName(code:string,locale:Locale){try{return new Intl.DisplayNames([locale],{type:'region'}).of(code)??code;}catch{return code;}}
const typeKeys:Record<string,string>={apple_balance:'appleBalance',google_balance:'googleBalance',mobile_billing:'carrier',bank_transfer:'transfer',direct_debit:'directDebit',gift_card:'giftCard',regional_wallet:'regionalWallet',other:'other'};
export function paymentTypeLabel(code:string,label:string|undefined,t:Translator){return typeKeys[code]?t(typeKeys[code]):label??code;}
export function errorText(error:unknown,t:Translator){
 const s=String(error??'').replace(/^Error:\s*/,'');
 if(Object.prototype.hasOwnProperty.call(zh,s))return t(s);
 if(/conflict|already registered|duplicate/i.test(s))return t('errorConflict');
 if(/unauthorized|invalid login|jwt|session|email not confirmed|password/i.test(s))return t('errorAuth');
 if(/fetch|network|offline|connection/i.test(s))return t('errorNetwork');
 return t('errorGeneric');
}
export function reminderTemplate(locale:Locale,offset:number){const t=translator(locale);return {title:t(offset===0?'todayReminder':'tomorrowReminder'),body:t('reminderBody'),lang:locale};}
export const statusKeys:Record<string,string>={active:'active',trial:'trial',payment_failed:'paymentFailed',paused:'paused',non_renewing:'nonRenewing',expired:'expired',deleted:'deleted',confirmed:'confirmed',failed:'failed',pending:'pending',refunded:'refunded',succeeded:'succeeded',unknown:'unknown',created:'created',updated:'updated',payment_order:'paymentOrder'};
