/**
 * IKF DPDP Compliance Checker: sends the app's emails from the Google account that owns this
 * script (the visitor's report summary, hot-lead alerts for the sales team, review
 * confirmations and 30-day recheck invitations).
 *
 * Alerts go to the Script Property SALES_ALERT_EMAIL (comma-separated) if set, otherwise to
 * the owner. Setup (once): see SETUP.md in the app's email-script folder.
 */

const VERSION = 3;

function doPost(e) {
  let body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (error) {
    return reply({ ok: false, error: 'Invalid JSON' });
  }
  const props = PropertiesService.getScriptProperties();
  const secret = props.getProperty('MAIL_SECRET') || props.getProperty('SHEET_SECRET');
  if (!secret || body.secret !== secret) return reply({ ok: false, error: 'Unauthorised' });
  if (body.type === 'ping') return reply({ ok: true, version: VERSION, mailQuota: MailApp.getRemainingDailyQuota() });
  if (body.type === 'mail') return reply(sendMail(body));
  return reply({ ok: false, error: 'Unknown type' });
}

// Run this once from the editor (select "setup", click Run) to allow the script to send email.
function setup() {
  Logger.log('Emails left today: ' + MailApp.getRemainingDailyQuota());
}

// Sends one email. The same mailId is never sent twice, even if the app retries after a timeout.
function sendMail(body) {
  const cache = CacheService.getScriptCache();
  if (body.mailId && cache.get('mail:' + body.mailId)) return { ok: true, duplicate: true };
  const props = PropertiesService.getScriptProperties();
  const to = body.to || props.getProperty('SALES_ALERT_EMAIL') || Session.getEffectiveUser().getEmail();
  const addresses = String(to).split(',').map(function (a) { return a.trim(); });
  if (!addresses.every(function (a) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a); })) return { ok: false, error: 'Bad recipient' };
  if (!body.subject || !(body.html || body.text)) return { ok: false, error: 'Empty email' };
  if (MailApp.getRemainingDailyQuota() < 1) return { ok: false, error: 'Daily email limit reached' };
  const options = { name: 'IKF DPDP Compliance Checker', htmlBody: body.html || undefined };
  if (body.replyTo) options.replyTo = body.replyTo;
  MailApp.sendEmail(to, String(body.subject).slice(0, 250), body.text || '', options);
  if (body.mailId) cache.put('mail:' + body.mailId, '1', 21600);
  return { ok: true };
}

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
