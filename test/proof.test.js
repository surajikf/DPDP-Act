// The further pictures for the detailed report: the cookie box close up, more forms, and places in the policy.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { base, close, form, found, ids, onTarget, open, pageOf, PINK, site, withPage } from './shots-site.js';

const { takeShots } = await import('../lib/shots.js');
before(open);
after(close);

const cookieBox = (buttons) => `<div class="cookie-bar" style="position:fixed;left:0;right:0;bottom:0;height:160px;background:#f0f;color:#f0f">We use cookies. ${buttons}</div>`;
test('a cookie box is shown close up only when nothing in it says no', async () => {
  const only = await withPage(cookieBox('<button style="background:#f0f;color:#f0f;border:0">Accept all</button>'), ['consent-banner', 'trackers-before-consent']);
  await onTarget(only.shots.find((s) => s.id === 'cookie'), PINK);
  for (const no of ['<button>Accept Only Necessary</button>', '<a href="#">Reject</a>', '<span onclick="x()">Cookie settings</span>']) {
    assert.ok(!ids(await withPage(cookieBox(`<button>Accept all</button>${no}`), ['consent-banner'])).includes('cookie'), no);
  }
});

test('different forms are shown, and the same form only once', async () => {
  const pages = [base, `${base}contact`];
  assert.deepEqual(ids(await takeShots({ ...found('form-notice'), pagesChecked: pages, evidence: { forms: pages.map((page) => ({ page, personalFields: ['email'], privacyMention: false })) } })), ['form', 'form', 'home']);
  site.home = pageOf(`${form('')}<br>${form('')}`);
  try { assert.deepEqual(ids(await takeShots(found('form-notice'))), ['form', 'home']); } finally { site.home = site.bad; }
});

const FILL = '<p>We keep a list of the things you buy in our shop so that we can send them to your home on the day you choose.</p>'.repeat(14);
const mark = (text) => `<span style="background:#f0f;color:#f0f;font-size:32px">${text}</span>`;
const readPolicy = async (body, ...fails) => {
  site.policy = pageOf(`<main><h1>Privacy policy</h1>${body}</main>`).replace(/<p style="height:900px">[\s\S]*/, '<footer style="height:500px">Sample Shop</footer>');
  return takeShots({ ...found(...fails), pagesChecked: [base, `${base}privacy-policy`] });
};
test('in the policy the old date, the old law and the last lines are marked', async () => {
  const dated = await readPolicy(`<p>${mark('Last updated: <b>5 May 2018</b>')}</p>${FILL}`, 'policy-date');
  assert.deepEqual(ids(dated), ['date', 'home', 'policy']);
  assert.equal(dated.shots.find((s) => s.id === 'date').date, 'May 2018');
  await onTarget(dated.shots.find((s) => s.id === 'date'), PINK);
  const law = await readPolicy(`${FILL}<p>This page is made under the ${mark('Rules, 2011')} of India.</p>${FILL}`, 'policy-dpdp');
  await onTarget(law.shots.find((s) => s.id === 'oldlaw'), PINK);
  const end = await readPolicy(`${FILL}<p>${mark('Thank you for reading all of this page.')}</p>`, 'policy-grievance');
  assert.equal(end.shots.find((s) => s.id === 'end').lacks, 'policy-grievance');
  await onTarget(end.shots.find((s) => s.id === 'end'), PINK);
});

test('a policy with words close to the subject is not said to be silent about it', async () => {
  const made = await readPolicy(`${FILL}<p>We provide a way to correct, update or even remove the user's personal data.</p>`, 'policy-rights', 'policy-grievance');
  assert.deepEqual(ids(made), ['home', 'policy']);
});

test('a policy that was changed after the check gives no such picture', async () => {
  const made = await readPolicy(`<p>Last updated: 5 May 2026</p>${FILL}<p>Under the DPDP Act and not the Rules, 2011. To complain, write to our grievance officer at care@shop.example.</p>`, 'policy-date', 'policy-dpdp', 'policy-grievance');
  assert.deepEqual(ids(made), ['home', 'policy']);
});
