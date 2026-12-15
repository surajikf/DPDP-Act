import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';

registerHooks({ resolve: (name, context, next) => next(name === 'next/server' ? pathToFileURL(`${process.cwd()}/node_modules/next/server.js`).href : name, context) });
process.env.PUBLIC_URL = 'https://dpdp.example';
const { adminRedirect } = await import('../proxy.js');
const at = (host, path) => adminRedirect({ headers: new Headers({ host }), nextUrl: { ...Object.fromEntries(['pathname', 'search'].map((k) => [k, new URL(path, 'https://x.test')[k]])), basePath: '' } });

test('the admin address opens the admin and leaves the checker where it is', () => {
  assert.equal(at('dpdp-admin.ikf.co.in', '/'), 'https://dpdp-admin.ikf.co.in/admin');
  assert.equal(at('DPDP-Admin.ikf.co.in', '/dpdp-check?site=a.test'), 'https://dpdp.example/dpdp-check?site=a.test');
  assert.equal(at('dpdp.example', '/'), '', 'the checker itself is not touched');
  assert.equal(at('localhost:3000', '/'), '');
  process.env.PUBLIC_URL = 'https://dpdp-admin.ikf.co.in';
  assert.equal(at('dpdp-admin.ikf.co.in', '/privacy'), '', 'never sends a page back to itself');
});
