import Checker from './checker.js';
import { BRAND } from '../lib/brand.js';
import { mailEnabled } from '../lib/sheet.js';
import { PENALTY } from '../lib/checks.js';
import { FAQ, SEO, jsonLd, shareImage, structuredData } from '../lib/seo.js';
import { publicHome } from '../lib/origin.js';

// Read settings on each request, so switching emails on needs no rebuild.
export const dynamic = 'force-dynamic';

const DEADLINE = new Date('2027-05-13T00:00:00+05:30');

// A shared link such as /dpdp-check?site=example.in (or /?url=…) names the site to check.
// Only a plain website name is accepted: anything else is ignored.
function siteFrom(params) {
  const raw = String(params?.site || params?.url || '').trim().slice(0, 200);
  if (!raw) return '';
  try {
    const host = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).hostname.toLowerCase();
    return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) ? host : '';
  } catch { return ''; }
}

// Every version of this page (with or without ?site=, at / or /dpdp-check) points search
// engines to the one main address. Prefilled links stay out of search results.
export async function generateMetadata({ searchParams }) {
  const site = siteFrom(await searchParams);
  const home = await publicHome();
  const canonical = home ? { canonical: home } : undefined;
  if (!site) {
    return { alternates: canonical, openGraph: { type: 'website', locale: 'en_IN', url: home || undefined, title: SEO.shareTitle, description: SEO.description, images: shareImage(home) } };
  }
  const title = `Free DPDP check for ${site} | ${BRAND.company}`;
  const description = `See how ready ${site} is for India's Digital Personal Data Protection Act. Free, in about two minutes.`;
  return {
    title: { absolute: title }, description, alternates: canonical,
    robots: { index: false, follow: true },
    openGraph: { type: 'website', locale: 'en_IN', title, description, url: home || undefined, images: shareImage(home) },
    twitter: { card: 'summary_large_image', title, description, images: shareImage(home) },
  };
}

const CHECKS = [
  ['Privacy notice', 'Is it written for the DPDP Act, clear, dated and complete?'],
  ['Consent and cookies', 'Do trackers fire before the visitor says yes?'],
  ['Forms', 'Do forms explain why, ask fairly and collect only what is needed?'],
  ['User rights', 'Can people access, correct or erase their data?'],
  ['Children', 'Is there parental consent where it is needed?'],
  ['Security', 'HTTPS, security headers and safe cookies.'],
];

export default async function Home({ searchParams }) {
  const site = siteFrom(await searchParams);
  const home = await publicHome();
  const days = Math.max(0, Math.ceil((DEADLINE - Date.now()) / 86_400_000));
  return (
    <>
      <section className="hero">
        <div className="hero-text">
          <p className="eyebrow">Free DPDP compliance checker</p>
          <h1>Is {site ? <span className="site-name">{site}</span> : 'your website'} ready for <span className="highlight">India&apos;s DPDP Act?</span></h1>
          <p className="lead">We check your website against the Digital Personal Data Protection Act, 2023 and the DPDP Rules, 2025 the way an auditor would, then show your score, your biggest risks and how to fix them. Free, in about two minutes.</p>
        </div>
        <div className="countdown" aria-label={`${days} days until most DPDP duties apply`}>
          <span className="countdown-number">{days}</span>
          <span>days until most DPDP duties apply on 13 May 2027</span>
        </div>
      </section>

      <Checker company={BRAND.company} email={BRAND.contactEmail} phone={BRAND.contactPhone} emails={mailEnabled()} site={site} />

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(structuredData(home)) }} />

      <section className="explain">
        <h2>What our DPDP compliance check covers</h2>
        <div className="grid">
          {CHECKS.map(([title, text]) => (
            <div className="tile" key={title}><strong>{title}</strong><p>{text}</p></div>
          ))}
        </div>
        <p className="muted">We only look at public pages. We never fill in forms, accept cookies or log in.</p>
      </section>

      <section className="explain law">
        <h2>The DPDP Act in brief</h2>
        <div className="grid">
          <div className="tile"><strong>Who must comply</strong><p>Every organisation that handles the digital personal data of people in India, from a contact form to a full online store, whatever its size, including businesses abroad that serve people in India.</p></div>
          <div className="tile"><strong>When</strong><p>The DPDP Rules were notified in November 2025. Most duties apply from <b>13 May 2027</b>: {days} days from today.</p></div>
          <div className="tile"><strong>Penalties</strong><p>Up to ₹{PENALTY.security.crore} crore for weak security safeguards, ₹{PENALTY.children.crore} crore for unreported breaches or children&apos;s data, and ₹{PENALTY.general.crore} crore for other breaches of the Act.</p></div>
          <div className="tile"><strong>What it asks of your website</strong><p>A clear privacy notice, real consent before tracking, fair forms, a way for people to access, correct and erase their data, and a named contact for complaints.</p></div>
        </div>
      </section>

      <section className="explain faq">
        <h2>DPDP Act: frequently asked questions</h2>
        {FAQ.map(([question, answer]) => (
          <details key={question}>
            <summary>{question}</summary>
            <p>{answer}</p>
          </details>
        ))}
        <p className="muted small">This page gives general information, not legal advice.</p>
      </section>
    </>
  );
}
