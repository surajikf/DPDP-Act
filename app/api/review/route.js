import { sendAfter } from '../../../lib/after.js';
import { saveLead } from '../../../lib/db.js';
import { willSend } from '../../../lib/send.js';
import { normaliseUrl } from '../../../lib/netguard.js';
import { serverError } from '../../../lib/errors.js';
import { afterReview } from '../../../lib/followup.js';
import { BRAND } from '../../../lib/brand.js';
import { consentRecord } from '../../../lib/consent.js';
import { allow, clientIp, clean, fail, isEmail, readJson } from '../../../lib/http.js';
import { PHONE_HELP, validPhone } from '../../../lib/phone.js';

export const runtime = 'nodejs';

// The automatic check could not open the site. Instead of a dead end, the visitor asks
// for a manual review: a hot lead for the sales team.
export async function POST(request) {
  let body;
  try { body = await readJson(request); } catch { return fail('Invalid request'); }
  if (!await allow(`review:${clientIp(request)}`, 5, 3_600_000)) return fail('Too many requests. Try again later.', 429);

  let url;
  try { url = normaliseUrl(clean(body.url, 2000)).href; } catch { return fail('That does not look like a website address'); }
  const name = clean(body.name, 100);
  const email = clean(body.email, 200);
  const phone = clean(body.phone, 20);
  if (!name) return fail('Enter your name');
  if (!isEmail(email)) return fail('Enter a valid email address');
  if (phone && !validPhone(phone)) return fail(`${PHONE_HELP} Or leave it empty.`);
  if (body.consent !== true) return fail('Tick the consent box so we can contact you');

  const marketing = body.marketing === true;
  const reason = clean(body.reason, 160) || 'site did not open';
  const consentText = consentRecord('review', BRAND.company, marketing);
  try {
    const result = { finalUrl: url };
    const { id, created } = await saveLead({ name, email, phone, marketing, consentText, result, kind: 'review', reason });
    const lead = { id, created, name, email, phone, marketing, url, score: null, result, kind: 'review', reason };
    await afterReview(lead);
    sendAfter();
    return Response.json({ ok: true, emailed: await willSend('review') });
  } catch (error) {
    return serverError(error, 'We could not save your request just now. Please try again, or call us.');
  }
}
