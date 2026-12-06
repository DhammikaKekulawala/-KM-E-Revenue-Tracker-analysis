-- ============================================================
--  Revenue Tracker — database schema (FRESH INSTALL)
--  Run this once in Supabase:  Dashboard -> SQL Editor -> New query -> paste -> Run
--
--  Already have the old database (entries.e_start / e_end + settings.e_rate)?
--  Do NOT run this file — run migrations/001_multiple_e_readings.sql instead.
-- ============================================================

-- 1) Master data: one row per user holding the KM rate
--    (E rates are entered per E-meter reading, see e_readings below)
create table if not exists public.settings (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  km_rate    numeric not null default 0,   -- KM meter unit value  (cost per km)
  updated_at timestamptz not null default now()
);

-- 2) Daily entries: KM readings + earning, one row per day
create table if not exists public.entries (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  entry_date    date not null,
  km_start      numeric not null default 0,
  km_end        numeric not null default 0,
  total_earning numeric not null default 0,
  created_at    timestamptz not null default now(),
  unique (user_id, entry_date)   -- one entry per day per user
);

create index if not exists entries_user_date_idx
  on public.entries (user_id, entry_date desc);

-- 3) E-meter readings: many per day, each with its own rate
--      120 -> 130 @ 100 = 1000
--      130 -> 140 @ 120 = 1200
--      140 -> 150 @  90 =  900   => electrical expense 3100
create table if not exists public.e_readings (
  id         uuid primary key default gen_random_uuid(),
  entry_id   uuid not null references public.entries (id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  seq        int  not null default 1,
  e_start    numeric not null,
  e_end      numeric not null,
  e_rate     numeric not null default 0,
  created_at timestamptz not null default now(),
  unique (entry_id, seq),
  constraint e_readings_end_ge_start check (e_end >= e_start),
  constraint e_readings_rate_ge_0    check (e_rate >= 0)
);

create index if not exists e_readings_entry_idx on public.e_readings (entry_id);

-- ============================================================
--  Row Level Security — each user can only see and touch their own rows
-- ============================================================
alter table public.settings   enable row level security;
alter table public.entries    enable row level security;
alter table public.e_readings enable row level security;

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

drop policy if exists "own e_readings" on public.e_readings;
create policy "own e_readings" on public.e_readings
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ============================================================
--  save_entry(): saves a day + all its E readings in one transaction
-- ============================================================
create or replace function public.save_entry(
  p_entry_date    date,
  p_km_start      numeric,
  p_km_end        numeric,
  p_total_earning numeric,
  p_readings      jsonb      -- [{ "e_start":120, "e_end":130, "e_rate":100 }, ...]
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_id  uuid;
begin
  if v_uid is null then
    raise exception 'Not signed in';
  end if;

  insert into public.entries (user_id, entry_date, km_start, km_end, total_earning)
  values (v_uid, p_entry_date, p_km_start, p_km_end, p_total_earning)
  on conflict (user_id, entry_date) do update
    set km_start      = excluded.km_start,
        km_end        = excluded.km_end,
        total_earning = excluded.total_earning
  returning id into v_id;

  delete from public.e_readings where entry_id = v_id;

  insert into public.e_readings (entry_id, user_id, seq, e_start, e_end, e_rate)
  select v_id,
         v_uid,
         r.ord::int,
         (r.val ->> 'e_start')::numeric,
         (r.val ->> 'e_end')::numeric,
         coalesce((r.val ->> 'e_rate')::numeric, 0)
  from jsonb_array_elements(coalesce(p_readings, '[]'::jsonb)) with ordinality as r(val, ord);

  return v_id;
end;
$$;

revoke all on function public.save_entry(date, numeric, numeric, numeric, jsonb) from public, anon;
grant execute on function public.save_entry(date, numeric, numeric, numeric, jsonb) to authenticated;
