import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import { registerHooks } from 'node:module';
import path from 'node:path';

// Plain Node needs the file name that Next fills in by itself.
registerHooks({ resolve: (name, context, next) => next(name === 'next/server' ? 'next/server.js' : name, context) });

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dpdp-admin-'));
Object.assign(process.env, { GOOGLE_CLIENT_ID: 'client-1', GOOGLE_CLIENT_SECRET: 'secret-1', ADMIN_EMAILS: 'asha@gmail.test, priya@gmail.test, @ikf.test' });
for (const key of ['SUPABASE_DB_URL', 'TURSO_DATABASE_URL', 'SHEET_WEBHOOK_URL', 'MAIL_WEBHOOK_URL', 'CLIENT_IP_HEADER', 'INSTANTLY_API_KEY']) delete process.env[key];

const { safeNext } = await import('../lib/admin-auth.js');
const { istStamp, istText } = await import('../lib/dates.js');
const { evaluate } = await import('../lib/checks.js');

const admin = await import('../app/admin/route.js');
const form = (body, headers = {}) => admin.POST(new Request('http://x.test/admin', {
  method: 'POST', body: new URLSearchParams(body), headers: { host: 'x.test', origin: 'http://x.test', ...headers } }));
const cookieOf = (response) => response.headers.get('set-cookie')?.split(';')[0];
const open = (cookie, path = '/admin') => admin.GET(new Request(`http://x.test${path}`, { headers: { host: 'x.test', ...(cookie && { cookie }) } }));
const signedIn = async (cookie) => (await (await open(cookie)).text()).includes('Signed in as');

const google = await import('../app/api/auth/google/route.js');
const call = (path, cookie, headers) => google.GET(new Request(`http://x.test/api/auth/google${path}`, { headers: { host: 'x.test', ...(cookie && { cookie }), ...headers } }));
const codes = new Map();
const sentMail = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  if (String(url) === 'https://mail.test/') { sentMail.push(JSON.parse(options.body)); return Response.json({ ok: true }); }
  if (!String(url).startsWith('https://oauth2.googleapis.com/')) return realFetch(url, options);
  assert.ok(options.body.get('code_verifier'));
  return Response.json(codes.get(options.body.get('code'))());
};
// Plays Google: answers with an identity made from the request and the given changes.
async function tryAs(changes, { state, next = '/admin', headers } = {}) {
  const start = await call(`?next=${encodeURIComponent(next)}`, '', headers);
  const to = new URL(start.headers.get('location'));
  assert.equal(to.host, 'accounts.google.com');
  assert.match(to.searchParams.get('redirect_uri'), /^https?:\/\/x\.test\/api\/auth\/google$/);
  assert.ok(!to.href.includes('secret-1'));
  const code = `code-${codes.size + 1}`;
  codes.set(code, () => {
    const id = { iss: 'https://accounts.google.com', aud: 'client-1', exp: Date.now() / 1000 + 60, nonce: to.searchParams.get('nonce'), email_verified: true, name: 'Asha K', ...changes };
    return { id_token: `x.${Buffer.from(JSON.stringify(id)).toString('base64url')}.x` };
  });
  return call(`?code=${code}&state=${state || to.searchParams.get('state')}`, cookieOf(start), headers);
}
const login = (options) => tryAs({ email: 'priya@gmail.test', name: 'Priya' }, options);

test('signing in sets a safe cookie and returns to the page that was asked for', async () => {
  const response = await login({ next: '/admin?site=shop.test' });
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), '/admin?site=shop.test');
  assert.match(response.headers.getSetCookie()[0], /HttpOnly; SameSite=Lax$/);
  assert.equal(await signedIn(cookieOf(response)), true);
  const secure = await login({ headers: { 'x-forwarded-proto': 'https' } });
  assert.match(secure.headers.getSetCookie()[0], /; Secure$/, 'https only when the site uses https');
  assert.match((await form({ kind: 'logout' })).headers.get('set-cookie'), /Max-Age=0/);
  for (const bad of ['https://evil.test', '//evil.test', '/admin.evil', '/admin?x=\r\nSet-Cookie:a', '/api/report/../../x', 'javascript:alert(1)']) assert.equal(safeNext(bad), '/admin', bad);
  assert.equal(safeNext('/api/report/abc?type=sales'), '/api/report/abc?type=sales');
});

test('a changed, made-up or out-of-date cookie does not sign anyone in', async () => {
  const cookie = cookieOf(await login());
  const [body, signature] = cookie.slice('dpdp_admin='.length).split('.');
  const forged = Buffer.from(JSON.stringify({ name: 'Boss', until: Date.now() + 1e9 })).toString('base64url');
  for (const value of ['', 'x', `${forged}.${signature}`, `${body}.`, `${body}.AAAA`]) assert.equal(await signedIn(`dpdp_admin=${value}`), false, value);
  const real = Date.now;
  Date.now = () => real() + 13 * 3_600_000;
  try { assert.equal(await signedIn(cookie), false, 'ends after 12 hours'); } finally { Date.now = real; }
  process.env.GOOGLE_CLIENT_SECRET = 'changed';
  assert.equal(await signedIn(cookie), false, 'a new client secret signs everyone out');
  process.env.GOOGLE_CLIENT_SECRET = 'secret-1';
});

test('there is no password login any more', async () => {
  process.env.ADMIN_PASSWORD = 'old-one';
  const response = await form({ kind: 'login', name: 'Priya', password: 'old-one' });
  assert.equal(response.status, 403);
  assert.equal(response.headers.get('set-cookie'), null);
  const html = await (await open()).text();
  assert.ok(html.includes('Sign in with Google') && !html.includes('<input'));
  assert.match(html, /Privacy Policy<\/a><a href="\/ai-cold-emails-ppt" target="_blank" rel="noopener">AI Cold Email Campaigns PPT<\/a><\/footer>/, 'the presentation is the last link on the sign-in page');
  delete process.env.ADMIN_PASSWORD;
});

test('Google lets in only the people on the list', async () => {
  const before = { GOOGLE_CLIENT_ID: 'client-1', ADMIN_EMAILS: process.env.ADMIN_EMAILS };
  const realError = console.error;
  try {
    const ok = await tryAs({ email: 'Asha@Gmail.test' }, { next: '/admin?view=websites' });
    assert.equal(ok.headers.get('location'), '/admin?view=websites');
    const cookie = cookieOf(ok);
    assert.equal(await signedIn(cookie), true);
    assert.equal((await tryAs({ email: 'new@ikf.test', hd: 'ikf.test' })).status, 303, 'anyone in the company');
    for (const who of [{ email: 'fake@ikf.test' }, { email: 'x@other.test', hd: 'other.test' }]) {
      const waiting = await tryAs(who);
      assert.ok(!waiting.headers.get('set-cookie'), `${who.email} has to wait`);
      assert.match(await waiting.text(), /request is with the owner/);
    }
    assert.equal((await tryAs({ email: 'asha@gmail.test', email_verified: false })).status, 403);
    assert.equal((await tryAs({ email: 'asha@gmail.test' }, { state: 'wrong' })).status, 403);
    assert.equal((await call('?code=c&state=s')).status, 403, 'not started in this browser');
    console.error = () => {};
    for (const wrong of [{ aud: 'other-app' }, { nonce: 'old' }, { exp: 1 }, { iss: 'https://evil.test' }]) assert.equal((await tryAs({ email: 'asha@gmail.test', ...wrong })).status, 502);
    process.env.ADMIN_EMAILS = '@ikf.test';
    assert.equal(await signedIn(cookie), false, 'taken off the list, signed out');
    for (const key of ['GOOGLE_CLIENT_ID', 'ADMIN_EMAILS']) {
      Object.assign(process.env, before);
      delete process.env[key];
      assert.equal((await open(cookie)).status, 503, `closed without ${key}`);
      assert.equal((await call('')).status, 503);
    }
  } finally {
    console.error = realError;
    Object.assign(process.env, before);
  }
});

test('dates are Indian time, across midnight too', () => {
  assert.equal(istStamp('2026-12-14T20:00:00.000Z'), '2026-12-15 01:30');
  assert.match(istText('2026-12-14T20:00:00.000Z'), /^Tue, 15 Dec(?: 2026)?, 1:30/);
  assert.match(istText('2025-12-14T20:00:00.000Z'), /^Mon, 15 Dec,? 2025, 1:30/, 'another year is named');
  assert.equal(istText(''), '');
});

const page = (url, extra = {}) => ({ url, text: 'Welcome', title: 'Shop', links: [], forms: [], frames: [], headers: {}, languages: [], ...extra });
const result = evaluate({
  requestedUrl: 'shop.test', pages: {},
  home: page('https://shop.test/', { forms: [{ personalFields: 2, sensitive: [], checkboxes: 0, preChecked: 0, privacyMention: false }] }),
  requests: ['https://shop.test/app.js', 'https://www.google-analytics.com/g/collect?v=2', 'https://www.google-analytics.com/g/collect?v=3'],
  cookies: [{ name: '_ga', value: 'PRIVATE-VALUE', domain: '.shop.test', secure: false, httpOnly: false, sameSite: 'Lax', expires: -1 }],
});

test('every problem on the checker says what it means, without code names', async () => {
  const { meaningOf } = await import('../lib/plain.js');
  for (const f of result.findings.filter((x) => ['fail', 'review'].includes(x.status))) assert.ok(meaningOf(f), f.id);
  const { summary } = await import('../app/api/scan/summary.js');
  const { gaps } = await summary('x', result);
  const tracking = gaps.find((g) => g.title === 'Tracking starts before visitors agree');
  assert.match(tracking.meaning, /You have to ask first/);
  assert.ok(gaps.every((g) => g.meaning) && !/_ga|https?:/.test(JSON.stringify(gaps)));
  assert.ok(!('fix' in gaps[0]), 'the fixes stay with us');
});

test('evidence is kept without cookie values', () => {
  assert.deepEqual(result.evidence.hosts, [{ host: 'www.google-analytics.com', requests: 2, tracker: 'Google Analytics' }]);
  assert.equal(result.evidence.cookies[0].tracking, true);
  assert.ok(!JSON.stringify(result).includes('PRIVATE-VALUE'));
});

// Through the real routes, with a temporary database.
const db = await import('../lib/db.js');
const report = await import('../app/api/report/[token]/route.js');
const COOKIE = cookieOf(await login());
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

test('the first tab lists every website, the others one step each', async () => {
  const html = await see('/admin?show=calls');
  assert.match(html, /Call now <b>2<\/b>/);
  assert.ok(html.indexOf('shop.test') < html.indexOf('mail.test'));
  assert.match(html, /Low score and left a phone number/);
  assert.match(html, /href="tel:\+919000000000"/);
  assert.match(html, /site=shop\.test[\s\S]*How did the call with Asha go\?[\s\S]*site=mail\.test[\s\S]*Left an email address, no phone/);
  assert.doesNotMatch(html, /class="next|Asha first/, 'the list starts right under the title');
  assert.equal([...html.matchAll(/<form class="after"[^>]*>/g)].filter(([tag]) => !tag.endsWith(' hidden>')).length, 0, 'the result buttons wait for a call');
  const all = await see('/admin');
  assert.ok(['shop.test', 'mail.test', 'quiet.test'].every((host) => all.includes(`site=${host}`)));
  assert.match(all, /site=quiet\.test[\s\S]*Form not filled[\s\S]*Add a contact for quiet\.test/);
  assert.match(all, /site=ikf\.co\.in[\s\S]*?Our own website/);
  assert.ok(!html.includes('Left out'));
  const sizes = [...html.replace(/<span class="wide">([^<]*)<\/span>/g, '$1').matchAll(/<a href="[^"]*"(?: aria-current="true")?>(All websites|Call now|Call later|No contact yet|Finished) <b>(\d+)<\/b><\/a>/g)].map((m) => Number(m[2]));
  assert.equal(sizes[0], sizes.slice(1).reduce((a, b) => a + b, 0), 'every website is in one step, so the numbers add up');
  const calls = await see('/admin?show=calls');
  assert.ok(calls.includes('site=mail.test') && !calls.includes('site=quiet.test'));
  assert.ok(!html.includes('site=ikf.co.in'));
});

test('every checked website is listed once, with search and filters', async () => {
  const all = await see('/admin?sort=recent');
  assert.equal(all.split('class="name"').length - 1, 4);
  assert.match(await see('/admin?site=shop.test'), /Website checked: 48, up 8/);
  const found = await see('/admin?view=websites&q=ASHA');
  assert.ok(found.includes('site=shop.test') && !found.includes('site=quiet.test'));
  assert.match(await see('/admin?view=websites&q=%3Cscript%3E'), /Nothing matches “&lt;script&gt;”/);
  assert.equal((await admin.GET(request('/admin?view=websites&show=constructor&n=abc'))).status, 200);
});

test('one list shows who filled in the form and who only checked', async () => {
  const row = (html, host) => html.split('<li class="row site').find((r) => r.includes(`site=${host}"`)) || '';
  const all = await see('/admin?sort=recent');
  assert.match(row(all, 'shop.test'), /Asha[\s\S]*\+91 90000 00000/);
  assert.match(row(all, 'quiet.test'), /Form not filled/);
  const filled = await see('/admin?view=websites&show=filled');
  assert.ok(row(filled, 'shop.test') && !row(filled, 'quiet.test'));
  const unfilled = await see('/admin?view=websites&show=unfilled');
  assert.ok(row(unfilled, 'quiet.test') && !row(unfilled, 'shop.test'));
  assert.ok(!all.includes('view=enquiries'));
  assert.equal((await admin.GET(request('/admin?view=enquiries'))).headers.get('location'), '/admin?who=filled');
  assert.match(await see('/admin?format=csv'), /"quiet\.test"[^\n]*"Not filled"/);
});

test('a website page shows its emails safely', async () => {
  await db.logMail({ id: 'm1', leadId: ashaId, to: '', subject: 'Hot lead: shop.test', html: '<script>alert(1)</script><p>"Call" now</p>', sendAt: null });
  await db.mailSent('m1');
  const html = await see('/admin?site=shop.test&edit=people');
  assert.match(html, /Hot lead: shop\.test/);
  assert.match(html, /To the sales team · Sent \w{3}, \d/);
  assert.match(html, /<iframe sandbox /);
  assert.ok(!html.includes('<script>'), 'email content stays inside its frame');
  assert.doesNotMatch(html, / on[a-z]+="/, 'no scripts inside the page');
  assert.equal((await admin.GET(request('/admin?site=nothere.test'))).status, 404);
  for (const path of ['/admin', '/admin?site=shop.test', '/admin?view=websites', '/admin?view=enquiries', '/admin?view=requests', '/admin?format=csv']) {
    const text = await (await admin.GET(request(path, { auth: false }))).text();
    assert.ok(text.includes('Sign in with Google') && !/Asha|shop\.test<|Signed in as/.test(text), path);
  }
});

const today = istStamp(new Date().toISOString()).slice(0, 10);

test('one tap after a call sets the status, the next call and the history', async () => {
  const tap = (outcome, extra) => post({ kind: 'call', host: 'shop.test', outcome, ...extra });
  const saved = async () => db.followupOf('shop.test');
  assert.equal((await tap('noanswer', { back: 'calls' })).headers.get('location'), '/admin?show=calls&ok=call&done=shop.test');
  assert.match(await see('/admin?show=calls&ok=call&done=shop.test'), /<b>Saved\.<\/b> Asha: Called\. Call again tomorrow\.[\s\S]*Call Ravi|<b>Saved\.<\/b> Asha: Called\. Call again tomorrow\.[\s\S]*Email Ravi/, 'what was saved, and who is next');
  assert.match(await see('/admin?site=shop.test&ok=call'), /Saved\.[\s\S]*Next: Ravi/);
  assert.equal((await saved()).status, 'called');
  assert.ok((await saved()).next_call > today);
  assert.equal((await saved()).owner, 'Priya', 'the caller looks after it from now on');
  assert.match(await see('/admin?show=planned'), /Call later <b>1<\/b>[\s\S]*site=shop\.test/);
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
  assert.match(await see('/admin'), /Call was due Wed, 1 Jan/);
  const plan = (extra) => post({ kind: 'followup', host: 'shop.test', status: 'called', next_call: '2020-01-01', owner: 'Ravi', ...extra });
  assert.equal((await plan()).status, 303, 'an old date may stay while something else changes');
  assert.match(await see('/admin?site=shop.test'), /Looked after by Ravi\./);
  await plan({ status: 'won', next_call: '' });
  assert.match(await see('/admin?show=calls'), /Call now <b>1<\/b>/);
  await new Promise((resolve) => setTimeout(resolve, 5));
  const { id } = await leadOf('shop.test', 'Second');
  assert.match(await see('/admin'), /Filled in the form again after you marked them “Became a client”/);
  await db.deleteLead(id);
});

test('contacts and websites can be added, changed and deleted', async () => {
  const add = (extra) => post({ kind: 'contact-add', host: 'https://www.Found.test/about', form: 'contact-new', name: 'Meera', phone: '98765 43210', email: '', ...extra });
  assert.equal((await add()).headers.get('location'), '/admin?site=found.test&ok=contact');
  let html = await see('/admin?site=found.test');
  const people = () => see('/admin?site=found.test&edit=people');
  assert.match(html, /wa\.me\/919876543210/);
  assert.match(await see('/admin'), /Contact added, not called yet/);
  for (const bad of [{ host: 'nonsense' }, { name: '' }, { email: 'x' }, { phone: 'abc' }, { phone: '', email: '' }]) assert.equal((await add(bad)).status, 422, JSON.stringify(bad));
  const id = (await people()).match(/id="contact-(\d+)"/)[1];
  assert.equal((await post({ kind: 'contact-edit', host: 'shop.test', id, name: 'Wrong', phone: '9999999999' })).status, 303);
  assert.ok(!(await people()).includes('Wrong'), 'only through its own website');
  await post({ kind: 'contact-edit', host: 'found.test', id, name: 'Meera Iyer', role: 'Owner', phone: '', email: 'm@found.test' });
  html = await see('/admin?site=found.test&ok=contact');
  assert.match(html, /Contact saved\./);
  assert.match(html, /Meera Iyer[\s\S]*Owner/);
  const refused = await post({ kind: 'contact-edit', host: 'found.test', id, name: 'Keep me', phone: 'abc' });
  assert.match(await refused.text(), /People and their details[\s\S]*role="alert"[\s\S]*value="Keep me"/, 'a refused form is shown on its own page');
  const ask = await post({ kind: 'contact-delete', host: 'found.test', id });
  assert.match(await ask.text(), /name="sure" value="1"/, 'asks first when JavaScript is off');
  assert.equal((await post({ kind: 'contact-delete', host: 'found.test', id, sure: '1' })).headers.get('location'), '/admin?ok=deleted-contact');
  await post({ kind: 'site-delete', host: 'quiet.test', sure: '1' });
  await post({ kind: 'archive-delete', host: 'quiet.test', sure: '1' });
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
  assert.match(await see('/admin?format=csv'), /"shop\.test"[^\n]*"Filled"[^\n]*"Asha K"/);
  await post({ kind: 'site-delete', host: 'formula.test', sure: '1' });
  await post({ kind: 'archive-delete', host: 'formula.test', sure: '1' });
});

test('the report PDFs open for an enquiry and for a check on its own', async () => {
  const { closeBrowser } = await import('../lib/browser.js');
  const get = (key, query, auth) => report.GET(request(`/api/report/${key}${query}`, { auth }), { params: Promise.resolve({ token: key }) });
  try {
    // Links saved from the time of the three reports open the detailed one.
    for (const [key, query, name] of [[token, '', 'dpdp-report-shop.test.pdf'], [scanId, '', 'dpdp-report-www.shop.test.pdf'], [scanId, '?type=sales', 'dpdp-report-www.shop.test.pdf'], [scanId, '?type=summary', 'dpdp-summary-www.shop.test.pdf']]) {
      const response = await get(key, query);
      assert.equal(response.status, 200);
      assert.ok(response.headers.get('content-disposition').includes(name));
      assert.match(response.headers.get('content-disposition'), /^inline/, 'opens in the browser');
      assert.equal(Buffer.from(await response.arrayBuffer()).subarray(0, 4).toString(), '%PDF');
    }
    assert.equal((await get('missing', '')).status, 404);
    const html = await see('/admin?site=shop.test');
    assert.match(html, /\?type=summary">Summary PDF/);
    assert.match(html, /">Detailed PDF/);
    assert.doesNotMatch(html, /Sales PDF|Technical PDF|Client PDF/);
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

test('the names used on Vercel, Client_ID and Client_secret, work too', async () => {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = process.env;
  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_SECRET;
  Object.assign(process.env, { Client_ID: 'client-1', Client_secret: 'secret-1' });
  try {
    assert.equal(await signedIn(cookieOf(await login())), true);
  } finally {
    delete process.env.Client_ID;
    delete process.env.Client_secret;
    Object.assign(process.env, { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET });
  }
});

test('new people wait until an owner approves them', async () => {
  const neha = { email: 'neha@gmail.test', name: 'Neha <b>' };
  assert.match(await (await tryAs(neha)).text(), /request is with the owner/);
  const team = await see('/admin?view=team');
  assert.ok(team.includes('neha@gmail.test') && team.includes('Neha &lt;b&gt;'));
  assert.match(await see('/admin'), /asking to use this admin/);

  assert.equal((await post({ kind: 'team-approve', email: neha.email })).status, 303);
  const cookie = cookieOf(await tryAs(neha));
  assert.equal(await signedIn(cookie), true);
  // She is in the team, but not an owner.
  const asNeha = (body) => form(body, { cookie });
  assert.ok(!(await (await open(cookie)).text()).includes('view=team'));
  assert.equal((await open(cookie, '/admin?view=team')).status, 403);
  await tryAs({ email: 'friend@gmail.test' });
  assert.equal((await asNeha({ kind: 'team-approve', email: 'friend@gmail.test' })).status, 403);
  assert.equal(await db.accessOf('friend@gmail.test'), 'waiting');
  // Only owners can delete: nobody else sees the button, and the server refuses.
  await db.addContact({ host: 'keep.test', name: 'Kiran', role: '', email: 'k@keep.test', phone: '', author: 'Neha' });
  await db.addNote('keep.test', 'Called once.', { author: 'Neha' });
  await db.saveRequest({ email: 'k@keep.test', type: 'access', message: '' });
  const kept = (await db.listContacts()).find((c) => c.host === 'keep.test').id;
  for (const path of ['/admin?site=keep.test', '/admin?view=requests']) {
    assert.ok((await see(path)).includes('-delete"'), `owner: ${path}`);
    const hers = await (await open(cookie, path)).text();
    assert.ok(hers.includes('keep.test') && !hers.includes('-delete"'), `team: ${path}`);
  }
  for (const kind of ['site-delete', 'archive-delete', 'contact-delete', 'note-delete', 'lead-delete', 'request-delete']) {
    assert.equal((await asNeha({ kind, host: 'keep.test', id: String(kept), sure: '1' })).status, 403, kind);
  }
  assert.ok((await db.listContacts()).some((c) => c.id === kept));
  assert.equal((await post({ kind: 'archive-delete', host: 'keep.test', sure: '1' })).status, 404, 'for good only from the Archive');
  await post({ kind: 'site-delete', host: 'keep.test', sure: '1' });
  assert.ok((await db.listContacts()).some((c) => c.id === kept), 'the Archive keeps everything');
  await post({ kind: 'archive-delete', host: 'keep.test', sure: '1' });
  assert.ok(!(await db.listContacts()).some((c) => c.id === kept), 'an owner can');

  await post({ kind: 'team-remove', email: neha.email });
  assert.equal(await signedIn(cookie), false, 'removed, signed out straight away');
  const pdf = new Request(`http://x.test/api/report/${token}`, { headers: { host: 'x.test', cookie } });
  assert.equal((await report.GET(pdf, { params: Promise.resolve({ token }) })).status, 303, 'no PDF either');
  const again = await tryAs(neha);
  assert.equal(again.status, 403);
  assert.equal(await db.accessOf(neha.email), 'refused', 'asking again does not undo it');
  assert.equal((await post({ kind: 'team-approve', email: 'nobody@gmail.test' })).status, 404);
});

test('someone new who asks for access waits on the Team page, without an email', async () => {
  Object.assign(process.env, { MAIL_WEBHOOK_URL: 'https://mail.test/', MAIL_SECRET: 's' });
  try {
    const { flush } = await import('../lib/send.js');
    const zoya = { email: 'zoya@gmail.test', name: 'Zoya <i>' };
    const headers = { 'x-forwarded-for': '7.7.7.7' }; // earlier tests used up the limit for one address
    await tryAs(zoya, { headers });
    await new Promise((done) => setTimeout(done, 100));
    await flush();
    assert.equal(sentMail.filter((m) => m.html.includes('zoya@gmail.test')).length, 0);
    assert.equal(await db.accessOf(zoya.email), 'waiting');
  } finally {
    delete process.env.MAIL_WEBHOOK_URL;
    delete process.env.MAIL_SECRET;
  }
});

test('the WhatsApp and email links carry the text and nothing more', async () => {
  const { gmailLink, whatsappLink } = await import('../lib/messages.js');
  assert.match(whatsappLink('98765 43210', 'Hi & bye'), /^https:\/\/wa\.me\/919876543210\?text=Hi%20%26%20bye$/);
  assert.equal(whatsappLink('12345', 'x'), '');
  assert.match(whatsappLink('+65 8123 4567', 'x'), /me\/6581234567\?/, 'a number from another country keeps its own code');
  const gmail = new URL(gmailLink('a@b.test&bcc=x@y.test', { subject: 'A & B', text: 'one\ntwo' }, 'me@ikf.test'));
  assert.deepEqual([...gmail.searchParams], [['authuser', 'me@ikf.test'], ['view', 'cm'], ['fs', '1'], ['to', 'a@b.test&bcc=x@y.test'], ['su', 'A & B'], ['body', 'one\r\ntwo']]);
});

test('the results of the websites count each month', async () => {
  const { monthlyResults } = await import('../lib/pipeline.js');
  const before = (await monthlyResults())[0];
  await db.saveScan(scanOf('results.test', 50));
  await db.saveScan(scanOf('www.ikf.co.in', 50));
  await leadOf('results.test', 'Tara', { phone: '+91 90000 00009' });
  await post({ kind: 'call', host: 'results.test', outcome: 'noanswer' });
  await post({ kind: 'call', host: 'results.test', outcome: 'won' });
  const months = await monthlyResults();
  const added = (m) => Object.fromEntries(['checks', 'enquiries', 'calls', 'won'].map((k) => [k, m[k] - before[k]]));
  assert.equal(months.length, 12);
  assert.deepEqual(added(months[0]), { checks: 1, enquiries: 1, calls: 2, won: 1 });
  // Marked Won by mistake and put right: no longer a client.
  await post({ kind: 'followup', host: 'results.test', status: 'interested' });
  assert.equal(added((await monthlyResults())[0]).won, 0);
  const january = (await monthlyResults(Date.parse('2027-01-31T20:00:00Z'))).map((m) => m.month);
  assert.deepEqual([january[0], january.at(-1)], ['2027-02', '2026-03'], 'months follow Indian time and cross the new year');
  assert.match(await see('/admin?view=outcomes'), /Became a client<[\s\S]*All 12 months/);
  assert.ok(!(await see('/admin')).includes('All 12 months'), 'the list is only for work');
  assert.equal((await admin.GET(request('/admin?view=results'))).headers.get('location'), '/admin?view=outcomes');
  // Lines saved before the new name still count.
  await db.saveScan(scanOf('oldline.test', 50));
  const won = (await monthlyResults())[0].won;
  await db.saveFollowup({ host: 'oldline.test', status: 'won', nextCall: '', owner: '' });
  await db.addNote('oldline.test', 'Status: Called to Won.', { author: 'Priya', kind: 'log' });
  assert.equal((await monthlyResults())[0].won, won + 1);
});

test('the menu has a section for the DPDP tool, one for cold email enquiries and one for cold emails, and keeps Team for owners', async () => {
  const { page } = await import('../lib/admin-view.js');
  const nav = (owner) => page('x', 'websites', { owner, user: 'A', counts: { websites: 2, cold: 10 } }, '').match(/<nav[\s\S]*<\/header>/)[0];
  const [first, rest] = nav(true).split('Instantly Cold Emails</p>');
  const [dpdp, plans] = first.split('Cold Email Enquiries</p>');
  assert.match(plans, /view=plans"[\s\S]*Enquiries/);
  const [cold, other] = rest.split('<div class="end">');
  assert.match(dpdp, /DPDP Tool Enquiries<[\s\S]*Websites[\s\S]*>2<span class="unit"> to call<[\s\S]*"[^"]*view=outcomes"[\s\S]*Results[\s\S]*Data requests/);
  assert.match(cold, /Email replies[\s\S]*>10<span class="unit"> waiting<[\s\S]*of=emails"[\s\S]*Results/);
  assert.doesNotMatch(dpdp, /Email replies/);
  assert.match(other, /Team[\s\S]*Open the checker[\s\S]*Sign out/);
  assert.doesNotMatch(nav(false), /Team/);
  // On phones and tablets: the daily work in a bar, and the rest behind Menu with its own number.
  const html = page('x', 'team', { owner: true, user: 'A', counts: { websites: 2, cold: 10, requests: 1, team: 2 } }, '');
  const bar = html.match(/<div class="bar"[\s\S]*?<\/div>/)[0];
  assert.match(bar, /DPDP Enquiries[\s\S]*Email Enquiries[\s\S]*Cold Emails/);
  assert.match(html, /class="open here" popovertarget="menu"[\s\S]*?Menu[\s\S]*?>3<span/);
  assert.doesNotMatch(bar, /Data requests|Team/);
});

test('a result button says what will happen before it saves', async () => {
  const { askButton } = await import('../lib/admin-view.js');
  const button = askButton('noanswer', 'No answer', { title: 'Save “No answer”?', day: '2027-01-20', will: ['shop.test is marked as Called.', 'It comes back on {day}.', false] });
  assert.match(button, /data-ask="shop\.test is marked as Called\.\nIt comes back on \{day\}\."/);
  assert.match(button, /data-ask-day="2027-01-20"/);
  assert.doesNotMatch(button, /data-ask-date/);
  assert.match(askButton('meeting', 'Meeting', { title: 'x', will: ['<b>'], needsDate: true }), /&lt;b&gt;[\s\S]*data-ask-date/);
});

test('a person\'s page opens on Summary, and Detailed holds the report, the scores and the history', async () => {
  await db.saveScan(scanOf('views.test', 40));
  const cards = (page) => [...page.matchAll(/<(?:section|nav) class="(?:panel|switch)[^>]*?(?:id="(\w+)"|aria-label="(\w+)")/g)].map(([, id, label]) => id || label);
  const nobody = await see('/admin?site=views.test');
  assert.match(nobody, /<div class="todo">[\s\S]*id="people"[\s\S]*Search on Google[\s\S]*>Save contact<[\s\S]*class="switch-view"/, 'the form for a contact stands on the right');
  assert.match(nobody, /name="to" type="email" value="" [^>]*placeholder="No email address yet"/);
  assert.match(nobody, /Dear Sir or Madam,[\s\S]*views\.test/);
  assert.match(nobody, /id="wa-to" name="to" type="tel" value="" [^>]*placeholder="No phone number yet"[\s\S]*href="#wa-to">[\s\S]*?Send WhatsApp/);
  assert.doesNotMatch(nobody, /Find phone and email|Find someone to call|start calling/);
  await post({ kind: 'contact-add', host: 'views.test', form: 'contact-new', name: 'Uma <b>', phone: '98765 43210', email: 'uma@views.test' });
  const shown = (page) => [...page.matchAll(/data-view="(\w+)"( hidden)?/g)].map(([, id, hidden]) => `${id}${hidden ? ' off' : ''}`).join();
  const first = await see('/admin?site=views.test');
  const same = (list) => list.filter((id) => !['people', 'call'].includes(id));
  assert.deepEqual(same(cards(nobody)), same(cards(first)), 'the same cards in the same order, with and without a contact');
  assert.equal(shown(first), 'summary,summary,summary,details off,details off');
  assert.match(first, /id="detailed"[\s\S]*">Detailed PDF[\s\S]*<dt>DPDP score<\/dt><dd><b>40<\/b>[\s\S]*<dt>Speed[\s\S]*<dt>Built with[\s\S]*id="say"[\s\S]*id="history"/);
  assert.ok(!first.includes('Uma <b>'));
  assert.equal(shown(await see('/admin?site=views.test&tab=details')), 'summary off,summary off,summary off,details,details');
  assert.match(first, /class="switch-view"[\s\S]*>Detailed<\/a><\/nav>[\s\S]*id="summary"[\s\S]*id="whatsapp"[\s\S]*id="detailed"/);
  await post({ kind: 'call', host: 'views.test', outcome: 'won' });
  const closed = await see('/admin?site=views.test');
  assert.doesNotMatch(closed, /class="switch-view"/);
  assert.equal(shown(closed), 'details,details', 'a finished website shows its details');
});

test('a website page names the next step, and what follows', async () => {
  await db.saveScan(scanOf('steps.test', 40));
  const next = async () => (await see('/admin?site=steps.test')).match(/<div class="next[^"]*"><div>([\s\S]*?)<\/div>/)[1];
  const before = await see('/admin?site=steps.test');
  assert.match(before, /Form not filled[\s\S]*Save contact/);
  assert.match(before, /Ignore this website[\s\S]*Write a note for the team/);
  assert.ok(!before.includes('How did it go?'), 'nothing to save before there is someone to call');
  await post({ kind: 'contact-add', host: 'steps.test', form: 'contact-new', name: 'Uma', phone: '98765 43210', email: '' });
  assert.match(await next(), /1\. Call Uma[\s\S]*98765 43210/);
  assert.match(await see('/admin?site=steps.test'), /How did it go\?[\s\S]*Call again tomorrow[\s\S]*Hello Uma, this is Priya from IKF[\s\S]*scored 40 out of 100/);
  await post({ kind: 'call', host: 'steps.test', outcome: 'callback' });
  assert.match(await next(), /Call Uma again [\s\S]*Nothing to do until then/);
  await post({ kind: 'call', host: 'steps.test', outcome: 'won' });
  assert.match(await next(), /They became a client[\s\S]*Nothing more to do/);
});

test('only the button in the menu folds the menu', async () => {
  await db.saveScan(scanOf('menu.test', 40));
  const html = await see('/admin?site=menu.test');
  assert.equal([...html.matchAll(/class="(?:[^"]* )?fold(?: [^"]*)?"/g)].length, 1);
});

test('an ignored website can be brought back with one tap, our own cannot', async () => {
  await db.saveScan(scanOf('back.test', 40));
  await post({ kind: 'followup', host: 'back.test', status: 'ignore', next_call: '', owner: 'Ravi' });
  const list = await see('/admin?show=hidden');
  assert.equal(list.split('>Bring back<').length - 1, 1, 'not for our own website');
  assert.match(list, /Bring back back\.test\?/);
  await post({ kind: 'followup', host: 'back.test', status: 'new', owner: 'Ravi', outcome: 'back' });
  assert.equal((await db.followupOf('back.test')).owner, 'Ravi');
  assert.match(await see('/admin?show=find'), /site=back\.test/);
});

test('a deleted website waits in the Archive with its history, and comes back by itself', async () => {
  const { monthlyResults } = await import('../lib/pipeline.js');
  const month = async () => (await monthlyResults())[0];
  const before = await month();
  await db.saveScan(scanOf('arch.test', 40));
  const { id } = await leadOf('arch.test', 'Veda', { phone: '+91 90000 00088' });
  await post({ kind: 'call', host: 'arch.test', outcome: 'interested', note: 'Likes the plan' });
  for (const [mailId, to] of [['to-visitor', 'v@arch.test'], ['to-sales', '']]) {
    await db.logMail({ id: mailId, leadId: id, to, subject: 'x', html: 'x', sendAt: null });
    await db.enqueue({ mailId, to }, id, { sendAt: '2999-01-01' });
  }
  const { next_call: day } = await db.followupOf('arch.test');
  const remove = () => post({ kind: 'site-delete', host: 'arch.test', back: 'planned', sure: '1' });
  assert.match(await see('/admin'), /data-title="Delete arch\.test\?" data-confirm="It moves to the Archive with its full history/, 'says what happens first');
  assert.match(await (await post({ kind: 'site-delete', host: 'arch.test' })).text(), /name="sure" value="1"/, 'asks first when JavaScript is off');
  const where = (await remove()).headers.get('location');
  assert.equal(where, '/admin?show=planned&ok=archived&done=arch.test');
  assert.match(await see(where), /<b>Deleted\.<\/b> arch\.test[\s\S]*site-restore[\s\S]*>Undo</);
  for (const path of ['/admin', '/admin?show=planned', '/admin?show=calls']) assert.ok(!(await see(path)).includes('site=arch.test"'), path);
  assert.match(await see('/admin?show=hidden'), /site=arch\.test[\s\S]*Deleted [\s\S]*Bring back/);
  assert.match(await see('/admin?site=arch.test'), /in the Archive[\s\S]*Likes the plan[\s\S]*Veda filled in the form/);
  assert.deepEqual(await month(), before, 'not counted while it is there');
  const sent = Object.fromEntries((await db.mailsForLead(id)).map((m) => [m.id, m.status]));
  assert.deepEqual(sent, { 'to-visitor': 'dropped', 'to-sales': 'waiting' });

  // By hand: as it was.
  await post({ kind: 'site-restore', host: 'arch.test' });
  const back = await db.followupOf('arch.test');
  assert.deepEqual([back.status, back.next_call], ['interested', day]);
  assert.equal((await month()).calls, before.calls + 1);

  // By itself: a new check, a new form, or asking for the complete report.
  const inList = async () => (await see('/admin')).includes('site=arch.test"');
  for (const [why, visit] of [
    ['checked again', () => db.saveScan(scanOf('www.arch.test', 55))], ['filled in the form', () => leadOf('arch.test', 'Veda')], ['complete report', () => db.markWantsFull(id)],
  ]) {
    await remove();
    assert.equal(await inList(), false);
    await visit();
    assert.equal(await inList(), true, why);
    assert.match((await db.notesFor('arch.test'))[0].body, new RegExp(`Back from the Archive: .*${why}`));
  }
  assert.ok((await db.notesFor('arch.test')).some((n) => n.body === 'Likes the plan'));

  // Ignored is different: it stays there.
  await post({ kind: 'followup', host: 'arch.test', status: 'ignore', next_call: '' });
  await db.saveScan(scanOf('arch.test', 60));
  assert.equal(await inList(), false);
});

test('someone who fills in the form for our own website is shown like everyone else', async () => {
  assert.ok(!(await see('/admin?show=calls')).includes('site=ikf.co.in'), 'only checked: nobody to call');
  await leadOf('www.ikf.co.in', 'Omkar', { phone: '+91 90000 00077' });
  for (const path of ['/admin', '/admin?show=calls', '/admin?who=filled']) assert.match(await see(path), /site=ikf\.co\.in[\s\S]*Omkar/, path);
  assert.match(await see('/admin?site=ikf.co.in'), /Omkar/);
});
