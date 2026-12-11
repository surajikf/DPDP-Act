import { gradeOf, topGaps } from './checks.js';

// Adds the sales view of a lead: priority, biggest gap and a suggested opening line.
// Low scores with a phone number are the warmest leads.
export function enrich(lead) {
  let result = {};
  try { result = typeof lead.result === 'string' ? JSON.parse(lead.result || '{}') : lead.result || {}; } catch { /* old record */ }
  const gap = topGaps(result.findings || [], 1)[0];
  const wantsFull = Boolean(lead.wants_full);
  const review = lead.kind === 'review';
  const scored = typeof lead.score === 'number';
  const priority = review ? 'Hot · check failed, wants review'
    : wantsFull ? 'Hot · asked for full report'
      : scored && lead.score < 55 && lead.phone ? 'Hot'
        : (scored && lead.score < 70) || lead.phone ? 'Warm' : 'Cool';
  const opener = review
    ? `We tried to check ${lead.url} but could not open it (${lead.reason || 'no answer'}). Offer a manual DPDP review.`
    : gap ? `We checked ${lead.url}: "${gap.title}" ${gap.status === 'fail' ? 'failed' : 'needs review'}. ${gap.detail}` : '';
  return {
    ...lead, grade: scored ? gradeOf(lead.score) : '', risk: result.risk || '', priority,
    gap: review ? `Check failed: ${lead.reason || 'site did not open'}` : gap?.title || '', opener,
  };
}
