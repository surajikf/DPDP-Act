import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publicMessage, visitorError } from '../lib/errors.js';
import { normaliseUrl, resolvePublic } from '../lib/netguard.js';

const quiet = (fn) => { const log = console.error; console.error = () => {}; try { return fn(); } finally { console.error = log; } };

test('system error text never reaches visitors', () => {
  for (const raw of ['getaddrinfo EAI_AGAIN example.in', 'connect ECONNRESET 1.2.3.4:443', 'Cannot read properties of undefined', 'some brand new library error']) {
    assert.equal(quiet(() => publicMessage(new Error(raw))), 'Our checker hit a problem. Please try again in a minute.');
  }
  assert.equal(quiet(() => publicMessage(undefined)), 'Our checker hit a problem. Please try again in a minute.');
});

test('messages written for visitors pass through', () => {
  assert.equal(publicMessage(visitorError('We could not find that website.')), 'We could not find that website.');
});

test('bad addresses give plain messages', async () => {
  for (const input of ['', 'localhost', 'ftp://example.com', 'https://user:pw@example.com', 'http://exa mple.com']) {
    assert.throws(() => normaliseUrl(input), (error) => error.visitor === true && !/E[A-Z_]{4,}/.test(error.message));
  }
  await assert.rejects(resolvePublic('127.0.0.1', 443), (error) => error.visitor === true);
  await assert.rejects(resolvePublic('example.com', 8080), (error) => error.visitor === true);
  // .invalid is reserved and never resolves, so this exercises the DNS failure path.
  await quiet(() => assert.rejects(resolvePublic('no-such-site.invalid', 443),
    (error) => error.visitor === true && !/getaddrinfo|E[A-Z_]{4,}/.test(error.message)));
});

test('form requests must be JSON and not too large', async () => {
  const { readJson } = await import('../lib/http.js');
  const send = (type, body) => readJson(new Request('http://x.test/api/lead', { method: 'POST', headers: { 'content-type': type }, body }));
  assert.deepEqual(await send('application/json; charset=utf-8', '{"a":1}'), { a: 1 });
  await assert.rejects(send('text/plain', '{"a":1}'), /JSON/, 'other websites can send this without asking');
  await assert.rejects(send('application/json', JSON.stringify({ a: 'x'.repeat(10_001) })), /too large/);
});
