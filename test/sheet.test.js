import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';

// A stand-in for the Google Apps Script web app.
const received = [];
let failNext = false;
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    const data = JSON.parse(body);
    if (failNext) { failNext = false; res.writeHead(500).end('{}'); return; }
    if (data.secret !== 'test-secret') { res.end(JSON.stringify({ ok: false, error: 'Unauthorised' })); return; }
    received.push(data);
    res.end(JSON.stringify({ ok: true }));
  });
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dpdp-sheet-'));
process.env.SHEET_WEBHOOK_URL = `http://127.0.0.1:${server.address().port}/exec`;
process.env.SHEET_SECRET = 'test-secret';

const { flush, queueDelete, queueLead, queueScan } = await import('../lib/sheet.js');
const db = await import('../lib/db.js');

after(() => server.close());

const result = {
  scannedAt: '2026-12-10T10:00:00.000Z', finalUrl: 'https://example.in/', score: 48, grade: 'D', risk: 'High',
  coverage: 'Full', counts: { fail: 6, review: 2, pass: 10 },
  findings: [{ id: 'trackers-before-consent', title: 'No tracking before consent', status: 'fail', weight: 5, detail: 'Google Analytics loads first.' }],
};

test('checks and leads reach the sheet with the secret and sales details', async () => {
  await queueScan(result, 'x');
  const { id, created } = await db.saveLead({ scanId: 'x', name: 'Asha', email: 'asha@example.in', phone: '+91 90000 00000', marketing: false, consentText: '', result });
  await queueLead({ id, scanId: 'x', created, name: 'Asha', email: 'asha@example.in', phone: '+91 90000 00000', marketing: false, url: result.finalUrl, score: 48, result });
  await flush();
  await flush();
  const scan = received.find((r) => r.type === 'scan');
  const lead = received.find((r) => r.type === 'lead');
  assert.equal(scan.row.url, 'https://example.in/');
  assert.equal(scan.row.gap, 'No tracking before consent');
  assert.equal(lead.row.priority, 'Hot');
  assert.equal(lead.row.leadId, id);
  assert.match(lead.row.opener, /No tracking before consent/);
  assert.equal(lead.row.checkRef, scan.row.checkRef, 'form linked to its check');
  assert.equal(await db.outboxCount(), 0);
});

test('a failed send stays queued for a retry', async () => {
  failNext = true;
  await queueScan(result, 'z');
  await flush();
  assert.equal(await db.outboxCount(), 1);
  assert.equal((await db.dueOutbox()).length, 0, 'not retried straight away');
});

test('erasing a lead removes unsent copies and tells the sheet', async () => {
  const before = await db.outboxCount();
  const { id, created } = await db.saveLead({ scanId: 'y', name: 'Ravi', email: 'ravi@example.in', phone: '', marketing: true, consentText: '', result });
  await queueLead({ id, created, name: 'Ravi', email: 'ravi@example.in', phone: '', marketing: true, url: result.finalUrl, score: 48, result });
  await db.deleteLead(id);
  await queueDelete(id);
  assert.equal(await db.outboxCount(), before + 1, 'only the delete is left');
});

// Runs the real Apps Script file against a tiny fake spreadsheet.
test('the sheet script writes rows, blocks formulas and erases leads', async () => {
  const sheets = {};
  const fakeSheet = (name) => {
    const rows = [];
    return {
      rows,
      appendRow: (r) => rows.push([...r]),
      getRange: (row, col, nRows = 1) => ({
        setFontWeight() { return this; }, setBackground() { return this; }, setFontColor() { return this; },
        setNumberFormat() { return this; }, setDataValidation() { return this; },
        setValues: (values) => { values[0].forEach((v, i) => { rows[row - 1][col - 1 + i] = v; }); },
        getValues: () => rows.slice(row - 1, row - 1 + nRows).map((r) => [r[col - 1]]),
        setValue: (v) => { rows[row - 1][col - 1] = v; },
      }),
      setFrozenRows() {},
      getLastRow: () => rows.length,
      getLastColumn: () => (rows[0] || []).length,
      deleteRow: (n) => rows.splice(n - 1, 1),
      name,
    };
  };
  const mails = [];
  const cache = new Map();
  const validation = { requireValueInList() { return this; }, setAllowInvalid() { return this; }, build() { return {}; } };
  // A sheet made by the first version of the script, before the Status column existed.
  sheets.Leads = fakeSheet('Leads');
  sheets.Leads.rows.push(['Date', 'Source', 'Priority', 'Name', 'Email', 'Phone', 'Website', 'Score', 'Grade', 'Risk',
    'Biggest gap', 'Suggested opening line', 'Marketing consent', 'Check ref', 'Lead ID']);
  const context = {
    SpreadsheetApp: { getActiveSpreadsheet: () => null, newDataValidation: () => validation, openById: () => ({ getSheetByName: (n) => sheets[n], insertSheet: (n) => (sheets[n] = fakeSheet(n)) }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k === 'SHEET_SECRET' ? 'test-secret' : null) }) },
    MailApp: { getRemainingDailyQuota: () => 100, sendEmail: (to, subject, text, options) => mails.push({ to, subject, text, options }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache.get(k) || null, put: (k, v) => cache.set(k, v) }) },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'owner@ikf.test' }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ setMimeType: () => JSON.parse(t) }) },
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(new URL('../google-sheet/Code.gs', import.meta.url), 'utf8'), context);
  const post = (body) => context.doPost({ postData: { contents: JSON.stringify(body) } });

  assert.equal(post({ secret: 'wrong', type: 'scan', row: {} }).ok, false);
  post({ secret: 'test-secret', type: 'scan', row: { url: 'https://a.in/', score: 40, checkRef: 'r1' } });
  post({ secret: 'test-secret', type: 'scan', row: { url: 'https://b.in/', score: 70, checkRef: 'r2' } });
  assert.equal(post({ secret: 'test-secret', type: 'lead', row: { name: '=HYPERLINK("x")', phone: '+91 9', url: 'https://a.in/', leadId: 7, checkRef: 'r1' } }).ok, true);

  const leads = sheets.Leads.rows;
  const col = (name) => leads[0].indexOf(name);
  assert.equal(leads.length, 3, 'the form filled in its check row, no new row');
  assert.equal(leads[1][col('Source')], 'Tool check + report form');
  assert.equal(leads[2][col('Source')], 'Tool check only');
  assert.equal(leads[1][col('Name')], `'=HYPERLINK("x")`, 'formula stored as text');
  assert.equal(leads[1][col('Phone')], "'+91 9");
  assert.equal(leads[0][15], 'Status', 'new column added to an old sheet');
  assert.equal(leads[1][col('Status')], 'New');

  post({ secret: 'test-secret', type: 'lead', row: { name: 'No check', leadId: 8, checkRef: 'missing' } });
  assert.equal(leads.length, 4, 'a form without its check gets its own row');

  post({ secret: 'test-secret', type: 'delete', leadId: 7 });
  assert.equal(leads.length, 3, 'erased lead row removed');
  assert.equal(leads[1][col('Website')], 'https://b.in/');

  post({ secret: 'test-secret', type: 'request', row: { email: 'r@x.in', type: 'erase', requestId: 3 } });
  const requests = sheets['Data requests'].rows;
  assert.equal(requests[1][requests[0].indexOf('Status')], 'New');
  post({ secret: 'test-secret', type: 'delete-request', requestId: 3 });
  assert.equal(requests.length, 1);

  // Review requests keep their own label.
  post({ secret: 'test-secret', type: 'lead', row: { name: 'Failed', leadId: 9, checkRef: '', source: 'Check failed + review request' } });
  assert.equal(leads[leads.length - 1][col('Source')], 'Check failed + review request');

  // Emails: visitor mail, alerts to the owner by default, no double sends, bad input refused.
  assert.equal(post({ secret: 'test-secret', type: 'mail', mailId: 'm1', to: 'asha@example.in', subject: 'Hi', html: '<p>x</p>', text: 'x', replyTo: 'sales@ikf.test' }).ok, true);
  assert.equal(post({ secret: 'test-secret', type: 'mail', mailId: 'm1', to: 'asha@example.in', subject: 'Hi', text: 'x' }).duplicate, true);
  post({ secret: 'test-secret', type: 'mail', mailId: 'm2', to: '', subject: 'Hot lead', text: 'x' });
  assert.equal(post({ secret: 'test-secret', type: 'mail', mailId: 'm3', to: 'not an email', subject: 'x', text: 'x' }).ok, false);
  assert.equal(post({ secret: 'wrong', type: 'mail', to: 'a@b.in', subject: 'x', text: 'x' }).ok, false);
  assert.deepEqual(mails.map((m) => m.to), ['asha@example.in', 'owner@ikf.test']);
  assert.equal(mails[0].options.replyTo, 'sales@ikf.test');
  assert.equal(post({ secret: 'test-secret', type: 'ping' }).version, 2);
});
