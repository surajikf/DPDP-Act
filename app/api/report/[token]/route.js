import { getLeadByToken, getScan, siteKey } from '../../../../lib/db.js';
import { reportPdf } from '../../../../lib/report.js';
import { speedFor } from '../../../../lib/speed.js';
import { shotsFor } from '../../../../lib/shots.js';
import { denied } from '../../../../lib/admin-auth.js';
import { fail } from '../../../../lib/http.js';
import { serverError } from '../../../../lib/errors.js';

export const runtime = 'nodejs';
export const maxDuration = 120; // the first report of a website also takes its pictures (up to 35 seconds)

// The report PDF, behind the admin sign-in. Visitors get theirs by contacting IKF.
// The address holds an enquiry's token or the id of a check. ?type=summary opens the short report.

export async function GET(request, { params }) {
  const refused = await denied(request);
  if (refused) return refused;
  const { token } = await params;
  let result;
  try {
    const lead = await getLeadByToken(token);
    result = lead ? JSON.parse(lead.result) : await getScan(token);
  } catch (error) { return serverError(error); }
  if (!result || result.campaign) return fail('Report not found', 404); // a cold email enquiry has a proposal instead
  if (!Array.isArray(result.findings)) return fail('This lead asked for a manual review: the automatic check failed, so there is no report.', 404);
  const host = (() => { try { return new URL(result.finalUrl).hostname.replace(/[^a-z0-9.-]/gi, ''); } catch { return 'website'; } })();
  const kind = new URL(request.url).searchParams.get('type') === 'summary' ? 'summary' : 'detailed';
  let pdf;
  try {
    const [speed, shots] = await Promise.all([speedFor(siteKey(result.finalUrl)), shotsFor(result)]);
    pdf = await reportPdf(result, { kind, speed, shots });
  } catch (error) {
    return serverError(error, 'The PDF could not be created just now. Please try again in a minute.');
  }
  return new Response(pdf, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="dpdp-${kind === 'summary' ? 'summary' : 'report'}-${host}.pdf"`,
      'Cache-Control': 'no-store',
    },
  });
}
