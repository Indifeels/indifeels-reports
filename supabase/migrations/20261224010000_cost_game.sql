-- PCID Cost game: product list cache, save log and sync marker. Only the cost-tag function (service role) reads or writes them.
create table public.cost_products(
  product_id text primary key, title text not null default '', handle text not null default '', status text,
  stock int not null default 0, published timestamptz, img text not null default '', collections text[] not null default '{}',
  pcid text not null default '', ship text not null default '', synced_at timestamptz not null default now()
);
create table public.cost_log(
  id bigint generated always as identity primary key, product_id text not null, title text,
  old_pcid text, old_ship text, new_pcid text, new_ship text, newly_done boolean not null default false,
  by_user uuid, at timestamptz not null default now()
);
create table public.cost_sync(id int primary key default 1 check (id=1), at timestamptz);
alter table public.cost_products enable row level security;
alter table public.cost_log enable row level security;
alter table public.cost_sync enable row level security;
grant all on public.cost_products, public.cost_log, public.cost_sync to service_role;

insert into public.reports(id,title,description,sort,category_id,admin_only) values
  ('cost-game','PCID Cost','Fill each product''s PCID cost (rupees) and shipping cost (dollars); 70 a week',34,'stock',false)
  on conflict (id) do nothing;
-- the page is built with STOCK_KEY, the same key as the colour game
insert into public.report_keys(report_id,key_b64)
  select 'cost-game', key_b64 from public.report_keys where report_id='color-game' on conflict (report_id) do nothing;
