import { sendAfter } from '../../../../lib/after.js';
import { getLeadByToken, markWantsFull } from '../../../../lib/db.js';
import { allow, clientIp, clean, fail, readJson } from '../../../../lib/http.js';
import { serverError } from '../../../../lib/errors.js';
import { afterCampaignHurry, afterWantsFull } from '../../../../lib/followup.js';

export const runtime = 'nodejs';

// The visitor pressed "I need this soon": flag the lead as hot for the sales team.
export async function POST(request) {
  let body;
  try { body = await readJson(request); } catch { return fail('Invalid request'); }
  if (!await allow(`full:${clientIp(request)}`, 10, 3_600_000)) return fail('Too many requests. Try again later.', 429);
  try {
    const lead = await getLeadByToken(clean(body.token, 64));
    if (!lead) return fail('Report not found', 404);
    if (!lead.wants_full) {
      await markWantsFull(lead.id);
      if (lead.kind === 'campaign') await afterCampaignHurry({ ...lead, id: Number(lead.id), campaign: JSON.parse(lead.result).campaign });
      else await afterWantsFull({ ...lead, result: lead.result });
      sendAfter();
    }
    return Response.json({ ok: true });
  } catch (error) {
    return serverError(error);
  }
}
