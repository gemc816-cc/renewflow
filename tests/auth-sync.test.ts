import test from 'node:test';
import assert from 'node:assert/strict';
import {passwordValid,authErrorKey,authRedirect,authGate} from '../lib/auth-flow.ts';
import {cloudRequest,snapshotIsCurrent} from '../lib/cloud-sync.ts';
import {createLocalDb,applyLocalAction,LOCAL_KEY} from '../lib/local-store.ts';
import {prepareMigration,migrationCount,clearMigratedLocal} from '../lib/migration.ts';
test('password rules, reset redirect, and friendly auth error mapping',()=>{
 assert.ok(passwordValid('Renewflow2027'));assert.equal(passwordValid('password'),false);assert.equal(passwordValid('123456789012'),false);
 assert.equal(authRedirect('https://renew.example','recovery'),'https://renew.example/auth/recovery');
 for(const [code,key] of [['email_not_confirmed','authUnverified'],['otp_expired','authExpired'],['weak_password','authWeak'],['invalid_credentials','authInvalid'],['email_exists','authEmailExists'],['over_email_send_rate_limit','authRateLimit']])assert.equal(authErrorKey({code}),key);
});
test('auth route gate blocks unverified, preserves local, isolates recovery',()=>{
 assert.equal(authGate('/subscriptions',false,true,false,false),'login');
 assert.equal(authGate('/settings',true,true,false,false),'app');
 assert.equal(authGate('/auth/recovery',false,true,true,false),'recovery');
 assert.equal(authGate('/',false,true,true,false),'app');
 assert.equal(authGate('/',false,false,false,false),'loading');
});
test('cloud transport uses latest access token, no cookie auth and no automatic replay',async()=>{
 let calls=0;const mock:typeof fetch=async(_url,init)=>{calls++;assert.equal((init?.headers as Record<string,string>).Authorization,'Bearer refreshed');assert.equal(init?.method,'POST');return new Response(JSON.stringify({error:'revision conflict'}),{status:409});};
 await assert.rejects(cloudRequest(async()=> 'refreshed','subscriptions',{},mock),/revision conflict/);assert.equal(calls,1);
 await assert.rejects(cloudRequest(async()=> '','snapshot',undefined,mock),/Unauthorized/);assert.equal(calls,1);
});
test('stale response from old account or older request cannot replace snapshot',()=>{
 assert.equal(snapshotIsCurrent(2,2,'A','B'),false);assert.equal(snapshotIsCurrent(1,2,'A','A'),false);assert.equal(snapshotIsCurrent(2,2,'A','A'),true);
});
export function migrationFixture(){
 const db=createLocalDb('ja'),now=new Date('2027-01-30T12:00:00Z');
 const bank=db.institutions.find(x=>x.name==='GTBank')!,service=db.services.find(x=>x.name==='ChatGPT')!;
 const p=applyLocalAction(db,'payment-methods',{label:'Test card',institution_id:bank.id,type_code:'visa',last4:'1234',country_code:'NG',active:true},now);
 const s=applyLocalAction(db,'subscriptions',{subscription:{service_id:service.id,plan:'Plus',app_account:'example',billing_provider:'direct',amount:'10.00',currency:'TWD',cycle_unit:'month',cycle_interval:1,next_renewal_date:'2027-01-31',anchor_eom:false,billing_timezone:'Asia/Taipei'},payment_ids:[p.id]},now);
 applyLocalAction(db,'confirm',{id:s.id,cycle_date:'2027-01-31',request_id:crypto.randomUUID(),amount:'10.00',currency:'TWD',payment_id:p.id,paid_at:now.toISOString()},now);
 applyLocalAction(db,'attempts',{id:s.id,cycle_date:'2027-02-28',payment_id:p.id,outcome:'failed',reason:'manual'},now);
 return db;
}
test('migration excludes seeds, user_id, icons and unknown payment credentials',()=>{
 const db=migrationFixture();db.payment_methods[0].pan='1234567890123456';db.payment_methods[0].cvv='123';const payload=prepareMigration(JSON.stringify(db),true);
 assert.equal(payload.institutions.length,0);assert.equal(payload.services.length,0);assert.equal(payload.profile.locale,'ja');assert.equal(payload.transactions.length,1);assert.equal(payload.payment_methods[0].last4,'1234');assert.equal('pan' in payload.payment_methods[0],false);assert.equal('cvv' in payload.payment_methods[0],false);assert.equal('user_id' in payload.payment_methods[0],false);assert.equal('icons' in payload,false);assert.ok(migrationCount(payload)>5);
});
test('migration rejects malformed data and retains local data on failures or concurrent changes',()=>{
 const db=migrationFixture(),raw=JSON.stringify(db),expected=migrationCount(prepareMigration(raw));let value:string|null=raw;
 const storage={getItem:(key:string)=>key===LOCAL_KEY?value:null,removeItem:()=>{value=null;}};
 assert.throws(()=>prepareMigration('{}'));
 assert.equal(clearMigratedLocal(storage,raw,{imported:0,skipped:0,failed:expected},expected),false);
 value='changed';assert.equal(clearMigratedLocal(storage,raw,{imported:expected,skipped:0,failed:0},expected),false);
 value=raw;assert.equal(clearMigratedLocal(storage,raw,{imported:0,skipped:expected,failed:0},expected),true);assert.equal(value,null);
});
