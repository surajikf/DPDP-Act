// Pictures of the client's website in the reports, with a made-up website.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { base, close, found, ids, onTarget, open, PINK, pink, site, withPage } from './shots-site.js';

const { safeImage, shotsFor, takeShots } = await import('../lib/shots.js');
const { pagesIn, reportHtml, reportPdf } = await import('../lib/report.js');
const { newContext } = await import('../lib/browser.js');
const db = await import('../lib/db.js');
const { sample } = await import('./samples.js');
before(open);
after(close);

test('each problem gets a picture with the spot marked, and the logo is read', async () => {
  const made = await takeShots(found('trackers-before-consent', 'consent-banner', 'form-notice', 'form-prechecked', 'policy-linked', 'policy-exists'));
  assert.deepEqual(ids(made), ['footer', 'form', 'home', 'ticked']);
  for (const shot of made.shots) assert.ok(safeImage(shot.src), shot.id);
  for (const id of ['form', 'ticked']) { const { mark } = made.shots.find((s) => s.id === id); assert.ok(mark.w > 0 && mark.x >= 0 && mark.x + mark.w <= 100 && mark.y >= 0 && mark.y + mark.h <= 100, id); }
  assert.match(made.logo.src, /^data:image\/png/);
  assert.equal(made.logo.dark, false);
});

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

test('the words on a picture never leave it, wherever the mark is', async () => {
  const context = await newContext({ viewport: { width: 698, height: 1000 } });
  try {
    const page = await context.newPage();
    for (const [x, y, w, h] of [[0, 0, 5, 5], [95, 0, 5, 5], [0, 95, 5, 5], [94, 94, 6, 6], [0, 20, 100, 80], [0, 0, 100, 100], [45, 50, 8, 6]]) {
      for (const kind of ['summary', 'detailed']) {
        await page.setContent(reportHtml(found('form-notice'), Date.now(), { kind, shots: shots(shot('form', { shape: 1.75, mark: { x, y, w, h } })) }).replace('.screen img{', '.screen img{aspect-ratio:1.75;'));
        const out = await page.evaluate(() => { const [a, b] = ['.screen', '.says'].map((s) => document.querySelector(s).getBoundingClientRect()); return [a.left - b.left, a.top - b.top, b.right - a.right, b.bottom - a.bottom].map(Math.round); });
        assert.ok(out.every((n) => n <= 1), `${kind} ${[x, y, w, h]}: ${out}`);
      }
    }
  } finally { await context.close(); }
});

test('a problem that is no longer there gets no picture', async () => {
  site.home = site.good;
  try { assert.deepEqual(ids(await takeShots(found('form-notice', 'form-prechecked', 'policy-linked'))), ['home']); } finally { site.home = site.bad; }
});

test('pictures are kept, taken again after a new check, and go with the website', async () => {
  const first = found('form-notice');
  assert.equal(await shotsFor(first, { take: false }), null);
  const [a, b] = await Promise.all([shotsFor(first), shotsFor(first)]);
  assert.equal(a, b, 'one visit for two requests');
  const before = site.visits;
  assert.deepEqual(ids(await shotsFor(first)), ['form', 'home']);
  assert.equal(site.visits, before, 'the second time from the database');
  await shotsFor({ ...first, scannedAt: new Date(Date.now() + 1000).toISOString() });
  assert.ok(site.visits > before, 'a newer check');
  const host = db.siteKey(base);
  const kept = await db.getShots(host);
  await db.saveShots(host, { ...kept, version: 1 });
  const again = site.visits;
  await shotsFor(first);
  assert.ok(site.visits > again, 'pictures from an older version');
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

test('each report has one picture, on its first page, and only for a gap the check found', () => {
  const all = shots(shot('home', { banner: false, mark: null }), shot('form'), shot('ticked'), shot('footer', { link: false }), shot('policy'));
  const count = (...fails) => (reportHtml(found(...fails), Date.now(), { shots: all }).match(/<figure/g) || []).length;
  assert.equal(count(), 0);
  assert.equal(count('form-notice'), 1);
  assert.equal(count('policy-dpdp'), 1);
  assert.equal(count('trackers-before-consent'), 0, 'the check saw a cookie box, so a picture without one proves nothing');
  assert.equal(count('trackers-before-consent', 'consent-banner', 'form-notice', 'form-prechecked'), 1);
  for (const kind of ['summary', 'detailed']) {
    const [, first, ...others] = reportHtml(found('trackers-before-consent', 'consent-banner', 'form-notice'), Date.now(), { kind, shots: all }).split('<section');
    assert.match(first, /<figure[\s\S]*Missing here: why you need these details[\s\S]*tell people before they send it/, kind);
    assert.doesNotMatch(others.join(''), /<figure/, kind);
  }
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
  assert.ok(pagesIn(await reportPdf(worst, { shots: made })) <= 14);
  const many = { ...made, shots: [...made.shots, ...made.shots.filter((s) => s.id === 'form'), ...['date', 'oldlaw', 'end', 'cookie'].map((id) => shot(id, { date: 'May 2018', lacks: 'policy-rights' }))] };
  assert.ok(pagesIn(await reportPdf(worst, { shots: many })) <= 14, 'with all kinds of pictures');
  const last = reportHtml(sample, Date.now(), { shots: made }).split('<section').at(-1);
  assert.match(last, /The next step: make your website compliant[\s\S]*To decide today[\s\S]*Let us start now/);
  assert.match(last, /Picture of the website taken on/);
});
