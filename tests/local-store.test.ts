import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalDb,applyLocalAction,updateLocalReminders,localRequest,LOCAL_KEY,localSnapshot} from '../lib/local-store.ts';
const now=new Date('2027-01-30T01:30:00Z');
function fixture(){
 const db=createLocalDb('zh-TW');
 const bank=db.institutions.find(x=>x.name==='GTBank')!;
 const service=db.services.find(x=>x.name==='ChatGPT')!;
 const primary=applyLocalAction(db,'payment-methods',{label:'Primary',institution_id:bank.id,type_code:'visa',last4:'1234',country_code:'NG',active:true},now);
 const backup=applyLocalAction(db,'payment-methods',{label:'Backup',institution_id:bank.id,type_code:'mastercard',last4:'5678',country_code:'NG',active:true},now);
 const payload={subscription:{service_id:service.id,plan:'Plus',app_account:'test',category:'ai',billing_provider:'direct',billing_account_id:null,store_region:'NG',management_url:null,amount:'3000.50',currency:'NGN',cycle_unit:'month',cycle_interval:1,next_renewal_date:'2027-01-31',anchor_eom:false,billing_timezone:'Asia/Taipei',notes:''},payment_ids:[primary.id,backup.id],expected_revision:null};
 const sub=applyLocalAction(db,'subscriptions',payload,now);
 return {db,sub,payload,primary,backup};
}
test('local storage catalogs and default no-auth snapshot',()=>{
 const db=createLocalDb('ja');assert.equal(db.profile.locale,'ja');assert.ok(db.services.length>=48);assert.ok(db.institutions.length>=99);assert.equal(localSnapshot(db).mode,'local');assert.equal('icons' in localSnapshot(db),false);
});
test('local create/update payment priority and optimistic revision',()=>{
 const {db,sub,payload,primary,backup}=fixture();
 assert.equal(db.subscription_payments[0].payment_method_id,primary.id);
 const modified=applyLocalAction(db,'subscriptions',{subscription:{...payload.subscription,id:sub.id,amount:'3500.00'},payment_ids:[backup.id,primary.id],expected_revision:sub.revision},now);
 assert.equal(modified.revision,2);assert.equal(modified.next_renewal_date,'2027-01-31');assert.equal(db.subscription_payments[0].payment_method_id,backup.id);
 assert.throws(()=>applyLocalAction(db,'subscriptions',{subscription:{...payload.subscription,id:sub.id},payment_ids:[primary.id],expected_revision:1},now),/revision conflict/);
});
test('local reminders D-1/D0 and once per cycle/channel',()=>{
 const {db}=fixture();assert.equal(db.reminders.length,1);assert.equal(db.reminders[0].offset_days,1);
 updateLocalReminders(db,now);assert.equal(db.reminders.length,1);
 updateLocalReminders(db,new Date('2027-01-31T01:30:00Z'));assert.equal(db.reminders.length,2);assert.equal(db.reminders[0].offset_days,0);
 updateLocalReminders(db,new Date('2027-01-31T03:00:00Z'));assert.equal(db.reminders.length,2);
 applyLocalAction(db,'read-reminder',{id:db.reminders[0].id},now);assert.ok(db.reminders[0].read_at);
});
test('local confirm idempotency, anchor restoration, transaction and audit',()=>{
 const {db,sub,primary}=fixture();
 const confirm={id:sub.id,cycle_date:'2027-01-31',request_id:'request-one',amount:'3000.50',currency:'NGN',payment_id:primary.id,paid_at:'2027-01-31T04:00:00Z',next_date:null};
 const r=applyLocalAction(db,'confirm',confirm,now);assert.equal(r.next_renewal_date,'2027-02-28');assert.equal(db.transactions.length,1);
 applyLocalAction(db,'confirm',confirm,now);assert.equal(db.transactions.length,1);
 const m=applyLocalAction(db,'confirm',{...confirm,cycle_date:'2027-02-28',request_id:'request-two'},now);assert.equal(m.next_renewal_date,'2027-03-31');assert.equal(db.transactions.length,2);assert.ok(db.subscription_history.length>=4);
});
test('local failure, pause and soft deletion',()=>{
 const {db,sub,primary}=fixture();
 applyLocalAction(db,'attempts',{id:sub.id,cycle_date:'2027-01-31',payment_id:primary.id,outcome:'failed',reason:'manual failure'},now);
 assert.equal(sub.status,'payment_failed');assert.equal(db.payment_attempts.length,1);
 applyLocalAction(db,'status',{id:sub.id,status:'paused',revision:sub.revision},now);updateLocalReminders(db,new Date('2027-01-31T01:30:00Z'));assert.equal(db.reminders.length,1);
 applyLocalAction(db,'status',{id:sub.id,status:'deleted',revision:sub.revision},now);assert.equal(localSnapshot(db).subscriptions.length,0);assert.ok(db.subscription_history.length>0);
});
test('local persistence, locale selection and disallow external channels',async()=>{
 const mem=new Map<string,string>();const storage={getItem:(k:string)=>mem.get(k)??null,setItem:(k:string,v:string)=>{mem.set(k,v);}};
 const a=await localRequest('snapshot',undefined,'vi',storage,now);assert.equal(a.profile.locale,'vi');assert.ok(mem.has(LOCAL_KEY));
 await localRequest('locale',{locale:'pt'},'vi',storage,now);
 const b=await localRequest('snapshot',undefined,'en',storage,now);assert.equal(b.profile.locale,'pt');
 await assert.rejects(localRequest('settings',{...b.profile,channels:['email']},'en',storage,now),/localNotifications/);
 await assert.rejects(localRequest('push',{},'en',storage,now),/localNotifications/);
});
