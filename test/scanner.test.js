import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { homeUrl, isPublicIp, normaliseUrl, resolvePublic, startProxy } from '../lib/netguard.js';
import { isRobotCheck, scan } from '../lib/scanner.js';
import { closeBrowser } from '../lib/browser.js';
import { startFixture } from './fixture.js';

after(closeBrowser);

test('internal addresses are blocked', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.1.1', '172.20.0.1', '169.254.169.254', '0.0.0.0',
    '::1', '::', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', '64:ff9b::7f00:1', '2002:7f00:1::']) {
    assert.equal(isPublicIp(ip), false, ip);
  }
  assert.equal(isPublicIp('8.8.8.8'), true);
  assert.equal(isPublicIp('2606:4700:4700::1111'), true);
});

test('unsafe addresses are rejected', async () => {
  assert.throws(() => normaliseUrl('file:///etc/passwd'));
  assert.throws(() => normaliseUrl('http://user:pass@example.com'));
  assert.throws(() => normaliseUrl('intranet'));
  await assert.rejects(resolvePublic('localhost', 80));
  await assert.rejects(resolvePublic('2130706433', 80));
  await assert.rejects(resolvePublic('8.8.8.8', 22));
  await assert.rejects(scan('http://127.0.0.1/'));
});

test('proxy refuses internal targets', async () => {
  const proxy = await startProxy();
  const status = await new Promise((resolve, reject) => {
    const { port } = new URL(proxy.url);
    http.get({ host: '127.0.0.1', port, path: 'http://127.0.0.1/' }, (res) => { res.resume(); resolve(res.statusCode); }).on('error', reject);
  });
  await proxy.close();
  assert.equal(status, 403);
});

test('sample site is scanned and scored', async () => {
  process.env.ALLOW_PRIVATE_HOSTS = '127.0.0.1:4010';
  const server = await startFixture();
  try {
    const result = await scan('http://127.0.0.1:4010/');
    const status = Object.fromEntries(result.findings.map((f) => [f.id, f.status]));
    assert.equal(status['policy-exists'], 'pass');
    assert.equal(status['policy-withdraw'], 'fail');
    assert.equal(status['policy-board'], 'fail');
    assert.equal(status['trackers-before-consent'], 'fail');
    assert.equal(status['form-prechecked'], 'fail');
    assert.equal(status['form-notice'], 'fail');
    assert.equal(status['https'], 'fail');
    assert.equal(status['policy-dpdp'], 'fail');
    assert.equal(status['form-minimal'], 'pass');
    assert.equal(result.grade, 'D');
    assert.ok(result.areas.length >= 4 && result.exposure.includes('250'));
    assert.ok(result.score > 0 && result.score < 100);
  } finally {
    server.closeAllConnections();
    server.close();
    delete process.env.ALLOW_PRIVATE_HOSTS;
  }
});

test('banners in shadow roots and frames are found', async () => {
  process.env.ALLOW_PRIVATE_HOSTS = '127.0.0.1:4010';
  const server = await startFixture();
  try {
    for (const path of ['/shadow', '/framed', '/wrapped', '/beside', '/unnamed']) {
      server.front = path;
      const result = await scan('http://127.0.0.1:4010/');
      const banner = result.findings.find((f) => f.id === 'consent-banner');
      assert.equal(banner.status, 'pass', `${path}: ${banner.detail}`);
    }
  } finally {
    server.closeAllConnections();
    server.close();
    delete process.env.ALLOW_PRIVATE_HOSTS;
  }
});

test('pop-ups, hidden menus and framed forms are not cookie banners', async () => {
  process.env.ALLOW_PRIVATE_HOSTS = '127.0.0.1:4010';
  const server = await startFixture();
  try {
    for (const path of ['/popup', '/menu', '/form-frame', '/wrapped-none']) {
      server.front = path;
      const result = await scan('http://127.0.0.1:4010/');
      const banner = result.findings.find((f) => f.id === 'consent-banner');
      assert.equal(banner.status, 'na', `${path}: ${banner.detail}`);
    }
  } finally {
    server.closeAllConnections();
    server.close();
    delete process.env.ALLOW_PRIVATE_HOSTS;
  }
});

test('a pasted link to one page is checked from the home page of that website', async () => {
  for (const [typed, home] of [['https://journal.example/0000-0002?lang=en#works', 'https://journal.example/'], ['www.shop.example/a/b/', 'https://www.shop.example/'], ['http://shop.example:80/x', 'http://shop.example/'], ['shop.example', 'https://shop.example/']]) assert.equal(homeUrl(typed).href, home);
  assert.throws(() => homeUrl('intranet/page'));
  process.env.ALLOW_PRIVATE_HOSTS = '127.0.0.1:4010';
  const server = await startFixture();
  try {
    const result = await scan('http://127.0.0.1:4010/contact?from=mail#top');
    assert.equal(result.finalUrl, 'http://127.0.0.1:4010/');
    assert.equal(result.findings.find((f) => f.id === 'policy-linked').status, 'pass');
  } finally {
    server.closeAllConnections();
    server.close();
    delete process.env.ALLOW_PRIVATE_HOSTS;
  }
});

test('a robot check is waited for, and never scored as the website', async () => {
  process.env.ALLOW_PRIVATE_HOSTS = '127.0.0.1:4010,127.0.0.1:4011,127.0.0.1:4012,127.0.0.1:4013,127.0.0.1:4014';
  const others = await Promise.all([startFixture(4011, '/robot-stays'), startFixture(4012, '/guarded'), startFixture(4013, '/refused'), startFixture(4014, '/guarded-once')]);
  const server = await startFixture(4010, '/robot-passes');
  try {
    const [passed, second] = await Promise.all([
      scan('http://127.0.0.1:4010/'),
      scan('http://127.0.0.1:4014/'),
      assert.rejects(scan('http://127.0.0.1:4011/'), (error) => error.visitor && error.review && error.kind === 'robot' && error.guard === 'Imperva'),
      assert.rejects(scan('http://127.0.0.1:4012/'), (error) => error.review && error.kind === 'robot' && error.status === 403 && error.guard === 'Cloudflare'),
      assert.rejects(scan('http://127.0.0.1:4013/'), (error) => error.review && error.kind === 'http' && error.status === 403 && error.guard === ''),
    ]);
    assert.equal(passed.findings.find((f) => f.id === 'policy-linked').status, 'pass', 'the real page is read');
    assert.equal(second.findings.find((f) => f.id === 'policy-linked').status, 'pass', 'let in on the second visit');
  } finally {
    for (const s of others) { s.closeAllConnections(); s.close(); }
    server.closeAllConnections();
    server.close();
    delete process.env.ALLOW_PRIVATE_HOSTS;
  }
  const page = { url: 'https://shop.example/', title: 'Shop', text: 'x'.repeat(2000), links: Array(20), frames: ['https://shop.example/_Incapsula_Resource?x=1'] };
  assert.equal(isRobotCheck(page), false, 'a normal page with the same script');
  assert.equal(isRobotCheck({ ...page, text: 'Contact us', links: [], frames: ['https://www.google.com/recaptcha/api.js'] }), false, 'a small page with a form');
});
