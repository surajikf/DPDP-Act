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
const { validPhone } = await import('../lib/phone.js');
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

test('a hot lead alerts sales, gets a confirmation without the full audit, and nothing is booked for later', async () => {
  const lead = { id: 1, scanId: 's1', created: result.scannedAt, name: 'Asha', email: 'asha@example.in', phone: '+91 90000 00000', marketing: true, url: result.finalUrl, score: 42, result };
  await afterReport(lead);
  await flush();
  const [alert] = mails();
  assert.equal(alert.to, '', 'alerts go to the sales team set in the script');
  assert.match(alert.subject, /^Hot lead: example\.in · Asha · 42\/100/);
  assert.match(alert.html, /tel:\+919000000000/);
  const confirmation = mails()[1];
  assert.equal(confirmation.to, 'asha@example.in');
  assert.equal(confirmation.subject, 'We have received your DPDP enquiry for example.in');
  assert.match(confirmation.html, /Thank you, Asha\.[\s\S]*on \+91 90000 00000 or by email[\s\S]*>42<[\s\S]*High risk[\s\S]*Your 2 biggest risks[\s\S]*No tracking before consent/);
  assert.ok(!/api\/report|Google Analytics loads first|\bFix:/.test(confirmation.html), 'what we found and the fixes stay with the team');
  assert.equal(mails().length, 2);
  assert.equal(await db.mailScheduled(), 0, 'also when they agreed to updates');
});

test('every enquiry reaches sales', async () => {
  received.length = 0;
  await afterReport({ id: 2, name: 'Ravi', email: 'ravi@example.in', phone: '', marketing: false, url: result.finalUrl, score: 88, result: { ...result, score: 88, grade: 'A' } });
  await flush();
  assert.deepEqual(mails().map((m) => m.to), ['', 'ravi@example.in']);
  assert.match(mails()[0].subject, /^New enquiry: example\.in · Ravi/);
});

test('pressing "I need this soon" alerts sales', async () => {
  received.length = 0;
  await afterWantsFull({ id: 3, name: 'Meera', email: 'm@example.in', phone: '', url: result.finalUrl, score: 60, result: JSON.stringify(result) });
  await flush();
  assert.match(mails()[0].html, /Asked for the complete report, and needs it soon/);
  assert.match(mails()[0].html, /Call within the hour/);
  assert.match(mails()[0].subject, /^URGENT, needs it soon: example\.in · Meera/);
});

test('the confirmation never carries a link or a message typed as a name, and nobody is flooded', async () => {
  const { greetingName, receivedEmail } = await import('../lib/mail.js');
  assert.deepEqual(['Dr. Asha Rao', 'रवि शाह', 'Anne-Marie', 'www.evil.test', 'https://evil.test win', '<b>x</b>', ''].map(greetingName), ['Asha', 'रवि', 'Anne-Marie', 'there', 'there', 'there', 'there']);
  const good = receivedEmail({ name: 'Asha', phone: '', url: result.finalUrl, result: { score: 95, risk: 'Low', counts: { fail: 0, review: 0, pass: 20 }, findings: [] } });
  assert.match(good.html, /We found no open problems/);
  assert.match(good.text, /contact you soon by email\./);
  received.length = 0;
  for (let i = 0; i < 5; i += 1) await afterReport({ id: 20 + i, name: 'Ira', email: i % 2 ? 'ira@example.in' : 'IRA@example.in', phone: '', marketing: false, url: result.finalUrl, score: 88, result });
  await flush();
  assert.deepEqual([mails().filter((m) => m.to === '').length, mails().filter((m) => m.to).length], [5, 3], 'sales hears about all of them');
});

test('only phone numbers that can be called are accepted', () => {
  for (const good of ['9876543210', '98765 43210', '+91 98765 43210', '+91-9876543210', '09876543210', '0091 98765 43210', '020 4000 1234', '(020) 40001234', '+44 20 7946 0958', '+971 50 123 4567']) assert.ok(validPhone(good), good);
  for (const bad of ['999999999', '98765432101', '+91 98765 4321', '1234567', '0000000000', 'abc', '+1 23']) assert.ok(!validPhone(bad), bad);
});

test('a failed check becomes a hot review lead', async () => {
  received.length = 0;
  const lead = { id: 4, created: result.scannedAt, name: 'Kiran', email: 'k@example.in', phone: '', marketing: false, url: 'https://down.example.in/', score: null, result: { finalUrl: 'https://down.example.in/' }, kind: 'review', reason: 'We could not look up down.example.in' };
  const e = enrich(lead);
  assert.equal(e.priority, 'Hot · check failed, wants review');
  assert.match(e.gap, /^Check failed/);
  await afterReview(lead);
  await flush();
  assert.deepEqual(mails().map((m) => m.to), [''], 'only sales gets an email');
  assert.match(mails()[0].html, /Wants a manual review/);
});

test('a failing email stays queued for a retry', async () => {
  received.length = 0;
  refuseMail = true;
  await afterReport({ id: 5, name: 'Dev', email: 'd@example.in', phone: '', marketing: false, url: result.finalUrl, score: 80, result });
  await flush();
  assert.equal(await db.mailFailing(), 2, 'the alert and the confirmation');
  assert.equal((await db.dueMail()).length, 0, 'not retried straight away');
  refuseMail = false;
});

test('every email about an enquiry is recorded with what happened to it', async () => {
  const [alert, confirmation] = await db.mailsForLead(1);
  assert.equal(confirmation.recipient, 'asha@example.in');
  assert.equal(alert.recipient, '', 'the sales team');
  assert.equal(alert.status, 'sent');
  assert.ok(alert.sent_at);
  assert.match(alert.html, /Asha/);
  const [failed] = await db.mailsForLead(5);
  assert.equal(failed.status, 'waiting');
  assert.equal(failed.error, 'Unknown type');
});

test('an email that could not be sent in time is marked as not sent', async () => {
  await queueMail({ subject: 'Late', html: '<p>x</p>', text: 'x' }, { leadId: 77, sendAt: new Date(Date.now() - 7_200_000).toISOString(), hours: 1 });
  await flush();
  assert.equal((await db.mailsForLead(77))[0].status, 'dropped');
});

test('an email that was removed from the app is not sent, also when it was booked before', async () => {
  received.length = 0;
  await db.logMail({ id: 'old-1', leadId: 78, to: 'x@example.in', subject: 'Old', html: '<p>x</p>', sendAt: null });
  await db.enqueue({ type: 'mail', mailId: 'old-1', to: 'x@example.in', subject: 'Old', html: '<p>x</p>', text: 'x', email: 'recheck' }, 78);
  await flush();
  assert.equal(mails().length, 0);
  assert.equal((await db.mailsForLead(78))[0].status, 'dropped');
  assert.ok(!(await db.dueMail()).some((row) => row.lead_id === 78));
});

test('erasing a lead also cancels its unsent emails', async () => {
  await db.enqueue({ type: 'mail', mailId: 'later-1', to: '', subject: 'Later', html: 'x', text: 'x' }, 1, { sendAt: new Date(Date.now() + 86_400_000).toISOString() });
  assert.equal(await db.mailScheduled(), 1);
  await db.deleteLead(5);
  await db.deleteLead(1);
  assert.equal(await db.mailFailing(), 0);
  assert.equal(await db.mailScheduled(), 0, 'an email booked for later is cancelled');
  assert.equal((await db.mailsForLead(1)).length, 0, 'the copies are erased too');
});

test('email codes: sent through the script, wrong codes refused, right code accepted once', async () => {
  process.env.VERIFY_EMAIL = 'on';
  const { verifyOn, sendCode, checkCode } = await import('../lib/verify.js');
  assert.equal(await verifyOn(), true);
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
