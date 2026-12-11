import { sendAfter } from '../../../../lib/after.js';
import { getLeadByToken, markWantsFull } from '../../../../lib/db.js';
import { queueLead } from '../../../../lib/sheet.js';
import { allow, clientIp, clean, fail, readJson } from '../../../../lib/http.js';
import { serverError } from '../../../../lib/errors.js';
import { afterWantsFull } from '../../../../lib/followup.js';

export const runtime = 'nodejs';

// The visitor asked for the complete report: flag the lead as hot for the sales team.
export async function POST(request) {
  let body;
  try { body = await readJson(request); } catch { return fail('Invalid request'); }
  if (!await allow(`full:${clientIp(request)}`, 10, 3_600_000)) return fail('Too many requests. Try again later.', 429);
  try {
    const lead = await getLeadByToken(clean(body.token, 64));
    if (!lead) return fail('Report not found', 404);
    if (!lead.wants_full) {
      await markWantsFull(lead.id);
      await queueLead({ ...lead, wants_full: 1, scanId: lead.scan_id });
      await afterWantsFull({ ...lead, result: lead.result });
      sendAfter();
    }
    return Response.json({ ok: true });
  } catch (error) {
    return serverError(error);
  }
}
