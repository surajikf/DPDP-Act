import { getLeadByToken, getScan, leadIndex, siteKey } from '../../../../lib/db.js';
import { reportPdf } from '../../../../lib/report.js';
import { salesPdf, technicalPdf } from '../../../../lib/team-reports.js';
import { denied } from '../../../../lib/admin-auth.js';
import { fail } from '../../../../lib/http.js';
import { serverError } from '../../../../lib/errors.js';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Reports for the IKF team, behind the admin sign-in. Visitors get theirs by contacting IKF.
// The address holds an enquiry's token or the id of a check.
// ?type=sales is the call sheet, ?type=technical is for developers, and with no type it is
// the complete report to send to a lead.
const REPORTS = {
  sales: (result, lead) => salesPdf(result, { lead }),
  technical: (result) => technicalPdf(result),
  complete: (result) => reportPdf(result),
};

export async function GET(request, { params }) {
  const refused = await denied(request);
  if (refused) return refused;
  const { token } = await params;
  const type = new URL(request.url).searchParams.get('type') || 'complete';
  if (!Object.hasOwn(REPORTS, type)) return fail('Unknown report type', 404);
  let lead;
  let result;
  try {
    lead = await getLeadByToken(token);
    result = lead ? JSON.parse(lead.result) : await getScan(token);
    // A check on its own: add the latest person who enquired about the same website, if any.
    if (!lead && result) lead = (await leadIndex()).find((l) => siteKey(l.url) === siteKey(result.finalUrl)) || null;
  } catch (error) { return serverError(error); }
  if (!result) return fail('Report not found', 404);
  if (!Array.isArray(result.findings)) return fail('This lead asked for a manual review: the automatic check failed, so there is no report.', 404);
  const host = (() => { try { return new URL(result.finalUrl).hostname.replace(/[^a-z0-9.-]/gi, ''); } catch { return 'website'; } })();
  let pdf;
  try {
    pdf = await REPORTS[type](result, lead);
  } catch (error) {
    return serverError(error, 'The PDF could not be created just now. Please try again in a minute.');
  }
  return new Response(pdf, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="dpdp-${type === 'complete' ? 'report' : type}-${host}.pdf"`,
      'Cache-Control': 'no-store',
    },
  });
}
