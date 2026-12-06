-- ============================================================
--  Export Supabase data in the exact column order of the Google Sheet tabs.
--  Run each query in Supabase SQL Editor, then "Download CSV".
--  See SETUP-GUIDE.md -> Step 9.
-- ============================================================

-- A) Entries tab:
--    id | entry_date | km_start | km_end | km_rate | total_earning | created_at | updated_at
select
  id,
  to_char(entry_date, 'YYYY-MM-DD')                                     as entry_date,
  km_start,
  km_end,
  null::numeric                                                          as km_rate,
  total_earning,
  to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')   as created_at,
  to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')   as updated_at
from public.entries
order by entry_date;


-- B) EReadings tab — if you ran migrations/001_multiple_e_readings.sql:
--    id | entry_id | seq | e_start | e_end | e_rate
select id, entry_id, seq, e_start, e_end, e_rate
from public.e_readings
order by entry_id, seq;


-- B-old) EReadings tab — ONLY if you never ran migration 001
--        (old schema: one e_start/e_end per day + one global e_rate):
select
  gen_random_uuid()   as id,
  en.id               as entry_id,
  1                   as seq,
  en.e_start,
  en.e_end,
  coalesce(s.e_rate, 0) as e_rate
from public.entries en
left join public.settings s on s.user_id = en.user_id
where en.e_start <> 0 or en.e_end <> 0
order by en.entry_date;
