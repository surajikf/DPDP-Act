// How fast a website's home page is, from Google PageSpeed Insights (API v5). One test for phones and
// one for computers. The newest result of each website is kept in the speed table.
// Needs PAGESPEED_API_KEY, a free Google key. Without it nothing is tested, and the reports say so.
import { getSpeed, saveSpeed, siteKey } from './db.js';

const API = 'https://www.googleapis.com/pagespeedonline/v5/runPagespeed';
const TIME_LIMIT = 90_000; // Google opens the website itself, which often takes 20 to 40 seconds
const RETRY_BEFORE = 35_000;
const FRESH = 24 * 3_600_000; // a result this young is not tested again by itself
const RUNNING = 3 * 60_000; // a test that takes longer has stopped

const apiKey = () => (process.env.PAGESPEED_API_KEY || '').trim();
export const speedOn = () => Boolean(apiKey());

// ---------- Reading Google's answer ----------

export const METRICS = [
  ['first-contentful-paint', 'First text or picture appears', 's'], ['largest-contentful-paint', 'Main content is visible', 's'], ['speed-index', 'Page looks complete', 's'],
  ['total-blocking-time', 'Page does not react to taps', 'ms'], ['cumulative-layout-shift', 'Content jumps while loading', ''],
];
// What slows a page down, in plain words: what is wrong, and what to do. The newer names of the same
// audits end in "-insight". Anything not listed here is left out rather than shown in Google's jargon.
const same = (ids, wrong, fix) => ids.map((id) => [id, { wrong, fix }]);
export const CAUSES = Object.fromEntries([
  same(['render-blocking-resources', 'render-blocking-insight'], 'Some files hold up the page before anything can be shown', 'Load these styles and scripts later, or only where they are needed.'),
  same(['uses-optimized-images', 'modern-image-formats', 'uses-responsive-images', 'efficient-animated-content', 'image-delivery-insight'], 'Pictures are larger than they need to be', 'Resize the pictures and save them in a modern format such as WebP.'),
  same(['offscreen-images'], 'Pictures far down the page load too early', 'Load pictures only when the visitor scrolls to them.'),
  same(['unused-javascript'], 'Scripts are loaded that this page does not use', 'Remove old plugins and tools, and load the others only where needed.'),
  same(['unused-css-rules'], 'Styles are loaded that this page does not use', 'Load only the styles this page needs.'),
  same(['unminified-javascript', 'unminified-css'], 'Code files are not made compact', 'Switch on compact (minified) files in the website’s settings or build.'),
  same(['uses-text-compression'], 'Text files are sent without compression', 'Switch on compression (Brotli or gzip) on the server.'),
  same(['server-response-time', 'document-latency-insight'], 'The server takes long to answer', 'Improve the hosting and switch on page caching.'),
  same(['redirects'], 'Visitors are sent through extra addresses first', 'Point links and settings straight to the final address.'),
  same(['uses-long-cache-ttl', 'cache-insight'], 'Returning visitors download the same files again', 'Tell browsers to keep files that rarely change.'),
  same(['duplicated-javascript', 'duplicated-javascript-insight'], 'The same script is loaded more than once', 'Load each script library once.'),
  same(['legacy-javascript', 'legacy-javascript-insight'], 'Extra code is sent for very old browsers', 'Build the scripts for today’s browsers.'),
  same(['third-party-summary', 'third-parties-insight'], 'Outside tools slow the page down', 'Remove tools nobody uses and start the others later.'),
  same(['mainthread-work-minimization', 'bootup-time'], 'The phone or computer has too much work to do', 'Cut down scripts and split long tasks.'),
  same(['dom-size', 'dom-size-insight'], 'The page has too many parts', 'Simplify the page and load long lists step by step.'),
  same(['font-display', 'font-display-insight'], 'Text stays hidden until its font arrives', 'Show the text in a normal font until the font is ready.'),
  same(['total-byte-weight'], 'The page is very heavy to download', 'Make pictures, videos and scripts smaller.'),
  same(['lcp-lazy-loaded', 'prioritize-lcp-image', 'lcp-discovery-insight'], 'The main picture starts loading too late', 'Load the main picture first.'),
].flat());

const number = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : null);
export function metricText(value, unit) {
  if (unit === 's') return `${(value / 1000).toFixed(1)} s`;
  return unit === 'ms' ? `${Math.round(value).toLocaleString('en-IN')} ms` : value.toFixed(2);
}
const stateOf = (score) => (score >= 0.9 ? 'good' : score >= 0.5 ? 'fair' : 'bad');
const REAL = [['LARGEST_CONTENTFUL_PAINT_MS', 'Main content is visible', 's'], ['INTERACTION_TO_NEXT_PAINT', 'Page reacts to a tap', 'ms'], ['CUMULATIVE_LAYOUT_SHIFT_SCORE', 'Content jumps while loading', '']];
const REAL_STATE = { FAST: 'good', AVERAGE: 'fair', SLOW: 'bad' };

export function readResult(data) {
  const lab = data?.lighthouseResult;
  const score = number(lab?.categories?.performance?.score);
  if (score === null || lab.runtimeError?.code && lab.runtimeError.code !== 'NO_ERROR') return { error: 'unreadable' };
  const audits = lab.audits || {};
  // A website that blocks the test answers with a small "are you a robot" page. Its speed says nothing.
  const page = (audits['network-requests']?.details?.items || []).find((r) => r.resourceType === 'Document' && !(r.statusCode >= 300 && r.statusCode < 400));
  if (page?.statusCode >= 400 || (lab.runWarnings || []).some((w) => /status code: [45]\d\d/i.test(w))) return { error: 'blocked' };
  const causes = new Map();
  for (const [id, words] of Object.entries(CAUSES)) {
    const audit = audits[id];
    if (!audit || number(audit.score) === null || audit.score >= 0.9) continue;
    const gains = Object.values(audit.metricSavings || {}).map(number).filter((n) => n !== null);
    const ms = Math.max(0, number(audit.details?.overallSavingsMs) ?? 0, ...gains);
    const bytes = Math.max(0, number(audit.details?.overallSavingsBytes) ?? 0);
    const before = causes.get(words.wrong);
    causes.set(words.wrong, { ...words, ms: Math.max(ms, before?.ms || 0), bytes: Math.max(bytes, before?.bytes || 0), low: Math.min(audit.score, before?.low ?? 1) });
  }
  const real = data.loadingExperience?.metrics || {};
  const visitors = REAL.map(([id, name, unit]) => {
    const m = real[id];
    const value = number(m?.percentile);
    return value === null || !REAL_STATE[m.category] ? null : { name, value: metricText(unit ? value : value / 100, unit), state: REAL_STATE[m.category] };
  }).filter(Boolean);
  return {
    score: Math.round(score * 100),
    metrics: METRICS.map(([id, name, unit]) => {
      const value = number(audits[id]?.numericValue);
      return value === null ? null : { id, name, value: metricText(value, unit), state: number(audits[id].score) === null ? '' : stateOf(audits[id].score) };
    }).filter(Boolean),
    causes: [...causes.values()].sort((a, b) => b.ms - a.ms || b.bytes - a.bytes || a.low - b.low).slice(0, 6).map(({ low: _, ...c }) => ({ ...c, ms: Math.round(c.ms), bytes: Math.round(c.bytes) })),
    ...(visitors.length && { visitors, wholeSite: data.loadingExperience.origin_fallback === true }),
  };
}

// ---------- Asking Google ----------

// Why a test failed, as a short name. The words for it are in WHY.
export const WHY = {
  key: 'Google did not accept our speed test key.', limit: 'Google’s limit for speed tests is reached for now.', site: 'Google could not open the website.', blocked: 'The website blocks Google’s speed test.',
  slow: 'The test took too long.', unreadable: 'Google could not measure the website.', other: 'Google’s speed test did not answer.',
};
async function ask(url, strategy, signal) {
  const query = new URLSearchParams({ url, strategy, category: 'performance', locale: 'en' });
  const started = Date.now();
  for (;;) {
    try {
      // The key goes in a header, so that it is never part of an address in a log.
      const response = await fetch(`${API}?${query}`, { headers: { 'X-Goog-Api-Key': apiKey() }, signal });
      if (response.ok) return readResult(await response.json());
      const problem = await response.json().catch(() => ({}));
      const said = String(problem.error?.message || '');
      // Google's own tests fail now and then, and work a moment later.
      if (response.status >= 500 && Date.now() - started < RETRY_BEFORE) { await new Promise((r) => { setTimeout(r, 1500); }); continue; }
      return { error: response.status === 429 || /quota/i.test(said) ? 'limit' : response.status === 403 || /api key/i.test(said) ? 'key' : /lighthouse|FAILED_DOCUMENT|ERRORED_DOCUMENT|DNS|unreachable/i.test(said) ? 'site' : 'other' };
    } catch (error) {
      return { error: ['TimeoutError', 'AbortError'].includes(error.name) ? 'slow' : 'other' };
    }
  }
}
// Only the address of the page: anything after ? could hold someone's details.
const plainAddress = (url) => { const { origin, pathname } = new URL(url); return origin + pathname; };

export async function testSpeed(url, now = new Date()) {
  const signal = AbortSignal.timeout(TIME_LIMIT);
  const address = plainAddress(url);
  const [mobile, desktop] = await Promise.all([ask(address, 'mobile', signal), ask(address, 'desktop', signal)]);
  return { url: address, tested: now.toISOString(), mobile, desktop };
}

// ---------- Kept per website ----------

export const worked = (speed) => Boolean(speed && (speed.mobile?.score != null || speed.desktop?.score != null));
export const isRunning = (speed, now = Date.now()) => Boolean(speed?.running) && now - Date.parse(speed.running) < RUNNING;
export const speedFor = async (host) => {
  const kept = await getSpeed(host);
  return kept ? { ...kept, running: isRunning(kept) ? kept.running : '' } : null;
};

// Tests a website and keeps the result. An older good result stays when the new test fails.
// Returns what is kept, or null when nothing was started.
export async function runSpeed(url, { force = false } = {}) {
  const host = siteKey(url);
  if (!speedOn() || !host) return null;
  const before = await getSpeed(host);
  if (isRunning(before)) return null;
  if (!force && worked(before) && Date.now() - Date.parse(before.tested) < FRESH) return before;
  const { running: _, failed: __, ...old } = before || {};
  await saveSpeed(host, { ...old, running: new Date().toISOString() });
  let result;
  try { result = await testSpeed(url); } catch (error) { console.error('Speed test:', error.message); result = { mobile: { error: 'other' }, desktop: { error: 'other' } }; }
  const kept = worked(result) ? result : { ...(worked(old) ? old : result), failed: result.mobile.error || result.desktop.error };
  if (!worked(result)) console.error(`Speed test of ${host} failed: ${kept.failed}`);
  await saveSpeed(host, kept);
  return kept;
}
