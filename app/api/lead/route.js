import { later } from '../../../lib/after.js';
import { getScan, saveLead, warmUp } from '../../../lib/db.js';
import { mailEnabled, queueLead } from '../../../lib/sheet.js';
import { freeReport } from '../../../lib/checks.js';
import { publicMessage, serverError } from '../../../lib/errors.js';
import { afterReport } from '../../../lib/followup.js';
import { checkCode, sendCode, verifyOn } from '../../../lib/verify.js';
import { BRAND } from '../../../lib/brand.js';
import { allow, clientIp, clean, fail, isEmail, readJson } from '../../../lib/http.js';

export const runtime = 'nodejs';

// Called when the visitor opens the form: starts this function and its database connection
// while they type, so pressing the button does not wait for a cold start.
export async function GET() {
  try { await warmUp(); } catch { /* the real request will report it */ }
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request) {
  let body;
  try { body = await readJson(request); } catch { return fail('Invalid request'); }
  if (!await allow(`lead:${clientIp(request)}`, 10, 3_600_000)) return fail('Too many requests. Try again later.', 429);

  const name = clean(body.name, 100);
  const email = clean(body.email, 200);
  const phone = clean(body.phone, 20);
  if (!name) return fail('Enter your name');
  if (!isEmail(email)) return fail('Enter a valid email address');
  if (phone && !/^\+?[\d\s()-]{7,20}$/.test(phone)) return fail('Enter a valid phone number or leave it empty');
  if (body.consent !== true) return fail('Tick the consent box to get your report');
  const scanId = clean(body.scanId, 64);
  let result;
  try { result = await getScan(scanId); } catch (error) { return serverError(error, 'We could not load your check just now. Please try again in a minute.'); }
  if (!result) return fail('Please run the check again');

  // Optional: prove the email address is real before the report opens.
  if (verifyOn()) {
    const code = clean(body.code, 12);
    try {
      if (!code || body.resend === true) {
        if (!await allow(`code:${email.toLowerCase()}`, 4, 3_600_000)) return fail('Too many codes sent to this address. Try again in an hour.', 429);
        await sendCode(email, scanId);
        return Response.json({ verify: true, sentTo: email });
      }
      await checkCode(email, scanId, code);
    } catch (error) {
      return fail(publicMessage(error, 'We could not check the code just now. Please try again.'));
    }
  }

  const marketing = body.marketing === true;
  const consentText = `Report and follow-up by ${BRAND.company}: yes. Marketing: ${marketing ? 'yes' : 'no'}.`;
  try {
    const { token, id, created } = await saveLead({ scanId, name, email, phone, marketing, consentText, result });
    const lead = { id, scanId, created, name, email, phone, marketing, url: result.finalUrl, score: result.score, result };
    // The visitor sees the plan as soon as the lead is saved; the sheet row and emails follow.
    later(async () => { await queueLead(lead); await afterReport(lead); });
    return Response.json({ token, emailed: mailEnabled(), ...freeReport(result.findings) });
  } catch (error) {
    return serverError(error, 'We could not save your details just now. Please try again in a minute.');
  }
}
