-- Google Ads Control Board: admin-only report with its own key.
insert into public.reports(id,title,description,sort,category_id,admin_only) values ('google-ads-board','Google Ads Control Board','Simar AI setup: spend, revenue, ROAS and profit, the 50-step journey, and campaigns ready to run.',2,'marketing',true) on conflict (id) do nothing;
insert into public.report_keys(report_id,key_b64) values ('google-ads-board', encode(extensions.gen_random_bytes(32),'base64')) on conflict (report_id) do nothing;
