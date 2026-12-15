import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freeReport, FREE_FIXES } from '../lib/checks.js';
import { aboutThem, headingOf, plainDetail } from '../lib/plain.js';
import { reportHtml } from '../lib/report.js';

const finding = (id, status, weight, effort = 'quick') => ({
  id, area: 'Consent', title: `Title ${id}`, status, weight, effort, severity: weight >= 5 ? 'critical' : 'high',
  detail: `Detail ${id}`, fix: `SECRET-FIX-${id}`, law: 'Section 6',
});
const findings = [
  ...Array.from({ length: 9 }, (_, i) => finding(`f${i}`, 'fail', 9 - i, i % 2 ? 'quick' : 'project')),
  finding('r1', 'review', 3),
  finding('p1', 'pass', 3),
];

test('the free report shows only the top fixes and never sends the rest', () => {
  const free = freeReport(findings);
  assert.equal(free.shown.length, FREE_FIXES);
  assert.equal(free.total, 10);
  assert.equal(free.locked.length, 5);
  const json = JSON.stringify({ ...free, shown: [] });
  const leaked = findings.filter((f) => !free.shown.some((s) => s.id === f.id) && f.status !== 'pass')
    .filter((f) => json.includes(f.fix));
  assert.deepEqual(leaked, [], 'locked fixes are not in the response');
  assert.ok(free.findings.find((f) => f.id === 'p1').fix, 'passed checks keep their text');
  assert.ok(free.manual.every((m) => !('detail' in m)), 'audit details stay locked');
});

test('the client PDF has every fix, in plain words', () => {
  const html = reportHtml({
    finalUrl: 'https://example.in/', scannedAt: '2026-12-10T10:00:00Z', score: 40, grade: 'D', areas: [], findings, pagesChecked: ['https://example.in/'],
  });
  for (const f of findings.filter((x) => x.status === 'fail' || x.status === 'review')) assert.ok(html.includes(f.fix), f.id);
  assert.doesNotMatch(html, /undefined|penalty band|Confidence|severity/i);
});

test('headings say what is wrong, without code names', () => {
  const f = { id: 'trackers-before-consent', status: 'fail', title: 'No tracking before visitors agree', detail: 'These start tracking before visitors agree: Hotjar; Google Ads; cookies _ga, _clck.' };
  assert.equal(headingOf(f), 'Tracking starts before visitors agree');
  assert.equal(headingOf({ ...f, status: 'pass' }), f.title);
  assert.equal(plainDetail(f), 'These start tracking before visitors agree: Hotjar, Google Ads and tracking cookies.');
  assert.equal(plainDetail({ ...f, detail: 'These start tracking before visitors agree: cookies _ga.' }), 'These start tracking before visitors agree: tracking cookies.');
  assert.equal(aboutThem('Your policy does not mention the DPDP Act.'), 'Their policy does not mention the DPDP Act.');
});

test('internal errors never reach visitors', async () => {
  const { publicMessage, visitorError } = await import('../lib/errors.js');
  const quiet = console.error;
  console.error = () => {};
  try {
    assert.equal(publicMessage(visitorError('That does not look like a website address')), 'That does not look like a website address');
    assert.doesNotMatch(publicMessage(new Error('getaddrinfo EAI_AGAIN ketosteril.in')), /getaddrinfo|EAI/);
    assert.doesNotMatch(publicMessage(new Error('browserType.launch: Executable does not exist')), /browser/i);
    assert.doesNotMatch(publicMessage(new Error("Cannot read properties of undefined (reading 'x')")), /undefined/);
    assert.doesNotMatch(publicMessage(new Error('SQLITE_FULL: database or disk is full')), /SQLITE/);
  } finally {
    console.error = quiet;
  }
});
