begin;
alter table public.profiles add column display_name text not null default 'Renewflow', add column username text, add column bio text not null default '', add column avatar_path text, add column created_at timestamptz not null default now(), add column username_changed_at timestamptz, add column password_changed_at timestamptz;
create function public.valid_username(p text) returns boolean language sql immutable set search_path=pg_catalog as $$
select p ~ '^[a-z0-9][a-z0-9_.]{1,28}[a-z0-9]$' and p <> all(array['admin','administrator','support','renewflow','root','system','security','help','staff','api','login','account','profile','settings','moderator','official'])
$$;
revoke all on function public.valid_username(text) from public;
grant execute on function public.valid_username(text) to authenticated;
-- Deterministic default, without exposing email or other account details; collision retry.
create function public.default_username(p_user uuid) returns text language plpgsql volatile security definer set search_path=public,pg_temp as $$
declare candidate text:='user_'||left(replace(p_user::text,'-',''),25);
begin
 while exists(select 1 from profiles where username=candidate and user_id<>p_user) loop candidate:='user_'||left(replace(gen_random_uuid()::text,'-',''),25);end loop;
 return candidate;
end $$;
revoke all on function public.default_username(uuid) from public,anon,authenticated;
-- Backfill sequentially, also covering an unlikely truncated UUID collision.
do $$ declare p record;begin
 for p in select user_id from profiles order by user_id loop
  update profiles set username=default_username(p.user_id),created_at=coalesce((select nullif(to_jsonb(u)->>'created_at','')::timestamptz from auth.users u where u.id=p.user_id),now()) where user_id=p.user_id;
 end loop;
end $$;
alter table public.profiles alter column username set not null;
create unique index profiles_username_ci on public.profiles(lower(username));
alter table public.profiles add constraint profile_username_valid check(public.valid_username(username)), add constraint profile_name_valid check(char_length(btrim(display_name)) between 1 and 60 and display_name !~ '[[:cntrl:]]'), add constraint profile_bio_valid check(char_length(bio)<=200), add constraint profile_avatar_own check(avatar_path is null or avatar_path ~ ('^'||user_id::text||'/[a-f0-9-]+[.]jpg$'));
create function public.profile_metadata() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if tg_op='INSERT' then
  if new.username is null then new.username:=default_username(new.user_id);end if;
  new.created_at:=coalesce((select nullif(to_jsonb(u)->>'created_at','')::timestamptz from auth.users u where u.id=new.user_id),now());
 else
  new.created_at:=old.created_at;
  if new.username is distinct from old.username then
   if old.username_changed_at is not null and old.username_changed_at>now()-interval '7 days' then raise exception 'profileUsernameCooldown';end if;
   new.username_changed_at:=now();
  else new.username_changed_at:=old.username_changed_at;end if;
 end if;
 new.updated_at:=now();return new;
end $$;
revoke all on function public.profile_metadata() from public,anon,authenticated;
create trigger profile_metadata before insert or update on public.profiles for each row execute function public.profile_metadata();
-- Existing confirmed accounts without a profile are filled when seed currencies exist.
insert into profiles(user_id) select id from auth.users where exists(select 1 from currencies where code='TWD') on conflict do nothing;
-- Restrict direct API updates to preferences. Sensitive metadata is written by RPCs.
revoke insert,update on public.profiles from authenticated;
grant insert(user_id,locale,timezone,reminder_time,day_before_time,renewal_day_time,channels,display_currency,offline_enabled),update(locale,timezone,reminder_time,day_before_time,renewal_day_time,channels,display_currency,offline_enabled,user_id) on public.profiles to authenticated;
create table public.profile_security_events(
 id bigint generated always as identity primary key,user_id uuid not null references auth.users on delete cascade,event text not null check(event in ('profile_updated','avatar_changed','avatar_removed','email_requested','email_resent','email_cancelled','email_changed','password_changed','sessions_revoked')),created_at timestamptz not null default now()
);
create index profile_security_owner on public.profile_security_events(user_id,created_at desc);
alter table public.profile_security_events enable row level security;
revoke all on public.profile_security_events from anon,authenticated;
grant select on public.profile_security_events to authenticated;
create policy owner_read on public.profile_security_events for select to authenticated using(user_id=(select auth.uid()));
create table public.profile_action_limits(user_id uuid not null references auth.users on delete cascade, action text not null,window_at timestamptz not null default now(),hits integer not null,primary key(user_id,action));
alter table public.profile_action_limits enable row level security;
revoke all on public.profile_action_limits from anon,authenticated;
create function public.profile_rate_check(p_user uuid,p_action text,p_max int,p_seconds int) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare count_now int;
begin
 insert into profile_action_limits values(p_user,p_action,now(),1) on conflict(user_id,action) do update set
 hits=case when profile_action_limits.window_at<now()-make_interval(secs=>p_seconds) then 1 else profile_action_limits.hits+1 end,
 window_at=case when profile_action_limits.window_at<now()-make_interval(secs=>p_seconds) then now() else profile_action_limits.window_at end returning hits into count_now;
 return count_now<=p_max;
end $$;
revoke all on function public.profile_rate_check(uuid,text,int,int) from public,anon,authenticated;
grant execute on function public.profile_rate_check(uuid,text,int,int) to service_role;
create function public.username_available(p_username text) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid:=auth.uid();candidate text:=lower(btrim(p_username));
begin
 if u is null or not exists(select 1 from auth.users where id=u and email_confirmed_at is not null) then raise exception 'Unauthorized';end if;
 if not profile_rate_check(u,'username_check',60,60) then raise exception 'authRateLimit';end if;
 return valid_username(candidate) and not exists(select 1 from profiles where lower(username)=candidate and user_id<>u);
end $$;
revoke all on function public.username_available(text) from public,anon,authenticated;
grant execute on function public.username_available(text) to authenticated;
create function public.save_profile(p_name text,p_username text,p_bio text) returns public.profiles language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid:=auth.uid();r profiles;
begin
 if u is null or not exists(select 1 from auth.users where id=u and email_confirmed_at is not null) then raise exception 'Unauthorized';end if;
 if not profile_rate_check(u,'profile_save',20,60) then raise exception 'authRateLimit';end if;
 insert into profiles(user_id) values(u) on conflict do nothing;
 if not valid_username(lower(btrim(p_username))) then raise exception 'profileBadUsername';end if;
 if char_length(btrim(p_name)) not between 1 and 60 or p_name ~ '[[:cntrl:]]' then raise exception 'profileBadName';end if;
 if char_length(btrim(p_bio))>200 then raise exception 'profileBadBio';end if;
 update profiles set display_name=btrim(p_name),username=lower(btrim(p_username)),bio=btrim(p_bio) where user_id=u returning * into r;
 insert into profile_security_events(user_id,event) values(u,'profile_updated');return r;
exception when unique_violation then raise exception 'profileUsernameTaken';
end $$;
revoke all on function public.save_profile(text,text,text) from public,anon,authenticated;
grant execute on function public.save_profile(text,text,text) to authenticated;
create function public.set_profile_avatar(p_path text,p_expected text) returns public.profiles language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid:=auth.uid();r profiles;
begin
 if u is null or not exists(select 1 from auth.users where id=u and email_confirmed_at is not null) then raise exception 'Unauthorized';end if;
 if p_path is not null and (p_path !~ ('^'||u::text||'/[a-f0-9-]+[.]jpg$') or not exists(select 1 from storage.objects where bucket_id='avatars' and name=p_path)) then raise exception 'profileAvatarFile';end if;
 update profiles set avatar_path=p_path where user_id=u and avatar_path is not distinct from p_expected returning * into r;
 if not found then raise exception 'revision conflict';end if;
 insert into profile_security_events(user_id,event) values(u,case when p_path is null then 'avatar_removed' else 'avatar_changed' end);return r;
end $$;
revoke all on function public.set_profile_avatar(text,text) from public,anon,authenticated;
grant execute on function public.set_profile_avatar(text,text) to authenticated;
create function public.record_profile_security(p_user uuid,p_event text) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 insert into profile_security_events(user_id,event) values(p_user,p_event);
 if p_event='password_changed' then update profiles set password_changed_at=now() where user_id=p_user;end if;
end $$;
revoke all on function public.record_profile_security(uuid,text) from public,anon,authenticated;
grant execute on function public.record_profile_security(uuid,text) to service_role;
-- GoTrue has no documented cancellation API. Explicitly invalidate outstanding change tokens
-- only when the expected pending address matches. Fail closed on unsupported auth schema.
create function public.cancel_pending_email(p_user uuid,p_expected text) returns boolean language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare affected int;
begin
 if (select count(*) from information_schema.columns where table_schema='auth' and table_name='users' and column_name in ('email_change','email_change_token_new','email_change_token_current','email_change_confirm_status','email_change_sent_at'))<>5 then raise exception 'profileCancelUnsupported';end if;
 execute 'update auth.users set email_change='''', email_change_token_new='''',email_change_token_current='''',email_change_confirm_status=0,email_change_sent_at=null where id=$1 and email_change=$2 and email_change<>''''' using p_user,p_expected;
 get diagnostics affected=row_count;return affected=1;
end $$;
revoke all on function public.cancel_pending_email(uuid,text) from public,anon,authenticated;
grant execute on function public.cancel_pending_email(uuid,text) to service_role;
-- Record confirmed auth email change (not a pending request); read values generically for local SQL fixtures.
create function public.audit_auth_email() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if (to_jsonb(old)->>'email') is distinct from (to_jsonb(new)->>'email') and exists(select 1 from profiles where user_id=new.id) then
  insert into profile_security_events(user_id,event) values(new.id,'email_changed');
 end if;return new;
end $$;
revoke all on function public.audit_auth_email() from public,anon,authenticated;
create trigger renewflow_audit_email after update on auth.users for each row execute function public.audit_auth_email();
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('avatars','avatars',false,184320,array['image/jpeg']) on conflict(id) do update set public=false,file_size_limit=184320,allowed_mime_types=array['image/jpeg'];
create policy avatar_read_own on storage.objects for select to authenticated using(bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text);
create policy avatar_insert_own on storage.objects for insert to authenticated with check(bucket_id='avatars' and name ~ ('^'||auth.uid()::text||'/[a-f0-9-]+[.]jpg$'));
create policy avatar_delete_own on storage.objects for delete to authenticated using(bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text);
commit;
