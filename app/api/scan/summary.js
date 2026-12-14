import { topGaps } from '../../../lib/checks.js';
import { percentileOf, scanHistory, siteKey } from '../../../lib/db.js';

// The free summary. Fixes, the plan and the full findings stay with IKF.
export async function summary(id, result, progress = null) {
  const pick = (keys) => Object.fromEntries(keys.map((k) => [k, result[k]]));
  return {
    id,
    url: result.finalUrl,
    ...pick(['score', 'grade', 'title', 'verdict', 'risk', 'riskReason', 'coverage', 'exposure', 'exposureCrore',
      'projection', 'checks', 'areas', 'counts', 'facts', 'durationSec']),
    pages: result.pagesChecked.length,
    percentile: await percentileOf(result.score).catch(() => null),
    progress,
    checkedAt: result.scannedAt,
    // Earlier and later checks of the same site, each openable by its id.
    history: await scanHistory(siteKey(result.finalUrl)).catch(() => []),
    hidden: Math.max(0, result.counts.fail + result.counts.review - 3),
    gaps: topGaps(result.findings).map(({ title, status, detail, law, penalty, severity }) => ({ title, status, detail, law, penalty, severity })),
  };
}
