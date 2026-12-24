const key='renewflow.offline.v1',localeKey='renewflow.locale.v1',pendingKey=localeKey+'.pending';
const names={'zh-TW':'繁體中文',en:'English',ja:'日本語',ko:'한국어',th:'ไทย',id:'Bahasa Indonesia',es:'Español',pt:'Português',vi:'Tiếng Việt'};
const dictionaries=window.RENEWFLOW_MESSAGES;
function detected(){const saved=localStorage.getItem(localeKey);if(saved&&names[saved])return saved;for(const tag of navigator.languages||[]){const norm=tag.toLowerCase().replaceAll('_','-');const base=norm.split('-')[0];if(['zh','zh-tw','zh-hant','zh-hk','zh-mo'].includes(norm)||norm.startsWith('zh-hant-'))return 'zh-TW';if(base!=='zh'&&names[base])return base;}return 'zh-TW';}
let locale=detected();
const t=(k,vars={})=>(dictionaries[locale]?.[k]||dictionaries['zh-TW'][k]||k).replace(/\{(\w+)\}/g,(_,key)=>vars[key]??'{'+key+'}');
const status={active:'active',trial:'trial',payment_failed:'paymentFailed',paused:'paused',non_renewing:'nonRenewing',expired:'expired',deleted:'deleted'};
const select=document.querySelector('#locale');for(const [code,name] of Object.entries(names)){const o=document.createElement('option');o.value=code;o.lang=code;o.textContent=name;select.append(o);}
select.addEventListener('change',()=>{locale=select.value;localStorage.setItem(localeKey,locale);localStorage.setItem(pendingKey,locale);render();});
function render(){
 document.documentElement.lang=locale;document.title=t('appName')+' · '+t('offlineTitle');select.value=locale;
 for(const [id,label] of Object.entries({appName:'appName',localeLabel:'language',description:'offlineReadOnly',clear:'clearOffline',reconnect:'reconnect'}))document.querySelector('#'+id).textContent=t(label);
 const target=document.querySelector('#rows');target.replaceChildren();let s;try{s=JSON.parse(localStorage.getItem(key)||'null');}catch{}
 document.querySelector('#time').textContent=s?t('lastSync',{date:new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short'}).format(new Date(s.at))}):t('offlineEmpty');
 if(s&&Array.isArray(s.rows))for(const row of s.rows){const a=document.createElement('article');const h=document.createElement('strong');h.textContent=row.name||t('subscriptions');const p=document.createElement('p');let amount=row.currency+' '+row.amount;try{amount=new Intl.NumberFormat(locale,{style:'currency',currency:row.currency,currencyDisplay:'code',maximumFractionDigits:4}).format(row.amount);}catch{}
 const date=new Intl.DateTimeFormat(locale,{dateStyle:'medium',calendar:'gregory',timeZone:'UTC'}).format(new Date(row.date+'T00:00:00Z'));p.textContent=date+' · '+amount+' · '+t(status[row.status]||row.status);a.append(h,p);target.append(a);}
}
document.querySelector('#clear').addEventListener('click',()=>{localStorage.removeItem(key);render();});render();
