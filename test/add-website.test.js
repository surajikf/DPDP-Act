// "Audit a website" in the admin: only the address is needed, and it gets the same check as on the public page.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import dns from 'node:dns';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { startFixture } from './fixture.js';
import { answer } from './samples.js';

registerHooks({ resolve: (name, context, next) => next(name === 'next/server' ? 'next/server.js' : name, context) });
for (const key of ['SUPABASE_DB_URL', 'POSTGRES_URL', 'DATABASE_URL', 'TURSO_DATABASE_URL', 'SHEET_WEBHOOK_URL', 'MAIL_WEBHOOK_URL', 'INSTANTLY_API_KEY', 'CLIENT_IP_HEADER']) delete process.env[key];
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dpdp-add-'));
Object.assign(process.env, { GOOGLE_CLIENT_ID: 'client-1', GOOGLE_CLIENT_SECRET: 'secret-1', ADMIN_EMAILS: 'owner@ikf.test', PAGESPEED_API_KEY: 'test-key', ALLOW_PRIVATE_HOSTS: 'sample.test:4024,closed.test:4025,guarded.test:4026' });
// The made-up websites are on this computer.
const realLookup = dns.lookup;
dns.lookup = (host, ...rest) => realLookup(/^(sample|closed|guarded)\.test$/.test(host) ? '127.0.0.1' : host, ...rest);
let identity;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  if (String(url).startsWith('https://www.googleapis.com/pagespeedonline')) return Response.json(answer(0.5, 1));
  if (String(url).startsWith('https://oauth2.googleapis.com/')) return Response.json({ id_token: `x.${Buffer.from(JSON.stringify(identity)).toString('base64url')}.x` });
  return realFetch(url, options);
};

const admin = await import('../app/admin/route.js');
const publicCheck = await import('../app/api/scan/route.js');
const google = await import('../app/api/auth/google/route.js');
const db = await import('../lib/db.js');
const { closeBrowser } = await import('../lib/browser.js');
const server = await startFixture(4024);
after(async () => { server.closeAllConnections(); server.close(); await closeBrowser(); });

const ask = (query, cookie) => google.GET(new Request(`http://x.test/api/auth/google${query}`, { headers: { host: 'x.test', ...(cookie && { cookie }) } }));
const start = await ask('?next=/admin');
const to = new URL(start.headers.get('location'));
identity = { iss: 'https://accounts.google.com', aud: 'client-1', exp: Date.now() / 1000 + 60, nonce: to.searchParams.get('nonce'), email_verified: true, name: 'Priya Rao', email: 'owner@ikf.test' };
const cookie = (await ask(`?code=1&state=${to.searchParams.get('state')}`, start.headers.get('set-cookie').split(';')[0])).headers.getSetCookie()[0].split(';')[0];
const see = async (query) => (await admin.GET(new Request(`http://x.test/admin${query}`, { headers: { host: 'x.test', cookie } }))).text();
const add = (body) => admin.POST(new Request('http://x.test/admin', { method: 'POST', body: new URLSearchParams({ kind: 'site-add', name: '', role: '', phone: '', email: '', ...body }), headers: { host: 'x.test', origin: 'http://x.test', cookie } }));
const SAMPLE = 'http://sample.test:4024/';

test('only the website is marked as needed', async () => {
  const form = (await see('?view=add')).match(/<form method="post"[^>]*class="panel[\s\S]*?<\/form>/)[0];
  assert.match(form, /Website <span class="must" aria-hidden="true">\*<\/span>/);
  assert.match(form, />Audit website<\/button>/);
  assert.deepEqual([...form.matchAll(/<input[^>]*\brequired\b[^>]*>/g)].map(([i]) => i.match(/name="(\w+)"/)[1]), ['host']);
  for (const name of ['Name', 'Role', 'Phone', 'Email']) assert.ok(form.includes(`${name} (optional)`), name);
});

test('a website alone is added with the same result as on the public page', async () => {
  const response = await add({ host: SAMPLE });
  assert.equal(response.headers.get('location'), '/admin?site=sample.test&ok=added');
  const mine = (await db.lastScan('sample.test')).result;
  assert.ok(mine.tech, 'the technology is there too');
  assert.equal((await db.listContacts()).length, 0);
  const html = await see('?site=sample.test&ok=added');
  assert.match(html, /The reports are ready/);
  assert.equal(html.match(/>Summary PDF</g).length, 1);
  assert.equal(html.match(/>Detailed PDF</g).length, 1);
  assert.match(html, />Save contact<[\s\S]*id="summary"[\s\S]*DPDP score[\s\S]*Speed[\s\S]*Built with/);
  for (let i = 0; i < 40 && !(await db.getSpeed('sample.test'))?.mobile; i += 1) await new Promise((r) => { setTimeout(r, 50); });
  assert.equal((await db.getSpeed('sample.test')).mobile.score, 50, 'the speed test runs by itself');

  const shown = await publicCheck.POST(new Request('http://x.test/api/scan', { method: 'POST', body: JSON.stringify({ url: SAMPLE, authorised: true }), headers: { host: 'x.test', 'content-type': 'application/json' } }));
  assert.match(await shown.text(), /"type":"done"/);
  const theirs = (await db.lastScan('sample.test')).result;
  const same = (r) => ({ score: r.score, grade: r.grade, findings: r.findings, tech: r.tech });
  assert.deepEqual(same(mine), same(theirs));
});

test('details are saved when there are any', async () => {
  assert.equal((await add({ host: SAMPLE, phone: '98765 43210' })).status, 303);
  assert.equal((await db.listContacts())[0].name, 'Front desk', 'a phone number without a name');
  assert.equal((await add({ host: SAMPLE, name: 'Meera', role: 'Owner' })).status, 303);
  assert.equal((await db.listContacts()).length, 1, 'nobody can be reached by a name alone');
  assert.ok((await db.notesFor('sample.test')).some((n) => n.body.startsWith('Contact: Meera, Owner.')));
});

test('wrong details are asked again, and nothing is saved', async () => {
  for (const bad of [{ host: '' }, { host: 'nonsense' }, { host: '10.0.0.1' }, { host: SAMPLE, email: 'x' }, { host: SAMPLE, phone: 'abc' }, { host: 'not-there.invalid', phone: '98765 43210' }]) {
    const response = await add({ ...bad, name: 'Keep me' });
    assert.equal(response.status, 422, JSON.stringify(bad));
    assert.match(await response.text(), /role="alert"[\s\S]*value="Keep me"/);
  }
  assert.equal((await db.listContacts()).length, 1);
});

test('a website that stops our checker says why in plain words', async () => {
  const guarded = await startFixture(4026, '/guarded');
  try {
    const response = await add({ host: 'http://guarded.test:4026/some/page?id=1' });
    assert.equal(response.status, 422);
    const html = await response.text();
    assert.match(html, /role="alert"><h2>guarded\.test did not let our checker in this time<\/h2>[\s\S]*security guard called Cloudflare[\s\S]*The address is correct/);
    assert.match(html, /error 403, Cloudflare/);
    assert.doesNotMatch(html, /What you can do/);
    assert.match(html, /name="host" value="http:\/\/guarded\.test:4026"/, 'the page that was pasted is left out');
    const shown = await publicCheck.POST(new Request('http://x.test/api/scan', { method: 'POST', body: JSON.stringify({ url: 'http://guarded.test:4026/x', authorised: true }), headers: { host: 'x.test', 'content-type': 'application/json' } }));
    assert.match(await shown.text(), /"kind":"robot","status":403,"guard":"Cloudflare"/);
    assert.match(await see(''), /guarded\.test[\s\S]*Our check could not open it, just now[\s\S]*Form not filled/, 'a visitor without a form is in the list too');
    assert.match(await see('?site=guarded.test'), /guarded\.test did not let our checker in[\s\S]*security guard called Cloudflare[\s\S]*Could not be checked:/);
    assert.equal((await db.listVisits('dpdp')).length, 1, 'only the check of the visitor is kept');
    await db.deleteSite('guarded.test', []);
    assert.equal((await db.listVisits('dpdp')).length, 0);
  } finally { guarded.closeAllConnections(); guarded.close(); }
});

test('a website that does not open is only added with someone to call', async () => {
  const closed = 'http://closed.test:4025/';
  const refused = await add({ host: closed });
  assert.equal(refused.status, 422);
  assert.match(await refused.text(), /not responding[\s\S]*add a phone number or an email below/);
  assert.equal((await add({ host: closed, name: 'Ravi', email: 'ravi@closed.test' })).headers.get('location'), '/admin?site=closed.test&ok=added-only');
  assert.match(await see('?site=closed.test&ok=added-only'), /no score yet[\s\S]*Ravi[\s\S]*Our check could not be done: site not responding/);
});
