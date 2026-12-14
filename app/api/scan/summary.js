import { percentileOf, scanHistory, siteKey } from '../../../lib/db.js';
import { visibleIssues } from '../../../lib/progress.js';

// The free summary. Fixes, the plan and the full findings stay with IKF.
export async function summary(id, result, progress = null) {
  const pick = (keys) => Object.fromEntries(keys.map((k) => [k, result[k]]));
  // The issues picked on the site's first check (see shownIds), open first, then fixed.
  const { list, hidden } = visibleIssues(result);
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
    // Open issues the free summary does not name.
    hidden,
    gaps: list.map(({ title, status, detail, law, penalty, severity }) => ({ title, status, detail, law, penalty, severity })),
  };
}
