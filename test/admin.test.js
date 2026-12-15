import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import { registerHooks } from 'node:module';
import path from 'node:path';

// Plain Node needs the file name that Next fills in by itself.
registerHooks({ resolve: (name, context, next) => next(name === 'next/server' ? 'next/server.js' : name, context) });

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dpdp-admin-'));
process.env.ADMIN_PASSWORD = 'test-only';
for (const key of ['SUPABASE_DB_URL', 'TURSO_DATABASE_URL', 'SHEET_WEBHOOK_URL', 'MAIL_WEBHOOK_URL', 'CLIENT_IP_HEADER', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'ADMIN_EMAILS']) delete process.env[key];

const { safeNext } = await import('../lib/admin-auth.js');
const { istStamp, istText } = await import('../lib/dates.js');
const { evaluate, MANUAL_CHECKS } = await import('../lib/checks.js');
const { headingOf } = await import('../lib/plain.js');
const { salesHtml, technicalHtml } = await import('../lib/team-reports.js');
const { HOW } = await import('../lib/report-notes.js');

const admin = await import('../app/admin/route.js');
const form = (body, headers = {}) => admin.POST(new Request('http://x.test/admin', {
  method: 'POST', body: new URLSearchParams(body), headers: { host: 'x.test', origin: 'http://x.test', ...headers } }));
const login = (password, ip, extra = {}) => form({ kind: 'login', name: 'Priya', password, ...extra }, { 'x-forwarded-for': ip });
const cookieOf = (response) => response.headers.get('set-cookie')?.split(';')[0];
const open = (cookie, path = '/admin') => admin.GET(new Request(`http://x.test${path}`, { headers: { host: 'x.test', ...(cookie && { cookie }) } }));
const signedIn = async (cookie) => (await (await open(cookie)).text()).includes('Signed in as');

test('signing in sets a safe cookie and returns to the page that was asked for', async () => {
  const response = await login('test-only', '1.0.0.1', { next: '/admin?site=shop.test' });
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), '/admin?site=shop.test');
  assert.match(response.headers.get('set-cookie'), /HttpOnly; SameSite=Lax$/);
  assert.equal(await signedIn(cookieOf(response)), true);
  const secure = await form({ kind: 'login', name: 'Priya', password: 'test-only' }, { 'x-forwarded-proto': 'https' });
  assert.match(secure.headers.get('set-cookie'), /; Secure$/, 'https only when the site uses https');
  assert.match((await form({ kind: 'logout' })).headers.get('set-cookie'), /Max-Age=0/);
  for (const bad of ['https://evil.test', '//evil.test', '/admin.evil', '/admin?x=\r\nSet-Cookie:a', '/api/report/../../x', 'javascript:alert(1)']) assert.equal(safeNext(bad), '/admin', bad);
  assert.equal(safeNext('/api/report/abc?type=sales'), '/api/report/abc?type=sales');
});

test('a changed, made-up or out-of-date cookie does not sign anyone in', async () => {
  const cookie = cookieOf(await login('test-only', '1.0.0.2'));
  const [body, signature] = cookie.slice('dpdp_admin='.length).split('.');
  const forged = Buffer.from(JSON.stringify({ name: 'Boss', until: Date.now() + 1e9 })).toString('base64url');
  for (const value of ['', 'x', `${forged}.${signature}`, `${body}.`, `${body}.AAAA`]) assert.equal(await signedIn(`dpdp_admin=${value}`), false, value);
  const real = Date.now;
  Date.now = () => real() + 13 * 3_600_000;
  try { assert.equal(await signedIn(cookie), false, 'ends after 12 hours'); } finally { Date.now = real; }
  process.env.ADMIN_PASSWORD = 'changed';
  assert.equal(await signedIn(cookie), false, 'a new password signs everyone out');
  process.env.ADMIN_PASSWORD = 'test-only';
});

test('ten wrong passwords lock the address out, even for the right one', async () => {
  for (let i = 0; i < 10; i += 1) assert.equal((await login(`wrong${i}`, '1.1.1.1')).status, 403);
  assert.equal((await login('wrong', '1.1.1.1')).status, 429);
  assert.equal((await login('test-only', '1.1.1.1')).status, 429);
  assert.equal((await login('test-only', '2.2.2.2')).status, 303, 'other addresses still work');
  assert.match(await (await login('wrong', '2.2.2.2', { name: '"><script>' })).text(), /value="&quot;&gt;&lt;script&gt;"/);
});

test('Google lets in only the people on the list', async () => {
  const google = await import('../app/api/auth/google/route.js');
  const call = (path, cookie) => google.GET(new Request(`http://x.test/api/auth/google${path}`, { headers: { host: 'x.test', ...(cookie && { cookie }) } }));
  assert.equal((await call('')).status, 503, 'off until it is set up');
  Object.assign(process.env, { GOOGLE_CLIENT_ID: 'client-1', GOOGLE_CLIENT_SECRET: 'secret-1', ADMIN_EMAILS: 'asha@gmail.test, @ikf.test' });
  const realFetch = globalThis.fetch;
  // Plays Google: answers with an identity made from the request and the given changes.
  async function tryAs(changes, { state } = {}) {
    const start = await call('?next=/admin?view=websites');
    const to = new URL(start.headers.get('location'));
    assert.equal(to.host, 'accounts.google.com');
    assert.equal(to.searchParams.get('redirect_uri'), 'http://x.test/api/auth/google');
    assert.ok(!to.href.includes('secret-1'));
    globalThis.fetch = async (url, { body }) => {
      assert.ok(body.get('code_verifier'));
      const id = { iss: 'https://accounts.google.com', aud: 'client-1', exp: Date.now() / 1000 + 60, nonce: to.searchParams.get('nonce'), email_verified: true, name: 'Asha K', ...changes };
      return Response.json({ id_token: `x.${Buffer.from(JSON.stringify(id)).toString('base64url')}.x` });
    };
    return call(`?code=c&state=${state || to.searchParams.get('state')}`, cookieOf(start));
  }
  const realError = console.error;
  try {
    const ok = await tryAs({ email: 'Asha@Gmail.test' });
    assert.equal(ok.headers.get('location'), '/admin?view=websites');
    const cookie = ok.headers.getSetCookie()[0].split(';')[0];
    assert.equal(await signedIn(cookie), true);
    assert.equal((await tryAs({ email: 'new@ikf.test', hd: 'ikf.test' })).status, 303, 'anyone in the company');
    assert.equal((await tryAs({ email: 'fake@ikf.test' })).status, 403, 'a personal account with a company address');
    assert.equal((await tryAs({ email: 'x@other.test', hd: 'other.test' })).status, 403);
    assert.equal((await tryAs({ email: 'asha@gmail.test', email_verified: false })).status, 403);
    assert.equal((await tryAs({ email: 'asha@gmail.test' }, { state: 'wrong' })).status, 403);
    assert.equal((await call('?code=c&state=s')).status, 403, 'not started in this browser');
    console.error = () => {};
    for (const wrong of [{ aud: 'other-app' }, { nonce: 'old' }, { exp: 1 }, { iss: 'https://evil.test' }]) assert.equal((await tryAs({ email: 'asha@gmail.test', ...wrong })).status, 502);
    process.env.ADMIN_EMAILS = '@ikf.test';
    assert.equal(await signedIn(cookie), false, 'taken off the list, signed out');
  } finally {
    console.error = realError;
    globalThis.fetch = realFetch;
    for (const key of ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'ADMIN_EMAILS']) delete process.env[key];
  }
});

test('dates are Indian time, across midnight too', () => {
  assert.equal(istStamp('2026-12-14T20:00:00.000Z'), '2026-12-15 01:30');
  assert.match(istText('2026-12-14T20:00:00.000Z'), /^15 Dec 2026, 1:30/);
  assert.equal(istText(''), '');
});

const page = (url, extra = {}) => ({ url, text: 'Welcome', title: 'Shop', links: [], forms: [], frames: [], headers: {}, languages: [], ...extra });
const result = evaluate({
  requestedUrl: 'shop.test', pages: {},
  home: page('https://shop.test/', { forms: [{ personalFields: 2, sensitive: [], checkboxes: 0, preChecked: 0, privacyMention: false }] }),
  requests: ['https://shop.test/app.js', 'https://www.google-analytics.com/g/collect?v=2', 'https://www.google-analytics.com/g/collect?v=3'],
  cookies: [{ name: '_ga', value: 'PRIVATE-VALUE', domain: '.shop.test', secure: false, httpOnly: false, sameSite: 'Lax', expires: -1 }],
});

test('evidence is kept without cookie values', () => {
  assert.deepEqual(result.evidence.hosts, [{ host: 'www.google-analytics.com', requests: 2, tracker: 'Google Analytics' }]);
  assert.equal(result.evidence.cookies[0].tracking, true);
  assert.ok(!JSON.stringify(result).includes('PRIVATE-VALUE'));
});

test('the technical report covers every check and the evidence', () => {
  const html = technicalHtml(result);
  for (const f of result.findings) assert.ok(html.includes(headingOf(f).replaceAll("'", '&#39;')), f.id);
  for (const f of result.findings.filter((x) => x.fix)) assert.ok(HOW[f.id], `steps for ${f.id}`);
  for (const m of MANUAL_CHECKS) assert.ok(html.includes(m.title));
  assert.match(html, /www\.google-analytics\.com/);
  assert.doesNotMatch(html, /undefined|\[object/);
});

test('the sales sheet is marked internal, escapes input and fits each kind of visitor', () => {
  const unknown = salesHtml(result);
  assert.match(unknown, /Do not send this to the client/);
  assert.match(unknown, /No contact details/);
  const known = salesHtml(result, { lead: { name: '<b>Asha</b>', email: 'a@x.test', phone: '', marketing: 0 } });
  assert.match(known, /&lt;b&gt;Asha/);
  assert.match(known, /do not add them to a mailing list/);
  assert.doesNotMatch(unknown + known, /undefined|\[object/);
});

test('both reports work for an old check with no evidence and for a perfect site', () => {
  const { evidence, projection, areas, ...old } = result;
  assert.match(technicalHtml(old), /Run the check again/);
  assert.ok(salesHtml(old));
  const perfect = { ...result, score: 100, grade: 'A', findings: result.findings.map((f) => ({ ...f, status: 'pass', fix: '' })) };
  assert.match(salesHtml(perfect), /look good/);
  assert.doesNotMatch(technicalHtml(perfect), /Fix list/);
});

// Through the real routes, with a temporary database.
const db = await import('../lib/db.js');
const report = await import('../app/api/report/[token]/route.js');
const COOKIE = cookieOf(await login('test-only', '9.9.9.9'));
const request = (path, { auth = true, body, origin = 'http://x.test' } = {}) => new Request(`http://x.test${path}`, {
  ...(body && { method: 'POST', body: new URLSearchParams(body) }),
  headers: { host: 'x.test', 'x-forwarded-for': '9.9.9.9', ...(auth && { cookie: COOKIE }), ...(body && { origin }) } });
const see = async (path) => (await admin.GET(request(path))).text();
const post = (body, options) => admin.POST(request('/admin', { body, ...options }));
const scanOf = (host, score) => ({ ...result, finalUrl: `https://${host}/`, score });
const leadOf = (host, name, extra = {}) => db.saveLead({ scanId: null, name, email: `${name}@x.test`.toLowerCase(), phone: '', marketing: false, consentText: 'x', result: scanOf(host, 40), ...extra });

const scanId = await db.saveScan(scanOf('www.shop.test', 40));
await db.saveScan(scanOf('shop.test', 48));
await db.saveScan(scanOf('quiet.test', 30));
await db.saveScan(scanOf('www.ikf.co.in', 40));
const { token, id: ashaId } = await leadOf('shop.test', 'Asha', { phone: '+91 90000 00000' });
await leadOf('mail.test', 'Ravi');

test('Today puts the hottest enquiry first and leaves our own site out', async () => {
  const html = await see('/admin');
  assert.match(html, /2 websites to follow up/);
  assert.ok(html.indexOf('shop.test') < html.indexOf('mail.test'));
  assert.match(html, /Low score and left a phone number/);
  assert.match(html, /href="tel:\+919000000000"/);
  assert.match(html, /Worth finding a contact[\s\S]*quiet\.test/);
  assert.ok(!html.includes('site=ikf.co.in'));
});

test('every checked website is listed once, with search and filters', async () => {
  const all = await see('/admin?view=websites');
  assert.equal(all.split('class="name"').length - 1, 3);
  assert.match(all, /Checked 2 times/);
  assert.match(all, /up 8/);
  const found = await see('/admin?view=websites&q=ASHA');
  assert.ok(found.includes('site=shop.test') && !found.includes('site=quiet.test'));
  assert.match(await see('/admin?view=websites&show=hidden'), /site=ikf\.co\.in/);
  assert.match(await see('/admin?view=websites&q=%3Cscript%3E'), /Nothing matches “&lt;script&gt;”/);
  assert.equal((await admin.GET(request('/admin?view=websites&show=constructor&n=abc'))).status, 200);
});

test('a website page shows its emails safely', async () => {
  assert.match(await see('/admin?view=enquiries'), /Email to sales: <span class="muted">none/);
  await db.logMail({ id: 'm1', leadId: ashaId, to: '', subject: 'Hot lead: shop.test', html: '<script>alert(1)</script><p>"Call" now</p>', sendAt: null });
  await db.mailSent('m1');
  assert.match(await see('/admin?view=enquiries'), /Email to sales: <a [^>]*>Sent \d/);
  const html = await see('/admin?site=shop.test');
  assert.match(html, /Hot lead: shop\.test/);
  assert.match(html, /To the sales team · Sent \d/);
  assert.match(html, /<iframe sandbox /);
  assert.ok(!html.includes('<script>'), 'email content stays inside its frame');
  assert.doesNotMatch(html, / on[a-z]+="/, 'no scripts inside the page');
  assert.equal((await admin.GET(request('/admin?site=nothere.test'))).status, 404);
  for (const path of ['/admin', '/admin?site=shop.test', '/admin?view=websites', '/admin?view=enquiries', '/admin?view=requests', '/admin?format=csv']) {
    const text = await (await admin.GET(request(path, { auth: false }))).text();
    assert.ok(text.includes('type="password"') && !/Asha|shop\.test<|Signed in as/.test(text), path);
  }
});

const today = istStamp(new Date().toISOString()).slice(0, 10);

test('one tap after a call sets the status, the next call and the history', async () => {
  const tap = (outcome, extra) => post({ kind: 'call', host: 'shop.test', outcome, ...extra });
  const saved = async () => db.followupOf('shop.test');
  assert.equal((await tap('noanswer', { back: 'today' })).headers.get('location'), '/admin?ok=call');
  assert.equal((await saved()).status, 'called');
  assert.ok((await saved()).next_call > today);
  assert.equal((await saved()).owner, 'Priya', 'the caller looks after it from now on');
  assert.match(await see('/admin'), /Planned calls[\s\S]*site=shop\.test/);
  await tap('interested', { note: 'Spoke to <Asha>', next_call: '2099-01-01' });
  assert.equal((await saved()).next_call, '2099-01-01');
  await tap('noanswer');
  assert.equal((await saved()).status, 'interested', 'no answer does not undo interest');
  const html = await see('/admin?site=shop.test');
  assert.match(html, /Spoke to &lt;Asha&gt;/);
  assert.match(html, /Call: Interested\. Next call [^<]*<\/div><span class="muted small">[^<]* · Priya/);
  assert.match(await see('/admin?view=websites&show=mine'), /site=shop\.test/);
  await tap('won');
  assert.equal((await saved()).next_call, '');
  for (const bad of [{ next_call: '2020-01-01' }, { next_call: '2099-02-31' }]) {
    const refused = await tap('callback', { note: 'keep me', ...bad });
    assert.equal(refused.status, 422);
    assert.match(await refused.text(), /keep me<\/textarea>/, 'what was typed is kept');
  }
  assert.equal((await tap('constructor')).status, 422);
  assert.equal((await post({ kind: 'constructor', host: 'shop.test' })).status, 400);
  assert.equal((await post({ kind: 'call', host: 'missing.test', outcome: 'won' })).status, 404);
  assert.equal((await post({ kind: 'call', host: 'shop.test', outcome: 'lost' }, { origin: 'https://evil.test' })).status, 403);
  assert.equal((await post({ kind: 'call', host: 'shop.test', outcome: 'lost' }, { auth: false })).status, 403);
  assert.equal((await saved()).status, 'won', 'refused forms change nothing');
});

test('a date can be overdue, and a new enquiry is never hidden under Won', async () => {
  await db.saveFollowup({ host: 'shop.test', status: 'called', nextCall: '2020-01-01' });
  assert.match(await see('/admin'), /Call overdue/);
  const plan = (extra) => post({ kind: 'followup', host: 'shop.test', status: 'called', next_call: '2020-01-01', owner: 'Ravi', ...extra });
  assert.equal((await plan()).status, 303, 'an old date may stay while something else changes');
  assert.match(await see('/admin?site=shop.test'), /Looked after by Ravi\./);
  await plan({ status: 'won', next_call: '' });
  assert.match(await see('/admin'), /1 website to follow up/);
  await new Promise((resolve) => setTimeout(resolve, 5));
  const { id } = await leadOf('shop.test', 'Second');
  assert.match(await see('/admin'), /New enquiry after you marked this Won/);
  await db.deleteLead(id);
});

test('contacts and websites can be added, changed and deleted', async () => {
  const add = (extra) => post({ kind: 'contact-add', host: 'https://www.Found.test/about', form: 'site-new', name: 'Meera', phone: '98765 43210', email: '', ...extra });
  assert.equal((await add()).headers.get('location'), '/admin?site=found.test&ok=contact');
  let html = await see('/admin?site=found.test');
  assert.match(html, /wa\.me\/919876543210/);
  assert.match(await see('/admin'), /Contact added, not called yet/);
  for (const bad of [{ host: 'nonsense' }, { name: '' }, { email: 'x' }, { phone: 'abc' }, { phone: '', email: '' }]) assert.equal((await add(bad)).status, 422, JSON.stringify(bad));
  const id = html.match(/id="contact-(\d+)"/)[1];
  assert.equal((await post({ kind: 'contact-edit', host: 'shop.test', id, name: 'Wrong', phone: '9999999999' })).status, 303);
  assert.ok(!(await see('/admin?site=found.test')).includes('Wrong'), 'only through its own website');
  await post({ kind: 'contact-edit', host: 'found.test', id, name: 'Meera Iyer', role: 'Owner', phone: '', email: 'm@found.test' });
  html = await see('/admin?site=found.test&ok=contact');
  assert.match(html, /Contact saved\./);
  assert.match(html, /Meera Iyer[\s\S]*Owner/);
  const ask = await post({ kind: 'contact-delete', host: 'found.test', id });
  assert.match(await ask.text(), /name="sure" value="1"/, 'asks first when JavaScript is off');
  assert.equal((await post({ kind: 'contact-delete', host: 'found.test', id, sure: '1' })).headers.get('location'), '/admin?view=websites&ok=deleted-contact');
  await post({ kind: 'site-delete', host: 'quiet.test', sure: '1' });
  assert.equal((await admin.GET(request('/admin?site=quiet.test'))).status, 404);
});

test('notes and enquiry details can be corrected, the call record cannot', async () => {
  const notes = await db.notesFor('shop.test');
  const note = notes.find((n) => n.kind === 'note');
  const log = notes.find((n) => n.kind === 'log');
  await post({ kind: 'note-edit', host: 'shop.test', id: String(note.id), note: 'Corrected' });
  await post({ kind: 'note-edit', host: 'shop.test', id: String(log.id), note: 'Faked' });
  const bodies = (await db.notesFor('shop.test')).map((n) => n.body);
  assert.ok(bodies.includes('Corrected') && !bodies.includes('Faked'));
  await db.logMail({ id: 'later', leadId: ashaId, to: 'asha@x.test', subject: 'Check again', html: 'x', sendAt: null });
  await db.enqueue({ mailId: 'later', to: 'asha@x.test' }, ashaId, { sendAt: '2000-01-01' });
  const edit = (extra) => post({ kind: 'lead-edit', host: 'shop.test', id: String(ashaId), name: 'Asha K', email: 'asha.k@x.test', phone: '+91 90000 00000', ...extra });
  assert.equal((await edit({ email: '' })).status, 422);
  assert.equal((await edit()).status, 303);
  assert.equal((await db.getLead(ashaId)).name, 'Asha K');
  assert.equal(JSON.parse((await db.dueMail())[0].payload).to, 'asha.k@x.test', 'waiting emails go to the new address');
  assert.equal((await edit({ id: '999' })).status, 404);
});

test('data requests show what we hold and keep a record of the answer', async () => {
  const { id } = await db.saveRequest({ email: 'ASHA.K@x.test', type: 'erase', message: '<b>please</b>' });
  let html = await see('/admin?view=requests');
  assert.match(html, /Delete their details[\s\S]*&lt;b&gt;please[\s\S]*We hold their details under <a [^>]*>shop\.test/);
  assert.match(await see('/admin'), /1 person is waiting for an answer/);
  await post({ kind: 'request-done', id: String(id) });
  html = await see('/admin?view=requests');
  assert.match(html, /Nothing to answer[\s\S]*Answered [^<]* by Priya/);
  await post({ kind: 'request-open', id: String(id) });
  assert.match(await see('/admin?view=requests'), /Mark as answered/);
  await post({ kind: 'request-delete', id: String(id), sure: '1' });
  assert.equal((await db.listRequests()).length, 0);
});

test('downloads follow the search and cannot run formulas', async () => {
  await post({ kind: 'contact-add', host: 'formula.test', name: '=HYPERLINK("x")', phone: '+91 98765 43210' });
  const csv = await see('/admin?view=websites&q=formula&format=csv');
  assert.equal(csv.trim().split('\r\n').length, 2);
  assert.match(csv, /"'=HYPERLINK\(""x""\)","'\+91/);
  assert.match(await see('/admin?view=enquiries&format=csv'), /"Asha K"/);
  await post({ kind: 'site-delete', host: 'formula.test', sure: '1' });
});

test('all three PDFs open for an enquiry and for a check on its own', async () => {
  const { closeBrowser } = await import('../lib/browser.js');
  const get = (key, query, auth) => report.GET(request(`/api/report/${key}${query}`, { auth }), { params: Promise.resolve({ token: key }) });
  try {
    for (const [key, query, name] of [[token, '?type=sales', 'dpdp-sales-shop.test.pdf'], [scanId, '?type=technical', 'dpdp-technical-www.shop.test.pdf'],
      [scanId, '?type=sales', 'dpdp-sales-www.shop.test.pdf'], [token, '', 'dpdp-report-shop.test.pdf']]) {
      const response = await get(key, query);
      assert.equal(response.status, 200);
      assert.ok(response.headers.get('content-disposition').includes(name));
      assert.match(response.headers.get('content-disposition'), /^inline/, 'opens in the browser');
      assert.equal(Buffer.from(await response.arrayBuffer()).subarray(0, 4).toString(), '%PDF');
    }
    assert.equal((await get(token, '?type=constructor')).status, 404);
    assert.equal((await get('missing', '?type=sales')).status, 404);
    const signedOut = await get(scanId, '?type=sales', false);
    assert.equal(signedOut.status, 303, 'no sign-in, no report');
    assert.equal(signedOut.headers.get('location'), `/admin?next=${encodeURIComponent(`/api/report/${scanId}?type=sales`)}`);
  } finally {
    await closeBrowser();
  }
});

test('deleting the last enquiry also deletes its emails and the notes', async () => {
  await post({ kind: 'lead-delete', id: String(ashaId), host: 'shop.test', sure: '1' });
  const html = await see('/admin?site=shop.test');
  assert.ok(!/Asha|Hot lead/.test(html));
  assert.equal((await db.notesFor('shop.test')).length, 0);
  assert.equal((await db.mailsForLead(ashaId)).length, 0);
});
