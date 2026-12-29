import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compare, shownIds, visibleIssues } from '../lib/progress.js';
import { RULES } from '../lib/checks.js';

const f = (id, status, weight = 3) => ({ id, title: `Check ${id}`, status, weight });
const check = (...findings) => ({ findings });
const NOW = Date.parse('2026-12-14T00:00:00Z');
const before = (result, created = '2026-12-01T00:00:00Z') => ({ result, created });

test('first check shows the top three open issues', () => {
  const now = check(f('a', 'fail', 5), f('b', 'fail', 4), f('c', 'review', 5), f('d', 'fail', 1), f('e', 'pass'));
  assert.deepEqual(shownIds(null, now), ['a', 'b', 'd']);
});

test('fixing the shown issues does not reveal new ones', () => {
  const first = { ...check(f('a', 'fail'), f('b', 'fail'), f('c', 'fail'), f('d', 'fail'), f('e', 'fail')), shownIds: ['a', 'b', 'c'] };
  const now = check(f('a', 'pass'), f('b', 'pass'), f('c', 'pass'), f('d', 'fail'), f('e', 'fail'));
  assert.deepEqual(shownIds(before(first), now, 3, NOW), ['a', 'b', 'c']);
});

test('the same issues carry over across many checks', () => {
  const second = { ...check(f('a', 'pass'), f('b', 'fail'), f('c', 'pass'), f('d', 'fail')), shownIds: ['a', 'b', 'c'] };
  const now = check(f('a', 'pass'), f('b', 'pass'), f('c', 'pass'), f('d', 'fail'));
  assert.deepEqual(shownIds(before(second), now, 3, NOW), ['a', 'b', 'c']);
});

test('older saved checks without a list use what they showed then', () => {
  const old = check(f('a', 'fail', 5), f('b', 'fail', 4), f('c', 'fail', 3), f('d', 'fail', 1));
  const now = check(f('a', 'pass', 5), f('b', 'pass', 4), f('c', 'pass', 3), f('d', 'fail', 1));
  assert.deepEqual(shownIds(before(old), now, 3, NOW), ['a', 'b', 'c']);
});

test('issues that no longer apply are dropped, and an empty list starts afresh', () => {
  const first = { ...check(f('a', 'fail'), f('b', 'fail')), shownIds: ['a', 'b'] };
  assert.deepEqual(shownIds(before(first), check(f('a', 'na'), f('b', 'fail'), f('x', 'fail')), 3, NOW), ['b']);
  assert.deepEqual(shownIds(before(first), check(f('a', 'na'), f('x', 'fail'), f('y', 'review')), 3, NOW), ['x', 'y']);
});

test('a site with nothing wrong before shows new problems if they appear', () => {
  const clean = { ...check(f('a', 'pass')), shownIds: [] };
  assert.deepEqual(shownIds(before(clean), check(f('a', 'fail'), f('b', 'pass')), 3, NOW), ['a']);
});

test('kept issues expire after 90 days', () => {
  const first = { ...check(f('a', 'pass'), f('b', 'pass'), f('c', 'fail')), shownIds: ['a', 'b'] };
  const now = check(f('a', 'pass'), f('b', 'pass'), f('c', 'fail'));
  assert.deepEqual(shownIds(before(first, '2026-11-01T00:00:00Z'), now, 3, NOW), ['a', 'b']);
  assert.deepEqual(shownIds(before(first, '2026-08-01T00:00:00Z'), now, 3, NOW), ['c']);
});

test('the free list puts open issues first, marks fixed ones, and counts the rest', () => {
  const result = { ...check(f('a', 'pass'), f('b', 'fail'), f('c', 'review'), f('d', 'fail'), f('e', 'fail')), shownIds: ['a', 'b', 'c'] };
  const { list, hidden } = visibleIssues(result);
  assert.deepEqual(list.map((g) => [g.id, g.status]), [['b', 'fail'], ['c', 'review'], ['a', 'fixed']]);
  assert.equal(hidden, 2);
});

test('a re-check names only visible issues that got worse, and counts the rest', () => {
  const v = { version: RULES.version };
  const old = { score: 60, grade: 'C', rulesVersion: v.version, findings: [f('a', 'pass'), f('b', 'pass'), f('c', 'fail')] };
  const now = { score: 50, rulesVersion: v.version, findings: [f('a', 'fail'), f('b', 'fail'), f('c', 'fail')] };
  const p = compare(before(old), now, ['a']);
  assert.deepEqual(p.worse, ['Check a']);
  assert.equal(p.worseCount, 2);
  assert.equal(p.rulesChanged, false);
});

test('checks whose rules changed are not reported as changes on the site', () => {
  const old = { score: 60, grade: 'C', findings: [{ ...f('consent-banner', 'pass') }, f('policy-nominate', 'pass')] };
  const now = { score: 55, rulesVersion: RULES.version, findings: [{ ...f('consent-banner', 'review') }, f('policy-nominate', 'fail')] };
  const p = compare(before(old), now, ['consent-banner', 'policy-nominate']);
  assert.deepEqual(p.worse, ['Check policy-nominate']);
  assert.equal(p.worseCount, 1);
  assert.equal(p.rulesChanged, true);
});
