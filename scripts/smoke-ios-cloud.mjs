// Run against a cloud-configured native-dist preview. Simulates native bridge and remote service;
 // this is not Android instrumentation or hosted Auth.
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {createLocalDb} from '../lib/local-store.ts';
const base=process.env.BASE_URL||'http://127.0.0.1:4241';
const supabase='https://supabase.example.invalid', api='https://api.example.invalid';
const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-zygote']});
const context=await browser.newContext({locale:'en-US'});const page=await context.newPage();
await page.addInitScript(()=>{
 window.webkit={messageHandlers:{bridge:{}}};
 window.Capacitor={PluginHeaders:[{name:'App',methods:[{name:'getLaunchUrl',rtype:'promise'},{name:'addListener',rtype:'callback'}]},{name:'Filesystem',methods:[{name:'readdir',rtype:'promise'}]}],
 nativePromise:async(plugin,method)=>method==='readdir'?{files:[]}:undefined,
 nativeCallback:async()=> 'mock-callback'};
});
const user={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',aud:'authenticated',role:'authenticated',email:'test@example.com',email_confirmed_at:'2026-12-01T00:00:00Z',created_at:'2026-12-01T00:00:00Z',app_metadata:{provider:'email'},user_metadata:{}};
const token=[Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url'),Buffer.from(JSON.stringify({sub:user.id,exp:Math.floor(Date.now()/1000)+3600,aud:'authenticated',role:'authenticated'})).toString('base64url'),'mock'].join('.');
const session={access_token:token,refresh_token:'mock-refresh',token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,user};
const snapshot={...createLocalDb('en'),user_id:user.id,mode:'cloud',account:{email:user.email,pending_email:null,verified:true,providers:['email'],has_password:true,mfa_enabled:false,created_at:user.created_at,last_sign_in_at:user.created_at},security_events:[]};snapshot.profile.user_id=user.id;
const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PUT,OPTIONS','content-type':'application/json'};
let requests=0,recovery=false;
await page.route(supabase+'/**',async r=>{const req=r.request(),u=new URL(req.url()),kind=u.pathname.split('/').at(-1);
 if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
 if(kind==='recover'){assert.equal(u.searchParams.get('redirect_to'),'com.renewflow.app://auth/recovery');assert.ok(req.postDataJSON().code_challenge);recovery=true;return r.fulfill({status:200,headers,body:'{}'});}
 return r.fulfill({status:200,headers,body:JSON.stringify(kind==='token'?session:user)});
});
await page.route(api+'/**',async r=>{if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});assert.equal(r.request().headers().authorization,'Bearer '+token);requests++;return r.fulfill({status:200,headers,body:JSON.stringify(r.request().url().endsWith('/snapshot')?snapshot:{ok:true})});});
try{
 await page.goto(base+'/profile');await page.getByRole('heading',{name:'Sign in',exact:true}).waitFor();
 await page.getByRole('button',{name:'Forgot password',exact:true}).click();await page.getByLabel('Email',{exact:true}).fill(user.email);
 await page.getByRole('button',{name:'Send reset email',exact:true}).click();await page.waitForFunction(()=>document.body.innerText.length>0);
 await new Promise(r=>setTimeout(r,500));assert.ok(recovery);console.log('PASS native PKCE recovery request uses custom scheme & code challenge (mock)');
 await page.reload();await page.getByLabel('Email',{exact:true}).fill(user.email);await page.getByLabel('Password',{exact:true}).fill('Renewflow2027');
 await page.getByRole('button',{name:'Sign in',exact:true}).click();await page.getByRole('heading',{name:'Overview',exact:true}).waitFor();assert.ok(requests>0);console.log('PASS native cloud fetch uses configured remote HTTPS API with bearer token (mock)');
 await page.locator('.sidebar nav').getByRole('button',{name:'Settings',exact:true}).click();assert.equal(await page.getByRole('button',{name:'Enable Web Push',exact:true}).count(),0);console.log('PASS native push controls omitted');
 console.log('IOS CLOUD MOCK: 3/3 PASS');
}finally{await browser.close();}
