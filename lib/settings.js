// What the owner chose on the Settings page, for each part of the app ('dpdp' or 'cold'):
//   send:<part>    the account its emails go out from: { method, address, name, host, port, user, secret }
//   people:<part>  who gets the alerts, and where answers go: { alertTo, replyTo }
//   mail:<email>   its own words, and whether it is sent: { on, subject, title, body }
// Without a saved setting everything works as before: the Google script sends, with our own words.
import crypto from 'node:crypto';
import { keyFor } from './admin-auth.js';
import { deleteSetting, listSettings, saveSetting } from './db.js';
import { replyTo, WORDS } from './mail.js';

// ---------- Saved passwords ----------

// Locked with a key made from the Google sign-in secret, which is not in the database. Someone
// who can read the database alone cannot read the passwords. They are never shown again.
export function lock(text) {
  const key = keyFor('settings');
  if (!key) throw new Error('There is no secret to lock the password with');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64');
}
// Empty when the secret has changed since: the password must then be typed again.
export function unlock(locked) {
  try {
    const raw = Buffer.from(locked, 'base64');
    const open = crypto.createDecipheriv('aes-256-gcm', keyFor('settings'), raw.subarray(0, 12), { authTagLength: 16 });
    open.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([open.update(raw.subarray(28)), open.final()]).toString('utf8');
  } catch { return ''; }
}

// ---------- Reading and saving ----------

// Kept for a few seconds, because the public page asks on every visit.
let kept = null;
export async function settings({ fresh = false } = {}) {
  if (!fresh && kept && Date.now() - kept.at < 15_000) return kept.values;
  const values = Object.fromEntries((await listSettings()).map((r) => [r.id, { ...JSON.parse(r.value), updated: r.updated, by: r.updated_by }]));
  kept = { at: Date.now(), values };
  return values;
}
export async function keepSetting(id, value, by) { await saveSetting(id, value, by); kept = null; }
export async function forgetSetting(id) { await deleteSetting(id); kept = null; }

// ---------- What applies now ----------

export const scriptUrl = () => process.env.MAIL_WEBHOOK_URL || process.env.SHEET_WEBHOOK_URL || '';
export const scriptSecret = () => process.env.MAIL_SECRET || process.env.SHEET_SECRET || '';
export const scriptOn = () => Boolean(scriptUrl() && scriptSecret());
export const GMAIL = { host: 'smtp.gmail.com', port: 465 };

// The account the emails of a part go out from, or null when there is none.
export function senderOf(all, part) {
  const s = all[`send:${part}`];
  if (part === 'cold' && (!s || s.method === 'same')) return senderOf(all, 'dpdp');
  if (!s || s.method === 'script') return scriptOn() ? { method: 'script' } : null;
  const password = unlock(s.secret);
  return password ? { ...s, ...(s.method === 'gmail' && GMAIL), user: s.user || s.address, password } : null;
}
// Empty means: whoever the script, or the sending account, sends alerts to by itself.
export const alertsTo = (all, part) => all[`people:${part}`]?.alertTo || (part === 'cold' ? all['people:dpdp']?.alertTo : '') || '';
export const answersTo = (all) => all['people:dpdp']?.replyTo || replyTo();
export const wordsOf = (all, id) => ({ ...WORDS[id], ...(all[`mail:${id}`]?.subject && { subject: all[`mail:${id}`].subject, title: all[`mail:${id}`].title, body: all[`mail:${id}`].body }) });
export const isOn = (all, id) => WORDS[id].always || all[`mail:${id}`]?.on !== false;
