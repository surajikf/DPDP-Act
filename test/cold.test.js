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
  down: false, updates: [], asked: [], inboxes: ['tanya@ikf-mail.test'],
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
  if (u.pathname.endsWith('/accounts')) return fake.inboxes ? Response.json({ items: fake.inboxes.map((email) => ({ email })) }) : Response.json({}, { status: 403 });
  if (u.pathname.endsWith('/campaigns/analytics/daily')) return Response.json([{ date: u.searchParams.get('end_date'), sent: 1500, unique_replies: 11 }]);
  if (u.pathname.endsWith('/campaigns/analytics')) { fake.range = u.searchParams; return Response.json([{ campaign_name: 'IKF · Digital Marketing', emails_sent_count: 1200, reply_count_unique: 9 }]); }
  if (u.pathname.endsWith('/campaigns')) return Response.json({ items: [{ id: 'c1', name: 'IKF · Accept-all (all services)' }, { id: 'c2', name: 'IKF · Digital Marketing' }] });
  if (u.pathname.endsWith('/emails')) return Response.json({ items: fake.mails.filter((m) => (u.searchParams.get('lead') ? m.lead === u.searchParams.get('lead') : m.ue_type === 2)) });
  if (u.pathname.endsWith('/update-interest-status')) { fake.updates.push(body); return Response.json({ message: 'ok' }, { status: 202 }); }
  throw new Error(`Unexpected call: ${url}`);
};

const db = await import('../lib/db.js');
const { countResults, periodOf, trendOf } = await import('../lib/cold-results.js');
const { coldNext, milestones, phoneIn, plainText, serviceOf, splitQuote, statusFrom, syncCold } = await import('../lib/cold.js');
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

test('someone who says no is never shown as a lead who wants a call', async () => {
  const { mayCall, wantIn, wantOf } = await import('../lib/cold.js');
  const cases = {
    stop: ['Please do not call me again', 'Not interested, please remove me', 'Remove us from your mailing list.', 'Unsubscribe', 'Don’t contact me again', 'Stop emailing me', 'Please stop calling', 'Do not call or email me', 'Never call this number again.', 'Do not send me any more emails', 'Please don\'t mail us.', 'STOP these emails', 'Do not call me. Remove me from your email list'],
    write: ['Please do not call me, email me the details', "Don't call. Just send your proposal by email", 'No calls please, whatsapp only', 'Email only please'],
    no: ['Not interested', 'We are not interested at the moment, thanks', 'No thanks', 'No, thank you.', 'We do not need this service', 'No requirement as of now', "We don't have any requirement"],
    call: ["Don't call before 5 pm, call me after that", "I can't talk now, please call tomorrow", "Don't hesitate to call me", "Why don't you call me tomorrow", 'Do not email, call me on 90000 00001', 'Please call me, not interested in long emails but a talk is fine', 'Kindly call, I could not open your link'],
    price: ['Not interested in SEO, but please share the price of a website', "We don't need a website but send a quote for ads"],
    details: ["Don't send a brochure, send ideas for our website", 'If you are not interested in small projects, tell me. Else share details', 'I will remove my old site, share your ideas'],
    other: ['I am not looking for too much AI, as it kills the natural look', 'I cannot call you today', 'Yes'],
  };
  for (const [want, list] of Object.entries(cases)) for (const said of list) assert.equal(wantOf(said), want, said);
  assert.deepEqual(['stop', 'write', 'no', 'call', 'price'].map((want) => mayCall({ want })), [false, false, false, true, true]);
  const said = "I can't call today, please call me tomorrow";
  assert.equal(wantIn('call', said).index, said.indexOf('please call'), 'the words we mark are the ones they mean');
});

test('someone who asked us to stop is not called and not announced as a new reply', async () => {
  const { leadPage, leadsPage } = await import('../lib/cold-view.js');
  const lead = (reply_text, want, rank = 100) => ({ email: 'a@stop.test', name: 'Asha Rao', company: 'Stop Co', phone: '+91 90000 00001', status: 'new', service: 'Website', campaign: '', role: '', mailbox: '', host: '', research: '', next_call: '', replied: new Date().toISOString(), reply_text, want, next: { rank, why: 'Waiting for our reply' } });
  const ctx = { user: 'Test', counts: {}, owner: false };
  const list = (l) => leadsPage({ leads: l, state: {}, on: true, query: new URLSearchParams('view=cold'), ctx });
  const page = (l) => leadPage({ lead: l, talk: { mails: [] }, notes: [], owners: [], ctx });
  const stop = lead('Please do not call me again', 'stop');
  assert.match(list([stop]), /Asha Rao[\s\S]*Asked us to stop/);
  assert.doesNotMatch(list([stop]), /href="tel:\+?919000000001/);
  assert.match(page(stop), /1\. Do not contact Asha again/);
  assert.match(page(lead('Do not call, email me', 'write', 65)), /1\. Email Asha[\s\S]*Do not call them/);
  assert.match(page(lead('Please call me', 'call')), /1\. Call Asha/);
  assert.doesNotMatch(list([stop]), /class="next/, 'the list starts right under the title');
});

test('what they want is read from their own words, not from the signature', async () => {
  const { wantOf } = await import('../lib/cold.js');
  const cases = { 'Please call me after 4 pm': 'call', 'Let schedule call on Friday': 'call', 'Share your contact number': 'number', 'Kindly send the cost proposal': 'price', 'INFORM CHARGES': 'price',
    'Our IT head will connect with you': 'colleague', 'Arrange a VC please': 'meet', 'Could you share some case studies?': 'work', 'Send your ideas by email': 'details', Sure: 'other', '': 'other', 'Hi Tanya,\n\nThanks for reaching out.\nPlease share some examples': 'work',
    'Sure\n\nRegards,\nRavi\nPlease call on 98765 43210': 'other' };
  assert.deepEqual(Object.fromEntries(Object.keys(cases).map((said) => [said, wantOf(said)])), cases);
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
  assert.match(page, /<mark>Yes, call<\/mark> me &lt;script&gt;/);
  assert.match(page, /data-calls|href="tel:\+?919876543210/, 'someone who asks for a call is called');
  assert.doesNotMatch(page, /gone@no\.test/);
  const everyone = await open('?view=cold&show=every');
  assert.ok(everyone.indexOf('Ravi Shah') < everyone.indexOf('Mina Shah'));
  const l = await db.getCold(RAVI);
  assert.equal(l.phone, '+91 98765 43210');
  assert.equal(l.service, 'Website');
  assert.equal(l.host, 'shahpumps.test');
  const mina = await db.getCold('mina@oldco.test');
  assert.deepEqual([mina.host, mina.status, l.status], ['oldco.test', 'contacted', 'new'], 'someone we answered is not new');
});

test('the filters and the download follow what was chosen', async () => {
  const names = async (q) => [...(await open(`?view=cold&${q}`)).matchAll(/class="name"[^>]*>([^<]+)/g)].map((m) => m[1]);
  assert.deepEqual(await names('show=every&service=Digital+Marketing'), ['Mina Shah']);
  assert.deepEqual(await names('show=answer'), ['Ravi Shah']);
  assert.deepEqual(await names('owner=-&q=shah+pumps'), ['Ravi Shah']);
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
  assert.match(await open('?view=cold&show=won'), /too many requests[\s\S]*₹1,50,000/);
  assert.match(await open('?view=outcomes&of=emails'), /those show “\?”/, 'the results page still opens');
  fake.down = false;
  await syncCold();
  l = await db.getCold(RAVI);
  assert.deepEqual([l.status, l.push], ['won', 0]);
  assert.equal(fake.updates.at(-1).interest_value, 4);
  assert.doesNotMatch(await open('?view=cold'), /too many requests/);
});

test('the results count each thing on its own day', async () => {
  const period = { from: '2026-12-01', to: '2027-01-01' };
  const l = (more) => ({ status: 'new', service: 'AI', campaign: 'IKF · AI', owner: '', next: { rank: 0 }, first_reply: '2026-12-02T00:00:00Z', ...more });
  const r = countResults([
    l({ answered_at: '2026-12-02T04:00:00Z', next: { rank: 100 } }),
    l({ status: 'won', owner: 'Vik', first_reply: '2026-10-01T00:00:00Z', meeting_at: '2026-11-01T00:00:00Z', won_at: '2026-12-05T00:00:00Z', value: 50000 }),
    l({ status: 'won', won_at: '2026-11-05T00:00:00Z', first_reply: '2026-10-01T00:00:00Z', value: 900 }),
    l({ status: 'lost', meeting_at: '2026-12-03T00:00:00Z', value: 700 }),
    l({ status: 'meeting', owner: 'Vik', first_reply: '2026-10-01T00:00:00Z', value: 3000 }),
  ], [{ campaign_name: 'IKF · AI', emails_sent_count: 10, reply_count_unique: 3 }], period);
  assert.deepEqual([r.total.sent, r.total.replied, r.total.interested, r.total.meetings, r.total.won, r.total.value, r.total.open, r.total.waiting], [10, 3, 2, 1, 1, 50000, 3000, 1]);
  assert.deepEqual(r.person.map((p) => [p.name, p.won, p.open]), [['Vik', 1, 3000], ['', 0, 0]]);
  assert.deepEqual(r.speed, { answered: 1, unanswered: 1, day: 1, hours: 4 });
  const last = periodOf('last', Date.parse('2027-01-01T01:00:00+05:30'));
  assert.deepEqual([last.firstDay, last.lastDay], ['2026-12-01', '2026-12-31']);
  const weeks = trendOf([{ first_reply: '2026-12-14T20:00:00Z' }], [{ date: '2026-12-15', sent: 5, unique_replies: 1 }], periodOf('quarter', Date.parse('2026-12-15T10:00:00Z')));
  assert.equal(weeks.length, 13);
  assert.deepEqual(weeks.at(-1), { label: 'Week from Wed, 9 Dec', sent: 5, replied: 1, interested: 1 });
  assert.equal(trendOf([], [], periodOf('year')).length, 12);
  assert.deepEqual([last.name, last.from, last.to], ['December 2026', '2026-11-30T18:30:00.000Z', '2026-12-31T18:30:00.000Z'], 'months follow the Indian calendar');
});

test('corrected statuses take their day back', () => {
  const won = milestones({}, 'won', 'b');
  assert.deepEqual(won, { meeting_at: '', won_at: 'b' });
  assert.deepEqual(milestones({ meeting_at: 'a' }, 'won', 'b'), { meeting_at: 'a', won_at: 'b' });
  assert.deepEqual(milestones({ meeting_at: 'a', won_at: 'b' }, 'lost', 'c'), { meeting_at: 'a', won_at: '' });
  assert.deepEqual(milestones({ meeting_at: 'a' }, 'contacted', 'c'), { meeting_at: '', won_at: '' });
});

test('a list shows the words without the signature', async () => {
  const before = (await db.getCold(RAVI)).reply_text;
  await db.updateCold(RAVI, { reply_text: 'Please call me.\n\nThanks & Regards,\nRavi Shah' });
  assert.match(await open('?view=cold&show=every'), /“Please call me\.”/);
  await db.updateCold(RAVI, { reply_text: before });
});

test('the results page shows what was saved', async () => {
  const page = await open('?view=outcomes&of=emails');
  assert.match(page, />1,500<\/strong>/);
  assert.match(page, /Became clients<\/span>.*?>1<\/b><span class="small muted">₹1,50,000/);
  assert.match(page, /Vik<\/th>/);
  assert.match(page, /Campaigns no longer in Instantly<\/th><td>300<\/td>/);
  assert.match(fake.range.get('start_date'), /^\d{4}-\d\d-01$/, 'whole days only, because Instantly rounds times down to the day');
  const l = await db.getCold(RAVI);
  assert.ok(l.first_reply && l.answered_at > l.first_reply && l.won_at);
  for (const p of ['last', 'quarter', 'year', 'nonsense']) assert.match(await open(`?view=outcomes&period=${p}`), /from the first email to a new client/);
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

test('an email passed to a colleague is not an answer, and a colleague is not the customer', async () => {
  const who = 'nita@newco.test';
  const mail = (id, hours, ue_type, from, to, text) => ({ id, lead: who, ue_type, timestamp_email: at(hours), from_address_email: from, to_address_email_list: to, eaccount: 'tanya@ikf-mail.test', subject: 'Hello', body: { text } });
  fake.leads.push(lead(who, { first_name: 'Nita', timestamp_last_reply: at(20), timestamp_last_contact: at(22) }));
  fake.mails.push(mail('n1', 40, 1, 'tanya@ikf-mail.test', who, 'Open to a call?'), mail('n2', 30, 2, who, 'tanya@ikf-mail.test', 'Yes, please write to me'),
    mail('n3', 22, 3, 'tanya@ikf-mail.test', 'boss@ikf.co.in,vik@ikf.co.in', 'See below'), mail('n4', 20, 2, 'Boss <boss@ikf.co.in>', 'tanya@ikf-mail.test', 'Please look into this lead\nM: +91 90000 22222'));
  await syncCold();
  let l = await db.getCold(who);
  assert.deepEqual([l.status, l.answered_at, l.our_at, l.phone, l.reply_text], ['new', '', '', '', 'Yes, please write to me']);
  assert.equal(coldNext(l).why, 'Passed to a colleague, but we see no answer to them');
  assert.match(await open(`?lead=${who}`), /only to a colleague/);
  // What the first version saved is put right: the forward as the answer, the colleague's phone number.
  await db.updateCold(who, { wrote_at: '', answered_at: l.passed_at, status: 'contacted', phone: '+91 90000 22222', phone_from: 'email' });
  await syncCold();
  l = await db.getCold(who);
  assert.deepEqual([l.status, l.answered_at, l.phone], ['new', '', '']);
  // They wrote from another address, and the answer went there.
  fake.mails.push(mail('n5', 2, 3, 'tanya@ikf-mail.test', 'nita.private@mail.test', 'Here is our proposal'));
  Object.assign(fake.leads.at(-1), { timestamp_last_contact: new Date(Date.now() + 1000).toISOString() });
  await syncCold();
  l = await db.getCold(who);
  assert.deepEqual([l.status, coldNext(l).rank, l.answered_at], ['contacted', 30, l.our_at]);
  await db.removeCold(who);
});

test('choosing a status by hand counts as dealing with the lead', async () => {
  const mina = 'mina@oldco.test';
  await db.updateCold(mina, { wrote_at: at(3), our_at: '', touched: '' });
  assert.equal(coldNext(await db.getCold(mina)).rank, 100);
  await send({ kind: 'cold-edit', email: mina, status: 'met', owner: '', value: '', next_call: '' });
  assert.notEqual(coldNext(await db.getCold(mina)).rank, 100);
});

test('calls to leads do not count as calls about websites', async () => {
  const [, , lines] = await db.countable('2000');
  assert.equal(lines.length, 0);
});

test('a data request shows that we hold a cold email lead', async () => {
  await db.saveRequest({ email: RAVI, type: 'erase', message: '' });
  assert.match(await open('?view=requests'), /We hold their details under <a[^>]*>Email replies/);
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

test('new replies are on top, and an open page is told when the list changes', async () => {
  const { coldMark, loadCold, syncDue } = await import('../lib/cold.js');
  const person = { name: 'Old', company: '', campaign_id: '', status: 'new', updated: at(1), contacted: '', positive: '' };
  await db.insertCold({ ...person, email: 'older@list.test', replied: at(300) });
  const before = JSON.parse(await open('?view=cold&format=fresh'));
  await db.insertCold({ ...person, name: 'New', email: 'newest@list.test', replied: at(0.01) });
  const list = (await loadCold()).map((l) => l.email);
  assert.ok(list.indexOf('newest@list.test') < list.indexOf('older@list.test'));
  const after = JSON.parse(await open('?view=cold&format=fresh'));
  assert.notEqual(after.mark, before.mark);
  assert.equal(after.mark, coldMark(await loadCold()));
  assert.match(await open('?view=cold'), new RegExp(`data-fresh="${after.mark}"`));
  const waited = (await open('?view=cold&sort=waited')).split('<ul class="list')[1];
  assert.ok(waited.indexOf('lead=older') < waited.indexOf('lead=newest'));
  assert.equal(await syncDue({ synced: new Date().toISOString() }), false, 'Instantly is not asked again at once');
  assert.doesNotMatch(await open('?view=cold&format=fresh', 'x=1'), /"mark"/);
});

test('a notice from Instantly brings the reply in and tells the sales team once', async () => {
  const { POST } = await import('../app/api/instantly/route.js');
  const { noticeToken } = await import('../lib/cold.js');
  const { flush } = await import('../lib/send.js');
  const sent = [];
  const before = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    if (String(url) !== 'https://mail.test/exec') return before(url, options);
    sent.push(JSON.parse(options.body));
    return Response.json({ ok: true });
  };
  Object.assign(process.env, { MAIL_WEBHOOK_URL: 'https://mail.test/exec', MAIL_SECRET: 's', NOTICE_WAIT_MS: '10' });
  const notice = (body, token = noticeToken()) => POST(new Request('http://x.test/api/instantly', { method: 'POST', body: JSON.stringify(body), headers: { authorization: `Bearer ${token}` } }));
  const settle = async () => { await new Promise((done) => { setTimeout(done, 400); }); await flush(); };
  try {
    await syncCold(); // from here on replies are announced
    await settle();
    sent.length = 0;
    assert.equal((await notice({ event_type: 'reply_received' }, 'wrong')).status, 401);

    const EMAIL = 'neha@freshlead.test';
    const wrote = new Date().toISOString();
    fake.mails.push({ id: 'n0', lead: EMAIL, ue_type: 1, timestamp_email: at(5), from_address_email: 'tanya@ikf-mail.test', body: { text: 'Hi' } },
      { id: 'n1', lead: EMAIL, ue_type: 2, timestamp_email: wrote, from_address_email: EMAIL, body: { text: 'Please <b>call</b> me' } });
    const asked = fake.asked.length;
    assert.equal((await notice({ event_type: 'reply_received', lead_email: EMAIL })).status, 200);
    await settle();
    assert.equal(fake.asked.length, asked, 'a reply from someone not marked as interested costs nothing');

    fake.leads.push(lead(EMAIL, { first_name: 'Neha', last_name: 'Rao', company_name: 'Fresh Lead', timestamp_last_reply: wrote, timestamp_last_contact: at(5), timestamp_last_interest_change: wrote }));
    await Promise.all([notice({ event_type: 'lead_interested', lead_email: EMAIL }), notice({ event_type: 'lead_interested', lead_email: EMAIL })]);
    await settle();
    assert.deepEqual(sent.map((m) => m.subject), ['New reply: Neha Rao · Fresh Lead'], 'one email, also after two notices');
    assert.equal(sent[0].to, '', 'it goes to the sales team');
    assert.match(sent[0].html, /Please &lt;b&gt;call/);
    await syncCold();
    await settle();
    assert.equal(sent.length, 1);

    // They write again, before Instantly's own times move.
    fake.mails.push({ id: 'n2', lead: EMAIL, ue_type: 2, timestamp_email: new Date().toISOString(), from_address_email: EMAIL, body: { text: 'Are you there?' } });
    await notice({ event_type: 'reply_received', lead_email: EMAIL });
    await settle();
    assert.equal(sent.length, 2);
    assert.match(sent[1].text, /Are you there/);

    // They ask us to stop: "answer them today" would be wrong advice.
    fake.mails.push({ id: 'n2b', lead: EMAIL, ue_type: 2, timestamp_email: new Date().toISOString(), from_address_email: EMAIL, body: { text: 'Please do not contact me again.' } });
    await notice({ event_type: 'reply_received', lead_email: EMAIL });
    await settle();
    assert.equal(sent.length, 2);

    // Already answered: nobody needs an alert.
    fake.mails.push({ id: 'n3', lead: EMAIL, ue_type: 2, timestamp_email: new Date(Date.now() + 1).toISOString(), from_address_email: EMAIL, body: { text: 'Ok' } },
      { id: 'n4', lead: EMAIL, ue_type: 3, timestamp_email: new Date(Date.now() + 5).toISOString(), from_address_email: 'tanya@ikf-mail.test', to_address_email_list: EMAIL, body: { text: 'Calling you now' } });
    await notice({ event_type: 'reply_received', lead_email: EMAIL });
    await settle();
    assert.equal(sent.length, 2);
    assert.match(await open('?view=cold'), /The sales team gets an email when someone new replies/);
  } finally {
    globalThis.fetch = before;
    delete process.env.MAIL_WEBHOOK_URL;
  }
});

test('one tap takes someone who was already answered off the list', async () => {
  const EMAIL = 'omar@tapdone.test';
  const wrote = new Date(Date.now() - 4 * 86_400_000).toISOString();
  fake.leads.push(lead(EMAIL, { first_name: 'Omar', last_name: 'Khan', company_name: 'Tap Done', timestamp_last_reply: wrote, timestamp_last_contact: at(200) }));
  fake.mails.push({ id: 'o1', lead: EMAIL, ue_type: 2, timestamp_email: wrote, from_address_email: EMAIL, body: { text: 'What are your charges?' } });
  await syncCold();
  let page = await open('?view=cold&show=answer&q=omar');
  assert.match(page, /aria-label="Waiting 4 days"[\s\S]*<b>Wants a price<\/b>[\s\S]*Ask what they need[\s\S]*What are your <mark>charges<\/mark>\?/);
  assert.match(page, /Last reply: <time datetime="[^"]+">\w{3}, \d{1,2} \w{3,4}, \d{1,2}:\d\d [ap]m</);
  assert.match(await open('?view=cold&show=answer&want=price'), /Omar Khan/);
  assert.doesNotMatch(await open('?view=cold&show=answer&want=colleague'), /Omar Khan/);
  const r = await send({ kind: 'cold-answered', email: EMAIL });
  assert.match(r.headers.get('location'), /show=answer&done=omar%40tapdone.test$/);
  const l = await db.getCold(EMAIL);
  assert.equal(l.status, 'contacted');
  assert.ok(l.next_call && l.owner && l.answered_at, 'a reminder is set and someone looks after it');
  page = await open('?view=cold&show=answer&q=omar');
  assert.doesNotMatch(page, /Omar Khan/);
  assert.match(await open('?view=cold&show=waiting&q=omar'), /Omar Khan/);
  assert.match(await open(`?view=cold&show=answer&done=${EMAIL}`), /Omar Khan is answered[\s\S]*Undo/);
  await send({ kind: 'cold-unanswered', email: EMAIL });
  const back = await db.getCold(EMAIL);
  assert.deepEqual([back.status, back.next_call, back.owner, back.answered_at], ['new', '', '', '']);
  assert.match(await open('?view=cold&show=answer&q=omar'), /Omar Khan/);
});

test('a long reply is shown from the sentence that says what they want', async () => {
  const EMAIL = 'lata@longmail.test';
  const text = `${'We are a family company from Pune and we make steel parts. '.repeat(4)}<b>Please</b> send your quotation for a new website. ${'We are open all week. '.repeat(20)}`;
  fake.leads.push(lead(EMAIL, { first_name: 'Lata', last_name: 'More', timestamp_last_reply: at(1), timestamp_last_contact: at(200) }));
  fake.mails.push({ id: 'lm1', lead: EMAIL, ue_type: 2, timestamp_email: at(1), from_address_email: EMAIL, body: { text } });
  await syncCold();
  const page = await open('?view=cold&show=answer&q=lata');
  assert.match(page, /<p>“…&lt;b&gt;Please&lt;\/b&gt; send your <mark>quotation<\/mark> for a new website\.[^<]*…”<\/p>/);
  assert.match(page, /aria-label="(New today|Waiting 1 day)"/);
});

test('the filters only offer what makes a difference', async () => {
  const picks = (html) => html.match(/<div class="stack picks">[\s\S]*?<\/details>/)[0];
  let page = await open('?view=cold&show=answer');
  assert.match(picks(page), /Anything[\s\S]*All services[\s\S]*Any time[\s\S]*<option value="urgent" selected>Newest first/);
  assert.doesNotMatch(picks(page), /campaign|Newest reply first/i);
  assert.doesNotMatch(page, /Clear the search/);
  page = await open('?view=cold&show=every&service=Website&want=price');
  assert.match(page, /<option value="price" selected>/, 'the other choices stay');
  assert.match(page, /class="on"[\s\S]*in this list[\s\S]*Clear the search and filter/);
});

test('the newest reply is on top, also in Everyone', async () => {
  for (const show of ['answer', 'every']) {
    const times = [...(await open(`?view=cold&show=${show}`)).matchAll(/<time datetime="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(times.length > 1);
    assert.deepEqual(times, [...times].sort().reverse(), show);
  }
});

test('only real replies to our own inboxes come in, never warm-up emails', async () => {
  const positive = { timestamp_last_reply: at(2), timestamp_last_contact: at(3), timestamp_last_interest_change: at(2) };
  fake.leads.push(lead('warm@pool.test', { ...positive, campaign: null }), lead('tanya@ikf-mail.test', positive), lead('else@where.test', { ...positive, last_contacted_from: 'someone@other-mail.test' }),
    lead('real@buyer.test', { ...positive, last_contacted_from: 'Tanya@ikf-mail.test' }));
  const mail = (id, eaccount, text, hours) => ({ id, lead: 'real@buyer.test', eaccount, ue_type: 2, timestamp_email: at(hours), from_address_email: 'real@buyer.test', subject: 'Re: Hello', body: { text } });
  fake.mails.push(mail('w1', 'tanya@ikf-mail.test', 'Please send a price', 2), mail('w2', 'someone@other-mail.test', 'Warm-up words', 1));
  await syncCold();
  for (const email of ['warm@pool.test', 'tanya@ikf-mail.test', 'else@where.test']) assert.equal(await db.getCold(email), undefined, email);
  const real = await db.getCold('real@buyer.test');
  assert.equal(real.reply_text, 'Please send a price');
  assert.doesNotMatch(real.thread, /Warm-up words/);
  // Without the permission to read the inboxes, the remembered list still counts.
  fake.inboxes = null;
  const state = await syncCold();
  assert.deepEqual([state.error, state.inboxes], ['', ['tanya@ikf-mail.test']]);
  assert.equal(await db.getCold('else@where.test'), undefined);
});
