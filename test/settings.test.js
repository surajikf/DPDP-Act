import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { startMailbox } from './mailbox.js';

registerHooks({ resolve: (name, context, next) => next(name === 'next/server' ? 'next/server.js' : name, context) });
for (const key of ['SUPABASE_DB_URL', 'POSTGRES_URL', 'DATABASE_URL', 'TURSO_DATABASE_URL', 'SHEET_WEBHOOK_URL', 'MAIL_WEBHOOK_URL', 'INSTANTLY_API_KEY', 'VERIFY_EMAIL']) delete process.env[key];
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dpdp-settings-'));
Object.assign(process.env, { GOOGLE_CLIENT_ID: 'client-1', GOOGLE_CLIENT_SECRET: 'secret-1', ADMIN_EMAILS: 'owner@ikf.test, @team.test', ALLOW_PRIVATE_HOSTS: '127.0.0.1:4031,127.0.0.1:4032' });

const admin = await import('../app/admin/route.js');
const google = await import('../app/api/auth/google/route.js');
const db = await import('../lib/db.js');
const { lock, settings, unlock } = await import('../lib/settings.js');
const { flush, mailOn, queueEmail } = await import('../lib/send.js');
const { afterReview } = await import('../lib/followup.js');
const box = await startMailbox(4031, { user: 'sales@ikf.test', password: 'right pass' });
after(() => box.close());

const realFetch = globalThis.fetch;
const byScript = [];
let identity;
globalThis.fetch = async (url, options) => {
  if (String(url) === 'https://mail.test/') { byScript.push(JSON.parse(options.body)); return Response.json({ ok: true }); }
  if (String(url).startsWith('https://oauth2.googleapis.com/')) return Response.json({ id_token: `x.${Buffer.from(JSON.stringify(identity)).toString('base64url')}.x` });
  return realFetch(url, options);
};
async function signIn(email, hd) {
  const ask = (query, cookie) => google.GET(new Request(`http://x.test/api/auth/google${query}`, { headers: { host: 'x.test', ...(cookie && { cookie }) } }));
  const start = await ask('?next=/admin');
  const to = new URL(start.headers.get('location'));
  identity = { iss: 'https://accounts.google.com', aud: 'client-1', exp: Date.now() / 1000 + 60, nonce: to.searchParams.get('nonce'), email_verified: true, name: 'Asha', email, hd };
  return (await ask(`?code=1&state=${to.searchParams.get('state')}`, start.headers.get('set-cookie').split(';')[0])).headers.getSetCookie()[0]?.split(';')[0];
}
const owner = await signIn('owner@ikf.test');
const member = await signIn('kiran@team.test', 'team.test');
const see = (path, cookie = owner) => admin.GET(new Request(`http://x.test/admin${path}`, { headers: { host: 'x.test', cookie } }));
const send = (body, cookie = owner) => admin.POST(new Request('http://x.test/admin', { method: 'POST', body: new URLSearchParams(body), headers: { host: 'x.test', origin: 'http://x.test', cookie } }));
const mailbox = { kind: 'settings-sender', of: 'dpdp', method: 'smtp', address: 'sales@ikf.test', name: 'IKF Sales', server: '127.0.0.1', port: '4031', user: '', password: 'right pass' };

test('only owners see and change the settings', async () => {
  assert.equal((await see('?view=settings', member)).status, 403);
  assert.doesNotMatch(await (await see('', member)).text(), /view=settings/);
  for (const kind of ['settings-mail', 'settings-sender', 'settings-people', 'settings-test', 'settings-preview', 'settings-original', 'settings-switch']) assert.equal((await send({ ...mailbox, kind, id: 'review' }, member)).status, 403, kind);
  assert.deepEqual(await settings({ fresh: true }), {});
});

test('each part of the app has its own page with its own emails', async () => {
  const dpdp = await (await see('?view=settings')).text();
  assert.match(dpdp, /Emails are off[\s\S]*New enquiry[\s\S]*We will review your website[\s\S]*Check your website again[\s\S]*New data request/);
  assert.doesNotMatch(dpdp, /New reply|Report code/, 'no cold emails, and no code while codes are off');
  const cold = await (await see('?view=settings&of=emails')).text();
  assert.match(cold, /Not connected[\s\S]*New reply/);
  assert.doesNotMatch(cold, /We will review your website/);
});

test('a mailbox is saved only when signing in to it works, and its password stays locked', async () => {
  const wrong = await send({ ...mailbox, password: 'not-the-password' });
  assert.equal(wrong.status, 422);
  const page = await wrong.text();
  assert.match(page, /did not accept the email address or the password/);
  assert.ok(!page.includes('not-the-password'), 'the password never comes back to the page');
  const server = async (host, port) => (await (await send({ ...mailbox, server: host, port })).text()).match(/role="alert">([^<]+)/)?.[1];
  assert.match(await server('127.0.0.1', '4032'), /could not connect/);
  for (const host of ['127.0.0.1', 'localhost', '10.0.0.5', 'mail.internal']) assert.match(await server(host, '587'), /Enter the server name/, host);
  assert.match(await server('smtp.example.com', '25'), /port 465 or 587/);
  assert.equal(await mailOn(), false);

  assert.equal((await send(mailbox)).headers.get('location'), '/admin?view=settings&ok=settings');
  const [row] = await db.listSettings();
  assert.ok(!row.value.includes('right pass'));
  assert.equal(await mailOn(), true);
  const form = await (await see('?view=settings&edit=sender')).text();
  assert.ok(form.includes('Saved. Leave empty to keep it') && !form.includes('right pass') && !form.includes(JSON.parse(row.value).secret));

  // The saved password goes only to the account it was saved for.
  assert.equal((await send({ ...mailbox, password: '', name: 'IKF' })).status, 303);
  assert.match(await (await send({ ...mailbox, password: '', server: 'smtp.example.com', port: '587' })).text(), /Enter the password/);
  assert.match(await (await send({ ...mailbox, password: '', user: 'other' })).text(), /Enter the password/);
});

test('a locked password cannot be opened with another secret or when it was changed', () => {
  const locked = lock('abc');
  assert.equal(unlock(locked), 'abc');
  assert.notEqual(lock('abc'), locked);
  const bent = Buffer.from(locked, 'base64'); bent[bent.length - 1] ^= 1;
  assert.equal(unlock(bent.toString('base64')), '');
  process.env.GOOGLE_CLIENT_SECRET = 'other';
  assert.equal(unlock(locked), '');
  process.env.GOOGLE_CLIENT_SECRET = 'secret-1';
});

test('emails go out from the mailbox, with the words and to the people that were saved', async () => {
  await send({ kind: 'settings-people', of: 'dpdp', alertTo: 'a@ikf.test, b@ikf.test', replyTo: 'answers@ikf.test' });
  assert.match(await (await send({ kind: 'settings-people', of: 'dpdp', alertTo: 'a@ikf.test, nonsense' })).text(), /nonsense is not a valid email address/);
  // One box for each person, as the page sends them. A wrong one keeps all the others on the page.
  const boxes = (...to) => { const f = new URLSearchParams({ kind: 'settings-people', of: 'dpdp', replyTo: 'answers@ikf.test' }); to.forEach((a) => f.append('alertTo', a)); return send(f); };
  const wrong = await (await boxes('a@ikf.test', 'nonsense', 'b@ikf.test')).text();
  for (const a of ['a@ikf.test', 'nonsense', 'b@ikf.test']) assert.ok(wrong.includes(`value="${a}"`), a);
  assert.match(await (await boxes(...Array.from({ length: 21 }, (_, i) => `p${i}@ikf.test`))).text(), /up to 20 addresses/);
  await boxes('a@ikf.test', '', 'B@ikf.test', 'a@ikf.test');
  assert.equal((await settings({ fresh: true }))['people:dpdp'].alertTo, 'a@ikf.test, b@ikf.test');
  // Replies can go to several inboxes too. A wrong one is named.
  const two = new URLSearchParams({ kind: 'settings-people', of: 'dpdp', alertTo: 'a@ikf.test' }); ['one@ikf.test', 'two@ikf.test'].forEach((a) => two.append('replyTo', a));
  await send(two);
  assert.equal((await settings({ fresh: true }))['people:dpdp'].replyTo, 'one@ikf.test, two@ikf.test');
  assert.match(await (await send({ kind: 'settings-people', of: 'dpdp', replyTo: 'one@ikf.test, oops' })).text(), /oops is not a valid email address/);
  await send({ kind: 'settings-people', of: 'dpdp', alertTo: 'a@ikf.test, b@ikf.test', replyTo: 'answers@ikf.test' });
  const saved = await send({ kind: 'settings-mail', id: 'review', on: '1', subject: 'Hello {name}', title: 'About {website}', body: 'Dear {name},\r\n\r\nWe look at *{website}* today.' });
  assert.equal(saved.headers.get('location'), '/admin?view=settings&edit=review&ok=settings');
  box.received.length = 0;
  await afterReview({ id: 5, name: '<b>Ravi</b> {website}', email: 'ravi@shop.test', url: 'https://www.shop.test', reason: 'blocked', score: null, result: {}, created: new Date().toISOString() });
  await flush();
  const [visitor, sales] = [box.received.find((m) => m.to[0] === 'ravi@shop.test'), box.received.find((m) => m.to.length === 2)];
  assert.match(visitor.raw, /From: IKF <sales@ikf.test>/);
  assert.match(visitor.raw, /Reply-To: answers@ikf.test\r?\n/);
  assert.match(visitor.raw, /Reply-To: answers@ikf.test/);
  assert.match(visitor.raw, /We look at <b>shop.test<\/b> today/);
  assert.match(visitor.raw, /&lt;b&gt;Ravi/, 'what people type cannot become part of the design');
  assert.deepEqual(sales.to, ['a@ikf.test', 'b@ikf.test']);
});

test('a word the app does not know is refused, and what was typed stays', async () => {
  const response = await send({ kind: 'settings-mail', id: 'review', on: '1', subject: 'Hi {nmae}', title: 'x', body: 'My own words' });
  assert.equal(response.status, 422);
  assert.match(await response.text(), /We do not know \{nmae\} in this email\. You can use \{name\}, \{website\}\.[\s\S]*My own words/);
  assert.equal((await send({ kind: 'settings-mail', id: 'constructor', subject: 'x', title: 'x', body: 'x' })).status, 404);
});

test('an email that is switched off is not sent, also when it already waits', async () => {
  await queueEmail('recheck', { name: 'Ravi', url: 'https://shop.test', result: { score: 40, grade: 'D' } }, { to: 'ravi@shop.test', sendAt: new Date(Date.now() - 1000).toISOString() });
  await send({ kind: 'settings-mail', id: 'recheck', subject: 'x', title: 'x', body: 'x' });
  box.received.length = 0;
  await flush();
  await queueEmail('recheck', { name: 'Ravi', url: 'https://shop.test', result: {} }, { to: 'ravi@shop.test' });
  await flush();
  assert.equal(box.received.length, 0);
  await send({ kind: 'settings-original', id: 'recheck' });
  const all = await settings({ fresh: true });
  assert.deepEqual([all['mail:recheck'].on, all['mail:recheck'].subject], [false, undefined], 'the words go back, the switch stays');
  await send({ kind: 'settings-mail', id: 'request', subject: 'x', title: 'x', body: 'x' });
  assert.equal((await settings({ fresh: true }))['mail:request'].on, false, 'every email can be switched off');
});

test('the switch in the list keeps the words, and the list shows it for every email', async () => {
  await send({ kind: 'settings-mail', id: 'review', on: '1', subject: 'Hello {name}', title: 'Mine', body: 'Mine' });
  await send({ kind: 'settings-switch', id: 'review', on: '0' });
  let saved = (await settings({ fresh: true }))['mail:review'];
  assert.deepEqual([saved.on, saved.title], [false, 'Mine']);
  const page = await (await see('?view=settings')).text();
  assert.equal(page.split('role="switch"').length - 1, 6);
  assert.match(page, /aria-checked="false" aria-label="We will review your website"/);
  assert.match(page, /Nobody gets an email about new enquiries/, 'says what stops before it stops');
  await send({ kind: 'settings-switch', id: 'review', on: '1' });
  saved = (await settings({ fresh: true }))['mail:review'];
  assert.deepEqual([saved.on, saved.title], [true, 'Mine']);
});

test('a test email goes only to the person who asks', async () => {
  box.received.length = 0;
  assert.equal((await send({ kind: 'settings-test', of: 'dpdp', to: 'someone@else.test' })).headers.get('location'), '/admin?view=settings&ok=tested');
  assert.equal((await send({ kind: 'settings-test', id: 'review' })).status, 303);
  assert.deepEqual(box.received.map((m) => m.to), [['owner@ikf.test'], ['owner@ikf.test']]);
  assert.match(box.received[1].raw, /Subject: Hello Asha Kulkarni/);
});

test('the example follows what is typed and saves nothing', async () => {
  const before = await db.listSettings();
  const { subject, html } = await (await send({ kind: 'settings-preview', id: 'alert', subject: '{type} · {website}', title: '<i>x</i>', body: '*{advice}*' })).json();
  assert.equal(subject, 'Hot lead · example.com');
  assert.match(html, /&lt;i&gt;x[\s\S]*<b>Call within the hour\.<\/b>/);
  assert.deepEqual(await db.listSettings(), before);
});

test('cold email alerts use the same account until they get their own', async () => {
  const person = { email: 'meera@knit.test', name: 'Meera', company: 'Knit House', reply_text: 'Call me' };
  box.received.length = 0;
  await queueEmail('reply', person); await flush();
  assert.deepEqual(box.received[0].to, ['a@ikf.test', 'b@ikf.test']);
  Object.assign(process.env, { MAIL_WEBHOOK_URL: 'https://mail.test/', MAIL_SECRET: 's' });
  assert.equal((await send({ kind: 'settings-sender', of: 'cold', method: 'script' })).headers.get('location'), '/admin?view=settings&of=emails&ok=settings');
  await send({ kind: 'settings-people', of: 'cold', alertTo: 'cold@ikf.test' });
  await queueEmail('reply', person); await flush();
  assert.deepEqual([byScript.length, byScript[0].to, byScript[0].subject, box.received.length], [1, 'cold@ikf.test', 'New reply: Meera · Knit House', 1]);
  delete process.env.MAIL_WEBHOOK_URL;
});

// From the real action to the inbox, for every email in the list on the Settings page.
test('every email on the Settings page really follows what was saved there', async (t) => {
  const routes = Object.fromEntries(await Promise.all(['lead', 'review', 'data-request'].map(async (n) => [n, await import(`../app/api/${n}/route.js`)])));
  const visit = async (route, body) => {
    const response = await routes[route].POST(new Request(`http://x.test/api/${route}`, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', host: 'x.test', origin: 'http://x.test' } }));
    assert.equal(response.status, 200, `${route}: ${await response.clone().text()}`);
  };
  const person = { name: 'Tara', email: 'tara@shop.test', phone: '+91 90000 00001', consent: true, marketing: true };
  const scanId = await db.saveScan({ finalUrl: 'https://shop.test/', score: 40, grade: 'D', risk: 'High', findings: [], categories: [] });
  const arrived = async (subject) => {
    for (let i = 0; i < 40; i += 1) {
      await flush();
      const found = box.received.find((m) => m.raw.includes(`Subject: ${subject}`));
      if (found) return found.to;
      await new Promise((done) => setTimeout(done, 25));
    }
    return null;
  };
  let guest = 0;
  const actions = {
    alert: [() => visit('lead', { ...person, marketing: false, scanId }), ['a@ikf.test', 'b@ikf.test']],
    received: [() => visit('lead', { ...person, marketing: false, scanId }), ['tara@shop.test']],
    review: [() => visit('review', { ...person, url: 'https://shop.test' }), ['tara@shop.test']],
    request: [() => visit('data-request', { email: 'tara@shop.test', type: 'erase', message: 'x' }), ['owner@ikf.test']],
    access: [() => signIn(`guest${guest += 1}@else.test`), ['owner@ikf.test']],
    recheck: [async () => {
      const waiting = await db.mailScheduled();
      await visit('lead', { ...person, scanId });
      for (let i = 0; i < 40 && await db.mailScheduled() === waiting && (await settings())['mail:recheck'].on; i += 1) await new Promise((done) => setTimeout(done, 25));
      assert.ok(!box.received.some((m) => m.raw.includes('Subject: Changed recheck')), 'not before the 30 days');
      t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 30 * 86_400_000 + 3_600_000 });
    }, ['tara@shop.test']],
  };
  for (const [id, [act, to]] of Object.entries(actions)) {
    await send({ kind: 'settings-mail', id, on: '1', subject: `Changed ${id}`, title: 'x', body: 'x' });
    box.received.length = 0;
    await act();
    assert.deepEqual(await arrived(`Changed ${id}`), to, `${id} arrives with the new words`);
    t.mock.timers.reset();
    assert.equal((await send({ kind: 'settings-switch', id, on: '0' })).headers.get('location'), '/admin?view=settings&ok=stopped');
    box.received.length = 0;
    await act();
    await new Promise((done) => setTimeout(done, 100));
    assert.ok(!box.received.some((m) => m.raw.includes(`Subject: Changed ${id}`)) && !(await arrived(`Changed ${id}`)), `${id} stays away when it is off`);
    t.mock.timers.reset();
  }
});
