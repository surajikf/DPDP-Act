// The form on the cold email page: the enquiry is saved, the proposal opens, and the team works on it in the admin,
// apart from the DPDP enquiries. All visitors here are made up.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { registerHooks } from 'node:module';
import os from 'node:os';
import path from 'node:path';

registerHooks({ resolve: (name, context, next) => next(name === 'next/server' ? 'next/server.js' : name, context) });
const mails = [];
const box = http.createServer((req, res) => { let body = ''; req.on('data', (c) => { body += c; }); req.on('end', () => { mails.push(JSON.parse(body)); res.end('{"ok":true}'); }); });
await new Promise((done) => { box.listen(0, '127.0.0.1', done); });
for (const key of ['SUPABASE_DB_URL', 'POSTGRES_URL', 'DATABASE_URL', 'TURSO_DATABASE_URL', 'CLIENT_IP_HEADER', 'INSTANTLY_API_KEY', 'VERIFY_EMAIL']) delete process.env[key];
Object.assign(process.env, {
  DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'dpdp-plans-')), GOOGLE_CLIENT_ID: 'client-1', GOOGLE_CLIENT_SECRET: 'secret-1', ADMIN_EMAILS: 'asha@gmail.test, @ikf.test',
  MAIL_WEBHOOK_URL: `http://127.0.0.1:${box.address().port}/exec`, MAIL_SECRET: 'x', PUBLIC_URL: 'https://check.example',
});
const google = {};
const realFetch = globalThis.fetch;
globalThis.fetch = (url, options) => (new URL(url).host === 'oauth2.googleapis.com' ? Promise.resolve(Response.json({ id_token: `x.${Buffer.from(JSON.stringify(google.id)).toString('base64url')}.x` })) : realFetch(url, options));

const db = await import('../lib/db.js');
const { flush } = await import('../lib/send.js');
const { COMPANIES } = await import('../lib/outreach/companies.js');
const { proposalHtml } = await import('../lib/outreach/pdf.js');
const { monthlyResults } = await import('../lib/pipeline.js');
const lead = await import('../app/api/lead/route.js');
const full = await import('../app/api/lead/full/route.js');
const pdf = await import('../app/api/outreach/pdf/[token]/route.js');
const report = await import('../app/api/report/[token]/route.js');
const admin = await import('../app/admin/route.js');
const auth = await import('../app/api/auth/google/route.js');
const { closeBrowser } = await import('../lib/browser.js');
after(async () => { box.close(); await closeBrowser(); });

async function signIn(email, name) {
  const ask = (query, cookie) => auth.GET(new Request(`http://x.test/api/auth/google${query}`, { headers: { host: 'x.test', ...(cookie && { cookie }) } }));
  const start = await ask('?next=/admin');
  const to = new URL(start.headers.get('location'));
  google.id = { iss: 'https://accounts.google.com', aud: 'client-1', exp: Date.now() / 1000 + 60, nonce: to.searchParams.get('nonce'), email, email_verified: true, name, hd: email.split('@')[1] };
  const done = await ask(`?code=1&state=${to.searchParams.get('state')}`, start.headers.getSetCookie()[0].split(';')[0]);
  return done.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
}
const owner = await signIn('asha@gmail.test', 'Asha');
const member = await signIn('vik@ikf.test', 'Vik');
const open = async (query, cookie = member) => (await admin.GET(new Request(`http://x.test/admin${query}`, { headers: { host: 'x.test', cookie } }))).text();
const act = (body, cookie = member) => admin.POST(new Request('http://x.test/admin', { method: 'POST', body: new URLSearchParams(body), headers: { host: 'x.test', origin: 'http://x.test', cookie } }));
let visitor = 0;
const post = (route, body) => route.POST(new Request('http://x.test/api', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-forwarded-for': `10.1.0.${visitor += 1}` }, body: JSON.stringify(body) }));
const get = (route, token, cookie = '') => route.GET(new Request(`http://x.test/api/${token}`, { headers: { host: 'x.test', cookie } }), { params: Promise.resolve({ token }) });

const [one, two] = COMPANIES;
const campaign = { host: 'www.kestrel.test', company: 'Kestrel Pumps', offer: 'pumps and {valves}', roles: ['founder', 'nonsense'], buyers: ['food', 'nonsense'], country: 'India', emails: 4000, price: 1,
  people: [{ id: one.domain, first: 'Asha', title: 'Founder & CEO' }, { id: two.domain, first: '<b>x</b>', title: 'HR head' }, { id: 'elsewhere.test', first: 'Ravi', title: 'CEO' }] };
const { lock } = await import('../lib/settings.js');
const rest = lock(JSON.stringify([{ id: one.domain, first: 'Divya', name: 'Ms. Divya Nair', title: 'Sales head' }, { id: 'elsewhere.test', first: 'Ravi', title: 'CEO' }]));
Object.assign(campaign, { rest, companies: [one.domain, 'elsewhere.test'] });
const form = { name: 'Meera Iyer', email: 'meera@kestrel.test', phone: '+91 90000 00001', consent: true, marketing: false, campaign };
let token;
let id;

test('the form is checked like the one on the DPDP checker', async () => {
  for (const [change, message] of [[{ name: '' }, /name/], [{ email: 'x' }, /email/], [{ phone: '12' }, /phone|digits|number/i], [{ consent: false }, /proposal/],
    [{ campaign: { ...campaign, people: [] } }, /again/], [{ campaign: { ...campaign, emails: 50 } }, /again/], [{ campaign: { ...campaign, country: 'Nowhere' } }, /again/], [{ campaign: 'x' }, /again/]]) {
    const response = await post(lead, { ...form, ...change });
    assert.equal(response.status, 400);
    assert.match((await response.json()).error, message);
  }
  assert.equal((await db.planLeads()).length, 0);
});

test('the enquiry is saved with what was agreed, and our own companies', async () => {
  await db.archiveSite({ host: 'kestrel.test', status: 'new', nextCall: '', owner: '', leadIds: [], by: 'Asha' });
  const response = await post(lead, form);
  assert.equal(response.status, 200);
  const opened = await response.json();
  ({ token } = opened);
  const [row] = await db.planLeads();
  id = Number(row.id);
  assert.match(row.consent_text, /cold email proposal[\s\S]*Not ticked: "Send me occasional updates and offers from IKF/);
  const saved = JSON.parse(row.result).campaign;
  assert.deepEqual([saved.host, 'price' in saved, saved.roles, saved.people.map((p) => p.first)], ['kestrel.test', false, ['Founder or CEO'], ['Asha', 'Divya']]);
  assert.deepEqual([saved.chosen, saved.samples.length, opened.people.length], [[one.name], 2, 0]);
  assert.ok(db.isArchived((await db.followupOf('kestrel.test')).status), 'a DPDP website in the Archive stays there');
});

test('the team and the visitor get their emails', async () => {
  for (let i = 0; i < 40 && mails.length < 2; i += 1) { await flush(); await new Promise((done) => setTimeout(done, 25)); }
  const [alert, thanks] = [mails.find((m) => m.to === ''), mails.find((m) => m.to === 'meera@kestrel.test')];
  assert.match(alert.subject, /^New cold email enquiry: Kestrel Pumps · Meera Iyer$/);
  for (const m of [alert, thanks]) assert.doesNotMatch(m.subject + m.html + m.text, /₹|cost|price/i, 'no price is given');
  assert.ok(alert.html.includes(`https://check.example/admin?plan=${id}`));
  assert.equal(thanks.subject, 'Your cold email proposal for Kestrel Pumps');
  assert.ok(thanks.html.includes(`https://check.example/api/outreach/pdf/${token}`));
  assert.doesNotMatch(alert.html + thanks.html, /DPDP/);
});

test('the proposal opens with its token only, and email addresses stay hidden', async () => {
  const response = await get(pdf, token);
  assert.equal(response.headers.get('content-type'), 'application/pdf');
  assert.equal(Buffer.from(await response.arrayBuffer()).subarray(0, 4).toString(), '%PDF');
  assert.equal((await get(pdf, 'nothing')).status, 404);
  assert.equal((await get(report, token, member)).status, 404, 'it has no DPDP report');
  const page = proposalHtml(JSON.parse((await db.getLeadByToken(token)).result).campaign, new Date().toISOString());
  assert.doesNotMatch(page.split('</style>')[1].replace(/data:[^"]+/g, ''), /₹|cost|price/i, 'the proposal gives no price');
  assert.ok(page.includes(`••••••••@${one.domain}`));
  assert.doesNotMatch(page, /<b>x<\/b>|elsewhere\.test|Ravi/);
});

test('the form opens the locked people, and a locked list cannot be changed', async () => {
  const { readCampaign } = await import('../lib/outreach/campaign.js');
  const people = COMPANIES.slice(0, 5).map((c) => ({ id: c.domain, first: 'Asha', title: 'CEO' }));
  const all = readCampaign({ ...campaign, people });
  assert.deepEqual(all.people.map((p) => p.first), ['Asha', 'Asha', 'Asha', 'Asha', 'Divya'], 'four from the page, the others from the locked list');
  assert.equal(all.samples.length, 5);
  assert.deepEqual([all.people[4].name, all.people[0].name], ['Ms. Divya Nair', 'Asha']);
  assert.match(all.samples[4].body, /^Hello Divya,/);
  assert.equal(readCampaign({ ...campaign, people: [{ ...people[0], name: '<b>x</b>' }] }).people[0].name, 'Asha');
  assert.equal(readCampaign({ ...campaign, people, rest: `x${rest.slice(1)}` }).people.length, 4);
});

test('it stays out of the DPDP lists and results', async () => {
  assert.equal((await db.leadIndex()).length, 0);
  assert.equal((await monthlyResults()).reduce((n, m) => n + m.enquiries, 0), 0);
  assert.doesNotMatch(await open('?who=filled&show=all'), /Meera/);
});

test('the team finds it in the admin, calls, and saves how it went', async () => {
  assert.match(await open('?view=plans'), /To call <b>1<\/b>[\s\S]*Meera Iyer[\s\S]*Kestrel Pumps[\s\S]*4,000 emails a month/);
  assert.match(await open(`?plan=${id}`), /1\. Call Meera[\s\S]*Open the proposal PDF[\s\S]*Did not agree\./);
  assert.match(await open('?view=plans&format=csv'), /"Meera Iyer","Kestrel Pumps"/);
  assert.match(await open('?view=plans&q=nobody'), /Nobody here/);
  assert.equal((await post(full, { token })).status, 200);
  assert.match(await open('?view=plans'), /Needs it soon/);
  const response = await act({ kind: 'plan-call', plan: id, outcome: 'interested', note: 'Wants to start in March' });
  assert.equal(response.headers.get('location'), `/admin?plan=${id}&ok=call`);
  assert.match(await open(`?plan=${id}`), /Interested[\s\S]*Wants to start in March/);
  await act({ kind: 'plan-call', plan: id, outcome: 'won' });
  assert.equal((await monthlyResults()).reduce((n, m) => n + m.won + m.calls, 0), 0, 'calls and clients here are not DPDP results');
  const wrong = await act({ kind: 'plan-person', plan: id, name: 'Meera', email: 'x', phone: '' });
  assert.equal(wrong.status, 422);
  await act({ kind: 'plan-person', plan: id, name: 'Meera Iyer', email: 'meera.iyer@kestrel.test', phone: '' });
  assert.match(await open(`?plan=${id}`), /meera\.iyer@kestrel\.test/);
  await post(await import('../app/api/data-request/route.js'), { email: 'meera.iyer@kestrel.test', type: 'erase', message: '' });
  assert.match(await open('?view=requests'), /Cold email enquiries<\/a>\./);
});

test('the page has an email and a WhatsApp message ready, and the owner can change their words', async () => {
  const page = await open(`?plan=${id}`);
  const link = `https://check.example/api/outreach/pdf/${token}`;
  assert.match(page, /name="to" type="email" value="meera\.iyer@kestrel\.test"/);
  assert.match(page, /value="Your cold email campaign for Kestrel Pumps"/);
  assert.match(page, /<textarea id="sum-body"[^>]*>Dear Meera Iyer,[\s\S]*4,000 emails a month[\s\S]*Yours sincerely/);
  assert.doesNotMatch(page.split('<main')[1].split('<script')[0], /₹|estimated cost/i, 'no price is given');
  assert.equal(page.split(link).length - 1, 2, 'both have the link to the proposal');
  assert.match(page, /mail\.google\.com[^"]*to=meera\.iyer%40kestrel\.test/);
  assert.equal(page.split('<main')[1].split('<script')[0].match(/\{(?!day\})\w+\}/)?.[0], undefined, 'every word is filled in');
  assert.match(await open('?view=settings&of=plans', owner), /New cold email enquiry[\s\S]*WhatsApp templates/);
  assert.doesNotMatch(await open('?view=settings&of=emails', owner), /New cold email enquiry/);
  const save = (body) => act({ kind: 'settings-summary', id: 'plan', subject: 'Plan for {company}', body }, owner);
  assert.equal((await save('Hello {website}')).status, 422, 'only words of this email');
  assert.equal((await save('Hello {name}: {link}')).headers.get('location'), '/admin?view=settings&of=plans&edit=plan&ok=settings');
  assert.match(await open(`?plan=${id}`), /value="Plan for Kestrel Pumps"/);
});

test('only an owner deletes it, with everything about it', async () => {
  assert.equal((await act({ kind: 'plan-delete', plan: id, sure: '1' })).status, 403);
  assert.match(await (await act({ kind: 'plan-delete', plan: id }, owner)).text(), new RegExp(`name="plan" value="${id}"`), 'asks first');
  assert.equal((await act({ kind: 'plan-delete', plan: id, sure: '1' }, owner)).headers.get('location'), '/admin?view=plans&ok=deleted-plan');
  assert.deepEqual([(await db.planLeads()).length, (await db.notesFor(`cold:plan:${id}`)).length, await db.followupOf(`cold:plan:${id}`) ?? null], [0, 0, null]);
  assert.equal((await get(pdf, token)).status, 404);
  assert.equal((await act({ kind: 'plan-call', plan: id, outcome: 'won' })).status, 404);
});

test('every audited website is in the admin, with or without a form', async () => {
  const [seen, blocked] = [await db.saveVisit('cold', 'heron.test', { name: 'Heron Pumps', sector: 'manufacturing', offer: 'pumps', buyers: ['food'], companies: [one.domain, two.domain] }), await db.saveVisit('cold', 'walled.test', { name: 'Walled', blocked: { kind: 'guard', guard: 'Akamai' } })];
  assert.ok(seen && blocked);
  assert.match(await open('?view=audited&show=unfilled'), /Form not filled <b>2<\/b>[\s\S]*walled\.test did not let us in[\s\S]*heron\.test[\s\S]*Saw 2 companies/);
  await db.addToVisit(seen, { picked: [one.domain], roles: ['founder'], found: 5 });
  await db.addToVisit('nonsense', { found: 9 });
  const page = await open('?audited=heron.test');
  assert.match(page, /Form not filled[\s\S]*Companies they chose/);
  assert.ok(page.includes(one.name) && page.includes('Saw 5 people to write to') && !page.includes('Delete this website'));
  assert.match(page, /Write an email[\s\S]*name="to" type="email" value=""[\s\S]*value="New customers for Heron Pumps"[\s\S]*Dear Sir or Madam,[\s\S]*Send a WhatsApp message[\s\S]*Hello, this is Vik from IKF/);
  assert.ok(page.includes(`such as ${one.name} and ${two.name}.`) && !/\{\w+\}/.test(page));
  assert.doesNotMatch(await open('?audited=walled.test'), /We looked at|found companies/, 'nothing is claimed about a website we could not read');
  await post(lead, form);
  assert.match(await open('?audited=kestrel.test'), /Email their proposal[\s\S]*name="to" type="email" value="meera@kestrel\.test"/);
  assert.match(await open('?view=settings&of=plans&edit=audited', owner), /New customers for/);
  assert.match(await open('?audited=walled.test'), /firewall \(Akamai\)[\s\S]*The address is correct/);
  assert.match(await open('?view=audited&format=csv'), /"heron\.test","Heron Pumps",/);
  assert.equal((await act({ kind: 'audited-delete', host: 'heron.test', sure: '1' })).status, 403);
  assert.match(await (await act({ kind: 'audited-delete', host: 'heron.test' }, owner)).text(), /name="host" value="heron\.test"/);
  await act({ kind: 'audited-delete', host: 'heron.test', sure: '1' }, owner);
  assert.doesNotMatch(await open('?view=audited'), /heron\.test/);
  assert.doesNotMatch(await open('?show=all'), /walled\.test/, 'it is not a DPDP check');
});
