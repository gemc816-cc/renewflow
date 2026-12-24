begin;
-- Nullable until initial browser/OS selection is persisted; existing users keep preferences.
alter table public.profiles add column locale text check(locale in ('zh-TW','en','ja','ko','th','id','es','pt','vi'));
-- Language-only saves should not cancel or reorder reminder jobs.
create or replace function public.profile_reschedule() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare s record;begin
 if not exists(select 1 from pg_timezone_names where name=new.timezone) then raise exception 'invalid timezone';end if;
 if tg_op='UPDATE' and old.timezone=new.timezone and old.reminder_time=new.reminder_time
   and old.day_before_time is not distinct from new.day_before_time
   and old.renewal_day_time is not distinct from new.renewal_day_time
   and old.channels=new.channels then return new;end if;
 for s in select id from subscriptions where user_id=new.user_id loop perform sync_reminders(s.id);end loop;return new;
end $$;
commit;
