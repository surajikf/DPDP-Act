// Sends website checks, leads and erasures to the Google Sheet.
// Every row goes through the outbox first, so nothing is lost if Google is slow or down:
// rows stay queued and are retried with growing gaps until the sheet confirms them.
import crypto from 'node:crypto';
import { topGaps } from './checks.js';
import { claimOutbox, dueMail, dueOutbox, enqueue, removeOutbox, retryOutbox } from './db.js';
import { enrich } from './leads.js';

// A sheet or email problem is logged and retried later, never shown to the visitor.
async function safely(label, task) {
  try { await task(); } catch (error) { console.error(`Sheet sync: ${label} failed:`, error.message); }
}

const configured = () => Boolean(process.env.SHEET_WEBHOOK_URL && process.env.SHEET_SECRET);

// Links a check's row to the report form sent after it, without exposing the scan id.
const checkRef = (scanId) => crypto.createHash('sha256').update(String(scanId)).digest('hex').slice(0, 10);

async function queueScanUnsafe(result, scanId) {
  if (!configured()) return;
  await enqueue({
    type: 'scan',
    row: {
      created: result.scannedAt,
      url: result.finalUrl,
      score: result.score,
      grade: result.grade,
      risk: result.risk,
      failed: result.counts?.fail ?? '',
      review: result.counts?.review ?? '',
      gap: topGaps(result.findings || [], 1)[0]?.title || '',
      checkRef: checkRef(scanId),
    },
  });
  flushSoon();
}

async function queueLeadUnsafe(lead) {
  if (!configured()) return;
  const l = enrich(lead);
  await enqueue({
    type: 'lead',
    row: {
      created: l.created, priority: l.priority, name: l.name, email: l.email, phone: l.phone || '',
      url: l.url, score: l.score, grade: l.grade, risk: l.risk, gap: l.gap, opener: l.opener,
      marketing: l.marketing ? 'Yes' : 'No', leadId: l.id, checkRef: l.scanId ? checkRef(l.scanId) : '',
      // Review requests have no check row to fill in, so they get their own row and label.
      ...(l.kind === 'review' ? { source: 'Check failed + review request' } : {}),
    },
  }, l.id);
  flushSoon();
}

// Data requests go to their own tab. They are legal requests, not sales leads.
async function queueRequestUnsafe(request) {
  if (!configured()) return;
  await enqueue({ type: 'request', row: { created: request.created, email: request.email, type: request.type, message: request.message, requestId: request.id } });
  flushSoon();
}

async function queueDeleteRequestUnsafe(requestId) {
  if (!configured()) return;
  await enqueue({ type: 'delete-request', requestId });
  flushSoon();
}

// Called after a lead is erased here, so it is erased from the sheet too.
async function queueDeleteUnsafe(leadId) {
  if (!configured()) return;
  await enqueue({ type: 'delete', leadId });
  flushSoon();
}

// Emails go through the same Apps Script, which sends them with the owner's Google account.
// to: '' means the sales team (the script's SALES_ALERT_EMAIL, or its owner).
async function queueMailUnsafe({ to = '', subject, html, text, replyTo = '' }, { leadId = null, sendAt = null, hours = 48 } = {}) {
  if (!configured()) return;
  const start = sendAt ? new Date(sendAt).getTime() : Date.now();
  await enqueue({ type: 'mail', mailId: crypto.randomUUID(), to, subject, html, text, replyTo },
    leadId, { channel: 'mail', sendAt, expires: new Date(start + hours * 3_600_000).toISOString() });
  if (!sendAt) flushSoon();
}

// Sends one email now, without the queue. Used for one-time codes, which are useless if late.
export async function sendMailNow({ to, subject, html, text }) {
  if (!configured()) throw new Error('Email is not set up');
  await send({ type: 'mail', mailId: crypto.randomUUID(), to, subject, html, text });
}

async function send(payload) {
  const response = await fetch(process.env.SHEET_WEBHOOK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ ...payload, secret: process.env.SHEET_SECRET }),
    redirect: 'follow',
    signal: AbortSignal.timeout(15_000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.ok !== true) throw new Error(data.error || `HTTP ${response.status}`);
}

async function sendDue() {
  for (const item of await dueMail()) {
    if (!(await claimOutbox(item))) continue; // another copy of the app is sending it
    try {
      await send(JSON.parse(item.payload));
      await removeOutbox(item.id);
    } catch (error) {
      console.error('Email failed, will retry:', error.message);
      await retryOutbox(item.id, item.attempts + 1);
    }
  }
  for (const item of await dueOutbox()) {
    if (!(await claimOutbox(item))) break; // another copy is sending; keep the order
    try {
      await send(JSON.parse(item.payload));
      await removeOutbox(item.id);
    } catch (error) {
      console.error('Sheet sync failed, will retry:', error.message);
      await retryOutbox(item.id, item.attempts + 1);
      break; // Keep later rows behind the failed one.
    }
  }
}

let flushing = null;
let again = false;

export function flush() {
  if (!configured()) return Promise.resolve();
  // One flush at a time keeps rows in order. Rows queued while a flush is running
  // are sent straight after it, not at the next timer tick.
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

const flushSoon = () => { flush().catch((error) => console.error('Sheet sync:', error.message)); };

// On a normal server, retry anything still queued every five minutes. Serverless hosts
// freeze the app between requests, so there routes send right after responding (see
// sendAfter) and a cron job calls /api/cron as a backstop.
const serverless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
if (configured() && !serverless && !globalThis.__sheetTimer) {
  globalThis.__sheetTimer = setInterval(flushSoon, 5 * 60_000);
  globalThis.__sheetTimer.unref?.();
  flushSoon();
}

export const queueScan = (...args) => safely('queueScan', () => queueScanUnsafe(...args));
export const queueLead = (...args) => safely('queueLead', () => queueLeadUnsafe(...args));
export const queueRequest = (...args) => safely('queueRequest', () => queueRequestUnsafe(...args));
export const queueDeleteRequest = (...args) => safely('queueDeleteRequest', () => queueDeleteRequestUnsafe(...args));
export const queueDelete = (...args) => safely('queueDelete', () => queueDeleteUnsafe(...args));
export const queueMail = (...args) => safely('queueMail', () => queueMailUnsafe(...args));
export const mailEnabled = configured;
