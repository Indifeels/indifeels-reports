-- Facebook Posting Bot: group entry questions the bot raises, and the owner's saved answers (admin only).
create table if not exists public.fbbot_questions (
  id bigint generated always as identity primary key,
  group_code text, group_name text,
  question text not null,
  answer text check (answer is null or length(answer) <= 2000),
  status text not null default 'open' check (status in ('open','answered','used')),
  created_at timestamptz not null default now(),
  answered_at timestamptz
);
alter table public.fbbot_questions enable row level security;
revoke all on public.fbbot_questions from anon;
grant select, update on public.fbbot_questions to authenticated;
grant select, insert, update, delete on public.fbbot_questions to service_role;
create policy fbbot_questions_admin on public.fbbot_questions for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
