// Cold email leads, with a stand-in for Instantly: nothing here reaches the real account.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import { registerHooks } from 'node:module';
import path from 'node:path';

registerHooks({ resolve: (name, context, next) => next(name === 'next/server' ? 'next/server.js' : name, context) });
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dpdp-cold-'));
for (const key of ['SUPABASE_DB_URL', 'POSTGRES_URL', 'DATABASE_URL', 'TURSO_DATABASE_URL', 'MAIL_WEBHOOK_URL', 'CLIENT_IP_HEADER']) delete process.env[key];
Object.assign(process.env, { INSTANTLY_API_KEY: 'key-1', GOOGLE_CLIENT_ID: 'client-1', GOOGLE_CLIENT_SECRET: 'secret-1', ADMIN_EMAILS: 'asha@gmail.test, @ikf.test' });

const at = (hours) => new Date(Date.now() - hours * 3_600_000).toISOString();
const lead = (email, more) => ({ id: email, email, first_name: 'Ravi', last_name: 'Shah', company_name: 'Shah Pumps', website: 'https://www.shahpumps.test/', campaign: 'c1', lt_interest_status: 1,
  timestamp_created: at(900), timestamp_last_reply: at(50), timestamp_last_contact: at(60), timestamp_last_interest_change: at(50), payload: { Service: 'Website' }, ...more });
const fake = {
  down: false, updates: [], asked: [],
  leads: [lead('ravi@shahpumps.test'), lead('mina@oldco.test', { first_name: 'Mina', company_name: 'Old Co', website: '', company_domain: 'oldco.test', campaign: 'c2', timestamp_last_contact: at(1), timestamp_last_reply: at(90) }), lead('gone@no.test', { lt_interest_status: -1 })],
  mails: [
    { id: 'm1', lead: 'ravi@shahpumps.test', ue_type: 1, timestamp_email: at(60), from_address_email: 'tanya@ikf-mail.test', subject: 'Your website', body: { html: '<div>Hi Ravi,<br />Open to a call?</div><img src="https://track.test/open.gif">' } },
    { id: 'm2', lead: 'ravi@shahpumps.test', ue_type: 2, timestamp_email: at(50), from_address_email: 'ravi@shahpumps.test', subject: 'Re: Your website', body: { text: 'Yes, call me <script>alert(1)</script>\nRavi\nM: +91 98765 43210\n\nOn Mon, 7 Dec 2026 at 10:00, Tanya <tanya@ikf-mail.test> wrote:\n> Call us on 90000 11111' } },
  ],
};
const CODE = { FILTER_LEAD_INTERESTED: 1, FILTER_LEAD_MEETING_BOOKED: 2, FILTER_LEAD_MEETING_COMPLETED: 3, FILTER_LEAD_CLOSED: 4 };
const realFetch = globalThis.fetch;
const google = {};
globalThis.fetch = async (url, options = {}) => {
  const u = new URL(url);
  if (u.host === 'oauth2.googleapis.com') return Response.json({ id_token: `x.${Buffer.from(JSON.stringify(google.id)).toString('base64url')}.x` });
  if (u.host !== 'api.instantly.ai') return realFetch(url, options);
  assert.equal(options.headers.Authorization, 'Bearer key-1');
  fake.asked.push(u.pathname);
  if (fake.down) return Response.json({}, { status: 429 });
  const body = options.body && JSON.parse(options.body);
  if (u.pathname.endsWith('/leads/list')) return Response.json({ items: fake.leads.filter((l) => (body.contacts ? body.contacts.includes(l.email) : l.lt_interest_status === CODE[body.filter])) });
  if (u.pathname.endsWith('/campaigns')) return Response.json({ items: [{ id: 'c1', name: 'IKF · Accept-all (all services)' }, { id: 'c2', name: 'IKF · Digital Marketing' }] });
  if (u.pathname.endsWith('/emails')) return Response.json({ items: fake.mails.filter((m) => (u.searchParams.get('lead') ? m.lead === u.searchParams.get('lead') : m.ue_type === 2)) });
  if (u.pathname.endsWith('/update-interest-status')) { fake.updates.push(body); return Response.json({ message: 'ok' }, { status: 202 }); }
  throw new Error(`Unexpected call: ${url}`);
};

const db = await import('../lib/db.js');
const { coldNext, phoneIn, plainText, serviceOf, splitQuote, statusFrom, syncCold } = await import('../lib/cold.js');
const admin = await import('../app/admin/route.js');
const auth = await import('../app/api/auth/google/route.js');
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
assert.ok(owner && member);
const open = async (query, cookie = member) => (await admin.GET(new Request(`http://x.test/admin${query}`, { headers: { host: 'x.test', cookie } }))).text();
const send = (body, cookie = member) => admin.POST(new Request('http://x.test/admin', { method: 'POST', body: new URLSearchParams(body), headers: { host: 'x.test', origin: 'http://x.test', cookie } }));
const RAVI = 'ravi@shahpumps.test';
const later = async (email) => db.updateCold(email, { updated: at(1) }); // past the minutes Instantly needs to apply a change

test('emails are read as plain text, without the older emails below', () => {
  assert.equal(plainText({ html: '<style>p{}</style><p>Hi&nbsp;Ravi &amp; team</p><p>Bye</p>' }), 'Hi Ravi & team\nBye');
  const { said, older } = splitQuote('Sure, call me.\n\nOn Mon, 7 Dec 2026 at 10:00, Tanya\n<t@x.test> wrote:\n> Hello');
  assert.equal(said, 'Sure, call me.');
  assert.match(older, /Hello/);
  assert.equal(splitQuote('No quote here').said, 'No quote here');
  const started = Date.now();
  plainText({ html: '<style'.repeat(10_000) }); plainText({ html: '<'.repeat(60_000) }); splitQuote('On '.repeat(20_000)); phoneIn('9'.repeat(40_000));
  assert.ok(Date.now() - started < 2500, 'a strange email cannot hang the page');
});

test('a phone number is found in a signature, but never our own', () => {
  assert.equal(phoneIn('Regards\nM: +91 98765 43210'), '+91 98765 43210');
  assert.equal(phoneIn('Mob 9876543210 | GST 27AAACI1234A1Z5'), '9876543210');
  assert.equal(phoneIn('Tel: +44 20 7946 0958'), '+44 20 7946 0958');
  assert.equal(phoneIn('(+91) 20 4000 1234'), '+91 20 4000 1234');
  assert.equal(phoneIn('Call +91 95039 39911'), '');
  assert.equal(phoneIn('Order 1234567890123, 12 Dec 2026'), '');
});

test('services and statuses are understood', () => {
  assert.deepEqual(['IKF · AI', 'v2 · Digital Marketing · latest', 'IKF · Website', 'IKF · DPDP'].map((c) => serviceOf(c)), ['AI', 'Digital Marketing', 'Website', 'DPDP']);
  assert.equal(serviceOf('IKF · Accept-all (all services)', 'Website'), 'Website');
  assert.equal(statusFrom(1, 'contacted'), 'contacted');
  assert.equal(statusFrom(2, 'new'), 'meeting');
  assert.equal(statusFrom(0, 'met'), 'met', 'an unknown number changes nothing');
});

test('whoever waits for our reply comes first', () => {
  const l = { status: 'new', replied: at(5), contacted: at(9), touched: '', updated: '', next_call: '' };
  assert.equal(coldNext(l).rank, 100);
  assert.equal(coldNext({ ...l, touched: at(1) }).rank, 30, 'a call counts as an answer');
  assert.equal(coldNext({ ...l, contacted: at(1) }).rank, 30);
  assert.equal(coldNext({ ...l, replied: at(99), contacted: at(90) }).rank, 65);
  assert.equal(coldNext({ ...l, status: 'lost', updated: at(1) }).rank, 0);
  assert.equal(coldNext({ ...l, status: 'lost', updated: at(9) }).rank, 98, 'writing again after Lost is not hidden');
});

test('positive leads are copied with their reply and phone number', async () => {
  const page = await open('?view=cold');
  assert.match(page, /Ravi Shah/);
  assert.match(page, /Yes, call me &lt;script&gt;/);
  assert.match(page, /Waiting for our reply/);
  assert.doesNotMatch(page, /gone@no\.test/);
  assert.ok(page.indexOf('Ravi Shah') < page.indexOf('Mina Shah'));
  const l = await db.getCold(RAVI);
  assert.equal(l.phone, '+91 98765 43210');
  assert.equal(l.service, 'Website');
  assert.equal(l.host, 'shahpumps.test');
  const mina = await db.getCold('mina@oldco.test');
  assert.deepEqual([mina.host, mina.status, l.status], ['oldco.test', 'contacted', 'new'], 'someone we answered is not new');
});

test('the filters and the download follow what was chosen', async () => {
  const names = async (q) => [...(await open(`?view=cold&${q}`)).matchAll(/class="name"[^>]*>([^<]+)/g)].map((m) => m[1]);
  assert.deepEqual(await names('service=Digital+Marketing'), ['Mina Shah']);
  assert.deepEqual(await names('show=waiting'), ['Ravi Shah']);
  assert.deepEqual(await names('owner=-&q=pumps'), ['Ravi Shah']);
  assert.deepEqual(await names('q=nobody'), []);
  const csv = await open('?view=cold&service=Website&format=csv');
  assert.match(csv, /Shah Pumps/);
  assert.doesNotMatch(csv, /Old Co/);
});

test('the lead page shows the conversation safely', async () => {
  const page = await open(`?lead=${RAVI}`);
  assert.match(page, /Open to a call\?/);
  assert.match(page, /Earlier emails quoted below/);
  assert.doesNotMatch(page, /<script>alert|track\.test/, 'nothing inside an email runs or loads');
  const before = fake.asked.length;
  await open(`?lead=${RAVI}`);
  assert.equal(fake.asked.length, before, 'the copy is used instead of asking again');
  assert.match(await open('?lead=nobody@x.test'), /That lead is not here/);
});

test('a result is saved here and in Instantly', async () => {
  let r = await send({ kind: 'cold-call', email: RAVI, outcome: 'meeting' });
  assert.equal(r.status, 422);
  assert.match(await r.text(), /Choose the meeting date first/);
  const day = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
  r = await send({ kind: 'cold-call', email: RAVI, outcome: 'meeting', next_call: day, note: 'Bring samples' });
  assert.equal(r.headers.get('location'), `/admin?lead=${encodeURIComponent(RAVI)}&ok=call`);
  assert.deepEqual(fake.updates.at(-1), { lead_email: RAVI, interest_value: 2, campaign_id: 'c1' });
  const l = await db.getCold(RAVI);
  assert.deepEqual([l.status, l.next_call, l.owner, l.push], ['meeting', day, 'Vik', 0]);
  const page = await open(`?lead=${RAVI}`);
  assert.match(page, /Bring samples/);
  assert.match(page, /Meeting planned/);
  await send({ kind: 'cold-call', email: RAVI, outcome: 'noanswer' });
  assert.equal((await db.getCold(RAVI)).status, 'meeting', 'no answer does not undo a meeting');
  assert.equal(fake.updates.length, 1, 'Instantly is only told about real changes');
});

test('the copy does not undo a fresh change, and follows later changes made in Instantly', async () => {
  await syncCold(); // the stand-in still says Interested
  assert.equal((await db.getCold(RAVI)).status, 'meeting');
  fake.leads[0].lt_interest_status = 4;
  await later(RAVI);
  await syncCold();
  assert.equal((await db.getCold(RAVI)).status, 'won');
  fake.leads[0].lt_interest_status = -1;
  await later(RAVI);
  await syncCold();
  assert.equal((await db.getCold(RAVI)).status, 'no', 'also when the lead is no longer positive there');
});

test('a change is kept and sent again when Instantly is down', async () => {
  fake.down = true;
  const r = await send({ kind: 'cold-edit', email: RAVI, status: 'won', owner: 'Vik', value: '₹1,50,000', next_call: '' });
  assert.match(r.headers.get('location'), /ok=later/);
  let l = await db.getCold(RAVI);
  assert.deepEqual([l.status, l.value, l.push], ['won', 150000, 1]);
  await syncCold();
  assert.match(await open('?view=cold'), /too many requests[\s\S]*₹1,50,000/);
  fake.down = false;
  await syncCold();
  l = await db.getCold(RAVI);
  assert.deepEqual([l.status, l.push], ['won', 0]);
  assert.equal(fake.updates.at(-1).interest_value, 4);
  assert.doesNotMatch(await open('?view=cold'), /too many requests/);
});

test('wrong entries are refused and what was typed is kept', async () => {
  const r = await send({ kind: 'cold-edit', email: RAVI, status: 'won', value: 'a lot', owner: 'Vik' });
  assert.equal(r.status, 422);
  assert.match(await r.text(), /numbers only[\s\S]*value="a lot"/);
  assert.equal((await send({ kind: 'cold-person', email: RAVI, name: 'Ravi', phone: 'abc' })).status, 422);
  await send({ kind: 'cold-person', email: RAVI, name: 'Ravi S', phone: '+91 91234 56789', role: 'Director', company: 'Shah Pumps' });
  await syncCold();
  const l = await db.getCold(RAVI);
  assert.deepEqual([l.name, l.phone, l.role], ['Ravi S', '+91 91234 56789', 'Director'], 'a new copy keeps corrections');
});

test('calls to leads do not count as calls about websites', async () => {
  const [, , lines] = await db.countable('2000');
  assert.equal(lines.length, 0);
});

test('a data request shows that we hold a cold email lead', async () => {
  await db.saveRequest({ email: RAVI, type: 'erase', message: '' });
  assert.match(await open('?view=requests'), /We hold their details under <a[^>]*>Cold Emails/);
});

test('only owners can delete a lead, and it does not come back', async () => {
  assert.doesNotMatch(await open(`?lead=${RAVI}`), /Delete this lead/);
  assert.equal((await send({ kind: 'cold-delete', email: RAVI, sure: '1' })).status, 403);
  assert.ok(await db.getCold(RAVI));
  assert.match(await (await send({ kind: 'cold-delete', email: RAVI, ask_title: 'Delete?' }, owner)).text(), /name="email" value="ravi@/);
  await send({ kind: 'cold-delete', email: RAVI, sure: '1' }, owner);
  fake.leads[0].lt_interest_status = 1;
  await syncCold();
  assert.equal(await db.getCold(RAVI), undefined);
  assert.deepEqual(await db.notesFor(`cold:${RAVI}`), []);
  assert.doesNotMatch(await open('?view=cold'), /Ravi/);
});
