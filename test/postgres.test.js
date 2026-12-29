// Runs the app's real database code against a real Postgres (PGlite, held in memory),
// the same kind of database Supabase provides.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';

delete process.env.SHEET_WEBHOOK_URL;
delete process.env.MAIL_WEBHOOK_URL;
const db = await import('../lib/db.js');
const pg = new PGlite();
// Set to make the next scan save go through but answer as if it had timed out.
let lateSave = false;
db.useDriverForTests(db.postgresAdapter(async (text, args) => {
  const result = await pg.query(text, args);
  if (lateSave && text.startsWith('INSERT INTO scans')) {
    lateSave = false;
    throw Object.assign(new Error('Database query took too long'), { slow: true });
  }
  return { rows: result.rows, count: result.affectedRows ?? result.rows.length };
}));

const result = { finalUrl: 'https://example.in/', score: 48, grade: 'D', risk: 'High', findings: [] };

test('tables are created and locked against Supabase\'s public API', async () => {
  await db.listLeads(); // first call creates the tables
  const { rows } = await pg.query("SELECT relname, relrowsecurity FROM pg_class WHERE relname IN ('scans','leads','requests','outbox','hits','codes')");
  assert.equal(rows.length, 6);
  assert.ok(rows.every((r) => r.relrowsecurity), 'row level security on for every table');
});

test('checks and leads are saved and read back with numbers intact', async () => {
  const scanId = await db.saveScan(result);
  assert.deepEqual(await db.getScan(scanId), result);
  const { id, token } = await db.saveLead({ scanId, name: 'Asha', email: 'a@example.in', phone: '+91 90000 00000', marketing: true, consentText: 'yes', result });
  assert.equal(typeof id, 'number');
  const lead = await db.getLeadByToken(token);
  assert.equal(lead.id, id);
  assert.equal(lead.score, 48);
  assert.equal(lead.marketing, 1);
  assert.equal(lead.phone, '+91 90000 00000', 'phone numbers stay text');
  await db.markWantsFull(id);
  assert.equal((await db.getLead(id)).wants_full, 1);
  const review = await db.saveLead({ name: 'Kiran', email: 'k@example.in', phone: '', marketing: false, consentText: '', result: { finalUrl: 'https://down.in/' }, kind: 'review', reason: 'domain not found' });
  const saved = await db.getLead(review.id);
  assert.equal(saved.kind, 'review');
  assert.equal(saved.score, null);
  assert.equal((await db.listLeads()).length, 2);
});

test('the outbox keeps order, claims rows once and schedules emails', async () => {
  await db.enqueue({ subject: 'one' });
  await db.enqueue({ subject: 'two' }, 1);
  await db.enqueue({ subject: 'later' }, 1, { sendAt: new Date(Date.now() + 86_400_000).toISOString() });
  const due = await db.dueMail();
  assert.deepEqual(due.map((r) => JSON.parse(r.payload).subject), ['one', 'two'], 'the scheduled email is not due yet');
  assert.equal(await db.mailScheduled(), 1);
  assert.ok((await db.addContact({ host: 'id.test', name: 'A', role: '', email: 'a@id.test', phone: '' })).lastInsertRowid > 0, 'a new contact gives its number');
  const claims = await Promise.all([db.claimOutbox(due[0]), db.claimOutbox(due[0])]);
  assert.deepEqual(claims.sort(), [false, true]);
  await db.retryOutbox(due[1].id, 1);
  await db.removeOutbox(due[0].id);
  assert.equal((await db.dueMail()).length, 0, 'retry waits its turn');
  await db.deleteLead(1);
  assert.equal(await db.mailScheduled(), 0, 'erasing a lead cancels its emails');
});

test('rate limits, one-time codes and data requests work', async () => {
  assert.equal(await db.hit('k', 2, 60_000), true);
  assert.equal(await db.hit('k', 2, 60_000), true);
  assert.equal(await db.hit('k', 2, 60_000), false);
  await db.saveCode('c', 'h1', Date.now() + 60_000);
  await db.saveCode('c', 'h2', Date.now() + 60_000); // a new code replaces the old one
  await db.countTry('c');
  const code = await db.getCode('c');
  assert.equal(code.hash, 'h2');
  assert.equal(code.tries, 1);
  assert.equal(typeof code.expires, 'number');
  await db.deleteCode('c');
  assert.equal(await db.getCode('c'), undefined);
  const { id } = await db.saveRequest({ email: 'r@example.in', type: 'erase', message: 'please' });
  assert.equal((await db.listRequests())[0].id, id);
  await db.deleteRequest(id);
  assert.equal((await db.listRequests()).length, 0);
  await db.purgeOld();
});

test('a scan save that answers too late but went through is not a failure', async () => {
  lateSave = true;
  const scanId = await db.saveScan(result);
  assert.deepEqual(await db.getScan(scanId), result);
});

test('cold email leads are saved, changed, listed and removed', async () => {
  await db.insertCold({ email: 'ravi@shop.test', name: 'Ravi', status: 'new', remote: 1, replied: new Date().toISOString() });
  await db.insertCold({ email: 'ravi@shop.test', name: 'Twice', status: 'new' });
  await db.updateCold('ravi@shop.test', { status: 'won', value: 2_000_000_000, push: 1 });
  const [l] = await db.coldIndex();
  assert.deepEqual([l.name, l.status, l.value, l.push, l.remote], ['Ravi', 'won', 2_000_000_000, 1, 1]);
  await db.saveColdState({ synced: 'x' });
  await db.saveColdState({ synced: 'y' });
  assert.deepEqual(await db.coldState(), { synced: 'y' });
  await db.removeCold('ravi@shop.test');
  assert.equal(await db.getCold('ravi@shop.test'), undefined);
  assert.deepEqual((await db.coldIndex(true)).map((r) => [r.email, r.name]), [['ravi@shop.test', '']]);
  const { rows } = await pg.query("SELECT relrowsecurity FROM pg_class WHERE relname IN ('cold_leads','cold_state')");
  assert.ok(rows.length === 2 && rows.every((r) => r.relrowsecurity));
});
