// Sends the app's emails: through a small Google Apps Script (email-script/SETUP.md), or through
// the mailbox the owner connected on the Settings page (lib/settings.js).
// Every email waits in the outbox first, so nothing is lost if Google is slow or down: it is
// retried with growing gaps until it is sent or too old to be useful.
import crypto from 'node:crypto';
import { buildEmail, WORDS } from './mail.js';
import { alertsTo, answersTo, isOn, scriptOn, scriptSecret, scriptUrl, senderOf, settings, wordsOf } from './settings.js';
import { claimOutbox, dueMail, enqueue, FIRST_RETRY_MS, logMail, mailDropped, mailFailed, mailRetrying, mailSent, removeOutbox, retryOutbox } from './db.js';

// The record of emails is for the team to look at. A problem with it never stops an email.
async function record(task) {
  try { await task(); } catch (error) { console.error('Email record failed:', error.message); }
}

// True when a part of the app has an account to send from. If the settings cannot be read, the
// script still counts, so a short database problem does not change the public page.
export async function mailOn(part = 'dpdp') {
  try { return Boolean(senderOf(await settings(), part)); } catch { return scriptOn(); }
}
// True when this email would really go out.
export async function willSend(id) {
  try { const all = await settings(); return isOn(all, id) && Boolean(senderOf(all, WORDS[id].part)); } catch { return scriptOn(); }
}

// to: '' means the sales team: the people on the Settings page, or else the ones the script knows.
// email is its name in WORDS.
async function queueMailUnsafe({ to = '', subject, html, text, replyTo = '', email = '' }, { leadId = null, sendAt = null, hours = 48 } = {}) {
  const part = WORDS[email]?.part || 'dpdp';
  if (!await mailOn(part)) return;
  const start = sendAt ? new Date(sendAt).getTime() : Date.now();
  const mailId = crypto.randomUUID();
  if (leadId) await record(() => logMail({ id: mailId, leadId, to, subject, html, sendAt }));
  try {
    await enqueue({ type: 'mail', mailId, to, subject, html, text, replyTo, email },
      leadId, { sendAt, expires: new Date(start + hours * 3_600_000).toISOString() });
  } catch (error) {
    await record(() => mailDropped(mailId));
    throw error;
  }
  if (!sendAt) flushSoon();
}

// Sends one email now, without the queue. Used for one-time codes, which are useless if late.
// attachment is { name, type, content }, with content as a Buffer. from is the name people see when the
// Google script sends it. An error with unsure set means the email may have gone out all the same.
export async function sendMailNow({ to, subject, html, text, part = 'dpdp', mailId = crypto.randomUUID(), ...more }) {
  await send({ type: 'mail', mailId, to, subject, html, text, ...more }, await settings(), part);
}

// ---------- The two ways to send ----------

async function send(payload, all, part) {
  const sender = senderOf(all, part);
  if (!sender) throw new Error('Email is not set up');
  const mail = { ...payload, to: payload.to || alertsTo(all, part) };
  return sender.method === 'script' ? sendByScript(mail) : sendBySmtp(mail, sender);
}

// Only the sample mail server of our own tests may be reached without encryption.
const testServer = ({ host, port }) => (process.env.ALLOW_PRIVATE_HOSTS || '').split(',').includes(`${host}:${port}`);
async function transport(sender) {
  const { default: nodemailer } = await import('nodemailer');
  const test = testServer(sender);
  return nodemailer.createTransport({
    host: sender.host, port: sender.port, secure: sender.port === 465, requireTLS: !test, ignoreTLS: test,
    auth: { user: sender.user, pass: sender.password },
    connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000,
  });
}
async function sendBySmtp(mail, sender) {
  const post = await transport(sender);
  try {
    await post.sendMail({
      from: { name: sender.name || 'IKF', address: sender.address }, to: mail.to || sender.address, replyTo: mail.replyTo || undefined,
      subject: mail.subject, html: mail.html, text: mail.text, messageId: `<${mail.mailId}@${sender.address.split('@')[1]}>`,
      ...(mail.attachment && { attachments: [{ filename: mail.attachment.name, content: mail.attachment.content, contentType: mail.attachment.type }] }),
    });
  } catch (error) {
    // The connection was made and then lost, so nobody can say if the email was accepted.
    throw Object.assign(new Error(smtpProblem(error, sender)), { unsure: !error.responseCode && /^(Timeout|Connection closed unexpectedly)$/.test(error.message) });
  } finally { post.close(); }
}
// Signs in without sending anything. Returns '' when it works, or why it does not.
export async function tryMailbox(sender) {
  const post = await transport(sender);
  try { await post.verify(); return ''; } catch (error) { return smtpProblem(error, sender); } finally { post.close(); }
}
function smtpProblem(error, sender) {
  if (error.code === 'EAUTH') return `${sender.host === 'smtp.gmail.com' ? 'Google' : 'The email service'} did not accept the email address or the password.`;
  if (['EDNS', 'ENOTFOUND', 'ECONNECTION', 'ETIMEDOUT', 'ECONNREFUSED', 'ESOCKET', 'ETLS'].includes(error.code)) return `We could not connect to ${sender.host}. Check the server and the port.`;
  return 'The email service refused this email.';
}

async function askScript(payload, wait) {
  const response = await fetch(scriptUrl(), {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ ...payload, secret: scriptSecret() }),
    redirect: 'follow',
    signal: AbortSignal.timeout(wait),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.ok !== true) throw Object.assign(new Error(data.error || `HTTP ${response.status}`), { answered: Boolean(data.error) });
  return data;
}
const FILES_SINCE = 4; // the first version of email-script/Code.gs that can attach a file
async function sendByScript({ attachment, from, ...payload }) {
  if (!attachment) { await askScript(payload, 15_000); return; }
  // An older script would send the email without the file and still say that all is well.
  const { version = 0 } = await askScript({ type: 'ping' }, 15_000);
  if (!(version >= FILES_SINCE)) throw new Error('We cannot attach the PDF yet, so nothing was sent. An owner has to update our Google email script, or connect Gmail in Settings.');
  try {
    await askScript({ ...payload, name: from, attachment: { name: attachment.name, type: attachment.type, data: attachment.content.toString('base64') } }, 45_000);
  } catch (error) { throw Object.assign(error, { unsure: !error.answered }); }
}

async function sendDue() {
  const all = await settings();
  for (const item of await dueMail()) {
    if (!(await claimOutbox(item))) continue; // another copy of the app is sending it
    const mail = JSON.parse(item.payload);
    const known = WORDS[mail.email];
    if (mail.email && (!known || !isOn(all, mail.email))) { // removed from the app, or switched off, while it was waiting
      await removeOutbox(item.id);
      await record(() => mailDropped(mail.mailId));
      continue;
    }
    try {
      await send(mail, all, known?.part || 'dpdp');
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

export async function flush() {
  if (!await mailOn('dpdp') && !await mailOn('plans') && !await mailOn('cold')) return undefined;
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

// For hosts that freeze the app between requests: most problems with sending last a few seconds, so an email
// that just failed for the first time gets its second try while the app is still awake.
export async function flushTwice() {
  await flush();
  if (!await mailRetrying()) return;
  await new Promise((done) => { setTimeout(done, FIRST_RETRY_MS + 500); });
  await flush();
}

const flushSoon = () => { flush().catch((error) => console.error('Sending emails:', error.message)); };

// On a normal server, retry anything still queued every five minutes. Serverless hosts
// freeze the app between requests, so there routes send right after responding (see
// sendAfter), try again whenever the admin is open, and a cron job calls /api/cron as a backstop.
const serverless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
if (!serverless && !globalThis.__mailTimer) {
  globalThis.__mailTimer = setInterval(flushSoon, 5 * 60_000);
  globalThis.__mailTimer.unref?.();
  if (scriptOn()) flushSoon();
}

// An email problem is logged and retried later, never shown to the visitor.
export async function queueMail(...args) {
  try { await queueMailUnsafe(...args); } catch (error) { console.error('Queueing an email failed:', error.message); }
}

// Queues one of the emails in WORDS with the words that apply now, unless it is switched off.
export async function queueEmail(id, data, { to = '', ...options } = {}) {
  try {
    const all = await settings();
    if (!isOn(all, id)) return;
    await queueMailUnsafe({ to, email: id, replyTo: WORDS[id].visitor ? answersTo(all) : '', ...buildEmail(id, data, wordsOf(all, id)) }, options);
  } catch (error) { console.error('Queueing an email failed:', error.message); }
}
export async function sendEmailNow(id, data, to) {
  await sendMailNow({ to, part: WORDS[id].part, ...buildEmail(id, data, wordsOf(await settings(), id)) });
}
