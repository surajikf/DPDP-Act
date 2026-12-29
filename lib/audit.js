// One full check of a website: scan, compare with the last check, save. Used by the public page and by
// "Audit a website" in the admin, so both always give the same result.
import { lastScan, saveScan, siteKey } from './db.js';
import { compare, shownIds } from './progress.js';
import { scan } from './scanner.js';

const MAX_RUNNING = 2;
let running = 0;
export const busy = () => running >= MAX_RUNNING;

// send gets each step while the check runs: (type, text, tone).
export async function audit(url, send = () => {}) {
  running += 1;
  try {
    // A returning site: say so when the lookup answers, and compare once the check is
    // done. The lookup runs alongside the scan, so a slow database never delays the start.
    let scanning = true;
    const earlierLookup = lastScan(siteKey(url)).catch(() => null);
    earlierLookup.then((earlier) => {
      if (!scanning || earlier?.result?.score == null) return;
      const day = new Date(earlier.created).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
      send('found', `Checked before on ${day} (score ${earlier.result.score}). We will show what changed.`, 'info');
    });
    const result = await scan(url, send).finally(() => { scanning = false; });
    const earlier = await earlierLookup;
    const finalSite = siteKey(result.finalUrl);
    const previous = finalSite === siteKey(url) ? earlier : await lastScan(finalSite).catch(() => null);
    result.shownIds = shownIds(previous, result);
    const progress = compare(previous, result, result.shownIds);
    return { id: await saveScan(result), result, progress };
  } finally { running -= 1; }
}
