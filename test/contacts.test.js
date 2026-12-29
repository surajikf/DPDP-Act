import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openingLine, whatsappText } from '../lib/messages.js';

test('nobody is greeted as “Front desk”', () => {
  const site = { host: 'shop.test', score: 40, status: 'new' };
  const person = { name: 'Front desk', phone: '+91 98765 01234' };
  assert.match(openingLine({ site, person, user: 'Priya' }), /^Hello, this is Priya.*Who looks after your website/);
  assert.match(whatsappText({ person, host: site.host, user: 'Priya' }), /^Hello, this is Priya/);
});
