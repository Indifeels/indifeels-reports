-- Refresh button for the Facebook Posting Bot: connect its GitHub workflow as the runner.
insert into public.report_refresh_control(report_id,enabled,time_enabled,trigger_enabled,runner,runner_note)
values('fb-posting-bot',true,false,false,'fb-posting-bot.yml','Fetches GA4 sessions and Shopify orders per group code, then republishes.')
on conflict (report_id) do update set runner=excluded.runner,runner_note=excluded.runner_note;
