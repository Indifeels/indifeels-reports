-- Facebook Posting Bot: refresh daily at 4 am, 2 pm and 8 pm (Melbourne).
update public.report_refresh_control set time_enabled=true, updated_at=now() where report_id='fb-posting-bot';
insert into public.report_schedules(report_id,kind,frequency,start_date,start_time,next_at)
select 'fb-posting-bot','time','daily',current_date,t,public.report_next_refresh('daily',current_date,t,null,now())
from (values (time '04:00'),(time '14:00'),(time '20:00')) v(t)
where not exists (select 1 from public.report_schedules s where s.report_id='fb-posting-bot' and s.kind='time' and s.start_time=v.t);
