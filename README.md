# Revenue Tracker

A personal web app that tracks daily KM-meter and E-meter readings, calculates running
costs, and shows net revenue day by day — with reports and an Excel export.

**Stack:** React 18 + Vite (hosted free on **Vercel**) · **Google Sheet** as the database,
reached through a **Google Apps Script** web app · **Sign in with Google**.

➡ **Setting it up? Follow [SETUP-GUIDE.md](SETUP-GUIDE.md) step by step.**

## What it calculates

- Distance = KM end − KM start
- Battery expense = Distance × KM rate
- **E-meter: several readings per day, each with its own E rate**
  - Reading cost = (E end − E start) × E rate
  - Electrical expense = sum of all reading costs for the day
  - e.g. 120→130 @ 100 = 1000, 130→140 @ 120 = 1200, 140→150 @ 90 = 900 → **3100**
- Full expense = Battery expense + Electrical expense
- **Total revenue = Total earning − Full expense**

The KM rate is set on the **Rates** screen. Each day stores the KM rate it was first saved
with, so changing the rate later never changes past days.

## Project layout

```
apps-script/
  Code.gs              backend: auth check, read/write the Sheet (paste into Apps Script)
  appsscript.json      Apps Script manifest (time zone, permissions)
src/
  config.js            VITE_API_URL, VITE_GOOGLE_CLIENT_ID
  lib/api.js           calls the Apps Script web app
  lib/auth.js          Sign in with Google (Google Identity Services)
  lib/calc.js          all formulas (pure functions)
  lib/dates.js         local-time date helpers
  lib/exportExcel.js   .xlsx export (sheet 1: days, sheet 2: E readings)
  components/          SignIn, Entry, Report, Rates, Toast, Field, Icons
public/                icon + web manifest (add to home screen)
legacy-supabase/       old Supabase schema/migration + export queries for moving data
```

## Google Sheet tabs

| Tab | Columns |
|---|---|
| Settings | key, value, updated_at |
| Entries | id, entry_date, km_start, km_end, km_rate, total_earning, created_at, updated_at |
| EReadings | id, entry_id, seq, e_start, e_end, e_rate |

## Security model

- The Apps Script web app is reachable by anyone (needed for Vercel), but **every request
  must carry a Google ID token**. The script verifies it with Google, checks it was issued
  for your Client ID, and only accepts emails in `CONFIG.ALLOWED_EMAILS`.
- The Sheet is private to your Google account; the script runs as you.
- Nothing secret is in the frontend: the Client ID and the `/exec` URL are public identifiers.

## Commands

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # production build -> dist/
```

## Features

- Daily entry: ◀ ▶ day navigation, prefill from the previous day, multiple E readings with
  per-reading rate and live cost, inline validation, unsaved-changes warning, Ctrl+S to save,
  delete a day
- Report: quick ranges (this/last month, 7/30 days, year), auto-refresh, summary cards,
  expandable days with E-reading detail, jump to a day, Excel export
- Mobile layout with bottom tabs, light/dark theme, add-to-home-screen
