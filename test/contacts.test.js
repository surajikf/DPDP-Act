import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { companyPhone, contactsFrom, findContacts, mainSite, sharedEmail } from '../lib/contacts.js';
import { messagesFor, openingLine } from '../lib/messages.js';
import { closeBrowser } from '../lib/browser.js';
import { startFixture } from './fixture.js';

after(closeBrowser);

test('only shared mailboxes are used, never the address of a person', () => {
  assert.equal(sharedEmail('Info@Shop.test'), 'info@shop.test');
  for (const no of ['ravi.shah@shop.test', 'ravi@shop.test', 'info@example.com', 'info@2x.png', 'noreply@shop.test', 'careers@shop.test', '<b>@x.test', '']) assert.equal(sharedEmail(no), '', no);
});

test('phone numbers are made ready to call', () => {
  assert.equal(companyPhone('+91-98765 01234'), '+91 98765 01234');
  assert.equal(companyPhone('09876501234'), '+91 98765 01234');
  assert.equal(companyPhone('020-2567 4321'), '020-2567 4321');
  for (const no of ['12345', '9999999999', '1234567890', '', 'call us']) assert.equal(companyPhone(no), '', no);
});

test('other numbers on a page are not taken for phone numbers', () => {
  const text = 'GST 27ABCDE1234F1Z5 CIN U72200MH2000PTC123456 Order 98765012345678 Price 9,87,650 Since 2001-2026 Pin 411 004 Mobile 98765 01234 Office (020) 2567 4321';
  const { phones } = contactsFrom([{ url: 'https://shop.test/', tels: [], mails: [], text }], 'shop.test');
  assert.deepEqual(phones.map((p) => p.value), ['+91 98765 01234', '(020) 2567 4321']);
});

test('the best are first: numbers made to be tapped, and mailboxes of the company itself', () => {
  const found = contactsFrom([{ url: 'https://shop.test/', tels: ['+919876501234'], mails: ['info@agency.test', 'support@shop.test', 'sales@shop.test'], text: 'Call 87654 32109 or 98765 01234' }], 'shop.test');
  assert.deepEqual(found.phones.map((p) => p.value), ['+91 98765 01234', '+91 87654 32109']);
  assert.deepEqual(found.emails.map((p) => p.value), ['sales@shop.test', 'support@shop.test', 'info@agency.test']);
});

test('the main website of a company, but never of a website builder', () => {
  assert.equal(mainSite('services.shop.com'), 'shop.com');
  assert.equal(mainSite('www.shop.co.in'), 'shop.co.in');
  assert.equal(mainSite('shop.vercel.app'), 'shop.vercel.app');
  assert.equal(mainSite('127.0.0.1'), '127.0.0.1');
});

test('the search reads the home page and the contact page', async () => {
  const server = await startFixture(4023);
  process.env.ALLOW_PRIVATE_HOSTS = '127.0.0.1:4023';
  try {
    const found = await findContacts('http://127.0.0.1:4023/');
    assert.equal(found.opened, true);
    assert.deepEqual(found.phones.map((p) => p.value), ['+91 98765 01234', '020-2567 4321']);
    assert.deepEqual(found.emails, [{ value: 'info@sample.test', url: 'http://127.0.0.1:4023/contact' }]);
  } finally {
    delete process.env.ALLOW_PRIVATE_HOSTS;
    server.close();
  }
  assert.deepEqual(await findContacts('http://127.0.0.1:4023/'), { opened: false, phones: [], emails: [] }, 'private addresses stay closed');
});

test('nobody is greeted as “Front desk”', () => {
  const site = { host: 'shop.test', score: 40, status: 'new' };
  const person = { name: 'Front desk', phone: '+91 98765 01234' };
  assert.match(openingLine({ site, person, user: 'Priya' }), /^Hello, this is Priya.*Who looks after your website/);
  assert.ok(messagesFor({ site, person, user: 'Priya' }).every((m) => m.text.startsWith('Hello, this is Priya')));
});
