import { policyUnread, RULES, topGaps } from './checks.js';

// How many issues the free summary names.
export const FREE_ISSUES = 3;
// How long a site keeps the same free issues. After this a check starts afresh.
export const KEEP_SHOWN_DAYS = 90;

const OPEN = new Set(['fail', 'review']);
const DAY = 86_400_000;

// Checks whose rules changed since a given rules version. A change in their result between
// two checks on different rules may come from us, not the site, so it is not reported.
function changedSince(version) {
  return new Set(Object.entries(RULES.changed)
    .filter(([v]) => Number(v) > version)
    .flatMap(([, ids]) => ids));
}

// Compares a new check with the site's previous one, so a returning visitor sees what changed.
// Only issues in `visible` are named when they get worse; others are counted, because the
// free summary does not reveal them.
export function compare(previous, result, visible = []) {
  const before = previous?.result;
  if (!before || typeof before.score !== 'number' || typeof result.score !== 'number') return null;
  const rulesBefore = before.rulesVersion || 1;
  // One time we could read the policy and the other time not: the two scores measure different things.
  const unread = (r) => (r.rulesVersion >= 3 ? policyUnread(r.findings || []) : (r.findings || []).some((f) => f.id === 'policy-exists' && f.status === 'review'));
  if (unread(before) !== unread(result)) return null;
  const skip = changedSince(rulesBefore);
  const shown = new Set(visible);
  const old = new Map((before.findings || []).map((f) => [f.id, f]));
  const fixed = [];
  const worse = [];
  let worseCount = 0;
  for (const f of result.findings || []) {
    const was = old.get(f.id);
    if (!was || skip.has(f.id) || f.unknown || was.unknown) continue;
    if (OPEN.has(was.status) && f.status === 'pass') fixed.push(f.title);
    else if (was.status === 'pass' && OPEN.has(f.status)) {
      worseCount += 1;
      if (shown.has(f.id)) worse.push(f.title);
    }
  }
  return {
    previous: { score: before.score, grade: before.grade, checked: previous.created },
    change: result.score - before.score,
    // Our checks changed since the earlier one, so part of the score change is ours.
    rulesChanged: rulesBefore !== (result.rulesVersion || 1),
    fixed: fixed.slice(0, 6),
    fixedCount: fixed.length,
    worse: worse.slice(0, 6),
    worseCount,
    open: (result.findings || []).filter((f) => OPEN.has(f.status)).length,
  };
}

// Which issues the free summary shows. A site's first check picks its top three; checks in
// the next KEEP_SHOWN_DAYS keep showing those same three (fixed ones turn green), so fixing
// them and checking again does not reveal three new ones for free.
export function shownIds(previous, result, count = FREE_ISSUES, now = Date.now()) {
  const before = previous?.result;
  const recent = previous?.created && now - new Date(previous.created).getTime() < KEEP_SHOWN_DAYS * DAY;
  const inherited = before && recent ? (before.shownIds || topGaps(before.findings || [], count).map((f) => f.id)) : [];
  const current = new Map((result.findings || []).map((f) => [f.id, f]));
  const kept = inherited.filter((id) => current.has(id) && current.get(id).status !== 'na');
  return kept.length ? kept : topGaps(result.findings || [], count).map((f) => f.id);
}

// The issues a check shows for free: still-open ones first, then ones fixed since.
export function visibleIssues(result) {
  const byId = new Map((result.findings || []).map((f) => [f.id, f]));
  const ids = result.shownIds || topGaps(result.findings || [], FREE_ISSUES).map((f) => f.id);
  const shown = ids.map((id) => byId.get(id)).filter(Boolean);
  const open = shown.filter((f) => OPEN.has(f.status));
  const fixed = shown.filter((f) => f.status === 'pass').map((f) => ({ ...f, status: 'fixed' }));
  const total = (result.findings || []).filter((f) => OPEN.has(f.status)).length;
  return { list: [...open, ...fixed], hidden: Math.max(0, total - open.length) };
}
