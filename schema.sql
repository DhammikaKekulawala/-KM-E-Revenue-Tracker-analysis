-- ============================================================
--  Revenue Tracker — database schema
--  Run this once in Supabase:  Dashboard -> SQL Editor -> New query -> paste -> Run
-- ============================================================

-- 1) Master data: one row per user holding the two unit rates
create table if not exists public.settings (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  km_rate    numeric not null default 0,   -- KM meter unit value  (cost per km)
  e_rate     numeric not null default 0,   -- E meter unit value   (cost per electric unit)
  updated_at timestamptz not null default now()
);

-- 2) Daily entries: KM readings + E-meter readings + earning, one row per day
create table if not exists public.entries (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  entry_date    date not null,
  km_start      numeric not null default 0,
  km_end        numeric not null default 0,
  e_start       numeric not null default 0,
  e_end         numeric not null default 0,
  total_earning numeric not null default 0,
  created_at    timestamptz not null default now(),
  unique (user_id, entry_date)   -- one entry per day per user
);

create index if not exists entries_user_date_idx
  on public.entries (user_id, entry_date desc);

-- ============================================================
--  Row Level Security — each user can only see and touch their own rows
-- ============================================================
alter table public.settings enable row level security;
alter table public.entries  enable row level security;

drop policy if exists "own settings" on public.settings;
create policy "own settings" on public.settings
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "own entries" on public.entries;
create policy "own entries" on public.entries
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
