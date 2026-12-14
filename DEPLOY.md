# Putting the checker online

The same code runs on **Vercel** or on a **VPS** (any Linux server you can SSH into). Pick one. To run it inside the IKF website itself (www.ikf.co.in/dpdp-check), see [INTEGRATION.md](INTEGRATION.md).

| | Vercel | VPS |
|---|---|---|
| Chrome | Built in (a compact Chrome ships with the app) | Install Chrome on the server |
| Database | **Online database required**: Supabase or Turso | Local file in `data/`, nothing extra |
| Retries and 30-day emails | Sent right after each request, plus a daily cron | App's own timer, every 5 minutes |
| Cost | Pro plan (the free Hobby plan is for non-commercial use only) | The server |

## Settings for both

Set these in the host (Vercel: Project → Settings → Environment Variables; VPS: `.env.local`). Never upload your local `.env.local`.

| Name | What to put |
|---|---|
| `ADMIN_PASSWORD` | A strong password for `/admin` (user name `admin`) |
| `PUBLIC_URL` | The live address, e.g. `https://dpdp.ikf.co.in` |
| `BRAND_EMAIL` | `enquiry@ikf.co.in` |
| `SHEET_WEBHOOK_URL`, `SHEET_SECRET` | Same as now (see `google-sheet/SETUP.md`) |
| `SCANS_PER_HOUR` | Checks per visitor per hour, e.g. `5` |

Leave out any local test settings (such as `ALLOW_PRIVATE_HOSTS`).

## Vercel

1. **Connect a database.** Use one:
   - **Supabase** (if you already have a project): in the Supabase dashboard click **Connect**, choose **Transaction pooler** and copy the connection string (port **6543**). Replace `[YOUR-PASSWORD]` with your database password. This goes in `SUPABASE_DB_URL`. It is not the `SUPABASE_URL` or anon key from your other `.env`: those are for Supabase's public API, which this app does not use. The app creates its six tables itself on first use and switches on Row Level Security for each, so the public API cannot read your leads.
   - **Turso**: in Vercel open **Storage → Marketplace → Turso** (or turso.tech), create a database in Mumbai (`aws-ap-south-1`) if offered, and copy its URL (starts `libsql://`) and an auth token.
2. **Import the project** (from GitHub, or run `npx vercel` in this folder). Framework: Next.js. No build settings to change.
3. **Add the settings** above, plus:
   - `SUPABASE_DB_URL` from step 1, **or** `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`
   - `CRON_SECRET`: a long random value (PowerShell: `[guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N")`)
4. **Deploy.** Then open `/admin`: the top line shows which database is in use, and a red warning appears if none is set.
5. **Check:** run one website check on the live site, then look for the row in `/admin` and in the Google Sheet.

Notes:
- `vercel.json` runs the app in Mumbai (`bom1`), so checks see a site the way a visitor in India does (some Indian sites block or show different banners to foreign visitors) and stay close to a Mumbai database. A region set in Vercel's project settings is overridden by this file.
- `vercel.json` runs `/api/cron` once a day (the most the Hobby plan allows). On Pro you can make it more frequent, e.g. `*/15 * * * *`, so failed emails are retried sooner.
- A check can take up to about 3 minutes; `app/api/scan/route.js` allows 200 seconds. Vercel's limits depend on your plan; with Fluid Compute (on by default for new projects) this fits.
- The first check after a quiet period is slower (about 5–10 seconds) while Chrome starts.

## VPS (for example instabox.sh)

1. Install **Node.js 22.17 or newer** and **Google Chrome** (or Chromium).
2. Copy the project to the server **without** `node_modules`, `.next`, `data` and `.env.local`.
3. Run `npm ci` and `npm run build`.
4. Create `.env.local` on the server with the settings above, plus `BROWSER_PATH` if Chrome is not found automatically (e.g. `/usr/bin/google-chrome`). Leave `SUPABASE_DB_URL` and `TURSO_DATABASE_URL` empty to use the local file (or set one to share the same database with Vercel).
5. Keep it running with a process manager, e.g. `npx pm2 start "npm start" --name dpdp && npx pm2 save`.
6. Put Caddy or Nginx in front for HTTPS on your domain, and open only ports 22, 80 and 443.
7. Back up the `data/` folder daily: it holds every lead.

## Moving later

Leads live in whichever database is set. If the VPS and Vercel both point at the same Supabase database, you can switch hosts without moving anything. From the local file to Turso: `turso db create dpdp --from-file data/app.db`.
