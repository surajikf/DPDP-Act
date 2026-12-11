import Checker from './checker.js';
import { BRAND } from '../lib/brand.js';
import { mailEnabled } from '../lib/sheet.js';

// Read settings on each request, so switching emails on needs no rebuild.
export const dynamic = 'force-dynamic';

const DEADLINE = new Date('2027-05-13T00:00:00+05:30');

const CHECKS = [
  ['Privacy notice', 'Is it written for the DPDP Act, clear, dated and complete?'],
  ['Consent and cookies', 'Do trackers fire before the visitor says yes?'],
  ['Forms', 'Do forms explain why, ask fairly and collect only what is needed?'],
  ['User rights', 'Can people access, correct or erase their data?'],
  ['Children', 'Is there parental consent where it is needed?'],
  ['Security', 'HTTPS, security headers and safe cookies.'],
];

export default function Home() {
  const days = Math.max(0, Math.ceil((DEADLINE - Date.now()) / 86_400_000));
  return (
    <>
      <section className="hero">
        <div className="hero-text">
          <p className="eyebrow">Free DPDP compliance check</p>
          <h1>Would your website pass <span className="highlight">India&apos;s new data protection law?</span></h1>
          <p className="lead">We visit your site the way a regulator&apos;s auditor would, then show your score, your biggest risks and how to fix them. Free, in about two minutes.</p>
        </div>
        <div className="countdown" aria-label={`${days} days until most DPDP duties apply`}>
          <span className="countdown-number">{days}</span>
          <span>days until most DPDP duties apply on 13 May 2027</span>
        </div>
      </section>

      <Checker company={BRAND.company} email={BRAND.contactEmail} phone={BRAND.contactPhone} emails={mailEnabled()} />

      <section className="explain">
        <h2>What we check</h2>
        <div className="grid">
          {CHECKS.map(([title, text]) => (
            <div className="tile" key={title}><strong>{title}</strong><p>{text}</p></div>
          ))}
        </div>
        <p className="muted">We only look at public pages. We never fill in forms, accept cookies or log in.</p>
      </section>
    </>
  );
}
