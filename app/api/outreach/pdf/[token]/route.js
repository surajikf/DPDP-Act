import { getLeadByToken } from '../../../../../lib/db.js';
import { serverError } from '../../../../../lib/errors.js';
import { allow, clean, clientIp, fail } from '../../../../../lib/http.js';
import { proposalPdf } from '../../../../../lib/outreach/pdf.js';

export const runtime = 'nodejs';
export const maxDuration = 60;

// The proposal of one enquiry. The long random token is made when the form is sent, and only that visitor and the team have it.
export async function GET(request, { params }) {
  if (!await allow(`proposal:${clientIp(request)}`, 60, 3_600_000)) return fail('Too many requests. Try again later.', 429);
  const { token } = await params;
  try {
    const lead = await getLeadByToken(clean(token, 64));
    if (lead?.kind !== 'campaign') return fail('Proposal not found', 404);
    const { campaign } = JSON.parse(lead.result);
    const pdf = await proposalPdf(campaign, lead.created);
    return new Response(pdf, { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="cold-email-proposal-${campaign.host.replace(/[^a-z0-9.-]/g, '')}.pdf"`, 'Cache-Control': 'no-store' } });
  } catch (error) { return serverError(error, 'The PDF could not be created just now. Please try again in a minute.'); }
}
