# Setup guide — Vercel (frontend) + Google Sheet (backend)

```
 Phone / PC ──► Vercel (React app, free)
                   │  POST + Google sign-in token
                   ▼
              Google Apps Script web app (free)  ── checks it's YOU
                   │
                   ▼
              Google Sheet in your Google account
              tabs: Settings | Entries | EReadings
```

You need: a normal Google account, a GitHub account, a Vercel account (sign in with GitHub),
Node.js 18+ on your PC. Total time: about 30–40 minutes the first time.

Do the steps **in order** — each one gives you a value the next one needs.

| You will collect | From step | Used in |
|---|---|---|
| Google **Client ID** | 2 | 3 (Code.gs), 4 + 6 (`VITE_GOOGLE_CLIENT_ID`) |
| Apps Script **Web app URL** (`…/exec`) | 3 | 4 + 6 (`VITE_API_URL`) |
| Vercel **app URL** (`https://….vercel.app`) | 6 | 7 (Google authorised origins) |

---

## Step 1 — Create the Google Sheet

1. Open https://sheets.google.com with **your** Google account → **Blank spreadsheet**.
2. Rename it, e.g. **Revenue Tracker DB**.
3. Leave it empty. The script creates the tabs and headers for you.
4. Do **not** share this Sheet with anyone.

---

## Step 2 — Create the Google sign-in Client ID (Google Cloud, free, no billing)

1. Open https://console.cloud.google.com → top bar project picker → **New project**
   → name `revenue-tracker` → **Create** → make sure the new project is selected.
2. Left menu → **APIs & Services → OAuth consent screen** (in the newer UI this is
   **Google Auth Platform**) → **Get started**:
   - App name: `Revenue Tracker`, User support email: your Gmail → **Next**
   - Audience: **External** → **Next**
   - Contact email: your Gmail → **Next** → agree → **Create**
3. **Audience → Test users → Add users** → add **your own Gmail** → **Save**.
   (Leaving the app in *Testing* is fine — only test users can sign in, which is what you want.)
4. **Clients** (or *Credentials → Create credentials → OAuth client ID*):
   - Application type: **Web application**
   - Name: `Revenue Tracker web`
   - **Authorised JavaScript origins** → **Add URI**: `http://localhost:5173`
     (you will add the Vercel URL in step 7)
   - Authorised redirect URIs: leave empty
   - **Create**
5. Copy the **Client ID** (looks like `1234567890-abc….apps.googleusercontent.com`).
   It is not a secret, but keep it handy.

> New origins can take a few minutes (sometimes up to an hour) to start working.

---

## Step 3 — Add the backend script to the Sheet

1. In your Sheet: **Extensions → Apps Script**. A new tab opens with `Code.gs`.
2. Delete everything in `Code.gs`, then paste the full contents of
   **`apps-script/Code.gs`** from this project.
3. At the top, edit **CONFIG**:
   ```js
   const CONFIG = {
     GOOGLE_CLIENT_ID: '1234567890-abc….apps.googleusercontent.com', // from step 2
     ALLOWED_EMAILS: ['yourname@gmail.com'],                          // your Gmail, lower-case
   };
   ```
4. *(Optional but recommended)* **Project Settings (⚙)** → tick **Show "appsscript.json"** →
   back in the Editor open `appsscript.json` and replace it with **`apps-script/appsscript.json`**
   (sets time zone to Asia/Colombo and the minimum permissions).
5. **Save** (💾 or Ctrl+S).
6. In the toolbar function dropdown choose **`setup`** → **Run**.
   - Google asks for permission → **Review permissions** → choose your account.
   - You'll see **"Google hasn't verified this app"** — this is normal for your own script:
     click **Advanced → Go to Revenue Tracker (unsafe)** → **Allow**.
   - The log should say **"Setup complete…"**. Your Sheet now has the tabs
     **Settings, Entries, EReadings**. (You can delete the empty "Sheet1".)
7. **Deploy → New deployment** → gear ⚙ next to "Select type" → **Web app**:
   - Description: `v1`
   - Execute as: **Me**
   - Who has access: **Anyone**
     *(required so Vercel can reach it — the script itself rejects anyone who isn't
     signed in with an email in `ALLOWED_EMAILS`)*
   - **Deploy** → copy the **Web app URL** (ends with **`/exec`**).
8. Test it: open the `/exec` URL in your browser. You should see
   `{"ok":true,"data":{"service":"km-e-revenue-tracker",…}}`.

### Updating the script later (important)
After editing `Code.gs`: **Deploy → Manage deployments → ✏ Edit → Version: New version → Deploy**.
This keeps the **same URL**. ("New deployment" would create a *different* URL.)

---

## Step 4 — Run the app on your PC

1. Open `.env` in the project and fill in the two new lines:
   ```
   VITE_API_URL=https://script.google.com/macros/s/XXXXXXXX/exec
   VITE_GOOGLE_CLIENT_ID=1234567890-abc….apps.googleusercontent.com
   ```
   (The old `VITE_SUPABASE_…` lines are no longer used — delete them once your data is moved.)
2. In a terminal in the project folder:
   ```bash
   npm install
   npm run dev
   ```
3. Open **http://localhost:5173** → **Sign in with Google** → pick your account.
4. Go to **Rates** → enter your KM rate → **Save KM rate**.
5. Go to **Daily entry** → enter a test day → **Save entry**. Check the **Entries** and
   **EReadings** tabs in your Sheet — the rows appear there.

---

## Step 5 — Put the code on GitHub (private)

```bash
git init
git add .
git commit -m "Revenue tracker: Google Sheets backend"
git branch -M main
```
Then on https://github.com/new create a **Private** repository (no README), and run the two
commands GitHub shows, e.g.:
```bash
git remote add origin https://github.com/<you>/km-e-revenue-tracker.git
git push -u origin main
```
`.env` is in `.gitignore`, so your values are **not** uploaded.

---

## Step 6 — Deploy on Vercel (free)

1. https://vercel.com → **Sign up / Log in with GitHub**.
2. **Add New… → Project** → import your `km-e-revenue-tracker` repo
   (grant Vercel access to the repo if asked).
3. Framework preset: **Vite** (auto-detected). Build command `npm run build`,
   output directory `dist` — leave the defaults.
4. **Environment Variables** — add both (all environments):
   - `VITE_API_URL` = your `/exec` URL
   - `VITE_GOOGLE_CLIENT_ID` = your Client ID
5. **Deploy**. When it finishes, copy the production URL, e.g.
   `https://km-e-revenue-tracker.vercel.app`.

> Changing an environment variable later needs a **Redeploy** (Deployments → ⋯ → Redeploy),
> because Vite bakes the values in at build time.

---

## Step 7 — Allow the Vercel URL to use Google sign-in

1. Google Cloud Console → **Clients** → open `Revenue Tracker web`.
2. **Authorised JavaScript origins → Add URI** → paste your Vercel URL
   **exactly**, with `https://` and **no trailing slash**:
   `https://km-e-revenue-tracker.vercel.app`
3. **Save**, wait a few minutes, then open the Vercel URL and sign in.

> Sign-in only works on origins listed here. Vercel *preview* URLs (with random
> characters) won't sign in — always use the production URL.

---

## Step 8 — Use it on your phone

Open the Vercel URL in Chrome (Android) or Safari (iPhone):
- Android Chrome: **⋮ → Add to Home screen / Install app**
- iPhone Safari: **Share → Add to Home Screen**

---

## Step 9 (optional) — Move existing data from Supabase

Skip this if your Supabase data was only tests.

1. Supabase → **SQL Editor** → run **`legacy-supabase/export-for-google-sheet.sql`**
   query **A** → **Download CSV** (results panel). Then query **B** (or **B-old** if you never
   ran the multiple-E-readings migration) → **Download CSV**.
2. In your Google Sheet: **File → Import → Upload** the first CSV →
   Import location: **Insert new sheet(s)** → **Import data**.
3. In the new tab, select from **row 2** down (not the header) across all columns → **Copy** →
   go to the **Entries** tab → click cell **A2** (or the first empty row) → **Paste**.
4. Do the same for the second CSV into the **EReadings** tab.
5. Delete the temporary import tabs. Open the app → **Report** → check the totals.

The column order in the CSVs already matches the tabs. Imported days have an empty `km_rate`
— the app then uses your current KM rate for them (type the old rate into the `km_rate`
column if you want to freeze it).

---

## Everyday notes

- **Sign-in lasts about 1 hour.** When it expires, a "Sign in again" box appears;
  anything you were typing is kept.
- **Saving takes 1–3 seconds** (Apps Script is not instant). That's normal.
- **Editing the Sheet by hand** skips the app's checks. Don't rename tabs, reorder or
  rename columns, or type text into number columns. Deleting a day is safer from the app
  (Daily entry → Delete).
- **Backups:** the Sheet keeps version history (**File → Version history**). For an extra copy,
  **File → Make a copy** once a month.
- **Adding another person** (optional): add their Gmail to `ALLOWED_EMAILS` in `Code.gs`
  (then redeploy as a *new version*) and to **Test users** in Google Cloud. They will see and
  edit the same data.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| "Missing configuration: VITE_API_URL…" | Fill in `.env` (local) or Vercel env vars, then restart `npm run dev` / redeploy. |
| Google button doesn't appear / "origin is not allowed" | Add the exact URL to **Authorised JavaScript origins** (step 2/7), wait a few minutes. Disable ad-blockers for the site. |
| "Cannot reach the Google Sheet backend" | Check `VITE_API_URL` ends with `/exec` and the deployment's **Who has access** is **Anyone**. |
| "This sign-in belongs to a different app" | `GOOGLE_CLIENT_ID` in `Code.gs` differs from `VITE_GOOGLE_CLIENT_ID`. Fix, then redeploy a **new version**. |
| "The Google account … is not allowed" | Add that Gmail to `ALLOWED_EMAILS` (lower-case) and redeploy a **new version**. |
| "Backend not configured" | You didn't edit `CONFIG` in `Code.gs`, or didn't redeploy after editing. |
| Changes to `Code.gs` have no effect | Deploy → Manage deployments → Edit → **New version**. |
| "Tab … columns were changed" | Restore the header row to exactly the columns listed in the error. |
| "Access blocked: app has not completed verification" when signing in | Add your Gmail under **Audience → Test users**. |
