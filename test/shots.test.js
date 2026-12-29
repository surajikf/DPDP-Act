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
const { closeBrowser, newContext } = await import('../lib/browser.js');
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

// The share of the marked part of the picture that has the colour of the thing it must point at.
async function under(shot, [r, g, b]) {
  const context = await newContext({});
  try {
    const page = await context.newPage();
    return await page.evaluate(async ({ src, mark, want }) => {
      const image = new Image(); image.src = src; await image.decode();
      const canvas = document.createElement('canvas'); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
      const pen = canvas.getContext('2d'); pen.drawImage(image, 0, 0);
      const count = (x, y, w, h) => { const { data } = pen.getImageData(x, y, Math.max(1, w), Math.max(1, h)); let n = 0; for (let i = 0; i < data.length; i += 4) if (want.every((c, k) => Math.abs(data[i + k] - c) < 60)) n += 1; return n; };
      const [w, h] = [canvas.width / 100, canvas.height / 100];
      const inside = count(mark.x * w, mark.y * h, mark.w * w, mark.h * h);
      return { filled: inside / (mark.w * w * mark.h * h), caught: inside / count(0, 0, canvas.width, canvas.height) };
    }, { src: shot.src, mark: shot.mark, want: [r, g, b] });
  } finally { await context.close(); }
}
const onTarget = async (shot, colour) => { const { filled, caught } = await under(shot, colour); assert.ok(filled > 0.5 && caught > 0.97, `${shot.id}: ${filled} of the mark is the target, ${caught} of the target is in the mark`); };
const PINK = [255, 0, 255];
const withPage = async (body, fails) => { html = pageOf(body); try { return await takeShots(found(...fails)); } finally { html = bad; } };
const pink = 'style="background:#f0f;color:#f0f;border:0;width:160px;height:44px"';

test('the mark is on the button that sends the form, not on the one that clears it', async () => {
  const made = await withPage(`<div style="height:1100px"></div><form><input name="email"><button ${pink}>Send</button> <button type="reset">Reset</button> <button type="button">Clear all</button></form>`, ['form-notice']);
  await onTarget(made.shots.find((s) => s.id === 'form'), PINK);
});

test('the mark stays right when the page moves while the picture is taken', async () => {
  const made = await withPage(`<div id="late"></div><div style="height:900px"></div><form><input name="email"><button ${pink}>Send</button></form>
    <script>let h = 0; const t = setInterval(() => { h += 60; late.style.height = h + 'px'; if (h > 1500) clearInterval(t); }, 250)</script>`, ['form-notice']);
  await onTarget(made.shots.find((s) => s.id === 'form'), PINK);
});

test('a form with the privacy line just below it gets no picture', async () => {
  const made = await withPage('<div><form><input name="email"><button>Send</button></form><p>By sending this you agree to our privacy policy.</p></div>', ['form-notice']);
  assert.deepEqual(ids(made), ['home']);
});

test('the whole cookie box is marked, also when it slides in late and only its button has a telling name', async () => {
  const made = await withPage(`<div id="box" style="position:fixed;left:0;right:0;bottom:-200px;height:150px;background:#f0f;transition:bottom .8s"><p style="margin:0">We use some.</p><button class="cookie-settings" style="background:#f0f;border:0;width:140px;height:40px;color:#f0f">Cookie settings</button></div>
    <script>setTimeout(() => { box.style.bottom = 0; }, 3500)</script>`, ['trackers-before-consent']);
  const home = made.shots.find((s) => s.id === 'home');
  assert.equal(home.banner, true);
  await onTarget(home, PINK);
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
  const kept = await db.getShots(host);
  await db.saveShots(host, { ...kept, version: 1 });
  const again = visits;
  await shotsFor(first);
  assert.ok(visits > again, 'pictures from an older version');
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
  const box = shots(shot('home', { banner: true }));
  assert.equal((reportHtml(found('trackers-before-consent'), Date.now(), { shots: box }).match(/<figure/g) || []).length, 1);
  assert.equal((reportHtml(found('trackers-before-consent', 'consent-banner'), Date.now(), { shots: box }).match(/<figure/g) || []).length, 0, 'the check saw no cookie box, the picture does');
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
