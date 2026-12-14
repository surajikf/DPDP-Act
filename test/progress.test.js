import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compare } from '../lib/progress.js';
import { siteKey } from '../lib/db.js';

const f = (id, status) => ({ id, title: `Check ${id}`, status });

test('the same site matches with or without www, scheme or path', () => {
  for (const u of ['ikf.co.in', 'www.ikf.co.in', 'https://WWW.ikf.co.in/about', 'http://ikf.co.in']) assert.equal(siteKey(u), 'ikf.co.in');
  assert.equal(siteKey(''), '');
});

test('compares with the previous check: fixed, worse and still open', () => {
  const previous = { created: '2026-12-01T10:00:00Z', result: { score: 46, grade: 'D', findings: [f(1, 'fail'), f(2, 'review'), f(3, 'pass'), f(4, 'fail')] } };
  const now = { score: 62, grade: 'C', findings: [f(1, 'pass'), f(2, 'pass'), f(3, 'fail'), f(4, 'fail'), f(5, 'fail')] };
  const p = compare(previous, now, [3]);
  assert.equal(p.change, 16);
  assert.deepEqual(p.fixed, ['Check 1', 'Check 2']);
  assert.deepEqual(p.worse, ['Check 3']);
  assert.equal(p.open, 3);
  assert.deepEqual(p.previous, { score: 46, grade: 'D', checked: '2026-12-01T10:00:00Z' });
});

test('no comparison on a first check', () => {
  assert.equal(compare(null, { score: 50, findings: [] }), null);
  assert.equal(compare({ result: { score: null } }, { score: 50, findings: [] }), null);
});
