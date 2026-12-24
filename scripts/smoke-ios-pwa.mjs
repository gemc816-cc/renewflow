// Real Chromium with mobile viewport + iOS user agent, not Safari/WebKit.
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {createLocalDb,applyLocalAction} from '../lib/local-store.ts';
const base=process.env.BASE_URL||'http://127.0.0.1:3250';
const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-zygote']});
const context=await browser.newContext({locale:'en-US',viewport:{width:390,height:844},userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1'});
const db=createLocalDb('en');db.profile.offline_enabled=true;db.services.push({id:'offline-smoke',name:'Offline smoke item'});applyLocalAction(db,'subscriptions',{subscription:{service_id:'offline-smoke',billing_provider:'direct',app_account:'local-test',amount:'0',currency:'TWD',cycle_unit:'month',cycle_interval:1,next_renewal_date:'2027-01-01',billing_timezone:'Asia/Taipei'},payment_ids:[]});
await context.addInitScript(data=>{if(!localStorage.getItem('renewflow.local.v1'))localStorage.setItem('renewflow.local.v1',JSON.stringify(data));},db);
const page=await context.newPage();
try {
 await page.goto(base+'/settings');
 await page.getByText('On iPhone, open Renewflow in Safari',{exact:false}).waitFor();
 await page.getByText('On iOS/iPadOS 16.4+', {exact:false}).waitFor();
 console.log('PASS iOS install and Web Push instructions (mobile UA)');
 const manifest=await page.evaluate(async()=>await (await fetch('/manifest.webmanifest')).json());
 assert.equal(manifest.display,'standalone');assert.equal((await page.locator('link[rel="apple-touch-icon"]').getAttribute('href')),'/apple-touch-icon.png');
 await page.evaluate(async()=>{await navigator.serviceWorker.ready;});await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 const assets=await page.evaluate(async()=>{const c=await caches.open('renewflow-offline-v7');return (await c.keys()).map(x=>new URL(x.url).pathname);});
 assert.ok(assets.includes('/apple-touch-icon.png'));assert.ok(!assets.some(x=>x.startsWith('/api/')));
 console.log('PASS manifest, apple-touch-icon, service worker and public asset precache');
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('renewflow.offline.v1')||'{}').rows?.some(x=>x.name==='Offline smoke item'));
 await context.setOffline(true);
 await page.goto(base+'/subscriptions');
 await page.getByText('Offline smoke item',{exact:true}).waitFor();
 console.log('PASS offline navigation renders read-only opt-in snapshot');
 console.log('IOS PWA SMOKE: 3/3 PASS');
}finally{await context.close();await browser.close();}
