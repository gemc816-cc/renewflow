// Run against a cloud-configured production build with a dummy Supabase URL.
// All Auth/API responses below are mocked; no real email / Supabase service is used.
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {createLocalDb,applyLocalAction} from '../lib/local-store.ts';
const base=process.env.BASE_URL||'http://127.0.0.1:3220';
const cloud=process.env.MOCK_SUPABASE_URL||'http://127.0.0.1:54321';
const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-zygote']});
const context=await browser.newContext({locale:'en-US',timezoneId:'Asia/Taipei'});
const page=await context.newPage(), errors=[],calls=[];
page.on('pageerror',e=>errors.push(e.message));
const user={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',aud:'authenticated',role:'authenticated',email:'test@example.com',email_confirmed_at:'2026-12-01T00:00:00Z',created_at:'2026-12-01T00:00:00Z',app_metadata:{provider:'email'},user_metadata:{}};
const token=[Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url'),Buffer.from(JSON.stringify({sub:user.id,exp:Math.floor(Date.now()/1000)+3600,aud:'authenticated',role:'authenticated'})).toString('base64url'),'mock'].join('.');
const session={access_token:token,refresh_token:'mock-refresh',token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,user};
const local=createLocalDb('en'),now=new Date('2027-01-30T12:00:00Z');
applyLocalAction(local,'payment-methods',{label:'Local test card',institution_id:local.institutions[0].id,type_code:'visa',last4:'1234',active:true},now);
const snapshot={...createLocalDb('en'),user_id:user.id,mode:'cloud'};
let migrated=false;
await page.route(cloud+'/**',async route=>{
 const req=route.request(),url=new URL(req.url()),kind=url.pathname.split('/').at(-1),method=req.method();
 const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PUT,OPTIONS','content-type':'application/json'};
 if(method==='OPTIONS')return route.fulfill({status:204,headers});
 const payload=req.postDataJSON();calls.push({kind,method,query:url.search,payload});
 let body={},status=200;
 if(kind==='signup')body={...user,email_confirmed_at:null,identities:[]};
 else if(kind==='token')body=session;
 else if(kind==='user')body=user;
 else if(kind==='logout')return route.fulfill({status:204,headers});
 else if(kind==='recover'||kind==='resend')body={};
 else{status=404;body={message:'mock unmatched route'};}
 return route.fulfill({status,headers,body:JSON.stringify(body)});
});
await page.route(base+'/api/**',async route=>{
 const req=route.request(),kind=new URL(req.url()).pathname.split('/').at(-1);let body={};
 assert.ok(req.headers().authorization?.startsWith('Bearer '));
 if(kind==='snapshot')body=snapshot;
 if(kind==='locale'){snapshot.profile.locale=req.postDataJSON().locale;body={locale:snapshot.profile.locale};}
 if(kind==='migrate'){const p=req.postDataJSON();assert.equal(p.payment_methods[0].last4,'1234');assert.equal('user_id' in p.payment_methods[0],false);body={imported:migrated?0:1,skipped:migrated?1:0,failed:0};migrated=true;}
 return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
});
const wait=()=>page.waitForTimeout(1600);
try{
 await page.goto(base+'/settings');await page.waitForURL('**/login');await page.getByRole('heading',{name:'Sign in',exact:true}).waitFor();
 console.log('PASS unauthenticated protected page redirects to login');
 await page.getByRole('button',{name:'Create account',exact:true}).click();
 await page.getByLabel('Email',{exact:true}).fill(user.email);await page.getByLabel('Password',{exact:true}).fill('Renewflow2027');await page.getByLabel('Repeat password').fill('Renewflow2027');
 await page.getByRole('button',{name:'Create account',exact:true}).click();await page.getByRole('heading',{name:'Email verification'}).waitFor();
 assert.ok(calls.some(c=>c.kind==='signup'&&c.query.includes('redirect_to=')));
 await wait();await page.getByRole('button',{name:'Resend verification email'}).click();await page.waitForFunction(()=>document.body.textContent.includes('If eligible'));
 assert.ok(calls.some(c=>c.kind==='resend'));console.log('PASS signup and resend verification requests (mock Auth)');
 await page.getByRole('button',{name:'Back to sign in'}).click();await page.getByRole('button',{name:'Forgot password'}).click();await wait();await page.getByRole('button',{name:'Send reset email'}).click();await page.getByText('If the account exists and is eligible, a reset email will be sent.').waitFor();
 assert.ok(calls.some(c=>c.kind==='recover'&&c.query.includes('redirect_to=')));console.log('PASS password recovery email request (mock Auth)');
 await page.getByRole('button',{name:'Back to sign in'}).click();await page.getByLabel('Password',{exact:true}).fill('Renewflow2027');await wait();await page.getByRole('button',{name:'Sign in',exact:true}).click();
 await page.getByRole('heading',{name:'Overview',exact:true}).waitFor();await page.reload();await page.getByRole('heading',{name:'Overview',exact:true}).waitFor();
 console.log('PASS login and persisted browser session (mock Auth/API)');
 // Expire the stored session and ensure the SDK requests a refresh grant.
 await page.evaluate(()=>{const key=Object.keys(localStorage).find(x=>x.startsWith('sb-')&&x.endsWith('-auth-token'));if(!key)throw Error('missing storage');const s=JSON.parse(localStorage.getItem(key));s.expires_at=Math.floor(Date.now()/1000)-10;localStorage.setItem(key,JSON.stringify(s));});
 await page.reload();await page.getByRole('heading',{name:'Overview',exact:true}).waitFor();
 assert.ok(calls.some(c=>c.kind==='token'&&c.query.includes('grant_type=refresh_token')));console.log('PASS expired stored session refresh (mock Auth)');
 await page.evaluate(raw=>localStorage.setItem('renewflow.local.v1',raw),JSON.stringify(local));
 await page.getByRole('button',{name:'Settings',exact:true}).click();await page.getByRole('button',{name:'Import now'}).click();await page.getByText('Imported 1; skipped 0; failed 0.').waitFor();
 await page.getByRole('button',{name:'Import now'}).click();await page.getByText('Imported 0; skipped 1; failed 0.').waitFor();console.log('PASS migration UI: success, repeated skip, local backup retained (mock API)');
 await page.getByRole('button',{name:'Use local mode',exact:true}).click();
 await page.getByRole('heading',{name:'Overview',exact:true}).waitFor();
 await page.getByRole('button',{name:'Payment methods',exact:true}).click();
 await page.getByText('Local test card',{exact:false}).first().waitFor();
 await page.getByRole('button',{name:'Settings',exact:true}).click();
 await page.getByRole('button',{name:'Use cloud account',exact:true}).click();await page.waitForURL('**/login');
 console.log('PASS cloud/local mode switch preserves local backup');
 await page.goto(base+'/auth/recovery#access_token='+token+'&refresh_token=mock-refresh&expires_in=3600&token_type=bearer&type=recovery');
 await page.getByRole('heading',{name:'Set a new password'}).waitFor();
 await page.getByLabel('Password',{exact:true}).fill('Renewflow2028');await page.getByLabel('Repeat password').fill('Renewflow2028');await page.getByRole('button',{name:'Save new password'}).click();await page.waitForURL('**/login');
 assert.ok(calls.some(c=>c.kind==='user'&&c.method==='PUT'&&c.payload.password==='Renewflow2028'));console.log('PASS recovery link establishes session, sets password, signs out (mock Auth)');
 assert.deepEqual(errors,[]);console.log('AUTH BROWSER SMOKE: 8/8 PASS');
}finally{await browser.close();}
