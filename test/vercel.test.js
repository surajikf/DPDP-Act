// The pieces that make the app safe to run as many separate copies (Vercel): rate limits
// and claims kept in the database, and the cron endpoint's lock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dpdp-vercel-'));
delete process.env.SHEET_WEBHOOK_URL;
delete process.env.MAIL_WEBHOOK_URL;
const db = await import('../lib/db.js');
const { allow } = await import('../lib/http.js');

test('rate limits are kept in the database', async () => {
  for (let i = 0; i < 3; i += 1) assert.equal(await allow('scan:1.2.3.4', 3, 60_000), true);
  assert.equal(await allow('scan:1.2.3.4', 3, 60_000), false, 'fourth hit refused');
  assert.equal(await allow('scan:5.6.7.8', 3, 60_000), true, 'other visitors unaffected');
  assert.equal(await db.hit('scan:1.2.3.4', 3, 1), true, 'old hits fall out of the window');
});

test('only one copy of the app can claim a queued row', async () => {
  await db.enqueue({ type: 'mail' });
  const [row] = await db.dueMail();
  const results = await Promise.all([db.claimOutbox(row), db.claimOutbox(row)]);
  assert.deepEqual(results.sort(), [false, true]);
  assert.equal((await db.dueMail()).length, 0, 'claimed row waits while it is being sent');
});

test('the cron endpoint refuses callers without the secret', async () => {
  process.env.CRON_SECRET = 'a-long-test-secret-value';
  const { GET } = await import('../app/api/cron/route.js');
  const call = (auth) => GET(new Request('http://x/api/cron', { headers: auth ? { authorization: auth } : {} }));
  assert.equal((await call()).status, 401);
  assert.equal((await call('Bearer wrong')).status, 401);
  const ok = await call('Bearer a-long-test-secret-value');
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).ok, true);
  delete process.env.CRON_SECRET;
  assert.equal((await call('Bearer ')).status, 401, 'no secret set means nobody gets in');
});

test('storage warning only on serverless hosts without an online database', () => {
  assert.equal(db.storageWarning(), '');
  process.env.VERCEL = '1';
  assert.match(db.storageWarning(), /temporary/);
  process.env.TURSO_DATABASE_URL = 'libsql://example.turso.io';
  assert.equal(db.storageWarning(), '');
  delete process.env.VERCEL;
  delete process.env.TURSO_DATABASE_URL;
});

test('the online database client loads without native code', async () => {
  const { createClient } = await import('@libsql/client/web');
  assert.equal(typeof createClient, 'function');
});
