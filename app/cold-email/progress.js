'use client';
import { useEffect, useState } from 'react';

// The live progress card, with the same look as the one on the DPDP checker (styles in globals.css).
const WORK = {
  site: {
    title: 'Checking', stageSeconds: 6,
    stages: [
      { title: 'Opening your website', detail: 'Visiting your pages like a new visitor', tag: 'Your company' },
      { title: 'Looking at companies like yours', detail: 'Reading what similar companies sell, and to whom', tag: 'Your market' },
      { title: 'Working out who buys from you', detail: 'Leaving out the clients already named on your website', tag: 'Your buyers' },
      { title: 'Choosing companies to write to', detail: 'Matching companies to the fields that buy from you', tag: 'Your list' },
    ],
    stage: ({ step }) => [/^looking at companies/i, /^working out/i, /^choosing/i].findIndex((r) => r.test(step)) + 1,
  },
  people: {
    title: 'Finding people for', stageSeconds: 8,
    stages: [
      { title: 'Opening the company websites', detail: 'Going to the pages about the people who run each company', tag: 'Companies' },
      { title: 'Finding the right people', detail: 'Matching names and job titles with the ones you chose', tag: 'People' },
      { title: 'Writing the first emails', detail: 'One short email for each person', tag: 'Emails' },
    ],
    stage: ({ step, found }) => (/^writing/i.test(step) ? 2 : found.length ? 1 : 0),
  },
};
const FACTS = [
  'We write to a named person, not to a general info@ address.',
  'Clients already named on your website are left out of your list.',
  'We confirm every email address before a campaign starts.',
  'You approve every email before it is sent.',
  'A short email with one clear question is easy to answer.',
];
const isName = (text) => /^Found someone/.test(text);

export default function Progress({ kind, name, step, found, started }) {
  const { title, stages, stage, stageSeconds } = WORK[kind];
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);
  const reached = stage({ step, found });
  const [{ current, since, times }, setAt] = useState({ current: 0, since: started, times: {} });
  useEffect(() => {
    // A stage never goes back, even when a page has to be opened again.
    setAt((s) => (reached > s.current ? { current: reached, since: Date.now(), times: { ...s.times, [s.current]: Math.max(1, Math.round((Date.now() - s.since) / 1000)) } } : s));
  }, [reached]);

  const elapsed = Math.max(0, Math.round((now - started) / 1000));
  // Each stage fills its share of the bar over time, never quite reaching the next one.
  const percent = Math.min(97, Math.round(((current + Math.min(0.9, Math.max(0, now - since) / 1000 / stageSeconds)) / stages.length) * 100));
  const fact = FACTS[Math.floor(elapsed / 6) % FACTS.length];
  const names = found.filter(isName).length;

  return (
    <section className="card progress live-audit">
      <div className="audit-head">
        <div>
          <span className="live-dot" aria-hidden="true" /> <span className="live-label">Live audit</span>
          <h2>{title} <span className="audit-host">{name}</span></h2>
        </div>
        <div className="audit-clock" aria-label={`${elapsed} seconds`}>{elapsed}s</div>
      </div>
      <div className="audit-bar" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Audit progress"><span style={{ width: `${percent}%` }} /></div>
      <p className="audit-percent">{percent}% · stage {current + 1} of {stages.length}</p>

      <div className="audit-grid">
        <ol className="audit-steps" style={{ '--fill': current / (stages.length - 1) }}>
          {stages.map((s, i) => {
            const state = i < current ? 'done' : i === current ? 'active' : 'waiting';
            return (
              <li key={s.title} className={state}>
                <span className="audit-icon" aria-hidden="true">{state === 'done' ? <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M3.5 8.5l3 3 6-7" /></svg> : i + 1}</span>
                <div><strong>{s.title}</strong><span className="audit-detail">{s.detail}</span><span className="audit-law">{s.tag}{times[i] ? ` · ${times[i]}s` : ''}</span></div>
              </li>
            );
          })}
        </ol>
        <div className="audit-feed">
          <div className="feed-top">
            <span className="feed-title"><span className="live-dot" aria-hidden="true" />Live findings</span>
            <span className="feed-now">Now: {stages[current].tag}</span>
          </div>
          {kind === 'people' && (
            <div className="feed-tally">
              <div className="tally-num"><b>{found.length}</b><span>website{found.length === 1 ? '' : 's'} read</span></div>
              <div className="tally-num good"><b>{names}</b><span>with the right people</span></div>
            </div>
          )}
          {found.length === 0
            ? <p className="audit-waiting">Findings appear here as we spot them…</p>
            : (
              <ul aria-live="polite" aria-label="Findings so far">
                {found.map((text, i) => {
                  const good = !/^No name/.test(text);
                  return <li key={i} className={good ? 'tone-good' : 'tone-info'}><span className="tone-icon" aria-hidden="true">{good ? '✓' : 'i'}</span>{text}</li>;
                })}
              </ul>
            )}
          <p className="feed-line" aria-hidden="true"><span>›</span> {(step || stages[current].detail).toLowerCase()}<i className="caret" /></p>
        </div>
      </div>

      <div className="audit-fact" key={fact}><span className="fact-label">Did you know?</span><p>{fact}</p></div>
      <p className="muted small">Slow websites can take up to two minutes. Please keep this page open.</p>
    </section>
  );
}
