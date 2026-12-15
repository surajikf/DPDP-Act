// Sends the app's emails through a small Google Apps Script (email-script/SETUP.md).
// Every email waits in the outbox first, so nothing is lost if Google is slow or down: it is
// retried with growing gaps until it is sent or too old to be useful.
import crypto from 'node:crypto';
import { claimOutbox, dueMail, enqueue, logMail, mailDropped, mailFailed, mailSent, removeOutbox, retryOutbox } from './db.js';

// The record of emails is for the team to look at. A problem with it never stops an email.
async function record(task) {
  try { await task(); } catch (error) { console.error('Email record failed:', error.message); }
}

// SHEET_* are the names from when this script also filled a Google Sheet. They still work.
const address = () => process.env.MAIL_WEBHOOK_URL || process.env.SHEET_WEBHOOK_URL || '';
const secret = () => process.env.MAIL_SECRET || process.env.SHEET_SECRET || '';
export const mailEnabled = () => Boolean(address() && secret());

// The script sends emails with its owner's Google account.
// to: '' means the sales team (the script's SALES_ALERT_EMAIL, or its owner).
async function queueMailUnsafe({ to = '', subject, html, text, replyTo = '' }, { leadId = null, sendAt = null, hours = 48 } = {}) {
  if (!mailEnabled()) return;
  const start = sendAt ? new Date(sendAt).getTime() : Date.now();
  const mailId = crypto.randomUUID();
  if (leadId) await record(() => logMail({ id: mailId, leadId, to, subject, html, sendAt }));
  try {
    await enqueue({ type: 'mail', mailId, to, subject, html, text, replyTo },
      leadId, { sendAt, expires: new Date(start + hours * 3_600_000).toISOString() });
  } catch (error) {
    await record(() => mailDropped(mailId));
    throw error;
  }
  if (!sendAt) flushSoon();
}

// Sends one email now, without the queue. Used for one-time codes, which are useless if late.
export async function sendMailNow({ to, subject, html, text }) {
  if (!mailEnabled()) throw new Error('Email is not set up');
  await send({ type: 'mail', mailId: crypto.randomUUID(), to, subject, html, text });
}

async function send(payload) {
  const response = await fetch(address(), {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ ...payload, secret: secret() }),
    redirect: 'follow',
    signal: AbortSignal.timeout(15_000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.ok !== true) throw new Error(data.error || `HTTP ${response.status}`);
}

async function sendDue() {
  for (const item of await dueMail()) {
    if (!(await claimOutbox(item))) continue; // another copy of the app is sending it
    const mail = JSON.parse(item.payload);
    try {
      await send(mail);
      await removeOutbox(item.id);
      await record(() => mailSent(mail.mailId));
    } catch (error) {
      console.error('Email failed, will retry:', error.message);
      await retryOutbox(item.id, item.attempts + 1);
      await record(() => mailFailed(mail.mailId, error.message));
    }
  }
}

let flushing = null;
let again = false;

export function flush() {
  if (!mailEnabled()) return Promise.resolve();
  // One flush at a time. Emails queued while one is running are sent straight after it,
  // not at the next timer tick.
  if (flushing) {
    again = true;
    return flushing;
  }
  flushing = (async () => {
    do {
      again = false;
      await sendDue();
    } while (again);
  })().finally(() => { flushing = null; });
  return flushing;
}

const flushSoon = () => { flush().catch((error) => console.error('Sending emails:', error.message)); };

// On a normal server, retry anything still queued every five minutes. Serverless hosts
// freeze the app between requests, so there routes send right after responding (see
// sendAfter) and a cron job calls /api/cron as a backstop.
const serverless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
if (mailEnabled() && !serverless && !globalThis.__mailTimer) {
  globalThis.__mailTimer = setInterval(flushSoon, 5 * 60_000);
  globalThis.__mailTimer.unref?.();
  flushSoon();
}

// An email problem is logged and retried later, never shown to the visitor.
export async function queueMail(...args) {
  try { await queueMailUnsafe(...args); } catch (error) { console.error('Queueing an email failed:', error.message); }
}
