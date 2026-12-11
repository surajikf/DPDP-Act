import { sendAfter } from '../../../lib/after.js';
import { saveRequest } from '../../../lib/db.js';
import { queueRequest } from '../../../lib/sheet.js';
import { serverError } from '../../../lib/errors.js';
import { allow, clientIp, clean, fail, isEmail, readJson } from '../../../lib/http.js';

export const runtime = 'nodejs';
const TYPES = ['access', 'correct', 'erase', 'withdraw', 'grievance'];

export async function POST(request) {
  let body;
  try { body = await readJson(request); } catch { return fail('Invalid request'); }
  if (!await allow(`request:${clientIp(request)}`, 5, 3_600_000)) return fail('Too many requests. Try again later.', 429);
  const email = clean(body.email, 200);
  if (!isEmail(email)) return fail('Enter a valid email address');
  if (!TYPES.includes(body.type)) return fail('Choose a request type');
  const message = clean(body.message, 2000);
  try {
    const { id, created } = await saveRequest({ email, type: body.type, message });
    await queueRequest({ id, created, email, type: body.type, message });
    sendAfter();
    return Response.json({ ok: true });
  } catch (error) {
    return serverError(error, 'We could not save your request just now. Please try again, or email us directly.');
  }
}
