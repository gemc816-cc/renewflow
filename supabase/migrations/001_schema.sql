begin;
create extension if not exists pgcrypto;
create table public.currencies (
 code text primary key check(code ~ '^[A-Z]{3}$'), numeric_code text, name_en text not null, name_zh text not null,
 countries text[] not null default '{}',country_names text[] not null default '{}',pin_order int unique check(pin_order between 1 and 10),
 minor_units smallint check(minor_units between 0 and 4),active boolean not null default true
);
create table public.institutions (
 id uuid primary key default gen_random_uuid(), user_id uuid references auth.users on delete cascade,seed_key text unique,
 country_code text not null,kind text not null check(kind in ('bank','wallet','fintech','virtual_card','other')),
 name text not null,name_en text not null,aliases text not null default '',icon_path text, created_at timestamptz default now(),
 check((user_id is null)=(seed_key is not null))
);
create table public.services (
 id uuid primary key default gen_random_uuid(),user_id uuid references auth.users on delete cascade,seed_key text unique,
 name text not null,category text,website text,aliases text not null default '',icon_path text,icon_status text default 'monogram',
 icon_source text,icon_candidate text,license_note text,created_at timestamptz default now(),
 check((user_id is null)=(seed_key is not null))
);
create table public.payment_types (
 code text primary key,label text not null,kind text not null,icon_path text
);
create table public.regional_methods (
 provider text not null,region text not null, types text[] not null, verification text not null check(verification in ('candidate','verified','unavailable')),
 source_url text not null,verified_at timestamptz, method_details text, primary key(provider,region)
);
create table public.profiles (
 user_id uuid primary key references auth.users on delete cascade,timezone text not null default 'Asia/Taipei',
 reminder_time time not null default '09:00', day_before_time time, renewal_day_time time,
 channels text[] not null default '{in_app}' check(channels <@ array['in_app','email','push']::text[]),
 display_currency text not null default 'TWD' references public.currencies(code),
 offline_enabled boolean not null default false, updated_at timestamptz default now()
);
create table public.billing_accounts (
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users on delete cascade,
 provider text not null check(provider in ('apple','google','other','direct')),account_label text not null,
 store_region text,management_url text,created_at timestamptz default now(),unique(id,user_id)
);
create table public.payment_methods (
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users on delete cascade,
 institution_id uuid references public.institutions, label text not null,type_code text not null references public.payment_types,
 last4 text check(last4 ~ '^[0-9]{4}$'), country_code text, expiry_month smallint check(expiry_month between 1 and 12),
 expiry_year smallint check(expiry_year between 2020 and 2200),active boolean not null default true,
 created_at timestamptz not null default now(),unique(id,user_id)
);
create table public.subscriptions (
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users on delete cascade,
 service_id uuid not null references public.services, plan text, app_account text,category text,billing_provider text not null default 'direct' check(billing_provider in ('apple','google','direct','other')),
 billing_account_id uuid,store_region text,management_url text,amount numeric(20,4) not null check(amount>=0),
 currency text not null references public.currencies(code),cycle_unit text not null default 'month' check(cycle_unit in ('month','day')),
 cycle_interval int not null default 1 check(cycle_interval between 1 and 3650),next_renewal_date date not null,
 anchor_day int not null check(anchor_day between 1 and 31),anchor_eom boolean not null default false,
 billing_timezone text not null default 'Asia/Taipei', status text not null default 'active' check(status in ('active','trial','payment_failed','non_renewing','paused','expired','deleted')),
 auto_renew boolean not null default true,revision int not null default 1,notes text,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 unique(id,user_id), foreign key(billing_account_id,user_id) references public.billing_accounts(id,user_id),
 check(cycle_unit='day' or cycle_interval in (1,3,6,12)),check((status in ('non_renewing','expired','deleted','paused')) = (not auto_renew)),
 check(billing_provider not in ('apple','google') or (billing_account_id is not null and nullif(trim(plan),'') is not null))
);
create table public.subscription_payments (
 subscription_id uuid not null,user_id uuid not null,payment_method_id uuid not null,priority int not null check(priority>=1),
 primary key(subscription_id,payment_method_id),unique(subscription_id,priority),
 foreign key(subscription_id,user_id) references public.subscriptions(id,user_id) on delete cascade,
 foreign key(payment_method_id,user_id) references public.payment_methods(id,user_id)
);
create table public.transactions (
 id uuid primary key default gen_random_uuid(),user_id uuid not null,subscription_id uuid not null,
 cycle_date date not null,request_id uuid not null,amount numeric(20,4) not null check(amount>=0),currency text not null references public.currencies,
 payment_method_id uuid,status text not null check(status in ('confirmed','failed','pending','refunded')),
 paid_at timestamptz,source text not null default 'manual',notes text,created_at timestamptz default now(),
 unique(user_id,request_id), foreign key(subscription_id,user_id) references public.subscriptions(id,user_id),
 foreign key(payment_method_id,user_id) references public.payment_methods(id,user_id)
);
create unique index one_confirmed_cycle on public.transactions(subscription_id,cycle_date) where status='confirmed';
create table public.payment_attempts (
 id uuid primary key default gen_random_uuid(),user_id uuid not null,subscription_id uuid not null,cycle_date date not null,
 payment_method_id uuid, outcome text not null check(outcome in ('failed','pending','succeeded','unknown')),
 failure_reason text,observed_at timestamptz not null default now(),source text not null default 'manual',
 foreign key(subscription_id,user_id) references public.subscriptions(id,user_id),foreign key(payment_method_id,user_id) references public.payment_methods(id,user_id)
);
create table public.subscription_history (
 id bigint generated always as identity primary key,user_id uuid not null,subscription_id uuid not null,
 event text not null,before_data jsonb,after_data jsonb,created_at timestamptz default now(),
 foreign key(subscription_id,user_id) references public.subscriptions(id,user_id)
);
create table public.reminders (
 id uuid primary key default gen_random_uuid(),user_id uuid not null,subscription_id uuid not null,cycle_date date not null,
 offset_days smallint not null check(offset_days in (0,1)),channel text not null check(channel in ('in_app','email','push')),
 scheduled_at timestamptz not null, state text not null default 'queued' check(state in ('queued','processing','sent','failed','cancelled','unknown')),
 attempts int not null default 0, lease_until timestamptz,claim_token uuid,sent_at timestamptz,last_error text,read_at timestamptz,
 unique(subscription_id,cycle_date,offset_days,channel),foreign key(subscription_id,user_id) references public.subscriptions(id,user_id)
);
create table public.push_subscriptions (
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users on delete cascade,
 endpoint text not null unique,p256dh text not null,auth_secret text not null,created_at timestamptz default now(),active boolean not null default true
);
create table public.notification_deliveries (
 id uuid primary key default gen_random_uuid(),reminder_id uuid not null references public.reminders on delete cascade,
 user_id uuid not null references auth.users on delete cascade,target_key text not null,
 state text not null default 'processing' check(state in ('processing','sent','failed','unknown')),
 last_error text,sent_at timestamptz,unique(reminder_id,target_key)
);
create index subscriptions_due on public.subscriptions(user_id,next_renewal_date) where status <> 'deleted';
create index payments_owner on public.payment_methods(user_id);
create index reminders_due on public.reminders(scheduled_at) where state='queued';
create index reminders_owner on public.reminders(user_id,scheduled_at desc);
create index history_owner on public.subscription_history(user_id,subscription_id,created_at desc);
create index transactions_owner on public.transactions(user_id,created_at desc);
create index attempts_owner on public.payment_attempts(user_id,subscription_id,cycle_date);
create index billing_owner on public.billing_accounts(user_id);
create index services_owner on public.services(user_id);
create index institutions_owner on public.institutions(user_id);
-- Public lists only visible to signed-in users; custom items are owner-only.
do $$ declare t text;begin
 foreach t in array array['currencies','payment_types','regional_methods'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from anon,authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy read_catalog on public.%I for select to authenticated using (true)',t);
 end loop;
 foreach t in array array['services','institutions'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from anon,authenticated',t);
  execute format('grant select,insert,update,delete on public.%I to authenticated',t);
  execute format('create policy catalog_read on public.%I for select to authenticated using (user_id is null or user_id=(select auth.uid()))',t);
  execute format('create policy custom_insert on public.%I for insert to authenticated with check (user_id=(select auth.uid()) and seed_key is null)',t);
  execute format('create policy custom_update on public.%I for update to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()) and seed_key is null)',t);
  execute format('create policy custom_delete on public.%I for delete to authenticated using (user_id=(select auth.uid()))',t);
 end loop;
 foreach t in array array['profiles','billing_accounts','payment_methods','subscriptions','subscription_payments','transactions','payment_attempts','subscription_history','reminders','push_subscriptions','notification_deliveries'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from anon,authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy owner_read on public.%I for select to authenticated using (user_id=(select auth.uid()))',t);
 end loop;
 foreach t in array array['profiles','billing_accounts','payment_methods'] loop
  execute format('grant insert,update on public.%I to authenticated',t);
  execute format('create policy owner_insert on public.%I for insert to authenticated with check (user_id=(select auth.uid()))',t);
  execute format('create policy owner_update on public.%I for update to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()))',t);
 end loop;
end $$;
-- Prevent use of another user's catalog entry; check payment metadata with server-side constraints.
create function public.validate_catalog_scope() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if tg_table_name='subscriptions' then
  if not exists(select 1 from services where id=new.service_id and (user_id is null or user_id=new.user_id)) then raise exception 'invalid service';end if;
  if new.billing_account_id is not null and not exists(select 1 from billing_accounts where id=new.billing_account_id and user_id=new.user_id and provider=new.billing_provider) then raise exception 'provider mismatch';end if;
  if not exists(select 1 from pg_timezone_names where name=new.billing_timezone) then raise exception 'invalid timezone';end if;
 else
  if new.institution_id is not null and not exists(select 1 from institutions where id=new.institution_id and (user_id is null or user_id=new.user_id)) then raise exception 'invalid institution';end if;
  if exists(select 1 from payment_types where code=new.type_code and kind='card') and (new.last4 is null or new.institution_id is null) then raise exception 'card requires bank and last4';end if;
 end if;
 return new;
end $$;
create trigger validate_subscription before insert or update on public.subscriptions for each row execute function public.validate_catalog_scope();
create trigger validate_payment before insert or update on public.payment_methods for each row execute function public.validate_catalog_scope();

-- Reminder timezone uses user's reminder timezone, while renewal date remains provider's stated calendar date.
create function public.sync_reminders(p_id uuid) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare s subscriptions; p profiles; off smallint; ch text; due_at timestamptz; local_time time;
begin
 select * into s from subscriptions where id=p_id;
 if not found then return;end if;
 if not s.auto_renew or s.status not in ('active','trial','payment_failed') then
 update reminders set state='cancelled' where subscription_id=p_id and state='queued';return;end if;
 select * into p from profiles where user_id=s.user_id;
 if not found then return;end if;
 update reminders set state='cancelled' where subscription_id=p_id and state='queued' and (cycle_date<>s.next_renewal_date or not(channel=any(p.channels)));
 foreach off in array array[1,0]::smallint[] loop
  local_time=case off when 1 then coalesce(p.day_before_time,p.reminder_time) else coalesce(p.renewal_day_time,p.reminder_time) end;
  due_at=((s.next_renewal_date-off::int)+local_time) at time zone p.timezone;
  if (s.next_renewal_date-off::int) < (now() at time zone p.timezone)::date then continue;end if;
  foreach ch in array p.channels loop
   insert into reminders(user_id,subscription_id,cycle_date,offset_days,channel,scheduled_at)
   values(s.user_id,s.id,s.next_renewal_date,off,ch,due_at)
   on conflict(subscription_id,cycle_date,offset_days,channel) do update set scheduled_at=excluded.scheduled_at,state='queued'
    where reminders.state in ('queued','cancelled') and reminders.attempts=0;
  end loop;
 end loop;
end $$;
create function public.audit_subscription() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if tg_op='INSERT' then
  insert into subscription_history(user_id,subscription_id,event,after_data) values(new.user_id,new.id,'created',to_jsonb(new));
 else
  insert into subscription_history(user_id,subscription_id,event,before_data,after_data) values(new.user_id,new.id,'updated',to_jsonb(old),to_jsonb(new));
 end if;
 perform sync_reminders(new.id);return new;
end $$;
create trigger subscription_audit after insert or update on public.subscriptions for each row execute function public.audit_subscription();
create function public.profile_reschedule() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare s record;begin
 if not exists(select 1 from pg_timezone_names where name=new.timezone) then raise exception 'invalid timezone';end if;
 for s in select id from subscriptions where user_id=new.user_id loop perform sync_reminders(s.id);end loop;return new;
end $$;
create trigger profile_reschedule after insert or update on public.profiles for each row execute function public.profile_reschedule();
-- Calendar-safe SQL implementation matching lib/renewal.ts.
create function public.next_renewal(p_date date,p_unit text,p_interval int,p_anchor int,p_eom boolean) returns date language plpgsql immutable set search_path=public,pg_temp as $$
declare first_day date;last_day date;begin
 if p_unit='day' then return p_date+p_interval;end if;
 first_day=(date_trunc('month',p_date)+make_interval(months=>p_interval))::date;
 last_day=(first_day+interval '1 month - 1 day')::date;
 return case when p_eom then last_day else first_day+least(p_anchor-1,extract(day from last_day)::int-1) end;
end $$;
-- Atomic save + payment priority changes. All write RPCs derive user from JWT.
create function public.save_subscription(p jsonb,p_payment_ids uuid[],p_expected_revision int default null) returns subscriptions language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid:=auth.uid();sid uuid;old subscriptions;result subscriptions;pid uuid;ord int:=0;old_ids uuid[];
begin
 if u is null then raise exception 'unauthorized';end if;
 if p->>'billing_provider'='direct' and nullif(trim(p->>'app_account'),'') is null then raise exception 'direct account required';end if;
 sid=coalesce((p->>'id')::uuid,gen_random_uuid());
 select * into old from subscriptions where id=sid and user_id=u for update;
 if found and (old.revision is distinct from p_expected_revision or old.status='deleted') then raise exception 'revision conflict';end if;
 if not found and p_expected_revision is not null then raise exception 'not found';end if;
 select array_agg(payment_method_id order by priority) into old_ids from subscription_payments where subscription_id=sid and user_id=u;
 if (p->>'amount')::numeric>0 and coalesce(cardinality(p_payment_ids),0)=0 then raise exception 'primary payment required';end if;
 if cardinality(p_payment_ids)<> (select count(distinct x) from unnest(p_payment_ids) x) then raise exception 'duplicate payment';end if;
 foreach pid in array coalesce(p_payment_ids,'{}'::uuid[]) loop
  if not exists(select 1 from payment_methods where id=pid and user_id=u and active) then raise exception 'invalid payment';end if;
 end loop;
 if not exists(select 1 from profiles where user_id=u) then insert into profiles(user_id) values(u) on conflict do nothing;end if;
 if old.id is null then
 insert into subscriptions(id,user_id,service_id,plan,app_account,category,billing_provider,billing_account_id,store_region,management_url,amount,currency,cycle_unit,cycle_interval,next_renewal_date,anchor_day,anchor_eom,billing_timezone,notes)
 values(sid,u,(p->>'service_id')::uuid,p->>'plan',p->>'app_account',p->>'category',coalesce(p->>'billing_provider','direct'),(p->>'billing_account_id')::uuid,p->>'store_region',p->>'management_url',(p->>'amount')::numeric,p->>'currency',coalesce(p->>'cycle_unit','month'),coalesce((p->>'cycle_interval')::int,1),(p->>'next_renewal_date')::date,extract(day from (p->>'next_renewal_date')::date)::int,coalesce((p->>'anchor_eom')::boolean,false),coalesce(p->>'billing_timezone','Asia/Taipei'),p->>'notes') returning * into result;
 else
 update subscriptions set service_id=(p->>'service_id')::uuid,plan=p->>'plan',app_account=p->>'app_account',category=p->>'category',billing_provider=p->>'billing_provider',billing_account_id=(p->>'billing_account_id')::uuid,store_region=p->>'store_region',management_url=p->>'management_url',amount=(p->>'amount')::numeric,currency=p->>'currency',cycle_unit=p->>'cycle_unit',cycle_interval=(p->>'cycle_interval')::int,
 anchor_day=case when next_renewal_date<>(p->>'next_renewal_date')::date then extract(day from (p->>'next_renewal_date')::date)::int else anchor_day end,
 next_renewal_date=(p->>'next_renewal_date')::date,anchor_eom=coalesce((p->>'anchor_eom')::boolean,false),billing_timezone=p->>'billing_timezone',notes=p->>'notes',revision=revision+1,updated_at=now()
 where id=sid and user_id=u returning * into result;
 end if;
 delete from subscription_payments where subscription_id=sid and user_id=u;
 foreach pid in array coalesce(p_payment_ids,'{}'::uuid[]) loop ord=ord+1;insert into subscription_payments values(sid,u,pid,ord);end loop;
 if coalesce(old_ids,'{}'::uuid[]) is distinct from coalesce(p_payment_ids,'{}'::uuid[]) then
 insert into subscription_history(user_id,subscription_id,event,before_data,after_data) values(u,sid,'payment_order',to_jsonb(old_ids),to_jsonb(p_payment_ids));end if;
 return result;
end $$;
create function public.set_subscription_status(p_id uuid,p_status text,p_expected_revision int) returns subscriptions language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid:=auth.uid();s subscriptions;begin
 if u is null then raise exception 'unauthorized';end if;
 if p_status not in ('active','paused','non_renewing','expired','deleted','payment_failed') then raise exception 'invalid status';end if;
 update subscriptions set status=p_status,auto_renew=p_status in ('active','payment_failed'),revision=revision+1,updated_at=now()
 where id=p_id and user_id=u and revision=p_expected_revision and status<>'deleted' returning * into s;
 if not found then raise exception 'revision conflict';end if;return s;
end $$;
create function public.confirm_renewal(p_id uuid,p_cycle date,p_request uuid,p_amount numeric,p_currency text,p_payment uuid,p_paid_at timestamptz,p_next_date date default null) returns subscriptions language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid:=auth.uid();s subscriptions;n date;existing transactions;begin
 if u is null then raise exception 'unauthorized';end if;
 select * into s from subscriptions where id=p_id and user_id=u for update;
 if not found then raise exception 'not found';end if;
 select * into existing from transactions where user_id=u and request_id=p_request;
 if found then if existing.subscription_id<>p_id or existing.cycle_date<>p_cycle then raise exception 'request conflict';end if;return s;end if;
 if exists(select 1 from transactions where subscription_id=p_id and cycle_date=p_cycle and status='confirmed') then return s;end if;
 if s.next_renewal_date<>p_cycle or s.status not in ('active','payment_failed','trial') then raise exception 'cycle conflict';end if;
 n=coalesce(p_next_date,next_renewal(p_cycle,s.cycle_unit,s.cycle_interval,s.anchor_day,s.anchor_eom));
 if n<=p_cycle then raise exception 'next date must be later';end if;
 insert into transactions(user_id,subscription_id,cycle_date,request_id,amount,currency,payment_method_id,status,paid_at) values(u,p_id,p_cycle,p_request,p_amount,p_currency,p_payment,'confirmed',p_paid_at);
 update subscriptions set next_renewal_date=n,anchor_day=case when p_next_date is not null then extract(day from n)::int else anchor_day end,status='active',auto_renew=true,revision=revision+1,updated_at=now() where id=p_id returning * into s;return s;
end $$;
create function public.record_attempt(p_id uuid,p_cycle date,p_payment uuid,p_outcome text,p_reason text) returns payment_attempts language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid:=auth.uid();a payment_attempts;begin
 if u is null then raise exception 'unauthorized';end if;
 if not exists(select 1 from subscriptions where id=p_id and user_id=u and next_renewal_date=p_cycle and status in ('active','payment_failed','trial')) then raise exception 'cycle conflict'; end if;
 insert into payment_attempts(user_id,subscription_id,cycle_date,payment_method_id,outcome,failure_reason)
 values(u,p_id,p_cycle,p_payment,p_outcome,p_reason) returning * into a;
 if p_outcome='failed' then update subscriptions set status='payment_failed',revision=revision+1,updated_at=now() where id=p_id and user_id=u and next_renewal_date=p_cycle and auto_renew;end if;
 return a;
end $$;
create function public.mark_reminder_read(p_id uuid) returns void language sql security definer set search_path=public,pg_temp as $$update reminders set read_at=now() where id=p_id and user_id=auth.uid() and channel='in_app' and state='sent'$$;
-- Worker-only claim: leases, SKIP LOCKED, uncertain deliveries are never automatically reclaimed.
create function public.claim_reminders(p_limit int default 20) returns setof reminders language plpgsql security definer set search_path=public,pg_temp as $$
begin
 update reminders set state='unknown',last_error='lease expired; reconcile before resend' where state='processing' and lease_until<now();
 update reminders r set state='cancelled' from profiles p where r.user_id=p.user_id and r.state='queued' and (r.cycle_date-r.offset_days::int)<(now() at time zone p.timezone)::date;
 return query with candidates as (
 select r.id from reminders r join subscriptions s on s.id=r.subscription_id
 where r.state='queued' and r.scheduled_at<=now() and r.attempts<3 and s.next_renewal_date=r.cycle_date and s.auto_renew
 order by r.scheduled_at for update of r skip locked limit least(greatest(p_limit,1),100)
 ) update reminders r set state='processing',attempts=r.attempts+1,lease_until=now()+interval '5 minutes',claim_token=gen_random_uuid()
 from candidates c where c.id=r.id returning r.*;
end $$;
grant select,insert,update,delete on public.reminders,public.push_subscriptions,public.notification_deliveries,public.subscriptions,public.profiles to service_role;
revoke select on public.push_subscriptions from authenticated;
revoke select on public.notification_deliveries from authenticated;
-- Default PUBLIC EXECUTE is unsafe for privileged functions.
do $$ declare f record;begin
 for f in select p.oid::regprocedure sig,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('validate_catalog_scope','sync_reminders','audit_subscription','profile_reschedule','next_renewal','save_subscription','set_subscription_status','confirm_renewal','record_attempt','mark_reminder_read','claim_reminders') loop
  execute format('revoke all on function %s from public,anon,authenticated',f.sig);
  if f.proname in ('save_subscription','set_subscription_status','confirm_renewal','record_attempt','mark_reminder_read') then execute format('grant execute on function %s to authenticated',f.sig);end if;
  if f.proname='claim_reminders' then execute format('grant execute on function %s to service_role',f.sig);end if;
 end loop;
end $$;
-- Private icon bucket: app serves short-lived signed URLs, not public uploads.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('custom-icons','custom-icons',false,1048576,array['image/png','image/jpeg','image/webp']) on conflict(id) do nothing;
create policy read_own_icons on storage.objects for select to authenticated using(bucket_id='custom-icons' and (storage.foldername(name))[1]=auth.uid()::text);
create policy insert_own_icons on storage.objects for insert to authenticated with check(bucket_id='custom-icons' and (storage.foldername(name))[1]=auth.uid()::text);
create policy delete_own_icons on storage.objects for delete to authenticated using(bucket_id='custom-icons' and (storage.foldername(name))[1]=auth.uid()::text);
commit;
