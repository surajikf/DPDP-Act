'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

import { withBase } from '../lib/base.js';
const LABEL = { pass: 'Pass', fail: 'Fail', review: 'Needs review', na: 'Not applicable' };
const STEPS = [
  'Opening the website',
  'Watching what loads before the visitor agrees to anything',
  'Reading the privacy policy, contact and request pages',
  'Scoring against the DPDP Act and Rules',
];
const GRADE_TEXT = {
  A: 'Well prepared. A few details to confirm.',
  B: 'Good foundations, with some gaps to close.',
  C: 'Partly ready. Several gaps need work before May 2027.',
  D: 'Not ready yet. Important gaps put you at risk.',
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
const dateText = (d) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

// Calm urgency: plain facts about time, no alarms.
function Timeline({ summary }) {
  const days = Math.max(0, Math.ceil((DEADLINE - Date.now()) / 86_400_000));
  const issues = summary.counts.fail + summary.counts.review;
  if (!issues) return null;
  const late = Date.now() > START_BY.getTime();
  return (
    <div className="timeline">
      <h3>Your timeline</h3>
      <div className="timeline-grid">
        <div><b>{days}</b><span>days until most DPDP duties apply, on 13 May 2027.</span></div>
        <div><b>{FIX_WEEKS[0]}–{FIX_WEEKS[1]}</b><span>weeks is how long fixing a website like yours usually takes: notice, consent, forms and the internal processes behind them.</span></div>
        <div><b>{late ? 'Now' : START_BY.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</b><span>{late ? 'is the time to start, to be ready by the deadline.' : `is the latest comfortable start date to fix ${issues} issue${issues === 1 ? '' : 's'} with time to spare.`}</span></div>
      </div>
      <p className="timeline-note">We found these from outside, without logging in, so any visitor can see them too.</p>
    </div>
  );
}

function GradeChip({ grade, score }) {
  return <span className={`grade-chip grade-${grade}`}><b>{grade}</b>{score}</span>;
}

function sinceWhen(iso) {
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms)) return 'your last check';
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return `your last check ${minutes <= 1 ? 'a minute' : `${minutes} minutes`} ago`;
  const days = Math.floor(ms / 86_400_000);
  if (days < 1) return 'your last check earlier today';
  return `your last check on ${new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

// A returning site: what changed since its previous check.
function SinceLast({ progress, grade, score }) {
  const { previous, change, fixed, fixedCount, worse, worseCount, open } = progress;
  const tone = change > 0 ? 'up' : change < 0 ? 'down' : 'same';
  const more = (list, count) => (count > list.length ? <li className="more">and {count - list.length} more</li> : null);
  const headline = change > 0
    ? `Good progress: ${fixedCount ? `${fixedCount} issue${fixedCount === 1 ? '' : 's'} fixed, ` : ''}score up ${change} point${change === 1 ? '' : 's'}.`
    : change < 0
      ? `Your score dropped ${-change} point${change === -1 ? '' : 's'}. Something on the site has changed.`
      : fixedCount || worseCount ? 'Some checks changed, but the score is the same.' : 'No change yet.';
  return (
    <div className={`since ${tone}`}>
      <span className="impact-label">Since {sinceWhen(previous.checked)}</span>
      <div className="uplift-row">
        <GradeChip grade={previous.grade} score={previous.score} />
        <span className="arrow" aria-hidden="true">→</span>
        <GradeChip grade={grade} score={score} />
        <strong className="delta">{change > 0 ? '+' : ''}{change}</strong>
      </div>
      <p>{headline} {open > 0 ? `${open} issue${open === 1 ? '' : 's'} still open.` : 'No open issues left.'}</p>
      {fixed.length > 0 && (
        <ul className="since-list fixed" aria-label="Fixed since then">{fixed.map((t) => <li key={t}>{t}</li>)}{more(fixed, fixedCount)}</ul>
      )}
      {worse.length > 0 && (
        <ul className="since-list worse" aria-label="New problems since then">{worse.map((t) => <li key={t}>{t}</li>)}{more(worse, worseCount)}</ul>
      )}
    </div>
  );
}

// Plain observations from the scan, each marked good, bad or neutral.
function observations(facts) {
  const list = [];
  const trackers = facts.trackers || [];
  if (trackers.length || facts.trackingCookies) {
    list.push(['bad', `${trackers.length || facts.trackingCookies} tracker${(trackers.length || facts.trackingCookies) === 1 ? '' : 's'} before consent`, trackers.join(', ')]);
  } else list.push(['good', 'No tracking before consent', '']);
  if (facts.banner) list.push(['good', 'Cookie banner shown', '']);
  else if (facts.consentTools?.length) list.push(['neutral', `${facts.consentTools.join(', ')} installed`, 'We could not see its banner']);
  else list.push([trackers.length ? 'bad' : 'neutral', 'No cookie banner', '']);
  if (facts.policyWords) {
    list.push([facts.policyDpdp ? 'good' : 'bad', facts.policyDpdp ? 'Policy mentions the DPDP Act' : 'Policy does not mention the DPDP Act', `${facts.policyWords.toLocaleString('en-IN')} words`]);
    if (facts.policyYear) list.push([facts.policyYear >= 2025 ? 'good' : 'bad', `Policy last updated ${facts.policyYear}`, '']);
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
        {item.status === 'fail' && item.penalty && <span className="penalty-badge">{item.penalty.split(': ')[0]}</span>}
      </div>
      <p>{item.detail}</p>
      {item.fix && <p className="fix"><b>What to do:</b> {item.fix}</p>}
      {item.locked && (
        <p className="fix locked-fix"><b>What to do:</b> step by step in your complete report</p>
      )}
      {item.law && item.status !== 'pass' && item.status !== 'na' && (
        <p className="meta">{item.law}{item.penalty ? ` · ${item.penalty}` : ''}</p>
      )}
    </li>
  );
}

// What each stage looks at, and the part of the law it tests.
const STAGES = [
  { title: 'Opening the website', detail: 'Loading the home page like a first-time visitor', law: 'Section 5 · Notice' },
  { title: 'Watching what loads before the visitor agrees to anything', detail: 'Trackers, cookies and pixels that fire before consent', law: 'Section 6 · Consent' },
  { title: 'Reading the privacy policy, contact and request pages', detail: 'Notice content, grievance contact and rights routes', law: 'Sections 11–13 · Rights' },
  { title: 'Scoring against the DPDP Act and Rules', detail: 'Weighing every finding by severity and penalty band', law: 'Schedule · Penalties' },
];

const FACTS = [
  'Penalties under the DPDP Act go up to ₹250 crore for a single failure to protect personal data.',
  'Consent must be free, specific, informed and unambiguous. A pre-ticked box is not consent.',
  'Most DPDP duties apply from 13 May 2027. Fixing a website typically takes 6–10 weeks.',
  'Every website collecting personal data must say who to contact with a grievance.',
  'Visitors can ask to see, correct or erase their data, and you must have a way to act on it.',
  'A personal data breach must be reported to the Data Protection Board and to each affected person.',
  'Children\'s data needs verifiable parental consent, and no tracking or targeted ads.',
];

const TONE_ICON = { bad: '!', good: '✓', info: 'i' };

function Progress({ step, found, started, url }) {
  const [now, setNow] = useState(Date.now());
  const [stepTimes, setStepTimes] = useState({});
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);
  const index = STEPS.indexOf(step);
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
    <section className="card progress live-audit" aria-live="polite">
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
        <ol className="audit-steps">
          {STAGES.map((stage, i) => {
            const state = i < current ? 'done' : i === current ? 'active' : 'waiting';
            return (
              <li key={stage.title} className={state}>
                <span className="audit-icon" aria-hidden="true">{state === 'done' ? '✓' : i + 1}</span>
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
          <div className="audit-counts">
            <span className="count-bad"><b>{bad}</b> issue{bad === 1 ? '' : 's'} spotted</span>
            <span className="count-good"><b>{good}</b> good sign{good === 1 ? '' : 's'}</span>
          </div>
          {found.length === 0
            ? <p className="audit-waiting">Findings appear here as we spot them…</p>
            : (
              <ul>
                {found.map((f, i) => (
                  <li key={i} className={`tone-${f.tone}`}>
                    <span className="tone-icon" aria-hidden="true">{TONE_ICON[f.tone] || 'i'}</span>{f.text}
                  </li>
                ))}
              </ul>
            )}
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

function Summary({ summary }) {
  const shown = useShown();
  const { projection, facts } = summary;
  const uplift = projection ? projection.score - summary.score : 0;
  const [bandAmount, bandReason] = (summary.exposure || '').split(': ');
  const host = (() => { try { return new URL(summary.url).hostname; } catch { return summary.url; } })();

  return (
    <section className="card result reveal">
      <div className="result-top">
        <Gauge score={summary.score} grade={summary.grade} />
        <div>
          <p className="muted small">
            {host} · {summary.checks} checks on {summary.pages} page{summary.pages === 1 ? '' : 's'}{summary.durationSec ? ` in ${summary.durationSec}s` : ''}
          </p>
          <h2>{summary.title || GRADE_TEXT[summary.grade]}</h2>
          {summary.verdict && <p className="verdict">{summary.verdict}</p>}
          <div className="pills">
            <span className={`pill risk-${summary.risk.toLowerCase()}`}>{summary.risk} risk{summary.riskReason ? ` · ${summary.riskReason}` : ''}</span>
            <span className="pill">{summary.counts.fail} failed · {summary.counts.review} to review · {summary.counts.pass} passed</span>
            {summary.coverage && <span className="pill" title="How much of the site we could load and check">Coverage: {summary.coverage}</span>}
          </div>
          {summary.percentile !== null && summary.percentile !== undefined && (
            <p className="small">Better than {summary.percentile}% of websites we have checked.</p>
          )}
        </div>
      </div>

      {summary.progress && <SinceLast progress={summary.progress} grade={summary.grade} score={summary.score} />}

      <ScoreDetail summary={summary} shown={shown} facts={facts} />

      {(uplift > 0 || summary.exposure) && (
        <div className="impact">
          {uplift > 0 && (
            <div className="impact-box uplift">
              <span className="impact-label">Quick-win potential</span>
              <div className="uplift-row">
                <GradeChip grade={summary.grade} score={summary.score} />
                <span className="arrow" aria-hidden="true">→</span>
                <GradeChip grade={projection.grade} score={projection.score} />
              </div>
              <p>Fixing {projection.quickWins} quick win{projection.quickWins === 1 ? '' : 's'} could add {uplift} points{projection.grade !== summary.grade ? ` and lift you to grade ${projection.grade}` : ''}.</p>
            </div>
          )}
          {summary.exposure && (
            <div className="impact-box band">
              <span className="impact-label">Highest penalty band</span>
              <strong>{bandAmount}</strong>
              <p>For {bandReason}. This is the legal maximum, not an estimate of a fine.</p>
            </div>
          )}
        </div>
      )}

      <Timeline summary={summary} />

    </section>
  );
}

// The detail behind the score, inside the score card: each area's score, then what we saw.
function ScoreDetail({ summary, shown, facts }) {
  return (
    <div className="details">
      <h3>How you score in each area</h3>
      <div className="area-grid">
        {summary.areas.map((area, i) => (
          <div className={`area ${area.label === 'Strong' ? 'strong' : area.label === 'Needs work' ? 'work' : 'risk'}`} key={area.name} style={{ '--delay': `${i * 90}ms` }}>
            <div className="area-head"><span>{area.name}</span><b>{area.score}</b></div>
            <div className="bar-track"><div className={`bar-fill grade-${gradeLetter(area.score)}`} style={{ width: shown ? `${Math.max(3, area.score)}%` : '0%' }} /></div>
            <div className="area-foot">
              <span className="area-label">{area.label}</span>
              {area.total !== undefined && <span>{area.passed} of {area.total} checks passed</span>}
            </div>
            {area.issue && area.score < 85 && <p className="area-issue">{area.issue}</p>}
          </div>
        ))}
      </div>

      {facts && (
        <>
          <h3>What we saw on your site</h3>
          <ul className="observed">
            {observations(facts).map(([state, text, note]) => (
              <li key={text} className={state}><span className="dot" aria-hidden="true">{state === 'good' ? '✓' : state === 'bad' ? '✕' : '•'}</span>{text}{note && <small>{note}</small>}</li>
            ))}
          </ul>
        </>
      )}

      {summary.coverage && summary.coverage !== 'Full' && (
        <p className="note small">Some pages loaded too slowly to check fully, so those items are marked &ldquo;Needs review&rdquo;. Checking again later may change the score.</p>
      )}
    </div>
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

// Before the visitor leaves their details: the biggest risks in full, the rest blurred behind
// a lock. Opening the lock shows the form and our phone and email.
const TEASER_ROWS = [
  ['Consent can be withdrawn as easily as given', 'fail', 'We could not find a simple way for visitors to withdraw consent on the site.'],
  ['Names a Grievance Officer with contact details', 'fail', 'No grievance contact was found in the privacy notice or footer pages.'],
  ['Tells people how to complain to the Data Protection Board', 'review', 'The notice does not explain how a complaint can be raised with the Board.'],
  ['States how long personal data is kept', 'fail', 'We found no retention period for enquiry or contact form data on the site.'],
  ['Lists the purposes data is collected for', 'review', 'Purposes are described only in general terms on the pages we checked.'],
];

function Teaser({ summary, onOpen }) {
  const { gaps, hidden } = summary;
  const rows = Math.min(5, Math.max(3, hidden));
  return (
    <section className="card teaser">
      <h2>{gaps.length === 0 ? 'Your fix plan' : gaps.length === 1 ? 'Your biggest risk' : `Your ${gaps.length} biggest risks`}</h2>
      {gaps.length > 0 && <ul className="findings">{gaps.map((gap) => <Finding key={gap.title} item={gap} />)}</ul>}
      <div className="vault">
        {/* Placeholder text only: the real findings are never sent before the form. */}
        <ul className="findings teaser-rows" aria-hidden="true">
          {TEASER_ROWS.slice(0, rows).map((row, i) => (
            <li key={row[0]} className={`finding ${row[1]}`} style={{ filter: `blur(${4.5 + i}px)` }}>
              <div className="finding-head">
                <span className={`tag ${row[1]}`}>{LABEL[row[1]]}</span>
                <strong>{row[0]}</strong>
                {row[1] === 'fail' && <span className="penalty-badge">Up to ₹50 crore</span>}
              </div>
              <p>{row[2]}</p>
              <p className="meta">Section 6 · Up to ₹50 crore: breaching other provisions of the Act</p>
            </li>
          ))}
        </ul>
        <div className="vault-cover">
          <span className="vault-lock" aria-hidden="true"><LockIcon big /></span>
          <p className="vault-title">
            {hidden > 0 ? <>{hidden} more issue{hidden === 1 ? '' : 's'} and your fix plan</> : 'Your step-by-step fix plan'}
          </p>
          <p className="vault-sub">See what to fix first, step by step, in the order we would do it. Free, with no obligation.</p>
          <button type="button" onClick={onOpen}>Unlock my free fix plan</button>
        </div>
      </div>
    </section>
  );
}

const SEVERITY_LABEL = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' };

function FixPlan({ report, onUnlock }) {
  const { shown, locked, total, lockedCritical, manual } = report;
  return (
    <section className="card fixplan">
      <div className="progress-head">
        <div>
          <h2>Your fix plan</h2>
          <p className="muted small fix-count">Your top {shown.length} of {total} fixes, in the order we would do them</p>
        </div>
      </div>
      <div className="fix-meter" aria-hidden="true"><span style={{ width: `${(shown.length / Math.max(1, total)) * 100}%` }} /></div>

      <ol className="fix-list">
        {shown.map((f, i) => (
          <li key={f.id} style={{ animationDelay: `${i * 80}ms` }}>
            <span className="fix-num">{i + 1}</span>
            <div>
              <div className="fix-tags">
                <span className={`fix-when ${f.phase}`}>{f.phase === 'now' ? 'This week · quick win' : 'Next 30 days'}</span>
                {f.severity && f.status === 'fail' && <span className={`fix-sev ${f.severity}`}>{SEVERITY_LABEL[f.severity] || f.severity}</span>}
              </div>
              <b>{f.title}.</b> {f.fix}
              {f.law && <span className="meta"> {f.law}</span>}
            </div>
          </li>
        ))}
      </ol>

      {(locked.length > 0 || manual.length > 0) && (
        <div className="vault">
          <ol className="vault-rows" aria-hidden="true" start={shown.length + 1}>
            {locked.slice(0, 4).map((f) => (
              <li key={f.id}><b>{f.title}</b><span className="ghost-line" /><span className="ghost-line short" /></li>
            ))}
            {manual.slice(0, 2).map((m) => (
              <li key={m.title}><b>Internal audit: {m.title}</b><span className="ghost-line" /></li>
            ))}
          </ol>
          <div className="vault-cover">
            <span className="vault-lock" aria-hidden="true"><LockIcon big /></span>
            <p className="vault-title">
              {locked.length > 0 ? <>{locked.length} more fix{locked.length === 1 ? '' : 'es'} in your complete report</> : 'Your complete report'}
            </p>
            <p className="vault-sub">{lockedCritical > 0 ? `Including ${lockedCritical} high-priority, ` : 'With '}a {manual.length}-point internal audit and a roadmap to 13 May 2027. Our team prepares it for your site.</p>
            <button type="button" onClick={onUnlock}>Ask for the complete report</button>
          </div>
        </div>
      )}
    </section>
  );
}

// What our checker saw when a site failed: a screenshot if the site showed a page, or a
// browser-style "can't be reached" panel. Makes clear the problem is the site, not the tool.
const SEEN = {
  dns: ['This site can’t be reached', (h) => `The name servers for ${h} are not answering. No browser can find this site right now, so your visitors cannot open it either.`, true],
  notfound: ['This address doesn’t exist', (h) => `No website is set up at ${h}. Check the spelling, or the domain may have expired.`, true],
  unreachable: ['This site can’t be reached', (h) => `${h} exists, but it refused or dropped the connection when we tried to open it.`, true],
  timeout: ['This site isn’t responding', (h) => `We waited for ${h} twice, but it did not load. It may be down, very slow, or blocking automated visits.`, false],
  http: ['The site returned an error', (h, status) => `${h} answered with error ${status}${status === 404 || status === 410 ? ' (page not found). The address may be mistyped, or the page was removed.' : status >= 500 ? ' (server error). The site itself is having a problem.' : ' (access denied). Many sites block automated checks like ours, even when they work for people.'}`, false],
  empty: ['The page was blank', (h) => `${h} opened, but showed no readable text. It may still be loading, or need a login.`, false],
};

function SitePreview({ url, seen, when }) {
  const host = (() => { try { return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname; } catch { return url; } })();
  const [title, explain, everyone] = SEEN[seen.kind] || SEEN.unreachable;
  const time = new Date(when).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return (
    <figure className="site-preview" aria-label={`What our checker saw at ${host}`}>
      <div className="browser-bar" aria-hidden="true">
        <span className="dots"><i /><i /><i /></span>
        <span className="address">{host}</span>
        {seen.status > 0 && <span className="shot-badge">Error {seen.status}</span>}
      </div>
      {seen.preview ? (
        <div className="shot">
          <img src={seen.preview} alt={`Screenshot of ${host} as our checker saw it`} />
        </div>
      ) : (
        <div className="unreachable">
          <svg viewBox="0 0 48 48" width="56" height="56" aria-hidden="true"><path d="M12 4h16l10 10v30H12z" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" /><path d="M28 4v10h10" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" /><circle cx="20" cy="26" r="1.8" fill="currentColor" /><circle cx="30" cy="26" r="1.8" fill="currentColor" /><path d="M19 35c3-3 9-3 12 0" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" /></svg>
          <strong>{title}</strong>
          <span>{host}</span>
        </div>
      )}
      <figcaption>
        <b>{seen.preview ? title : 'What we found'}:</b> {explain(host, seen.status)}
        <span className="muted"> Checked at {time}{everyone ? ' · This is not a problem with our checker.' : '.'}{seen.preview ? ' Images are not loaded in this preview.' : ''}</span>
      </figcaption>
    </figure>
  );
}

// Shown when the automatic check could not open the site: a manual review instead of a dead end.
function ReviewForm({ url, reason, company, phone }) {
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
      const data = await response.json();
      setSent({ email: String(form.get('email')), emailed: data.emailed });
    } catch (e) {
      setError(messageFor(e));
    }
    setBusy(false);
  }

  if (sent) {
    return (
      <section className="card review review-done" role="status">
        <h2>Thank you. We will review {host} by hand.</h2>
        <p>One of our DPDP specialists will look at your website and get back to you{sent.emailed ? <>. We have also sent a confirmation to <b>{sent.email}</b></> : ''}.</p>
        <p className="muted">In a hurry? Call us on <a href={`tel:${phone.replace(/[^\d+]/g, '')}`}>{phone}</a>.</p>
      </section>
    );
  }
  return (
    <form onSubmit={submit} className="card review">
      <p className="eyebrow-dark">Do not stop here</p>
      <h2>Get a free manual review of {host}</h2>
      <p>Our automatic check could not get through, but our DPDP team can. Leave your details and a specialist will review your website by hand and send you the findings.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="two">
        <label>Name<input name="name" required maxLength={100} autoComplete="name" /></label>
        <label>Work email<input name="email" type="email" required maxLength={200} autoComplete="email" /></label>
      </div>
      <label>Phone (optional, for a faster reply)<input name="phone" type="tel" maxLength={20} autoComplete="tel" /></label>
      <label className="tick"><input type="checkbox" name="consent" required /> I agree that {company} may use these details to review my website and contact me about it. See our <a href={withBase('/privacy')} target="_blank">Privacy Policy</a>.</label>
      <label className="tick"><input type="checkbox" name="marketing" /> Send me occasional DPDP updates and offers. (optional)</label>
      <button disabled={busy}>{busy ? 'Sending…' : 'Request my free review'}</button>
    </form>
  );
}

function ContactModal({ open, onClose, company, email, phone, summary, report }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    document.querySelector('.modal button')?.focus();
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open, onClose]);
  if (!open) return null;

  const host = (() => { try { return new URL(summary.url).hostname; } catch { return summary.url; } })();
  const subject = `Complete DPDP report for ${host}`;
  const body = `Hello ${company} team,\n\nPlease share the complete DPDP report and fix plan for ${host}.\nFree check: grade ${summary.grade}, score ${summary.score}/100, ${summary.counts.fail} failed checks.\n\nThank you`;
  const items = [
    `All ${report.total} fixes with step-by-step instructions`,
    'A priority roadmap to the 13 May 2027 deadline',
    `A ${report.manual.length}-point internal audit, from breach response to vendor contracts`,
    'An expert review of your privacy notice, consent banner and forms',
  ];

  return (
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <button type="button" className="modal-close" onClick={onClose} aria-label="Close">×</button>
        <div className="modal-head">
          <span className="modal-lock"><LockIcon big /></span>
          <div>
            <p className="eyebrow-dark">Complete DPDP report</p>
            <h2 id="modal-title">Get the full plan for {host}</h2>
          </div>
        </div>
        <div className="modal-progress">
          <div><span style={{ width: `${(report.shown.length / Math.max(1, report.total)) * 100}%` }} /></div>
          <p>You have seen <b>{report.shown.length} of {report.total}</b> fixes. The complete report covers the rest{report.lockedCritical ? `, including ${report.lockedCritical} high-priority ones` : ''}.</p>
        </div>
        <h3>Your complete report includes</h3>
        <ul className="modal-list">{items.map((t) => <li key={t}>{t}</li>)}</ul>
        <p className="modal-note">Our DPDP team already has your check results, so there is nothing to fill in. Call or email and we will send the complete report and walk you through it. No obligation.</p>
        <div className="modal-actions">
          <a className="button" href={`tel:${phone.replace(/[^\d+]/g, '')}`}>Call {phone}</a>
          <a className="button light" href={`mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`}>Email us</a>
        </div>
        <p className="muted small modal-foot">Or write to <a href={`mailto:${email}`}>{email}</a></p>
      </div>
    </div>
  );
}

export default function Checker({ company, email, phone, emails = false, site = '' }) {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [step, setStep] = useState('');
  const [found, setFound] = useState([]);
  const [started, setStarted] = useState(0);
  const [target, setTarget] = useState('');
  const [summary, setSummary] = useState(null);
  const [report, setReport] = useState(null);
  const [gate, setGate] = useState(false); // the visitor opened the lock
  const [modal, setModal] = useState(false);
  const [review, setReview] = useState(null); // { url, reason, seen, when } when a check failed
  const [codeFor, setCodeFor] = useState(''); // email a one-time code was sent to
  const askedFull = useRef(false);
  const urlInput = useRef(null);
  const unlockForm = useRef(null);

  // A shared link (/dpdp-check?site=example.in, or /?url=… from the recheck email) arrives
  // with the address filled in. The visitor still ticks the box and starts the check.
  useEffect(() => {
    if (!site) return;
    const form = document.querySelector('form.scan-form');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (window.innerWidth < 760) form?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' });
    form?.querySelector('input[name=authorised]')?.focus({ preventScroll: true });
  }, [site]);

  // Opening the pop-up tells the sales team this visitor wants the complete report.
  const openFull = useCallback(() => {
    setModal(true);
    if (report && !askedFull.current) {
      askedFull.current = true;
      post('/api/lead/full', { token: report.token }).catch(() => {});
    }
  }, [report]);
  const closeFull = useCallback(() => setModal(false), []);

  // Take the visitor to what just changed: the live audit, the result, the fix plan or an error.
  useEffect(() => {
    const target = error ? (summary ? 'form.unlock' : 'form.scan-form')
      : report ? '.fixplan'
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
    try {
      setSummary(await streamScan(
        { url: form.get('url'), authorised: form.get('authorised') === 'on' },
        (e) => (e.type === 'step' ? setStep(e.text) : setFound((list) => [...list, { text: e.text, tone: e.tone || 'info' }])),
      ));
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
        setReport({ ...data, email: emailGiven });
      }
    } catch (e) {
      setError(messageFor(e));
    }
    setBusy('');
  }

  // Opening the lock brings the form into view, ready to type in.
  const openGate = useCallback(() => {
    setGate(true);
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
        <button disabled={busy === 'scan'}>{busy === 'scan' ? 'Checking…' : site ? `Check ${site} free` : 'Check my website free'}</button>
      </form>

      {error && !summary && <p className="error" role="alert">{error}</p>}
      {review?.seen && !summary && busy !== 'scan' && <SitePreview url={review.url} seen={review.seen} when={review.when} />}
      {review && !summary && busy !== 'scan' && <ReviewForm key={review.url} url={review.url} reason={review.reason} company={company} phone={phone} />}
      {busy === 'scan' && <Progress step={step} found={found} started={started} url={target} />}

      {summary && <Summary summary={summary} />}

      {summary && !report && <Teaser summary={summary} onOpen={openGate} />}

      {summary && !report && gate && (
        <form ref={unlockForm} onSubmit={unlock} className="card unlock">
          <h2>Get your free fix plan</h2>
          <ul className="gets">
            <li>Your top 5 fixes, step by step, in the order we would do them</li>
            <li>What each fix means for you under the DPDP Act</li>
            {emails && <li>A copy of your summary by email</li>}
          </ul>
          {error && <p className="error" role="alert">{error}</p>}
          <p className="small muted">Free, with no obligation. We use these details to send your plan and to follow up about it. See our <a href={withBase('/privacy')} target="_blank">Privacy Policy</a>.</p>
          <div className="two">
            <label>Name<input name="name" required maxLength={100} autoComplete="name" /></label>
            <label>Work email<input name="email" type="email" required maxLength={200} autoComplete="email" /></label>
          </div>
          <label>Phone (optional)<input name="phone" type="tel" maxLength={20} autoComplete="tel" /></label>
          <label className="tick"><input type="checkbox" name="consent" required /> I agree that {company} may use these details to provide my report and follow up about it.</label>
          <label className="tick"><input type="checkbox" name="marketing" /> Send me occasional DPDP updates and offers. (optional)</label>
          {codeFor && (
            <div className="code-step">
              <label>Enter the 6-digit code we sent to {codeFor}
                <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required />
              </label>
              <button type="button" className="linklike" disabled={busy === 'lead'} onClick={() => unlock(null, { resend: true })}>Send a new code</button>
            </div>
          )}
          <button disabled={busy === 'lead'}>{busy === 'lead' ? 'Preparing…' : codeFor ? 'Confirm and show my plan' : 'Show my fix plan'}</button>
          <div className="talk">
            <p>Prefer to talk to our DPDP team now?</p>
            <div className="talk-actions">
              <a className="button" href={`tel:${phone.replace(/[^\d+]/g, '')}`}>Call {phone}</a>
              <a className="button ghost" href={`mailto:${email}?subject=${encodeURIComponent(`DPDP check for ${summary.url}`)}`}>Email {email}</a>
            </div>
          </div>
        </form>
      )}


      {report && (
        <>
          {report.emailed && <p className="note-ok emailed" role="status">We are emailing a copy of your summary to <b>{report.email}</b>. Check your spam folder if it is not there in a few minutes.</p>}
          <FixPlan report={report} onUnlock={openFull} />


          <section className="card cta">
            <h2>Want {company} to handle it?</h2>
            <ol className="next-steps">
              <li><b>Get in touch.</b> We already have your results, so there is nothing more to fill in.</li>
              <li><b>Agree the plan.</b> We walk you through the complete report and agree what to fix, and when.</li>
              <li><b>We fix it.</b> Notice, consent, forms and the internal audit, usually in {FIX_WEEKS[0]}–{FIX_WEEKS[1]} weeks.</li>
            </ol>
            <p className="small">{Date.now() > START_BY.getTime() ? 'Starting now keeps you on track for 13 May 2027.' : `Starting by ${dateText(START_BY)} leaves comfortable time before 13 May 2027.`}</p>
            <div className="cta-actions">
              <button type="button" className="button light" onClick={openFull}>Get the complete report</button>
              <a className="button outline-light" href={`tel:${phone.replace(/[^\d+]/g, '')}`}>Call {phone}</a>
            </div>
          </section>
          <ContactModal open={modal} onClose={closeFull} company={company} email={email} phone={phone} summary={summary} report={report} />
        </>
      )}
    </>
  );
}
