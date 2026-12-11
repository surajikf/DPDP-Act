// Optional one-time email codes before the report unlocks (VERIFY_EMAIL=on).
// Stops fake addresses filling the lead list, at the cost of one extra step for visitors.
// Codes are stored hashed in the database, so they work across every copy of the app.
import crypto from 'node:crypto';
import { codeEmail } from './mail.js';
import { mailEnabled, sendMailNow } from './sheet.js';
import { countTry, deleteCode, getCode, saveCode } from './db.js';
import { visitorError } from './errors.js';

const TEN_MINUTES = 10 * 60_000;
const hash = (code) => crypto.createHash('sha256').update(code).digest('hex');
const keyOf = (email, scanId) => hash(`${email.toLowerCase()}|${scanId}`);

// On only when switched on and emails can actually be sent; otherwise visitors would be stuck.
export const verifyOn = () => process.env.VERIFY_EMAIL === 'on' && mailEnabled();

export async function sendCode(email, scanId) {
  const code = String(crypto.randomInt(100000, 1000000));
  try {
    await sendMailNow({ to: email, ...codeEmail({ code }) });
  } catch (error) {
    console.error('Could not send code:', error.message);
    throw visitorError('We could not send the code just now. Check your email address and try again.');
  }
  await saveCode(keyOf(email, scanId), hash(code), Date.now() + TEN_MINUTES);
}

export async function checkCode(email, scanId, code) {
  const key = keyOf(email, scanId);
  const entry = await getCode(key);
  if (!entry || entry.expires < Date.now()) {
    if (entry) await deleteCode(key);
    throw visitorError('That code has expired. Click "Send a new code" and try again.');
  }
  if (entry.tries >= 5) {
    await deleteCode(key);
    throw visitorError('Too many wrong codes. Click "Send a new code" and try again.');
  }
  await countTry(key);
  const given = Buffer.from(hash(String(code).replace(/\D/g, '')));
  if (!crypto.timingSafeEqual(given, Buffer.from(entry.hash))) {
    throw visitorError('That code is not right. Check the email we sent and try again.');
  }
  await deleteCode(key);
}
