-- Applied to the reports project. Reference migration, do not replay.
create function public.veronica_browser(t public.cc_decisions) returns boolean
language sql immutable set search_path='' as $$
select coalesce(t.bot in ('Veronica · SEO','veronica','seo') and (
 t.payload->>'browser'='true' or t.area='Google reviews' or nullif(t.payload->>'sem_area','') is not null
 or lower(t.payload->>'board')='semrush' or (coalesce(t.area,'')||' '||t.id||' '||t.title||' '||coalesce(t.change_detail,'')||' '||coalesce(t.thread->-1->>'text','')) ~* 'sem[ -]?rush|^sem-| sem-'),false)
$$;
revoke all on function public.veronica_browser(public.cc_decisions) from public,anon,authenticated;
create table public.veronica_link(
 singleton boolean primary key default true check(singleton), fingerprint text, seen timestamptz,
 job text, claim uuid, until_at timestamptz, snapshot_at timestamptz, mode text);
alter table public.veronica_link enable row level security;
revoke all on public.veronica_link from public,anon,authenticated;
insert into public.veronica_link default values;
create function public.veronica_control(code text default null) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'Admin required'; end if;
 if code is not null then
  if code<>'' and code !~ '^[a-f0-9]{64}$' then raise exception 'Invalid pairing fingerprint'; end if;
  update public.veronica_link set fingerprint=nullif(code,''),seen=null where job is null;
  if not found then raise exception 'Worker busy. Wait for completion or lease expiry.'; end if;
 end if;
 return (select jsonb_build_object('paired',fingerprint is not null,'seen',seen,'job',job,'mode',mode) from public.veronica_link);
end $$;
revoke all on function public.veronica_control(text) from public,anon;
grant execute on function public.veronica_control(text) to authenticated;
create function public.veronica_expire() returns void language plpgsql security definer set search_path='' as $$
declare w public.veronica_link;
begin
 select * into w from public.veronica_link where until_at<now() for update;
 if not found then return; end if;
 update public.cc_decisions set work_state=case when w.mode='research' then 'help' else work_state end,
 awaiting='owner',updated_at=now(),thread=thread||jsonb_build_object('by','agent','action','Question','text','Worker timed out. Check the PC and retry. No completion confirmed.','at',now())
 where id=w.job and ((w.mode='research' and status='approved' and work_state='working') or (w.mode='ask' and awaiting='agent' and thread->-1->>'action'='Ask'));
 update public.veronica_link set job=null,claim=null,until_at=null,mode=null;
end $$;
revoke all on function public.veronica_expire() from public,anon,authenticated;
CREATE OR REPLACE FUNCTION public.bot_fire(p_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare v_url text; v_token text; v_req bigint;
begin
  update cc_decisions set work_state='start', start_at=now(), fire_request=null, result_note=null, awaiting=null, updated_at=now(), payload=coalesce(payload,'{}'::jsonb)||'{"browser":true}'::jsonb,
    thread=coalesce(thread,'[]'::jsonb)||jsonb_build_object('at',now(),'by','agent','action','Reviewed','text','Queued for Chrome. Waiting for a worker to accept this task.')
  where id=p_id and public.veronica_browser(cc_decisions) and bot in ('Veronica · SEO','veronica','seo');
  if found then return; end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name='routine_fire_url';
  select decrypted_secret into v_token from vault.decrypted_secrets where name='routine_fire_token';
  if v_url is null or v_token is null then raise exception 'Instant start is not connected yet'; end if;
  if v_url !~ '^https://api\.anthropic\.com/v1/claude_code/routines/[A-Za-z0-9_-]+/fire$' then raise exception 'The saved start address is not a Claude address'; end if;
  select net.http_post(
    url := v_url,
    headers := jsonb_build_object('Authorization','Bearer '||v_token,'anthropic-version','2023-06-01','anthropic-beta','experimental-cc-routine-2026-04-01','Content-Type','application/json'),
    body := jsonb_build_object('text','Start pressed for task '||p_id)
  ) into v_req;
  update cc_decisions set work_state='start', start_at=now(), fire_request=v_req, awaiting=null, updated_at=now() where id=p_id;
end $function$
;
CREATE OR REPLACE FUNCTION public.bot_no_auto_queue()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if new.work_state is distinct from old.work_state then new.updated_at := now(); end if;
  if old.work_state in ('start','working') and new.work_state='scheduled' then
    if old.work_state='start' and old.fire_request is null and old.payload->>'browser'='true' then
      new := old;
    else
      new.work_state := 'help';
      new.awaiting := 'owner';
      new.start_at := null;
      new.result_note := 'Automatic rescheduling blocked. Check the previous attempt before retrying.';
      new.thread := old.thread || jsonb_build_object('at',now(),'by','agent','action','Question','text',new.result_note);
    end if;
  end if;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.bot_dispatch()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_id text;
begin
  perform pg_advisory_xact_lock(hashtext('bot_start'));
  perform public.veronica_expire();
  update cc_decisions c set work_state='help', awaiting='owner', updated_at=now(),
    result_note='Start failed: '||coalesce(r.status_code::text, r.error_msg, 'no reply')
  from net._http_response r
  where c.status='approved' and c.work_state='start' and c.fire_request=r.id and coalesce(r.status_code,0) not between 200 and 299;
  update cc_decisions set work_state='help', awaiting='owner', updated_at=now(), result_note='Run did not finish in time'
  where status='approved' and work_state in ('start','working')
    and not (work_state='start' and fire_request is null and coalesce(payload->>'browser','')='true') and updated_at < now() - interval '2 hours';

  if exists(select 1 from cc_decisions where status='approved' and work_state in ('start','working')
      and not (work_state='start' and fire_request is null and coalesce(payload->>'browser','')='true')) then return; end if;
  select c.id into v_id from cc_decisions c
   where c.status='approved' and c.work_state='scheduled' and c.start_at<=now()
     and not exists(select 1 from cc_decisions d where d.id=c.depends_on and d.status not in ('applied','seen','rejected','cancelled'))
   order by c.start_at, c.director_rank nulls last limit 1;
  if v_id is null then return; end if;
  begin
    perform public.bot_fire(v_id);
  exception when others then
    update cc_decisions set work_state='help', awaiting='owner', updated_at=now(), result_note=sqlerrm where id=v_id;
  end;
end $function$
;
create function public.veronica_poll(secret text, receipt uuid default null, answer text default null, ping boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare w public.veronica_link; t public.cc_decisions; kind text; ticket uuid; ok boolean;
begin
 if secret is null or length(secret)<>64 then raise exception 'Not paired'; end if;
 select * into w from public.veronica_link where fingerprint=encode(sha256(convert_to(secret,'UTF8')),'hex') for update;
 if not found then raise exception 'Not paired'; end if;
 update public.veronica_link set seen=now();
 if ping then return '{"alive":true}'; end if;
 if receipt is not null then
   if w.claim is distinct from receipt or w.until_at<now() or nullif(trim(answer),'') is null then raise exception 'Expired or invalid reply'; end if;
   update public.cc_decisions set updated_at=now(),
     work_state=case when w.mode='research' then 'help' else work_state end,
     awaiting='owner',thread=thread||jsonb_build_object('by','agent','at',now(),'action',case when w.mode='ask' then 'Reply' else 'Check result' end,'text',left(answer,6000))
   where id=w.job and ((w.mode='research' and status='approved' and work_state='working')
     or (w.mode='ask' and awaiting='agent' and thread->-1->>'action'='Ask' and updated_at=w.snapshot_at));
   ok:=found;
   update public.veronica_link set job=null,claim=null,until_at=null,mode=null,snapshot_at=null;
   return jsonb_build_object('saved',ok);
 end if;
 if w.job is not null then return '{}'; end if;
 select * into t from public.cc_decisions c where bot in ('Veronica · SEO','veronica','seo')
 and ((status='approved' and work_state='start' and fire_request is null and payload->>'browser'='true'
 and not exists(select 1 from public.cc_decisions d where d.id=c.depends_on and d.status not in ('applied','seen','cancelled','rejected')))
 or (awaiting='agent' and thread->-1->>'action'='Ask' and status in ('pending','approved','acknowledged','applied','failed') and coalesce(work_state,'') in ('','help')))
 order by updated_at, director_rank nulls last limit 1 for update skip locked;
 if not found then return '{}'; end if;
 kind:=case when t.work_state='start' then 'research' else 'ask' end;
 if kind='research' then
   update public.cc_decisions set work_state='working',updated_at=now() where id=t.id;
 end if;
 ticket:=gen_random_uuid();
 update public.veronica_link set job=t.id,claim=ticket,mode=kind,until_at=now()+interval '10 minutes',snapshot_at=t.updated_at;
 return jsonb_build_object('receipt',ticket,'mode',kind,'browser',public.veronica_browser(t),
 'card',jsonb_build_object('title',t.title,'why',t.why,'plan',t.change_detail,'area',t.area,
 'messages',(select jsonb_agg(x order by n) from jsonb_array_elements(t.thread) with ordinality e(x,n) where n>jsonb_array_length(t.thread)-8)));
end $$;
revoke all on function public.veronica_poll(text,uuid,text,boolean) from public;
grant execute on function public.veronica_poll(text,uuid,text,boolean) to anon,authenticated;
notify pgrst,'reload schema';
do $test$
declare k text:=repeat('a',64); j jsonb; x text:='pilot-'||gen_random_uuid()::text;
begin
 begin
 update public.veronica_link set fingerprint=encode(sha256(convert_to(k,'UTF8')),'hex');
 insert into public.cc_decisions(id,bot,title,status,payload) values(x,'Veronica · SEO','Pilot','approved','{"sem_area":"positions"}');
 if not (select public.veronica_browser(c) from public.cc_decisions c where id=x) then raise exception 'routing'; end if;
 perform public.bot_fire(x);
 update public.cc_decisions set work_state='scheduled' where id=x;
 if not exists(select 1 from public.cc_decisions where id=x and work_state='start' and fire_request is null) then raise exception 'queue lost'; end if;
 j:=public.veronica_poll(k);
 if j->>'mode' is distinct from 'research' or public.veronica_poll(k)<>'{}'::jsonb then raise exception 'claim'; end if;
 if (public.veronica_poll(k,(j->>'receipt')::uuid,'Test result')->>'saved') is distinct from 'true' then raise exception 'reply'; end if;
 update public.cc_decisions set status='pending',work_state=null,awaiting='agent',updated_at=now(),thread='[{"action":"Ask","text":"Test"}]' where id=x;
 j:=public.veronica_poll(k);
 if j->>'mode' is distinct from 'ask' then raise exception 'question'; end if;
 perform public.veronica_poll(k,(j->>'receipt')::uuid,'Answer');
 if not exists(select 1 from public.cc_decisions where id=x and status='pending' and awaiting='owner' and thread->-1->>'text'='Answer') then raise exception 'answer'; end if;
 raise exception using errcode='P7777';
 exception when sqlstate 'P7777' then null;
 end;
end $test$;