import {currencyName,regionName,type Locale} from './i18n.ts';
export type Currency={code:string;name_en:string;name_zh:string;countries:string[];country_names:string[];pin_order:number|null;minor_units:number|null;active:boolean};
const normalize=(s:string)=>s.normalize('NFKC').toLocaleLowerCase().trim();
export const PINNED=['NGN','TRY','PHP','IDR','INR','TWD','CNY','HKD','MYR','SGD'] as const;
export function searchCurrencies(items:Currency[],q='',locale:Locale='zh-TW'):Currency[]{
  const term=normalize(q);
  return items.filter(x=>x.active && normalize([x.code,x.name_en,x.name_zh,...x.countries,...x.country_names,currencyName(x.code,locale,x.name_en),...x.countries.map(c=>regionName(c,locale))].join(' ')).includes(term))
    .sort((a,b)=>(a.pin_order??999)-(b.pin_order??999)||a.code.localeCompare(b.code));
}
export function orderPayments(primary:string|null, backup:string[]):string[]{
  const ids=[...(primary?[primary]:[]),...backup];
  if(!primary&&backup.length) throw Error('Primary required');
  if(new Set(ids).size!==ids.length) throw Error('Duplicate payment method');
  return ids;
}
