import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// Runs the real Apps Script file against tiny stand-ins for Google's services.
test('the email script sends once, alerts the owner by default and refuses bad input', () => {
  const mails = [];
  const cache = new Map();
  const context = {
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k === 'SHEET_SECRET' ? 'test-secret' : null) }) },
    MailApp: { getRemainingDailyQuota: () => 100, sendEmail: (to, subject, text, options) => mails.push({ to, subject, text, options }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache.get(k) || null, put: (k, v) => cache.set(k, v) }) },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'owner@ikf.test' }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ setMimeType: () => JSON.parse(t) }) },
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(new URL('../email-script/Code.gs', import.meta.url), 'utf8'), context);
  const post = (body) => context.doPost({ postData: { contents: JSON.stringify({ secret: 'test-secret', type: 'mail', ...body }) } });
  assert.equal(post({ mailId: 'm1', to: 'asha@example.in', subject: 'Hi', html: '<p>x</p>', text: 'x', replyTo: 'sales@ikf.test' }).ok, true);
  assert.equal(post({ mailId: 'm1', to: 'asha@example.in', subject: 'Hi', text: 'x' }).duplicate, true);
  post({ mailId: 'm2', to: '', subject: 'Hot lead', text: 'x' });
  assert.equal(post({ mailId: 'm3', to: 'not an email', subject: 'x', text: 'x' }).ok, false);
  assert.equal(post({ secret: 'wrong', to: 'a@b.in', subject: 'x', text: 'x' }).ok, false);
  assert.equal(post({ type: 'lead', row: {} }).error, 'Unknown type', 'nothing is written to a sheet');
  assert.deepEqual(mails.map((m) => m.to), ['asha@example.in', 'owner@ikf.test']);
  assert.equal(mails[0].options.replyTo, 'sales@ikf.test');
  assert.equal(post({ type: 'ping' }).version, 3);
});
