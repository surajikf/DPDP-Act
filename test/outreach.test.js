// The cold email audit: understanding a company from its website, choosing companies, finding the right person,
// and showing only what may be shown. All people and websites here are made up.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import dns from 'node:dns';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

for (const key of ['SUPABASE_DB_URL', 'POSTGRES_URL', 'DATABASE_URL', 'TURSO_DATABASE_URL', 'CLIENT_IP_HEADER']) delete process.env[key];
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dpdp-cold-'));
process.env.ALLOW_PRIVATE_HOSTS = 'guarded.test:4061,unclear.test:4061';
const realLookup = dns.lookup;
dns.lookup = (host, ...rest) => realLookup(/^(guarded|unclear)\.test$/.test(host) ? '127.0.0.1' : host, ...rest);

const { SECTORS, buyersOf, offerOf, sectorOf } = await import('../lib/outreach/sectors.js');
const { firstName, honourOf, nameOf, peopleIn, pickPerson, staffIn } = await import('../lib/outreach/people.js');
const { emailsFor, followUps } = await import('../lib/outreach/emails.js');
const { companyName, lineUp, shortlist, similarTo, stoppedBy, stoppedByError, suggest } = await import('../lib/outreach/engine.js');
const { knownClients } = await import('../lib/outreach/known.js');
const { COMPANIES, NO_NAMES } = await import('../lib/outreach/companies.js');
const { listVisits } = await import('../lib/db.js');
const site = await import('../app/api/outreach/route.js');
const people = await import('../app/api/outreach/people/route.js');
const { closeBrowser } = await import('../lib/browser.js');

const server = http.createServer((request, response) => {
  if (request.headers.host.startsWith('guarded')) { response.writeHead(403, { 'Content-Type': 'text/html' }); response.end('<title>Just a moment...</title>'); return; }
  response.writeHead(200, { 'Content-Type': 'text/html' });
  response.end(`<title>Quillmoor</title><p>${'We write about birds and the weather in the hills. '.repeat(20)}</p>`);
});
await new Promise((done) => { server.listen(4061, '127.0.0.1', done); });
after(async () => { server.closeAllConnections(); server.close(); await closeBrowser(); });

const post = (route, body, ip = '10.0.0.1') => route.POST(new Request('http://x.test/api', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-forwarded-for': ip }, body: JSON.stringify(body) }));
const events = async (response) => (await response.text()).trim().split('\n').map((line) => JSON.parse(line));

test('the field of a company is read from its own words', () => {
  const agency = { title: 'Brightleaf | Digital marketing and branding agency', description: '', text: 'Branding. SEO. Social media. Website design for growing brands. Performance marketing.' };
  assert.equal(sectorOf(agency).id, 'agency');
  assert.equal(sectorOf({ title: 'Kestrel Pumps', text: 'Manufacturer of pumps and valves. Industrial pumps. ISO 9001 certified manufacturing. Fabrication.' }).id, 'manufacturing');
  assert.equal(sectorOf({ title: 'Quillmoor', text: 'We write about birds.' }).id, '', 'nothing is guessed without signs');
  assert.match(offerOf('agency', agency.text), /branding/);
});

test('each field has buyers, roles and an offer', () => {
  for (const [id, sector] of Object.entries(SECTORS)) {
    assert.ok(sector.buyers.every((b) => SECTORS[b]), id);
    assert.ok(offerOf(id, ''), id);
    assert.ok(buyersOf(id, ['']).length >= 3, id);
  }
});

test('the company name comes from the website and fits its address', () => {
  assert.equal(companyName({ title: 'Best pumps in India | Kestrel Pumps' }, 'kestrelpumps.com'), 'Kestrel Pumps');
  assert.equal(companyName({ title: 'Home' }, 'brightleaf.in'), 'Brightleaf');
});

test('the company list is clean', () => {
  assert.ok(COMPANIES.length >= 150);
  assert.equal(new Set(COMPANIES.map((c) => c.domain)).size, COMPANIES.length, 'no company twice');
  for (const c of COMPANIES) {
    assert.ok(SECTORS[c.sector] && c.name && c.city && /^[a-z0-9.-]+\.[a-z]+$/.test(c.domain), c.domain);
    if (c.team) assert.match(c.team, /^https?:\/\//);
  }
});

test('every field gets 20 companies, near ones first, never the visitor itself', () => {
  for (const id of Object.keys(SECTORS)) {
    const list = shortlist({ buyers: buyersOf(id, ['']), city: 'Pune' });
    assert.equal(list.length, 20, id);
    assert.equal(new Set(list.map((c) => c.id)).size, 20);
    assert.ok(similarTo(id, 'Pune').length >= 3, id);
  }
  const all = shortlist({ buyers: ['manufacturing'], city: 'Pune' });
  assert.equal(all[0].city, 'Pune');
  assert.ok(!shortlist({ buyers: ['manufacturing'], city: 'Pune', host: all[0].domain }).some((c) => c.domain === all[0].domain));
});

test('the clients a company shows on its website are recognised', () => {
  const [a, b, c, d] = ['Blue Star', 'Titan', 'Finolex Cables', 'Thermax'].map((name) => COMPANIES.find((x) => x.name === name).domain);
  assert.deepEqual(knownClients([{ text: 'We work with Blue Star and others.' }]), [a], 'a full name in the text');
  assert.deepEqual(knownClients([{ text: 'A titan of the industry. Titan speed.' }]), [], 'one word in the text can mean anything');
  assert.deepEqual(knownClients([{ text: 'Titan', clients: true }]), [b], 'on a page about clients it is a client');
  assert.deepEqual(knownClients([{ text: '', marks: ['finolex-cables-logo.png'] }]), [c], 'the name of a logo');
  assert.deepEqual(knownClients([{ text: '', marks: ['FinolexCables-1.jpg'] }]), [c]);
  assert.deepEqual(knownClients([{ text: '', marks: ['Group 41.png', 'image.jpg', 'Pride.jpg', 'team-photo.jpg', 'India map'] }]), [], 'half a name or a common word is not a match');
  assert.deepEqual(knownClients([{ text: '', links: [{ href: `https://www.${d}/x` }] }]), [d], 'a link to its website');
  assert.deepEqual(knownClients([{ text: 'Blue Star' }], a), [], 'never the visitor itself');
  assert.ok(buyersOf('agency', [''], ['auto', 'auto']).includes('auto'), 'fields of real clients count');
});

test('a returning website sees every new company first, then the earliest ones again, and never its own client', async () => {
  const ask = { host: 'kestrelpumps.test', city: 'Pune', buyers: buyersOf('agency', ['']) };
  const own = shortlist(ask)[0].id;
  const total = COMPANIES.filter((c) => !NO_NAMES.has(c.domain) && ask.buyers.includes(c.sector)).length - 1;
  const seen = [];
  for (let i = 0; i < 12; i += 1) {
    const ids = (await suggest({ ...ask, clients: [own] })).companies.map((c) => c.id);
    assert.equal(ids.length, Math.min(20, total), 'the list is never empty or short');
    assert.equal(new Set(ids).size, ids.length, 'no company twice in one list');
    seen.push(...ids);
  }
  assert.ok(!seen.includes(own));
  assert.equal(new Set(seen.slice(0, total)).size, total, 'every company is offered once before any comes back');
  assert.deepEqual(seen.slice(total, total * 2), seen.slice(0, total), 'then in the same order, the earliest first');
});

test('correcting the field does not use up companies, and two websites get different lists', async () => {
  const buyers = buyersOf('agency', ['']);
  const one = (await suggest({ host: 'one.test', city: '', buyers })).companies.map((c) => c.id);
  assert.deepEqual((await suggest({ host: 'one.test', city: '', buyers, before: one })).companies.map((c) => c.id), one);
  assert.notDeepEqual((await suggest({ host: 'two.test', city: '', buyers })).companies.map((c) => c.id), one);
});

test('people are read from a leaders page, and customers are not mistaken for staff', () => {
  const page = 'Our Leaders\nAsha Kulkarni\nFounder & CEO\nMr. Rohan Deshmukh\nHead - Marketing\nMEERA IYER, Chief Technology Officer\nVikram Shah\nIndependent Director\nWhat clients say\nNeha Rao\nHR Manager, Bluefin Foods\nGoogle Analytics\nCertified Partner';
  const staff = staffIn(page, 'Kestrel Pumps');
  assert.deepEqual(staff.map((p) => p.name), ['Asha Kulkarni', 'Rohan Deshmukh', 'Meera Iyer']);
  assert.equal(pickPerson(staff, ['marketing', 'founder']).name, 'Rohan Deshmukh');
  assert.equal(pickPerson(staff, ['hr']), null, 'nobody is invented');
  assert.deepEqual(staffIn('Neha Rao\nHR Manager, Bluefin Foods', 'Kestrel Pumps'), []);
  assert.equal(nameOf('Asha R.'), '');
  assert.equal(peopleIn('Read More\nHead of Sales').length, 0);
  assert.equal(firstName('Dr. A. Asha Kulkarni'), 'Asha');
});

test('Mr., Ms. or Dr. is shown only when the website writes it', () => {
  const text = 'Leadership\nMr. Ravi Shah\nFounder & CEO\nDR ASHA RAO\nDirector\nMeera Iyer\nHead of Sales\nMs. Divya Nair\nCFO\nLater: Mr Divya Nair';
  assert.deepEqual(['Ravi Shah', 'Asha Rao', 'Meera Iyer', 'Divya Nair'].map((n) => honourOf(n, text)), ['Mr.', 'Dr.', '', '']);
  assert.equal(honourOf('Ravi Shah', 'Mr. Ravi Shahani'), '');
  assert.equal(staffIn(text, 'Quill')[0].honour, 'Mr.');
  assert.equal(lineUp([{ company: COMPANIES[0], people: [{ name: 'Ravi Shah', honour: 'Mr.', title: 'CEO', role: 'founder' }] }])[0].name, 'Mr. Ravi Shah');
});

test('the head of a parent company is not someone who works here', async () => {
  const { worksHere } = await import('../lib/outreach/people.js');
  assert.equal(worksHere('Managing Director & CEO of Quillmoor & Quillmoor Ltd.', 'Quillmoor Homes'), false);
  assert.equal(worksHere('Managing Director & CEO of Quillmoor Homes Limited', 'Quillmoor Homes'), true);
  assert.equal(worksHere('Managing Director & CEO', 'Quillmoor Homes'), true);
});

test('the first four emails are each in their own style', () => {
  const who = ['A', 'B', 'C', 'D', 'E'].map((x, i) => ({ first: i ? '' : 'Asha', title: 'CEO', domain: `${x}.test`, company: { name: `Firm ${x}`, sector: 'food' } }));
  const emails = emailsFor({ us: 'Kestrel Pumps', offer: 'pumps and valves', people: who });
  assert.equal(emails.length, 5);
  assert.equal(new Set(emails.map((e) => e.style)).size, 4);
  assert.match(emails[0].body, /^Hello Asha,/);
  assert.match(emails[1].body, /^Hello \{first name\},/);
  for (const [i, e] of emails.entries()) assert.ok(e.body.includes(who[i].company.name) && e.body.includes('Kestrel Pumps'));
  assert.equal(followUps({ us: 'Kestrel Pumps', offer: 'pumps' }).length, 2);
});

test('there is always someone behind the form: more than four people, chosen companies first', () => {
  const [a, b, c, d, e] = COMPANIES;
  const at = (company, names, added = false) => ({ company, added, people: names.map((name) => ({ name, title: 'Founder', role: 'founder' })) });
  const brief = (list) => list.map((p) => `${p.company.name}:${p.first || p.title}`);
  // One person for each company that names somebody, then a second person. Nobody is shown as a job title only.
  const three = lineUp([at(a, ['Asha Rao', 'Ravi Shah']), at(b, []), at(c, ['Meera Iyer']), at(d, ['Divya Nair', 'Om Das', 'Tara Sen'], true)]);
  assert.deepEqual(brief(three).slice(0, 4), [`${a.name}:Asha`, `${c.name}:Meera`, `${a.name}:Ravi`, `${d.name}:Divya`]);
  assert.ok(three.every((p) => p.first && p.name));
  assert.equal(three.length, 6);
  // Five companies: all five are there, four of them in view.
  const five = lineUp([a, b, c, d, e].map((x) => at(x, ['Asha Rao'])));
  assert.equal(five.length, 5);
  // One company and one job title: the other companies we suggested join in, after the chosen one.
  assert.deepEqual(brief(lineUp([at(a, ['Asha Rao']), at(b, ['Ravi Shah'], true), at(c, [], true)])), [`${a.name}:Asha`, `${b.name}:Ravi`]);
  assert.ok(!shortlist({ buyers: Object.keys(SECTORS), most: 300 }).some((x) => NO_NAMES.has(x.id)), 'companies that name nobody are not suggested');
  assert.equal(three[0].name, 'Asha Rao');
});

test('a website is read only after the visitor says they may check it', async () => {
  const answer = await post(site, { url: 'http://unasked.test:4061/' }, '10.0.0.77');
  assert.equal(answer.status, 400);
  assert.match((await answer.json()).error, /allowed to check/);
});

test('a website that turns us away, or that says too little, leads to a question instead of a guess', async () => {
  for (const [host, kind] of [['guarded', 'robot'], ['unclear', 'unclear']]) {
    const last = (await events(await post(site, { authorised: true, url: `http://${host}.test:4061/some/page` }))).at(-1);
    assert.equal(last.type, 'done', JSON.stringify(last));
    assert.equal(last.result.blocked.kind, kind);
    assert.equal(last.result.companies, undefined);
    const [kept] = await listVisits('cold');
    assert.deepEqual([kept.id, kept.host, kept.blocked.kind], [last.result.visit, `${host}.test`, kind]);
  }
});

test('the visitor is told the real reason why we ask', async () => {
  const { whyAsked } = await import('../lib/blocked.js');
  const page = (change) => ({ title: '', text: '', links: [], frames: [], headers: {}, url: 'https://quill.test/', status: 200, ...change });
  const reason = (change) => stoppedBy(page(change));
  assert.deepEqual(reason({ status: 403, text: 'Access Denied https://errors.edgesuite.net/18.b4' }), { kind: 'guard', guard: 'Akamai' });
  assert.deepEqual(reason({ status: 403, title: 'Just a moment...', headers: { 'cf-mitigated': 'challenge' } }), { kind: 'robot', guard: 'Cloudflare' });
  assert.equal(reason({ text: 'We use cookies. Accept all' }).kind, 'cookies');
  assert.deepEqual([401, 404, 503].map((status) => reason({ status }).kind), ['private', 'missing', 'down']);
  assert.equal(reason({}).kind, 'empty');
  assert.deepEqual(['net::ERR_HTTP2_PROTOCOL_ERROR', 'net::ERR_CERT_AUTHORITY_INVALID', 'Timeout 30000ms exceeded', 'net::ERR_CONNECTION_TIMED_OUT'].map((m) => stoppedByError(new Error(m)).kind), ['closed', 'certificate', 'slow', 'slow']);
  assert.equal(reason({ text: `${'We sell pumps. '.repeat(60)} We use cookies.` }), null, 'a cookie message on a normal page stops nothing');
  assert.match(whyAsked(reason({ status: 403, text: 'errors.edgesuite.net' }), 'quill.test').why, /firewall \(Akamai\)/);
  assert.equal(companyName({}, 'qrs.test'), 'QRS');
  assert.equal(companyName({ name: 'Quill Moor | Built to last' }, 'quillmoor.test'), 'Quill Moor');
  assert.equal(companyName({}, 'quill.test'), 'Quill');
});

test('wrong requests get a plain answer', async () => {
  assert.equal((await post(site, { authorised: true, url: '' }, '10.0.0.2')).status, 400);
  assert.equal((await post(site, { url: 'x.test', sector: 'constructor' }, '10.0.0.2')).status, 400);
  assert.equal((await post(people, { companies: [COMPANIES[0].domain], roles: ['founder'], name: '', offer: '' }, '10.0.0.2')).status, 400);
  const outside = (await events(await post(people, { companies: ['guarded.test:4061', '127.0.0.1'], roles: ['founder'], name: 'Us', offer: 'pumps' }, '10.0.0.2'))).at(-1);
  assert.deepEqual(outside, { type: 'error', error: 'Choose at least one company' }, 'only companies from our own list are opened');
  let status = 200;
  for (let i = 0; i < 13; i += 1) status = (await post(site, { url: 'x.test', sector: 'nope' }, '10.0.0.3')).status;
  assert.equal(status, 429);
});
