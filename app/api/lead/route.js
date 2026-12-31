import { later } from '../../../lib/after.js';
import { getScan, saveLead, warmUp } from '../../../lib/db.js';
import { fixCount } from '../../../lib/checks.js';
import { publicMessage, serverError } from '../../../lib/errors.js';
import { afterCampaign, afterReport } from '../../../lib/followup.js';
import { readCampaign } from '../../../lib/outreach/campaign.js';
import { SHOWN } from '../../../lib/outreach/plan.js';
import { runSpeed } from '../../../lib/speed.js';
import { shotsFor } from '../../../lib/shots.js';
import { checkCode, sendCode, verifyOn } from '../../../lib/verify.js';
import { BRAND } from '../../../lib/brand.js';
import { consentRecord } from '../../../lib/consent.js';
import { allow, clientIp, clean, fail, isEmail, readJson } from '../../../lib/http.js';
import { PHONE_HELP, validPhone } from '../../../lib/phone.js';

export const runtime = 'nodejs';
// The visitor gets an answer at once. The speed test runs after that and can take a minute and a half.
export const maxDuration = 120;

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
  if (phone && !validPhone(phone)) return fail(`${PHONE_HELP} Or leave it empty.`);
  const planned = Boolean(body.campaign); // from the cold email page. Everything else comes from the DPDP checker.
  if (body.consent !== true) return fail(`Tick the consent box to get your ${planned ? 'proposal' : 'report'}`);
  let scanId = clean(body.scanId, 64);
  let result;
  if (planned) {
    try {
      const campaign = readCampaign(body.campaign);
      result = { finalUrl: `https://${campaign.host}/`, campaign };
      scanId = `campaign:${campaign.host}`; // what an email code belongs to
    } catch (error) { return fail(publicMessage(error, 'Please create your proposal again.')); }
  } else {
    try { result = await getScan(scanId); } catch (error) { return serverError(error, 'We could not load your check just now. Please try again in a minute.'); }
    if (!result) return fail('Please run the check again');
  }

  // Optional: prove the email address is real before the report opens.
  const codeMail = planned ? 'plancode' : 'code';
  if (await verifyOn(codeMail)) {
    const code = clean(body.code, 12);
    try {
      if (!code || body.resend === true) {
        if (!await allow(`code:${email.toLowerCase()}`, 4, 3_600_000)) return fail('Too many codes sent to this address. Try again in an hour.', 429);
        await sendCode(email, scanId, codeMail);
        return Response.json({ verify: true, sentTo: email });
      }
      await checkCode(email, scanId, code);
    } catch (error) {
      return fail(publicMessage(error, 'We could not check the code just now. Please try again.'));
    }
  }

  const marketing = body.marketing === true;
  const consentText = consentRecord(planned ? 'campaign' : 'report', BRAND.company, marketing);
  try {
    if (planned) {
      const { token, id } = await saveLead({ name, email, phone, marketing, consentText, result, kind: 'campaign' });
      later(() => afterCampaign({ id, token, name, email, phone, marketing, campaign: result.campaign }));
      // The people and emails that were locked until now.
      const { people, samples } = result.campaign;
      return Response.json({ token, people: people.slice(SHOWN), emails: samples.slice(SHOWN).map((m) => ({ to: people[m.who], subject: m.subject, body: m.body })) });
    }
    const { token, id, created } = await saveLead({ scanId, name, email, phone, marketing, consentText, result });
    const lead = { id, scanId, created, name, email, phone, marketing, url: result.finalUrl, score: result.score, result };
    // The visitor sees the confirmation as soon as the lead is saved; the sales alert follows.
    later(() => afterReport(lead));
    // On its own, so that the emails do not wait for Google.
    later(() => runSpeed(result.finalUrl));
    later(() => shotsFor(result)); // so that the report opens at once later
    return Response.json({ token, total: fixCount(result.findings) });
  } catch (error) {
    return serverError(error, 'We could not save your details just now. Please try again in a minute.');
  }
}
