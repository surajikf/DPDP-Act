// What the checker tells people must be true: these are statements that were wrong once.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { areaScore, evaluate, trackerNames } from '../lib/checks.js';
import { beforeRules, policyDate } from '../lib/policy-text.js';
import { compare } from '../lib/progress.js';
import { scan } from '../lib/scanner.js';
import { closeBrowser } from '../lib/browser.js';

after(closeBrowser);

const page = (url, text = '', extra = {}) => ({ url, text, title: 'Shop', links: [], forms: [], frames: [], headers: {}, languages: [], ...extra });
const LINK = [{ text: 'Privacy Policy', href: 'https://shop.test/privacy' }];
const FILLER = ' This is our privacy policy about personal data.'.repeat(12);
function run({ policy, links = LINK, title = 'Shop', requests = [], cookies = [], unloaded = [], forms = [], filler = FILLER, more = {} } = {}) {
  const home = page('https://shop.test/', '', { links, title, forms });
  const pages = policy === undefined ? {} : { privacy: page('https://shop.test/privacy', policy + filler, more) };
  const result = evaluate({ requestedUrl: 'shop.test', home, pages, unloaded, requests, cookies });
  return { result, ...Object.fromEntries(result.findings.map((f) => [f.id, f])) };
}
const status = (id, policy) => run({ policy })[id].status;

test('a policy page that did not open is not called missing, and earns no points', () => {
  const r = run({ unloaded: ['privacy'] });
  assert.equal(r['policy-exists'].status, 'review');
  assert.match(r['policy-exists'].detail, /links to a privacy policy, but the page did not open/);
  assert.ok(r['policy-rights'].unknown);
  assert.equal(areaScore(r.result.findings, 'Privacy policy'), null);
  assert.ok(!r.result.areas.some((a) => a.name === 'Privacy policy'));
  assert.equal(r.result.coverage, 'Limited');
  assert.notEqual(r.result.grade, 'A');
  assert.equal(run({ links: [], unloaded: ['privacy'] })['policy-exists'].status, 'fail', 'without a link there is nothing to doubt');
});

test('a policy in an Indian language is found, and left for a person to read', () => {
  const r = run({ policy: 'हम आपका नाम, ईमेल और फोन नंबर एकत्र करते हैं। '.repeat(30), filler: '' });
  assert.equal(r['policy-exists'].status, 'pass');
  assert.equal(r.languages.status, 'pass');
  assert.equal(r['policy-withdraw'].status, 'review');
  assert.ok(r['policy-withdraw'].unknown);
  const hindiLink = [{ text: 'गोपनीयता नीति', href: 'https://shop.test/niti' }];
  assert.equal(run({ policy: 'Hello.', links: hindiLink })['policy-linked'].status, 'pass');
  assert.equal(run({ policy: 'We collect your name. हिन्दी' })['policy-exists'].unknown, undefined, 'one Hindi word does not make a Hindi page');
});

test('a policy says a thing only when a sentence states it', () => {
  assert.equal(status('policy-withdraw', 'You cannot withdraw consent once given.'), 'fail');
  assert.equal(status('policy-withdraw', 'Your consent may not be withdrawn.'), 'fail');
  assert.equal(status('policy-withdraw', 'You may withdraw your consent at any time by writing to us.'), 'pass');
  assert.equal(status('policy-withdraw', 'If you withdraw your consent, we may not be able to serve you.'), 'pass');
  assert.equal(status('policy-retention', 'We have no retention schedule.'), 'fail');
  assert.equal(status('policy-retention', 'We retain it for two years.'), 'pass');
  assert.equal(status('policy-retention', 'We keep your personal data only as long as the law requires.'), 'pass');
  assert.equal(status('policy-retention', 'Our data retention practices are reviewed.'), 'review');
  assert.equal(status('policy-retention', 'How long we keep data Enquiry records: 3 years after our last contact with you.'), 'pass');
  assert.equal(status('policy-sharing', 'We shall not share, sell or rent this information to others.'), 'pass');
  assert.equal(status('policy-rights', 'You need a browser to access this site. We update the correct prices often. Deleted orders are gone.'), 'fail');
  assert.equal(status('policy-rights', 'You may access, correct or delete your data.'), 'pass');
  assert.equal(status('policy-rights', 'You have the right to access your data. Right to correction of errors. Right to erasure when it is no longer needed.'), 'pass');
  assert.equal(status('policy-rights', 'You can update your information in your account. You may view your data there.'), 'review');
  // Policies that speak of "the user", or of what the company offers.
  assert.equal(status('policy-rights', "If the details of the user change, we provide a way to correct, update or even remove the user's personal data."), 'review');
  assert.equal(status('policy-rights', 'Users can view, correct or delete their personal data at any time.'), 'pass');
  assert.equal(status('policy-rights', 'We offer our customers an easy way to see, correct and delete their information.'), 'pass');
  assert.equal(status('policy-rights', 'Users may not modify or delete any information on this website. Our staff may be granted access to the data. We provide information and update or remove it.'), 'fail');
  assert.equal(status('policy-board', 'You may complain to the Data Protection Board of India.'), 'pass');
  assert.equal(status('policy-board', 'We will notify the Data Protection Board of a breach.'), 'review');
  assert.equal(status('policy-grievance', 'Complaints about damaged goods must be raised within 7 days.'), 'fail');
  assert.equal(status('policy-grievance', 'Write to privacy@shop.test with any complaint.'), 'pass');
  assert.equal(status('policy-sharing', 'Our site links to third-party websites.'), 'fail');
  assert.equal(status('policy-sharing', 'We do not share your data with third parties.'), 'pass');
  assert.equal(status('policy-contact', 'Email database@shop.test.'), 'fail');
});

test('Google waiting for permission says nothing about other tools', () => {
  const denied = 'https://www.google-analytics.com/g/collect?gcs=G100';
  const both = run({ requests: [denied, 'https://connect.facebook.net/x.js'] });
  assert.equal(both['trackers-before-consent'].status, 'fail');
  assert.match(both['trackers-before-consent'].detail, /: Meta \(Facebook\) Pixel\.$/);
  assert.deepEqual(both.result.facts.trackers, ['Meta (Facebook) Pixel']);
  const one = run({ requests: [denied] });
  assert.equal(one['trackers-before-consent'].status, 'review');
  assert.equal(one.result.facts.trackersWait, true);
});

test('a class or grade needs a school next to it', () => {
  const kids = (title) => run({ title })['children'].status;
  assert.equal(kids('Grade 5 Titanium Bolts Supplier'), 'na');
  assert.equal(kids("City Children's Hospital"), 'na');
  assert.equal(kids('Class 1 Digital Signature'), 'na');
  assert.equal(kids('Sunrise School: Class 1 to Class 10 admissions'), 'review');
  assert.equal(kids('Toys for kids'), 'review');
});

test('one form on every page is one form', () => {
  const form = { key: 'email:email:|Subscribe', personalFields: 1, sensitive: [], checkboxes: 0, preChecked: 0, privacyMention: false };
  const r = run({ policy: '', forms: [form, form], more: { forms: [form, { ...form, key: 'other' }] } });
  assert.match(r['form-notice'].detail, /^2 of 2 forms/);
  assert.equal(r.result.facts.forms, 2);
  assert.ok(!JSON.stringify(r.result.evidence).includes('Subscribe'));
});

test('companies are counted, not addresses', () => {
  const r = run({ requests: ['www.google-analytics.com', 'www.googletagmanager.com', 'fonts.googleapis.com', 'fonts.gstatic.com', 'www.google.com', 'cdn.other.com.br', 'shop.other.com.br'].map((h) => `https://${h}/x`) });
  assert.equal(r['third-parties'].detail, 'Your home page connects to 2 outside companies: Google, other.com.br.');
});

test('a tool is named only when it is really there', () => {
  const links = [...LINK, { text: 'Video', href: 'https://shop.test/video-intercom-system' }, { text: 'Tool', href: 'https://www.intercom.com/' }, { text: 'About', href: 'https://www.typeform.com/' }];
  assert.equal(run({ links }).widgets, undefined);
  assert.match(run({ requests: ['https://widget.intercom.io/widget/x'] }).widgets.detail, /Intercom chat/);
  assert.match(run({ links: [{ text: 'Chat', href: 'https://wa.me/919800000000' }] }).widgets.detail, /WhatsApp chat/);
  assert.equal(run({ requests: ['https://shop.test/klaro-hero.jpg'] })['consent-banner'].status, 'na');
  assert.deepEqual(run({ requests: ['https://cdn.cookielaw.org/x.js', 'https://shop.test/wp-content/plugins/complianz-gdpr/a.js'] }).result.facts.consentTools, ['OneTrust', 'Complianz']);
  assert.deepEqual(trackerNames(['https://www.googletagmanager.com/gtag/js?id=AW-123']), ['Google Ads']);
  assert.deepEqual(trackerNames(['https://www.googletagmanager.com/gtag/js?id=G-123']), ['Google Analytics']);
  assert.deepEqual(trackerNames(['https://shop.test/go?to=https://connect.facebook.net/x']), []);
});

test('what was not looked at does not count in the score', () => {
  const r = run({ policy: '' });
  assert.ok(r.forms.unknown);
  assert.equal(areaScore(r.result.findings, 'Forms'), null);
});

test('the date of the policy is compared with the day the rules came out', () => {
  const NOW = Date.parse('2026-12-29T00:00:00Z');
  const d = (text) => policyDate(text, NOW);
  assert.deepEqual(d('Last updated: 5 January 2025.'), { year: 2025, month: 1, day: 5 });
  assert.deepEqual(d('Last Updated on November 20th, 2025'), { year: 2025, month: 11, day: 20 });
  assert.deepEqual(d('Effective date: 03/12/2025'), { year: 2025, month: 12, day: 3 });
  assert.deepEqual(d('Updated on 2026-02-01'), { year: 2026, month: 2, day: 1 });
  assert.deepEqual(d('Effective from March 2019. Last updated March 2026.'), { year: 2026, month: 3, day: 0 });
  assert.equal(d('Rules, 2011. Call 2026 times.'), null);
  assert.deepEqual([{ year: 2025, month: 1, day: 5 }, { year: 2025, month: 11, day: 13 }, { year: 2025, month: 11, day: 14 }, { year: 2025, month: 0, day: 0 }, { year: 2026, month: 0, day: 0 }].map(beforeRules), [true, true, false, null, false]);
  assert.equal(status('policy-date', 'Last updated: 5 January 2025.'), 'fail');
  assert.equal(status('policy-date', 'Last updated 2025.'), 'review');
  assert.equal(status('policy-date', 'Last updated: 5 January 2026.'), 'pass');
});

test('a policy that did not open this time is not reported as a change on the website', () => {
  const before = run({ policy: 'We retain it for two years.' }).result;
  const now = run({ unloaded: ['privacy'] }).result;
  assert.equal(compare({ created: '2026-12-01T00:00:00Z', result: before }, now), null);
  assert.ok(compare({ created: '2026-12-01T00:00:00Z', result: before }, before));
});

test('tracking that waits for the first movement of the visitor is still found', async () => {
  process.env.ALLOW_PRIVATE_HOSTS = '127.0.0.1:4064';
  const html = `<title>Shop</title><h1>Shop</h1><p>${'Welcome to our shop. '.repeat(10)}</p><div style="height:3000px"></div>
    <script>addEventListener('scroll', () => { const s = document.createElement('script'); s.src = 'https://www.googletagmanager.com/gtag/js?id=G-TEST'; document.head.append(s); }, { once: true });</script>`;
  const server = await new Promise((resolve) => {
    const s = http.createServer((req, res) => { res.writeHead(req.url === '/' ? 200 : 404, { 'Content-Type': 'text/html' }); res.end(req.url === '/' ? html : 'No'); })
      .listen(4064, '127.0.0.1', () => resolve(s));
  });
  try {
    const r = await scan('http://127.0.0.1:4064/');
    assert.equal(r.findings.find((f) => f.id === 'trackers-before-consent').status, 'fail');
  } finally {
    server.closeAllConnections(); server.close();
    delete process.env.ALLOW_PRIVATE_HOSTS;
  }
});

test('a cookie box that comes 10 seconds after the page is seen, and one that never comes is not made up', async () => {
  process.env.ALLOW_PRIVATE_HOSTS = '127.0.0.1:4065,127.0.0.1:4066';
  const page = (late) => `<title>Shop</title><h1>Shop</h1><p>${'Welcome to our shop. '.repeat(10)}</p><script src="https://www.googletagmanager.com/gtag/js?id=G-TEST"></script>
    <script>${late ? `setTimeout(() => { document.body.insertAdjacentHTML('beforeend', '<div id="cookie-box" style="position:fixed;bottom:0;width:100%;height:90px">We use cookies. <button>Accept all</button> <button>Reject all</button></div>'); }, 10000);` : ''}</script>`;
  const servers = await Promise.all([[4065, true], [4066, false]].map(([port, late]) => new Promise((resolve) => {
    const s = http.createServer((req, res) => { res.writeHead(req.url === '/' ? 200 : 404, { 'Content-Type': 'text/html' }); res.end(req.url === '/' ? page(late) : 'No'); }).listen(port, '127.0.0.1', () => resolve(s));
  })));
  try {
    const [late, never] = await Promise.all([4065, 4066].map((port) => scan(`http://127.0.0.1:${port}/`)));
    const of = (r, id) => r.findings.find((f) => f.id === id).status;
    assert.equal(of(late, 'consent-banner'), 'pass');
    assert.equal(of(late, 'trackers-before-consent'), 'fail', 'the box does not undo the tracking before it');
    assert.equal(of(never, 'consent-banner'), 'fail');
  } finally {
    for (const s of servers) { s.closeAllConnections(); s.close(); }
    delete process.env.ALLOW_PRIVATE_HOSTS;
  }
});

test('refused, missing and wrong pages are told apart on a real website', async () => {
  const form = '<form><input type="email" name="email"><button>Subscribe</button></form>';
  const home = `<title>Shop</title><h1>Shop</h1><p>${'Welcome to our shop. '.repeat(10)}</p><a href="/privacy">Privacy Policy</a> <a href="/contact">Contact</a><form><input name="hotel"><button>Find</button></form>${form}`;
  const answers = { 4061: [403, 'No'], 4062: [404, 'No'], 4063: [200, `<title>404 Page not found</title><p>${'Our privacy page is not here. '.repeat(30)}</p><form><input name="phone"></form>`] };
  process.env.ALLOW_PRIVATE_HOSTS = Object.keys(answers).map((p) => `127.0.0.1:${p}`).join(',');
  const servers = await Promise.all(Object.entries(answers).map(([port, [code, body]]) => new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const [status_, text] = { '/': [200, home], '/privacy': [code, body], '/contact': [200, `<h1>Contact</h1>${form}`] }[req.url] || [404, 'No'];
      res.writeHead(status_, { 'Content-Type': 'text/html' });
      res.end(text);
    }).listen(Number(port), '127.0.0.1', () => resolve(server));
  })));
  try {
    const [refused, missing, wrong] = await Promise.all(Object.keys(answers).map((port) => scan(`http://127.0.0.1:${port}/`)));
    const of = (r, id) => r.findings.find((f) => f.id === id);
    assert.equal(of(refused, 'policy-exists').status, 'review');
    assert.equal(of(missing, 'policy-exists').status, 'fail');
    assert.equal(of(wrong, 'policy-exists').status, 'fail');
    for (const r of [refused, missing, wrong]) assert.match(of(r, 'form-notice').detail, /^1 of 1 forms/);
  } finally {
    for (const s of servers) { s.closeAllConnections(); s.close(); }
    delete process.env.ALLOW_PRIVATE_HOSTS;
  }
});
