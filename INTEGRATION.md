# Adding the checker to www.ikf.co.in

This guide is for the developer adding the DPDP Compliance Checker to the IKF website, so it opens at:

**https://www.ikf.co.in/dpdp-check**

## How it fits together

The checker is a **separate Next.js app**. It runs next to the main IKF site on the same server, and the web server sends every request under `/dpdp-check` to it.

```
Visitor ──> Cloudflare ──> nginx (Plesk) ──┬── /dpdp-check/*  ──> checker app (Node, port 3100)
                                           └── everything else ──> main IKF site (unchanged)
```

Why not copy the files into the main site's code? The checker has its own server code, its own Chrome, its own database and its own styles. Merging would mix all of that into the main site, where a problem in one breaks the other. Run separately, the two never touch: all of the checker's pages, files and API calls live under `/dpdp-check`, including its `/_next/...` files, so nothing clashes with the main site.

## What the server needs

| Need | Why |
|---|---|
| **Node.js 22.17 or newer** | Runs the app (uses the built-in `node:sqlite`) |
| **Google Chrome or Chromium** | Each check opens the visitor's website in a real browser |
| **About 1 GB of free memory** while a check runs | Chrome; at most 2 checks run at once |
| **A process manager** (pm2 or Plesk's Node.js app) | Keeps the app running and restarts it after a reboot |
| **Outgoing internet access** | To visit the websites being checked, Supabase, and Google |

## Steps

### 1. Get the code

Clone the repository (ask IKF for access). It contains **no secrets**:

```bash
git clone https://github.com/surajikf/DPDP-Act.git /var/www/dpdp-check
cd /var/www/dpdp-check
```

### 2. Install Chrome (once)

```bash
# Debian / Ubuntu
wget -q https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb
sudo apt install -y ./google-chrome-stable_current_amd64.deb
which google-chrome    # note this path for BROWSER_PATH
```

On AlmaLinux, Rocky or CentOS, install `google-chrome-stable` from Google's yum repository.

### 3. Settings

```bash
cp .env.example .env.local
```

Fill in `.env.local`. IKF will give you the real values separately:

| Setting | Value |
|---|---|
| `BASE_PATH` | `/dpdp-check` **(must be set before building)** |
| `PUBLIC_URL` | `https://www.ikf.co.in/dpdp-check` |
| `CLIENT_IP_HEADER` | `cf-connecting-ip` (the site is behind Cloudflare) |
| `BROWSER_PATH` | the path from `which google-chrome`, e.g. `/usr/bin/google-chrome` |
| `SUPABASE_DB_URL` | from IKF |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | from IKF. The Google client must list `https://www.ikf.co.in/dpdp-check/api/auth/google` as an authorized redirect URI |
| `ADMIN_EMAILS` | the owners of `/admin`: email addresses separated by commas. They approve everyone else on the **Team** page, and the first one gets an email when someone new asks |
| `MAIL_WEBHOOK_URL`, `MAIL_SECRET` | from IKF |
| `BRAND_EMAIL` | `enquiry@ikf.co.in` |
| `SCANS_PER_HOUR` | `5` |

Leave `CRON_SECRET`, `TURSO_*`, `DATA_DIR` and `ALLOW_PRIVATE_HOSTS` empty. On your own server the app retries failed emails and sends scheduled ones by itself, every 5 minutes.

Keep `.env.local` private, and readable only by the user that runs the app (`chmod 600 .env.local`).

### 4. Build and start

```bash
npm ci
npm run build                      # reads BASE_PATH from .env.local
npx pm2 start "npm start -- -p 3100" --name dpdp-check
npx pm2 save && npx pm2 startup    # start again after a reboot
```

Check it locally on the server. This should return `200`:

```bash
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:3100/dpdp-check
```

Port 3100 is only an example. Any free port works, but it must **not** be open to the internet: only nginx should reach it.

### 5. Send /dpdp-check to the app (Plesk)

In Plesk, open **Websites & Domains → www.ikf.co.in → Apache & nginx Settings → Additional nginx directives** and add:

```nginx
location ^~ /dpdp-check {
    proxy_pass http://127.0.0.1:3100;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Host $host;
    proxy_set_header X-Forwarded-Proto https;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header CF-Connecting-IP $http_cf_connecting_ip;

    # A check streams its progress for up to about 3 minutes.
    proxy_buffering off;
    proxy_read_timeout 300s;
    proxy_send_timeout 300s;
}
```

If the main IKF site is itself a Next.js app run behind this same nginx, this block only takes `/dpdp-check`; everything else still goes to the main site. Make sure the main site has no page of its own at `/dpdp-check`.

### 6. Cloudflare

- **Caching:** add a Cache Rule for `www.ikf.co.in/dpdp-check*` set to **Bypass cache**. Pages show live results and must never be cached.
- **Time limit:** Cloudflare waits up to 100 seconds for the first byte of a response. The checker sends its first progress line within a second and keeps streaming, so no change is needed.
- **Security / bot rules:** make sure nothing challenges `POST` requests to `/dpdp-check/api/*`, or checks will fail with an error.

### 7. Link it from the main site

- Menu or button: `https://www.ikf.co.in/dpdp-check`
- Prefilled link for a prospect: `https://www.ikf.co.in/dpdp-check?site=clientwebsite.com`
- A "check your website" box anywhere on the main site:

```html
<form action="/dpdp-check" method="get">
  <input name="site" placeholder="yourcompany.com" required>
  <button>Check my website free</button>
</form>
```

## Search engines (SEO)

The checker already provides everything search engines need for its own pages:

- **Page title and description:** "DPDP Compliance Checker: Free DPDP Act Website Check".
- **Canonical address:** `https://www.ikf.co.in/dpdp-check`, taken from `PUBLIC_URL`.
- **Share image** for WhatsApp, LinkedIn and email.
- **Structured data:** `WebApplication` and `FAQPage`.
- **A DPDP Act explainer and FAQ**, written into the page itself so Google can read it.
- **Its own sitemap** at `/dpdp-check/sitemap.xml`.
- **Kept out of Google:** `/admin` and the API (`noindex` headers), and prefilled `?site=` links (`noindex`, with the canonical pointing to the main page).

Because the checker lives inside www.ikf.co.in, **the main site** must do these steps:

1. **robots.txt** (the main site's, at `https://www.ikf.co.in/robots.txt`). Add:
   ```
   Disallow: /dpdp-check/admin
   Disallow: /dpdp-check/api/
   Sitemap: https://www.ikf.co.in/dpdp-check/sitemap.xml
   ```
   Make sure nothing in it blocks `/dpdp-check` itself.
2. **Google Search Console:** submit `https://www.ikf.co.in/dpdp-check/sitemap.xml` under **Sitemaps**. Then use **URL Inspection → Request indexing** for `https://www.ikf.co.in/dpdp-check`.
3. **Internal links** (these matter most for ranking):
   - A main menu or header item, "Free DPDP Check".
   - A link from the IKF services pages related to data privacy or compliance.
   - A link from the home page.
   - A link in every DPDP-related blog post, with descriptive link text such as "free DPDP compliance checker", not "click here".
4. **The main site's sitemap** may also list `https://www.ikf.co.in/dpdp-check`.
5. **Cloudflare:** do not block search engine bots on `/dpdp-check`, for example with "Bot Fight Mode" or challenges.

## Check that it works

1. Open `https://www.ikf.co.in/dpdp-check`, run a check, and fill in the report form.
2. Open `https://www.ikf.co.in/dpdp-check/admin` and sign in with Google. The enquiry should be there, with no red warning at the top.

## Updating later

```bash
cd /var/www/dpdp-check
git pull
npm ci
npm run build
npx pm2 restart dpdp-check
```

Always rebuild after changing `BASE_PATH`. Other settings only need a restart.

## Troubleshooting

| Problem | Likely cause |
|---|---|
| Page loads without styles, or shows "page not found" | The app was built without `BASE_PATH=/dpdp-check`: set it in `.env.local`, then `npm run build` again |
| Every check fails with a general error, and `npx pm2 logs dpdp-check` mentions the browser or an executable | Chrome is missing or `BROWSER_PATH` is wrong |
| Checks stop part-way through | nginx `proxy_buffering` is on, or its timeouts are below 300s |
| Every visitor is told "too many checks" | `CLIENT_IP_HEADER` is not set, so everyone shares Cloudflare's address |
| Saving or signing in at /admin says the form came from another website | nginx is not passing `Host` / `X-Forwarded-Host` (see step 5) |
| `/admin` says sign-in is not set up | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` or `ADMIN_EMAILS` is empty, or the app was not restarted after setting them |
| Google shows `redirect_uri_mismatch` | The address in the message is missing from the Google client's authorized redirect URIs |

The checker can also run on its own address instead, such as Vercel or `dpdp.ikf.co.in`. For that, see [DEPLOY.md](DEPLOY.md) and leave `BASE_PATH` empty.
