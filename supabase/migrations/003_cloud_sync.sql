begin;
-- All import records are account-scoped; source IDs never become cloud IDs directly.
create table public.local_import_receipts(
 user_id uuid not null references auth.users(id) on delete cascade,
 kind text not null, source_key text not null, imported_at timestamptz not null default now(),
 primary key(user_id,kind,source_key)
);
alter table public.local_import_receipts enable row level security;
revoke all on public.local_import_receipts from anon, authenticated;
grant select on public.local_import_receipts to authenticated;
create policy owner_read on public.local_import_receipts for select to authenticated using (user_id=(select auth.uid()));
create function public.import_id(u uuid,k text,v text) returns uuid language sql immutable set search_path=pg_catalog as $$
 select case when v is null then null else overlay(overlay(md5(u::text||':'||k||':'||v) placing '5' from 13 for 1) placing '8' from 17 for 1)::uuid end
$$;
revoke all on function public.import_id(uuid,text,text) from public,anon,authenticated;
create function public.import_catalog(u uuid,k text,v text) returns uuid language plpgsql stable security definer set search_path=public,pg_temp as $$
declare result uuid;
begin
 if v is null then return null;end if;
 if k='services' then select id into result from services where (user_id is null and seed_key=v) or (user_id=u and id=import_id(u,k,v));
 elsif k='institutions' then select id into result from institutions where (user_id is null and seed_key=v) or (user_id=u and id=import_id(u,k,v));
 else raise exception 'Invalid catalog';end if;
 if result is null then raise exception 'Missing catalog item';end if;
 return result;
end $$;
revoke all on function public.import_catalog(uuid,text,text) from public,anon,authenticated;
create function public.import_local_data(p jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid:=auth.uid(); k text; r jsonb; sk text; sid uuid; done int:=0; skipped int:=0; n int:=0; affected int; prefs jsonb;
begin
 if u is null or not exists(select 1 from auth.users where id=u and email_confirmed_at is not null) then raise exception 'Unauthorized';end if;
 if p->>'version' is distinct from '1' or octet_length(p::text)>3000000 then raise exception 'Invalid import';end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text, 41));
 foreach k in array array['institutions','services','billing_accounts','payment_methods','subscriptions','subscription_payments','transactions','payment_attempts','subscription_history','reminders'] loop
  if jsonb_typeof(p->k) is distinct from 'array' or jsonb_array_length(p->k)>2000 then raise exception 'Invalid import list';end if;
  n:=n+jsonb_array_length(p->k);
 end loop;
 if n>5000 then raise exception 'Import too large';end if;
 insert into profiles(user_id) values(u) on conflict do nothing;
 if coalesce((p->>'apply_preferences')::boolean,false) then
  prefs:=p->'profile';
  update profiles set locale=prefs->>'locale',timezone=prefs->>'timezone',reminder_time=(prefs->>'reminder_time')::time,day_before_time=(prefs->>'day_before_time')::time,renewal_day_time=(prefs->>'renewal_day_time')::time,display_currency=prefs->>'display_currency',updated_at=now() where user_id=u;
 end if;
 foreach k in array array['institutions','services','billing_accounts','payment_methods','subscriptions','subscription_payments','transactions','payment_attempts','subscription_history','reminders'] loop
  for r in select value from jsonb_array_elements(p->k) loop
   sk:=case when k='subscription_payments' then (r->>'subscription_id')||':'||(r->>'payment_method_id') else r->>'id' end;
   if sk is null or length(sk)>100 then raise exception 'Invalid source key';end if;
   if exists(select 1 from local_import_receipts where user_id=u and kind=k and source_key=sk) then skipped:=skipped+1;continue;end if;
   sid:=import_id(u,k,sk);
   affected:=1;
   case k
   when 'institutions' then
    insert into institutions(id,user_id,name,name_en,country_code,kind)
    values(sid,u,r->>'name',r->>'name_en',r->>'country_code',r->>'kind');
   when 'services' then
    insert into services(id,user_id,name,category,website)
    values(sid,u,r->>'name',r->>'category',r->>'website');
   when 'billing_accounts' then
    insert into billing_accounts(id,user_id,provider,account_label,store_region,management_url)
    values(sid,u,r->>'provider',r->>'account_label',r->>'store_region',r->>'management_url');
   when 'payment_methods' then
    insert into payment_methods(id,user_id,label,institution_id,type_code,last4,country_code,active)
    values(sid,u,r->>'label',import_catalog(u,'institutions',r->>'institution_id'),r->>'type_code',r->>'last4',r->>'country_code',(r->>'active')::boolean);
   when 'subscriptions' then
    insert into subscriptions(id,user_id,service_id,plan,app_account,category,billing_provider,billing_account_id,store_region,management_url,amount,currency,cycle_unit,cycle_interval,next_renewal_date,anchor_day,anchor_eom,billing_timezone,status,auto_renew,notes,created_at,updated_at)
    values(sid,u,import_catalog(u,'services',r->>'service_id'),r->>'plan',r->>'app_account',r->>'category',r->>'billing_provider',import_id(u,'billing_accounts',r->>'billing_account_id'),r->>'store_region',r->>'management_url',(r->>'amount')::numeric,r->>'currency',r->>'cycle_unit',(r->>'cycle_interval')::int,(r->>'next_renewal_date')::date,(r->>'anchor_day')::int,(r->>'anchor_eom')::boolean,r->>'billing_timezone',r->>'status',(r->>'auto_renew')::boolean,r->>'notes',(r->>'created_at')::timestamptz,(r->>'updated_at')::timestamptz);
   when 'subscription_payments' then
    insert into subscription_payments(subscription_id,user_id,payment_method_id,priority)
    values(import_id(u,'subscriptions',r->>'subscription_id'),u,import_id(u,'payment_methods',r->>'payment_method_id'),(r->>'priority')::int);
   when 'transactions' then
    insert into transactions(id,user_id,subscription_id,cycle_date,request_id,amount,currency,payment_method_id,status,paid_at,created_at,source)
    values(sid,u,import_id(u,'subscriptions',r->>'subscription_id'),(r->>'cycle_date')::date,import_id(u,'request',r->>'request_id'),(r->>'amount')::numeric,r->>'currency',import_id(u,'payment_methods',r->>'payment_method_id'),r->>'status',(r->>'paid_at')::timestamptz,(r->>'created_at')::timestamptz,'local_import') on conflict do nothing;
    get diagnostics affected=row_count;
   when 'payment_attempts' then
    insert into payment_attempts(id,user_id,subscription_id,cycle_date,payment_method_id,outcome,failure_reason,observed_at,source)
    values(sid,u,import_id(u,'subscriptions',r->>'subscription_id'),(r->>'cycle_date')::date,import_id(u,'payment_methods',r->>'payment_method_id'),r->>'outcome',r->>'failure_reason',(r->>'observed_at')::timestamptz,'local_import');
   when 'subscription_history' then
    insert into subscription_history(user_id,subscription_id,event,before_data,after_data,created_at)
    values(u,import_id(u,'subscriptions',r->>'subscription_id'),r->>'event',r->'before_data',r->'after_data',(r->>'created_at')::timestamptz);
   when 'reminders' then
    insert into reminders(id,user_id,subscription_id,cycle_date,offset_days,channel,scheduled_at,state,sent_at,read_at)
    values(sid,u,import_id(u,'subscriptions',r->>'subscription_id'),(r->>'cycle_date')::date,(r->>'offset_days')::smallint,'in_app',(r->>'scheduled_at')::timestamptz,'sent',(r->>'sent_at')::timestamptz,(r->>'read_at')::timestamptz) on conflict(subscription_id,cycle_date,offset_days,channel) do update set state='sent',sent_at=excluded.sent_at,read_at=coalesce(reminders.read_at,excluded.read_at) where reminders.state in ('queued','cancelled','sent');
    get diagnostics affected=row_count;

   end case;
   insert into local_import_receipts(user_id,kind,source_key) values(u,k,sk);
   if affected=0 then skipped:=skipped+1;else done:=done+1;end if;
  end loop;
 end loop;
 -- No partial success: any exception rolls back rows, receipts and profile updates.
 return jsonb_build_object('imported',done,'skipped',skipped,'failed',0);
end $$;
revoke all on function public.import_local_data(jsonb) from public,anon,authenticated;
grant execute on function public.import_local_data(jsonb) to authenticated;
-- Cascades ensure account deletion removes nested rows, including transaction/audit data.
alter table public.transactions drop constraint transactions_subscription_id_user_id_fkey, add foreign key(subscription_id,user_id) references public.subscriptions(id,user_id) on delete cascade;
alter table public.payment_attempts drop constraint payment_attempts_subscription_id_user_id_fkey, add foreign key(subscription_id,user_id) references public.subscriptions(id,user_id) on delete cascade;
alter table public.subscription_history drop constraint subscription_history_subscription_id_user_id_fkey, add foreign key(subscription_id,user_id) references public.subscriptions(id,user_id) on delete cascade;
alter table public.reminders drop constraint reminders_subscription_id_user_id_fkey, add foreign key(subscription_id,user_id) references public.subscriptions(id,user_id) on delete cascade;
-- Explicit owner-scoped cleanup before Auth deletion, atomic database transaction.
create function public.purge_account_data(p_user uuid) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 delete from notification_deliveries where user_id=p_user;
 delete from push_subscriptions where user_id=p_user;
 delete from subscriptions where user_id=p_user;
 delete from payment_methods where user_id=p_user;
 delete from billing_accounts where user_id=p_user;
 delete from services where user_id=p_user;
 delete from institutions where user_id=p_user;
 delete from profiles where user_id=p_user;
 delete from local_import_receipts where user_id=p_user;
end $$;
revoke all on function public.purge_account_data(uuid) from public,anon,authenticated;
create function public.before_auth_user_delete() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 perform public.purge_account_data(old.id);return old;
end $$;
revoke all on function public.before_auth_user_delete() from public,anon,authenticated;
create trigger renewflow_purge_before_auth_delete before delete on auth.users for each row execute function public.before_auth_user_delete();
commit;
