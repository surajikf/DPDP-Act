import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

// A stand-in for the Apps Script web app. Can be told to refuse emails, like an
// old script version that does not know the 'mail' type yet.
const received = [];
let refuseMail = false;
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    const data = JSON.parse(body);
    if (data.type === 'mail' && refuseMail) { res.end(JSON.stringify({ ok: false, error: 'Unknown type' })); return; }
    received.push(data);
    res.end(JSON.stringify({ ok: true }));
  });
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dpdp-followup-'));
process.env.MAIL_WEBHOOK_URL = `http://127.0.0.1:${server.address().port}/exec`;
process.env.MAIL_SECRET = 'test-secret';
process.env.PUBLIC_URL = 'https://dpdp.example/';

const { flush, queueMail } = await import('../lib/send.js');
const { afterReport, afterReview, afterWantsFull } = await import('../lib/followup.js');
const { enrich } = await import('../lib/leads.js');
const db = await import('../lib/db.js');

after(() => server.close());

const result = {
  scannedAt: '2026-12-10T10:00:00.000Z', finalUrl: 'https://www.example.in/', score: 42, grade: 'D', risk: 'High',
  counts: { fail: 7, review: 2, pass: 9 },
  findings: [
    { id: 'a', title: 'No tracking before consent', status: 'fail', weight: 5, detail: 'Google Analytics loads first.' },
    { id: 'b', title: 'Privacy notice is linked', status: 'fail', weight: 4, detail: 'No privacy link on the home page.' },
  ],
};
const mails = () => received.filter((r) => r.type === 'mail');

test('a hot lead gets their summary, sales gets an alert, and a recheck is booked for later', async () => {
  const lead = { id: 1, scanId: 's1', created: result.scannedAt, name: 'Asha', email: 'asha@example.in', phone: '+91 90000 00000', marketing: true, url: result.finalUrl, score: 42, result };
  await afterReport(lead);
  await flush();
  const [visitor, alert] = mails();
  assert.equal(visitor.to, 'asha@example.in');
  assert.match(visitor.subject, /example\.in: 42\/100 \(D\)/);
  assert.match(visitor.html, /No tracking before consent/);
  assert.match(visitor.html, /tel:\+91/, 'call button offered');
  assert.doesNotMatch(visitor.html, /book/i, 'no booking link');
  assert.equal(alert.to, '', 'alerts go to the sales team set in the script');
  assert.match(alert.subject, /^Hot lead: example\.in · Asha · 42\/100/);
  assert.match(alert.html, /tel:\+919000000000/);
  assert.equal(mails().length, 2, 'the recheck email waits 30 days');
  assert.equal(await db.mailScheduled(), 1);
});

test('every enquiry reaches sales, and no recheck is booked without marketing consent', async () => {
  received.length = 0;
  await afterReport({ id: 2, name: 'Ravi', email: 'ravi@example.in', phone: '', marketing: false, url: result.finalUrl, score: 88, result: { ...result, score: 88, grade: 'A' } });
  await flush();
  assert.deepEqual(mails().map((m) => m.to), ['ravi@example.in', '']);
  assert.match(mails()[0].html, /We have received your enquiry/);
  assert.match(mails()[1].subject, /^New enquiry: example\.in · Ravi/);
  assert.equal(await db.mailScheduled(), 1, 'still only the first lead');
});

test('pressing "I need this soon" alerts sales', async () => {
  received.length = 0;
  await afterWantsFull({ id: 3, name: 'Meera', email: 'm@example.in', phone: '', url: result.finalUrl, score: 60, result: JSON.stringify(result) });
  await flush();
  assert.match(mails()[0].html, /Asked for the complete report, and needs it soon/);
});

test('a failed check becomes a hot review lead', async () => {
  received.length = 0;
  const lead = { id: 4, created: result.scannedAt, name: 'Kiran', email: 'k@example.in', phone: '', marketing: false, url: 'https://down.example.in/', score: null, result: { finalUrl: 'https://down.example.in/' }, kind: 'review', reason: 'We could not look up down.example.in' };
  const e = enrich(lead);
  assert.equal(e.priority, 'Hot · check failed, wants review');
  assert.match(e.gap, /^Check failed/);
  await afterReview(lead);
  await flush();
  assert.deepEqual(mails().map((m) => m.to), ['k@example.in', '']);
  assert.match(mails()[0].subject, /We will review down\.example\.in/);
});

test('a failing email stays queued for a retry', async () => {
  received.length = 0;
  refuseMail = true;
  await afterReport({ id: 5, name: 'Dev', email: 'd@example.in', phone: '', marketing: false, url: result.finalUrl, score: 80, result });
  await flush();
  assert.equal(await db.mailFailing(), 2, 'the visitor and the sales team');
  assert.equal((await db.dueMail()).length, 0, 'not retried straight away');
  refuseMail = false;
});

test('every email about an enquiry is recorded with what happened to it', async () => {
  const [visitor, alert, recheck] = await db.mailsForLead(1);
  assert.equal(visitor.status, 'sent');
  assert.equal(alert.recipient, '', 'the sales team');
  assert.equal(alert.status, 'sent');
  assert.ok(alert.sent_at);
  assert.match(alert.html, /Asha/);
  assert.equal(recheck.status, 'waiting');
  const [failed] = await db.mailsForLead(5);
  assert.equal(failed.status, 'waiting');
  assert.equal(failed.error, 'Unknown type');
});

test('an email that could not be sent in time is marked as not sent', async () => {
  await queueMail({ subject: 'Late', html: '<p>x</p>', text: 'x' }, { leadId: 77, sendAt: new Date(Date.now() - 7_200_000).toISOString(), hours: 1 });
  await flush();
  assert.equal((await db.mailsForLead(77))[0].status, 'dropped');
});

test('erasing a lead also cancels its unsent emails', async () => {
  await db.deleteLead(5);
  await db.deleteLead(1);
  assert.equal(await db.mailFailing(), 0);
  assert.equal(await db.mailScheduled(), 0, 'scheduled recheck cancelled');
  assert.equal((await db.mailsForLead(1)).length, 0, 'the copies are erased too');
});

test('email codes: sent through the script, wrong codes refused, right code accepted once', async () => {
  process.env.VERIFY_EMAIL = 'on';
  const { verifyOn, sendCode, checkCode } = await import('../lib/verify.js');
  assert.equal(verifyOn(), true);
  received.length = 0;
  await sendCode('Asha@Example.in', 'scan1');
  const code = mails()[0].subject.match(/^(\d{6})/)[1];
  assert.equal(mails()[0].to, 'Asha@Example.in');
  await assert.rejects(checkCode('asha@example.in', 'scan1', '000000'.replace(/./g, (d, i) => String((Number(code[i]) + 1) % 10))), (e) => e.visitor && /not right/.test(e.message));
  await assert.rejects(checkCode('asha@example.in', 'other-scan', code), (e) => e.visitor && /expired/.test(e.message));
  await checkCode('asha@example.in', 'scan1', code);
  await assert.rejects(checkCode('asha@example.in', 'scan1', code), (e) => e.visitor, 'a code works only once');
  refuseMail = true;
  await assert.rejects(sendCode('x@example.in', 'scan2'), (e) => e.visitor && /could not send the code/.test(e.message));
  refuseMail = false;
  delete process.env.VERIFY_EMAIL;
});
