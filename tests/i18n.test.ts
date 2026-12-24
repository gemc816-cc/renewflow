import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {LOCALES,messages,detectLocale,translator,formatDateOnly,formatMoney,parseAmountInput,reminderTemplate,isLocale,errorText} from '../lib/i18n.ts';
import {searchCurrencies} from '../lib/catalog.ts';
test('nine complete nonempty catalogs with identical interpolation variables',()=>{
 const keys=Object.keys(messages['zh-TW']).sort();assert.equal(LOCALES.length,9);assert.ok(keys.length>=210);
 for(const locale of LOCALES){
  assert.deepEqual(Object.keys(messages[locale]).sort(),keys);
  for(const k of keys){
   assert.ok(messages[locale][k].trim(),locale+' '+k);
   const params=(v:string)=>(v.match(/\{\w+\}/g)??[]).sort();
   assert.deepEqual(params(messages[locale][k]),params(messages['zh-TW'][k]),locale+' '+k);
  }
 }
});
test('locale normalization and fallback',()=>{
 for(const [input,expected] of [['en-US','en'],['ja-JP','ja'],['ko-KR','ko'],['th-TH','th'],['id-ID','id'],['es-MX','es'],['pt-BR','pt'],['vi-VN','vi'],['zh-Hant-TW','zh-TW'],['zh-HK','zh-TW'],['fr-FR','zh-TW']])assert.equal(detectLocale([input]),expected);
 assert.equal(detectLocale([]),'zh-TW');assert.equal(isLocale('zh-CN'),false);
});
test('all nine templates localize both reminder days and body',()=>{
 const d0=new Set<string>(),d1=new Set<string>();
 for(const lang of LOCALES){const a=reminderTemplate(lang,0),b=reminderTemplate(lang,1);assert.notEqual(a.title,b.title);assert.equal(a.lang,lang);assert.equal(a.body,translator(lang)('reminderBody'));d0.add(a.title);d1.add(b.title);}
 assert.equal(d0.size,9);assert.equal(d1.size,9);
});
test('dynamic UI interpolation and localized errors',()=>{
 for(const lang of LOCALES){const t=translator(lang);assert.ok(t('backup',{n:2}).includes('2'));assert.ok(t('confirmExplanation',{date:'2027-01-01'}).includes('2027-01-01'));assert.equal(errorText('Error: invalidAmount',t),t('invalidAmount'));assert.equal(errorText('revision conflict',t),t('errorConflict'));}
});
test('date and money depend on locale, canonical amount normalized',()=>{
 assert.notEqual(formatDateOnly('2027-01-31','en'),formatDateOnly('2027-01-31','ja'));
 assert.notEqual(formatMoney('1234.50','EUR','en'),formatMoney('1234.50','EUR','es'));
 assert.equal(parseAmountInput('1234,50','es'),'1234.50');assert.equal(parseAmountInput('1234.50','en'),'1234.50');assert.throws(()=>parseAmountInput('1,234.50','es'));assert.throws(()=>parseAmountInput('-3','zh-TW'));
});
test('currency search uses locale-specific names and country without losing pinned order',()=>{
 const rows=JSON.parse(fs.readFileSync(new URL('../seeds/currencies.json',import.meta.url),'utf8'));
 assert.equal(searchCurrencies(rows,'','vi')[0].code,'NGN');
 assert.ok(searchCurrencies(rows,'Việt Nam','vi').some(x=>x.code==='VND'));
 assert.ok(searchCurrencies(rows,'日本','ja').some(x=>x.code==='JPY'));
});
test('literal t() keys in major components exist in all catalogs',()=>{
 for(const path of ['../components/Renewflow.tsx','../components/PwaControls.tsx','../components/AuthPanel.tsx','../components/CloudSettings.tsx','../components/ProfilePage.tsx','../components/I18nProvider.tsx','../lib/i18n.ts']){
  const src=fs.readFileSync(new URL(path,import.meta.url),'utf8');
  for(const [,k] of src.matchAll(/\bt\(['"]([A-Za-z][A-Za-z0-9]*)['"]/g))if(k!=='event_')assert.ok(Object.hasOwn(messages['zh-TW'],k),path+': '+k);
 }
});
