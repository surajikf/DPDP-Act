// Pictures of the client's website in the reports, with a made-up website.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

for (const key of ['SUPABASE_DB_URL', 'POSTGRES_URL', 'DATABASE_URL', 'TURSO_DATABASE_URL']) delete process.env[key];
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dpdp-shots-'));
const { safeImage, shotsFor, takeShots } = await import('../lib/shots.js');
const { pagesIn, reportHtml, reportPdf } = await import('../lib/report.js');
const { closeBrowser } = await import('../lib/browser.js');
const db = await import('../lib/db.js');
const { sample } = await import('./samples.js');

const logo = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="60"><rect width="200" height="60" fill="#123a7a"/></svg>';
const pageOf = (body) => `<!doctype html><title>Sample Shop</title><body style="margin:0;font:16px Arial"><header><a href="/"><img src="/logo.svg" alt="Sample Shop logo" width="200" height="60"></a></header>${body}
  <p style="height:900px">We sell made-up things to made-up people, all week long.</p>`;
const form = (extra) => `<form style="width:400px"><input name="email" placeholder="Email">${extra}<button>Send</button></form>`;
const bad = pageOf(`${form('<label><input type="checkbox" checked> Send me offers</label>')}`) + '<footer style="height:120px;background:#222;color:#fff">Sample Shop, Pune</footer>';
const good = pageOf(form('<p>We use this to reply. See our <a href="/privacy-policy">privacy policy</a>.</p>')) + '<footer style="height:120px"><a href="/privacy-policy">Privacy policy</a></footer>';
let html = bad;
let visits = 0;
let server;
let base;
before(async () => {
  server = http.createServer((req, res) => {
    if (req.url === '/logo.svg') { res.writeHead(200, { 'Content-Type': 'image/svg+xml' }); res.end(logo); return; }
    if (req.url === '/') visits += 1;
    res.writeHead(req.url === '/' ? 200 : 404, { 'Content-Type': 'text/html' });
    res.end(req.url === '/' ? html : 'No');
  });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  process.env.ALLOW_PRIVATE_HOSTS = `127.0.0.1:${server.address().port}`;
  base = `http://127.0.0.1:${server.address().port}/`;
});
after(async () => { await closeBrowser(); server.closeAllConnections(); server.close(); });

const found = (...fails) => ({ ...sample, finalUrl: base, pagesChecked: [base], scannedAt: new Date(Date.now() - 60_000).toISOString(), findings: sample.findings.map((f) => ({ ...f, status: fails.includes(f.id) ? 'fail' : 'pass' })) });
const ids = (made) => made.shots.map((s) => s.id).sort();

test('each problem gets a picture with the spot marked, and the logo is read', async () => {
  const made = await takeShots(found('trackers-before-consent', 'consent-banner', 'form-notice', 'form-prechecked', 'policy-linked', 'policy-exists'));
  assert.deepEqual(ids(made), ['footer', 'form', 'home', 'ticked']);
  for (const shot of made.shots) assert.ok(safeImage(shot.src), shot.id);
  for (const id of ['form', 'ticked']) { const { mark } = made.shots.find((s) => s.id === id); assert.ok(mark.w > 0 && mark.x >= 0 && mark.x + mark.w <= 100 && mark.y >= 0 && mark.y + mark.h <= 100, id); }
  assert.match(made.logo.src, /^data:image\/png/);
  assert.equal(made.logo.dark, false);
});

test('a problem that is no longer there gets no picture', async () => {
  html = good;
  try { assert.deepEqual(ids(await takeShots(found('form-notice', 'form-prechecked', 'policy-linked'))), ['home']); } finally { html = bad; }
});

test('pictures are kept, taken again after a new check, and go with the website', async () => {
  const first = found('form-notice');
  assert.equal(await shotsFor(first, { take: false }), null);
  const [a, b] = await Promise.all([shotsFor(first), shotsFor(first)]);
  assert.equal(a, b, 'one visit for two requests');
  const before = visits;
  assert.deepEqual(ids(await shotsFor(first)), ['form', 'home']);
  assert.equal(visits, before, 'the second time from the database');
  await shotsFor({ ...first, scannedAt: new Date(Date.now() + 1000).toISOString() });
  assert.ok(visits > before, 'a newer check');
  const host = db.siteKey(base);
  assert.ok(await db.getShots(host));
  await db.deleteSite(host, []);
  assert.ok(!await db.getShots(host));
});

test('a website that does not answer still gets a report', async () => {
  assert.deepEqual(ids(await shotsFor({ ...found('form-notice'), finalUrl: 'http://127.0.0.1:9/', pagesChecked: [] })), []);
  assert.equal(await shotsFor(null), null);
});

const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const shot = (id, extra = {}) => ({ id, src: PIXEL, mark: { x: 10, y: 40, w: 20, h: 8 }, ...extra });
const shots = (...list) => ({ taken: '2026-12-29T10:00:00.000Z', logo: { src: PIXEL, dark: true }, shots: list });

test('both reports carry both logos, and the web address when there is no client logo', () => {
  for (const kind of ['summary', 'detailed']) {
    const html = reportHtml(sample, Date.now(), { kind, shots: shots() });
    assert.match(html, /class="client ondark"><img src="data:image\/png/);
    assert.match(html, /class="ikf" src="data:image\/svg/);
    assert.match(reportHtml(sample, Date.now(), { kind }), /class="logos"><b>shop\.example<\/b><img class="ikf"/);
  }
});

test('a picture is shown only for a gap the check found', () => {
  const all = shots(shot('home', { banner: false, mark: null }), shot('form'), shot('ticked'), shot('footer', { link: false }), shot('policy'));
  const count = (...fails) => (reportHtml(found(...fails), Date.now(), { shots: all }).match(/<figure/g) || []).length;
  assert.equal(count(), 0);
  assert.equal(count('form-notice'), 1);
  assert.equal(count('policy-dpdp'), 1);
  assert.equal(count('trackers-before-consent'), 0, 'the check saw a cookie box, so a picture without one proves nothing');
  assert.equal(count('trackers-before-consent', 'consent-banner', 'form-notice', 'form-prechecked'), 3);
  const named = reportHtml(found('policy-dpdp'), Date.now(), { shots: shots(shot('policy', { namesLaw: true })) });
  assert.doesNotMatch(named, /<figure/, 'the policy was updated after the check');
});

test('nothing from a picture can become part of the page', () => {
  const nasty = { taken: '2026-12-29', logo: { src: '"><script>x</script>' }, shots: [shot('form', { src: 'https://evil.example/a.png' }), shot('ticked', { mark: { x: '1"><script>', y: NaN, w: 500, h: -4 } })] };
  for (const kind of ['summary', 'detailed']) assert.doesNotMatch(reportHtml(found('form-notice', 'form-prechecked'), Date.now(), { kind, shots: nasty }), /<script>|evil\.example|NaN/);
});

test('the pages keep to their limits with every picture and every gap, and end with the next step', async () => {
  const worst = { ...sample, score: 0, findings: sample.findings.map((f) => ({ ...f, status: 'fail' })) };
  const made = await takeShots(found('trackers-before-consent', 'consent-banner', 'form-notice', 'form-prechecked', 'policy-linked', 'policy-exists'));
  assert.equal(pagesIn(await reportPdf(worst, { kind: 'summary', shots: made })), 3);
  assert.ok(pagesIn(await reportPdf(worst, { shots: made })) <= 12);
  const last = reportHtml(sample, Date.now(), { shots: made }).split('<section').at(-1);
  assert.match(last, /The next step: make your website compliant[\s\S]*To decide today[\s\S]*Let us start now/);
  assert.match(last, /Pictures of the website taken on/);
});
