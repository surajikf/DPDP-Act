// Compares a new check with the site's previous one, so a returning visitor sees what changed.
const OPEN = new Set(['fail', 'review']);

export function compare(previous, result) {
  const before = previous?.result;
  if (!before || typeof before.score !== 'number' || typeof result.score !== 'number') return null;
  const old = new Map((before.findings || []).map((f) => [f.id, f]));
  const fixed = [];
  const worse = [];
  for (const f of result.findings || []) {
    const was = old.get(f.id);
    if (!was) continue;
    if (OPEN.has(was.status) && f.status === 'pass') fixed.push(f.title);
    else if (was.status === 'pass' && OPEN.has(f.status)) worse.push(f.title);
  }
  return {
    previous: { score: before.score, grade: before.grade, checked: previous.created },
    change: result.score - before.score,
    fixed: fixed.slice(0, 6),
    fixedCount: fixed.length,
    worse: worse.slice(0, 6),
    worseCount: worse.length,
    open: (result.findings || []).filter((f) => OPEN.has(f.status)).length,
  };
}
