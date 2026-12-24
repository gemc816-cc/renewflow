-- Run as postgres in a disposable local Supabase instance AFTER migration and seed.
begin;
do $$ begin
 if public.next_renewal('2027-01-31','month',1,31,false) <> '2027-02-28'::date then raise exception 'Jan clamp';end if;
 if public.next_renewal('2027-02-28','month',1,31,false) <> '2027-03-31'::date then raise exception 'anchor restore';end if;
 if public.next_renewal('2027-02-28','month',12,29,false) <> '2028-02-29'::date then raise exception 'leap';end if;
 if not exists(select 1 from information_schema.columns where table_schema='public' and table_name='profiles' and column_name='locale') then raise exception 'locale migration missing';end if;
 if (select count(*) from public.currencies where pin_order is not null)<>10 then raise exception 'pins';end if;
 if has_function_privilege('authenticated','public.claim_reminders(integer)','EXECUTE') then raise exception 'worker permission leak';end if;
 if has_table_privilege('authenticated','public.transactions','INSERT') then raise exception 'transaction insert bypass';end if;
 if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relname in ('subscriptions','transactions','reminders','payment_methods','profiles','services','institutions') and not c.relrowsecurity) then raise exception 'RLS missing';end if;
end $$;
rollback;
