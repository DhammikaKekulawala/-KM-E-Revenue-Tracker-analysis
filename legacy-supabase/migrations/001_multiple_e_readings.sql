-- ============================================================
--  Migration 001 — multiple E-meter readings per day, each with its own rate
--
--  Before:  entries.e_start / entries.e_end  +  ONE global settings.e_rate
--  After:   a child table public.e_readings, many rows per entry:
--             120 -> 130 @ 100  = 1000
--             130 -> 140 @ 120  = 1200
--             140 -> 150 @  90  =  900
--                                 ----
--             Electrical expense  3100
--
--  Run in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.
--  Safe to run more than once.
-- ============================================================

-- ------------------------------------------------------------
-- STEP 1. New table for E-meter readings
-- ------------------------------------------------------------
create table if not exists public.e_readings (
  id         uuid primary key default gen_random_uuid(),
  entry_id   uuid not null references public.entries (id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  seq        int  not null default 1,          -- order of the reading within the day
  e_start    numeric not null,
  e_end      numeric not null,
  e_rate     numeric not null default 0,       -- price per unit for THIS reading
  created_at timestamptz not null default now(),
  unique (entry_id, seq)
);

create index if not exists e_readings_entry_idx on public.e_readings (entry_id);

alter table public.e_readings enable row level security;

drop policy if exists "own e_readings" on public.e_readings;
create policy "own e_readings" on public.e_readings
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ------------------------------------------------------------
-- STEP 2. Copy existing data across
--   Each old entry's single E reading becomes reading #1, priced at the
--   E rate that was saved on the Rates screen.
-- ------------------------------------------------------------
insert into public.e_readings (entry_id, user_id, seq, e_start, e_end, e_rate)
select en.id, en.user_id, 1, en.e_start, en.e_end, coalesce(s.e_rate, 0)
from public.entries en
left join public.settings s on s.user_id = en.user_id
where (en.e_start <> 0 or en.e_end <> 0)
  and not exists (select 1 from public.e_readings r where r.entry_id = en.id);

-- ------------------------------------------------------------
-- STEP 3. Data rules for NEW readings
--   "not valid" = existing rows are not checked (old data may contain a blank
--   end saved as 0); every new insert/update must satisfy the rule.
-- ------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'e_readings_end_ge_start') then
    alter table public.e_readings
      add constraint e_readings_end_ge_start check (e_end >= e_start) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'e_readings_rate_ge_0') then
    alter table public.e_readings
      add constraint e_readings_rate_ge_0 check (e_rate >= 0) not valid;
  end if;
end $$;

-- ------------------------------------------------------------
-- STEP 4. save_entry(): saves the day + all its E readings in ONE transaction
--   Runs with the caller's permissions (security invoker), so RLS still applies.
-- ------------------------------------------------------------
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

-- ------------------------------------------------------------
-- STEP 5. Check the migration (read-only — look at the results)
-- ------------------------------------------------------------
-- 5a. Entries that had E data but got no reading row (should return 0 rows):
--   select en.id, en.entry_date from public.entries en
--   where (en.e_start <> 0 or en.e_end <> 0)
--     and not exists (select 1 from public.e_readings r where r.entry_id = en.id);
--
-- 5b. Old readings that break the new rule (end < start) — fix these by hand
--     from the Daily entry screen:
--   select en.entry_date, r.e_start, r.e_end from public.e_readings r
--   join public.entries en on en.id = r.entry_id where r.e_end < r.e_start;

-- ------------------------------------------------------------
-- STEP 6 (OPTIONAL — only after the new app works for a few days)
--   Remove the old columns. The new app no longer reads them.
--   This cannot be undone, so keep a backup first
--   (Dashboard -> Database -> Backups, or export the tables as CSV).
-- ------------------------------------------------------------
--   alter table public.entries  drop column if exists e_start;
--   alter table public.entries  drop column if exists e_end;
--   alter table public.settings drop column if exists e_rate;
