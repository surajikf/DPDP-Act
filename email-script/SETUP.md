# Connect email sending

The app sends its emails through a small Google Apps Script, from the Google account that owns it:

- **To the visitor**: a confirmation of their enquiry. A confirmation when they ask for a manual review, and, if they agreed to updates, an invitation to check again after 30 days. The summary report goes out as a PDF only when someone on the team presses **Send** in `/admin`.
- **To your sales team**: an alert for every enquiry, marked *Hot lead* when someone has a low score and leaves a phone number, presses "I need this soon", or asks for a manual review because the check failed.

Every check, enquiry and data request is kept in `/admin`. Nothing is copied to a Google Sheet any more.

**Already set up with an older script?** It keeps sending the other emails, but it cannot attach the summary report. The admin says so and sends nothing until the script is version 4. To update it, paste the new script over the old one and deploy a new version (last section).

## 1. Paste the script

1. Open [script.google.com](https://script.google.com), make a new project, delete everything in `Code.gs`, paste the whole of [`Code.gs`](Code.gs) and press **Ctrl+S**.
2. In the function menu next to **Debug**, choose **setup** and click **Run**. Allow *Send email as you*.

## 2. Add the secret

1. Make a long random value. In PowerShell this prints one:

       [guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N")

2. In Apps Script, open **Project Settings** (gear icon) → **Script properties** → **Add script property**. Name: `MAIL_SECRET`. Value: the secret.
3. Optional: add `SALES_ALERT_EMAIL` with the address(es) that should get hot-lead alerts, separated by commas. Without it, alerts go to the Google account that owns the script.

## 3. Deploy

1. Click **Deploy → New deployment**, click the gear next to "Select type" and choose **Web app**.
2. Set **Execute as: Me** and **Who has access: Anyone**, then click **Deploy**. "Anyone" only means the address can be called: every request without the secret is refused.
3. Copy the **Web app URL**. It ends in `/exec`.

## 4. Connect the app

Add two lines to `.env.local` (or the server's settings), then restart the app:

    MAIL_WEBHOOK_URL=https://script.google.com/macros/s/…/exec
    MAIL_SECRET=the same secret as in step 2

The older names `SHEET_WEBHOOK_URL` and `SHEET_SECRET` still work.

`/admin` says so when emails are off or failing. Emails that cannot be sent within 48 hours (72 for sales alerts) are dropped, so nobody gets a stale report. Google allows about 100 emails a day from a personal Gmail account and 1,500 from a Google Workspace account.

## Updating the script

1. Paste the new [`Code.gs`](Code.gs) over the old one and press **Ctrl+S**.
2. **Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy**. The URL stays the same, so the app needs no change.

## The old Google Sheet

The app no longer adds, changes or deletes rows there. The old rows still hold people's names, emails and phone numbers, so download a copy if you need one and then delete the sheet. Until then, when someone asks you to delete their details, remove them from the sheet by hand too.
