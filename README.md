# DPDP Compliance Checker (Version 1)

Checks a website's public pages for signs of DPDP readiness, gives a score and collects leads.

## Run

    npm install
    copy .env.example .env.local   # set the Google sign-in and branding
    npm run dev                    # http://localhost:3000
    npm test

Needs Node 22.13 or newer and Chrome or Edge (or BROWSER_PATH). Enquiries: /admin (sign in with Google, see `.env.example`).

## Admin and emails

Every check, enquiry and data request is kept in `/admin`, where the sales team plans calls, adds contacts and notes, sends the summary report by email, opens a ready-made WhatsApp message, and opens the summary and the detailed PDF. Both cover DPDP, the technology of the website and its speed (Google PageSpeed Insights, which needs `PAGESPEED_API_KEY`). The Results page counts checks, enquiries, calls and clients won each month. Emails are sent through a small Google Apps Script: see [email-script/SETUP.md](email-script/SETUP.md).

To put it online on Vercel or a VPS, see [DEPLOY.md](DEPLOY.md). To add it inside the IKF website at www.ikf.co.in/dpdp-check, see [INTEGRATION.md](INTEGRATION.md).

## Before going live

- Put your branding in `.env.local` and have a lawyer review `app/privacy/page.js` and the check wording in `lib/checks.js`.
- Host on a server that can run a browser, behind HTTPS and a reverse proxy that sets `X-Forwarded-For` and limits requests.
- Block the server from reaching your internal network at the firewall as a second safeguard.
- Back up `data/app.db` securely. It holds personal data.

## Limits

- Automated checks only. This is not a compliance certificate.
- Policy checks match English wording, so every result needs a person to confirm it.
- Pop-up forms, pages behind a login and mobile apps are not checked.
- Some sites block automated visits; the tool reports this and does not try to get around it.
