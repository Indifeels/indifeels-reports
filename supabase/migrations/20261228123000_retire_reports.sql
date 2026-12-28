-- Retire eight hub reports (owner request, 28 Dec 2026). Settings are archived first so any of them can be restored.
create table if not exists report_private.retired_reports(
  kind text not null, report_id text not null, data jsonb not null, retired_at timestamptz not null default now());
alter table report_private.retired_reports enable row level security;
revoke all on report_private.retired_reports from public, anon, authenticated;
do $$
declare ids text[] := array['marketing-analysis','google-ads-test','google-tracked','procurement','command-centre','footwear','seo-report','seo-intelligence'];
begin
  insert into report_private.retired_reports(kind,report_id,data)
    select 'report', id, to_jsonb(t) from public.reports t where id = any(ids)
    union all select 'key', report_id, to_jsonb(t) from public.report_keys t where report_id = any(ids)
    union all select 'access', report_id, to_jsonb(t) from public.user_reports t where report_id = any(ids)
    union all select 'control', report_id, to_jsonb(t) from public.report_refresh_control t where report_id = any(ids)
    union all select 'schedule', report_id, to_jsonb(t) from public.report_schedules t where report_id = any(ids)
    union all select 'run', report_id, to_jsonb(t) from public.report_refresh_runs t where report_id = any(ids);
  delete from public.report_refresh_runs where report_id = any(ids);
  delete from public.reports where id = any(ids);
end $$;
