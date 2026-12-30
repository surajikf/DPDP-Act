import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate } from '../lib/checks.js';
import { planDates, reportHtml } from '../lib/report.js';
import { CONFIRM, GAP, GROUPS, IMPACT, NEW_POLICY, ROW_ORDER } from '../lib/report-words.js';

const NOW = Date.parse('2026-12-16T10:00:00+05:30');
const textOf = (html) => html.replace(/<style>[\s\S]*?<\/style>/, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const page = (url, extra = {}) => ({ url, text: 'Welcome', title: 'Shop', links: [], forms: [], frames: [], headers: {}, languages: [], ...extra });
const weak = evaluate({
  requestedUrl: 'shop.test', pages: {},
  home: page('https://shop.test/', { forms: [{ personalFields: 2, sensitive: [], checkboxes: 0, preChecked: 0, privacyMention: false }] }),
  requests: ['https://www.google-analytics.com/g/collect?v=2'],
  cookies: [{ name: '_ga', value: 'x', domain: '.shop.test', secure: false, httpOnly: false, sameSite: 'Lax', expires: -1 }],
});
const withStatus = (status) => ({ ...weak, score: status === 'pass' ? 100 : 0, findings: weak.findings.map((f) => ({ ...f, status })) });
const NONSENSE = /undefined|null|NaN|\[object|Invalid Date/;

test('every gap and open point is in the report once, in plain words', () => {
  const text = textOf(reportHtml(weak, NOW));
  const open = (status) => weak.findings.filter((f) => f.status === status);
  for (const f of open('fail')) assert.ok(text.includes(GAP[f.id].title) || text.includes((NEW_POLICY[f.id] || GAP[f.id]).missing), f.id); // this site has no policy
  for (const f of open('review')) assert.ok(text.includes(CONFIRM[f.id]), f.id);
  assert.match(text, new RegExp(`${open('fail').length} problems on the website: ${open('fail').length} about privacy`));
  assert.match(text, new RegExp(`${open('fail').length - 5} more privacy gaps to close`));
  assert.match(text, /The form we checked gives no explanation/);
  assert.doesNotMatch(text, NONSENSE);
});

test('every check has its own words, whatever its result', () => {
  const groups = GROUPS.map(([id]) => id);
  for (const [id, w] of Object.entries(GAP)) {
    for (const key of ['law', 'lead', 'title', 'today', 'like', 'change', 'missing', 'todo']) assert.ok(w[key], `${id} ${key}`);
    assert.ok(groups.includes(w.group), id);
    assert.ok(ROW_ORDER.includes(id), id);
    assert.ok(IMPACT[id], `${id}: what it means for the business`);
  }
  for (const f of weak.findings) assert.ok(GAP[f.id] || CONFIRM[f.id], f.id);
  assert.doesNotMatch(textOf(reportHtml(withStatus('fail'), NOW)), NONSENSE);
  assert.doesNotMatch(textOf(reportHtml(withStatus('review'), NOW)), NONSENSE);
});

test('a site with no gaps is never told it has some', () => {
  const text = textOf(reportHtml(withStatus('pass'), NOW));
  assert.match(text, /Your website looks good from outside/);
  assert.doesNotMatch(text, /not yet ready|to fix first|more gaps?|these gaps|Most gaps/);
  assert.match(text, /A website check cannot judge this/, 'it never claims children are fine');
});

test('a missing cookie banner does not come before a problem of its own', () => {
  const findings = weak.findings.map((f) => ({ ...f, status: ['trackers-before-consent', 'consent-banner', 'rights-route'].includes(f.id) ? 'fail' : 'pass' }));
  const text = textOf(reportHtml({ ...weak, findings }, NOW));
  assert.match(text, /The 3 problems to fix first[\s\S]*1\. Tracking starts[\s\S]*2\. No clear way[\s\S]*3\. Visitors cannot say no/, 'it comes after the others');
  assert.doesNotMatch(text, /more privacy gaps?/);
});

test('the other duties name only what this website showed, and are never counted', () => {
  const part = (result) => textOf(reportHtml(result, NOW)).match(/Other duties to check.*?₹150 crore/)[0];
  assert.match(part(weak), /not counted as problems[\s\S]*filled in your forms[\s\S]*tools from Google, a foreign company/);
  assert.match(part({ ...weak, facts: { ...weak.facts, trackers: [] }, tech: { checks: [], tools: [{ group: 'email', name: 'Google Workspace' }] } }), /Your website or your company email uses tools from Google, a foreign company/);
  const plain = { ...weak, facts: { ...weak.facts, trackers: [] }, findings: weak.findings.filter((f) => f.id !== 'form-notice') };
  assert.doesNotMatch(part(plain), /Your website|foreign|your forms/, 'nothing is said that we did not see');
  const child = { ...plain, findings: plain.findings.map((f) => (f.id === 'children' ? { ...f, status: 'review' } : f)) };
  assert.match(part(child), /seems to be for children/);
  assert.match(part({ ...weak, facts: { ...weak.facts, trackers: ['Google Ads', 'Meta (Facebook) Pixel', 'CleverTap'] } }), /tools from Google and Meta \(Facebook\), which are foreign companies/);
});

test('an unknown or old check still makes a safe report', () => {
  const findings = ['fail', 'review', 'pass'].map((status, i) => ({ id: `x${i}`, area: 'Forms', title: `<b>Title ${i}</b>`, status, weight: 1, detail: '', fix: `Do ${i}`, law: '' }));
  const html = reportHtml({ finalUrl: 'https://old.test/', score: 40, findings }, NOW);
  assert.match(html, /&lt;b&gt;Title 0/);
  assert.match(html, /Do 0/);
  assert.doesNotMatch(html, /<b>Title/);
  assert.doesNotMatch(textOf(html), NONSENSE);
  assert.doesNotMatch(textOf(html), /When someone opens your website/, 'no visit numbers were saved');
});

test('the words never contradict each other', () => {
  const of = (statuses, extra = {}) => reportHtml({ finalUrl: 'https://shop.test/', score: 40, scannedAt: '2026-12-16T05:00:00.000Z', findings: Object.entries(statuses).map(([id, status]) => ({ id, status, area: 'Forms', weight: 3, title: id, detail: '', fix: '', ...extra[id] })) });
  const none = of({ 'policy-exists': 'fail', 'policy-data': 'fail', 'policy-dpdp': 'fail', 'policy-linked': 'fail', 'form-notice': 'fail', 'rights-route': 'fail' });
  assert.doesNotMatch(none, /in your privacy policy|not updated for the new law|It does not list/, 'no policy, so nothing is said about its text');
  assert.match(none, /The 3 problems[\s\S]*No clear way to ask[\s\S]*The details you collect/);
  assert.match(none, /asks visitors for their details/);
  assert.match(of({ 'policy-exists': 'fail', 'policy-linked': 'pass' }), /has a privacy policy link, but we found no policy/);
  assert.match(of({ 'rights-route': 'fail', 'policy-contact': 'pass' }), /We found a contact for privacy questions, but/);
  assert.match(of({ 'consent-banner': 'review' }), /1\. Confirm the website points/);
  const old = of({ 'rights-route': 'fail', https: 'pass' }, { 'rights-route': { area: 'User rights' }, https: { area: 'Security' } });
  assert.match(old, /People’s rights 0 · Security 100/, 'checks saved with the old area names keep their scores');
});

test('the plan dates fit the deadline', () => {
  const plan = planDates(NOW);
  assert.equal(plan.daysLeft, 148);
  assert.equal(plan.spareWeeks, 6);
  assert.deepEqual(plan.when, ['11 to 22 Jan 2027', '25 Jan to 19 Feb', '15 Feb to 31 Mar', 'April 2027']);
  const at = (day) => textOf(reportHtml(weak, Date.parse(`${day}T10:00:00+05:30`)));
  assert.match(at('2027-04-20'), /The plan: start now/);
  assert.match(at('2027-05-12'), /\b1 day left/);
  const after = at('2027-06-01');
  assert.match(after, /have applied since 13 May 2027/);
  assert.doesNotMatch(after, /days? left|apply from|ready before the deadline/);
});
