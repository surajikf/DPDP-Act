import { saveRequest } from '../../../lib/db.js';
import { later } from '../../../lib/after.js';
import { owners } from '../../../lib/admin-auth.js';
import { requestEmail } from '../../../lib/mail.js';
import { queueMail } from '../../../lib/send.js';
import { serverError } from '../../../lib/errors.js';
import { allow, clientIp, clean, fail, isEmail, readJson } from '../../../lib/http.js';

export const runtime = 'nodejs';
const TYPES = ['access', 'correct', 'erase', 'withdraw', 'nominate', 'grievance'];

export async function POST(request) {
  let body;
  try { body = await readJson(request); } catch { return fail('Invalid request'); }
  if (!await allow(`request:${clientIp(request)}`, 5, 3_600_000)) return fail('Too many requests. Try again later.', 429);
  const email = clean(body.email, 200);
  if (!isEmail(email)) return fail('Enter a valid email address');
  if (!TYPES.includes(body.type)) return fail('Choose a request type');
  const message = clean(body.message, 2000);
  try {
    await saveRequest({ email, type: body.type, message });
    // The law gives us a deadline, so the owner hears about it straight away.
    if (owners()[0]) later(() => queueMail({ to: owners()[0], ...requestEmail() }, { hours: 7 * 24 }));
    return Response.json({ ok: true });
  } catch (error) {
    return serverError(error, 'We could not save your request just now. Please try again, or email us directly.');
  }
}
