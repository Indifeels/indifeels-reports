-- Indifeels Facebook Posting Bot report (admin-only, Command Centre).
insert into public.reports(id,title,description,sort,category_id,admin_only) values ('fb-posting-bot','Indifeels Facebook Posting Bot','Approval-based Facebook group posting: profile, photos, caption, tracking and daily results',2,'command',true) on conflict (id) do nothing;
insert into public.report_keys(report_id,key_b64) values ('fb-posting-bot', encode(extensions.gen_random_bytes(32),'base64')) on conflict (report_id) do nothing;
