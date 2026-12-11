# Connect the Google Sheet

Sheet: "DPDP Leads from Tool" (its ID is already in `Code.gs`).

The script fills two tabs, created automatically:

- **Leads**: one row per website check. The **Source** column says *Tool check only* or *Tool check + report form*. When a visitor submits the report form, their name, email and phone are added to the row of the check they ran, so one check is never counted twice.
- **Data requests**: requests from the `/data-request` page (see, correct or erase data, withdraw consent, grievances). These are legal requests with deadlines, not sales leads, so they are kept apart.

The same script also sends the app's emails from the Google account that owns it:

- **To the visitor**: their score and top risks straight after the report form, a confirmation when they ask for a manual review, and, if they agreed to updates, an invitation to check again after 30 days.
- **To your sales team**: a *Hot lead* alert when someone has a low score and leaves a phone number, opens the *complete report* pop-up, or asks for a manual review because the check failed.

The **Leads** tab also has a **Status** dropdown (New, Called, Meeting booked, Proposal sent, Won, Lost, Not a fit) for the sales team to update.

Rows arrive within a few seconds. If Google is unavailable, they wait in the app and are retried automatically. Deleting a lead or request in `/admin` also deletes it from the sheet.

## 1. Paste the script

1. In the Apps Script project, delete everything in `Code.gs`, paste the whole of [`Code.gs`](Code.gs) and press **Ctrl+S**.
2. In the function menu next to **Debug**, choose **setup** and click **Run**. Review and allow Google's permission request. The two tabs appear in the sheet.

## 2. Add the secret

1. Make a long random value. In PowerShell this prints one:

       [guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N")

2. In Apps Script, open **Project Settings** (gear icon) → **Script properties** → **Add script property**.
   Name: `SHEET_SECRET`. Value: the secret. Click **Save script properties**.

## 3. Deploy

1. Click **Deploy → New deployment**. Next to "Select type", click the gear and choose **Web app**.
2. Set **Execute as: Me** and **Who has access: Anyone**, then click **Deploy**.
3. Copy the **Web app URL**. It ends in `/exec`.

"Anyone" only means the address can be called. Every request without the secret is refused, and nobody can read the sheet through it.

## 4. Connect the app

Add two lines to `.env.local` (or the server's settings), then restart the app:

    SHEET_WEBHOOK_URL=https://script.google.com/macros/s/…/exec
    SHEET_SECRET=the same secret as in step 2

Run one check. A row should appear in **Leads** within a few seconds. `/admin` shows whether the sync is on and how many rows are waiting.

## Updating the script (needed for emails and the Status column)

1. Paste the new [`Code.gs`](Code.gs) over the old one and press **Ctrl+S**.
2. Choose **setup** and click **Run**. Google asks for one new permission, *Send email as you*: allow it. This also adds the **Status** column to the existing **Leads** tab.
3. **Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy**. The URL stays the same, so the app needs no change. (A *new* deployment would give a new URL the app does not know.)
4. Optional: in **Project Settings → Script properties**, add `SALES_ALERT_EMAIL` with the address(es) that should get hot-lead alerts, separated by commas. Without it, alerts go to the Google account that owns the script.

Until this is done, emails wait in the app (`/admin` shows them as failing) and are sent as soon as the new version is live. Emails that cannot be sent within 48 hours are dropped, so nobody gets a stale report.

Google allows about 100 emails a day from a personal Gmail account and 1,500 from a Google Workspace account.

## Your own DPDP duties for this sheet

- Share it only with the team that follows up on leads and answers data requests.
- The app deletes records older than 12 months, but not the sheet. Delete old rows from the sheet once a month.
- Hot-lead alert emails contain personal data. Send them only to the sales team (`SALES_ALERT_EMAIL`).
- Answer every row in **Data requests** and update its **Status**. Erase people through `/admin`, which removes them from the app and the sheet.
