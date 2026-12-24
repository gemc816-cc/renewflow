-- In Supabase Dashboard enable pg_cron, pg_net and Vault.
-- Add two Vault secrets manually: renewflow_url=https://YOUR_APP.vercel.app and renewflow_cron_secret=matching CRON_SECRET.
select cron.schedule('renewflow-reminders','* * * * *',$$
 select net.http_post(
 url := (select decrypted_secret from vault.decrypted_secrets where name='renewflow_url') || '/api/cron/reminders',
 headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='renewflow_cron_secret')),
 body := '{}'::jsonb, timeout_milliseconds := 55000);
$$);
