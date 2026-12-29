'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { CHECK_PATH, withBase } from '../lib/base.js';
import { CONSENT } from '../lib/consent.js';
import { resultPath } from '../lib/share.js';
const LABEL = { pass: 'Good', fail: 'Fix', review: 'Check', na: 'Not needed', fixed: '✓ Fixed' };
const STEPS = [
  'Opening your website',
  'Checking if visitors are tracked before they agree',
  'Reading your privacy policy and contact pages',
  'Working out your score',
];
const GRADE_TEXT = {
  A: 'Well prepared. Just a few small things to check.',
  B: 'A good start, with a few things to fix.',
  C: 'Partly ready. Some things need fixing before May 2027.',
  D: 'Not ready yet. Some important things are missing.',
  F: 'Not ready. Most of the basics are missing.',
};

// Errors written for visitors. Anything else is shown as a generic message.
const friendly = (message) => Object.assign(new Error(message), { friendly: true });
const messageFor = (error) => (error?.friendly && error.message) ? error.message : 'Something went wrong. Please try again.';

const OFFLINE = 'We could not reach our server. Check your internet connection and try again.';

async function post(url, body, { signal } = {}) {
  try {
    return await fetch(withBase(url), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
  } catch (error) {
    if (error.name === 'AbortError' || error.name === 'TimeoutError') throw friendly('This took too long. Please try again.');
    throw friendly(OFFLINE);
  }
}

async function failure(response) {
  const data = await response.json().catch(() => ({}));
  if (data.error) return friendly(data.error);
  if (response.status === 429) return friendly('Too many requests right now. Please try again in a little while.');
  if (response.status >= 500) return friendly('Our checker hit a problem. Please try again in a minute.');
  return friendly('Something went wrong. Please try again.');
}

// Reads the scan's line-by-line progress stream.
async function streamScan(body, onEvent) {
  // The server stops a check after about three minutes; give up a little after that.
  const response = await post('/api/scan', body, { signal: AbortSignal.timeout(240_000) });
  if (!response.ok) throw await failure(response);
  if (!response.body) throw friendly('Your browser could not read the result. Please try a current version of Chrome, Edge, Safari or Firefox.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let savedId = '';
  for (;;) {
    let chunk;
    try {
      chunk = await reader.read();
    } catch {
      if (savedId) return savedSummary(savedId);
      throw friendly(typeof navigator !== 'undefined' && navigator.onLine === false
        ? 'Your internet connection dropped during the check. Reconnect and run it again.'
        : 'We lost the connection to our checker part-way through. Please run the check again; it usually works on the second try.');
    }
    const { value, done } = chunk;
    buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.trim()) continue;
      let event;
      try { event = JSON.parse(line); } catch { continue; }
      if (event.type === 'error') {
        throw Object.assign(friendly(event.error), {
          review: event.review === true, reason: event.reason || '',
          seen: event.kind ? { kind: event.kind, status: event.status || 0, preview: typeof event.preview === 'string' && event.preview.startsWith('data:image/') ? event.preview : '' } : null,
        });
      }
      if (event.type === 'done') return event.summary;
      if (event.type === 'saved') { savedId = String(event.id || ''); continue; }
      onEvent(event);
    }
    if (done) {
      if (savedId) return savedSummary(savedId);
      throw friendly('The check stopped unexpectedly. Please try again.');
    }
  }
}

// The check finished and was saved, but the connection closed before its result
// arrived. Fetch the saved result, retrying briefly in case the network is recovering.
async function savedSummary(id) {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(withBase(`/api/scan?id=${encodeURIComponent(id)}`), { cache: 'no-store', signal: AbortSignal.timeout(20_000) });
      if (response.ok) return (await response.json()).summary;
      if (response.status < 500) break;
    } catch { /* try again */ }
    await new Promise((resolve) => { setTimeout(resolve, 1500 * attempt); });
  }
  throw friendly('Your check finished, but we lost the connection before the result arrived. Please run it again; it usually works on the second try.');
}

const gradeLetter = (score) => (score >= 85 ? 'A' : score >= 70 ? 'B' : score >= 55 ? 'C' : score >= 40 ? 'D' : 'F');

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Counts up from 0 to the target once, for the score reveal.
function useCountUp(target, duration = 1200) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (reducedMotion()) { setValue(target); return undefined; }
    let frame;
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      setValue(Math.round(target * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);
  return value;
}

// True one frame after mount, so CSS transitions can run from zero.
function useShown() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  return shown;
}

function Gauge({ score, grade }) {
  const value = useCountUp(score);
  const shown = useShown();
  const r = 52;
  const length = 2 * Math.PI * r;
  return (
    <svg className={`gauge grade-${grade}`} viewBox="0 0 120 120" role="img" aria-label={`Score ${score} out of 100, grade ${grade}`}>
      <circle cx="60" cy="60" r={r} className="gauge-track" />
      <circle cx="60" cy="60" r={r} className="gauge-value" strokeDasharray={length}
        strokeDashoffset={shown ? length * (1 - score / 100) : length} transform="rotate(-90 60 60)" />
      <text x="60" y="58" className="gauge-grade">{grade}</text>
      <text x="60" y="82" className="gauge-score">{value} / 100</text>
    </svg>
  );
}

const DEADLINE = new Date('2027-05-13T00:00:00+05:30');

// Typical time to fix a website, and the latest comfortable start date before the deadline.
const FIX_WEEKS = [6, 10];
const START_BY = new Date(DEADLINE.getTime() - FIX_WEEKS[1] * 7 * 86_400_000);
// Every date and time is shown in Indian Standard Time, whatever the visitor's device is set to.
const IST = 'Asia/Kolkata';
const dateText = (d) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: IST });
const istDay = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: IST }); // YYYY-MM-DD in IST

// Pop-up behaviour: move focus in, keep Tab inside, close on Escape, lock page scroll,
// and hand focus back to whatever opened it.
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';
function useDialog(ref, open, onClose) {
  // The latest onClose, so a parent re-render does not re-run the effect and move focus.
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return undefined;
    const opener = document.activeElement;
    const items = () => [...(ref.current?.querySelectorAll(FOCUSABLE) || [])].filter((el) => el.getClientRects().length);
    const onKey = (e) => {
      if (e.key === 'Escape') { close.current(); return; }
      if (e.key !== 'Tab') return;
      const list = items();
      if (!list.length) { e.preventDefault(); return; }
      const first = list[0];
      const last = list[list.length - 1];
      if (e.shiftKey && (document.activeElement === first || !ref.current.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !ref.current.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    items()[0]?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      if (opener && document.contains(opener)) opener.focus();
    };
  }, [ref, open]);
}

function GradeChip({ grade, score }) {
  return <span className={`grade-chip grade-${grade}`}><b>{grade}</b>{score}<small>/100</small></span>;
}

function sinceWhen(iso) {
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms)) return 'your last check';
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return `your last check ${minutes <= 1 ? 'a minute' : `${minutes} minutes`} ago`;
  // Today and yesterday by the Indian calendar, not by 24-hour blocks.
  if (istDay(iso) === istDay(Date.now())) return 'your last check earlier today';
  if (istDay(iso) === istDay(Date.now() - 86_400_000)) return `your last check yesterday at ${new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: IST })}`;
  return `your last check on ${new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: IST })}`;
}

// A returning site: what changed since its previous check.
function SinceLast({ progress, grade, score, children }) {
  const { previous, change, fixed, fixedCount, worse, worseCount, open, rulesChanged } = progress;
  const tone = change > 0 ? 'up' : change < 0 ? 'down' : 'same';
  const more = (list, count) => (count > list.length ? <li className="more">and {count - list.length} more</li> : null);
  const headline = change > 0
    ? `Good progress: ${fixedCount ? `${fixedCount} issue${fixedCount === 1 ? '' : 's'} fixed, ` : ''}score up ${change} point${change === 1 ? '' : 's'}.${rulesChanged ? ' Our checks have changed since then, so part of this change comes from us.' : ''}`
    : change < 0
      ? `Your score dropped ${-change} point${change === -1 ? '' : 's'}.${rulesChanged ? ' Our checks have changed since then, so part of this change comes from us, not your website.' : ' Something on the website has changed.'}`
      : `Some checks changed, but the score is still ${score}/100.`;
  // Nothing changed: one quiet line instead of "D 40 → D 40, 0".
  if (!change && !fixedCount && !worseCount) {
    return (
      <div className="since same quiet">
        <p className="since-quiet">
          <span className="since-dot" aria-hidden="true" />
          <span><b>No change since {sinceWhen(previous.checked)}.</b> Still {grade} {score}/100{open > 0 ? `, with ${open} issue${open === 1 ? '' : 's'} open` : ''}.</span>
        </p>
        {children}
      </div>
    );
  }
  return (
    <div className={`since ${tone}`}>
      <span className="impact-label">Since {sinceWhen(previous.checked)}</span>
      {/* The score move, only when the score actually moved. */}
      {change !== 0 && (
        <div className="uplift-row">
          <GradeChip grade={previous.grade} score={previous.score} />
          <span className="arrow" aria-hidden="true">→</span>
          <GradeChip grade={grade} score={score} />
          <strong className="delta">{change > 0 ? '+' : ''}{change}</strong>
        </div>
      )}
      <p>{headline} {open > 0 ? `${open} issue${open === 1 ? '' : 's'} still open.` : 'No open issues left.'}</p>
      {fixed.length > 0 && (
        <ul className="since-list fixed" aria-label="Fixed since then">{fixed.map((t) => <li key={t}>{t}</li>)}{more(fixed, fixedCount)}</ul>
      )}
      {worseCount > 0 && (
        <ul className="since-list worse" aria-label="New problems since then">
          {worse.map((t) => <li key={t}>{t}</li>)}
          {worseCount > worse.length && <li className="more">{worse.length ? `and ${worseCount - worse.length} more` : `${worseCount} new problem${worseCount === 1 ? '' : 's'}`}, listed in your full audit</li>}
        </ul>
      )}
      {children}
    </div>
  );
}

const whenText = (iso) => `${new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: IST })} IST`;

function History({ summary }) {
  const [all, setAll] = useState(false);
  const [shown, setShown] = useState(false);
  const [open, setOpen] = useState(null); // { id, summary?, error? }
  const list = summary.history || [];
  if (list.length < 2) return null;
  const rows = all ? list : list.slice(0, 4);
  // Score over time, oldest first, as a thin line.
  const scores = list.slice(0, 30).map((h) => h.score).reverse();
  const lo = Math.min(...scores) - 4;
  const hi = Math.max(...scores) + 4;
  const point = (v, i) => `${(i / Math.max(1, scores.length - 1)) * 120},${26 - ((v - lo) / Math.max(1, hi - lo)) * 22}`;
  const best = Math.max(...list.map((h) => h.score));
  const first = list[list.length - 1];

  async function view(id) {
    setOpen({ id });
    try {
      const response = await fetch(withBase(`/api/scan?id=${encodeURIComponent(id)}`), { cache: 'no-store', signal: AbortSignal.timeout(20_000) });
      if (!response.ok) throw await failure(response);
      setOpen({ id, summary: (await response.json()).summary });
    } catch (e) {
      setOpen({ id, error: messageFor(e) });
    }
  }

  return (
    <div className="history">
      <div className="history-head">
        <span className="impact-label">Check history · {list.length} checks</span>
        <svg className="trend" viewBox="-3 0 126 30" width="126" height="30" role="img" aria-label={`Score went from ${first.score} to ${list[0].score}`}>
          <polyline points={scores.map(point).join(' ')} fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          <circle cx={point(scores[scores.length - 1], scores.length - 1).split(',')[0]} cy={point(scores[scores.length - 1], scores.length - 1).split(',')[1]} r="2.5" fill="currentColor" />
        </svg>
        <span className="history-facts">First {first.score} · Best {best} · Now {list[0].score}</span>
        <button type="button" className="linklike history-toggle" aria-expanded={shown} onClick={() => setShown((v) => !v)}>{shown ? 'Hide list' : 'Show list'}</button>
      </div>
      {shown && (<>
      <ol className="history-list">
        {rows.map((h, i) => {
          const before = list[list.indexOf(h) + 1];
          const change = before ? h.score - before.score : null;
          const current = h.id === summary.id;
          return (
            <li key={h.id} className={current ? 'current' : ''} style={{ '--delay': `${i * 60}ms` }}>
              <span className="history-when">{whenText(h.created)}</span>
              <GradeChip grade={gradeLetter(h.score)} score={h.score} />
              <span className={`history-change ${change > 0 ? 'up' : change < 0 ? 'down' : ''}`}>{change === null ? 'First check' : change === 0 ? 'No change' : `${change > 0 ? '+' : ''}${change}`}</span>
              {current ? <span className="history-now">This check</span> : <button type="button" className="button ghost small" onClick={() => view(h.id)}>View</button>}
            </li>
          );
        })}
      </ol>
      {list.length > rows.length && <button type="button" className="linklike" onClick={() => setAll(true)}>Show all {list.length} checks</button>}
      </>)}
      {open && <PastCheck state={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

// An earlier check, shown the way it looked then: its score card and its biggest risks.
function PastCheck({ state, onClose }) {
  const dialog = useRef(null);
  useDialog(dialog, true, onClose);
  const past = state.summary;
  // Rendered on <body>: inside the animated score card a fixed pop-up would scroll with the card.
  return createPortal(
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal wide" ref={dialog} role="dialog" aria-modal="true" aria-label="Earlier check">
        {/* A fixed bar with the date and close button; only the report below it scrolls. */}
        <div className="modal-bar">
          <div>
            <span className="modal-bar-label">Earlier check</span>
            <strong>{past ? whenText(past.checkedAt || past.history?.find((h) => h.id === past.id)?.created) : 'Loading…'}</strong>
          </div>
          <button type="button" className="modal-x" onClick={onClose} aria-label="Close">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        <div className="modal-body">
        {!past && !state.error && <p className="muted">Loading that check…</p>}
        {state.error && <p className="error" role="alert">{state.error}</p>}
        {past && (
          <>
            <Summary summary={past} past />
            {past.gaps.length > 0 && (
              <>
                <h3 className="result-h">Biggest risks then</h3>
                <ul className="findings">{past.gaps.map((gap) => <Finding key={gap.title} item={gap} />)}</ul>
              </>
            )}
          </>
        )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

// Plain observations from the scan, each marked good, bad or neutral.
const SEEN_ORDER = { bad: 0, neutral: 1, good: 2 };

function observations(facts) {
  const list = [];
  const trackers = facts.trackers || [];
  if (facts.trackersWait) list.push(['neutral', `${trackers.join(', ')} loaded`, 'Seems to wait for permission']);
  else if (trackers.length || facts.trackingCookies) {
    list.push(['bad', `${trackers.length || facts.trackingCookies} tracker${(trackers.length || facts.trackingCookies) === 1 ? ' starts' : 's start'} before visitors agree`, trackers.join(', ')]);
  } else list.push(['good', 'No tracking before visitors agree', '']);
  if (facts.banner) list.push(['good', 'Cookie banner shown', '']);
  else if (facts.consentTools?.length) list.push(['neutral', `${facts.consentTools.join(', ')} installed`, 'We could not see its banner']);
  else list.push([trackers.length ? 'bad' : 'neutral', 'No cookie banner', '']);
  if (facts.policyUnread) list.push(['neutral', 'Privacy policy needs a person to read it', '']);
  else if (facts.policyWords) {
    list.push([facts.policyDpdp ? 'good' : 'bad', facts.policyDpdp ? 'Policy mentions the DPDP Act' : 'Policy does not mention the DPDP Act', `${facts.policyWords.toLocaleString('en-IN')} words`]);
    if (facts.policyYear) list.push([(facts.policyOld === undefined ? facts.policyYear < 2025 : facts.policyOld) ? 'bad' : facts.policyOld === null ? 'neutral' : 'good', `Policy last updated ${facts.policyYear}`, '']);
  } else list.push(['bad', 'No readable privacy policy', '']);
  if (facts.forms) list.push(['neutral', `${facts.forms} form${facts.forms === 1 ? '' : 's'} collecting personal data`, '']);
  if (facts.widgets?.length) list.push(['neutral', facts.widgets.join(', '), 'Collects data outside your forms']);
  if (facts.thirdParties !== undefined) list.push([facts.thirdParties > 12 ? 'bad' : 'neutral', `${facts.thirdParties} outside services contacted`, '']);
  return list;
}

function Finding({ item }) {
  return (
    <li className={`finding ${item.status}`}>
      <div className="finding-head">
        <span className={`tag ${item.status}`}>{LABEL[item.status]}</span>
        <strong>{item.title}</strong>
        {item.status === 'fail' && item.penalty && <span className="penalty-badge">Fine {item.penalty.split(': ')[0].replace(/^Up/, 'up')}</span>}
      </div>
      {item.meaning && <p>{item.meaning}</p>}
      <p className={item.meaning ? 'found' : undefined}>{item.status === 'fixed' ? 'This was a problem on an earlier check of this website. It is fixed now. Well done.' : item.detail}</p>
      {item.fix && <p className="fix"><b>What to do:</b> {item.fix}</p>}
      {item.locked && (
        <p className="fix locked-fix"><b>What to do:</b> step by step in your complete report</p>
      )}
      {item.law && !['pass', 'na', 'fixed'].includes(item.status) && (
        <p className="meta">Law: DPDP Act, {item.law}</p>
      )}
    </li>
  );
}

// What each stage looks at, and the part of the law it tests.
const STAGES = [
  { title: 'Opening your website', detail: 'Visiting your home page like a new visitor', law: 'Privacy notice' },
  { title: 'Checking if visitors are tracked before they agree', detail: 'Looking for cookies and tracking tools that start too early', law: 'Asking permission' },
  { title: 'Reading your privacy policy and contact pages', detail: 'Who to contact, and how people can see or delete their details', law: 'People’s rights' },
  { title: 'Working out your score', detail: 'Adding up what we found, the biggest risks first', law: 'Fines' },
];

const FACTS = [
  'Fines under the DPDP Act can go up to ₹250 crore for not keeping people’s data safe.',
  'A box that is already ticked does not count as saying yes. People must choose for themselves.',
  'Most of the rules apply from 13 May 2027. Fixing a website usually takes 6–10 weeks.',
  'Every website that collects people’s details must say who to contact with a complaint.',
  'People can ask to see, correct or delete their details, and you must be able to do it.',
  'If data leaks, you must tell the government and every person affected.',
  'For children, you need a parent’s OK first, and no tracking or targeted ads.',
];

const TONE_ICON = { bad: '!', good: '✓', info: 'i' };

// Which of the four stages a scanner message belongs to (-1 if none). Retries stay in their stage.
function stageOf(step) {
  if (!step) return -1;
  const exact = STEPS.indexOf(step);
  if (exact >= 0) return exact;
  if (/^opening|did not answer/i.test(step)) return 0;
  if (/watching what loads|before the visitor agrees/i.test(step)) return 1;
  if (/privacy policy|contact|request pages|pages were slow/i.test(step)) return 2;
  if (/scoring|working out/i.test(step)) return 3;
  return -1;
}

function Progress({ step, found, started, url }) {
  const [now, setNow] = useState(Date.now());
  const [stepTimes, setStepTimes] = useState({});
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);
  const index = stageOf(step);
  const [current, setCurrent] = useState(0);
  useEffect(() => {
    if (index >= 0 && index !== current) {
      setStepTimes((t) => ({ ...t, [current]: Math.max(1, Math.round((Date.now() - (t.start || started)) / 1000)), start: Date.now() }));
      setCurrent(index);
    }
  }, [index, current, started]);

  const elapsed = Math.max(0, Math.round((now - started) / 1000));
  // Each stage fills its share of the bar over time, never quite reaching the next one.
  const inStage = (now - (stepTimes.start || started)) / 1000;
  const percent = Math.min(97, Math.round(((current + Math.min(0.9, inStage / 25)) / STAGES.length) * 100));
  const bad = found.filter((f) => f.tone === 'bad').length;
  const good = found.filter((f) => f.tone === 'good').length;
  const fact = FACTS[Math.floor(elapsed / 7) % FACTS.length];
  const host = (() => { try { return new URL(/^https?:/i.test(url) ? url : `https://${url}`).hostname; } catch { return url; } })();
  const extra = step && !STEPS.includes(step) ? step : '';

  return (
    <section className="card progress live-audit">
      <div className="audit-head">
        <div>
          <span className="live-dot" aria-hidden="true" /> <span className="live-label">Live audit</span>
          <h2>Checking <span className="audit-host">{host}</span></h2>
        </div>
        <div className="audit-clock" aria-label={`${elapsed} seconds`}>{elapsed}s</div>
      </div>

      <div className="audit-bar" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Check progress">
        <span style={{ width: `${percent}%` }} />
      </div>
      <p className="audit-percent">{percent}% · stage {current + 1} of {STAGES.length}{extra ? ` · ${extra}` : ''}</p>

      <div className="audit-grid">
        <ol className="audit-steps" style={{ '--fill': Math.min(current, STAGES.length - 1) / (STAGES.length - 1) }}>
          {STAGES.map((stage, i) => {
            const state = i < current ? 'done' : i === current ? 'active' : 'waiting';
            return (
              <li key={stage.title} className={state}>
                <span className="audit-icon" aria-hidden="true">{state === 'done' ? <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M3.5 8.5l3 3 6-7" /></svg> : i + 1}</span>
                <div>
                  <strong>{stage.title}</strong>
                  <span className="audit-detail">{stage.detail}</span>
                  <span className="audit-law">{stage.law}{state === 'done' && stepTimes[i] ? ` · ${stepTimes[i]}s` : ''}</span>
                </div>
              </li>
            );
          })}
        </ol>

        <div className="audit-feed">
          <div className="feed-top">
            <span className="feed-title"><span className="live-dot" aria-hidden="true" />Live findings</span>
            <span className="feed-now">Now: {STAGES[current].law}</span>
          </div>
          {/* Running totals, with a thin bar showing the share of issues to good signs. */}
          <div className="feed-tally">
            <div className="tally-num bad"><b>{bad}</b><span>issue{bad === 1 ? '' : 's'} spotted</span></div>
            <div className="tally-num good"><b>{good}</b><span>good sign{good === 1 ? '' : 's'}</span></div>
            <div className="tally-split" aria-hidden="true">
              <span className="bad" style={{ flexGrow: bad }} />
              <span className="good" style={{ flexGrow: good }} />
            </div>
          </div>
          {found.length === 0
            ? <p className="audit-waiting">Findings appear here as we spot them…</p>
            : (
              <ul aria-live="polite" aria-label="Findings so far">
                {found.map((f, i) => (
                  <li key={i} className={`tone-${f.tone}`}>
                    <span className="tone-icon" aria-hidden="true">{TONE_ICON[f.tone] || 'i'}</span>{f.text}
                  </li>
                ))}
              </ul>
            )}
          <p className="feed-line" aria-hidden="true"><span>›</span> {(extra || STAGES[current].detail).toLowerCase()}<i className="caret" /></p>
        </div>
      </div>

      <div className="audit-fact" key={fact}>
        <span className="fact-label">Did you know?</span>
        <p>{fact}</p>
      </div>
      <p className="muted small">Slow websites can take up to three minutes. Please keep this page open.</p>
    </section>
  );
}

// One glance: grade, three counts, each area as a bar, what we saw, and three facts that matter.
const siteOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };

// One plain button on the score card. The link and the ways to send it are in a pop-up.
function Share({ summary }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="button ghost small share" aria-haspopup="dialog" onClick={() => setOpen(true)}>Share</button>
      {open && <SharePopup summary={summary} onClose={() => setOpen(false)} />}
    </>
  );
}

function SharePopup({ summary, onClose }) {
  const dialog = useRef(null);
  const field = useRef(null);
  const [copied, setCopied] = useState(false);
  useDialog(dialog, true, onClose);
  const host = siteOf(summary.url);
  const link = `${window.location.origin}${resultPath(summary.id, host)}`;

  async function copy() {
    field.current.select();
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch { setCopied(document.execCommand('copy')); } // the link stays selected, so it can be copied by hand
  }

  return createPortal(
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal share-popup" ref={dialog} role="dialog" aria-modal="true" aria-labelledby="share-title">
        <h2 id="share-title">Share this result</h2>
        <p className="muted">Anyone with this link can see the DPDP score for {host}.</p>
        <input ref={field} readOnly value={link} aria-label="Link to this result" onFocus={(e) => e.target.select()} />
        <div className="share-actions">
          <button type="button" onClick={copy}><span role="status">{copied ? 'Link copied' : 'Copy link'}</span></button>
          <a className="button ghost" href={`https://wa.me/?text=${encodeURIComponent(`DPDP score for ${host}: ${summary.score} out of 100\n${link}`)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
        </div>
        <button type="button" className="modal-close" onClick={onClose} aria-label="Close">×</button>
      </div>
    </div>,
    document.body,
  );
}

function Summary({ summary, past = false }) {
  const shown = useShown();
  const { projection, facts, counts } = summary;
  const uplift = projection ? projection.score - summary.score : 0;
  const [bandAmount] = (summary.exposure || '').split(': ');
  const host = (() => { try { return new URL(summary.url).hostname; } catch { return summary.url; } })();
  const days = Math.max(0, Math.ceil((DEADLINE - Date.now()) / 86_400_000));
  const late = Date.now() > START_BY.getTime();

  return (
    <section className={past ? 'result past' : 'card result reveal'}>
      <div className="result-top">
        <Gauge score={summary.score} grade={summary.grade} />
        <div>
          <p className="muted small">{host} · {summary.checks} checks{summary.durationSec ? ` in ${summary.durationSec}s` : ''}</p>
          {!past && <Share key={summary.id} summary={summary} />}
          <h2>{summary.title || GRADE_TEXT[summary.grade]} <span className={`risk-badge risk-${summary.risk.toLowerCase()}`}>{summary.risk} risk</span></h2>
          {summary.verdict && <p className="verdict">{summary.verdict}</p>}
          <div className="tally">
            <div className="tally-item bad"><b>{counts.fail}</b><span>Problems</span></div>
            <div className="tally-item warn"><b>{counts.review}</b><span>To check</span></div>
            <div className="tally-item good"><b>{counts.pass}</b><span>OK</span></div>
          </div>
        </div>
      </div>

      {!past && summary.progress && (
        <SinceLast progress={summary.progress} grade={summary.grade} score={summary.score}><History summary={summary} /></SinceLast>
      )}
      {!past && !summary.progress && summary.history?.length > 1 && <div className="since same"><History summary={summary} /></div>}

      <h3 className="result-h">Your score by area</h3>
      <ul className="area-bars">
        {summary.areas.map((area, i) => {
          const tone = area.label === 'Strong' ? 'good' : area.label === 'Needs work' ? 'warn' : 'bad';
          return (
            <li key={area.name} className={tone} style={{ '--delay': `${i * 90}ms` }}>
              <span className="area-name">{area.name}</span>
              <span className="bar-track"><span className={`bar-fill grade-${gradeLetter(area.score)}`} style={{ width: shown ? `${Math.max(3, area.score)}%` : '0%' }} /></span>
              <b className="area-score">{area.score}<small>/100</small></b>
              <span className="area-label">{area.label}</span>
            </li>
          );
        })}
      </ul>

      {/* What we saw and what it means, side by side: the facts, then the stakes. */}
      <div className={`insight${facts ? '' : ' solo'}`}>
        {facts && (
          <div className="insight-seen">
            <h3 className="result-h">What we saw on {host}</h3>
            <ul className="seen-list">
              {observations(facts).sort((a, b) => SEEN_ORDER[a[0]] - SEEN_ORDER[b[0]]).map(([state, text, note]) => (
                <li key={text} className={state}>
                  <span className="dot" aria-hidden="true">{state === 'good' ? '✓' : state === 'bad' ? '✕' : 'i'}</span>
                  <span>{text}{note && <small>{note}</small>}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="insight-impact">
          <span className="impact-kicker">What it means for you</span>
          {uplift > 0 ? (
            <div className="impact-hero">
              <p className="impact-line">Fix <b>{projection.quickWins} easy thing{projection.quickWins === 1 ? '' : 's'}</b> and jump <b>+{uplift} points</b></p>
              <div className="uplift-row">
                <GradeChip grade={summary.grade} score={summary.score} />
                <span className="arrow" aria-hidden="true">→</span>
                <GradeChip grade={projection.grade} score={projection.score} />
              </div>
              <div className="jump-bar" aria-hidden="true">
                <span className="jump-next" style={{ width: shown ? `${projection.score}%` : '0%' }} />
                <span className="jump-now" style={{ width: shown ? `${summary.score}%` : '0%' }} />
              </div>
            </div>
          ) : (
            <p className="impact-line">{counts.fail + counts.review ? 'The remaining fixes need some work, and our team can plan them with you.' : 'Your website looks in good shape on everything we can check from outside.'}</p>
          )}
          {(summary.exposure || counts.fail + counts.review > 0) && <div className="impact-stats">
            {summary.exposure && (
              <div className="impact-stat">
                <strong>{bandAmount.replace(/^Up to /, '')}</strong>
                <span>Highest fine for these issues</span>
              </div>
            )}
            {counts.fail + counts.review > 0 && (
              <div className="impact-stat">
                <strong>{days} days</strong>
                <span>Left until 13 May 2027 · {late ? 'start now' : `start by ${START_BY.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: IST })}`}</span>
              </div>
            )}
          </div>}
        </div>
      </div>

      {summary.coverage && summary.coverage !== 'Full' && (
        <p className="note small">Some pages could not be read by our checker, so a few items are marked &ldquo;To check&rdquo;.</p>
      )}
    </section>
  );
}


function LockIcon({ big }) {
  return (
    <svg className={big ? 'lock-icon big' : 'lock-icon'} viewBox="0 0 24 24" aria-hidden="true" width={big ? 44 : 14} height={big ? 44 : 14}>
      <path className="shackle" d="M7 10V7a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <rect x="4" y="10" width="16" height="11" rx="2.5" fill="currentColor" />
      <circle cx="12" cy="15.5" r="1.7" fill="#fff" />
    </svg>
  );
}

// The biggest risks in full, the rest blurred behind a lock. Opening the lock shows the form
// and our phone and email. Once the form is sent, the lock turns into "with our team".
// Neutral on purpose: it stands in the page before we know anything, so it must be true for every website.
const TEASER_ROWS = [
  ['The next point from your full audit', 'fail', 'Our team explains each point of your audit in plain words on a call.'],
  ['One more point from your full audit, in plain words', 'fail', 'For each point you get what it means and what to change.'],
  ['What to do first, and what can wait until later', 'review', 'Your plan puts the most important changes at the top.'],
  ['Who can make each change', 'review', 'Some changes are for your web team, and others are for your legal adviser.'],
  ['How to be ready before the law applies', 'review', 'Your plan shows the steps in order, with time for each one.'],
];

function Teaser({ summary, onOpen, sent }) {
  const { gaps, hidden } = summary;
  const rows = Math.min(5, Math.max(3, hidden));
  const fixed = gaps.filter((g) => g.status === 'fixed').length;
  const open = gaps.length - fixed;
  const heading = fixed && !open ? `${fixed === 1 ? 'The issue' : `All ${fixed} issues`} from the earlier check ${fixed === 1 ? 'is' : 'are'} fixed`
    : open === 0 ? 'Your fix plan' : open === 1 ? 'Your biggest risk' : `Your ${open} biggest risks`;
  return (
    <section className="card teaser">
      <h2>{heading}</h2>
      {fixed > 0 && open > 0 && <p className="fixed-note">✓ {fixed} of the issues found on an earlier check of this website {fixed === 1 ? 'is' : 'are'} now fixed.</p>}
      {gaps.length > 0 && <ul className="findings">{gaps.map((gap) => <Finding key={gap.title} item={gap} />)}</ul>}
      <div className="vault">
        {/* Placeholder text only: the real findings are never sent before the form. */}
        <ul className="findings teaser-rows" aria-hidden="true">
          {TEASER_ROWS.slice(0, rows).map((row, i) => (
            <li key={row[0]} className={`finding ${row[1]}`} style={{ filter: `blur(${4.5 + i}px)` }}>
              <div className="finding-head">
                <span className={`tag ${row[1]}`}>Point</span>
                <strong>{row[0]}</strong>
                {row[1] === 'fail' && <span className="penalty-badge">In your full audit</span>}
              </div>
              <p>{row[2]}</p>
              <p className="meta">Law: DPDP Act, 2023</p>
            </li>
          ))}
        </ul>
        {sent ? (
          <div className="vault-cover">
            <span className="vault-lock sent" aria-hidden="true"><TickIcon /></span>
            <p className="vault-title">{hidden > 0 ? `${hidden} more issue${hidden === 1 ? ' is' : 's are'} with our DPDP team` : 'Your fix plan is with our DPDP team'}</p>
            <p className="vault-sub">We will explain {hidden > 1 ? 'each one' : 'it'} and what to fix first when we speak.</p>
          </div>
        ) : (
          <div className="vault-cover">
            <span className="vault-lock" aria-hidden="true"><LockIcon big /></span>
            <p className="vault-title">
              {hidden > 0 ? (fixed ? <>{hidden} more issue{hidden === 1 ? ' is' : 's are'} still open</> : <>{hidden} more issue{hidden === 1 ? '' : 's'} and your fix plan</>) : 'Your step-by-step fix plan'}
            </p>
            <p className="vault-sub">{fixed && hidden > 0 ? 'Good progress. Our DPDP team will take you through the rest and how to fix each one.' : 'Our DPDP team will take you through every problem and what to fix first.'}</p>
            <button type="button" onClick={onOpen}>Get My Full Audit</button>
          </div>
        )}
      </div>
    </section>
  );
}

function TickIcon() {
  return <svg className="tick-icon" viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
}

// After the form: we have your enquiry, what happens next, and a way to hurry it up. The fixes
// themselves are for the call, so they are never sent to the browser.
function Received({ lead, summary, company, email, phone }) {
  const [hurry, setHurry] = useState(''); // '' | 'busy' | 'done' | 'failed'
  const host = (() => { try { return new URL(summary.url).hostname.replace(/^www\./, ''); } catch { return summary.url; } })();
  const first = lead.name.split(/\s+/)[0];

  // The strongest buying signal we get: the sales team is told straight away.
  async function hurryUp() {
    setHurry('busy');
    try {
      const response = await post('/api/lead/full', { token: lead.token }, { signal: AbortSignal.timeout(20_000) });
      setHurry(response.ok ? 'done' : 'failed');
    } catch { setHurry('failed'); }
  }

  return (
    <section className="card received">
      <div className="received-head">
        <span className="received-tick" aria-hidden="true"><TickIcon /></span>
        <div>
          <p className="eyebrow-dark">Enquiry received</p>
          <h2>Thank you, {first}. We have received your enquiry.</h2>
          <p>Our DPDP team will contact you about <b>{host}</b> {lead.phone ? <>on <b>{lead.phone}</b> or at <b>{lead.email}</b></> : <>at <b>{lead.email}</b></>}.</p>
        </div>
      </div>

      <h3>What happens next</h3>
      <ol className="received-steps">
        <li className="done"><b>Your results are with us</b><span>Score {summary.score}/100{lead.total > 0 ? `, with ${lead.total} thing${lead.total === 1 ? '' : 's'} to fix` : ''}. There is nothing more to fill in.</span></li>
        <li><b>We speak with you</b><span>We explain each issue in plain words and answer your questions.</span></li>
        <li><b>You get your complete audit</b><span>Every fix in order, and a plan to be ready before 13 May 2027.</span></li>
      </ol>

      <div className="hurry" aria-live="polite">
        {hurry === 'done' ? <p className="hurry-done"><b>Done.</b> We have told our team that you need this soon.</p> : (
          <>
            <p><b>Need it soon?</b> {hurry === 'failed' ? 'We could not send that just now. Please call us instead.' : 'Tell our team, or talk to us now.'}</p>
            <div className="talk-actions">
              <button type="button" disabled={hurry === 'busy'} onClick={hurryUp}>{hurry === 'busy' ? 'Sending…' : 'I need this soon'}</button>
              <a className="button ghost" href={`tel:${phone.replace(/[^\d+]/g, '')}`}>Call {phone}</a>
            </div>
          </>
        )}
        {hurry === 'done' && <div className="talk-actions"><a className="button ghost" href={`tel:${phone.replace(/[^\d+]/g, '')}`}>Call {phone}</a></div>}
      </div>
      <p className="small muted received-foot">Typed something wrong? Write to <a href={`mailto:${email}?subject=${encodeURIComponent(`DPDP audit for ${host}`)}`}>{email}</a> and the {company} team will correct it.</p>
    </section>
  );
}

// Why the automatic check stopped, in plain words: [icon, headline, explanation].
function blockedText(seen, host) {
  const status = seen?.status || 0;
  switch (seen?.kind) {
    case 'http':
      if (status === 404 || status === 410) return ['search', 'We could not find that page', `Nothing is published at this address on ${host}. Check the spelling. If it is right, our team can still check your website by hand.`];
      if (status >= 500) return ['alert', `${host} is having a problem right now`, 'The website itself returned an error, so we could not read it. Try again later, or let our team check it by hand.'];
      return ['shield', `${host} blocked our automatic check`, 'Many websites, especially large ones, use a security shield that stops automatic tools like ours. Your visitors can still open it, and our team can check it by hand instead.'];
    case 'timeout': return ['clock', `${host} took too long to open`, 'We waited twice, but it did not load. It may be slow, down for a moment, or blocking automatic tools.'];
    case 'robot': return ['shield', `${host} checks for robots first`, 'It asks visitors to prove they are not a robot. Our checker does not answer such questions, so it could not see the real page.'];
    case 'empty': return ['alert', `${host} opened, but the page was blank`, 'It may still be loading, or need a login before anything shows.'];
    case 'dns': return ['alert', `We could not find ${host} on the internet`, 'The website address is not answering right now, so nobody can open it at the moment. Check the address, or try again in a few minutes.'];
    case 'notfound': return ['search', `There is no website at ${host}`, 'Check the spelling. The domain may also have expired.'];
    default: return ['alert', `We could not open ${host}`, 'The website refused or dropped the connection when we tried to open it.'];
  }
}

const REVIEW_ICON = {
  shield: <><path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z" /><path d="M9 12l2 2 4-4" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></>,
  alert: <><circle cx="12" cy="12" r="9" /><path d="M12 7v6M12 16.5v.5" /></>,
};

// Shown when the automatic check could not open the site: a manual review instead of a dead end.
function ReviewForm({ url, reason, seen, company, phone }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(null);
  const host = (() => { try { return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname; } catch { return url; } })();

  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true); setError('');
    try {
      const response = await post('/api/review', {
        url, reason,
        name: form.get('name'), email: form.get('email'), phone: form.get('phone'),
        consent: form.get('consent') === 'on', marketing: form.get('marketing') === 'on',
      }, { signal: AbortSignal.timeout(30_000) });
      if (!response.ok) throw await failure(response);
      setSent(true);
    } catch (e) {
      setError(messageFor(e));
    }
    setBusy(false);
  }

  if (sent) {
    return (
      <section className="card review review-done" role="status">
        <h2>Thank you. We will review {host} by hand.</h2>
        <p>One of our DPDP specialists will look at your website and get back to you.</p>
        <p className="muted">In a hurry? Call us on <a href={`tel:${phone.replace(/[^\d+]/g, '')}`}>{phone}</a>.</p>
      </section>
    );
  }
  return (
    <form onSubmit={submit} className="card review">
      {(() => {
        const [icon, headline, explain] = blockedText(seen, host);
        return (
          <div className="review-head" role="alert">
            <span className={`review-icon icon-${icon}`} aria-hidden="true">
              <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{REVIEW_ICON[icon]}</svg>
            </span>
            <div>
              <h2>{headline}</h2>
              <p>{explain}</p>
            </div>
          </div>
        );
      })()}
      <div className="review-offer">
        <h3>Get a free check by our DPDP team instead</h3>
        <ol className="review-steps">
          <li><b>1</b>Leave your details below</li>
          <li><b>2</b>A specialist checks {host} by hand</li>
          <li><b>3</b>Our team contacts you with the findings</li>
        </ol>
      </div>
      {seen?.preview && (
        <details className="review-proof">
          <summary>See what our checker saw{seen.status ? ` (error ${seen.status})` : ''}</summary>
          <img src={seen.preview} alt={`Screenshot of ${host} as our checker saw it`} />
        </details>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="two">
        <label>Name<input name="name" required maxLength={100} autoComplete="name" /></label>
        <label>Work email<input name="email" type="email" required maxLength={200} autoComplete="email" /></label>
      </div>
      <p className="small muted">We use these details only to check your website and contact you about it. You can change your mind at any time with our <a href={withBase('/data-request')} target="_blank">data request form</a>. See our <a href={withBase('/privacy')} target="_blank">Privacy Policy</a>.</p>
      <label>Phone (optional, for a faster reply)<input name="phone" type="tel" maxLength={20} autoComplete="tel" /></label>
      <label className="tick"><input type="checkbox" name="consent" required /> {CONSENT.review(company)}</label>
      <label className="tick"><input type="checkbox" name="marketing" /> {CONSENT.marketing}</label>
      <button disabled={busy}>{busy ? 'Sending…' : 'Get my free manual check'}</button>
    </form>
  );
}

export default function Checker({ company, email, phone, emails = false, site = '', shared = null, problem = '' }) {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [step, setStep] = useState('');
  const [found, setFound] = useState([]);
  const [started, setStarted] = useState(0);
  const [target, setTarget] = useState('');
  const [summary, setSummary] = useState(null);
  const [report, setReport] = useState(null);
  const [gate, setGate] = useState(false); // the visitor opened the lock
  const [review, setReview] = useState(null); // { url, reason, seen, when } when a check failed
  const [codeFor, setCodeFor] = useState(''); // email a one-time code was sent to
  const urlInput = useRef(null);
  const unlockForm = useRef(null);

  // A link to a saved result opens that result. If it is gone, say so above the form.
  useEffect(() => {
    if (shared) setSummary(shared);
    else if (problem) setError(problem);
  }, [shared, problem]);

  // A shared link (/dpdp-check?site=example.in, or /?url=… from an older email) arrives
  // with the address filled in. The visitor still ticks the box and starts the check.
  useEffect(() => {
    if (!site || shared || problem) return;
    const form = document.querySelector('form.scan-form');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (window.innerWidth < 760) form?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' });
    form?.querySelector('input[name=authorised]')?.focus({ preventScroll: true });
  }, [site, shared, problem]);

  // Take the visitor to what just changed: the live audit, the result, the confirmation or an error.
  useEffect(() => {
    const target = error ? (summary ? 'form.unlock' : 'form.scan-form')
      : report ? '.received'
        : summary ? '.result'
          : busy === 'scan' ? '.live-audit' : '';
    if (!target) return undefined;
    const timer = setTimeout(() => {
      const el = document.querySelector(target);
      if (!el) return;
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
      // Move keyboard and screen-reader focus with it, without a second jump.
      const heading = error ? (el.querySelector('input[name=code]') || el.querySelector('input:not([type=checkbox])')) : el.querySelector('h2');
      if (heading) {
        if (heading.tagName === 'H2') heading.setAttribute('tabindex', '-1');
        heading.focus({ preventScroll: true });
      }
    }, 120);
    return () => clearTimeout(timer);
  }, [busy === 'scan', Boolean(summary), Boolean(report), error]);

  async function check(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy('scan'); setError(''); setReview(null); setGate(false); setCodeFor(''); setSummary(null); setReport(null); setFound([]); setStep(STEPS[0]); setStarted(Date.now()); setTarget(String(form.get('url') || ''));
    // The address in the browser belongs to the result on the page: clear the old one, then set the new one.
    if (new URLSearchParams(window.location.search).has('report')) window.history.replaceState(null, '', CHECK_PATH);
    try {
      const done = await streamScan(
        { url: form.get('url'), authorised: form.get('authorised') === 'on' },
        (e) => (e.type === 'step' ? setStep(e.text) : setFound((list) => [...list, { text: e.text, tone: e.tone || 'info' }])),
      );
      setSummary(done);
      window.history.replaceState(null, '', resultPath(done.id, siteOf(done.url)));
    } catch (e) {
      setError(messageFor(e));
      if (e?.review) setReview({ url: String(form.get('url') || ''), reason: e.reason || '', seen: e.seen, when: Date.now() });
    }
    setBusy('');
  }

  // resend: true asks for a new one-time code (only when email codes are switched on).
  async function unlock(event, { resend = false } = {}) {
    event?.preventDefault();
    const formEl = unlockForm.current;
    if (resend && !formEl.reportValidity()) return;
    const form = new FormData(formEl);
    setBusy('lead'); setError('');
    try {
      const emailGiven = String(form.get('email') || '').trim();
      const response = await post('/api/lead', {
        scanId: summary.id,
        name: form.get('name'),
        email: emailGiven,
        phone: form.get('phone'),
        consent: form.get('consent') === 'on',
        marketing: form.get('marketing') === 'on',
        code: codeFor && codeFor === emailGiven && !resend ? form.get('code') : undefined,
        resend,
      }, { signal: AbortSignal.timeout(45_000) });
      if (!response.ok) throw await failure(response);
      const data = await response.json();
      if (data.verify) {
        setCodeFor(emailGiven);
        setTimeout(() => formEl.querySelector('input[name=code]')?.focus(), 50);
      } else {
        setReport({ ...data, name: String(form.get('name') || '').trim(), email: emailGiven, phone: String(form.get('phone') || '').trim() });
      }
    } catch (e) {
      setError(messageFor(e));
    }
    setBusy('');
  }

  // Opening the lock brings the form into view, ready to type in.
  const openGate = useCallback(() => {
    setGate(true);
    fetch(withBase('/api/lead'), { cache: 'no-store' }).catch(() => {}); // warm up the server while they type
    setTimeout(() => {
      const form = document.querySelector('form.unlock');
      if (!form) return;
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      form.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
      form.querySelector('input[name=name]')?.focus({ preventScroll: true });
    }, 60);
  }, []);

  return (
    <>
      <form onSubmit={check} className="card scan-form">
        <label>Website address<input ref={urlInput} name="url" placeholder="yourcompany.com" defaultValue={site} required disabled={busy === 'scan'} /></label>
        <label className="tick"><input type="checkbox" name="authorised" required /> I own this website or am allowed to check it.</label>
        <button disabled={busy === 'scan'}>{busy === 'scan' ? 'Checking…' : 'Get DPDP Audit'}</button>
      </form>

      {error && !summary && !review && <p className="error" role="alert">{error}</p>}
      {review && !summary && busy !== 'scan' && <ReviewForm key={review.url} url={review.url} reason={review.reason} seen={review.seen} company={company} phone={phone} />}
      {busy === 'scan' && <Progress step={step} found={found} started={started} url={target} />}

      {summary && <Summary summary={summary} />}

      {summary && <Teaser summary={summary} onOpen={openGate} sent={Boolean(report)} />}

      {summary && !report && gate && (
        <form ref={unlockForm} onSubmit={unlock} className="card unlock">
          <h2>Get Your Complete DPDP Audit</h2>
          <p className="unlock-sub">Share your details and our DPDP team will contact you with:</p>
          <ul className="gets">
            <li>Every issue we found, explained in plain words</li>
            <li>What to fix first, step by step, before 13 May 2027</li>
            <li>A virtual consultation with our DPDP team</li>
          </ul>
          {error && <p className="error" role="alert">{error}</p>}
          <p className="small muted">We use these details to prepare your audit and contact you about it. You can change your mind at any time with our <a href={withBase('/data-request')} target="_blank">data request form</a>. See our <a href={withBase('/privacy')} target="_blank">Privacy Policy</a>.</p>
          <div className="two">
            <label>Name<input name="name" required maxLength={100} autoComplete="name" /></label>
            <label>Work email<input name="email" type="email" required maxLength={200} autoComplete="email" /></label>
          </div>
          <label>Phone (optional)<input name="phone" type="tel" maxLength={20} autoComplete="tel" /></label>
          <label className="tick"><input type="checkbox" name="consent" required /> {CONSENT.report(company)}</label>
          <label className="tick"><input type="checkbox" name="marketing" /> {CONSENT.marketing}</label>
          {codeFor && (
            <div className="code-step">
              <label>Enter the 6-digit code we sent to {codeFor}
                <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required />
              </label>
              <button type="button" className="linklike" disabled={busy === 'lead'} onClick={() => unlock(null, { resend: true })}>Send a new code</button>
            </div>
          )}
          <button disabled={busy === 'lead'}>{busy === 'lead' ? 'Sending…' : codeFor ? 'Confirm and submit' : 'Submit'}</button>
          <div className="talk">
            <p>Prefer to talk to our DPDP team now?</p>
            <div className="talk-actions">
              <a className="button" href={`tel:${phone.replace(/[^\d+]/g, '')}`}>Call {phone}</a>
              <a className="button ghost" href={`mailto:${email}?subject=${encodeURIComponent(`DPDP check for ${summary.url}`)}`}>Email {email}</a>
            </div>
          </div>
        </form>
      )}

      {report && <Received lead={report} summary={summary} company={company} email={email} phone={phone} />}
    </>
  );
}
