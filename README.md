# Revenue Tracker

A personal data-entry web app that tracks daily KM-meter and E-meter readings,
calculates running costs, and shows your net revenue day by day — with an Excel
export over any date range.

**Stack:** React (Vite) + Supabase (free managed Postgres, with auth and Row Level
Security). No separate backend — the React app talks to Supabase directly. Hosts
free as a static site.

## What it calculates

- Distance = KM end − KM start
- Battery expense = Distance × KM rate
- Electric unit = E end − E start
- Electrical expense = Electric unit × E rate
- Full expense = Battery expense + Electrical expense
- **Total revenue = Total earning − Full expense**

The two rates (KM rate, E rate) are your master data, set once on the **Rates** screen.

---

## Setup (about 10 minutes)

### 1. Create a free Supabase project

1. Go to https://supabase.com, sign in, and create a new project (free tier).
2. Wait for it to finish provisioning.

### 2. Create the database tables

1. In the Supabase dashboard open **SQL Editor → New query**.
2. Paste the contents of `schema.sql` from this project and click **Run**.

This creates the `settings` and `entries` tables and turns on Row Level Security,
so each account can only ever see its own data.

### 3. (Optional) Make sign-up instant for personal use

By default Supabase emails a confirmation link on sign-up. For a single-user
personal app you can skip that:

- **Authentication → Providers → Email → turn off "Confirm email"**, or
- create your user directly under **Authentication → Users → Add user**.

### 4. Add your Supabase keys

1. In Supabase: **Project Settings → API**. Copy the **Project URL** and the
   **anon public** key.
2. In this project, copy `.env.example` to `.env` and paste them in:

   ```
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-public-key
   ```

   The anon key is safe to expose in the browser — Row Level Security is what
   protects your data.

### 5. Run it locally

```bash
npm install
npm run dev
```

Open the URL it prints (usually http://localhost:5173). Sign up / sign in, set your
rates, then start entering days.

---

## Deploy free (Cloudflare Pages)

1. Push this project to a GitHub repo.
2. In Cloudflare Pages: **Create project → connect the repo**.
3. Build settings:
   - Build command: `npm run build`
   - Output directory: `dist`
4. Add the two environment variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`)
   in the Pages project settings.
5. Deploy.

Vercel and Netlify work the same way (same build command and output directory).

---

## Good to know

- **Free tier pause:** a Supabase free project pauses after ~7 days with no
  requests. Since you'll open this most days it rarely happens; if it does, one
  click in the dashboard resumes it. A scheduled ping (free cron / GitHub Actions)
  every few days avoids it entirely.
- **Rates and history:** expenses are calculated using your *current* rates. If you
  change a rate, past reports recalculate with the new value. If you'd rather freeze
  each day's expense at the rate in effect that day, store `km_rate`/`e_rate` on each
  entry row at save time and calculate from those — easy to add later.
- **One entry per day:** saving the same date again updates that day rather than
  creating a duplicate.
