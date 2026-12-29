// A made-up website for the tests of the pictures (shots.test.js and proof.test.js).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

for (const key of ['SUPABASE_DB_URL', 'POSTGRES_URL', 'DATABASE_URL', 'TURSO_DATABASE_URL']) delete process.env[key];
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dpdp-shots-'));
const { takeShots } = await import('../lib/shots.js');
const { closeBrowser, newContext } = await import('../lib/browser.js');
const { sample } = await import('./samples.js');

const logo = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="60"><rect width="200" height="60" fill="#123a7a"/></svg>';
export const pageOf = (body) => `<!doctype html><title>Sample Shop</title><body style="margin:0;font:16px Arial"><header><a href="/"><img src="/logo.svg" alt="Sample Shop logo" width="200" height="60"></a></header>${body}
  <p style="height:900px">We sell made-up things to made-up people, all week long.</p>`;
export const form = (extra) => `<form style="width:400px"><input name="email" placeholder="Email">${extra}<button>Send</button></form>`;
const bad = pageOf(`${form('<label><input type="checkbox" checked> Send me offers</label>')}`) + '<footer style="height:120px;background:#222;color:#fff">Sample Shop, Pune</footer>';
const good = pageOf(form('<p>We use this to reply. See our <a href="/privacy-policy">privacy policy</a>.</p>')) + '<footer style="height:120px"><a href="/privacy-policy">Privacy policy</a></footer>';
const other = pageOf(form('<input name="phone">'));
export const site = { bad, good, home: bad, policy: '', visits: 0 };
let server;
export let base;
export async function open() {
  server = http.createServer((req, res) => {
    if (req.url === '/logo.svg') { res.writeHead(200, { 'Content-Type': 'image/svg+xml' }); res.end(logo); return; }
    if (req.url === '/') site.visits += 1;
    const page = { '/': site.home, '/privacy-policy': site.policy, '/contact': other }[req.url];
    res.writeHead(page ? 200 : 404, { 'Content-Type': 'text/html' });
    res.end(page || 'No');
  });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  process.env.ALLOW_PRIVATE_HOSTS = `127.0.0.1:${server.address().port}`;
  base = `http://127.0.0.1:${server.address().port}/`;
}
export async function close() { await closeBrowser(); server.closeAllConnections(); server.close(); }

export const found = (...fails) => ({ ...sample, finalUrl: base, pagesChecked: [base], scannedAt: new Date(Date.now() - 60_000).toISOString(), findings: sample.findings.map((f) => ({ ...f, status: fails.includes(f.id) ? 'fail' : 'pass' })) });
export const ids = (made) => made.shots.map((s) => s.id).sort();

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
export const onTarget = async (shot, colour) => { const { filled, caught } = await under(shot, colour); assert.ok(filled > 0.5 && caught > 0.97, `${shot.id}: ${filled} of the mark is the target, ${caught} of the target is in the mark`); };
export const PINK = [255, 0, 255];
export const withPage = async (body, fails) => { site.home = pageOf(body); try { return await takeShots(found(...fails)); } finally { site.home = bad; } };
export const pink = 'style="background:#f0f;color:#f0f;border:0;width:160px;height:44px"';
