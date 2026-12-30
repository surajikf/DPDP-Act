import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blocksAll, byGroup, GROUPS, MEANING, mailProvider, mainTools, oldTools, techOf } from '../lib/tech.js';
import { cookies, home, requests, sample } from './samples.js';

const empty = { assets: [], generator: '', description: 'About us', viewport: 'width=device-width', robots: '', marks: [], globals: [], versions: {} };
const names = (tech) => tech.tools.map((t) => t.name);
const state = (tech, id) => tech.checks.find((c) => c.id === id).state;
const scan = (page = {}, extra = {}) => techOf({ page: { ...empty, ...page }, home: { ...home, headers: {}, links: [] }, requests: [], cookies: [], facts: {}, side: {}, ...extra });

test('the scan names the tools that leave clear signs', () => {
  for (const name of ['WordPress', 'WooCommerce', 'Elementor', 'PHP', 'Apache', 'jQuery', 'Google Analytics', 'Google Tag Manager', 'Meta (Facebook) Pixel', 'Tawk.to', 'Contact Form 7', 'Google Fonts', 'Google reCAPTCHA', 'Google Workspace']) assert.ok(names(sample.tech).includes(name), name);
  assert.equal(new Set(names(sample.tech)).size, sample.tech.tools.length, 'nothing twice');
  assert.deepEqual(mainTools(sample.tech), ['WordPress', 'WooCommerce', 'Google Analytics']);
});

test('a link, a word or another website’s file is not evidence', () => {
  assert.deepEqual(names(scan()), []);
  const links = [{ href: 'https://wordpress.org/', text: 'WordPress' }, { href: 'https://www.shopify.com/', text: 'Shopify' }];
  assert.deepEqual(names(scan({}, { home: { ...home, headers: {}, links, text: 'We build WordPress, Joomla and Shopify websites with React' } })), []);
  assert.deepEqual(names(scan({ assets: ['https://other.example/wp-content/uploads/logo.png', 'https://cdn.shopify.com/s/files/1/badge.png', 'https://static.wixstatic.com.evil.example/a.js'] })), []);
  assert.deepEqual(names(scan({}, { cookies: [{ name: 'PHPSESSID', value: 'x', domain: '.other.example' }] })), []);
});

test('the technical check says good, bad or not known, never a guess', () => {
  assert.deepEqual(['https', 'headers', 'versions', 'description', 'mobile', 'robots', 'sitemap'].map((id) => state(sample.tech, id)), ['good', 'bad', 'bad', 'bad', 'good', 'good', 'bad']);
  const blind = scan({}, { side: { robots: null, sitemap: null, mx: null } });
  assert.deepEqual(['search', 'robots', 'sitemap'].map((id) => state(blind, id)), ['unknown', 'unknown', 'unknown']);
  assert.equal(state(scan({ robots: 'noindex, follow' }), 'search'), 'bad');
  assert.equal(blocksAll('User-agent: *\nDisallow: /'), true);
  assert.equal(blocksAll('User-agent: BadBot\nDisallow: /\n\nUser-agent: *\nDisallow: /admin'), false);
  assert.equal(mailProvider([{ exchange: 'shop-in.mail.protection.outlook.com.', priority: 0 }]), 'Microsoft 365');
  assert.equal(mailProvider([{ exchange: 'mail.shop.example', priority: 0 }]), '');
});

test('the scan does not change the DPDP result', () => {
  assert.ok(sample.findings.every((f) => !/tech|speed/.test(f.id)));
  assert.doesNotThrow(() => techOf({ page: empty, home, requests, cookies, facts: undefined, side: {} }));
});

test('the add-ons, the theme, the hosting company and the versions are read', () => {
  const site = 'https://shop.example/wp-content/';
  const made = scan({ generator: 'WordPress 6.9.1', libraries: ['React', 'Swiper'], assets: [`${site}plugins/wp-rocket/a.js`, `${site}plugins/my-store-tool/a.js`, `${site}themes/astra-child/style.css`, 'https://checkout.razorpay.com/v1/checkout.js'] },
    { side: { servers: ['ec2-1-2-3-4.ap-south-1.compute.amazonaws.com'], names: ['ns1.domaincontrol.com'] } });
  const of = (id) => byGroup(made).find((g) => g.id === id)?.names;
  assert.deepEqual([of('site'), of('theme'), of('addons'), of('server'), of('dns'), of('payments'), of('code')], [['WordPress 6.9.1'], ['Astra'], ['WP Rocket', 'My Store Tool'], ['Amazon Web Services'], ['GoDaddy'], ['Razorpay'], ['React', 'Swiper']]);
  assert.deepEqual(names(scan({}, { side: { servers: ['amazonaws.com.evil.example'], names: ['ns.shop.example'] } })), []);
  for (const id of Object.keys(GROUPS)) assert.ok(MEANING[id], `${id} is explained`);
});

test('old software, the certificate and fake emails: only what we could really see', () => {
  assert.deepEqual(oldTools([{ name: 'jQuery', version: '3.4.1' }, { name: 'jQuery', version: '3.5.0' }, { name: 'PHP', version: '8.1.9' }, { name: 'PHP', version: '8.10.1' }, { name: 'Bootstrap' }]), ['jQuery 3.4.1', 'PHP 8.1.9']);
  const ends = (days) => scan({}, { home: { ...home, headers: { 'content-encoding': 'br' }, links: [], certificate: { validTo: Date.now() / 1000 + days * 86_400 } } });
  assert.deepEqual([state(ends(60), 'certificate'), state(ends(3), 'certificate'), state(ends(-2), 'certificate'), state(scan(), 'certificate')], ['good', 'bad', 'bad', 'unknown']);
  assert.deepEqual([state(ends(60), 'compressed'), state(scan(), 'compressed'), state(scan(), 'old')], ['good', 'bad', 'unknown']);
  const mail = (value) => state(scan({}, { side: { mail: value } }), 'spoof');
  assert.deepEqual([mail({ spf: true, dmarc: true, blocks: true }), mail({ spf: true, dmarc: true, blocks: false }), mail({ spf: false, dmarc: false }), mail(null)], ['good', 'bad', 'bad', 'unknown']);
});
