import { percentileOf, scanHistory, siteKey } from '../../../lib/db.js';
import { headingOf, meaningOf, plainDetail } from '../../../lib/plain.js';
import { visibleIssues } from '../../../lib/progress.js';

const shortLinks = (text) => text.replace(/^These start tracking before visitors agree: /, 'We found ').replace(/^The form does not say.*For example: /, 'See for example ').replace(/https?:\/\/(?:www\.)?(\S+?)\/?(?=[\s,;]|$)/g, '$1');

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
    // In plain words: what is wrong, what it means, then what we found.
    gaps: list.map((f) => ({ title: headingOf(f), meaning: meaningOf(f), status: f.status, detail: shortLinks(plainDetail(f)), law: f.law, penalty: f.penalty, severity: f.severity })),
  };
}
