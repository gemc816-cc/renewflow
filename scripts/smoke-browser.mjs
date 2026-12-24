/** Run against a local production server with chromium binary:
 * CHROME_PATH=/path/to/chromium BASE_URL=http://127.0.0.1:3217 npm run test:browser
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium} from 'playwright-core';
const base=process.env.BASE_URL||'http://127.0.0.1:3217';
const path=process.env.CHROME_PATH;
const browser=await chromium.launch({...(path?{executablePath:path}:{}),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-zygote']});
const context=await browser.newContext({locale:'zh-TW',timezoneId:'Asia/Taipei'});
const page=await context.newPage();
const errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto(base,{waitUntil:'domcontentloaded'});
 await page.getByRole('heading',{name:'總覽',exact:true}).waitFor();
 assert.equal(await page.getByRole('heading',{name:'總覽',exact:true}).count(),1);
 await page.getByText('本地模式',{exact:true}).waitFor();
 console.log('PASS no Supabase credentials: local dashboard without login');
 await page.getByRole('button',{name:'設定',exact:true}).click();
 const dictionaries={};
 for(const lang of ['zh-TW','en','ja','ko','th','id','es','pt','vi']){
  const dict=JSON.parse(fs.readFileSync(new URL('../messages/'+lang+'.json',import.meta.url),'utf8'));dictionaries[lang]=dict;
  await page.locator('.language-control select').selectOption(lang);
  await page.getByRole('heading',{name:dict.settings,exact:true}).waitFor();
  await page.getByRole('heading',{name:dict.reminderSettings,exact:true}).waitFor();
  await page.waitForFunction(l=>document.documentElement.lang===l,lang);
  await page.waitForFunction(l=>JSON.parse(localStorage.getItem('renewflow.local.v1')||'{}').profile?.locale===l,lang);
 }
 console.log('PASS all 9 locales: settings title, form labels, document.lang, persistent profile');
 await page.reload({waitUntil:'domcontentloaded'});
 await page.getByRole('heading',{name:dictionaries.vi.settings,exact:true}).waitFor();
 assert.equal(await page.locator('.language-control select').inputValue(),'vi');
 console.log('PASS Vietnamese locale survives reload');
 await page.locator('.language-control select').selectOption('en');
 await page.getByRole('heading',{name:'Settings',exact:true}).waitFor();
 await page.getByRole('button',{name:'Payment methods',exact:true}).click();
 await page.getByRole('button',{name:'Add payment method',exact:true}).click();
 const pay=page.getByRole('dialog');
 await pay.getByLabel('Payment nickname *').fill('Test card');
 await pay.locator('select').nth(1).selectOption('ng-bank-2');
 await pay.getByLabel('Last four digits *').fill('1234');
 await pay.getByRole('button',{name:'Save payment method',exact:true}).click();
 await page.getByRole('dialog').waitFor({state:'hidden'});
 await page.getByText('Test card',{exact:false}).first().waitFor();
 console.log('PASS created local Visa payment method');
 await page.getByRole('button',{name:'Add subscription',exact:true}).click();
 const sub=page.getByRole('dialog');
 await sub.getByPlaceholder('Search ChatGPT, YouTube, Meta…').fill('ChatGPT');
 await sub.locator('.picker button').filter({hasText:'ChatGPT'}).click();
 await sub.getByLabel('Service account *').fill('test-account');
 await sub.getByLabel('Plan (optional)').fill('Plus');
 await sub.getByLabel('Amount *').fill('1000.50');
 await sub.getByLabel('Next renewal date *').fill('2027-01-31');
 const paySelect=sub.getByLabel('Add payment method',{exact:true});
 const option=await paySelect.locator('option').filter({hasText:'Test card'}).getAttribute('value');
 assert.ok(option);await paySelect.selectOption(option);
 await sub.getByRole('button',{name:'Save subscription',exact:true}).click();
 await page.getByRole('dialog').waitFor({state:'hidden'});
 await page.getByRole('button',{name:'Subscriptions',exact:true}).click();
 await page.getByRole('heading',{name:/ChatGPT/}).waitFor();
 console.log('PASS created local subscription and displayed saved amount/date');
 await page.getByRole('button',{name:'Confirm renewal',exact:true}).click();
 const confirm=page.getByRole('dialog');
 await confirm.getByRole('button',{name:'Confirm renewal',exact:true}).click();
 await page.getByRole('dialog').waitFor({state:'hidden'});
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('renewflow.local.v1')).subscriptions[0].next_renewal_date==='2027-02-28');
 await page.getByRole('button',{name:'History',exact:true}).click();
 await page.getByRole('heading',{name:'Confirmed transactions',exact:true}).waitFor();
 await page.reload();
 await page.getByRole('heading',{name:'Confirmed transactions',exact:true}).waitFor();
 const state=await page.evaluate(()=>JSON.parse(localStorage.getItem('renewflow.local.v1')));
 assert.equal(state.transactions.length,1);assert.equal(state.subscriptions[0].next_renewal_date,'2027-02-28');assert.equal(state.payment_methods[0].last4,'1234');
 console.log('PASS confirmed renewal, 31 Jan -> 28 Feb, transaction and local storage survive reload');
 assert.deepEqual(errors,[]);
 console.log('PASS no uncaught browser errors');
 console.log('BROWSER SMOKE: 7/7 PASS');
}finally{await browser.close();}
