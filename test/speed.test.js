import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { answer } from './samples.js';

for (const key of ['SUPABASE_DB_URL', 'POSTGRES_URL', 'DATABASE_URL', 'TURSO_DATABASE_URL']) delete process.env[key];
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dpdp-speed-'));
const { isRunning, readResult, runSpeed, speedFor, testSpeed, worked } = await import('../lib/speed.js');
const db = await import('../lib/db.js');

const realFetch = globalThis.fetch;
let google;
const asked = [];
globalThis.fetch = async (url, options) => { asked.push({ url: new URL(url), headers: options.headers }); return google(asked.at(-1)); };
after(() => { globalThis.fetch = realFetch; });
const good = ({ url }) => Response.json(url.searchParams.get('strategy') === 'mobile' ? answer(0.38, 1, true) : answer(0.71, 0.4));
const refuse = (status, message) => () => Response.json({ error: { message } }, { status });

test('Google’s answer becomes a few plain numbers', () => {
  const r = readResult(answer(0.38, 1, true));
  assert.equal(r.score, 38);
  assert.deepEqual(r.metrics.find((m) => m.id === 'largest-contentful-paint'), { id: 'largest-contentful-paint', name: 'Main content is visible', value: '7.4 s', state: 'bad' });
  assert.equal(r.causes[0].ms, 1500, 'the biggest gain first');
  assert.ok(r.causes.length <= 6);
  assert.deepEqual(r.visitors.map((v) => v.value), ['4.1 s', '240 ms', '0.05']);
  assert.equal(readResult(answer(0.9, 1)).visitors, undefined, 'no numbers from real visitors is not zero');
  for (const nothing of [null, {}, { lighthouseResult: { categories: {} } }, { lighthouseResult: { categories: { performance: { score: null } } } }]) assert.deepEqual(readResult(nothing), { error: 'unreadable' });
});

test('both tests are asked for, and the key is never in the address', async () => {
  process.env.PAGESPEED_API_KEY = 'test-key';
  google = good;
  asked.length = 0;
  const r = await testSpeed('https://shop.example/path?email=someone@x.test#a');
  assert.deepEqual([r.mobile.score, r.desktop.score], [38, 71]);
  assert.deepEqual(asked.map((a) => a.url.searchParams.get('strategy')).sort(), ['desktop', 'mobile']);
  assert.ok(asked.every((a) => a.headers['X-Goog-Api-Key'] === 'test-key' && !a.url.href.includes('test-key')));
  assert.equal(asked[0].url.searchParams.get('url'), 'https://shop.example/path', 'nothing after ? is given to Google');
});

test('each way it can go wrong has its own reason', async () => {
  for (const [answerOf, reason] of [[refuse(429, 'Quota exceeded'), 'limit'], [refuse(403, 'denied'), 'key'], [refuse(400, 'API key not valid'), 'key'], [refuse(400, 'Lighthouse returned error: FAILED_DOCUMENT_REQUEST'), 'site'],
    [() => { throw new DOMException('late', 'TimeoutError'); }, 'slow'], [() => { throw new TypeError('fetch failed'); }, 'other']]) {
    google = answerOf;
    assert.equal((await testSpeed('https://shop.example/')).mobile.error, reason);
  }
});

test('a result is kept, and a failed test does not wipe out a good one', async () => {
  google = good;
  await runSpeed('https://www.shop.example/');
  assert.equal((await speedFor('shop.example')).mobile.score, 38);
  asked.length = 0;
  await runSpeed('https://shop.example/');
  assert.equal(asked.length, 0, 'not tested again on the same day by itself');
  google = refuse(429, 'Quota exceeded');
  const after = await runSpeed('https://shop.example/', { force: true });
  assert.deepEqual([after.mobile.score, after.failed], [38, 'limit']);
  google = good;
  assert.equal((await runSpeed('https://shop.example/', { force: true })).failed, undefined);
  google = refuse(400, 'ERRORED_DOCUMENT_REQUEST');
  assert.equal(worked(await runSpeed('https://down.example/')), false);
  await db.saveSpeed('busy.example', { running: new Date().toISOString() });
  assert.equal(await runSpeed('https://busy.example/', { force: true }), null, 'one test at a time');
  assert.equal(isRunning({ running: new Date(Date.now() - 600_000).toISOString() }), false, 'a stopped test does not block');
  await db.deleteSite('shop.example', []);
  assert.equal(await speedFor('shop.example'), null);
});

test('nothing is tested without a key', async () => {
  delete process.env.PAGESPEED_API_KEY;
  asked.length = 0;
  assert.equal(await runSpeed('https://nokey.example/'), null);
  assert.equal(asked.length, 0);
});

test('a page that blocks the test gives no score', () => {
  const lab = { categories: { performance: { score: 0.96 } } };
  const blocked = { ...lab, audits: { 'network-requests': { details: { items: [{ statusCode: 301, resourceType: 'Document' }, { statusCode: 403, resourceType: 'Document' }] } } } };
  assert.deepEqual(readResult({ lighthouseResult: blocked }), { error: 'blocked' });
  assert.deepEqual(readResult({ lighthouseResult: { ...lab, audits: {}, runWarnings: ['Unable to load the page. (Status code: 403)'] } }), { error: 'blocked' });
  const fine = { ...lab, audits: { 'network-requests': { details: { items: [{ statusCode: 200, resourceType: 'Document' }, { statusCode: 404, resourceType: 'Document' }] } } } };
  assert.equal(readResult({ lighthouseResult: fine }).score, 96);
});
