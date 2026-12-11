import { getReport } from '../../../../lib/db.js';
import { reportPdf } from '../../../../lib/report.js';
import { denied } from '../../../../lib/admin-auth.js';
import { fail } from '../../../../lib/http.js';
import { serverError } from '../../../../lib/errors.js';

export const runtime = 'nodejs';
export const maxDuration = 60;

// The complete PDF report is for the IKF team to send to a lead. Visitors get it by contacting IKF.
export async function GET(request, { params }) {
  const refused = denied(request);
  if (refused) return refused;
  let result;
  try { result = await getReport((await params).token); } catch (error) { return serverError(error); }
  if (!result) return fail('Report not found', 404);
  if (!Array.isArray(result.findings)) return fail('This lead asked for a manual review: the automatic check failed, so there is no report.', 404);
  const host = (() => { try { return new URL(result.finalUrl).hostname.replace(/[^a-z0-9.-]/gi, ''); } catch { return 'website'; } })();
  let pdf;
  try {
    pdf = await reportPdf(result, { full: true });
  } catch (error) {
    return serverError(error, 'The PDF could not be created just now. Please try again in a minute.');
  }
  return new Response(pdf, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="dpdp-report-${host}.pdf"`,
      'Cache-Control': 'no-store',
    },
  });
}
