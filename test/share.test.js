// The link to a saved result: it opens for anyone, and shows the free summary only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { sample } from './samples.js';

registerHooks({ resolve: (name, context, next) => next(name === 'next/server' ? 'next/server.js' : name, context) });
for (const key of ['SUPABASE_DB_URL', 'POSTGRES_URL', 'DATABASE_URL', 'TURSO_DATABASE_URL', 'MAIL_WEBHOOK_URL']) delete process.env[key];
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dpdp-share-'));

const { NextRequest } = await import('next/server.js');
const { GET } = await import('../app/api/scan/route.js');
const db = await import('../lib/db.js');
const { resultPath, scanId } = await import('../lib/share.js');
const read = (id) => GET(new NextRequest(`http://x.test/api/scan?id=${encodeURIComponent(id)}`));

test('a shared link names the website and carries the id of the saved result', async () => {
  const id = await db.saveScan(sample);
  const link = new URL(resultPath(id, 'shop.test'), 'http://x.test');
  assert.equal(link.pathname, '/dpdp-check');
  assert.equal(link.searchParams.get('site'), 'shop.test');
  assert.equal(scanId(link.searchParams.get('report')), id);
});

test('the saved result opens without signing in, and keeps the fixes and the full findings back', async () => {
  const result = sample;
  const response = await read(await db.saveScan(result));
  assert.equal(response.status, 200);
  const { summary } = await response.json();
  assert.equal(summary.score, result.score);
  assert.ok(summary.gaps.length <= 3);
  assert.ok(!('findings' in summary) && !('plan' in summary));
  assert.ok(summary.gaps.every((gap) => !('fix' in gap)));
});

test('a wrong or deleted id shows no result', async () => {
  assert.equal((await read('x'.repeat(32))).status, 404);
  for (const bad of ['', 'short', '../../etc/passwd-aaaaaaaaaaaaaaa', "' OR 1=1 -- aaaaaaaaaaaaaaaa"]) assert.equal((await read(bad)).status, 400);
  assert.equal(scanId(['a', 'b']), '');
});
