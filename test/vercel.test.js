// The pieces that make the app safe to run as many separate copies (Vercel): rate limits
// and claims kept in the database, and the cron endpoint's lock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import { registerHooks } from 'node:module';
import path from 'node:path';

registerHooks({ resolve: (name, context, next) => next(name === 'next/server' ? 'next/server.js' : name, context) });
process.env.MAIL_RETRY_MS = '300';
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

test('one busy or misused connection does not use up the checks of everyone', async () => {
  const { clientIp } = await import('../lib/http.js');
  const ip = (x) => clientIp(new Request('http://x/', { headers: { 'x-forwarded-for': x } }));
  assert.equal(ip('8.8.8.8, 1.2.3.4'), '1.2.3.4');
  assert.equal(ip('2001:db8:1:2:aaaa::1'), ip('2001:0db8:0001:0002:bbbb:1:2:3'), 'one IPv6 connection is one visitor');
  assert.notEqual(ip('2001:db8:1:2::1'), ip('2001:db8:1:3::1'));
  assert.equal(ip('2001:db8::1'), '2001:db8:0:0');
  const { POST } = await import('../app/api/scan/route.js');
  const ask = (n) => POST(new Request('http://x/api/scan', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.0.0.${n}` }, body: JSON.stringify({ url: 'not a website', authorised: true }) }));
  process.env.SCANS_PER_HOUR = '1';
  process.env.SCANS_PER_HOUR_ALL = '2';
  const first = await ask(1); await first.text();
  assert.equal(first.status, 200);
  assert.match((await (await ask(1)).json()).error, /in an hour/);
  await (await ask(2)).text();
  const full = await ask(3);
  assert.equal(full.status, 429);
  assert.match((await full.json()).error, /Many people/, 'someone new is not told that they did too many checks');
  delete process.env.SCANS_PER_HOUR; delete process.env.SCANS_PER_HOUR_ALL;
});

test('the daily job sends waiting emails even when Instantly does not answer', async () => {
  const before = globalThis.fetch;
  const sent = [];
  let slow;
  globalThis.fetch = (url, options) => (String(url) === 'https://mail.test/exec' ? (sent.push(JSON.parse(options.body).subject), Promise.resolve(Response.json({ ok: true }))) : new Promise((_, no) => { slow = no; }));
  Object.assign(process.env, { CRON_SECRET: 'a-long-test-secret-value', MAIL_WEBHOOK_URL: 'https://mail.test/exec', MAIL_SECRET: 's', INSTANTLY_API_KEY: 'k' });
  try {
    await db.enqueue({ type: 'mail', mailId: 'c1', to: 'a@x.test', subject: 'Waiting', html: 'x', text: 'x' });
    const { GET } = await import('../app/api/cron/route.js');
    const job = GET(new Request('http://x/api/cron', { headers: { authorization: 'Bearer a-long-test-secret-value' } }));
    for (let i = 0; i < 100 && !(sent.length && slow); i += 1) await new Promise((done) => { setTimeout(done, 20); });
    assert.deepEqual(sent, ['Waiting'], 'sent while Instantly is still silent');
    slow(new Error('timeout'));
    assert.equal((await job).status, 200);
  } finally {
    globalThis.fetch = before;
    for (const k of ['CRON_SECRET', 'MAIL_WEBHOOK_URL', 'MAIL_SECRET', 'INSTANTLY_API_KEY']) delete process.env[k];
  }
});

test('an email that fails once is tried again while the app is still awake', async () => {
  const before = globalThis.fetch;
  let tries = 0;
  globalThis.fetch = async () => { tries += 1; return Response.json(tries === 1 ? { ok: false, error: 'busy' } : { ok: true }); };
  Object.assign(process.env, { MAIL_WEBHOOK_URL: 'https://mail.test/exec', MAIL_SECRET: 's' });
  try {
    await db.enqueue({ type: 'mail', mailId: 'c2', to: 'a@x.test', subject: 'Again', html: 'x', text: 'x' });
    const { flushTwice } = await import('../lib/send.js');
    await flushTwice();
    assert.equal(tries, 2);
    assert.equal(Number(await db.mailFailing()), 0);
  } finally {
    globalThis.fetch = before;
    delete process.env.MAIL_WEBHOOK_URL; delete process.env.MAIL_SECRET;
  }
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
