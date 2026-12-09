alter table public.stock_takes add column if not exists adjust jsonb not null default '{}'::jsonb;

-- apply one set of "sold / added since" changes, once; counts are changed by difference so scans made meanwhile are kept
create or replace function public.st_adjust(p_id text, p_prev_at text, p_now text, p_entry jsonb)
returns boolean language plpgsql set search_path to 'public' as $$
declare r public.stock_takes%rowtype; e jsonb; k text; n int; ent jsonb;
begin
  select * into r from public.stock_takes where id = p_id for update;
  if not found or r.pushed_at is not null or r.status = 'cancelled' then return false; end if;
  if coalesce(r.adjust ->> 'at', '') <> coalesce(p_prev_at, '') then return false; end if;
  ent := coalesce(r.adjust -> 'entries', '[]'::jsonb);
  if p_entry is not null then
    for e in select * from jsonb_array_elements(p_entry -> 'rows') loop
      k := e ->> 'vid';
      if exists (select 1 from jsonb_array_elements(r.vids) x where x ->> 0 = k) then
        r.vids := (select jsonb_agg(case when x ->> 0 = k then jsonb_build_array(k, greatest(0, (e ->> 'to')::int)) else x end order by o) from jsonb_array_elements(r.vids) with ordinality as t(x, o));
      else
        r.vids := r.vids || jsonb_build_array(jsonb_build_array(k, greatest(0, (e ->> 'to')::int)));
      end if;
      n := greatest(0, coalesce((r.counts ->> k)::int, 0) + (e ->> 'cd')::int);
      if (e ->> 'cd')::int <> 0 then r.counts := jsonb_set(r.counts, array[k], to_jsonb(n), true); end if;
    end loop;
    ent := ent || jsonb_build_array(p_entry);
  end if;
  update public.stock_takes set vids = r.vids, counts = r.counts, adjust = jsonb_build_object('at', p_now, 'entries', ent) where id = p_id;
  return true;
end $$;

-- added pieces: counted already (false, default) or to be scanned by hand (true)
create or replace function public.st_adjust_choose(p_id text, p_at text, p_count_them boolean)
returns void language plpgsql set search_path to 'public' as $$
declare r public.stock_takes%rowtype; ent jsonb; i int; e jsonb; k text; n int;
begin
  select * into r from public.stock_takes where id = p_id for update;
  if not found or r.pushed_at is not null or r.status = 'cancelled' then return; end if;
  ent := coalesce(r.adjust -> 'entries', '[]'::jsonb);
  for i in 0 .. jsonb_array_length(ent) - 1 loop
    if ent -> i ->> 'at' = p_at and coalesce((ent -> i ->> 'countThem')::boolean, false) <> p_count_them then
      for e in select * from jsonb_array_elements(ent -> i -> 'rows') loop
        k := e ->> 'vid';
        if coalesce((e ->> 'ca')::int, 0) > 0 then
          n := greatest(0, coalesce((r.counts ->> k)::int, 0) + (case when p_count_them then -1 else 1 end) * (e ->> 'ca')::int);
          r.counts := jsonb_set(r.counts, array[k], to_jsonb(n), true);
        end if;
      end loop;
      ent := jsonb_set(ent, array[i::text, 'countThem'], to_jsonb(p_count_them));
    end if;
  end loop;
  update public.stock_takes set counts = r.counts, adjust = jsonb_set(r.adjust, '{entries}', ent) where id = p_id;
end $$;

revoke all on function public.st_adjust(text, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.st_adjust_choose(text, text, boolean) from public, anon, authenticated;
grant execute on function public.st_adjust(text, text, text, jsonb) to service_role;
grant execute on function public.st_adjust_choose(text, text, boolean) to service_role;
