import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate } from '../lib/checks.js';

const page = (url, text = '', extra = {}) => ({ url, text, title: 'Shop', links: [], forms: [], frames: [], headers: {}, languages: [], ...extra });
const FILLER = ' This is our privacy policy about personal data.'.repeat(12);
function run({ policy = '', homeText = '', title = 'Shop', banner = null, requests = [], contact = '' } = {}) {
  const home = page('https://shop.test/', homeText, { title, banner, links: [{ text: 'Privacy Policy', href: 'https://shop.test/privacy' }] });
  const pages = { privacy: page('https://shop.test/privacy', policy + FILLER) };
  if (contact) pages.contact = page('https://shop.test/contact', contact);
  const result = evaluate({ requestedUrl: 'shop.test', home, pages, requests, cookies: [] });
  return Object.fromEntries(result.findings.map((f) => [f.id, f]));
}
const GA = ['https://www.google-analytics.com/g/collect?v=2'];

test('data list: a real list passes, a vague line needs a look, nothing fails', () => {
  assert.equal(run({ policy: 'We collect your name, email and phone number.' })['policy-data'].status, 'pass');
  assert.equal(run({ policy: 'We collect personal data when you use the site.' })['policy-data'].status, 'review');
  assert.equal(run({ policy: 'Hello.' })['policy-data'].status, 'fail');
});

test('purpose: a stated use passes, the bare word needs a look', () => {
  assert.equal(run({ policy: 'We use your information to deliver your order.' })['policy-purpose'].status, 'pass');
  assert.equal(run({ policy: 'Data is handled for business purposes.' })['policy-purpose'].status, 'review');
  assert.equal(run({ policy: 'Hello.' })['policy-purpose'].status, 'fail');
});

test('complaint timeline and nomination are looked for', () => {
  const s = run({ policy: 'We will resolve any grievance within thirty (30) days. You may nominate another person.' });
  assert.equal(s['policy-timeline'].status, 'pass');
  assert.equal(s['policy-nominate'].status, 'pass');
  const t = run({ policy: 'Complaints are answered in 15 working days.' });
  assert.equal(t['policy-timeline'].status, 'pass');
  const none = run({ policy: 'Write to us with a complaint.' });
  assert.equal(none['policy-timeline'].status, 'fail');
  assert.equal(none['policy-nominate'].status, 'fail');
});

test('a data contact on the contact page counts, a general email does not', () => {
  assert.equal(run({ policy: 'Hello.', contact: 'Grievance Officer: A. Sharma' })['policy-contact'].status, 'pass');
  assert.equal(run({ policy: 'Hello.', contact: 'Email sales@shop.test' })['policy-contact'].status, 'fail');
});

test('cookie banner: one-click reject passes, settings only needs a look, accept only fails', () => {
  const with_ = (buttons, requests = GA) => run({ banner: { buttons }, requests })['consent-banner'];
  assert.equal(with_(['Accept all', 'Reject all']).status, 'pass');
  assert.equal(with_(['Accept', 'Necessary only']).status, 'pass');
  assert.equal(with_(['Accept all', 'Manage preferences']).status, 'review');
  assert.equal(with_(['Accept']).status, 'fail');
  assert.equal(with_(['OK'], []).status, 'review');
});

test('a children’s site that tracks visitors fails', () => {
  assert.equal(run({ title: 'Toys for kids', requests: GA })['children'].status, 'fail');
  assert.equal(run({ title: 'Toys for kids' })['children'].status, 'review');
  assert.equal(run({ title: 'Shop', requests: GA })['children'].status, 'na');
});

test('cookie sentences and stray words do not pass the policy checks', () => {
  const s = run({ policy: 'We collect information when you visit. Our company name is Shop. We use cookies to improve the site. We were nominated for an award. Complaints about damaged goods must be raised within 7 days of delivery.' });
  assert.equal(s['policy-data'].status, 'review');
  assert.notEqual(s['policy-purpose'].status, 'pass');
  assert.equal(s['policy-nominate'].status, 'fail');
  assert.equal(s['policy-timeline'].status, 'fail');
});

test('each check is saved with the rules version', () => {
  const home = page('https://shop.test/', '', { links: [] });
  const result = evaluate({ requestedUrl: 'shop.test', home, pages: {}, requests: [], cookies: [] });
  assert.equal(typeof result.rulesVersion, 'number');
});
