import { cache } from 'react';
import Checker from './checker.js';
import { summary } from './api/scan/summary.js';
import { BRAND } from '../lib/brand.js';
import { mailOn } from '../lib/send.js';
import { PENALTY } from '../lib/checks.js';
import { FAQ, SEO, jsonLd, shareImage, structuredData } from '../lib/seo.js';
import { publicHome } from '../lib/origin.js';
import { BASE_PATH } from '../lib/base.js';
import { getScan, siteKey } from '../lib/db.js';
import { resultPath, scanId } from '../lib/share.js';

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

// A shared result (?report=<id>): its free summary, or why it cannot be shown. The title and the
// page both ask for it, so it is read once per request.
const readResult = cache(async (id) => {
  try {
    const result = await getScan(id);
    if (!result) return { problem: 'This result is no longer available. You can check the website again here.' };
    return { summary: await summary(id, result), host: siteKey(result.finalUrl) };
  } catch (error) {
    console.error('Shared result:', error.message);
    return { problem: 'We could not load this result just now. Please open the link again in a minute.' };
  }
});
async function sharedFrom(params) {
  const id = scanId(params?.report);
  return id ? readResult(id) : null;
}

// Every version of this page (with or without ?site=, at / or /dpdp-check) points search
// engines to the one main address. Prefilled links stay out of search results.
export async function generateMetadata({ searchParams }) {
  const params = await searchParams;
  const shared = await sharedFrom(params);
  const site = shared?.host || siteFrom(params);
  const home = await publicHome();
  if (shared?.summary) {
    const title = `DPDP score for ${site}: ${shared.summary.score} out of 100`;
    const description = `See how ready ${site} is for India's Digital Personal Data Protection Act, and its biggest problems. Free check by ${BRAND.company}.`;
    // The preview must lead back to this result, so its address is the result's own, not the home page's.
    const url = home ? `${home.slice(0, home.length - BASE_PATH.length)}${resultPath(shared.summary.id, site)}` : undefined;
    return {
      title: { absolute: title }, description, robots: { index: false, follow: true },
      openGraph: { type: 'website', locale: 'en_IN', title, description, url, images: shareImage(home) },
      twitter: { card: 'summary_large_image', title, description, images: shareImage(home) },
    };
  }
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
  ['Privacy policy', 'Does it clearly tell people what you collect and why?'],
  ['Cookies and tracking', 'Do you ask visitors before tracking them?'],
  ['Forms', 'Do your forms say why you need the details, and ask only for what you need?'],
  ['People’s rights', 'Can people ask to see, correct or delete their details?'],
  ['Children', 'Do you get a parent’s OK before collecting a child’s details?'],
  ['Security', 'Is your site safe to use (HTTPS and other basic protections)?'],
];

export default async function Home({ searchParams }) {
  const params = await searchParams;
  const shared = await sharedFrom(params);
  const site = shared?.host || siteFrom(params);
  const home = await publicHome();
  const days = Math.max(0, Math.ceil((DEADLINE - Date.now()) / 86_400_000));
  return (
    <>
      <section className="hero">
        <div className="hero-text">
          <p className="eyebrow">Free DPDP compliance checker</p>
          <h1>Is {site ? <span className="site-name">{site}</span> : 'your website'} ready for <span className="highlight">India&apos;s DPDP Act?</span></h1>
          <p className="lead">India’s new data law sets rules for how websites handle people’s personal details. We check your website against it and show you your score, your biggest problems and how to fix them. Free, and it takes about two minutes.</p>
        </div>
        <div className="countdown" aria-label={`${days} days left until the law applies`}>
          <span className="countdown-number">{days}</span>
          <span>days left until the law applies, on 13 May 2027</span>
        </div>
      </section>

      <Checker company={BRAND.company} email={BRAND.contactEmail} phone={BRAND.contactPhone} emails={await mailOn()} site={site} shared={shared?.summary || null} problem={shared?.problem || ''} />

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(structuredData(home)) }} />

      <section className="explain">
        <h2>What we check</h2>
        <div className="grid">
          {CHECKS.map(([title, text]) => (
            <div className="tile" key={title}><strong>{title}</strong><p>{text}</p></div>
          ))}
        </div>
        <p className="muted">We only look at pages anyone can see. We never fill in your forms, accept cookies or log in.</p>
      </section>

      <section className="explain law">
        <h2>The DPDP Act in simple words</h2>
        <div className="grid">
          <div className="tile"><strong>Who it applies to</strong><p>Any business that collects people’s details online in India, even through a simple contact form. Size does not matter. It also applies to businesses abroad that serve people in India.</p></div>
          <div className="tile"><strong>When</strong><p>Most of the rules apply from <b>13 May 2027</b>. That is {days} days from today.</p></div>
          <div className="tile"><strong>Fines</strong><p>Up to ₹{PENALTY.security.crore} crore for not keeping data safe, up to ₹{PENALTY.children.crore} crore for hiding a data leak or misusing children&apos;s data, and up to ₹{PENALTY.general.crore} crore for other mistakes.</p></div>
          <div className="tile"><strong>What your website needs</strong><p>A clear privacy policy, asking before tracking visitors, honest forms, a way for people to see, correct or delete their details, and a person they can contact with complaints.</p></div>
        </div>
      </section>

      <section className="explain faq">
        <h2>Common questions</h2>
        {FAQ.map(([question, answer]) => (
          <details key={question} name="faq">
            <summary>{question}</summary>
            <p>{answer}</p>
          </details>
        ))}
        <p className="muted small">This page gives general information. It is not legal advice.</p>
      </section>
    </>
  );
}
