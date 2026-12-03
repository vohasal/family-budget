-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run

create table if not exists public.budget (
  id          text primary key,
  data        jsonb not null,
  updated_at  timestamptz not null default now(),
  updated_by  text
);

alter table public.budget enable row level security;

-- Доступ только вошедшим пользователям (регистрацию новых отключить в Authentication → Sign In / Providers)
drop policy if exists "budget: authenticated full access" on public.budget;
create policy "budget: authenticated full access"
  on public.budget for all
  to authenticated
  using (true)
  with check (true);

-- Живая синхронизация между телефонами
alter publication supabase_realtime add table public.budget;
