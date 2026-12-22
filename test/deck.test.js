// The AI Cold Email Campaigns presentation: its own script must be allowed to run, and nothing else.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import test from 'node:test';
import config from '../next.config.mjs';

test('the presentation runs its own script and is kept out of search results', async () => {
  const html = fs.readFileSync(new URL('../public/ai-cold-emails-ppt.html', import.meta.url), 'utf8').replace(/\r\n?/g, '\n');
  const rules = (await config.headers()).find((h) => h.source === '/ai-cold-emails-ppt').headers;
  const csp = rules.find((h) => h.key === 'Content-Security-Policy').value;
  for (const [, code] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) assert.ok(csp.includes(crypto.createHash('sha256').update(code).digest('base64')), 'its script may run');
  assert.doesNotMatch(csp, /unsafe-inline'[^;]*;?\s*$|script-src[^;]*unsafe/, 'no other script may run');
  assert.ok(rules.some((h) => h.key === 'X-Robots-Tag'));
  // The general rules of the public pages (proxy.js) would block it.
  assert.match(fs.readFileSync(new URL('../proxy.js', import.meta.url), 'utf8'), /matcher: \[[^\]]*\|ai-cold-emails-ppt\|/);
  assert.deepEqual(await config.rewrites(), [{ source: '/ai-cold-emails-ppt', destination: '/ai-cold-emails-ppt.html' }]);
});
