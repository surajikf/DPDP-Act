// Asks Instantly to tell the live checker about new replies. Safe to run again: it replaces its own
// two notices and touches no others. The key needs the webhooks permission.
//   node --env-file=.env.local scripts/instantly-alerts.mjs https://dpdp.ikf.co.in        turn on
//   node --env-file=.env.local scripts/instantly-alerts.mjs https://dpdp.ikf.co.in off    turn off
import crypto from 'node:crypto';

const [site, off] = process.argv.slice(2);
const key = (process.env.INSTANTLY_API_KEY || '').trim();
if (!/^https:\/\/[^/]+/.test(site || '') || !key) throw new Error('Give the live address, and set INSTANTLY_API_KEY.');
const target = `${site.replace(/\/+$/, '')}/api/instantly`;
const token = crypto.createHmac('sha256', key).update('instantly-notices').digest('hex'); // as in lib/cold.js

async function call(method, path, body) {
  const r = await fetch(`https://api.instantly.ai/api/v2/webhooks${path}`, { method, headers: { Authorization: `Bearer ${key}`, ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
  if (!r.ok) throw new Error(`Instantly answered ${r.status} to ${method}${r.status === 403 ? ': the key is missing the webhooks permission' : ''}`);
  return r.json();
}

const old = (await call('GET', '?limit=100')).items.filter((w) => w.target_hook_url === target);
if (off !== 'off') {
  // The live site must accept the token first, otherwise its key is a different one.
  const check = await fetch(target, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: '{}' });
  if (!check.ok) throw new Error(`The live site answered ${check.status}. Is it up to date, with the same INSTANTLY_API_KEY?`);
  for (const [event_type, name] of [['lead_interested', 'IKF admin: interested'], ['reply_received', 'IKF admin: new reply']]) {
    const made = await call('POST', '', { name, event_type, target_hook_url: target, headers: { Authorization: `Bearer ${token}` } });
    console.log('On:', name, made.id);
  }
}
for (const w of old) { await call('DELETE', `/${w.id}`); console.log('Removed:', w.name, w.id); }
