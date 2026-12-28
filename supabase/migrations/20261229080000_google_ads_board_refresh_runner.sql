-- Refresh button for the Google Ads Control Board: connect its GitHub workflow as the runner.
insert into public.report_refresh_control(report_id,enabled,time_enabled,trigger_enabled,runner,runner_note)
values('google-ads-board',true,false,false,'google-ads-board.yml','Reads Google Ads, GA4, Search Console and Shopify, then republishes.')
on conflict (report_id) do update set runner=excluded.runner,runner_note=excluded.runner_note;
