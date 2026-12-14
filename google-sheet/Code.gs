/**
 * IKF DPDP Compliance Checker: writes website checks, leads and data requests to this sheet.
 *
 * Tabs (created automatically):
 *   Leads          One row per website check. "Source" shows whether the visitor only ran the
 *                  check or also submitted the report form; the form fills in the same row.
 *   Data requests  Requests to access, correct or erase data, and grievances. These are legal
 *                  requests that must be answered. They are not sales leads.
 *
 * Emails       The app also sends its emails through this script (the visitor's report summary,
 *               hot-lead alerts for the sales team, review confirmations and 30-day recheck
 *               invitations). They go out from the Google account that owns this script.
 *               Alerts go to the Script Property SALES_ALERT_EMAIL (comma-separated) if set,
 *               otherwise to the owner.
 *
 * Setup (once): see SETUP.md in the app's google-sheet folder.
 */

const VERSION = 2;

const SOURCE = { check: 'Tool check only', form: 'Tool check + report form' };

const TABS = {
  leads: {
    name: 'Leads',
    columns: ['Date', 'Source', 'Priority', 'Name', 'Email', 'Phone', 'Website', 'Score', 'Grade', 'Risk',
      'Biggest gap', 'Suggested opening line', 'Marketing consent', 'Check ref', 'Lead ID', 'Status'],
    keys: ['created', 'source', 'priority', 'name', 'email', 'phone', 'url', 'score', 'grade', 'risk',
      'gap', 'opener', 'marketing', 'checkRef', 'leadId', 'status'],
    // The sales team picks one of these from a dropdown as the lead moves along.
    statuses: ['New', 'Called', 'Meeting booked', 'Proposal sent', 'Won', 'Lost', 'Not a fit'],
  },
  requests: {
    name: 'Data requests',
    columns: ['Date', 'Email', 'Request', 'Details', 'Status', 'Request ID'],
    keys: ['created', 'email', 'type', 'message', 'status', 'requestId'],
    statuses: ['New', 'In progress', 'Answered', 'Closed'],
  },
};

// Fields the report form adds to a check's row.
const FORM_KEYS = ['priority', 'name', 'email', 'phone', 'opener', 'marketing', 'leadId'];

function doPost(e) {
  let body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (error) {
    return reply({ ok: false, error: 'Invalid JSON' });
  }
  const secret = PropertiesService.getScriptProperties().getProperty('SHEET_SECRET');
  if (!secret || body.secret !== secret) return reply({ ok: false, error: 'Unauthorised' });

  // Emails and the version check need no lock: they do not touch the sheet.
  if (body.type === 'ping') return reply({ ok: true, version: VERSION, mailQuota: MailApp.getRemainingDailyQuota() });
  if (body.type === 'mail') return reply(sendMail(body));

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const row = body.row || {};
    if (body.type === 'scan') {
      row.source = SOURCE.check;
      row.status = 'New';
      append(TABS.leads, row);
    } else if (body.type === 'lead') {
      row.source = row.source || SOURCE.form;
      row.status = 'New';
      addForm(row);
    } else if (body.type === 'delete') {
      deleteRows(TABS.leads, 'leadId', body.leadId);
    } else if (body.type === 'request') {
      row.status = row.status || 'New';
      append(TABS.requests, row);
    } else if (body.type === 'delete-request') {
      deleteRows(TABS.requests, 'requestId', body.requestId);
    } else {
      return reply({ ok: false, error: 'Unknown type' });
    }
    return reply({ ok: true });
  } finally {
    lock.releaseLock();
  }
}

// The sheet this script writes to. Works both as a standalone script and from Extensions > Apps Script.
const SHEET_ID = '1Aqjw_pH4a6CSwOhWAfHxy9uCxVC5ddsiJ7odbSFcb9k';

function book_() {
  return SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(SHEET_ID);
}

// Run this once from the editor (select "setup", click Run) to grant access and create the tabs.
// Run it again after updating this script: it adds new columns and asks for email permission.
function setup() {
  tab(TABS.leads);
  tab(TABS.requests);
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

function tab(config) {
  const book = book_();
  let sheet = book.getSheetByName(config.name);
  if (!sheet) {
    sheet = book.insertSheet(config.name);
    sheet.appendRow(config.columns);
    sheet.setFrozenRows(1);
  }
  // Columns added in later versions go on the right, so existing rows keep their place.
  const width = sheet.getLastColumn();
  if (width < config.columns.length) {
    sheet.getRange(1, width + 1, 1, config.columns.length - width).setValues([config.columns.slice(width)]);
  }
  sheet.getRange(1, 1, 1, config.columns.length).setFontWeight('bold').setBackground('#17008a').setFontColor('#ffffff');
  return sheet;
}

// Text that starts with = + - @ would run as a formula, so it is stored as plain text.
function safe(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  const text = String(value);
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}

function cell(key, row) {
  if (key === 'created' && row.created) return new Date(row.created);
  return safe(row[key]);
}

function append(config, row) {
  const sheet = tab(config);
  // Times in the sheet are shown in Indian Standard Time.
  const book = sheet.getParent ? sheet.getParent() : null;
  if (book && book.getSpreadsheetTimeZone && book.getSpreadsheetTimeZone() !== 'Asia/Kolkata') book.setSpreadsheetTimeZone('Asia/Kolkata');
  sheet.appendRow(config.keys.map(function (key) { return cell(key, row); }));
  const last = sheet.getLastRow();
  sheet.getRange(last, 1).setNumberFormat('dd mmm yyyy, hh:mm');
  if (config.statuses) {
    const rule = SpreadsheetApp.newDataValidation().requireValueInList(config.statuses, true).setAllowInvalid(true).build();
    sheet.getRange(last, config.keys.indexOf('status') + 1).setDataValidation(rule);
  }
}

// Finds the newest row whose column `key` equals `value`. Returns its row number or 0.
function findRow(config, key, value) {
  const sheet = tab(config);
  const last = sheet.getLastRow();
  if (last < 2 || value === undefined || value === null || value === '') return 0;
  const values = sheet.getRange(2, config.keys.indexOf(key) + 1, last - 1, 1).getValues();
  for (let i = values.length - 1; i >= 0; i--) {
    if (String(values[i][0]) === String(value)) return i + 2;
  }
  return 0;
}

// The report form completes the row of the check it came from, or adds a row if that check is missing.
function addForm(row) {
  const config = TABS.leads;
  const at = findRow(config, 'checkRef', row.checkRef);
  if (!at) return append(config, row);
  const sheet = tab(config);
  FORM_KEYS.concat(['source']).forEach(function (key) {
    sheet.getRange(at, config.keys.indexOf(key) + 1).setValue(cell(key, row));
  });
}

// Erasure: remove every matching row.
function deleteRows(config, key, value) {
  let at = findRow(config, key, value);
  while (at) {
    tab(config).deleteRow(at);
    at = findRow(config, key, value);
  }
}

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
