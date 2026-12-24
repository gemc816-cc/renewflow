import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import {createLocalDb,applyLocalAction} from '../lib/local-store.ts';
import {prepareMigration,migrationCount} from '../lib/migration.ts';
const A='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',B='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
test('PostgreSQL migrations 001–004: profile backfill, case-insensitive username, RLS, cancel email tokens, import rollback, account cascade',async()=>{
 const pg=new PGlite({extensions:{pgcrypto}});try{
 await pg.exec(`create role anon;create role authenticated;create role service_role;
 create schema auth;create table auth.users(id uuid primary key,email_confirmed_at timestamptz,email text,created_at timestamptz default now(),email_change text default '',email_change_token_new text default '',email_change_token_current text default '',email_change_confirm_status smallint default 0,email_change_sent_at timestamptz);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;
 create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
 create function storage.foldername(text) returns text[] language sql immutable as $$select string_to_array($1,'/')$$;
 alter table storage.objects enable row level security;grant usage on schema storage to authenticated;grant select,insert,delete on storage.objects to authenticated;
 insert into auth.users(id,email_confirmed_at) values('${A}',now()),('${B}',now());`);
 for(const name of ['001_schema.sql','002_locale.sql','003_cloud_sync.sql'])await pg.exec(readFileSync(new URL('../supabase/migrations/'+name,import.meta.url),'utf8'));
 await pg.exec(readFileSync(new URL('../supabase/seed.sql',import.meta.url),'utf8'));
 await pg.query('insert into profiles(user_id) values($1)',[A]);
 await pg.exec(readFileSync(new URL('../supabase/migrations/004_profile.sql',import.meta.url),'utf8'));
 const backfill=await pg.query<{user_id:string;username:string}>('select user_id,username from profiles order by user_id');assert.equal(backfill.rows.length,2);assert.notEqual(backfill.rows[0].username,backfill.rows[1].username);

 const db=createLocalDb('ja'),now=new Date('2027-01-30T12:00:00Z');
 const bank=db.institutions.find(x=>x.name==='GTBank')!,svc=db.services.find(x=>x.name==='ChatGPT')!;
 const card=applyLocalAction(db,'payment-methods',{label:'Test',institution_id:bank.id,type_code:'visa',last4:'1234',active:true},now);
 const sub=applyLocalAction(db,'subscriptions',{subscription:{service_id:svc.id,app_account:'test',billing_provider:'direct',amount:'10',currency:'TWD',cycle_unit:'month',cycle_interval:1,next_renewal_date:'2027-01-31',anchor_eom:false,billing_timezone:'Asia/Taipei'},payment_ids:[card.id]},now);
 applyLocalAction(db,'confirm',{id:sub.id,cycle_date:'2027-01-31',request_id:crypto.randomUUID(),amount:'10',currency:'TWD',payment_id:card.id,paid_at:now.toISOString()},now);
 const payload=prepareMigration(JSON.stringify(db),true),count=migrationCount(payload);
 const user=async(id:string)=>{await pg.exec('reset role;set role authenticated');await pg.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);};
 const importData=async(p:unknown)=>(await pg.query<{report:{imported:number;skipped:number;failed:number}}>('select public.import_local_data($1::jsonb) as report',[JSON.stringify(p)])).rows[0].report;
 await user(A);
 await pg.query("select save_profile('Hugo','Hugo_01','bio')");
 assert.equal((await pg.query<{username:string}>('select username from profiles')).rows[0].username,'hugo_01');
 await assert.rejects(pg.query("select save_profile('Hugo','new_name','')"),/profileUsernameCooldown/);
 await assert.rejects(pg.query("update profiles set password_changed_at=now()"),/permission denied/);
 await pg.query("insert into profiles(user_id,locale) values($1,'ja') on conflict(user_id) do update set locale=excluded.locale",[A]);
 const avatarPath=A+'/11111111-1111-4111-8111-111111111111.jpg';
 await pg.query("insert into storage.objects(bucket_id,name) values('avatars',$1)",[avatarPath]);
 await pg.query("select set_profile_avatar($1,null)",[avatarPath]);
 
 await user(B);
 assert.equal((await pg.query<{available:boolean}>("select username_available('HUGO_01') as available")).rows[0].available,false);
 await assert.rejects(pg.query("select save_profile('B','HUGO_01','')"),/profileUsernameTaken/);
 assert.equal((await pg.query('select * from profiles where user_id=$1',[A])).rows.length,0);
 assert.equal((await pg.query('select * from profile_security_events')).rows.length,0);
 assert.equal((await pg.query("select * from storage.objects where bucket_id='avatars'")).rows.length,0);
 await assert.rejects(pg.query("insert into storage.objects(bucket_id,name) values('avatars',$1)",[avatarPath]),/row-level security/);
 await assert.rejects(pg.query("select set_profile_avatar($1,null)",[avatarPath]),/profileAvatarFile/);

 await assert.rejects(pg.query("select cancel_pending_email($1,'new@example.com')",[A]),/permission denied/);
 await pg.exec('reset role');await pg.query("update auth.users set email_change='new@example.com',email_change_token_new='newtoken',email_change_token_current='oldtoken',email_change_confirm_status=1,email_change_sent_at=now() where id=$1",[A]);
 assert.equal((await pg.query<{ok:boolean}>("select cancel_pending_email($1,'new@example.com') as ok",[A])).rows[0].ok,true);
 assert.equal((await pg.query<{email_change:string}>('select email_change from auth.users where id=$1',[A])).rows[0].email_change,'');
 await user(A);

 const first=await importData(payload);assert.deepEqual(first,{imported:count,skipped:0,failed:0});
 const second=await importData(payload);assert.deepEqual(second,{imported:0,skipped:count,failed:0});
 const rows=await pg.query<{id:string;user_id:string;next_renewal_date:Date}>('select id,user_id,next_renewal_date from subscriptions');
 assert.equal(rows.rows.length,1);assert.equal(rows.rows[0].user_id,A);assert.match(rows.rows[0].id,/^[\da-f]{8}-[\da-f]{4}-5[\da-f]{3}-8[\da-f]{3}-[\da-f]{12}$/);
 assert.equal((await pg.query('select * from transactions')).rows.length,1);
 await user(B);assert.equal((await pg.query('select * from subscriptions')).rows.length,0);
 await assert.rejects(pg.query("insert into payment_methods(user_id,label,type_code,last4,institution_id) select $1,$2,$3,$4,id from institutions where seed_key=$5",[A,'intruder','visa','0000',bank.id]),/row-level security/);
 assert.equal((await pg.query('select * from local_import_receipts')).rows.length,0);assert.equal((await pg.query('select * from payment_methods')).rows.length,0);
 const broken=structuredClone(payload);broken.subscriptions[0].service_id='missing-seed';
 await assert.rejects(importData(broken),/Missing catalog item/);assert.equal((await pg.query('select * from payment_methods')).rows.length,0);
 assert.deepEqual(await importData(payload),{imported:count,skipped:0,failed:0});assert.equal((await pg.query('select * from subscriptions')).rows.length,1);
 await pg.exec('reset role;set role anon');await assert.rejects(importData(payload),/permission denied/);
 await pg.exec('reset role');await pg.query('delete from auth.users where id=$1',[A]);await user(B);assert.equal((await pg.query('select * from subscriptions')).rows.length,1);
 await pg.exec('reset role');assert.equal((await pg.query('select * from profile_security_events where user_id=$1',[A])).rows.length,0);assert.equal((await pg.query('select * from profile_action_limits where user_id=$1',[A])).rows.length,0);assert.equal((await pg.query('select * from subscriptions where user_id=$1',[A])).rows.length,0);assert.equal((await pg.query('select * from local_import_receipts where user_id=$1',[A])).rows.length,0);
 }finally{await pg.close();}
});
