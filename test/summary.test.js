// The email and the WhatsApp message with the summary report, from the page of a person to the mailbox.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { startMailbox } from './mailbox.js';
import { answer, sample, speed } from './samples.js';

registerHooks({ resolve: (name, context, next) => next(name === 'next/server' ? 'next/server.js' : name, context) });
for (const key of ['SUPABASE_DB_URL', 'POSTGRES_URL', 'DATABASE_URL', 'TURSO_DATABASE_URL', 'SHEET_WEBHOOK_URL', 'MAIL_WEBHOOK_URL', 'INSTANTLY_API_KEY', 'PAGESPEED_API_KEY']) delete process.env[key];
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dpdp-summary-'));
Object.assign(process.env, { GOOGLE_CLIENT_ID: 'client-1', GOOGLE_CLIENT_SECRET: 'secret-1', ADMIN_EMAILS: 'owner@ikf.test, @team.test', ALLOW_PRIVATE_HOSTS: '127.0.0.1:4041' });

const admin = await import('../app/admin/route.js');
const google = await import('../app/api/auth/google/route.js');
const db = await import('../lib/db.js');
const { closeBrowser } = await import('../lib/browser.js');
const { forgetSetting, keepSetting, lock } = await import('../lib/settings.js');
const { draftFor } = await import('../lib/summary-email.js');
const { whatsappText } = await import('../lib/messages.js');
const box = await startMailbox(4041, { user: 'sales@ikf.test', password: 'pass' });
after(async () => { box.close(); await closeBrowser(); });

let identity;
let script = () => Response.json({ ok: true, version: 4 });
const toScript = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  if (String(url) === 'https://mail.test/') { toScript.push(JSON.parse(options.body)); return script(toScript.at(-1)); }
  if (String(url).startsWith('https://www.googleapis.com/pagespeedonline')) return Response.json(answer(0.5, 1));
  if (String(url).startsWith('https://oauth2.googleapis.com/')) return Response.json({ id_token: `x.${Buffer.from(JSON.stringify(identity)).toString('base64url')}.x` });
  return realFetch(url, options);
};
async function signIn(email, hd) {
  const ask = (query, cookie) => google.GET(new Request(`http://x.test/api/auth/google${query}`, { headers: { host: 'x.test', ...(cookie && { cookie }) } }));
  const start = await ask('?next=/admin');
  const to = new URL(start.headers.get('location'));
  identity = { iss: 'https://accounts.google.com', aud: 'client-1', exp: Date.now() / 1000 + 60, nonce: to.searchParams.get('nonce'), email_verified: true, name: 'Priya Rao', email, hd };
  return (await ask(`?code=1&state=${to.searchParams.get('state')}`, start.headers.get('set-cookie').split(';')[0])).headers.getSetCookie()[0]?.split(';')[0];
}
const owner = await signIn('owner@ikf.test');
const member = await signIn('kiran@team.test', 'team.test');
const see = async (query, cookie = member) => (await admin.GET(new Request(`http://x.test/admin${query}`, { headers: { host: 'x.test', cookie } }))).text();
const send = (body, cookie = member) => admin.POST(new Request('http://x.test/admin', { method: 'POST', body: new URLSearchParams(body), headers: { host: 'x.test', origin: 'http://x.test', cookie } }));
const plain = (text) => text.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
// The form as the browser would send it.
const formOf = (html) => {
  const [form] = html.match(/<form[^>]*data-letter>[\s\S]*?<\/form>/);
  const fields = Object.fromEntries([...form.matchAll(/<input[^>]*>/g)].map(([tag]) => [/name="([^"]*)"/.exec(tag)[1], plain(/value="([^"]*)"/.exec(tag)?.[1] || '')]));
  return { ...fields, body: plain(/<textarea[^>]*>([\s\S]*?)<\/textarea>/.exec(form)[1]) };
};
const received = (mail) => mail.raw.replace(/=\n/g, '');
const useMailbox = () => keepSetting('send:dpdp', { method: 'smtp', address: 'sales@ikf.test', name: 'IKF', host: '127.0.0.1', port: 4041, user: 'sales@ikf.test', secret: lock('pass') }, 'test');

const scanId = await db.saveScan({ ...sample, finalUrl: 'https://shop.example/' });
const { id: leadId } = await db.saveLead({ scanId, name: 'Asha Kulkarni', email: 'asha@shop.example', phone: '+91 90000 00001', marketing: false, url: 'https://shop.example/', result: sample, kind: 'report' });
await db.saveSpeed('shop.example', speed);
await db.addContact({ host: 'found.example', name: 'Ravi', role: '', email: 'ravi@found.example', phone: '', author: 'Priya' });

const person = { name: 'Asha Kulkarni', email: 'asha@shop.example', token: 't' };
const draft = (extra = {}) => draftFor({ person, host: 'shop.example', result: sample, user: 'Priya Rao', all: {}, ...extra });

test('the email is filled in, with nothing left open', () => {
  const d = draft();
  assert.match(d.body, /^Dear Asha Kulkarni,\n\n/);
  assert.match(d.body, /\n\nYours sincerely,\nPriya Rao\nI Knowledge Factory Pvt\. Ltd\.$/);
  assert.match(d.body, /13 May 2027/);
  assert.ok(d.subject.includes('shop.example') && !/[{}]|undefined/.test(d.subject + d.body));
  assert.match(draft({ person: { ...person, name: 'Front desk' } }).body, /^Dear Sir or Madam,/);
});

test('people who never asked us are not thanked for asking, and no report is promised where there is none', () => {
  const found = { name: 'Ravi', email: 'r@x.test' };
  assert.doesNotMatch(draft({ person: found }).body, /Thank you|your request/i);
  assert.match(draft({ person: found }).body, /attached/);
  for (const p of [found, person]) assert.doesNotMatch(draft({ person: p, result: null }).body, /attached|ready/);
  assert.match(draft({ result: null }).body, /could not open it/);
});

test('the WhatsApp message says only what we know', () => {
  const say = (extra) => whatsappText({ person, host: 'shop.example', result: sample, speed, user: 'Priya Rao', ...extra });
  assert.match(say(), /^Hello Asha Kulkarni, this is Priya Rao from IKF\.\n\nThank you for requesting a DPDP review of shop\.example\. Your summary report is ready\.\n\n• DPDP score: \d+ out of 100, with \d+ privacy gaps to fix\n• Mobile speed: 38 out of 100\n• Built with: WordPress, /);
  assert.doesNotMatch(say({ speed: null }), /speed/i);
  assert.doesNotMatch(say({ result: { ...sample, tech: undefined } }), /Built with/);
  assert.doesNotMatch(say({ person: { name: 'Ravi' } }), /Thank you/);
  assert.doesNotMatch(say({ result: null }), /ready|score/);
});

test('one card replaces the old messages, filled in for the person', async () => {
  await useMailbox();
  const html = await see('?site=shop.example');
  const f = formOf(html);
  assert.deepEqual([f.to, f.person], ['asha@shop.example', `lead-${leadId}`]);
  assert.equal(f.subject, 'Your DPDP Summary Report Is Ready: shop.example');
  assert.match(f.body, /Priya Rao/);
  assert.doesNotMatch(html, /After a missed call|Follow-up<\/h3>/);
  assert.equal(html.match(/>Summary PDF</g).length, 1, 'in Summary');
  assert.equal(html.match(/>Detailed PDF</g).length, 1, 'in Detailed');
  assert.match(html, /https:\/\/wa\.me\/919000000001\?text=Hello%20Asha/);
  assert.match(html, /id="whatsapp"[\s\S]*name="to" type="tel" value="[^"]*90000 ?00001"[\s\S]*data-send href="https:\/\/wa\.me\/919000000001[\s\S]*Send WhatsApp/);
  assert.doesNotMatch(html, /name="from"/, 'WhatsApp uses the number that is signed in');
  assert.doesNotMatch(html, /Change the words for everyone/, 'only an owner can');
  // One button for the email. It opens Gmail, in the account of the person who is signed in.
  assert.match(html, /<div class="actions"><a class="btn" data-gmail[^>]*href="https:\/\/mail\.google\.com\/mail\/\?authuser=kiran%40team\.test&amp;view=cm&amp;fs=1&amp;to=asha%40shop\.example&amp;su=Your%20DPDP[^"]*&amp;body=Dear%20Asha%20Kulkarni%2C%0D%0A[^"]*">Open in my email app<\/a><\/div>/);
  assert.doesNotMatch(html, /Send (email|again) with PDF|mailto:asha/);
  assert.doesNotMatch(html, /Which email|Where to begin|1\. Report ready/, 'one email, no choice of versions');
});

test('Send sends one email with the PDF, also after a double tap', async () => {
  const f = formOf(await see('?site=shop.example'));
  const body = { ...f, body: `${f.body}\n<b>P.S.</b>` };
  const answers = await Promise.all([send(body), send(body)]);
  assert.deepEqual(answers.map((r) => r.headers.get('location').match(/ok=([\w-]+)/)[1]).sort(), ['summary-sent', 'summary-twice']);
  assert.equal(box.received.length, 1);
  const raw = received(box.received[0]);
  assert.match(raw, /filename="?dpdp-summary-shop\.example\.pdf/);
  assert.ok(raw.includes(Buffer.from('%PDF-').toString('base64').slice(0, 6)));
  assert.match(raw, /&lt;b&gt;P\.S/, 'what is typed stays text');
  assert.doesNotMatch(raw.slice(raw.indexOf('<!doctype html>')), /<b>P\.S/);
  const html = await see('?site=shop.example');
  assert.match(html, /class="sent">.*Sent on/);
  assert.match(html, /Email sent to asha@shop\.example/);
  assert.equal((await send({ ...formOf(html) })).status, 303, 'it can be sent again on purpose');
  assert.equal(box.received.length, 2);
});

test('a wrong form is shown again with what was typed, and nothing goes out', async () => {
  const before = box.received.length;
  const f = formOf(await see('?site=shop.example'));
  for (const [change, why] of [[{ to: 'a@b.test, c@d.test' }, /one valid email/], [{ body: '' }, /Fill in/], [{ body: 'Dear {name}' }, /Replace \{name\}/]]) {
    const response = await send({ ...f, subject: 'My own subject', ...change });
    assert.equal(response.status, 422);
    const html = await response.text();
    assert.match(html, why);
    assert.equal(formOf(html).subject, 'My own subject');
    assert.notEqual(formOf(html).draft, f.draft);
  }
  assert.equal((await send({ ...f, person: 'lead-999' })).status, 404);
  assert.equal(box.received.length, before);
});

test('someone the team added: no address in the record, but the page knows it was sent', async () => {
  await db.saveScan({ ...sample, finalUrl: 'https://found.example/' });
  const f = formOf(await see('?site=found.example'));
  assert.match(f.body, /^Dear Ravi,\n\nWe checked found\.example/);
  assert.equal((await send(f)).status, 303);
  const html = await see('?site=found.example');
  assert.match(html, /Summary report sent by email\./);
  assert.match(html, /class="sent">/);
  const [contact] = (await db.listContacts?.() || []).filter((c) => c.host === 'found.example');
  if (contact) {
    const [mail] = await db.mailsForContact(contact.id);
    assert.deepEqual([mail.recipient, mail.html], ['', '']);
  }
});

test('a website without a contact: the address is typed in, saved, and gets one email', async () => {
  await db.saveScan({ ...sample, finalUrl: 'https://nobody.example/' });
  const f = formOf(await see('?site=nobody.example'));
  assert.deepEqual([f.to, f.person], ['', 'new']);
  const contacts = async () => (await db.listContacts()).filter((c) => c.host === 'nobody.example');
  const before = box.received.length;
  assert.equal((await send(f)).status, 422, 'an address is needed');
  assert.equal((await contacts()).length, 0);
  const typed = { ...f, to: 'office@nobody.example' };
  const answers = await Promise.all([send(typed), send(typed)]);
  assert.deepEqual(answers.map((r) => r.headers.get('location').match(/ok=([\w-]+)/)[1]).sort(), ['summary-sent', 'summary-twice']);
  assert.match((await send(typed)).headers.get('location'), /summary-twice/, 'also from a page that was still open');
  assert.equal(box.received.length, before + 1);
  assert.deepEqual((await contacts()).map((c) => [c.name, c.email]), [['Front desk', 'office@nobody.example']]);
  const html = await see('?site=nobody.example');
  assert.match(html, /class="sent">/);
  assert.equal(formOf(html).to, 'office@nobody.example');
});

test('the Google script: an old one is refused, the new one gets the PDF', async () => {
  await forgetSetting('send:dpdp');
  Object.assign(process.env, { MAIL_WEBHOOK_URL: 'https://mail.test/', MAIL_SECRET: 's' });
  try {
    for (const old of [{ ok: true, version: 3 }, { ok: true }]) {
      script = () => Response.json(old);
      const response = await send(formOf(await see('?site=shop.example')));
      assert.equal(response.status, 422);
      assert.match(await response.text(), /cannot attach the PDF yet, so nothing was sent/);
    }
    assert.ok(toScript.every((m) => m.type === 'ping'), 'no email without its PDF');
    script = () => Response.json({ ok: true, version: 4 });
    assert.equal((await send(formOf(await see('?site=shop.example')))).status, 303);
    const mail = toScript.at(-1);
    assert.equal(Buffer.from(mail.attachment.data, 'base64').subarray(0, 5).toString(), '%PDF-');
    assert.equal(mail.name, 'I Knowledge Factory Pvt. Ltd.');
    script = (m) => { if (m.type === 'ping') return Response.json({ ok: true, version: 4 }); throw new DOMException('late', 'TimeoutError'); };
    assert.match(await (await send(formOf(await see('?site=shop.example')))).text(), /could not confirm that the email went out/);
    script = (m) => Response.json(m.type === 'ping' ? { ok: true, version: 4 } : { ok: false, error: 'Daily email limit reached' });
    assert.match(await (await send(formOf(await see('?site=shop.example')))).text(), /could not be sent/);
  } finally { delete process.env.MAIL_WEBHOOK_URL; delete process.env.MAIL_SECRET; }
  const off = await see('?site=shop.example');
  assert.match(off, /data-gmail/, 'Gmail also works while emails are off');
  assert.equal((await send(formOf(off))).status, 422);
});

test('the speed can be tested from the page', async () => {
  assert.match(await (await send({ kind: 'speed-test', host: 'shop.example' })).text(), /not set up yet/);
  process.env.PAGESPEED_API_KEY = 'k';
  try {
    assert.equal((await send({ kind: 'speed-test', host: 'shop.example' })).status, 303);
    assert.match(await see('?site=shop.example'), /Phone <b>50<\/b>, computer <b>50<\/b>/);
  } finally { delete process.env.PAGESPEED_API_KEY; }
});

test('owners change the words, and can go back to ours', async () => {
  const words = { kind: 'settings-summary', id: 'summary', subject: 'Report for {website}', body: 'Dear {name},\n\nHello.\n\n{sender}' };
  assert.equal((await send(words)).status, 403, 'only owners');
  assert.match(await (await send({ ...words, body: 'Dear {nam}' }, owner)).text(), /do not know \{nam\}/);
  assert.equal((await send(words, owner)).status, 303);
  const f = formOf(await see('?site=shop.example'));
  assert.deepEqual([f.subject, f.body], ['Report for shop.example', 'Dear Asha Kulkarni,\n\nHello.\n\nPriya Rao']);
  assert.match((await (await send({ ...words, kind: 'settings-preview' }, owner)).json()).subject, /example\.com/);
  assert.equal((await send({ ...words, kind: 'settings-summary-original' }, owner)).status, 303);
  assert.equal(formOf(await see('?site=shop.example')).subject, 'Your DPDP Summary Report Is Ready: shop.example');
  assert.doesNotMatch(await see('?view=settings&edit=summary', owner), /Versions|used first/i);
  assert.match(await see('?site=shop.example', owner), /edit=summary">Change the words for everyone/);

  // The email for websites the team audited has words of its own.
  assert.equal((await send({ ...words, id: 'checked' }, owner)).status, 303);
  assert.equal(formOf(await see('?site=found.example')).subject, 'Report for found.example');
  assert.equal(formOf(await see('?site=shop.example')).subject, 'Your DPDP Summary Report Is Ready: shop.example', 'the other one stays');
  assert.match(await see('?view=settings&edit=checked', owner), /Hello\.[\s\S]*Changed /);
  assert.equal((await send({ ...words, id: 'checked', kind: 'settings-summary-original' }, owner)).status, 303);
  assert.equal(formOf(await see('?site=found.example')).subject, 'DPDP Summary Report: found.example');
});

test('owners change the WhatsApp message too, and it is filled in every time', async () => {
  const chatOf = (html) => plain(/<textarea id="wa-text"[^>]*>([\s\S]*?)<\/textarea>/.exec(html)[1]);
  const words = { kind: 'settings-summary', id: 'whatsapp', body: 'Hi {name}, {sender} here about {website}.\n\n{results}\n\n*Call me*' };
  const ours = chatOf(await see('?site=shop.example'));
  const found = chatOf(await see('?site=found.example'));
  assert.equal((await send(words)).status, 403, 'only owners');
  assert.match(await (await send({ ...words, body: 'Hi {nam}' }, owner)).text(), /do not know \{nam\} in this message/);
  assert.match(await (await send({ ...words, body: '' }, owner)).text(), /Fill in the message\./);
  assert.equal((await send(words, owner)).status, 303);
  const html = await see('?site=shop.example');
  assert.match(chatOf(html), /^Hi Asha Kulkarni, Priya Rao here about shop\.example\.\n\n• DPDP score: [\s\S]*\n\n\*Call me\*$/);
  assert.match(html, /wa\.me\/919000000001\?text=Hi%20Asha/, 'the link has the same words');
  assert.equal(chatOf(await see('?site=found.example')), found, 'the other message stays');
  const say = (extra) => whatsappText({ person, host: 'shop.example', result: { ...sample, score: null, tech: undefined }, user: 'Priya Rao', all: { whatsapp: words }, ...extra });
  assert.equal(say(), 'Hi Asha Kulkarni, Priya Rao here about shop.example.\n\n*Call me*', 'no data leaves no gap');
  assert.match(say({ person: { ...person, name: 'Front desk' } }), /^Hi, Priya Rao here/);

  const list = await see('?view=settings', owner);
  assert.match(list, /<h2>WhatsApp templates<\/h2>[\s\S]*edit=whatsapp"[\s\S]*Changed [\s\S]*edit=whatsapp-checked"/);
  assert.doesNotMatch(await see('?view=settings&of=emails', owner), /WhatsApp templates/);
  const page = await see('?view=settings&edit=whatsapp', owner);
  assert.match(page, /\{results\}[\s\S]*Use our original words/);
  assert.doesNotMatch(page, /name="subject"|data-subject/);
  assert.match((await (await send({ ...words, kind: 'settings-preview' }, owner)).json()).html, /Hi Asha Kulkarni[\s\S]*<b>Call me<\/b>/);
  assert.match(await see('?site=shop.example', owner), /edit=whatsapp">Change the words for everyone/);
  assert.equal((await send({ ...words, kind: 'settings-summary-original' }, owner)).status, 303);
  assert.equal(chatOf(await see('?site=shop.example')), ours);
});
